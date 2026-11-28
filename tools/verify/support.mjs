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
 *   after it, and neither does a step or a job switched off with `if: false`.
 *   In any other file the line is a test's title, a scenario's check or a line of a script. A comment line does not
 *   count, nor a test skipped on that line. Such a proof also names, under `via`, the step that runs the file: one
 *   of the data's `runs`, which say once for each step which files it runs and by which lines (the step's own
 *   command, then the line of the script that command reaches), each of them anchored like a proof.
 * "ci" needs one proof in a workflow that runs for pull requests or on main, not only for a tag, on a schedule or by
 * hand. "hand" is a person's own run, anchored to the sentence of a document that records it; the table's own lines
 * in the manual do not count. "none" must say what would show it. A real device is never "ci": a hosted runner is
 * not the owner's phone. When a step is renamed or a test deleted, the proof no longer anchors and the run fails, so
 * the table is corrected in the same change.
 * What it cannot do: it holds a claim to a line of text. It cannot tell whether the check still runs as it did when
 * the row was written (a condition written another way, a test skipped from another line, a path filter that no
 * longer matches), nor whether the check proves as much as the sentence beside it says. That reading is not this
 * tool's: it is made when the row is written and again whenever the check changes.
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
  { id: 'hardware', head: 'Real device', asks: 'a person has seen it work on a real device' },
])
/** A cell's state, and the word the table prints for it. */
export const STATES = Object.freeze({ ci: 'yes', partial: 'in part', hand: 'by hand', none: 'no', na: 'n/a' })
/** What each word means, printed under the table. */
const MEANS = Object.freeze({
  ci: 'a check named in the data shows it for this platform, in a workflow that runs for pull requests or on main (not only for a tag, on a schedule or by hand); the note says when that is not every change',
  partial: 'a named check shows a part of it, or shows it in a stand-in (a desktop browser set to a phone\'s size, a test fed a device\'s readings, an emulator); the note says which',
  hand: 'a person saw it, and a sentence in this repository records that; no check repeats it',
  none: 'nothing shows it; the note says what would',
  na: 'the question does not apply to this platform; the note says why',
})
const WORKFLOW = /^\.github\/workflows\/[^/]+\.ya?ml$/
/** A line of a workflow that is only a comment: a step someone commented out is not a step. */
const COMMENT = /^\s*#/
/** In a file that is neither a workflow nor a document: a line that is only a comment (`#[` and `#!` are code). */
const REMARK = /^\s*(?:\/\/|\/\*|\*|#(?![[!]))/
/** A test switched off on the line that names it. */
const SKIPPED = /\.(?:skip|todo)\(|\b(?:skip|todo):\s*true\b/
/** A step or a job switched off under its name. */
const OFF = /^\s*(?:- )?if:\s*(?:false|\$\{\{\s*false\s*\}\})$/
/** What would end or reopen the manual's section if a text carried it there. */
const MARKS = /<!--|-->|support-table:/
/** A word Markdown reads as the start of a list item, a heading or a quotation when a line begins with it. */
const OPENER = /^(?:[-+*>]|#{1,6}|\d+[.)])$/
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

/**
 * The step that holds line `at` of a job's block: where the item of the job's `steps:` list starts and where it
 * ends, as indexes into the block. Null when the line is in no step (a job's own setting, a build-target entry).
 */
export function stepAround(block, at) {
  const key = depth(block[0]) + 2
  const steps = block.findIndex((l) => depth(l) === key && /^\s+steps:\s*(#.*)?$/.test(l))
  if (steps < 0 || at <= steps) return null
  const first = block.findIndex((l, i) => i > steps && !empty(l))
  if (first < 0 || !block[first].trimStart().startsWith('- ')) return null
  const item = depth(block[first])
  let start = -1
  for (let i = first; i <= at; i++) {
    if (empty(block[i])) continue
    const dash = block[i].trimStart().startsWith('- ')
    if (depth(block[i]) < item || (depth(block[i]) === item && !dash)) return null
    if (depth(block[i]) === item) start = i
  }
  let end = block.length
  for (let i = start + 1; i < block.length; i++) if (!empty(block[i]) && depth(block[i]) <= item) { end = i; break }
  return { start, end }
}

/**
 * Whether a workflow runs for changes: its `on:` holds `pull_request`, `workflow_run`, or a `push` that is not for
 * tags alone. A workflow that runs only for a tag, on a schedule, by hand or when another calls it does not. Path
 * filters are not read: when a workflow runs for some changes only, the cell's note says so.
 */
export function runsOnChange(yaml) {
  const lines = linesOf(yaml)
  const at = lines.findIndex((l) => /^(?:on|'on'|"on"):/.test(l))
  if (at < 0) return false
  const inline = bare(lines[at]).replace(/^[^:]+:/, '').trim()
  if (inline !== '') return inline.replace(/^\[|\]$/g, '').split(',').map((e) => e.trim()).some((e) => ['pull_request', 'workflow_run', 'push'].includes(e))
  const events = new Map()
  let event = null
  for (let i = at + 1; i < lines.length; i++) {
    if (empty(lines[i])) continue
    if (/^\S/.test(lines[i])) break
    const name = /^ {2}([A-Za-z_]+):/.exec(lines[i])
    if (name) { event = new Set(); events.set(name[1], event); continue }
    const setting = /^ {4}([A-Za-z_-]+):/.exec(lines[i])
    if (setting && event) event.add(setting[1])
  }
  if (events.has('pull_request') || events.has('workflow_run')) return true
  const push = events.get('push')
  return push !== undefined && (push.has('branches') || !push.has('tags'))
}

// A path pattern as a test: one star is any run of characters inside a folder, two stars any run at all, and two
// stars with a slash any folders, none included.
const glob = (pattern) => new RegExp(`^${pattern.split('**/').map((a) => a.split('**').map((b) => b.split('*').map((c) => c.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('[^/]*')).join('.*')).join('(?:.*/)?')}$`)

const pathProblem = (file) => (/^\/|\\|^[A-Za-z]:/.test(file) || file.split('/').some((seg) => seg === '' || seg === '.' || seg === '..') ? `${JSON.stringify(file)} is not a path from the repository's root: no leading /, no ./ or ../, no backslash` : null)

/**
 * Where an anchor `{ file, text, job? }` stands, and what is wrong with it: the file is there, and the text stands on
 * exactly one live line of it (of the job, in a workflow). For a workflow the answer carries the job's lines and the
 * index of that line, so a caller can ask which step it is in.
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
  const twice = 'an anchor stands on one line, so that removing the check is noticed: name more of the line'
  if (WORKFLOW.test(a.file)) {
    if (typeof a.job !== 'string' || a.job === '') return { problems: [...out, `${label}: ${a.file} is a workflow, so the proof must name the job that holds the step (job)`] }
    const block = jobBlock(body, a.job)
    if (block === null) return { problems: [...out, `${label}: ${a.file} has no job ${a.job}`] }
    if (/\s#/.test(a.text)) return { problems: [...out, `${label}: the text ${said} holds " #", where a workflow line's comment starts: name another part of the line`] }
    const found = block.flatMap((l, i) => (!COMMENT.test(l) && bare(l).includes(a.text) ? [i] : []))
    if (found.length === 0) return { problems: [...out, `${label}: no line of job ${a.job} in ${a.file} holds ${said}: ${gone}`] }
    if (found.length > 1) return { problems: [...out, `${label}: ${found.length} lines of job ${a.job} in ${a.file} hold ${said}: ${twice}`] }
    const at = found[0]
    const step = stepAround(block, at)
    const jobOff = block.some((l, i) => i > 0 && depth(l) === depth(block[0]) + 2 && OFF.test(bare(l)))
    const stepOff = step !== null && block.slice(step.start, step.end).some((l) => depth(l) <= depth(block[step.start]) + 2 && OFF.test(bare(l)))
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
  const found = lines.filter((l) => (document || !REMARK.test(l)) && l.includes(a.text))
  if (found.length === 0) out.push(`${label}: no line of ${a.file} holds ${said}: ${gone}`)
  else if (!document && found.length > 1) out.push(`${label}: ${found.length} lines of ${a.file} hold ${said}: ${twice}`)
  else if (!document && SKIPPED.test(found[0])) out.push(`${label}: the line of ${a.file} that holds ${said} is a test that is skipped: a check that never runs shows nothing`)
  return { problems: out }
}

const words = (v, max) => typeof v === 'string' && v.length <= max && !/[\r\n\u2014]/.test(v) && !MARKS.test(v)
const PLAIN = 'without a long dash or one of the manual\'s own marks'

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
    run.by.forEach((line, j) => {
      const at = `${label}, line ${j + 1} of by`
      if (!line || typeof line !== 'object') { out.push(`${at}: not a line`); return }
      out.push(...keysOf(line, ['file', 'text', 'job'], at))
      const there = locate(line, read, at)
      out.push(...there.problems)
      if (j === 0 && here.step && !(line.file === run.file && line.job === run.job && there.at >= here.step.start && there.at < here.step.end)) out.push(`${at}: the first line is the step's own command, so it stands inside the step named ${JSON.stringify(run.text)}`)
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
    if (typeof row.name !== 'string' || row.name === '' || /[|\r\n]/.test(row.name) || MARKS.test(row.name)) out.push(`${id}: a row has a name a reader knows the platform by, on one line and without "|" (it stands in a table)`)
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
      if (kind.id === 'hardware' && shown) out.push(`${at}: a real device is seen by a person ("hand") or not at all ("none"), or the question does not apply ("na"): a check on a hosted runner is not the device`)
      if (shown || cell.state === 'hand') {
        if (proofs.length < 1 || proofs.length > 4) out.push(`${at}: says "${cell.state}", so it names one to four proofs, and it names ${proofs.length}`)
        if (cell.state !== 'ci' && note === '') out.push(`${at}: says "${cell.state}", so its note says ${cell.state === 'partial' ? 'which part is shown, or in which stand-in' : 'who saw what'}`)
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
        out.push(...locate(p, read, label).problems)
        if (typeof p.file !== 'string' || p.file === '') return
        const workflow = WORKFLOW.test(p.file)
        if (cell.state === 'hand') {
          if (p.via !== undefined || !/\.md$/.test(p.file)) out.push(`${label}: a person's run is anchored to the sentence of a document (.md) that records it, not to a check`)
        } else if (workflow) {
          if (p.via !== undefined) out.push(`${label}: a workflow step is run by its own workflow, so it has no via`)
          flows.push(p.file)
        } else if (typeof p.via !== 'string' || !runs.byId.has(p.via)) {
          out.push(`${label}: ${p.file} is not a workflow, so the proof names under via the step that runs it, one of the data's runs (${[...runs.byId.keys()].join(', ') || 'there are none yet'})`)
        } else {
          const run = runs.byId.get(p.via)
          used.add(p.via)
          flows.push(run.file)
          if (Array.isArray(run.paths) && !run.paths.some((g) => typeof g === 'string' && glob(g).test(p.file))) out.push(`${label}: the step ${p.via} is not said to run ${p.file} (it runs ${run.paths.join(', ')}): name the step that does, or read that step and add the path to its entry`)
        }
      })
      const bodies = flows.map((f) => read(f)).filter((y) => y !== null)
      if (cell.state === 'ci' && bodies.length > 0 && !bodies.some((y) => runsOnChange(y))) out.push(`${at}: says "ci", and every proof is in a workflow that runs only for a tag, on a schedule or by hand: "yes" is for what pull requests or main show`)
    }
  }
  for (const id of runs.byId.keys()) if (!used.has(id)) out.push(`runs ${id}: no proof names it under via: take the entry out`)
  for (const id of targets) if (!seen.has(id)) out.push(`${id}: the build matrix builds it and no row says what is proven of it`)
  if (data.remarks !== undefined && !Array.isArray(data.remarks)) out.push('remarks is a list of sentences')
  else for (const r of data.remarks ?? []) if (!words(r, 400) || r === '') out.push(`a remark is one line of at most 400 characters, ${PLAIN}: ${JSON.stringify(String(r).slice(0, 60))}`)
  return out
}

/**
 * `text` in lines of at most WIDTH columns, each after the first indented by `indent`. A line never begins with a
 * word Markdown would read as a list item, a heading or a quotation: the word before it goes down with it.
 */
function fold(text, indent = '') {
  const lines = []
  let line = []
  const lead = () => (lines.length === 0 ? '' : indent)
  for (const word of text.split(' ')) {
    if (line.length > 0 && lead().length + line.join(' ').length + 1 + word.length > WIDTH) {
      const carried = OPENER.test(word) && line.length > 1 ? [line.pop()] : []
      lines.push(lead() + line.join(' '))
      line = [...carried, word]
    } else line.push(word)
  }
  lines.push(lead() + line.join(' '))
  return lines
}

const stop = (text) => (/[.!?]$/.test(text) ? text : `${text}.`)

const stepOf = (a) => `\`${a.file.replace('.github/workflows/', '')}\`, job \`${a.job}\`, "${a.text}"`
const byId = (data) => new Map((Array.isArray(data?.runs) ? data.runs : []).map((r) => [r.id, r]))

/** Where a proof is, in words: the workflow, job and line, or the file and the step that runs it (one of `runs`). */
export function whereOf(p, runs = new Map()) {
  if (WORKFLOW.test(p.file)) return stepOf(p)
  const run = runs.get(p.via)
  return run ? `\`${p.file}\`, "${p.text}" (run by ${stepOf(run)})` : `\`${p.file}\`, "${p.text}"`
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
    return `\`${g.first.file}\`, ${g.texts.map((t) => `"${t}"`).join(', ')}${run ? ` (all run by ${stepOf(run)})` : ''}`
  }).join('; ')
}

const count = (data) => `${data.rows.length} platform${data.rows.length === 1 ? '' : 's'}`

/**
 * The manual's section, from BEGIN to END: the table (one line for each platform, one column for each kind), what
 * each word means, and below it, platform by platform, every cell that is not a plain yes: a yes with something
 * still to show, what is shown only in part and by which check, what a person saw and where that is recorded, what
 * nothing shows and what would, and why a question does not apply.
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
  out.push('', ...fold(`Every "yes" and "in part" names its check in \`${DATA}\` (${checks} proof${checks === 1 ? '' : 's'} for ${count(data)}${records === 0 ? '' : records === 1 ? '; 1 more is a sentence that records a person\'s run' : `; ${records} more are sentences that record a person's run`}), and a test fails when a named line is renamed, removed or commented out. Below, platform by platform, is every cell that is not a plain yes.`))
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
