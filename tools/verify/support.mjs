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
 * while it names the check, and the check is still there. A proof names a file and a string that stands on one line
 * of it: a workflow step's name inside the job that holds it, a test's title, a scenario's name; a test or a
 * scenario also names the workflow step that runs it. When a step is renamed or a test deleted, the proof no longer
 * anchors and the run fails, so the table is corrected in the same change. "hand" is a person's own run, anchored to
 * the sentence in a document that records it. "none" must say what would show it. A real device is never "ci": a
 * hosted runner is not the owner's phone.
 * What it cannot do: it checks that the named check exists, not that the check proves what the sentence beside it
 * says. That reading is a person's, made when the row was written and again whenever the check changes.
 * What breaks if it is removed? The manual's table of what is proven goes stale the first time a workflow changes,
 * and nobody is told.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('../..', import.meta.url))

/** The data: what is proven on which platform, and by which check. */
export const DATA = 'tools/verify/support.json'
/** The document that carries the table, between BEGIN and END. */
export const MANUAL = 'MANUAL.md'
export const BEGIN = '<!-- support-table: begin (written by `node tools/verify/support.mjs --write` from tools/verify/support.json; edit that file, not these lines) -->'
export const END = '<!-- support-table: end -->'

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
  ci: 'a check named in the data shows it for this platform, on every change or on every push to main',
  partial: 'a named check shows a part of it, or shows it in a stand-in (a desktop browser set to a phone\'s size, a test fed a device\'s readings, an emulator); the note says which',
  hand: 'a person saw it, and a sentence in this repository records that; no check repeats it',
  none: 'nothing shows it; the note says what would',
  na: 'the question does not apply to this platform',
})
const WORKFLOW = /^\.github\/workflows\/[^/]+\.ya?ml$/
/** A line of a workflow that is only a comment: a step someone commented out is not a step. */
const COMMENT = /^\s*#/
const NOTE = 160
const WHAT = 200
const WIDTH = 117

/** The lines of a workflow that belong to one job (its key under `jobs:` and everything below it), or null. */
export function jobBlock(yaml, job) {
  const lines = String(yaml).replace(/\r\n?/g, '\n').split('\n')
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

/** What is wrong with one anchor `{ file, text, job? }`: the file is there, and the text stands on one line of it (of the job, in a workflow). */
function anchorProblems(a, read, label) {
  const out = []
  if (typeof a?.file !== 'string' || a.file === '' || typeof a?.text !== 'string') return [`${label}: an anchor names a file and a text`]
  if (a.text.length < 12 || /[\r\n]/.test(a.text)) out.push(`${label}: the text ${JSON.stringify(a.text)} must be one line of at least 12 characters, so it cannot match by accident`)
  const body = read(a.file)
  if (body === null) return [...out, `${label}: ${a.file} is not in the repository`]
  if (WORKFLOW.test(a.file)) {
    if (typeof a.job !== 'string' || a.job === '') return [...out, `${label}: ${a.file} is a workflow, so the proof must name the job that holds the step (job)`]
    const block = jobBlock(body, a.job)
    if (block === null) return [...out, `${label}: ${a.file} has no job ${a.job}`]
    if (!block.some((l) => !COMMENT.test(l) && l.includes(a.text))) out.push(`${label}: no line of job ${a.job} in ${a.file} holds ${JSON.stringify(a.text)}: the check was renamed, moved or removed, so read what shows this now and correct the row`)
  } else {
    if (a.job !== undefined) out.push(`${label}: ${a.file} is not a workflow, so it has no job; name the step that runs it under via`)
    if (!String(body).replace(/\r\n?/g, '\n').split('\n').some((l) => l.includes(a.text))) out.push(`${label}: no line of ${a.file} holds ${JSON.stringify(a.text)}: the check was renamed, moved or removed, so read what shows this now and correct the row`)
  }
  return out
}

const words = (v, max) => typeof v === 'string' && v.length <= max && !/[\r\n\u2014]/.test(v)

/**
 * Everything wrong with the data, as sentences; none when it is in order. `read(path)` gives a repository file's text
 * or null when it is not there; `targets` are the ids the build matrix builds, each of which must have a row.
 */
export function problems(data, { read, targets = [] }) {
  const out = []
  const rows = Array.isArray(data?.rows) ? data.rows : []
  if (rows.length === 0) return ['the data names no platform (rows)']
  const seen = new Set()
  for (const row of rows) {
    const id = typeof row?.id === 'string' && row.id !== '' ? row.id : null
    if (!id) { out.push('a row has no id'); continue }
    if (seen.has(id)) out.push(`${id}: listed twice`)
    seen.add(id)
    if (typeof row.name !== 'string' || row.name === '' || /[|\r\n]/.test(row.name)) out.push(`${id}: a row has a name a reader knows the platform by, on one line`)
    const cells = row.cells && typeof row.cells === 'object' ? row.cells : {}
    for (const extra of Object.keys(cells)) if (!KINDS.some((k) => k.id === extra)) out.push(`${id}: ${extra} is not a kind of proof (${KINDS.map((k) => k.id).join(', ')})`)
    for (const kind of KINDS) {
      const cell = cells[kind.id]
      const at = `${id} ${kind.id}`
      if (!cell || typeof cell !== 'object') { out.push(`${at}: no cell: every platform answers every kind, with "na" where the question does not apply`); continue }
      if (!Object.hasOwn(STATES, cell.state)) { out.push(`${at}: its state must be one of ${Object.keys(STATES).join(', ')}`); continue }
      const note = cell.note ?? ''
      const needs = cell.needs ?? ''
      const proofs = cell.proofs ?? []
      if (!words(note, NOTE)) out.push(`${at}: its note is one line of at most ${NOTE} characters, without a long dash`)
      if (!words(needs, NOTE)) out.push(`${at}: its needs is one line of at most ${NOTE} characters, without a long dash`)
      if (!Array.isArray(proofs)) { out.push(`${at}: proofs is a list`); continue }
      const shown = cell.state === 'ci' || cell.state === 'partial'
      if (kind.id === 'hardware' && shown) out.push(`${at}: a real device is seen by a person ("hand") or not at all ("none"): a check on a hosted runner is not the device`)
      if (shown || cell.state === 'hand') {
        if (proofs.length < 1 || proofs.length > 4) out.push(`${at}: says "${cell.state}", so it names one to four proofs, and it names ${proofs.length}`)
        if (cell.state !== 'ci' && note === '') out.push(`${at}: says "${cell.state}", so its note says ${cell.state === 'partial' ? 'which part is shown, or in which stand-in' : 'who saw what'}`)
      } else {
        if (proofs.length > 0) out.push(`${at}: says "${cell.state}" and names a proof: one of the two is wrong`)
        if (cell.state === 'none' && needs === '') out.push(`${at}: says nothing shows it, so it must say what would (needs)`)
        if (cell.state === 'na' && note === '') out.push(`${at}: says the question does not apply, so its note says why`)
      }
      proofs.forEach((p, i) => {
        const label = `${at}, proof ${i + 1}`
        if (!p || typeof p !== 'object') { out.push(`${label}: not a proof`); return }
        if (!words(p.what, WHAT) || p.what === '') out.push(`${label}: says what the check shows (what), in one line of at most ${WHAT} characters`)
        out.push(...anchorProblems(p, read, label))
        const workflow = typeof p.file === 'string' && WORKFLOW.test(p.file)
        if (cell.state === 'hand') {
          if (workflow || p.via !== undefined || !/\.md$/.test(String(p.file))) out.push(`${label}: a person's run is anchored to the sentence of a document (.md) that records it, not to a check`)
        } else if (workflow) {
          if (p.via !== undefined) out.push(`${label}: a workflow step is run by its own workflow, so it has no via`)
        } else if (!p.via || typeof p.via !== 'object' || !WORKFLOW.test(String(p.via.file))) {
          out.push(`${label}: ${p.file} is not a workflow, so the proof names the workflow step that runs it (via: file, job, text)`)
        } else {
          out.push(...anchorProblems(p.via, read, `${label}, the step that runs it`))
        }
      })
    }
  }
  for (const id of targets) if (!seen.has(id)) out.push(`${id}: the build matrix builds it and no row says what is proven of it`)
  for (const r of data.remarks ?? []) if (!words(r, 400) || r === '') out.push(`a remark is one line of at most 400 characters, without a long dash: ${JSON.stringify(String(r).slice(0, 60))}`)
  return out
}

/** `text` in lines of at most WIDTH columns, each after the first indented by `indent`. */
function fold(text, indent = '') {
  const lines = []
  let line = ''
  for (const word of text.split(' ')) {
    if (line === '') line = word
    else if (line.length + 1 + word.length > WIDTH) { lines.push(line); line = `${indent}${word}` }
    else line = `${line} ${word}`
  }
  lines.push(line)
  return lines
}

const stop = (text) => (/[.!?]$/.test(text) ? text : `${text}.`)

const stepOf = (a) => `\`${a.file.replace('.github/workflows/', '')}\`, job \`${a.job}\`, "${a.text}"`

/** Where a proof is, in words: the workflow, job and step, or the file and the step that runs it. */
export function whereOf(p) {
  if (WORKFLOW.test(p.file)) return stepOf(p)
  return p.via ? `\`${p.file}\`, "${p.text}" (run by ${stepOf(p.via)})` : `\`${p.file}\`, "${p.text}"`
}

/**
 * Where a cell's proofs are, in words. Proofs in one file that one step runs (several checks of one scenario file,
 * several sentences of one document) are named together, so the step is written once.
 */
export function whereAll(proofs) {
  const groups = []
  for (const p of proofs) {
    const key = WORKFLOW.test(p.file) ? null : JSON.stringify([p.file, p.via?.file ?? null, p.via?.job ?? null, p.via?.text ?? null])
    const group = key === null ? undefined : groups.find((g) => g.key === key)
    if (group) group.texts.push(p.text)
    else groups.push({ key, first: p, texts: [p.text] })
  }
  return groups.map((g) => (g.texts.length === 1 ? whereOf(g.first) : `\`${g.first.file}\`, ${g.texts.map((t) => `"${t}"`).join(', ')}${g.first.via ? ` (all run by ${stepOf(g.first.via)})` : ''}`)).join('; ')
}

/**
 * The manual's section, from BEGIN to END: the table (one line for each platform, one column for each kind), what
 * each word means, and below it, platform by platform, every cell that is not a plain yes: what is shown only in
 * part and by which check, what a person saw and where that is recorded, and what nothing shows, with what would.
 */
export function table(data) {
  const out = [BEGIN, '']
  out.push(`| Platform | ${KINDS.map((k) => k.head).join(' | ')} |`, `|---|${KINDS.map(() => '---').join('|')}|`)
  for (const row of data.rows) out.push(`| ${row.name} | ${KINDS.map((k) => STATES[row.cells[k.id].state]).join(' | ')} |`)
  out.push('', 'The columns:', ...KINDS.map((k) => fold(`- **${k.head}**: ${k.asks}.`, '  ')).flat())
  out.push('', 'The words:', ...Object.keys(STATES).map((s) => fold(`- **${STATES[s]}**: ${MEANS[s]}.`, '  ')).flat())
  const proofs = data.rows.reduce((sum, row) => sum + KINDS.reduce((m, k) => m + (row.cells[k.id].proofs ?? []).length, 0), 0)
  out.push('', ...fold(`Every "yes" and "in part" names its check in \`${DATA}\` (${proofs} proofs for ${count(data)}), and a test fails when a named check is renamed or removed. Below, platform by platform, is everything that is not a plain yes.`))
  for (const row of data.rows) {
    const lines = []
    for (const k of KINDS) {
      const cell = row.cells[k.id]
      const note = cell.note ?? ''
      const needs = cell.needs ?? ''
      if (cell.state === 'na' || (cell.state === 'ci' && note === '')) continue
      const parts = [`- ${k.head}: ${STATES[cell.state]}.`]
      if (note !== '') parts.push(stop(note))
      if (needs !== '') parts.push(stop(`${cell.state === 'none' ? 'What would show it' : 'Still to show'}: ${needs}`))
      if ((cell.proofs ?? []).length > 0 && cell.state !== 'ci') parts.push(stop(`${cell.state === 'hand' ? 'Recorded in' : 'Shown by'}: ${whereAll(cell.proofs)}`))
      lines.push(...fold(parts.join(' '), '  '))
    }
    out.push('', `**${row.name}** (\`${row.id}\`)`, ...(lines.length > 0 ? lines : ['- Every kind that applies is shown by a check.']))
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

const count = (data) => `${data.rows.length} platform${data.rows.length === 1 ? '' : 's'}`
const DISK = (root) => (path) => { try { return readFileSync(join(root, path), 'utf8') } catch { return null } }

/** The command line. Returns the exit code: 0, or 1 when something is wrong. */
export function main(argv, { root = ROOT, log = console.log, targets = null } = {}) {
  const read = DISK(root)
  const [cmd, ...rest] = argv
  if (rest.length > 0 || ![undefined, '--write', '--table'].includes(cmd)) { log('usage: node tools/verify/support.mjs [--write | --table]'); return 1 }
  const raw = read(DATA)
  if (raw === null) { log(`support: ${DATA} is missing`); return 1 }
  let data
  try { data = JSON.parse(raw) } catch (e) { log(`support: ${DATA} is not JSON (${e.message})`); return 1 }
  const wrong = problems(data, { read, targets: targets ?? [] })
  if (wrong.length > 0) { for (const w of wrong) log(`support: ${w}`); return 1 }
  const section = table(data)
  if (cmd === '--table') { log(section); return 0 }
  const manual = read(MANUAL)
  const fresh = manual === null ? null : placed(manual, section)
  if (fresh === null) { log(`support: ${MANUAL} does not hold the table's two marker lines, once each and in order`); return 1 }
  if (cmd === '--write') {
    if (fresh !== manual) writeFileSync(join(root, MANUAL), fresh)
    log(`support: ${count(data)} written to ${MANUAL}`)
    return 0
  }
  if (fresh !== manual) { log(`support: the table in ${MANUAL} is not what ${DATA} gives: node tools/verify/support.mjs --write`); return 1 }
  log(`support: ${count(data)}, every proof anchored, and the manual's table is current`)
  return 0
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  // The build matrix's own ids, so a target it gains cannot go without a row.
  const { IDS } = await import('../build/matrix.mjs')
  process.exit(main(process.argv.slice(2), { targets: IDS }))
}
