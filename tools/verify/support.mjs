#!/usr/bin/env node
// Copyright (c) 2026 Julian Cassius Subban
// SPDX-License-Identifier: MIT
// Auxiliary tooling of Crimson Noir OS / Agent City, open source under the MIT License (LICENSES/MIT.txt).
/**
 * Why does this file exist? The product is meant to run everywhere: a web copy in every browser, apps for five
 * systems, a launcher for NixOS, and an operating system that boots under UEFI on three kinds of processor. Most of
 * that cannot be tried on real machines here, so the honest question is not "does it work on X" but "what shows that
 * it works on X, and what does not". tools/verify/support.json answers it platform by platform, for nine kinds of
 * proof, and this holds the answer to the repository so it cannot drift into a boast:
 *   node tools/verify/support.mjs           check the data and the manual's table (CI runs it through
 *                                           src/supportTable.test.ts with every test run); exit 1 on a problem
 *   node tools/verify/support.mjs --write   write the table into MANUAL.md, between its two marker lines
 *   node tools/verify/support.mjs --table   print the table
 * The rule it enforces: a cell may say that CI shows something ("ci", or "partial" for a part or a stand-in) only
 * while it names the check, and the check is still there. A proof names a file and a text that stands on exactly one
 * live line of it, so that removing the check is noticed.
 *   In a workflow the line is one of the named job: a step's name, the `uses:` line of a job that calls another
 *   workflow, a build-target entry, a line of a step's script. A comment does not count, at the start of a line or
 *   after it, and neither does a step or a job switched off with `if: false`, bare, quoted or as an expression.
 *   In any other file the line is a test's title, a scenario's check or a line of a script. A comment does not
 *   count: a line that starts with the comment mark of the file's kind, or any line of a block comment opened on a
 *   line of its own. Nor does a test that is skipped on that line or can be (`.skip(`, `.todo(`, a skip or todo
 *   option). Such a proof also names, under `via`, the step that runs the file: one of the data's `runs`, which say
 *   once for each step which files it runs and by which lines (the step's own command, then the line of the script
 *   that command reaches), each of them anchored like a proof. A Rust test marked `#[ignore]` counts only under a
 *   step whose lines ask for those tests (`--ignored`), and such a step counts for no other test of the file.
 * "ci" needs one proof in a workflow that runs for pull requests or on main, not only for a tag, on a schedule or by
 * hand; a workflow whose `on:` this cannot read is reported, not guessed. "hand" is a run on a real device that no
 * check repeats, anchored to the sentence of a document that records it; the table's own lines in the manual do not
 * count, and a document is never the proof of a "ci" or a "partial". "none" must say what would show it. A real
 * device is never "ci": a hosted runner is not the owner's phone. When a step is renamed or a test deleted, the
 * proof no longer anchors and the run fails, so the table is corrected in the same change.
 * What it cannot do: it holds a claim to a line of text. It cannot tell whether the check still runs as it did when
 * the row was written, nor whether the check proves as much as the sentence beside it says. In particular: `via`
 * holds a proof to a file the step runs, not to the part of that file the step's own switches select (`--only`,
 * `--packaged`); a comment after code on its line, a block comment opened after code and a string that spans lines
 * are not seen; of a workflow's `on:` the events, a pull request's types and a push's branches and tags are read,
 * not its path filters, nor which workflow a `workflow_run` follows, nor a job's or step's `if:` other than a plain
 * false. That reading is not this tool's: it is made when the row is written and again whenever the check changes.
 * What each proof is said to show (`what`) is kept in the data, for whoever reads the row there; the manual prints
 * where each proof is.
 * What breaks if it is removed? The manual's table of what is proven goes stale the first time a workflow changes,
 * and nobody is told.
 */
import { readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('../..', import.meta.url))

/** The data: what is proven on which platform, and by which check. */
export const DATA = 'tools/verify/support.json'
/** The document that carries the table, between BEGIN and END. */
export const MANUAL = 'MANUAL.md'
export const BEGIN = '<!-- support-table: begin (written by `node tools/verify/support.mjs --write` from tools/verify/support.json; edit that file, not these lines) -->'
export const END = '<!-- support-table: end -->'
/** The table's own data and its test: any text stands on a line of them, so neither can anchor a proof. */
const OWN = Object.freeze({ [DATA]: 'data', 'src/supportTable.test.ts': 'test' })

/** The nine kinds of proof, in the table's order: the column's heading, and the question a cell answers. */
export const KINDS = Object.freeze([
  { id: 'build', head: 'Built', asks: 'CI builds this platform\'s copy from the commit' },
  { id: 'package', head: 'Package checked', asks: 'CI opens what it built or published and checks what is inside' },
  { id: 'start', head: 'Started', asks: 'CI starts it and sees it come up' },
  { id: 'keys', head: 'Keys and mouse', asks: 'CI presses keyboard or mouse controls in it and sees the effect' },
  { id: 'touch', head: 'Touch', asks: 'CI drives its touch controls and sees the effect' },
  { id: 'pad', head: 'Gamepad', asks: 'CI drives a gamepad in it and sees the effect' },
  { id: 'scale', head: 'Auto-scaling', asks: 'CI runs its auto-scaling decisions: quality tier, sizes, tutorial wording, default model' },
  { id: 'model', head: 'Default model', asks: 'CI shows the default local model is carried and answers' },
  { id: 'hardware', head: 'Real device', asks: 'a recorded run on a real device shows it working' },
])
/** A cell's state, and the word the table prints for it. */
export const STATES = Object.freeze({ ci: 'yes', partial: 'in part', hand: 'by hand', none: 'no', na: 'n/a' })
/** What each word means, printed under the table. */
const MEANS = Object.freeze({
  ci: 'a check named in the data shows it for this platform, in a workflow that runs for pull requests or on main (not only for a tag, on a schedule or by hand); the note says when that is not every change',
  partial: 'a named check shows a part of it, or shows it in a stand-in (a desktop browser set to a phone\'s size, a test fed a device\'s readings, an emulator); the note says which',
  hand: 'a sentence in this repository records a run on a real device, and no check repeats it; the note says what was run and what the sentence leaves out',
  none: 'nothing shows it; the note says what would',
  na: 'the question does not apply to this platform; the note says why',
})
const WORKFLOW = /^\.github\/workflows\/[^/]+\.ya?ml$/
/** A line of a workflow that is only a comment: a step someone commented out is not a step. */
const COMMENT = /^\s*#/
/**
 * How a comment is written, by the file's kind: `slashes` for `//` lines, `blocks` for a block opened by a line that
 * starts with a slash and a star, `hash` for `#` lines. A kind this does not know gets all three, with `#[` and `#!`
 * left as code and a line that starts with a star taken for a comment's.
 */
const MARKS_OF = [
  [/\.(?:[cm]?[jt]sx?|rs|c|h|cc|cpp|go|java|kt|swift|wgsl|css)$/, { slashes: true, blocks: true }],
  [/\.nix$/, { hash: true, blocks: true }],
  [/\.(?:sh|bash|py|toml|ya?ml|ps1|rb|pl|cfg|ini)$|(?:^|\/)(?:Dockerfile|Makefile)[^/]*$/, { hash: true }],
]
const ANY_MARK = { slashes: true, blocks: true, hash: true, loose: true }
/** A test switched off, or one that can be, on the line that names it: `.skip(`, `.todo(`, `xit(`, or a skip or
 *  todo option that is not a plain false. (Rust's `#[ignore]` is read apart: a step may ask for just those tests.) */
const SKIPPED = /\b(?:test|it|describe|suite)\.(?:skip|todo)\(|\bx(?:it|test|describe)\(|\b(?:skip|todo)["']?\s*:(?!\s*false\b)/
/** `if: false` as a workflow writes it: bare, quoted or as an expression. */
const FALSE = String.raw`(['"]?)(?:false|\$\{\{\s*false\s*\}\})\1`
/** A job switched off under its name, and a step (whose `if:` may stand on its dash line). */
const JOB_OFF = new RegExp(String.raw`^\s*if:\s*${FALSE}\s*$`)
const STEP_OFF = new RegExp(String.raw`^\s*(?:-\s+)?if:\s*${FALSE}\s*$`)
/** What would end or reopen the manual's section if a text carried it there. */
const MARKS = /<!--|-->|support-table:/
/**
 * A word Markdown reads as the start of a block when a line begins with it: a list item, a heading or the line under
 * one, a rule, a quotation, a fence, a tag.
 */
const OPENER = /^(?:(?:[+*]|[-=]+|[_*]{3,}|#{1,6}|\d+[.)])$|[<>]|`{3}|~{3})/
/** What Markdown would read as markup in a sentence written for the table: emphasis, a code span, an escape, a tag. */
const MARKUP = /[*`\\]|__|~~|<[A-Za-z/!?]/
const ID = /^[a-z0-9-]+$/
const NOTE = 160
const WHAT = 200
const WIDTH = 117

const linesOf = (text) => String(text).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n')
const depth = (line) => line.length - line.trimStart().length
const empty = (line) => line.trim() === '' || COMMENT.test(line)
/** A workflow line without the comment at its end: what is written after ` #` is not part of the step. */
const bare = (line) => line.replace(/\s+#.*$/, '')
const keysOf = (thing, allowed, label) => Object.keys(thing).filter((k) => !allowed.includes(k)).map((k) => `${label}: ${JSON.stringify(k)} is not a field here (${allowed.join(', ')}), so what it says would be lost`)

/** The lines of a workflow that belong to one job (its key under `jobs:` and everything below it), or null. */
export function jobBlock(yaml, job) {
  const lines = linesOf(yaml)
  const jobs = lines.findIndex((l) => /^jobs:\s*(#.*)?$/.test(l))
  if (jobs < 0) return null
  let end = lines.length
  for (let i = jobs + 1; i < lines.length; i++) if (/^\S/.test(lines[i]) && !lines[i].startsWith('#')) { end = i; break }
  const key = new RegExp(`^ {2}${String(job).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}:\\s*(#.*)?$`)
  const at = lines.findIndex((l, i) => i > jobs && i < end && key.test(l))
  if (at < 0) return null
  let stop = end
  for (let i = at + 1; i < end; i++) if (/^ {2}\S/.test(lines[i]) && !/^ {2}#/.test(lines[i])) { stop = i; break }
  return lines.slice(at, stop)
}

/** How far in a job's own settings stand: the depth of the first line under its name. */
const keyDepth = (block) => { const first = block.find((l, i) => i > 0 && !empty(l)); return first === undefined ? depth(block[0]) + 2 : depth(first) }
const dashed = (line) => /^-(?:\s|$)/.test(line.trimStart())

/**
 * The step that holds line `at` of a job's block: where the item of the job's `steps:` list starts and where it
 * ends, as indexes into the block. Null when the line is in no step (a job's own setting, a build-target entry).
 * False when the job has steps and this cannot read them (a list written on the key's own line or under a name of
 * its own, an item whose dash stands alone): the caller then says so, since it cannot tell which step a line is in.
 */
export function stepAround(block, at) {
  const key = keyDepth(block)
  const steps = block.findIndex((l, i) => i > 0 && depth(l) === key && !COMMENT.test(l) && /^\s*(?:steps|'steps'|"steps")\s*:/.test(l))
  if (steps < 0 || at < steps) return null
  if (!/^\s*steps:$/.test(bare(block[steps]).trimEnd())) return false
  if (at === steps) return null
  const first = block.findIndex((l, i) => i > steps && !empty(l))
  if (first < 0) return null
  if (!dashed(block[first])) return depth(block[first]) > key ? false : null
  const item = depth(block[first])
  let start = -1
  for (let i = first; i <= at; i++) {
    if (empty(block[i])) continue
    if (depth(block[i]) < item || (depth(block[i]) === item && !dashed(block[i]))) return null
    if (depth(block[i]) === item) start = i
  }
  if (block[start].trim() === '-') return false
  let end = block.length
  for (let i = start + 1; i < block.length; i++) if (!empty(block[i]) && depth(block[i]) <= item) { end = i; break }
  return { start, end }
}

const unquoted = (word) => word.trim().replace(/^(['"])(.*)\1$/, '$2')
/** The keys of a mapping written on one line, `{ a: 1, b: [x] }`, each with the text that follows it. */
const flowKeys = (text) => new Map([...text.matchAll(/[{,]\s*['"]?([A-Za-z_-]+)['"]?\s*:([^,}]*(?:\[[^\]]*\])?)/g)].map((m) => [m[1], m[2]]))

/**
 * The events a workflow's `on:` names, each with its settings and the text written for them; null when `on:` is
 * missing or written in a way this does not read. Read: one event or a whole list on the key's own line, a list of
 * dashes under it, and a mapping under it whose events carry their settings below them or in braces on their own line,
 * with or without quotes, at any depth.
 */
export function eventsOf(yaml) {
  const lines = linesOf(yaml)
  const at = lines.findIndex((l) => /^(?:on|'on'|"on")\s*:/.test(l))
  if (at < 0) return null
  const events = new Map()
  const inline = bare(lines[at]).replace(/^[^:]+:/, '').trim()
  if (inline !== '') {
    if (inline.startsWith('{') || inline.startsWith('[') !== inline.endsWith(']')) return null
    for (const e of inline.replace(/^\[|\]$/g, '').split(',')) if (unquoted(e) !== '') events.set(unquoted(e), new Map())
    return /^[A-Za-z_]+$/.test([...events.keys()].join('')) ? events : null
  }
  let top = -1, event = null, under = -1
  for (let i = at + 1; i < lines.length; i++) {
    if (empty(lines[i])) continue
    if (/^\S/.test(lines[i])) break
    const line = bare(lines[i]), d = depth(line)
    if (top < 0) top = d
    if (d < top) return null
    if (d === top) {
      const dash = /^\s*-\s+(\S.*)$/.exec(line)
      const name = dash ? null : /^\s*(['"]?)([A-Za-z_]+)\1\s*:(.*)$/.exec(line)
      if (dash && /^['"]?[A-Za-z_]+['"]?$/.test(dash[1].trim())) { events.set(unquoted(dash[1]), new Map()); event = null; continue }
      if (!name) return null
      const value = name[3].trim()
      if (value !== '' && value !== '~' && value !== 'null' && !value.startsWith('{')) return null
      event = value.startsWith('{') ? flowKeys(value) : new Map()
      events.set(name[2], event)
      under = -1
      continue
    }
    if (event === null) return null
    if (under < 0) under = d
    const setting = d === under ? /^\s*(['"]?)([A-Za-z_-]+)\1\s*:(.*)$/.exec(line) : null
    // A schedule's entries are a list under the event: kept as one setting, so the lines below them have a place.
    if (d === under && dashed(line)) event.set('-', `${event.get('-') ?? ''} ${line.trim()}`)
    else if (setting) event.set(setting[2], setting[3])
    else if (d > under && event.size > 0) { const last = [...event.keys()].at(-1); event.set(last, `${event.get(last)} ${line.trim()}`) } else return null
  }
  return events.size > 0 ? events : null
}

/**
 * Whether a workflow runs for changes: its `on:` holds `pull_request` (for a pull request that is opened or
 * changed, not only one that is closed or labelled), a `push` that reaches main (not one for tags alone, nor for
 * other branches), or `workflow_run`. A workflow that runs only for a tag, on a schedule, by hand or when another
 * calls it does not. Null when `on:` cannot be read (eventsOf). Not read: path filters, which workflow a
 * `workflow_run` follows and with what result, and a job's own `if:`. When a workflow runs for some changes only,
 * the cell's note says so.
 */
export function runsOnChange(yaml) {
  const events = eventsOf(yaml)
  if (events === null) return null
  const pr = events.get('pull_request')
  if (pr !== undefined && (!pr.has('types') || /\b(?:opened|synchronize|reopened)\b/.test(pr.get('types')))) return true
  if (events.has('workflow_run')) return true
  const push = events.get('push')
  if (push === undefined) return false
  return push.has('branches') ? /\bmain\b|\*/.test(push.get('branches')) : !push.has('tags')
}

// A path pattern as a test: one star is any run of characters inside a folder, two stars any run at all, and two
// stars with a slash any folders, none included.
const glob = (pattern) => new RegExp(`^${pattern.split('**/').map((a) => a.split('**').map((b) => b.split('*').map((c) => c.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('[^/]*')).join('.*')).join('(?:.*/)?')}$`)

const pathProblem = (file) => (/^\/|\\|^[A-Za-z]:/.test(file) || file.split('/').some((seg) => seg === '' || seg === '.' || seg === '..') ? `${JSON.stringify(file)} is not a path from the repository's root: no leading /, no ./ or ../, no backslash` : null)

/**
 * For a file that is neither a workflow nor a document: which of its lines are code, not comment. A comment is a
 * line that starts with the file kind's mark (MARKS_OF), or any line of a block that a line opened with a slash and
 * a star, to the line that closes it. Not seen: a comment after code on its line, a block opened after code, a
 * string that spans lines.
 */
export function liveLines(file, lines) {
  const marks = MARKS_OF.find(([kind]) => kind.test(file))?.[1] ?? ANY_MARK
  let block = false
  return lines.map((line) => {
    const t = line.trimStart()
    if (block) { block = !t.includes('*/'); return false }
    if (marks.blocks && t.startsWith('/*')) { block = !t.slice(2).includes('*/'); return false }
    if (marks.slashes && t.startsWith('//')) return false
    if (marks.hash && t.startsWith('#') && !(marks.loose && /^#[[!]/.test(t))) return false
    return !(marks.loose && t.startsWith('*'))
  })
}

/** In a Rust file: whether line `at`, or the attributes and doc comments above it, hold `#[ignore`. */
const ignoredAt = (lines, at) => {
  if (/#\[ignore\b/.test(lines[at])) return true
  for (let i = at - 1; i >= 0 && /^\s*(?:#\[|\/\/\/)/.test(lines[i]); i--) if (/#\[ignore\b/.test(lines[i])) return true
  return false
}

/**
 * Where an anchor `{ file, text, job? }` stands, and what is wrong with it: the file is there, and the text stands on
 * exactly one live line of it (of the job, in a workflow). For a workflow the answer carries the job's lines and the
 * index of that line, so a caller can ask which step it is in; for a Rust file whose line was found, whether it is
 * a test marked `#[ignore]` (null for any other file).
 */
function locate(a, read, label) {
  if (typeof a?.file !== 'string' || a.file === '' || typeof a?.text !== 'string') return { problems: [`${label}: an anchor names a file and a text`] }
  const out = []
  const said = JSON.stringify(a.text)
  if (a.text.length < 12 || /[\r\n]/.test(a.text)) out.push(`${label}: the text ${said} must be one line of at least 12 characters, so it cannot match by accident`)
  if (MARKS.test(a.text)) out.push(`${label}: the text ${said} holds one of the manual's own marks ("<!--", "-->", "support-table:"), which would break the section it is printed in`)
  const path = pathProblem(a.file)
  if (path) return { problems: [...out, `${label}: ${path}`] }
  if (Object.hasOwn(OWN, a.file)) return { problems: [...out, `${label}: ${a.file} is the table's own ${OWN[a.file]}: any text stands on a line of it, so it proves nothing`] }
  const body = read(a.file)
  if (body === null) return { problems: [...out, `${label}: ${a.file} is not in the repository`] }
  const gone = 'the check was renamed, moved or removed, so read what shows this now and correct the row'
  const dead = 'it stands only in a comment, and a check that is commented out shows nothing'
  const twice = 'an anchor stands on one line, so that removing the check is noticed: name more of the line'
  if (WORKFLOW.test(a.file)) {
    if (typeof a.job !== 'string' || a.job === '') return { problems: [...out, `${label}: ${a.file} is a workflow, so the proof must name the job that holds the step (job)`] }
    const block = jobBlock(body, a.job)
    if (block === null) return { problems: [...out, `${label}: ${a.file} has no job ${a.job}`] }
    if (/\s#/.test(a.text)) return { problems: [...out, `${label}: the text ${said} holds " #", where a workflow line's comment starts: name another part of the line`] }
    const found = block.flatMap((l, i) => (!COMMENT.test(l) && bare(l).includes(a.text) ? [i] : []))
    if (found.length === 0) return { problems: [...out, `${label}: no line of job ${a.job} in ${a.file} holds ${said}: ${block.some((l) => l.includes(a.text)) ? `${dead} (a line that starts with "#", or what follows " #")` : gone}`] }
    if (found.length > 1) return { problems: [...out, `${label}: ${found.length} lines of job ${a.job} in ${a.file} hold ${said}: ${twice}`] }
    const at = found[0]
    const step = stepAround(block, at)
    if (step === false) return { problems: [...out, `${label}: the steps of job ${a.job} in ${a.file} are written in a way this tool does not read (it reads "steps:" alone on its line, then items that start with "- "), so it cannot tell whether the step that holds ${said} is switched off`] }
    const jobOff = block.some((l, i) => i > 0 && depth(l) === keyDepth(block) && JOB_OFF.test(bare(l)))
    // A step's own settings stand where the text after its dash begins.
    const inner = step === null ? -1 : depth(block[step.start]) + 1 + depth(block[step.start].trimStart().slice(1))
    const stepOff = step !== null && block.slice(step.start, step.end).some((l, i) => (i === 0 || depth(l) === inner) && STEP_OFF.test(bare(l)))
    if (jobOff || stepOff) out.push(`${label}: the ${jobOff ? 'job' : 'step'} that holds ${said} in ${a.file} is switched off (if: false): a check that never runs shows nothing`)
    return { problems: out, block, at, step }
  }
  if (a.job !== undefined) out.push(`${label}: ${a.file} is not a workflow, so it has no job; name the step that runs it under via`)
  const document = /\.md$/.test(a.file)
  let lines = linesOf(body)
  if (a.file === MANUAL) {
    // The section this tool writes quotes every recorded sentence: only the manual's own prose can anchor one.
    const begin = lines.findIndex((l) => l.includes(BEGIN))
    const end = lines.findIndex((l) => l.includes(END))
    if (begin >= 0 && end > begin) lines = [...lines.slice(0, begin), ...lines.slice(end + 1)]
  }
  const live = document ? lines.map(() => true) : liveLines(a.file, lines)
  const found = lines.flatMap((l, i) => (live[i] && l.includes(a.text) ? [i] : []))
  if (found.length === 0) out.push(`${label}: no line of ${a.file} holds ${said}: ${lines.some((l) => l.includes(a.text)) ? dead : gone}`)
  else if (!document && found.length > 1) out.push(`${label}: ${found.length} lines of ${a.file} hold ${said}: ${twice}`)
  else if (!document && SKIPPED.test(lines[found[0]])) out.push(`${label}: the line of ${a.file} that holds ${said} is a test that is skipped, or can be (skip, todo): a check that may not run shows nothing`)
  // A Rust test marked #[ignore] runs only in a step that asks for those: the caller holds it to the step.
  return { problems: out, ignored: found.length === 1 && /\.rs$/.test(a.file) ? ignoredAt(lines, found[0]) : null }
}

const words = (v, max) => typeof v === 'string' && v.length <= max && v === v.trim() && !/[\r\n\u2014]/.test(v) && !MARKS.test(v) && !MARKUP.test(v)
const PLAIN = 'with no space at either end, no long dash, none of the manual\'s own marks and nothing Markdown reads as markup (*, `, \\, ~~, __, a tag)'

/**
 * The data's `runs`: which workflow step runs which files, said once for each step. Returns what is wrong with them
 * and the entries that can be used, by id.
 */
function runsOf(data, read) {
  const out = []
  const byId = new Map()
  if (data.runs === undefined) return { out, byId }
  if (!Array.isArray(data.runs)) return { out: ['runs is a list: the steps that run the tests and scripts the proofs name'], byId }
  data.runs.forEach((run, i) => {
    if (!run || typeof run !== 'object') { out.push(`runs, entry ${i + 1}: not a step`); return }
    const id = typeof run.id === 'string' && ID.test(run.id) ? run.id : null
    if (!id) { out.push(`runs, entry ${i + 1}: has no id of small letters, digits and "-"`); return }
    const label = `runs ${id}`
    if (byId.has(id)) { out.push(`${label}: listed twice`); return }
    byId.set(id, run)
    out.push(...keysOf(run, ['id', 'file', 'job', 'text', 'paths', 'by'], label))
    if (typeof run.file !== 'string' || !WORKFLOW.test(run.file)) { out.push(`${label}: names the workflow step that runs the files (file, job, text)`); return }
    const here = locate(run, read, label)
    out.push(...here.problems)
    if (here.block && here.step === null) out.push(`${label}: ${JSON.stringify(run.text)} stands in no step of job ${run.job}: what runs a file is a step`)
    if (!Array.isArray(run.paths) || run.paths.length === 0 || run.paths.some((p) => typeof p !== 'string' || p === '' || pathProblem(p))) out.push(`${label}: paths lists the files the step runs, each a path from the repository's root (* and ** stand for any name)`)
    if (!Array.isArray(run.by) || run.by.length < 1 || run.by.length > 4) { out.push(`${label}: by names one to four lines that show the step runs those files: its own command first, then the line of the script that command reaches`); return }
    const said = new Set()
    run.by.forEach((line, j) => {
      const at = `${label}, line ${j + 1} of by`
      if (!line || typeof line !== 'object') { out.push(`${at}: not a line`); return }
      out.push(...keysOf(line, ['file', 'text', 'job'], at))
      if (typeof line.file === 'string' && /\.md$/.test(line.file)) { out.push(`${at}: a document runs nothing: name the line of the workflow or the script`); return }
      const there = locate(line, read, at)
      out.push(...there.problems)
      const key = JSON.stringify([line.file, line.job ?? null, line.text])
      if (said.has(key)) out.push(`${at}: the same line as an earlier one: each line shows one more thing`)
      said.add(key)
      if (j === 0 && here.step && !(line.file === run.file && line.job === run.job && there.at >= here.step.start && there.at < here.step.end && there.at !== here.at)) out.push(`${at}: the first line is the step's own command: another line than ${JSON.stringify(run.text)}, inside the step that line names`)
    })
  })
  return { out, byId }
}

/**
 * Everything wrong with the data, as sentences; none when it is in order. `read(path)` gives a repository file's text
 * or null when it is not there; `targets` are the ids the build matrix builds, each of which must have a row.
 */
export function problems(data, { read, targets = [] }) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return ['the data is an object with rows, runs and remarks']
  const out = keysOf(data, ['rows', 'runs', 'remarks'], 'the data')
  const rows = Array.isArray(data.rows) ? data.rows : []
  if (rows.length === 0) return [...out, 'the data names no platform (rows)']
  const runs = runsOf(data, read)
  out.push(...runs.out)
  const used = new Set()
  const seen = new Set()
  const names = new Set()
  for (const row of rows) {
    const id = typeof row?.id === 'string' && row.id !== '' ? row.id : null
    if (!id) { out.push('a row has no id'); continue }
    if (!ID.test(id)) out.push(`${id}: an id is small letters, digits and "-", as the build matrix writes its targets`)
    if (seen.has(id)) out.push(`${id}: listed twice`)
    seen.add(id)
    out.push(...keysOf(row, ['id', 'name', 'cells'], id))
    if (!words(row.name, 60) || row.name === '' || /[|<>]/.test(row.name)) out.push(`${id}: a row has a name a reader knows the platform by, of at most 60 characters, without "|", "<" or ">" (it stands in a table), ${PLAIN}`)
    else if (names.has(row.name)) out.push(`${id}: another row is already named ${JSON.stringify(row.name)}: a reader could not tell the two apart`)
    names.add(row.name)
    const cells = row.cells && typeof row.cells === 'object' ? row.cells : {}
    for (const extra of Object.keys(cells)) if (!KINDS.some((k) => k.id === extra)) out.push(`${id}: ${extra} is not a kind of proof (${KINDS.map((k) => k.id).join(', ')})`)
    for (const kind of KINDS) {
      const cell = cells[kind.id]
      const at = `${id} ${kind.id}`
      if (!cell || typeof cell !== 'object') { out.push(`${at}: no cell: every platform answers every kind, with "na" where the question does not apply`); continue }
      if (typeof cell.state !== 'string' || !Object.hasOwn(STATES, cell.state)) { out.push(`${at}: its state must be one of ${Object.keys(STATES).join(', ')}`); continue }
      out.push(...keysOf(cell, ['state', 'note', 'needs', 'proofs'], at))
      const note = cell.note ?? ''
      const needs = cell.needs ?? ''
      const proofs = cell.proofs ?? []
      if (!words(note, NOTE)) out.push(`${at}: its note is one line of at most ${NOTE} characters, ${PLAIN}`)
      if (!words(needs, NOTE)) out.push(`${at}: its needs is one line of at most ${NOTE} characters, ${PLAIN}`)
      if (!Array.isArray(proofs)) { out.push(`${at}: proofs is a list`); continue }
      const shown = cell.state === 'ci' || cell.state === 'partial'
      if (kind.id === 'hardware' && shown) out.push(`${at}: a real device is shown by a recorded run on one ("hand") or not at all ("none"), or the question does not apply ("na"): a check on a hosted runner is not the device`)
      if (shown || cell.state === 'hand') {
        if (proofs.length < 1 || proofs.length > 4) out.push(`${at}: says "${cell.state}", so it names one to four proofs, and it names ${proofs.length}`)
        if (cell.state !== 'ci' && note === '') out.push(`${at}: says "${cell.state}", so its note says ${cell.state === 'partial' ? 'which part is shown, or in which stand-in' : 'what was run on the device'}`)
      } else {
        if (proofs.length > 0) out.push(`${at}: says "${cell.state}" and names a proof: one of the two is wrong`)
        if (cell.state === 'none' && typeof needs === 'string' && needs.length <= 10) out.push(`${at}: says nothing shows it, so it must say what would (needs), in more than 10 characters`)
        if (cell.state === 'na' && note === '') out.push(`${at}: says the question does not apply, so its note says why`)
      }
      const flows = []
      proofs.forEach((p, i) => {
        const label = `${at}, proof ${i + 1}`
        if (!p || typeof p !== 'object') { out.push(`${label}: not a proof`); return }
        out.push(...keysOf(p, ['what', 'file', 'text', 'job', 'via'], label))
        if (!words(p.what, WHAT) || p.what === '') out.push(`${label}: says what the check shows (what), in one line of at most ${WHAT} characters, ${PLAIN}`)
        const here = locate(p, read, label)
        out.push(...here.problems)
        if (typeof p.file !== 'string' || p.file === '') return
        const workflow = WORKFLOW.test(p.file)
        if (cell.state === 'hand') {
          if (p.via !== undefined || !/\.md$/.test(p.file)) out.push(`${label}: a run on a real device is anchored to the sentence of a document (.md) that records it, not to a check`)
        } else if (workflow) {
          if (p.via !== undefined) out.push(`${label}: a workflow step is run by its own workflow, so it has no via`)
          flows.push(p.file)
        } else if (/\.md$/.test(p.file)) {
          out.push(`${label}: ${p.file} is a document, and a document is not a check: "${cell.state}" names a workflow step, a test or a line of a script`)
        } else if (typeof p.via !== 'string' || !runs.byId.has(p.via)) {
          out.push(`${label}: ${p.file} is not a workflow, so the proof names under via the step that runs it, one of the data's runs (${[...runs.byId.keys()].join(', ') || 'there are none yet'})`)
        } else {
          const run = runs.byId.get(p.via)
          used.add(p.via)
          flows.push(run.file)
          if (Array.isArray(run.paths) && !run.paths.some((g) => typeof g === 'string' && glob(g).test(p.file))) out.push(`${label}: the step ${p.via} is not said to run ${p.file} (it runs ${run.paths.join(', ')}): name the step that does, or read that step and add the path to its entry`)
          // cargo's --ignored runs the tests marked #[ignore] and no others; --include-ignored runs both.
          const asks = (flag) => Array.isArray(run.by) && run.by.some((l) => typeof l?.text === 'string' && l.text.split(/\s+/).includes(flag))
          if (here.ignored && !asks('--ignored') && !asks('--include-ignored')) out.push(`${label}: the line of ${p.file} is a test marked #[ignore], and no line of the step ${p.via} asks for those (--ignored): a check that does not run shows nothing`)
          if (here.ignored === false && asks('--ignored')) out.push(`${label}: the step ${p.via} runs only the tests marked #[ignore] (--ignored), and the line of ${p.file} is not one: the step does not run it`)
        }
      })
      if (cell.state === 'ci') {
        const answers = [...new Set(flows)].filter((f) => read(f) !== null).map((f) => [f, runsOnChange(read(f))])
        for (const [f, answer] of answers) if (answer === null) out.push(`${at}: says "ci", and this tool cannot read when ${f} runs (its "on:" is missing, or written in a way it does not read), so it cannot hold the "yes" to a workflow that runs for changes`)
        if (answers.length > 0 && answers.every(([, answer]) => answer === false)) out.push(`${at}: says "ci", and every proof is in a workflow that runs only for a tag, on a schedule or by hand: "yes" is for what pull requests or main show`)
      }
    }
  }
  for (const id of runs.byId.keys()) if (!used.has(id)) out.push(`runs ${id}: no proof names it under via: take the entry out`)
  for (const id of targets) if (!seen.has(id)) out.push(`${id}: the build matrix builds it and no row says what is proven of it`)
  if (data.remarks !== undefined && !Array.isArray(data.remarks)) out.push('remarks is a list of sentences')
  else for (const r of data.remarks ?? []) if (!words(r, 400) || r === '' || OPENER.test(r.split(' ')[0])) out.push(`a remark is one line of at most 400 characters that does not begin like a list item, a heading or a quotation, ${PLAIN}: ${JSON.stringify(String(r).slice(0, 60))}`)
  return out
}

/**
 * `text` in lines of at most WIDTH columns, each after the first indented by `indent`. A line never begins with a
 * word Markdown would read as the start of a block (OPENER), though the text be inside a code span: the words before
 * it go down with it, until one that is none of these begins the line.
 */
export function fold(text, indent = '') {
  const lines = []
  let line = []
  const lead = () => (lines.length === 0 ? '' : indent)
  for (const word of text.split(' ')) {
    if (line.length > 0 && lead().length + line.join(' ').length + 1 + word.length > WIDTH) {
      const next = [word]
      while (OPENER.test(next[0]) && line.length > 1) next.unshift(line.pop())
      lines.push(lead() + line.join(' '))
      line = next
    } else line.push(word)
  }
  lines.push(lead() + line.join(' '))
  return lines
}

const stop = (text) => (/[.!?]$/.test(text) ? text : `${text}.`)

/**
 * A text as a Markdown code span, so nothing in it is read as markup: fenced by one backtick more than its longest
 * run, and set off by a space where it begins or ends with a backtick, or begins and ends with a space (a renderer
 * takes one space off each end of such a span).
 */
export function span(text) {
  const fence = '`'.repeat(Math.max(0, ...[...text.matchAll(/`+/g)].map((m) => m[0].length)) + 1)
  const pad = /^`|`$|^ .* $/.test(text) ? ' ' : ''
  return `${fence}${pad}${text}${pad}${fence}`
}

const stepOf = (a) => `\`${a.file.replace('.github/workflows/', '')}\`, job \`${a.job}\`, ${span(a.text)}`
const byId = (data) => new Map((Array.isArray(data?.runs) ? data.runs : []).map((r) => [r.id, r]))

/** Where a proof is, in words: the workflow, job and line, or the file and the step that runs it (one of `runs`). */
export function whereOf(p, runs = new Map()) {
  if (WORKFLOW.test(p.file)) return stepOf(p)
  const run = runs.get(p.via)
  return run ? `\`${p.file}\`, ${span(p.text)} (run by ${stepOf(run)})` : `\`${p.file}\`, ${span(p.text)}`
}

/**
 * Where a cell's proofs are, in words. Proofs in one file that one step runs (several checks of one scenario file,
 * several sentences of one document) are named together, so the step is written once.
 */
export function whereAll(proofs, runs = new Map()) {
  const groups = []
  for (const p of proofs) {
    const key = WORKFLOW.test(p.file) ? null : JSON.stringify([p.file, p.via ?? null])
    const group = key === null ? undefined : groups.find((g) => g.key === key)
    if (group) group.texts.push(p.text)
    else groups.push({ key, first: p, texts: [p.text] })
  }
  return groups.map((g) => {
    if (g.texts.length === 1) return whereOf(g.first, runs)
    const run = runs.get(g.first.via)
    return `\`${g.first.file}\`, ${g.texts.map(span).join(', ')}${run ? ` (all run by ${stepOf(run)})` : ''}`
  }).join('; ')
}

const count = (data) => `${data.rows.length} platform${data.rows.length === 1 ? '' : 's'}`

/**
 * The manual's section, from BEGIN to END: the table (one line for each platform, one column for each kind), what
 * each word means, and below it, platform by platform, every cell that is not a plain yes: a yes with something
 * still to show, what is shown only in part and by which check, what was run on a real device and where that is
 * recorded, what nothing shows and what would, and why a question does not apply.
 */
export function table(data) {
  const runs = byId(data)
  const out = [BEGIN, '']
  out.push(`| Platform | ${KINDS.map((k) => k.head).join(' | ')} |`, `|---|${KINDS.map(() => '---').join('|')}|`)
  for (const row of data.rows) out.push(`| ${row.name} | ${KINDS.map((k) => STATES[row.cells[k.id].state]).join(' | ')} |`)
  out.push('', 'The columns:', ...KINDS.map((k) => fold(`- **${k.head}**: ${k.asks}.`, '  ')).flat())
  out.push('', 'The words:', ...Object.keys(STATES).map((s) => fold(`- **${STATES[s]}**: ${MEANS[s]}.`, '  ')).flat())
  const tally = (states) => data.rows.reduce((sum, row) => sum + KINDS.reduce((m, k) => m + (states.includes(row.cells[k.id].state) ? (row.cells[k.id].proofs ?? []).length : 0), 0), 0)
  const checks = tally(['ci', 'partial'])
  const records = tally(['hand'])
  out.push('', ...fold(`Every "yes" and "in part" names its check in \`${DATA}\` (${checks} proof${checks === 1 ? '' : 's'} for ${count(data)}${records === 0 ? '' : records === 1 ? '; 1 more is a sentence that records a run on a real device' : `; ${records} more are sentences that record a run on a real device`}), and a test fails when a named line is renamed or removed, or is commented out (a comment mark at the start of its line, or a block comment opened on a line of its own). What each check is said to show is written beside it in that file. Below, platform by platform, is every cell that is not a plain yes.`))
  for (const row of data.rows) {
    const lines = []
    for (const k of KINDS) {
      const cell = row.cells[k.id]
      const note = cell.note ?? ''
      const needs = cell.needs ?? ''
      if (cell.state === 'ci' && note === '' && needs === '') continue
      const parts = [`- ${k.head}: ${STATES[cell.state]}.`]
      if (note !== '') parts.push(stop(note))
      if (needs !== '') parts.push(stop(`${cell.state === 'none' ? 'What would show it' : 'Still to show'}: ${needs}`))
      if ((cell.proofs ?? []).length > 0 && cell.state !== 'ci') parts.push(stop(`${cell.state === 'hand' ? 'Recorded in' : 'Shown by'}: ${whereAll(cell.proofs, runs)}`))
      lines.push(...fold(parts.join(' '), '  '))
    }
    out.push('', `**${row.name}** (\`${row.id}\`)`, ...(lines.length > 0 ? lines : ['- Every kind is shown by a check.']))
  }
  if ((data.remarks ?? []).length > 0) out.push('', 'To read with the table:', ...data.remarks.map((r) => fold(`- ${stop(r)}`, '  ')).flat())
  out.push('', END)
  return out.join('\n')
}

/** `manual` with its section replaced by `section`; null when it does not hold both marker lines once, in order. */
export function placed(manual, section) {
  const a = manual.indexOf(BEGIN)
  const b = manual.indexOf(END)
  if (a < 0 || b < a || manual.indexOf(BEGIN, a + 1) >= 0 || manual.indexOf(END, b + 1) >= 0) return null
  return manual.slice(0, a) + section + manual.slice(b + END.length)
}

/**
 * The data file's text as data: `{ data }`, or `{ problem }` when it is not JSON or not in its written form. JSON
 * keeps the last of two equal keys without a word, so a file that does not print back as it stands is refused.
 */
export function parsed(raw) {
  const text = String(raw).replace(/^\uFEFF/, '').replace(/\r\n/g, '\n')
  let data
  try { data = JSON.parse(text) } catch (e) { return { problem: `${DATA} is not JSON (${e.message})` } }
  if (text !== `${JSON.stringify(data, null, 2)}\n`) return { problem: `${DATA} is not in its written form (two spaces a level, one line end at the end): a key stands twice, or the file was reformatted` }
  return { data }
}

const DISK = (root) => (path) => { try { return readFileSync(join(root, path), 'utf8') } catch { return null } }

/** The command line. Returns the exit code: 0, or 1 when something is wrong. */
export function main(argv, { root = ROOT, log = console.log, targets = null } = {}) {
  const read = DISK(root)
  const [cmd, ...rest] = argv
  if (rest.length > 0 || ![undefined, '--write', '--table'].includes(cmd)) { log('usage: node tools/verify/support.mjs [--write | --table]'); return 1 }
  const raw = read(DATA)
  if (raw === null) { log(`support: ${DATA} is missing`); return 1 }
  const { data, problem } = parsed(raw)
  if (problem) { log(`support: ${problem}`); return 1 }
  const wrong = problems(data, { read, targets: targets ?? [] })
  if (wrong.length > 0) { for (const w of wrong) log(`support: ${w}`); return 1 }
  const section = table(data)
  if (cmd === '--table') { log(section); return 0 }
  // A checkout on Windows may give the manual CRLF line ends: it is compared, and written, with the ones it has.
  const disk = read(MANUAL)
  const manual = disk === null ? null : disk.replace(/\r\n/g, '\n')
  const fresh = manual === null ? null : placed(manual, section)
  if (fresh === null) { log(`support: ${MANUAL} does not hold the table's two marker lines, once each and in order`); return 1 }
  if (cmd === '--write') {
    if (fresh !== manual) writeFileSync(join(root, MANUAL), disk.includes('\r\n') ? fresh.replace(/\n/g, '\r\n') : fresh)
    log(`support: ${count(data)} written to ${MANUAL}`)
    return 0
  }
  if (fresh !== manual) { log(`support: the table in ${MANUAL} is not what ${DATA} gives: node tools/verify/support.mjs --write`); return 1 }
  log(`support: ${count(data)}, every proof anchored, and the manual's table is current`)
  return 0
}

// Real paths on both sides: reached through a link, the two spellings differ and the script would do nothing and
// exit 0, which reads as a pass.
const invoked = () => { try { return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url)) } catch { return false } }
if (process.argv[1] && invoked()) {
  // The build matrix's own ids, so a target it gains cannot go without a row.
  const { IDS } = await import('../build/matrix.mjs')
  process.exit(main(process.argv.slice(2), { targets: IDS }))
}
