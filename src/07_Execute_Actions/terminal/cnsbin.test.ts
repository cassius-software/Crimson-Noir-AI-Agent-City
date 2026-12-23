// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It checks /bin/cns, /bin/cnslist and /bin/cnsdebug (cnsbin.ts) end to end, through the
 * console with its operating layer on: the names and their four manual pages; a program run from a file, from the
 * input, and by name as a #!/bin/cns script; every status and every message cns gives, to the letter; bytes, the order
 * of its two outputs, and turns of QUANTUM steps that leave the rest of the system running; Ctrl+C, stop and a closed
 * pipe; one snapshot of the city per run within the console's share of the city per turn, and no write to the city or
 * the first walk's exam from a file even with the elite tier open; a run that never shares anything with the console's
 * noir lines; a noir line typed alone that gives exactly what it gave before cns existed; cnslist's listing of a file
 * (plain, exactly what noir asm prints for the same source), each refusal it shares with cns, its own wrong calls, a
 * write that fails, its pieces and its turns, and its ends by Ctrl+C, stop and a closed pipe; cnsdebug's prompt at the
 * terminal, its echo away from it (CR LF line ends read as LF, only a space, tab or CR dropped from a line's end, and a
 * line with no end in WORD_LINE_READ bytes ending it, a CR among them, while at the terminal a typed line is read whole
 * and refused), words from a file as from a pipe, read a byte at a time so that
 * nothing past the line of its last word is taken, a line of WORD_LINE bytes taken and a longer one refused, its
 * refusals (cns's, its own and -i's), its input, its statuses (a write that fails and words that cannot be read among
 * them), a part-written line ended where its two outputs reach one place (the terminal, one file, one pipe) and
 * elsewhere, its turns, its ends by Ctrl+C, stop and a closed pipe, its one snapshot of the city kept for every
 * restart, and a console command typed alone after it that is still the console's own; and every example of "Programs
 * in files" in docs/crimson-noir-script.md, typed in order into one console, showing what that section says it shows.
 * The helpers city(), host() and osOf() are copied from oslayer.test.ts (city() counts its table reads here).
 * What breaks if it is removed? A message, a status, the pacing of the city or the console's own noir lines could
 * change without a test noticing, cnslist could drift from noir asm or hold the page with a long listing, cnsdebug
 * could answer something else or hold the page with a long run, and the language's own page could show output that cns,
 * cnslist and cnsdebug no longer give.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { offlineBridge, type TerminalBridge } from './bridge.ts'
import { CNS_MANUAL, DEBUG_INPUT_MAX, DEBUG_PROMPT, LIST_CHARS, LIST_LINES, QUANTUM, WORD_LINE, WORD_LINE_READ, cnsPrograms, listPieces } from './cnsbin.ts'
import { CITY_TURN_MAX, LINE_MS, complete, completeLine, replSession, run, type CommandResult, type OsHost, type OsSession, type ReplSession } from './commands.ts'
import { CITY_MANUAL } from './cityfs.ts'
import { EMPTY_TABLES, compileProgram } from './noirscript/index.ts'
import { BUILTIN_NAMES, MANUAL, PROGRAMS, sha256 } from './os/index.ts'

const BRAND = { name: 'TESTBRAND', version: '9.8.7', host: 'testhost' }

interface City extends TerminalBridge {
  calls: string[]
  unlocked: boolean
  earned: string[]
  /** Whether a finished shell line pays its check (only the test of checks turns it on, so other tests read clean output). */
  paying: boolean
  /** How many times the city's tables were read (soa.tables). */
  tabled: number
}

/** A city small enough to read here: a clock, the rain switch, three topics, two people, one car, two tuning keys. */
function city(): City {
  const calls: string[] = []
  let hours = 12
  let rain = 'off'
  const tuning = { physics: { gravity: 9.81, drag: 0.3 }, shaders: { fog: 0.5 } }
  const off = offlineBridge(BRAND)
  const two = (n: number): string => String(n).padStart(2, '0')
  const c: City = {
    ...off,
    calls,
    unlocked: false,
    earned: [],
    paying: false,
    tabled: 0,
    clock: () => `${two(Math.floor(hours))}:${two(Math.round((hours % 1) * 60))}`,
    setClock: (h) => { hours = h; calls.push(`setClock ${h}`) },
    laws: () => [{ id: 1, title: 'First', text: 'the first law' }, { id: 2, title: 'Second', text: 'the second law' }],
    rain: (arg) => { if (arg) { rain = arg; calls.push(`rain ${arg}`) } return rain },
    topics: {
      list: () => ['~/Area/Core/Line/Traffic/Cell/Lights/phase  green', '~/Area/Core/Line/Crowd/Cell/People/count  412', '~/Namespace/Bus/topics  3'],
      get: () => null, children: () => [], status: () => '3 topics',
    },
    soa: {
      tables: () => {
        c.tabled++
        return {
          crowd: { n: 2, x: Float32Array.of(1.5, -2), z: Float32Array.of(3, 4.25) },
          cars: { n: 1, x: Float32Array.of(10), z: Float32Array.of(20), heading: Float32Array.of(0.5), speed: Float32Array.of(7), mode: Int32Array.of(2) },
          kernel: { law1: 0, law2: 0, law3: 0, flips: 0, shielded: false },
          frame: { fps: 60, ms: 16.6, p95: 18 },
        }
      },
    },
    operator: {
      ...off.operator,
      unlocked: () => c.unlocked,
      tuning: () => tuning,
      tune: (table, key, value) => { calls.push(`tune ${table}.${key} ${value}`); (tuning[table] as Record<string, number>)[key] = value; return value },
    },
    progress: {
      status: () => [], table: () => [], train: () => '', reroll: () => [], reset: () => '',
      command: (name, args) => {
        c.earned.push(`${name} ${args.join(' ')}`)
        if (!c.paying) return []
        return name === 'sh' ? ['check: Computers'] : name === 'rain' || name === 'time' ? ['check: Optics'] : []
      },
    },
  }
  return c
}

/** A host on a clock the test moves; `disk` when the test keeps one. */
function host(disk: OsHost['disk'] = null): OsHost & { t: number } {
  const h = { brand: BRAND, t: 0, clock: () => h.t, wall: () => 1794679200000 + h.t, disk }
  return h
}

const texts = (r: CommandResult): string[] => r.lines.map((l) => (l.kind === 'err' ? `!${l.text}` : l.text))
const osOf = (s: ReplSession): OsSession => {
  assert.ok(s.os, 'the session runs the operating layer')
  return s.os
}
/** Everything a line printed: its result, then whatever else the layer had queued. */
function all(line: string, b: TerminalBridge, s: ReplSession): string[] {
  const out = texts(run(line, b, [], s))
  const os = osOf(s)
  for (let r = os.next(); r !== null; r = os.next()) out.push(...texts(r))
  return out
}
/** What the layer printed since it was last asked. */
function drained(os: OsSession): string[] {
  const out: string[] = []
  for (let r = os.next(); r !== null; r = os.next()) out.push(...texts(r))
  return out
}
/** Writes `body` to `path` through the shell, as typed (a here-document whose end word is quoted keeps it literal). */
function put(path: string, body: string, b: TerminalBridge, s: ReplSession): void {
  assert.deepEqual(all(`cat > ${path} << 'END'\n${body}END`, b, s), [], path)
}
/** A clock that moves a millisecond each time it is read, as a busy page's does: a turn then ends at its deadline. */
function moving(h: OsHost & { t: number }): void {
  let reads = 0
  h.clock = () => h.t + ++reads
}

const USAGE = '!usage: cns [-n] [-t] [-s steps] file [argument ...]'
const SUM = '#!/bin/cns\n// sum: adds its arguments, or the numbers on its input\nlet mut total = 0;\nif arg_count() > 0 {\n  for i in 0..arg_count() { total += arg_i32(i); }\n} else {\n  while has_input() { total += read_i32(); }\n}\nprint(total);\nif total > 100 { exit(3); }\n'
const SQUARES = 'fn square(n: i32) -> i32 {\n  n * n\n}\nlet mut total = 0;\nfor i in 1..4 {\n  print(i, square(i));\n  total += square(i);\n}\nprint(total);\n'
const BAD = '#!/bin/cns\n// a comment\nprint(nope);\n'
const WALLS = 'fn third(xs: [i32; 3], i: i32) -> i32 {\n  // the element at i\n  xs[i]\n}\nlet xs = [10, 20, 30];\nprint(third(xs, 2));\nprint(third(xs, 3));\n'
const CITY = 'print(query cars where speed > 5.0);\n'
const COUNT = 'let mut i = 0;\nwhile i < arg_i32(0) {\n  print(i);\n  i += 1;\n}\n'

/** The pages that describe more than one program (os/programs.test.ts keeps its own list). */
const TOPICS = ['noir']
/** The sections a page may have, in the order they come (os/programs.test.ts). */
const SECTIONS = ['NAME', 'USAGE', 'WHAT IT DOES', 'OPTIONS', 'NOTES', 'STATUS', 'EXAMPLE', 'SEE ALSO']
/** The scans of the air-gap tests spell these with a mark in the middle; so does this file. */
const unmark = (s: string): string => s.replaceAll('_', '')

test('names: /bin/cns runs the native cns, which and type find it there, and no other program, builtin or console command has the name', () => {
  const b = city()
  const s = replSession(host())
  assert.deepEqual(all('cat /bin/cns', b, s), ['#!native cns'])
  assert.deepEqual(all('which cns', b, s), ['/bin/cns'])
  assert.deepEqual(all('type cns', b, s), ['cns is /bin/cns'])
  const names = Object.keys(cnsPrograms({ tables: () => EMPTY_TABLES, paced: (job) => job() }))
  assert.deepEqual(names, ['cns', 'cnslist', 'cnsdebug'])
  const own = complete('').map((n) => n.trim())
  assert.ok(own.includes('noir') && own.includes('stats'), 'the console lists its names')
  for (const name of names) {
    assert.ok(!Object.hasOwn(PROGRAMS, name), `${name} is an os program`)
    assert.ok(!BUILTIN_NAMES.includes(name), `${name} is a shell builtin`)
    assert.notEqual(name, 'sh')
    assert.ok(!own.includes(name), `${name} is a console command`)
    assert.ok(Object.hasOwn(CNS_MANUAL, name), `${name} has a page`)
  }
})

test('pages: man finds cns and noir by their summary lines, both have the shape man reads, and both name the language in full', () => {
  const b = city()
  const s = replSession(host())
  assert.deepEqual(all('man cns | head -n 2', b, s), ['NAME', '    cns - run a program written in Crimson Noir Script'])
  assert.deepEqual(all('man noir | head -n 2', b, s), ['NAME', '    noir - Crimson Noir Script, typed at the prompt or kept in a file'])
  assert.deepEqual(Object.keys(CNS_MANUAL).sort(), ['cns', 'cnsdebug', 'cnslist', 'noir'])
  // commands.ts spreads these pages after the layer's and the city's, so a name one of those had would hide its page.
  for (const name of Object.keys(CNS_MANUAL)) assert.ok(!Object.hasOwn(MANUAL, name) && !Object.hasOwn(CITY_MANUAL, name), `${name} is already a page`)
  // The shape rules of os/programs.test.ts.
  for (const [name, page] of Object.entries(CNS_MANUAL)) {
    const lines = page.split('\n')
    assert.equal(lines[0], 'NAME', name)
    assert.ok(lines[1].startsWith(`    ${name} - `) && lines[1].length > name.length + 7, `${name}: the summary line`)
    assert.ok(page.endsWith('\n') && !page.endsWith('\n\n'), `${name}: one line end at the end`)
    const headings = lines.filter((line) => /^[A-Z]/.test(line))
    const known = headings.filter((h) => SECTIONS.includes(h))
    assert.deepEqual(known, SECTIONS.filter((x) => known.includes(x)), `${name}: sections out of order`)
    assert.ok(known.includes('USAGE') && known.includes('WHAT IT DOES'), `${name}: USAGE and WHAT IT DOES`)
    if (!TOPICS.includes(name)) {
      assert.deepEqual(headings, known, `${name}: a heading that is not one of ${SECTIONS.join(', ')}`)
      assert.ok(known.includes('STATUS'), `${name}: STATUS`)
    }
    for (const [i, line] of lines.entries()) {
      assert.ok(line.length <= 78, `${name}:${i + 1} is ${line.length} columns`)
      assert.match(line, /^[\x20-\x7e]*$/, `${name}:${i + 1} is not plain ASCII`)
      assert.ok(!line.endsWith(' '), `${name}:${i + 1} ends in a blank`)
    }
  }
  // The language by its whole name, and none of the words the console's sources ban.
  const banned = ['mat_rix', 'mat_rices', 'qu_ake', 'g_ta', 'alp_ine', 'path_finder', 'busy_box', 'x_box', 'nint_endo', 'digital r_ain', 'the m_atrix'].map((w) => new RegExp(`\\b${unmark(w)}`, 'i'))
  const harm = new RegExp(`\\b(${['att_ack', 'ki_ll', 'wea_pon', 'tar_get', 'sho_ot', 'g_un', 'viol_ence', 'inj_ur', 'dam_age'].map(unmark).join('|')})`, 'i')
  for (const [name, page] of Object.entries(CNS_MANUAL)) {
    assert.ok(page.includes('Crimson Noir Script'), `${name}: the language's name`)
    assert.doesNotMatch(page, new RegExp(['Noir_Script', '(?<!Crimson )Noir Script', 'Crimson_Script', 'Crimson Script', 'CN Script'].map(unmark).join('|')), `${name}: the language by its whole name only`)
    for (const re of banned) assert.doesNotMatch(page, re, name)
    assert.doesNotMatch(page, harm, name)
  }
  // The example on the page of cns runs as written.
  const example = CNS_MANUAL.cns.split('\n')
  const line = example[example.indexOf('EXAMPLE') + 1].trim()
  assert.deepEqual(all(line, b, s), ['42'])
  // The page's 16384 is QUANTUM.
  assert.ok(CNS_MANUAL.cns.includes(`turns of ${QUANTUM} steps`))
})

test('running: arguments, the input, a #!/bin/cns script by name in a pipe and into a file, a budget on the #! line, and a program read from the input', () => {
  const b = city()
  const s = replSession(host())
  put('sum.cns', SUM, b, s)
  assert.deepEqual(all('cns sum.cns 1 2 3', b, s), ['6'])
  assert.deepEqual(all('seq 100 | cns sum.cns; echo $?', b, s), ['5050', '3'])
  assert.deepEqual(all('mkdir -p ~/bin; cp sum.cns ~/bin/sum; chmod +x ~/bin/sum; sum 4 5 | wc -l', b, s), ['1'])
  assert.deepEqual(all('sum 7 8 > f; cat f', b, s), ['15'])
  // The kernel passes the words of the #! line; a message names the script by its full path.
  put('bin/spin100', '#!/bin/cns -s 100\nloop { }\n', b, s)
  assert.deepEqual(all('chmod +x ~/bin/spin100; spin100; echo $?', b, s), ['!/home/operator/bin/spin100:2: step budget exhausted (100)', '!    loop { }', '1'])
  // From the input: the program is what was read, and its own input is then empty.
  put('prog.cns', 'print(read_byte());\nprint(arg_i32(0));\n', b, s)
  assert.deepEqual(all('cns - 5 < prog.cns; echo $?', b, s), ['-1', '5', '0'])
  assert.deepEqual(all("echo 'print(nope);' | cns -", b, s), ["!(standard input):1:7: unknown name 'nope'", '!    print(nope);', '!          ^'])
  // Options stop at the file: the program's own arguments may start with '-'.
  assert.deepEqual(all('cns sum.cns -4 -t 6', b, s), ['!sum.cns:5: argument 1 is not an i32: \'-t\'', '!      for i in 0..arg_count() { total += arg_i32(i); }'])
  assert.deepEqual(all('cns sum.cns -4 -5 6', b, s), ['-3'])
  assert.deepEqual(all('cns -- sum.cns 1; cns -ts 1000 sum.cns 2', b, s), ['1', '2', `!-- ${stepsOf(SUM, ['2'])} steps --`])
})

/** The steps a source takes as a file with these arguments, by the -t of a fresh console. */
function stepsOf(source: string, args: readonly string[]): number {
  const b = city()
  const s = replSession(host())
  put('p.cns', source, b, s)
  const said = all(`cns -t p.cns ${args.join(' ')} 2>&1 >/dev/null`, b, s)
  const m = /^-- (\d+) steps --$/.exec(said[said.length - 1] ?? '')
  assert.ok(m, said.join('\n'))
  return Number(m[1])
}

test('statuses: 0 at the end, n & 255 for exit, 1 for a failure while running, 2 when nothing ran, each with its exact message', () => {
  const b = city()
  const s = replSession(host())
  put('sum.cns', SUM, b, s)
  put('squares.cns', SQUARES, b, s)
  put('bad.cns', BAD, b, s)
  put('walls.cns', WALLS, b, s)
  put('spin.cns', 'loop { }\n', b, s)
  put('exits.cns', 'print(1);\nexit(arg_i32(0));\nprint(2);\n', b, s)
  assert.deepEqual(all('cns sum.cns 1; echo $?', b, s), ['1', '0'])
  assert.deepEqual(all('cns sum.cns 100 1; echo $?', b, s), ['101', '3'])
  assert.deepEqual(all('cns exits.cns 256; echo $?; cns exits.cns -1; echo $?', b, s), ['1', '0', '1', '255'])
  // A failure while running: the output so far, then the line, the source line and the call that led there.
  assert.deepEqual(all('cns walls.cns; echo $?', b, s), ['30', '!walls.cns:3: index 3 out of bounds (len 3)', '!      xs[i]', '!  in fn third, called from walls.cns:7', '1'])
  assert.deepEqual(all('cns -s 100 spin.cns; echo $?', b, s), ['!spin.cns:1: step budget exhausted (100)', '!    loop { }', '1'])
  assert.deepEqual(all('cns sum.cns x; echo $?', b, s), ["!sum.cns:5: argument 0 is not an i32: 'x'", '!      for i in 0..arg_count() { total += arg_i32(i); }', '1'])
  assert.deepEqual(all("echo 'x' | cns sum.cns; echo $?", b, s), ["!sum.cns:7: input word is not an i32: 'x'", '!      while has_input() { total += read_i32(); }', '1'])
  // Nothing ran.
  assert.deepEqual(all('cns; echo $?', b, s), [USAGE, '2'])
  assert.deepEqual(all('cns -x sum.cns; echo $?', b, s), ["!cns: unknown option '-x'", USAGE, '2'])
  assert.deepEqual(all('cns --x sum.cns; echo $?', b, s), ["!cns: unknown option '--x'", USAGE, '2'])
  assert.deepEqual(all('cns -s; echo $?', b, s), ["!cns: option '-s' needs a value", USAGE, '2'])
  for (const bad of ['abc', '0', '1000000001', '+5', '-1']) {
    assert.deepEqual(all(`cns -s ${bad} sum.cns; echo $?`, b, s), [`!cns: -s takes a whole number from 1 to 1000000000, not '${bad}'`, '2'], bad)
  }
  assert.deepEqual(all('cns -s1000000000 sum.cns 9; echo $?', b, s), ['9', '0'])
  assert.deepEqual(all('cns nope.cns; echo $?', b, s), ['!cns: nope.cns: no such file or directory', '2'])
  assert.deepEqual(all('cns /tmp; echo $?', b, s), ['!cns: /tmp: is a directory', '2'])
  // A device has no size and may never end: it is refused before a byte of it is read (from the input, it is read in
  // pieces and refused past the size).
  assert.deepEqual(all('cns /dev/zero; echo $?', b, s), ['!cns: /dev/zero: a device, not a file', '2'])
  assert.deepEqual(all('cns /dev/null; echo $?', b, s), ['!cns: /dev/null: a device, not a file', '2'])
  assert.deepEqual(all('cns - < /dev/zero; echo $?', b, s), ['!cns: (standard input): source too large (more than 32768 bytes; the most is 32768)', '2'])
  put('fill.cns', 'for i in 0..arg_i32(0) { put_byte(32); }\n', b, s)
  assert.deepEqual(all('cns fill.cns 32769 > big.cns; cns fill.cns 32768 > edge.cns; wc -c big.cns edge.cns', b, s), ['32769 big.cns', '32768 edge.cns', '65537 total'])
  assert.deepEqual(all('cns big.cns; echo $?', b, s), ['!cns: big.cns: source too large (32769 bytes; the most is 32768)', '2'])
  assert.deepEqual(all('cns edge.cns; echo $?', b, s), ['0'])
  assert.deepEqual(all('cns - < big.cns; echo $?', b, s), ['!cns: (standard input): source too large (more than 32768 bytes; the most is 32768)', '2'])
  assert.deepEqual(all("printf 'print(1);\\377\\n' > ff.cns; cns ff.cns; echo $?", b, s), ['!cns: ff.cns: not UTF-8 text', '2'])
  assert.deepEqual(all('cns bad.cns; echo $?', b, s), ["!bad.cns:3:7: unknown name 'nope'", '!    print(nope);', '!          ^', '2'])
  // -n checks and runs nothing; -t writes the steps after the run, as many as the noir line of the same source takes.
  assert.deepEqual(all('cns -n squares.cns; echo $?', b, s), ['0'])
  assert.deepEqual(all('cns -n bad.cns; echo $?', b, s), ["!bad.cns:3:7: unknown name 'nope'", '!    print(nope);', '!          ^', '2'])
  assert.deepEqual(all('cns -t squares.cns; echo $?', b, s), ['1 1', '2 4', '3 9', '14', '!-- 91 steps --', '0'])
  assert.equal(replSession().noir.run(SQUARES).steps, 91)
  const failed = all('cns -t walls.cns', b, s)
  assert.match(failed[failed.length - 1], /^!-- \d+ steps --$/, 'the note follows a failure too')
})

test('bytes: put_byte and read_byte carry every byte from 0 to 255 through unchanged', () => {
  const b = city()
  const s = replSession(host())
  put('bytes.cns', 'for i in 0..256 { put_byte(i); }\n', b, s)
  put('cat.cns', 'loop {\n  let b = read_byte();\n  if b < 0 { break; }\n  put_byte(b);\n}\n', b, s)
  assert.deepEqual(all('cns bytes.cns > f; wc -c f; cns cat.cns < f > g; cmp f g; echo $?', b, s), ['256 f', '0'])
})

test('order: print, eprint and put_byte reach the outputs in the order the program wrote them, and each output can go elsewhere', () => {
  const b = city()
  const s = replSession(host())
  put('mix.cns', 'print(1);\neprint(2);\nprint(3);\neprintln(4);\nput_byte(65);\nput_byte(10);\neprint(5);\n', b, s)
  assert.deepEqual(all('cns mix.cns 2>&1 | cat', b, s), ['1', '2', '3', '4', 'A', '5'])
  assert.deepEqual(all('cns mix.cns 2>/dev/null', b, s), ['1', '3', 'A'])
  assert.deepEqual(all('cns mix.cns >/dev/null', b, s), ['!2', '!4', '!5'])
})

test('turns: a program runs QUANTUM steps a turn, then lets the others run; one in the background leaves the prompt answering', () => {
  const b = city()
  const h = host()
  moving(h)
  const s = replSession(h)
  const os = osOf(s)
  put('count.cns', COUNT, b, s)
  // Its steps a line, measured: what 1000 more lines cost.
  const k = (stepsOf(COUNT, ['2000']) - stepsOf(COUNT, ['1000'])) / 1000
  assert.ok(k > 0, String(k))
  const most = Math.ceil(QUANTUM / k) + 1
  all('cns count.cns 100000000', b, s)
  assert.equal(os.prompt, '', 'the program still runs')
  // A clock that stands still, and one call into the kernel each time: each is one turn of the program.
  h.clock = () => h.t
  const shown: number[] = []
  for (let i = 0; i < 12; i++) shown.push(os.system.run(1, Number.POSITIVE_INFINITY).filter((e) => e.kind === 'out').length)
  assert.ok(shown.every((n) => n > 0 && n <= most), `${shown.join(' ')} lines a turn; at most ${most}`)
  moving(h)
  os.system.interrupt()
  os.pump(LINE_MS)
  drained(os)
  assert.deepEqual(all('echo $?', b, s), ['130'])
  // Fed from a file, a read finds its input ready and does not wait. The quantum lasts across those stops for input,
  // so a program that uses up each 8 KiB piece of its input in fewer steps than a quantum still runs one a turn. Each
  // block of ws.txt is one word and blanks, a piece's worth; work.cns prints a line a block.
  h.clock = () => h.t
  put('mk.cns', 'for k in 0..50 {\n  put_byte(49);\n  for i in 0..8190 { put_byte(32); }\n  put_byte(10);\n}\n', b, s)
  put('work.cns', 'let mut n = 0;\nwhile has_input() {\n  n += read_i32();\n  let mut j = 0;\n  while j < arg_i32(0) { j += 1; }\n  print(n);\n}\n', b, s)
  assert.deepEqual(all('cns mk.cns > b50; cat b50 b50 b50 b50 b50 b50 > ws.txt; head -c 8192 ws.txt > one.txt; head -c 16384 ws.txt > two.txt; wc -c ws.txt', b, s), ['2457600 ws.txt'])
  const stepsFed = (file: string): number => Number(/^-- (\d+) steps --$/.exec(all(`cns -t work.cns 1400 < ${file} 2>&1 >/dev/null`, b, s).join('\n'))?.[1])
  const block = stepsFed('two.txt') - stepsFed('one.txt')
  assert.ok(block > QUANTUM / 2 && block < QUANTUM, `${block} steps a block`)
  const mostFed = Math.ceil(QUANTUM / block) + 1
  moving(h)
  all('cns work.cns 1400 < ws.txt', b, s)
  assert.equal(os.prompt, '', 'the program still runs')
  h.clock = () => h.t
  const fed: number[] = []
  for (let i = 0; i < 12; i++) fed.push(os.system.run(1, Number.POSITIVE_INFINITY).filter((e) => e.kind === 'out').length)
  assert.ok(fed.every((n) => n > 0 && n <= mostFed), `${fed.join(' ')} lines a turn; at most ${mostFed}`)
  moving(h)
  os.system.interrupt()
  os.pump(LINE_MS)
  drained(os)
  assert.deepEqual(all('echo $?', b, s), ['130'])
  put('spin.cns', 'loop { }\n', b, s)
  assert.match(all('cns spin.cns &', b, s).join('\n'), /^\[1\] \d+$/)
  assert.deepEqual(all('echo hi', b, s), ['hi'])
  assert.deepEqual(all('stop %1; wait %1; echo $?', b, s), ['143'])
})

test('Ctrl+C, stop and a closed pipe: 130, 143 and 141, from the kernel', () => {
  const b = city()
  const h = host()
  moving(h)
  const s = replSession(h)
  const os = osOf(s)
  put('spin.cns', 'loop { }\n', b, s)
  put('yes.cns', 'loop { print(1); }\n', b, s)
  assert.deepEqual(all('cns -s 1000000000 spin.cns', b, s), [])
  assert.equal(os.prompt, '', 'the program holds the terminal')
  os.system.interrupt()
  os.pump(LINE_MS)
  assert.equal(os.prompt, 'testhost:~# ')
  assert.deepEqual(all('echo $?', b, s), ['130'])
  assert.match(all('cns spin.cns &', b, s).join('\n'), /^\[1\] \d+$/)
  assert.deepEqual(all('stop %1; wait %1; echo $?', b, s), ['143'])
  assert.deepEqual(all("sh -c 'cns yes.cns; echo $? >&2' | head -n 1", b, s), ['1', '!141'])
})

test('city: one snapshot a run, and only for a program that reads a table; what it reads is what a noir line reads', () => {
  const b = city()
  const s = replSession(host())
  put('city.cns', CITY, b, s)
  put('plain.cns', 'print(1);\n', b, s)
  assert.deepEqual(all('cns city.cns', b, s), texts(run('noir print(query cars where speed > 5.0);', city(), [], replSession())))
  b.tabled = 0
  assert.deepEqual(all('cns city.cns; cns plain.cns; cns city.cns; cns -n city.cns', b, s), ['1', '1', '1'])
  assert.equal(b.tabled, 2, 'once for each run that reads the city, never for one that does not, nor for -n')
  // A read that fails is the run's error, and nothing ran.
  b.soa = { tables: () => { throw new Error('the columns are being rebuilt') } }
  assert.deepEqual(all('cns city.cns; echo $?', b, s), ["!city.cns: the city's tables could not be read: the columns are being rebuilt", '1'])
})

test('city: a file cannot write to the city even with the elite tier open, nor reach the first walk\'s exam', () => {
  const b = city()
  const op = b.operator
  assert.ok(op)
  b.operator = { ...op, elite: { ...op.elite, unlocked: () => true, writes: () => ({ tune: (k, v) => { b.calls.push(`elite tune ${k} ${v}`); return v }, intent: () => true, cull: (d) => d, steer: (_f, v) => v }) } }
  const s = replSession(host())
  // Open: a noir line typed alone reaches the write.
  assert.deepEqual(texts(run('noir print(tune("physics.gravity", 2.0));', b, [], s)), ['2'])
  assert.deepEqual(b.calls, ['elite tune physics.gravity 2'])
  for (const call of ['tune("physics.gravity", 2.0)', 'intent(0, 0.5, 0.0, 0.0)', 'cull(0.5)', 'steer("CROWD_CALM", 1.0)']) {
    const name = call.slice(0, call.indexOf('('))
    put('w.cns', `${call};\n`, b, s)
    assert.deepEqual(all('cns w.cns; echo $?', b, s), [`!w.cns:1:1: '${name}' changes the city; a program in a file cannot (a noir line at the prompt can, with the elite tier open)`, `!    ${call};`, '!    ^', '2'], name)
  }
  for (const call of ['verify_ring0()', 'spawn_subagents(24, "role")', 'unlock_city(1u, 1)']) {
    const name = call.slice(0, call.indexOf('('))
    put('e.cns', `print(${call});\n`, b, s)
    assert.deepEqual(all('cns e.cns; echo $?', b, s), [`!e.cns:1:7: '${name}' belongs to the first walk's exam, which a program in a file cannot reach`, `!    print(${call});`, '!          ^', '2'], name)
  }
  assert.deepEqual(b.calls, ['elite tune physics.gravity 2'], 'no file reached a write')
})

test('city: a shell loop of programs that read the city keeps to CITY_TURN_MAX reads a turn, and the rest wait their turn', () => {
  assert.equal(CITY_TURN_MAX, 32)
  const b = city()
  const h = host()
  // The clock moves a millisecond every hundred reads, as a fast page's does (oslayer.test.ts does the same).
  let reads = 0
  h.clock = () => h.t + Math.floor(++reads / 100)
  const s = replSession(h)
  const os = osOf(s)
  put('city.cns', CITY, b, s)
  b.tabled = 0
  let printed = texts(run(`for i in ${[...Array(40).keys()].join(' ')}; do cns city.cns; done; echo done`, b, [], s))
  const turns = [b.tabled]
  for (let i = 0; i < 20 && os.busy; i++) {
    const before = b.tabled
    os.pump(4)
    printed = printed.concat(drained(os))
    turns.push(b.tabled - before)
  }
  assert.ok(turns.every((n) => n <= CITY_TURN_MAX), turns.join(' '))
  assert.ok(turns.filter((n) => n > 0).length > 1, `the share was spent: ${turns.join(' ')}`)
  assert.equal(b.tabled, 40)
  assert.deepEqual(printed, [...Array(40).fill('1'), 'done'])
})

test('city: Ctrl+C drops a read owed to a later turn, so the city is never read for a run that was given up', () => {
  const line = `${[...Array(CITY_TURN_MAX).keys()].map((n) => `time ${n % 24}`).join('; ')}; cns city.cns`
  // Without Ctrl+C, the owed read is made on the next turn and the run goes on.
  const t = city()
  const u = replSession(host())
  put('city.cns', CITY, t, u)
  t.tabled = 0
  run(line, t, [], u)
  assert.equal(t.tabled, 0, 'the share was spent: the read is owed')
  assert.ok(osOf(u).system.kernel.ps().some((p) => p.name === 'cns' && p.why === 'city'), 'cns waits for the city')
  osOf(u).pump(LINE_MS)
  assert.equal(t.tabled, 1)
  assert.ok(drained(osOf(u)).includes('1'))
  // With it, the read is dropped: the run ended, and the city was not read for nobody.
  const b = city()
  const s = replSession(host())
  const os = osOf(s)
  put('city.cns', CITY, b, s)
  b.tabled = 0
  run(line, b, [], s)
  assert.equal(b.tabled, 0)
  assert.ok(os.system.kernel.ps().some((p) => p.name === 'cns' && p.why === 'city'), 'cns waits for the city')
  os.system.interrupt()
  os.pump(LINE_MS)
  os.pump(LINE_MS)
  drained(os)
  assert.equal(b.tabled, 0, 'the owed read was dropped')
  assert.deepEqual(all('echo $?', b, s), ['130'])
})

test('isolation: a program never sees what noir lines defined, and noir lines never see what a program defined', () => {
  const b = city()
  const s = replSession(host())
  assert.deepEqual(texts(run('noir let x = 1;', b, [], s)), [])
  put('x.cns', 'print(x);\n', b, s)
  assert.deepEqual(all('cns x.cns; echo $?', b, s), ["!x.cns:1:7: unknown name 'x'", '!    print(x);', '!          ^', '2'])
  put('y.cns', 'let y = 2;\nfn twice(n: i32) -> i32 { n * 2 }\nprint(twice(y));\n', b, s)
  assert.deepEqual(all('cns y.cns', b, s), ['4'])
  const words = texts(run('noir words', b, [], s))[0].split(' ')
  assert.ok(words.includes('x'))
  assert.ok(!words.includes('y') && !words.includes('twice'), 'nothing of the file reached the session')
  assert.deepEqual(texts(run('noir print(y);', b, [], s)), ["!noir: 1:7: unknown name 'y'"])
})

test('unchanged: a noir line typed alone gives what it gave before cns, type noir is a city command, and without the layer cns is not found', () => {
  const b = city()
  const s = replSession(host())
  const bare = replSession()
  for (const line of ['noir', 'noir words', 'noir asm print(1 + 2);', 'noir print(1);']) {
    assert.deepEqual(run(line, b, [], s), run(line, b, [], bare), line)
  }
  assert.equal(osOf(s).next(), null, 'each was the console\'s own: nothing went to the shell')
  assert.deepEqual(all('type noir', b, s), ['noir is a city command'])
  assert.deepEqual(texts(run('cns x', b, [], replSession())), ['!ash: cns: not found'])
})

/** The listing of `src` as compileProgram and listing give it (the test fails when it does not compile or list). */
function listingOf(src: string, plain: boolean, name = 'p.cns'): readonly string[] {
  const c = compileProgram(src, name)
  assert.ok(c.ok, name)
  const l = c.program.listing(plain)
  assert.ok(l.ok, name)
  return l.lines
}
/** A file as large as cns takes (32,767 bytes), of short lines that each compile to a few orders; and the program that writes it. */
const BIG = `let mut x = 0;\n${'x += 1;\n'.repeat(4094)}`
const MAKE_BIG = 'print("let mut x = 0;");\nfor i in 0..4094 { print("x += 1;"); }\n'
/** A file whose plain listing has a line of 392,754 characters (one print of 16,371 values), and the program that writes it. */
const WIDE = `let a = [[[[1; 1]; 1]; 1]; 1];\nprint(a${',a'.repeat(16_363)});\n`
const MAKE_WIDE = 'print("let a = [[[[1; 1]; 1]; 1]; 1];");\nput_byte(112); put_byte(114); put_byte(105); put_byte(110); put_byte(116); put_byte(40); put_byte(97);\nfor i in 0..16363 { put_byte(44); put_byte(97); }\nput_byte(41); put_byte(59); put_byte(10);\n'
/**
 * A file with a long plain listing: one print of a 250-deep array 15,749 times, a line of 19,749,264 characters; and
 * the program that writes it. It is not the longest a file can give: the checker refuses nesting past 256 levels only
 * where the source writes it, and a type it infers through a chain of fills (`let a2 = [a1; 1];`) can be deeper, so a
 * file of the same size lists in more (one found lists in 35,818,598 characters).
 */
const DEEP = `let a = ${'['.repeat(250)}1${'; 1]'.repeat(250)};\nprint(a${',a'.repeat(15_748)});\n`
const MAKE_DEEP = 'put_byte(108); put_byte(101); put_byte(116); put_byte(32); put_byte(97); put_byte(32); put_byte(61); put_byte(32);\nfor i in 0..250 { put_byte(91); }\nput_byte(49);\nfor i in 0..250 { put_byte(59); put_byte(32); put_byte(49); put_byte(93); }\nput_byte(59); put_byte(10);\nput_byte(112); put_byte(114); put_byte(105); put_byte(110); put_byte(116); put_byte(40); put_byte(97);\nfor i in 0..15748 { put_byte(44); put_byte(97); }\nput_byte(41); put_byte(59); put_byte(10);\n'
/** Writes big.cns (BIG) through the console, by a program, since the shell takes a heredoc of at most 256 lines. */
function putBig(b: TerminalBridge, s: ReplSession): void {
  put('mkbig.cns', MAKE_BIG, b, s)
  assert.deepEqual(all('cns mkbig.cns > big.cns; wc -c big.cns', b, s), [`${BIG.length} big.cns`])
}
const LIST_USAGE = '!usage: cnslist [-p] file'

test('cnslist: /bin/cnslist runs the native cnslist, which, type and Tab find it there, man finds its page, its example prints what the page says, and without the layer it is not found', () => {
  const b = city()
  const s = replSession(host())
  assert.deepEqual(all('cat /bin/cnslist', b, s), ['#!native cnslist'])
  assert.deepEqual(all('which cnslist', b, s), ['/bin/cnslist'])
  assert.deepEqual(all('type cnslist', b, s), ['cnslist is /bin/cnslist'])
  assert.deepEqual(all('man cnslist | head -n 2', b, s), ['NAME', '    cnslist - list the orders a Crimson Noir Script file compiles to'])
  assert.deepEqual(all('man -k orders', b, s), ['cnslist  list the orders a Crimson Noir Script file compiles to'])
  // Tab after cns offers each of the cns* names (they share a start); after cnsl it completes cnslist.
  assert.deepEqual(completeLine('cns', s), ['cns', 'cnsdebug', 'cnslist'])
  assert.deepEqual(completeLine('cnsl', s), ['cnslist'])
  const page = CNS_MANUAL.cnslist.split('\n')
  assert.deepEqual(all(page[page.indexOf('EXAMPLE') + 1].trim(), b, s), ['fn <main>() -> void  frame 0 stack 2', '; 1  print(1 + 2);', '0000  PUSH 1', '0002  PUSH 2', '0004  ADD_I32', '0006  PRINT 1 i32', '0009  RET 0'])
  const seeAlso = (name: string): string => { const l = CNS_MANUAL[name].split('\n'); return l[l.indexOf('SEE ALSO') + 1] }
  assert.deepEqual(['cns', 'cnslist', 'noir'].map(seeAlso), ['    cnsdebug, cnslist, noir, sh', '    cns, cnsdebug, noir, sh', '    cns, cnsdebug, cnslist, sh'])
  assert.deepEqual(texts(run('cnslist x', b, [], replSession())), ['!ash: cnslist: not found'])
})

test('cnslist: a file listed with its lines, -p as noir asm lists the same source, a #!/bin/cns file, and a file read from the input', () => {
  const b = city()
  const s = replSession(host())
  put('squares.cns', SQUARES, b, s)
  put('sum.cns', SUM, b, s)
  assert.deepEqual(all('cnslist squares.cns; echo $?', b, s), [...listingOf(SQUARES, false), '0'])
  assert.deepEqual(all('cnslist squares.cns | head -n 3', b, s), ['fn square(i32) -> i32  frame 1 stack 2', '; 2  n * n', '0000  LOAD_LOCAL 0 1'])
  // -p: exactly what noir asm prints for the same source typed at the prompt of a fresh console; and that noir asm line,
  // typed at this console, is the console's own and gives exactly what it gives without the layer.
  const asm = `noir asm ${SQUARES.replaceAll('\n', ' ')}`
  assert.deepEqual(all('cnslist -p squares.cns', b, s), texts(run(asm, b, [], replSession())))
  assert.deepEqual(run(asm, b, [], s), run(asm, b, [], replSession()))
  assert.equal(osOf(s).next(), null, 'nothing went to the shell')
  assert.deepEqual(all('cnslist -p squares.cns', b, s), listingOf(SQUARES, true))
  // A #!/bin/cns file: its first line is read as empty, so its notes keep the file's line numbers.
  assert.deepEqual(all('cnslist sum.cns | head -n 2', b, s), ['fn <main>() -> void  frame 2 stack 2', '; 3  let mut total = 0;'])
  // From the input, named as cns names it.
  assert.deepEqual(all("echo 'print(1 + 2);' | cnslist -p -", b, s), ['fn <main>() -> void  frame 0 stack 2', '0000  PUSH 1', '0002  PUSH 2', '0004  ADD_I32', '0006  PRINT 1 i32', '0009  RET 0'])
  assert.deepEqual(all("echo 'print(nope);' | cnslist -; echo $?", b, s), ["!(standard input):1:7: unknown name 'nope'", '!    print(nope);', '!          ^', '2'])
})

test('cnslist: each refusal cns gives for the same file, with cnslist\'s name, and its status; its own wrong calls; one file only; a listing that cannot be written, as cns', () => {
  const b = city()
  const s = replSession(host())
  put('bad.cns', BAD, b, s)
  put('w.cns', 'tune("physics.gravity", 2.0);\n', b, s)
  put('fill.cns', 'for i in 0..arg_i32(0) { put_byte(32); }\n', b, s)
  assert.deepEqual(all('cns fill.cns 32769 > big.cns; cns fill.cns 32768 > edge.cns; printf \'print(1);\\377\\n\' > ff.cns', b, s), [])
  for (const file of ['nope.cns', '/tmp', '/dev/zero', '/dev/null', '- < /dev/zero', 'big.cns', '- < big.cns', 'ff.cns', 'bad.cns', 'w.cns']) {
    const said = all(`cns ${file}; echo $?`, b, s)
    assert.equal(said[said.length - 1], '2', file)
    assert.deepEqual(all(`cnslist ${file}; echo $?`, b, s), said.map((l) => l.replace(/^!cns: /, '!cnslist: ')), file)
  }
  // Pinned as written, not only as cns has them.
  assert.deepEqual(all('cnslist big.cns; echo $?', b, s), ['!cnslist: big.cns: source too large (32769 bytes; the most is 32768)', '2'])
  assert.deepEqual(all('cnslist ff.cns; echo $?', b, s), ['!cnslist: ff.cns: not UTF-8 text', '2'])
  assert.deepEqual(all('cnslist /dev/zero; echo $?', b, s), ['!cnslist: /dev/zero: a device, not a file', '2'])
  assert.deepEqual(all('cnslist edge.cns; echo $?', b, s), ['fn <main>() -> void  frame 0 stack 0', '0000  RET 0', '0'])
  // Its own options.
  assert.deepEqual(all('cnslist; echo $?', b, s), [LIST_USAGE, '2'])
  assert.deepEqual(all('cnslist -x bad.cns; echo $?', b, s), ["!cnslist: unknown option '-x'", LIST_USAGE, '2'])
  assert.deepEqual(all('cnslist -t bad.cns; echo $?', b, s), ["!cnslist: unknown option '-t'", LIST_USAGE, '2'])
  assert.deepEqual(all('cnslist --plain bad.cns; echo $?', b, s), ["!cnslist: unknown option '--plain'", LIST_USAGE, '2'])
  assert.deepEqual(all('cnslist -p; echo $?', b, s), [LIST_USAGE, '2'])
  assert.deepEqual(all('cnslist edge.cns bad.cns; echo $?', b, s), ['!cnslist: only one file can be named', LIST_USAGE, '2'])
  assert.deepEqual(all('cnslist edge.cns -p; echo $?', b, s), ['!cnslist: only one file can be named', LIST_USAGE, '2'])
  assert.deepEqual(all('cnslist -pp -- edge.cns; echo $?', b, s), ['fn <main>() -> void  frame 0 stack 0', '0000  RET 0', '0'])
  // A listing that cannot be written: the kernel's message and 1, as cns gives for its output.
  put('squares.cns', SQUARES, b, s)
  assert.deepEqual(all('cns squares.cns > /dev/full; echo $?', b, s), ['!cns: no space left on device', '1'])
  assert.deepEqual(all('cnslist squares.cns > /dev/full; echo $?', b, s), ['!cnslist: no space left on device', '1'])
  assert.deepEqual(all('cnslist -p squares.cns > /dev/full; echo $?', b, s), ['!cnslist: no space left on device', '1'])
})

test('cnslist: nothing runs, the city is never read, and a file that would end or fail at once lists all the same', () => {
  const b = city()
  const s = replSession(host())
  put('city.cns', CITY, b, s)
  put('walls.cns', WALLS, b, s)
  put('stop.cns', 'print(1);\nexit(3);\nloop { }\n', b, s)
  b.tabled = 0
  assert.deepEqual(all('cnslist city.cns; echo $?', b, s), [...listingOf(CITY, false), '0'])
  assert.equal(b.tabled, 0, 'the city was not read')
  assert.deepEqual(all('cnslist stop.cns; echo $?', b, s), [...listingOf('print(1);\nexit(3);\nloop { }\n', false), '0'])
  assert.deepEqual(all('cnslist walls.cns; echo $?', b, s), [...listingOf(WALLS, false), '0'])
})

test('cnslist: a listing is written in pieces of whole lines, at most LIST_LINES lines and LIST_CHARS characters, a longer line in parts, never half a character', () => {
  assert.deepEqual([LIST_LINES, LIST_CHARS], [1024, 65536])
  const text = (lines: readonly string[]): string => lines.map((l) => `${l}\n`).join('')
  for (const [src, count] of [[BIG, 20], [WIDE, 22], [DEEP, 318], [SQUARES, 1]] as const) {
    const lines = listingOf(src, src === WIDE || src === DEEP)
    const parts = [...listPieces(lines)]
    assert.equal(parts.length, count, src.slice(0, 20))
    assert.equal(parts.join(''), text(lines))
    for (const part of parts) {
      assert.ok(part.length <= LIST_CHARS && part.split('\n').length - 1 <= LIST_LINES)
      assert.ok(part.endsWith('\n') || part.length === LIST_CHARS, 'only a part of a longer line ends inside it')
    }
  }
  // A character outside the BMP that a cut would part goes whole to the next part.
  const moon = '\u{1F319}'
  const parts = [...listPieces([`${'a'.repeat(LIST_CHARS - 1)}${moon}b`])]
  assert.deepEqual(parts.map((p) => p.length), [LIST_CHARS - 1, 4])
  assert.equal(parts[1], `${moon}b\n`)
  assert.deepEqual([...listPieces([])], [])
})

test('cnslist: one piece a turn, the rest of the system running between, the whole listing reaches a file, and the longest a pipe', () => {
  const b = city()
  const h = host()
  moving(h)
  const s = replSession(h)
  const os = osOf(s)
  putBig(b, s)
  const want = listingOf(BIG, false)
  const hex = (bytes: Uint8Array): string => Array.from(bytes, (x) => x.toString(16).padStart(2, '0')).join('')
  const text = (lines: readonly string[]): string => lines.map((l) => `${l}\n`).join('')
  // A clock that runs ten times as fast ends the first turn early; then, with the clock standing still and one call into
  // the kernel each time, each call is one turn of cnslist: one write (a piece) and one breath, never more.
  let reads = 0
  h.clock = () => h.t + 10 * ++reads
  assert.deepEqual(all('cnslist big.cns > l.txt', b, s), [])
  const own = (): { steps: number } | undefined => os.system.kernel.ps().find((p) => p.name === 'cnslist')
  assert.ok(own(), 'cnslist still lists')
  h.clock = () => h.t
  let turns = 0
  for (let before = own()!.steps; own() !== undefined && turns < 100; turns++) {
    os.system.run(1, Number.POSITIVE_INFINITY)
    const now = own()
    if (now === undefined) break
    assert.ok(now.steps - before <= 2, `${now.steps - before} calls in a turn`)
    before = now.steps
  }
  assert.ok(turns > 5 && turns < 100, `${turns} turns`)
  // A still clock again: each line below runs to its end in one pump.
  os.pump(LINE_MS)
  drained(os)
  assert.deepEqual(all('wc -l l.txt; sha256sum l.txt', b, s), [`${want.length} l.txt`, `${hex(sha256(new TextEncoder().encode(text(want))))}  l.txt`])
  // A line of 392,754 characters reaches the file whole, in parts the file joins.
  put('mkwide.cns', MAKE_WIDE, b, s)
  assert.deepEqual(all('cns mkwide.cns > wide.cns; wc -c wide.cns', b, s), [`${WIDE.length} wide.cns`])
  const wide = text(listingOf(WIDE, true))
  assert.deepEqual(all('cnslist -p wide.cns > w.txt; wc -c w.txt; sha256sum w.txt', b, s), [`${wide.length} w.txt`, `${hex(sha256(new TextEncoder().encode(wide)))}  w.txt`])
  // A listing of 20,108,250 characters goes through a pipe whole (no disk holds it).
  put('mkdeep.cns', MAKE_DEEP, b, s)
  assert.deepEqual(all('cns mkdeep.cns > deep.cns; wc -c deep.cns; cnslist -p deep.cns | wc -c', b, s), [`${DEEP.length} deep.cns`, '20108250'])
  // In the background, held by a reader that never reads, the prompt answers while it lists.
  moving(h)
  assert.match(all('cnslist big.cns | sleep 1000 &', b, s).join('\n'), /^\[1\] \d+$/)
  assert.deepEqual(all('echo hi', b, s), ['hi'])
  assert.deepEqual(all('stop %1; wait %1', b, s), [])
})

test('cnslist: Ctrl+C, stop and a closed pipe end it with 130, 143 and 141, from the kernel', () => {
  const b = city()
  const h = host()
  moving(h)
  const s = replSession(h)
  const os = osOf(s)
  putBig(b, s)
  all('cnslist big.cns', b, s)
  assert.equal(os.prompt, '', 'cnslist still lists')
  os.system.interrupt()
  os.pump(LINE_MS)
  drained(os)
  assert.equal(os.prompt, 'testhost:~# ')
  assert.deepEqual(all('echo $?', b, s), ['130'])
  // Stopped part way: a reader that never reads holds it at a full pipe, and stop ends the job there.
  assert.match(all('cnslist big.cns | sleep 1000 &', b, s).join('\n'), /^\[1\] \d+$/)
  assert.ok(os.system.kernel.ps().some((p) => p.name === 'cnslist' && p.why === 'pipe'), 'cnslist waits on the pipe')
  assert.deepEqual(all('stop %1; wait %1; echo $?', b, s), ['143'])
  assert.ok(!os.system.kernel.ps().some((p) => p.name === 'cnslist'), 'cnslist ended')
  assert.deepEqual(all("sh -c 'cnslist big.cns; echo $? >&2' | head -n 1", b, s), [listingOf(BIG, false)[0], '!141'])
})

test('cnslist: a control character inside a source line reaches the screen as a space, so each note there starts with ; and its line\'s number, and the runs are as before', () => {
  const b = city()
  const s = replSession(host())
  // A stray carriage return, old carriage-return line ends, backspaces in a comment, and an escape that would open a
  // sequence the screen eats.
  const bs = '\\010'.repeat(12)
  assert.deepEqual(all(`printf 'print(1);\\rprint(2);\\n' > cr.cns; printf 'let x = 1;\\rprint(x);\\rprint(x + 1);\\r' > mac.cns; printf 'print(7); // ${bs}(8);\\n' > bs.cns; printf 'print(1); //\\033]2;x\\n' > esc.cns`, b, s), [])
  assert.deepEqual(all('cnslist cr.cns | head -n 2', b, s), ['fn <main>() -> void  frame 0 stack 1', '; 1  print(1); print(2);'])
  assert.deepEqual(all('cnslist mac.cns | head -n 2', b, s), ['fn <main>() -> void  frame 0 stack 2', '; 1  let x = 1; print(x); print(x + 1);'])
  assert.deepEqual(all('cnslist bs.cns | head -n 2', b, s), ['fn <main>() -> void  frame 0 stack 1', `; 1  print(7); // ${' '.repeat(12)}(8);`])
  assert.deepEqual(all('cnslist esc.cns | head -n 2; echo $?', b, s), ['fn <main>() -> void  frame 0 stack 1', '; 1  print(1); // ]2;x', '0'])
  assert.deepEqual(all('cns cr.cns; cns mac.cns; cns bs.cns; cns esc.cns', b, s), ['1', '2', '1', '2', '7', '1'])
})

const DEBUG_USAGE = '!usage: cnsdebug [-i input] [-s steps] file [argument ...]'

test('cnsdebug: /bin/cnsdebug runs the native cnsdebug, which, type and Tab find it, man finds its page, its example shows what the page says, the page lists the words it lists, and without the layer it is not found', () => {
  const b = city()
  const s = replSession(host())
  assert.deepEqual(all('cat /bin/cnsdebug', b, s), ['#!native cnsdebug'])
  assert.deepEqual(all('which cnsdebug', b, s), ['/bin/cnsdebug'])
  assert.deepEqual(all('type cnsdebug', b, s), ['cnsdebug is /bin/cnsdebug'])
  assert.deepEqual(completeLine('cnsd', s), ['cnsdebug'])
  assert.deepEqual(all('man cnsdebug | head -n 2', b, s), ['NAME', '    cnsdebug - step through a run of a Crimson Noir Script file'])
  assert.deepEqual(all('man -k step', b, s).filter((l) => l.startsWith('cnsdebug')), ['cnsdebug  step through a run of a Crimson Noir Script file'])
  const page = CNS_MANUAL.cnsdebug.split('\n')
  const from = page.indexOf('EXAMPLE') + 1
  const example = page.slice(from, page.indexOf('', from)).map((l) => l.trim())
  assert.equal(example.length, 2)
  assert.deepEqual(all(example[0], b, s), [])
  assert.deepEqual(all(example[1], b, s), ['six.cns: stopped before its first order (words lists what you can type)', 'line 1 of <main>: let x = 6;', 'cnsdebug> step', 'line 2 of <main>: print(x * 7);', 'cnsdebug> show x', 'x: i32 = 6', 'cnsdebug> quit'])
  // The words on the page are the words cnsdebug lists, in the same words.
  const listed = all("echo words | cnsdebug six.cns | sed -n '4,20p'", b, s)
  assert.equal(listed.length, 17)
  const at = page.indexOf('      mark LINE|FN  stop before the code of a line, or the start of a fn')
  assert.deepEqual(page.slice(at, at + 17), listed.map((l) => `      ${l}`))
  // The page's numbers are the program's.
  for (const n of [QUANTUM, QUANTUM >> 3, WORD_LINE, WORD_LINE_READ, DEBUG_INPUT_MAX, 1_000_000]) assert.ok(CNS_MANUAL.cnsdebug.includes(String(n)), String(n))
  assert.deepEqual(texts(run('cnsdebug x', b, [], replSession())), ['!ash: cnsdebug: not found'])
})

test('cnsdebug: at the terminal the console shows cnsdebug> while it reads and a typed line is a word, never a command; away from it each line of words is shown after the prompt; an empty line repeats; a line over WORD_LINE bytes is refused; quit or the end of the words ends it', () => {
  const b = city()
  const s = replSession(host())
  const os = osOf(s)
  put('squares.cns', SQUARES, b, s)
  assert.deepEqual(all('cnsdebug squares.cns', b, s), ['squares.cns: stopped before its first order (words lists what you can type)', 'line 4 of <main>: let mut total = 0;'])
  assert.equal(os.prompt, DEBUG_PROMPT)
  assert.deepEqual(all('mark 7', b, s), ['mark 1 on line 7: total += square(i);'])
  assert.deepEqual(all('go', b, s), ['1 1', 'mark 1: line 7 of <main>: total += square(i);'])
  assert.deepEqual(all('', b, s), [], 'go is not repeated')
  assert.deepEqual(all('step', b, s), ['line 2 of fn square: n * n'])
  assert.deepEqual(all('', b, s), ['line 3 of fn square: }'])
  // A line that would be a command at the prompt is a word here.
  assert.deepEqual(all('ls /', b, s), ["no word 'ls': words lists them"])
  assert.deepEqual(all('stats', b, s), ["no word 'stats': words lists them"])
  assert.deepEqual(all('x'.repeat(WORD_LINE + 1), b, s), [`a line of words holds at most ${WORD_LINE} bytes`])
  assert.deepEqual(all('quit', b, s), [])
  assert.equal(os.prompt, 'testhost:~# ')
  assert.deepEqual(all('echo $?', b, s), ['0'])
  // In the background its group does not hold the terminal: its words end at once, and the prompt stays the shell's
  // (seventh review: it was left blank until the next typed line).
  const job = all('cnsdebug squares.cns < /dev/tty &', b, s)
  assert.deepEqual(job.slice(1), ['squares.cns: stopped before its first order (words lists what you can type)', 'line 4 of <main>: let mut total = 0;'])
  assert.match(job[0]!, /^\[1\] \d+$/)
  assert.equal(os.prompt, 'testhost:~# ')
  assert.deepEqual(all('wait; echo $?', b, s), ['0'])
  assert.equal(os.prompt, 'testhost:~# ')
  // Away from the terminal: each line after the prompt, then its answer; the end of the words ends it.
  assert.deepEqual(all(`printf 'mark 7\\ngo\\n\\nstep\\n\\n%s\\nhere\\n' ${'y'.repeat(WORD_LINE + 5)} | cnsdebug squares.cns; echo $?`, b, s), [
    'squares.cns: stopped before its first order (words lists what you can type)', 'line 4 of <main>: let mut total = 0;',
    'cnsdebug> mark 7', 'mark 1 on line 7: total += square(i);',
    'cnsdebug> go', '1 1', 'mark 1: line 7 of <main>: total += square(i);',
    'cnsdebug>',
    'cnsdebug> step', 'line 2 of fn square: n * n',
    'cnsdebug>', 'line 3 of fn square: }',
    `cnsdebug> ${'y'.repeat(WORD_LINE)}`, `a line of words holds at most ${WORD_LINE} bytes`,
    'cnsdebug> here', 'line 3 of fn square: }', 'next order: 0008  RET 1', 'steps so far: 24',
    '0',
  ])
  // Words read a byte at a time: what follows quit is left for the shell.
  assert.deepEqual(all("sh -c 'cnsdebug squares.cns > /dev/null; cat' << 'END'\nquit\nleft for cat\nEND", b, s), ['left for cat'])
  // A last line with no line end is a line.
  assert.deepEqual(all("printf 'go' | cnsdebug squares.cns | tail -n 2", b, s), ['14', 'the run ended with status 0 after 91 steps'])
  // A words file with CR LF line ends reads as one with LF: the echo drops the CR with the blanks at its end.
  assert.deepEqual(all("printf 'mark 7\\r\\ngo\\r\\nquit\\r\\n' | cnsdebug squares.cns | tail -n 5; echo $?", b, s), ['mark 1 on line 7: total += square(i);', 'cnsdebug> go', '1 1', 'mark 1: line 7 of <main>: total += square(i);', 'cnsdebug> quit', '0'])
  // The echo drops only the blanks the words are split on (space, tab, CR): a word that ends in another white space
  // character (a no-break space, an ideographic space, a form feed) is echoed with it, as its answer names it.
  assert.deepEqual(all("printf 'here \\t\\r\\nhere\\302\\240\\nquit\\343\\200\\200\\nquit\\n' | cnsdebug squares.cns | tail -n 9", b, s), [
    'cnsdebug> here', 'line 4 of <main>: let mut total = 0;', 'next order: 0000  PUSH 0', 'steps so far: 0',
    'cnsdebug> here\u00a0', "no word 'here\u00a0': words lists them",
    'cnsdebug> quit\u3000', "no word 'quit\u3000': words lists them",
    'cnsdebug> quit',
  ])
  assert.deepEqual(all("printf 'here\\f\\nquit\\n' | cnsdebug squares.cns | head -n 3 | tail -n 1 | wc -c", b, s), ['16'], 'cnsdebug> here, the form feed and the line end')
  // A line with no line end in its first WORD_LINE_READ bytes ends cnsdebug: the words never come.
  assert.deepEqual(all('cnsdebug squares.cns < /dev/zero; echo $?', b, s), ['squares.cns: stopped before its first order (words lists what you can type)', 'line 4 of <main>: let mut total = 0;', `!cnsdebug: a line of words with no line end in its first ${WORD_LINE_READ} bytes`, '2'])
  // A carriage return at a line's end is not counted against WORD_LINE, but it is one of those WORD_LINE_READ bytes: a
  // line of WORD_LINE_READ - 1 bytes then LF is read and refused as too long, and the words go on; the same line then
  // CR LF has no line end in its first WORD_LINE_READ bytes, and ends cnsdebug.
  put('fill.cns', 'for i in 0..arg_i32(0) { put_byte(120); }\nif arg_i32(1) == 1 { put_byte(13); }\nput_byte(10);\nprint(1234);\n', b, s)
  const filled = (cr: number): string[] => all(`cns fill.cns ${WORD_LINE_READ - 1} ${cr} > w.txt; cnsdebug squares.cns < w.txt > out.txt; echo $?; tail -n 3 out.txt | cut -c 1-40`, b, s)
  assert.deepEqual(filled(0), ['0', `a line of words holds at most ${WORD_LINE} bytes`, 'cnsdebug> 1234', "no word '1234': words lists them"])
  assert.deepEqual(filled(1), [`!cnsdebug: a line of words with no line end in its first ${WORD_LINE_READ} bytes`, '2', 'squares.cns: stopped before its first or', 'line 4 of <main>: let mut total = 0;'])
})

test('cnsdebug: each refusal cns gives for the same file, with cnsdebug\'s name; its own wrong calls; and -i\'s refusals; each with status 2', () => {
  const b = city()
  const s = replSession(host())
  put('bad.cns', BAD, b, s)
  put('w.cns', 'tune("physics.gravity", 2.0);\n', b, s)
  put('fill.cns', 'for i in 0..arg_i32(0) { put_byte(32); }\n', b, s)
  put('squares.cns', SQUARES, b, s)
  assert.deepEqual(all(`cns fill.cns 32769 > big.cns; printf 'print(1);\\377\\n' > ff.cns; cns fill.cns ${DEBUG_INPUT_MAX + 1} > big.txt; cns fill.cns ${DEBUG_INPUT_MAX} > edge.txt`, b, s), [])
  for (const file of ['nope.cns', '/tmp', '/dev/zero', '/dev/null', 'big.cns', 'ff.cns', 'bad.cns', 'w.cns']) {
    const said = all(`cns ${file}; echo $?`, b, s)
    assert.equal(said[said.length - 1], '2', file)
    assert.deepEqual(all(`cnsdebug ${file} < /dev/null; echo $?`, b, s), said.map((l) => l.replace(/^!cns: /, '!cnsdebug: ')), file)
  }
  assert.deepEqual(all('cnsdebug big.cns; echo $?', b, s), ['!cnsdebug: big.cns: source too large (32769 bytes; the most is 32768)', '2'])
  assert.deepEqual(all('cnsdebug; echo $?', b, s), [DEBUG_USAGE, '2'])
  assert.deepEqual(all('cnsdebug -x squares.cns; echo $?', b, s), ["!cnsdebug: unknown option '-x'", DEBUG_USAGE, '2'])
  assert.deepEqual(all('cnsdebug --go squares.cns; echo $?', b, s), ["!cnsdebug: unknown option '--go'", DEBUG_USAGE, '2'])
  assert.deepEqual(all('cnsdebug -s; echo $?', b, s), ["!cnsdebug: option '-s' needs a value", DEBUG_USAGE, '2'])
  assert.deepEqual(all('cnsdebug -i; echo $?', b, s), ["!cnsdebug: option '-i' needs a value", DEBUG_USAGE, '2'])
  for (const bad of ['abc', '0', '1000000001', '+5', '-1']) {
    assert.deepEqual(all(`cnsdebug -s ${bad} squares.cns; echo $?`, b, s), [`!cnsdebug: -s takes a whole number from 1 to 1000000000, not '${bad}'`, '2'], bad)
  }
  assert.deepEqual(all('cnsdebug - < squares.cns; echo $?', b, s), ['!cnsdebug: the program must be a file: the input holds the words', '2'])
  assert.deepEqual(all('cnsdebug -i - squares.cns; echo $?', b, s), ['!cnsdebug: -i must name a file: the input holds the words', '2'])
  assert.deepEqual(all('cnsdebug -i nope.txt squares.cns; echo $?', b, s), ['!cnsdebug: nope.txt: no such file or directory', '2'])
  assert.deepEqual(all('cnsdebug -i /dev/zero squares.cns; echo $?', b, s), ['!cnsdebug: /dev/zero: a device, not a file', '2'])
  assert.deepEqual(all('cnsdebug -i /tmp squares.cns; echo $?', b, s), ['!cnsdebug: /tmp: is a directory', '2'])
  assert.deepEqual(all('cnsdebug -i big.txt squares.cns; echo $?', b, s), [`!cnsdebug: big.txt: input too large (${DEBUG_INPUT_MAX + 1} bytes; the most is ${DEBUG_INPUT_MAX})`, '2'])
  assert.deepEqual(all('echo quit | cnsdebug -i edge.txt squares.cns | head -n 1; echo $?', b, s), ['squares.cns: stopped before its first order (words lists what you can type)', '0'])
  // Options stop at the file: the program's own arguments may start with '-'.
  put('args.cns', 'print(arg_count(), arg_i32(0));\n', b, s)
  assert.deepEqual(all("echo go | cnsdebug -s5000 -- args.cns -7 -i | sed -n '4p'", b, s), ['2 -7'])
})

test('cnsdebug: -i gives the program its whole input, -s its budget, and the status is the program\'s once it ended, 1 once it failed, 0 before', () => {
  const b = city()
  const s = replSession(host())
  put('sum.cns', SUM, b, s)
  put('walls.cns', WALLS, b, s)
  put('squares.cns', SQUARES, b, s)
  assert.deepEqual(all('seq 100 > nums.txt; echo go | cnsdebug -i nums.txt sum.cns | tail -n 2; echo go | cnsdebug -i nums.txt sum.cns > /dev/null; echo $?', b, s), ['5050', 'the run ended with status 3 after 716 steps', '3'])
  assert.deepEqual(all('cns -t sum.cns < nums.txt 2>&1 >/dev/null', b, s), ['-- 716 steps --'])
  assert.deepEqual(all('echo go | cnsdebug sum.cns 4 5 | tail -n 1; echo $?', b, s), ['the run ended with status 0 after 50 steps', '0'])
  assert.deepEqual(all('echo go | cnsdebug walls.cns > /dev/null; echo $?', b, s), ['!walls.cns:3: index 3 out of bounds (len 3)', '!      xs[i]', '!  in fn third, called from walls.cns:7', '1'])
  assert.deepEqual(all("printf 'go 5\\nquit\\n' | cnsdebug squares.cns > /dev/null; echo $?", b, s), ['0'])
  // exit(n) gives n & 255. A restart's new run is the one counted: a run that failed or ended, started again and then
  // left, gives 0.
  put('exits.cns', 'print(1);\nexit(arg_i32(0));\nprint(2);\n', b, s)
  assert.deepEqual(all('echo go | cnsdebug exits.cns 256 > /dev/null; echo $?; echo go | cnsdebug exits.cns -1 > /dev/null; echo $?', b, s), ['0', '255'])
  assert.deepEqual(all("printf 'go\\nrestart\\nquit\\n' | cnsdebug walls.cns > /dev/null 2>&1; echo $?; printf 'go\\nrestart\\n' | cnsdebug exits.cns 7 > /dev/null; echo $?", b, s), ['0', '0'])
  // -i joined to its value, as -s may be.
  assert.deepEqual(all('echo go | cnsdebug -inums.txt sum.cns | tail -n 1', b, s), ['the run ended with status 3 after 716 steps'])
  // The budget's failure: what cns -s 50 shows, then how the run stands; the words ended before a quit, so 1.
  const cns50 = ['squares.cns:3: step budget exhausted (50)', '    }', '  in fn square, called from squares.cns:7']
  assert.deepEqual(all('cns -s 50 squares.cns 2>&1 | tail -n 3', b, s), cns50)
  assert.deepEqual(all('echo go | cnsdebug -s 50 squares.cns 2>&1 | tail -n 4; echo go | cnsdebug -s 50 squares.cns > /dev/null 2>&1; echo $?', b, s), [...cns50, 'the run failed after 50 steps: calls, locals and show say how it stood', '1'])
})

test('cnsdebug: go runs in turns of QUANTUM steps and the rest of the system runs between them; Ctrl+C, stop and a closed pipe end it with 130, 143 and 141', () => {
  const b = city()
  const h = host()
  moving(h)
  const s = replSession(h)
  const os = osOf(s)
  put('spin.cns', 'let mut i = 0;\nloop {\n  i += 1;\n}\n', b, s)
  put('yes.cns', 'loop {\n  print(1);\n}\n', b, s)
  all('cnsdebug -s 1000000000 spin.cns', b, s)
  assert.equal(os.prompt, DEBUG_PROMPT)
  assert.deepEqual(all('go', b, s), [])
  assert.equal(os.prompt, '', 'go still runs')
  // A clock that stands still, and one call into the kernel each time: each is one turn of cnsdebug.
  h.clock = () => h.t
  const own = (): { steps: number } | undefined => os.system.kernel.ps().find((p) => p.name === 'cnsdebug')
  for (let i = 0; i < 12; i++) os.system.run(1, Number.POSITIVE_INFINITY)
  assert.ok(own(), 'still going')
  moving(h)
  os.system.interrupt()
  os.pump(LINE_MS)
  drained(os)
  assert.equal(os.prompt, 'testhost:~# ')
  assert.deepEqual(all('echo $?', b, s), ['130'])
  // Ctrl+C while it waits for a word.
  all('cnsdebug spin.cns', b, s)
  assert.equal(os.prompt, DEBUG_PROMPT)
  os.system.interrupt()
  os.pump(LINE_MS)
  drained(os)
  assert.deepEqual(all('echo $?', b, s), ['130'])
  assert.match(all('echo go | cnsdebug -s 1000000000 spin.cns > /dev/null &', b, s).join('\n'), /^\[1\] \d+$/)
  assert.deepEqual(all('echo hi', b, s), ['hi'])
  assert.deepEqual(all('stop %1; wait %1; echo $?', b, s), ['143'])
  assert.deepEqual(all("sh -c 'echo go | cnsdebug yes.cns; echo $? >&2' | head -n 1", b, s), ['yes.cns: stopped before its first order (words lists what you can type)', '!141'])
})

test('cnsdebug: at the console go runs at most QUANTUM steps a turn and over at most an eighth of that, a turn of cnsdebug to each turn of the system', () => {
  const b = city()
  const h = host()
  moving(h)
  const s = replSession(h)
  const os = osOf(s)
  // A line a pass, inside a fn, so over from <main> runs it through without arriving.
  put('count.cns', 'fn count(n: i32) {\n  let mut i = 0;\n  while i < n {\n    print(i);\n    i += 1;\n  }\n}\ncount(arg_i32(0));\n', b, s)
  // Its steps a pass, measured: what 1000 more passes cost.
  const stepsOf = (n: number): number => Number(/^-- (\d+) steps --$/.exec(all(`cns -t count.cns ${n} 2>&1 >/dev/null`, b, s).join('\n'))?.[1])
  const k = (stepsOf(2000) - stepsOf(1000)) / 1000
  assert.ok(k > 0, String(k))
  for (const [word, per] of [['go', QUANTUM], ['over', QUANTUM >> 3]] as const) {
    moving(h)
    all('cnsdebug -s 1000000000 count.cns 100000000', b, s)
    assert.equal(os.prompt, DEBUG_PROMPT)
    all(word, b, s)
    assert.equal(os.prompt, '', `${word} still runs`)
    // A clock that stands still, and one call into the kernel each time: each is one turn of cnsdebug, whose lines
    // are its passes: at most a turn's steps of them, and at least half that many.
    h.clock = () => h.t
    const shown: number[] = []
    for (let i = 0; i < 12; i++) shown.push(os.system.run(1, Number.POSITIVE_INFINITY).filter((e) => e.kind === 'out').length)
    const most = Math.ceil(per / k) + 1
    assert.ok(shown.every((n) => n <= most && n >= per / k / 2), `${word}: ${shown.join(' ')} lines a turn; at most ${most}`)
    moving(h)
    os.system.interrupt()
    os.pump(LINE_MS)
    drained(os)
    assert.deepEqual(all('echo $?', b, s), ['130'])
  }
})

test('cnsdebug: a line the program left part written ends before cnsdebug\'s own, whether the error output goes elsewhere, to the same file or to the terminal; the echo of a line too long ends on a whole character; the marks stop the run again after restart', () => {
  const b = city()
  const s = replSession(host())
  put('mixed.cns', 'put_byte(65); eprintln(2);\nprint(3);\n', b, s)
  put('squares.cns', SQUARES, b, s)
  const begun = ['mixed.cns: stopped before its first order (words lists what you can type)', 'line 1 of <main>: put_byte(65); eprintln(2);', 'cnsdebug> step']
  assert.deepEqual(all("printf 'step\\nquit\\n' | cnsdebug mixed.cns > out.txt 2> err.txt; cat out.txt; cat err.txt", b, s), [...begun, 'A', 'line 2 of <main>: print(3);', 'cnsdebug> quit', '2'])
  assert.deepEqual(all("printf 'step\\nquit\\n' | cnsdebug mixed.cns > both.txt 2>&1; cat both.txt", b, s), [...begun, 'A2', 'line 2 of <main>: print(3);', 'cnsdebug> quit'])
  assert.deepEqual(all('cnsdebug mixed.cns', b, s), begun.slice(0, 2))
  assert.deepEqual(all('step', b, s), ['A', '!2', 'line 2 of <main>: print(3);'])
  assert.deepEqual(all('quit', b, s), [])
  // 1,023 bytes and then a character of two: the cut at WORD_LINE bytes falls inside it, and the echo drops its start.
  const a = 'a'.repeat(WORD_LINE - 1)
  assert.deepEqual(all(`printf '%s\\303\\251bc\\nquit\\n' ${a} | cnsdebug squares.cns | tail -n 3`, b, s), [`cnsdebug> ${a}`, `a line of words holds at most ${WORD_LINE} bytes`, 'cnsdebug> quit'])
  assert.deepEqual(all(`printf '%s\\303\\251\\nquit\\n' ${'a'.repeat(WORD_LINE - 2)} | cnsdebug squares.cns | tail -n 3`, b, s), [`cnsdebug> ${'a'.repeat(WORD_LINE - 2)}é`, "no word '" + 'a'.repeat(40) + "...': words lists them", 'cnsdebug> quit'])
  assert.deepEqual(all("printf 'mark 6\\ngo\\nrestart\\ngo\\n' | cnsdebug squares.cns | tail -n 4", b, s), ['the run starts again', 'line 4 of <main>: let mut total = 0;', 'cnsdebug> go', 'mark 1: line 6 of <main>: print(i, square(i));'])
})

test('cnsdebug: through one pipe (2>&1 | cat) a part-written line ends at the program\'s error line, as at the terminal, and through two pipes it does not; an error output that takes no writes (2<&0 at the terminal) ends no line, so cnsdebug ends it; and a write that fails or words that cannot be read end it with the system\'s message and 1, as its page says', () => {
  const b = city()
  const s = replSession(host())
  put('mixed.cns', 'put_byte(65); eprintln(2);\nprint(3);\n', b, s)
  const begun = ['mixed.cns: stopped before its first order (words lists what you can type)', 'line 1 of <main>: put_byte(65); eprintln(2);', 'cnsdebug> step']
  const words = "printf 'step\\nquit\\n' | "
  assert.deepEqual(all(`${words}cnsdebug mixed.cns 2>&1 | cat`, b, s), [...begun, 'A2', 'line 2 of <main>: print(3);', 'cnsdebug> quit'])
  assert.deepEqual(all(`${words}cnsdebug mixed.cns 2>&1 | tee both.txt > /dev/null; cat both.txt`, b, s), [...begun, 'A2', 'line 2 of <main>: print(3);', 'cnsdebug> quit'])
  // The error output into a pipe of its own, or a file, is a place of its own.
  assert.deepEqual(all(`{ ${words}cnsdebug mixed.cns 2>&1 >&3 | cat > err.txt; } 3>&1 | cat; cat err.txt`, b, s), [...begun, 'A', 'line 2 of <main>: print(3);', 'cnsdebug> quit', '2'])
  assert.deepEqual(all(`${words}cnsdebug mixed.cns 2> err.txt | cat; cat err.txt`, b, s), [...begun, 'A', 'line 2 of <main>: print(3);', 'cnsdebug> quit', '2'])
  // The keyboard's end takes no writes: the program's error line is lost, and the line it left part written is ended.
  assert.deepEqual(all('cnsdebug mixed.cns 2<&0', b, s), begun.slice(0, 2))
  assert.deepEqual(all('step', b, s), ['A', 'line 2 of <main>: print(3);'])
  assert.deepEqual(all('quit', b, s), [])
  // A write that fails, or words that cannot be read, end it as the kernel ends any program.
  assert.deepEqual(all("printf 'quit\\n' | cnsdebug mixed.cns > /dev/full; echo $?", b, s), ['!cnsdebug: no space left on device', '1'])
  assert.deepEqual(all('cnsdebug mixed.cns <&-; echo $?', b, s), [...begun.slice(0, 2), '!cnsdebug: bad file descriptor', '1'])
  assert.ok(CNS_MANUAL.cnsdebug.replace(/\s+/g, ' ').includes("1, with the system's message, when what it writes could not be written or its words could not be read (a full disk, a closed descriptor)."))
})

test('cnsdebug: its page and the language\'s page say what it does: which words say where the run stands, what an answer repeats, how the run comes to a loop\'s line, and when a line of words gives status 2 (only away from the terminal)', () => {
  const b = city()
  const s = replSession(host())
  put('squares.cns', SQUARES, b, s)
  put('walls.cns', WALLS, b, s)
  const page = CNS_MANUAL.cnsdebug.replace(/\s+/g, ' ')
  const doc = readFileSync(DOC, 'utf8').replace(/\s+/g, ' ')
  assert.ok(page.includes('After each word that runs the program, and after here and restart, cnsdebug says where the run stands.'), 'the page')
  assert.ok(doc.includes('After each word that runs the program (`go`, `step`, `over`, `out`, `order`, and an empty line that repeats one) and after `here` and `restart`, it says where the run stands'), 'the language\'s page')
  assert.ok(doc.includes('an answer repeats at most 40 characters of a word, a number or a name it does not know, and shows a name, a type, an order or a source line cut after 120 characters'))
  assert.ok(doc.includes('at a line of words with no line end in its first 65,536 bytes, and after an internal error'))
  // Only away from the terminal: there a typed line is read whole, however long, and refused (sixth review).
  assert.ok(page.includes('A line of words holds at most 1024 bytes, and away from the terminal one with no line end in its first 65536 bytes ends cnsdebug.'))
  assert.ok(page.includes('2 away from the terminal at a line of words with no line end in its first 65536 bytes, and after an internal error.'))
  assert.ok(doc.includes('away from the terminal at a line of words with no line end in its first 65,536 bytes, and after an internal error'))
  assert.deepEqual(all('cnsdebug squares.cns', b, s), ['squares.cns: stopped before its first order (words lists what you can type)', 'line 4 of <main>: let mut total = 0;'])
  assert.deepEqual(all('x'.repeat(WORD_LINE_READ + 1), b, s), [`a line of words holds at most ${WORD_LINE} bytes`])
  assert.deepEqual(all('here', b, s), ['line 4 of <main>: let mut total = 0;', 'next order: 0000  PUSH 0', 'steps so far: 0'])
  assert.deepEqual(all('quit', b, s), [])
  assert.deepEqual(all('echo $?', b, s), ['0'])
  assert.ok(doc.includes("So a mark on a loop's line stops at a `while`'s compare each time it runs; and before a `for` starts, then at its compare each time it runs when it is written on one line, or at its step after each pass when its body has lines of its own."))
  // Seventh review: a break whose loop's block ends on its line comes to the code after the loop there a second time;
  // a loop inside a query's where comes to its line on each pass (stepper.test.ts holds both); locals shows each name
  // once; and a way that gave up begins again where the run stands.
  assert.ok(doc.includes("(not after a `return;` or `continue;` in it, nor after a `break;` but in the layout below)"))
  assert.ok(!doc.includes("(not after a `return;`, `break;` or `continue;` in it)"))
  assert.ok(doc.includes("the jump past the `if`'s block lands on the loop's step or jump back instead, and the run comes to the loop's line."))
  assert.ok(doc.includes("a loop that ends by a `break;` on that line (`break; } print(n);`, or `break; } } print(n);` from an `if`'s block) has come to the line already, so the run comes to it a second time there, answered `line N` (the start of a stretch), not `part way through`, and `step` and a mark on the line stop at both."))
  assert.ok(doc.includes('only a loop written inside the `where` comes to its own line again, on each pass, as any loop does.'))
  assert.ok(doc.includes('| `locals` | each parameter and local of the running fn that holds a value where the run stands, each name once: where a block or a `for` inside the fn names one again, only the inner one, which `show` reads too |'))
  assert.ok(page.includes('locals each name once: where a block or a for names one again, only the inner one, which show reads too.'))
  assert.ok(doc.includes('Each begins where the run stands, a repeat too: after `over` or `out` gives up inside a call (`still on line 3 of fn spin after 1000000 steps: ...`), another `over` starts inside that call and stops at its next line, and `out` runs until the fn the run stands in returns.'))
  assert.ok(page.includes('say where the run still is; the next one begins there, so after over gives up inside a call, the next over stops inside it, and out runs until the fn the run stands in returns.'))
  // Eighth review: a mark stops out on the way, as it stops go and over (stepper.test.ts holds it); the CHANGELOG says a
  // `loop {` line is come to only after a pass that runs to the end of its body, as the language's page does; and
  // WORD_LINE's comment says what readWords does with a longer line away from the terminal.
  assert.ok(doc.includes('| `out` | run until the running fn has returned (a mark still stops it, in that fn or in a call it makes); refused in `<main>` |'))
  assert.ok(page.includes('over and out stop at a mark on the way, as go does, so out can stop before the running fn returns.'))
  const changelog = readFileSync(CHANGELOG, 'utf8').replace(/\s+/g, ' ')
  assert.ok(changelog.includes('a `loop {` line with its body below it at its jump back, after each pass that runs to the end of its body, a statement before the loop on that line or not;'))
  assert.ok(doc.includes('after each pass that runs to the end of the body'))
  const source = readFileSync(new URL('./cnsbin.ts', import.meta.url), 'utf8').replace(/\n \* /g, ' ')
  assert.ok(source.includes('The most bytes a line of words may hold; a longer line is refused, but away from the terminal one that runs on for WORD_LINE_READ bytes with no line end ends cnsdebug instead.'))
  assert.ok(!source.includes('a longer line is read to its end and refused'))
  // The words that neither run the program nor are here or restart say nothing of where it stands.
  const said = all("printf 'mark 7\\nmarks\\nshow total\\nlocals\\nglobals\\ncalls\\nlines 1\\nunmark 1\\nwords quit\\nquit\\n' | cnsdebug squares.cns", b, s)
  assert.deepEqual(said.slice(2).filter((l) => /^(part way through )?line \d+ of /.test(l)), ['line 4 of <main>: let mut total = 0;'], 'only calls names the line, as its answer')
  // A last line of words with no line end is read: the status is the run's own.
  assert.deepEqual(all("printf 'go' | cnsdebug walls.cns > /dev/null 2>&1; echo $?; printf 'quit' | cnsdebug walls.cns > /dev/null; echo $?", b, s), ['1', '0'])
})

test('cnsdebug: one snapshot of the city for a program that reads it, taken at the start and kept for every restart; none for one that does not', () => {
  const b = city()
  const s = replSession(host())
  put('city.cns', CITY, b, s)
  put('squares.cns', SQUARES, b, s)
  b.tabled = 0
  assert.deepEqual(all("printf 'go\\nrestart\\ngo\\nrestart\\ngo\\n' | cnsdebug city.cns | grep -v '^cnsdebug> '", b, s), [
    'city.cns: stopped before its first order (words lists what you can type)', 'line 1 of <main>: print(query cars where speed > 5.0);',
    '1', 'the run ended with status 0 after 14 steps',
    'the run starts again', 'line 1 of <main>: print(query cars where speed > 5.0);',
    '1', 'the run ended with status 0 after 14 steps',
    'the run starts again', 'line 1 of <main>: print(query cars where speed > 5.0);',
    '1', 'the run ended with status 0 after 14 steps',
  ])
  assert.equal(b.tabled, 1, 'one read of the city')
  all('echo go | cnsdebug squares.cns', b, s)
  assert.equal(b.tabled, 1, 'none for a program that does not read it')
  // A read that fails is the run's error, as for cns: nothing ran, 1, and no word was read.
  b.soa = { tables: () => { throw new Error('the columns are being rebuilt') } }
  assert.deepEqual(all("printf 'go\\nleft for cat\\n' | sh -c 'cnsdebug city.cns; echo $?; cat'", b, s), ["!city.cns: the city's tables could not be read: the columns are being rebuilt", '1', 'go', 'left for cat'])
})

test('cnsdebug: words from a file read as words from a pipe; nothing past the line of the last word it took is read from the input; a line of exactly WORD_LINE bytes is a word; and a console command typed alone is still the console\'s own', () => {
  const b = city()
  const s = replSession(host())
  const os = osOf(s)
  put('squares.cns', SQUARES, b, s)
  put('words.txt', 'mark square\ngo\n\nlocals\nstep\n\ncalls\nquit\n', b, s)
  const piped = all('cat words.txt | cnsdebug squares.cns; echo $?', b, s)
  assert.deepEqual(piped, [
    'squares.cns: stopped before its first order (words lists what you can type)', 'line 4 of <main>: let mut total = 0;',
    'cnsdebug> mark square', 'mark 1 on fn square, line 2: n * n',
    'cnsdebug> go', 'mark 1: line 2 of fn square: n * n',
    'cnsdebug>',
    'cnsdebug> locals', 'n: i32 = 1',
    'cnsdebug> step', 'line 3 of fn square: }',
    'cnsdebug>', '1 1', 'line 7 of <main>: total += square(i);',
    'cnsdebug> calls', 'line 7 of <main>: total += square(i);',
    'cnsdebug> quit',
    '0',
  ])
  assert.deepEqual(all('cnsdebug squares.cns < words.txt; echo $?', b, s), piped)
  // Read a byte at a time: what follows the line of quit is left for the next reader, after a long line too, and a
  // refusal before the first word reads none.
  put('rest.txt', 'quit\nleft for cat\n', b, s)
  assert.deepEqual(all("sh -c 'cnsdebug squares.cns > /dev/null; cat' < rest.txt", b, s), ['left for cat'])
  assert.deepEqual(all(`printf 'go 5\\n%s\\nstep\\nquit\\nleft in the pipe\\n' ${'y'.repeat(WORD_LINE + 5)} | sh -c 'cnsdebug squares.cns > /dev/null; cat'`, b, s), ['left in the pipe'])
  assert.deepEqual(all("printf 'quit\\n' | sh -c 'cnsdebug nope.cns; cat'", b, s), ['!cnsdebug: nope.cns: no such file or directory', 'quit'])
  // WORD_LINE bytes are a word (an unknown one, its echo cut); one more is refused whole.
  const z = 'z'.repeat(WORD_LINE)
  assert.deepEqual(all(`printf '%s\\n%sz\\n' ${z} ${z} | cnsdebug squares.cns | tail -n 4`, b, s), [`cnsdebug> ${z}`, `no word '${'z'.repeat(40)}...': words lists them`, `cnsdebug> ${z}`, `a line of words holds at most ${WORD_LINE} bytes`])
  // With CR LF line ends the same: the carriage return before a line end is a blank and no byte of the words, so
  // WORD_LINE bytes and a CR LF are a word, one more byte is refused, and so is a CR with a byte after it.
  assert.deepEqual(all(`printf '%s\\r\\n%sz\\r\\n%s\\rz\\r\\nquit\\r\\n' ${z} ${z} ${z} | cnsdebug squares.cns | tail -n 7`, b, s), [`cnsdebug> ${z}`, `no word '${'z'.repeat(40)}...': words lists them`, `cnsdebug> ${z}`, `a line of words holds at most ${WORD_LINE} bytes`, `cnsdebug> ${z}`, `a line of words holds at most ${WORD_LINE} bytes`, 'cnsdebug> quit'])
  put('here.txt', `here${' '.repeat(WORD_LINE - 4)}\r\nquit\r\n`, b, s)
  assert.deepEqual(all('cnsdebug squares.cns < here.txt | tail -n 5', b, s), ['cnsdebug> here', 'line 4 of <main>: let mut total = 0;', 'next order: 0000  PUSH 0', 'steps so far: 0', 'cnsdebug> quit'])
  all('cnsdebug squares.cns', b, s)
  assert.deepEqual(all(z, b, s), [`no word '${'z'.repeat(40)}...': words lists them`])
  assert.deepEqual(all('stats', b, s), ["no word 'stats': words lists them"])
  assert.deepEqual(all('quit', b, s), [])
  // Inside cnsdebug a console command is a word; typed alone at the prompt it is the console's own, as without the layer.
  const bare = replSession()
  for (const line of ['stats', 'laws', 'noir', 'noir words', 'noir asm print(1 + 2);', 'noir print(1);']) {
    assert.deepEqual(run(line, b, [], s), run(line, b, [], bare), line)
  }
  assert.equal(os.next(), null, 'each was the console\'s own: nothing went to the shell')
})

/** The language's page, whose section "Programs in files" the last test runs. */
const DOC = new URL('../../../docs/crimson-noir-script.md', import.meta.url)
const CHANGELOG = new URL('../../../CHANGELOG.md', import.meta.url)

/** What a line put on the screen, both outputs together as the terminal shows them: its result, then what the layer had queued. */
function screen(line: string, b: TerminalBridge, s: ReplSession): string[] {
  const out = run(line, b, [], s).lines.map((l) => l.text)
  const os = osOf(s)
  for (let r = os.next(); r !== null; r = os.next()) out.push(...r.lines.map((l) => l.text))
  return out
}

test('docs are tests: every example of "Programs in files" in docs/crimson-noir-script.md runs and shows what the page shows', () => {
  const doc = readFileSync(DOC, 'utf8')
  const from = doc.indexOf('\n## Programs in files\n')
  assert.ok(from >= 0, 'the page has the section')
  const to = doc.indexOf('\n## ', from + 1)
  const lines = doc.slice(from, to < 0 ? doc.length : to).split('\n')
  // The console alone: no city, so every table is empty, as the section says.
  const b = offlineBridge(BRAND)
  const s = replSession(host())
  let files = 0
  let typed = 0
  /** Typed lines that run cnslist: the part "Listing one: cnslist" is typed into this console after the parts above. */
  let listed = 0
  /** Typed lines that run cnsdebug: the part "Stepping through one: cnsdebug" comes after the listing. */
  let debugged = 0
  for (let i = 0; i < lines.length; i++) {
    const open = /^```(.*)$/.exec(lines[i])
    if (open === null) continue
    const close = lines.indexOf('```', i + 1)
    assert.ok(close > i, `the fence on the section's line ${i + 1} is closed`)
    const body = lines.slice(i + 1, close)
    const file = /^cns ([a-z0-9]+\.cns)$/.exec(open[1])
    if (file !== null) {
      // A file: written as it stands, each line ended.
      put(file[1], body.map((l) => `${l}\n`).join(''), b, s)
      files++
    } else {
      // A transcript: each '$ ' line is typed, and the lines under it, up to the next, are what it shows.
      assert.equal(open[1], 'console', `a fence is a file (\`\`\`cns name.cns) or a transcript (\`\`\`console), not \`\`\`${open[1]}`)
      assert.ok(body.length > 0 && body[0].startsWith('$ '), `the transcript on the section's line ${i + 1} starts with a typed line`)
      for (let k = 0; k < body.length;) {
        let next = k + 1
        while (next < body.length && !body[next].startsWith('$ ')) next++
        assert.deepEqual(screen(body[k].slice(2), b, s), body.slice(k + 1, next), body[k])
        typed++
        if (/\bcnslist\b/.test(body[k])) listed++
        if (/\bcnsdebug\b/.test(body[k])) debugged++
        k = next
      }
    }
    i = close
  }
  assert.ok(files >= 8 && typed >= 15, `${files} files written and ${typed} lines typed`)
  assert.ok(listed >= 6, `${listed} typed lines run cnslist`)
  assert.ok(debugged >= 4, `${debugged} typed lines run cnsdebug`)
})
