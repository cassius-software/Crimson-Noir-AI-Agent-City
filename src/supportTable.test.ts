// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? The manual carries a table of what is proven on which platform (the web copy in each
 * browser, the apps, the NixOS launcher, the three UEFI images), for nine kinds of proof. A table like that turns
 * into a boast the first time a workflow changes and nobody corrects it. tools/verify/support.json is its data and
 * tools/verify/support.mjs holds it to the repository; this runs that check with every test run and pins how it
 * judges: a cell says CI shows something only while it names a check that is still there, on exactly one live line
 * (a line of a workflow job that is no comment and is not switched off; a test or scenario that is not commented
 * out or skipped, with the step that runs its file, which the data's list of steps must bear out), a "yes" rests on
 * a workflow that runs for pull requests or on main, a person's own run is anchored to the sentence that records
 * it and not to the table's own quotation of it, "nothing shows it" must say what would, a real device is never a
 * check's to claim, every target the build matrix builds has a row, nothing the data says is dropped unread, and
 * the manual's section is exactly what the data gives.
 * What breaks if it is removed? A step is renamed or a test deleted, and the manual goes on saying it proves a
 * platform works.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { spawnSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

// Computed specifiers: both are tooling under tools/, outside the page's build, loaded as the test's own modules.
const SUPPORT: string = '../tools/verify/support.mjs'
const MATRIX: string = '../tools/build/matrix.mjs'
const s = await import(SUPPORT)
const matrix = await import(MATRIX)
const ROOT = fileURLToPath(new URL('..', import.meta.url))
const read = (p: string): string | null => { try { return readFileSync(join(ROOT, p), 'utf8') } catch { return null } }

interface Anchor { file: string; text: string; job?: string }
interface Proof extends Anchor { what: string; via?: string }
interface Cell { state: string; note?: string; needs?: string; proofs?: Proof[] }
interface Row { id: string; name: string; cells: Record<string, Cell> }
interface Run extends Anchor { id: string; paths: string[]; by: Anchor[] }
interface Data { rows: Row[]; runs?: Run[]; remarks?: string[] }

const COMMITTED = s.parsed(read(s.DATA)!)
const DATA: Data = COMMITTED.data
const KINDS: string[] = s.KINDS.map((k: { id: string }) => k.id)

// ---------------------------------------------------------------------------------------------------------------
// The committed table

test('the support table holds: every proof it names is still in the repository, and every target the build matrix builds has a row', () => {
  assert.equal(COMMITTED.problem, undefined, 'tools/verify/support.json is JSON, in its written form')
  assert.deepEqual(s.problems(DATA, { read, targets: matrix.IDS }), [])
  assert.deepEqual(KINDS, ['build', 'package', 'start', 'keys', 'touch', 'pad', 'scale', 'model', 'hardware'])
  const ids = DATA.rows.map((r) => r.id)
  for (const id of matrix.IDS as string[]) assert.ok(ids.includes(id), id)
  for (const id of ['web-chromium-desktop', 'web-firefox-desktop', 'web-safari-mac', 'web-android', 'web-iphone', 'web-headset', 'nixos']) assert.ok(ids.includes(id), `${id}: the web copy in each kind of browser, and the NixOS launcher`)
  // What the owner asked to be told plainly: no real device is claimed by a check.
  for (const row of DATA.rows) assert.ok(['hand', 'none', 'na'].includes(row.cells.hardware.state), `${row.id}: a real device is a person's to report`)
  // The real workflows are read as the small ones below are: every job the data names starts at its own key, holds
  // no other job's key, and shares no line with another job of its file.
  const named = new Map<string, Set<string>>()
  const note = (a: Anchor) => { if (a.job !== undefined) named.set(a.file, (named.get(a.file) ?? new Set()).add(a.job)) }
  for (const row of DATA.rows) for (const kind of KINDS) for (const p of row.cells[kind].proofs ?? []) note(p)
  for (const run of DATA.runs ?? []) { note(run); run.by.forEach(note) }
  assert.ok(named.size >= 8, 'the data names jobs of at least eight workflows')
  for (const [file, jobs] of named) {
    const all = read(file)!.split('\n')
    const taken = new Set<number>()
    for (const job of jobs) {
      const block: string[] = s.jobBlock(all.join('\n'), job)
      assert.ok(block !== null && block[0].startsWith(`  ${job}:`), `${file}: job ${job} starts at its key`)
      assert.ok(block.slice(1).every((l) => !/^ {2}[^\s#]/.test(l)), `${file}: job ${job} holds no other job`)
      const start = all.indexOf(block[0])
      assert.deepEqual(all.slice(start, start + block.length), block, `${file}: job ${job} is one run of the file's lines`)
      for (let i = start; i < start + block.length; i++) { assert.ok(!taken.has(i), `${file}: line ${i + 1} is in two jobs`); taken.add(i) }
    }
  }
})

test('the manual carries the table the data gives, and the command line agrees', () => {
  const manual = read(s.MANUAL)!.replace(/\r\n/g, '\n')
  const section: string = s.table(DATA)
  assert.equal(s.placed(manual, section), manual, 'after a change to tools/verify/support.json run node tools/verify/support.mjs --write')
  assert.ok(manual.indexOf('## What is proven on which platform') < manual.indexOf(s.BEGIN) && manual.indexOf(s.END) < manual.indexOf('## Browser support and what is verified'), 'under its own heading, before the older notes on what was verified')
  // One line of the table for each platform, one column for each kind, in the data's order.
  const lines = section.split('\n')
  const head = lines.indexOf(`| Platform | ${s.KINDS.map((k: { head: string }) => k.head).join(' | ')} |`)
  assert.ok(head > 0)
  assert.deepEqual(lines.slice(head + 2, head + 2 + DATA.rows.length), DATA.rows.map((r) => `| ${r.name} | ${KINDS.map((k) => s.STATES[r.cells[k].state]).join(' | ')} |`))
  // Every reason a question is set aside for a platform is where a reader can see it.
  for (const row of DATA.rows) for (const kind of KINDS) if (row.cells[kind].state === 'na') assert.ok(section.replace(/\n {2}/g, ' ').includes(`: n/a. ${row.cells[kind].note}`), `${row.id} ${kind}`)
  const said: string[] = []
  assert.equal(s.main([], { root: ROOT, log: (l: string) => said.push(l), targets: matrix.IDS }), 0, said.join('\n'))
  assert.match(said[0], /^support: \d+ platforms, every proof anchored, and the manual's table is current$/)
})

// ---------------------------------------------------------------------------------------------------------------
// How it judges

const CI = '.github/workflows/ci.yml'
const APP = '.github/workflows/app.yml'
const RELEASE = '.github/workflows/release.yml'
/** A small repository that exists only here: three workflows, a test file, a scenario file and a document. */
const FILES: Record<string, string> = {
  [CI]: [
    'name: ci', 'on: [push]', 'jobs:',
    '  page:', '    runs-on: ubuntu-24.04', '    steps:',
    '      - name: Build the page and check its one file', '        run: npm run build',
    '      - name: Run the tests   # was: Check the page in every browser', '        run: npm test',
    '      # - name: Check the page on a real phone', '      #   run: x',
    '#     - name: Check the page on a real tablet',
    '      - name: Start the app on a Windows runner', '        if: false', '        run: start app.exe',
    '      - id: pick', '        name: Pick the commit to publish', '        if: ${{ false }}   # until the release', '        run: pick',
    '      - name: Lint the page, first pass', '        run: npx oxlint',
    '      - name: Write the settings the app reads', '        run: |', '          cat > settings.yml <<EOF', '          if: false', '          EOF',
    '      - name: Lint the page, second pass', '        run: npx oxlint --fix',
    '  # the browser job', '  browser:', '    steps:', '      - name: Smoke the city in headless Chrome', '        run: node tools/browser/smoke.mjs',
    '  asleep:', '    if: false', '    steps:', '      - name: A step of a job that never runs', '        run: x',
    'env:', '  NOTE: Smoke the city in a line that belongs to no job',
  ].join('\n'),
  [APP]: ['on:', '  pull_request:', '    paths:', '      - src-tauri/**', 'jobs:', '  build:', '    strategy:', '      matrix:', '        include:', '          - target: windows-x64-installer', '    steps:', '      - name: Build the installer for this target', '        run: x'].join('\n'),
  [RELEASE]: ['on:', '  push:', '    tags: [\'v*\']', '  workflow_dispatch:', 'jobs:', '  bake:', '    steps:', '      - name: Bake the release media for the tag', '        run: x'].join('\n'),
  'src/tier.test.ts': [
    'test(\'a phone with a small GPU gets the lite profile\', () => {})',
    '// test(\'a phone with no GPU gets the software profile\', () => {})',
    ' * test(\'a watch gets no profile at all, said in a block comment\', () => {})',
    'test.skip(\'a tablet gets the standard profile\', () => {})',
    'test(\'a laptop gets the high profile\', { skip: true }, () => {})',
    'test(\'a console gets the elite profile\', () => {})',
    'test(\'a console gets the elite profile, twice over\', () => {})',
    '#[test] fn a_rust_attribute_line_is_code() {}',
    '',
  ].join('\n'),
  'tools/browser/smoke.mjs': 'const SCENARIOS = { walkphone: { label: \'a walk on a phone-sized screen with touch\' } }\n',
  'docs/site.yml': 'jobs:\n  pages:\n    steps:\n      - name: A page of the documentation site\n',
  'tools/check.sh': '# check the page on every phone we own\nnode tools/verify/page.mjs --every-phone\n',
  'MANUAL.md': 'The installer was run on the owner\'s Windows laptop on 3 October.\n',
}
const fake = (path: string) => FILES[path] ?? null
const step = (text: string, job = 'page', file = CI): Proof => ({ what: 'what the step shows', file, job, text })
/** Which step of the small repository runs which files, as the data's `runs` say it. */
const TESTS: Run = { id: 'tests', file: CI, job: 'page', text: 'Run the tests', paths: ['src/**/*.test.ts', 'tools/*.sh'], by: [{ file: CI, job: 'page', text: 'run: npm test' }] }
const SMOKE: Run = { id: 'smoke', file: CI, job: 'browser', text: 'Smoke the city in headless Chrome', paths: ['tools/browser/smoke.mjs'], by: [{ file: CI, job: 'browser', text: 'run: node tools/browser/smoke.mjs' }] }
const cell = (state: string, more: Partial<Cell> = {}): Cell => ({ state, ...more })
const na = () => cell('na', { note: 'It has no such control.' })
/** One row whose cells are all "na" but those given. */
const row = (cells: Record<string, Cell>, id = 'thing', name = 'A thing'): Row => ({ id, name, cells: { ...Object.fromEntries(KINDS.map((k) => [k, na()])), ...cells } })
/** The rows with the steps their proofs name under via, and no others: a step no proof names is itself a problem. */
const dataOf = (rows: Row[], runs: Run[] = [TESTS, SMOKE]): Data => {
  const vias = new Set(rows.flatMap((r) => Object.values(r.cells).flatMap((c) => (Array.isArray(c.proofs) ? c.proofs : []).map((p) => p?.via))))
  const used = runs.filter((r) => vias.has(r.id))
  return used.length > 0 ? { rows, runs: used } : { rows }
}
const wrong = (cells: Record<string, Cell>, targets: string[] = []): string[] => s.problems(dataOf([row(cells)]), { read: fake, targets })
const GONE = 'the check was renamed, moved or removed, so read what shows this now and correct the row'
const TWICE = 'an anchor stands on one line, so that removing the check is noticed: name more of the line'

test('a cell says CI shows something only while it names a check that is still there, on one live line of its job', () => {
  assert.deepEqual(wrong({ build: cell('ci', { proofs: [step('Build the page and check its one file')] }) }), [])
  // A step renamed, a step that is in another job, a job that is gone, a file that is gone.
  assert.deepEqual(wrong({ build: cell('ci', { proofs: [step('Build the page and check its single file')] }) }), [`thing build, proof 1: no line of job page in ${CI} holds "Build the page and check its single file": ${GONE}`])
  assert.match(wrong({ start: cell('ci', { proofs: [step('Smoke the city in headless Chrome')] }) })[0], /^thing start, proof 1: no line of job page in \.github\/workflows\/ci\.yml holds "Smoke the city in headless Chrome"/)
  assert.deepEqual(wrong({ start: cell('ci', { proofs: [step('Smoke the city in headless Chrome', 'browser')] }) }), [], 'a comment line between two jobs ends neither')
  assert.match(wrong({ start: cell('ci', { proofs: [step('Smoke the city in a line that belongs to no job', 'browser')] }) })[0], /no line of job browser/, 'what follows the jobs is not the last job\'s')
  assert.deepEqual(wrong({ start: cell('ci', { proofs: [step('Smoke the city in headless Chrome', 'e2e')] }) }), [`thing start, proof 1: ${CI} has no job e2e`])
  assert.deepEqual(wrong({ start: cell('ci', { proofs: [step('Smoke the city in headless Chrome', 'browser', '.github/workflows/gone.yml')] }) }), ['thing start, proof 1: .github/workflows/gone.yml is not in the repository'])
  assert.deepEqual(wrong({ start: cell('ci', { proofs: [{ what: 'x', file: CI, text: 'Smoke the city in headless Chrome' }] }) }), [`thing start, proof 1: ${CI} is a workflow, so the proof must name the job that holds the step (job)`])
  // A comment is not the check: a step someone commented out, or what is written after a step's name.
  assert.match(wrong({ start: cell('ci', { proofs: [step('Check the page on a real phone')] }) })[0], /^thing start, proof 1: no line of job page in \.github\/workflows\/ci\.yml holds "Check the page on a real phone"/, 'a step someone commented out is not a step')
  assert.match(wrong({ start: cell('ci', { proofs: [step('Check the page on a real tablet')] }) })[0], /^thing start, proof 1: no line of job page in \.github\/workflows\/ci\.yml holds "Check the page on a real tablet"/, 'nor one commented out at the margin')
  assert.match(wrong({ start: cell('ci', { proofs: [step('Check the page in every browser')] }) })[0], /^thing start, proof 1: no line of job page in \.github\/workflows\/ci\.yml holds "Check the page in every browser"/, 'what stands after # at the end of a line is not the step')
  assert.deepEqual(wrong({ start: cell('ci', { proofs: [step('Run the tests   # was')] }) }), ['thing start, proof 1: the text "Run the tests   # was" holds " #", where a workflow line\'s comment starts: name another part of the line'])
  assert.deepEqual(wrong({ start: cell('ci', { proofs: [step('- name: Run the tests')] }) }), [], 'the same step, named without its comment')
  // A text that stands on two lines would survive the loss of one of them.
  assert.deepEqual(wrong({ build: cell('ci', { proofs: [step('Lint the page')] }) }), [`thing build, proof 1: 2 lines of job page in ${CI} hold "Lint the page": ${TWICE}`])
  assert.deepEqual(wrong({ build: cell('ci', { proofs: [step('Lint the page, second pass')] }) }), [])
  // A step or a job switched off under its name shows nothing, wherever in the step the text stands.
  assert.deepEqual(wrong({ start: cell('ci', { proofs: [step('Start the app on a Windows runner')] }) }), [`thing start, proof 1: the step that holds "Start the app on a Windows runner" in ${CI} is switched off (if: false): a check that never runs shows nothing`])
  assert.match(wrong({ start: cell('ci', { proofs: [step('run: start app.exe')] }) })[0], /^thing start, proof 1: the step that holds "run: start app\.exe" in .* is switched off/)
  assert.match(wrong({ start: cell('ci', { proofs: [step('Pick the commit to publish')] }) })[0], /^thing start, proof 1: the step that holds "Pick the commit to publish" in .* is switched off/, 'a step whose name stands under its id, switched off in the other spelling, with a comment after it')
  assert.deepEqual(wrong({ start: cell('ci', { proofs: [step('A step of a job that never runs', 'asleep')] }) }), [`thing start, proof 1: the job that holds "A step of a job that never runs" in ${CI} is switched off (if: false): a check that never runs shows nothing`])
  assert.deepEqual(wrong({ build: cell('ci', { proofs: [step('- name: Lint the page, first pass')] }) }), [], 'the step after a switched-off one is its own')
  assert.deepEqual(wrong({ build: cell('ci', { proofs: [step('Write the settings the app reads')] }) }), [], 'the words if: false inside a step\'s script are not its condition')
  // A line of the job that is in no step anchors too: a build-target entry, a setting.
  assert.deepEqual(wrong({ build: cell('ci', { proofs: [step('- target: windows-x64-installer', 'build', APP)] }) }), [])
  // A text short enough to match by accident, or broken over lines, is no anchor.
  assert.match(wrong({ build: cell('ci', { proofs: [step('Build')] }) })[0], /^thing build, proof 1: the text "Build" must be one line of at least 12 characters, so it cannot match by accident$/)
  assert.deepEqual(wrong({ build: cell('ci', { proofs: [step('Build the p')] }) }), ['thing build, proof 1: the text "Build the p" must be one line of at least 12 characters, so it cannot match by accident'], '11 characters are too few')
  assert.deepEqual(wrong({ build: cell('ci', { proofs: [step('Build the pa')] }) }), [], '12 are enough')
  assert.match(wrong({ build: cell('ci', { proofs: [step('Build the page and check its one file\n        run: npm run build')] }) })[0], /must be one line/)
  // A file is named in one spelling, from the repository's root, and is not the table's own data or test.
  for (const file of [`./${CI}`, '../elsewhere/README.md', `/root/${CI}`, 'docs\\notes.md', 'C:/notes.md', 'docs//notes.md']) assert.deepEqual(wrong({ build: cell('ci', { proofs: [{ ...step('Build the page and check its one file'), file }] }) }).slice(0, 1), [`thing build, proof 1: ${JSON.stringify(file)} is not a path from the repository's root: no leading /, no ./ or ../, no backslash`], file)
  assert.deepEqual(wrong({ build: cell('partial', { note: 'A part.', proofs: [{ what: 'x', file: 'tools/verify/support.json', text: 'A check that fetches the published page', via: 'tests' }] }) })[0], 'thing build, proof 1: tools/verify/support.json is the table\'s own data: any text stands on a line of it, so it proves nothing')
  assert.match(wrong({ build: cell('partial', { note: 'A part.', proofs: [{ what: 'x', file: 'src/supportTable.test.ts', text: 'a phone with a small GPU gets the lite profile', via: 'tests' }] }) })[0], /^thing build, proof 1: src\/supportTable\.test\.ts is the table's own test:/)
  assert.match(wrong({ build: cell('ci', { proofs: [step('Build the page <!-- support-table: end -->')] }) })[0], /^thing build, proof 1: the text .* holds one of the manual's own marks \("<!--", "-->", "support-table:"\), which would break the section it is printed in$/)
  // One to four proofs, each saying what it shows; "in part" says which part.
  assert.deepEqual(wrong({ build: cell('ci') }), ['thing build: says "ci", so it names one to four proofs, and it names 0'])
  assert.match(wrong({ build: cell('ci', { proofs: [step('Build the page and check its one file'), step('- name: Run the tests'), step('Lint the page, first pass'), step('Lint the page, second pass'), step('runs-on: ubuntu-24.04')] }) })[0], /names one to four proofs, and it names 5$/)
  assert.deepEqual(wrong({ touch: cell('partial', { proofs: [step('Smoke the city in headless Chrome', 'browser')] }) }), ['thing touch: says "partial", so its note says which part is shown, or in which stand-in'])
  assert.match(wrong({ build: cell('ci', { proofs: [{ ...step('Build the page and check its one file'), what: '' }] }) })[0], /^thing build, proof 1: says what the check shows \(what\)/)
  assert.match(wrong({ build: cell('ci', { proofs: [{ ...step('Build the page and check its one file'), what: 'x'.repeat(201) }] }) })[0], /^thing build, proof 1: says what the check shows \(what\), in one line of at most 200 characters/)
  assert.deepEqual(wrong({ build: cell('ci', { proofs: [{ ...step('Build the page and check its one file'), what: 'x'.repeat(200) }] }) }), [])
  assert.deepEqual(wrong({ build: { state: 'ci', proofs: 'x' as unknown as Proof[] } }), ['thing build: proofs is a list'])
  assert.deepEqual(wrong({ build: { state: 'ci', proofs: [null as unknown as Proof] } }), ['thing build, proof 1: not a proof'])
  assert.deepEqual(wrong({ build: cell('ci', { proofs: [{ what: 'x', text: 'Build the page and check its one file' } as Proof] }) }), ['thing build, proof 1: an anchor names a file and a text'])
})

test('a test or a scenario is a proof with the step that runs it, and the list of steps bears that out', () => {
  const title: Proof = { what: 'the lite profile for a small GPU', file: 'src/tier.test.ts', text: 'a phone with a small GPU gets the lite profile', via: 'tests' }
  const part = (proofs: Proof[]) => ({ scale: cell('partial', { note: 'A test fed a phone\'s readings.', proofs }) })
  assert.deepEqual(wrong(part([title])), [])
  const { via: _via, ...alone } = title
  assert.deepEqual(wrong(part([alone])), ['thing scale, proof 1: src/tier.test.ts is not a workflow, so the proof names under via the step that runs it, one of the data\'s runs (there are none yet)'])
  assert.deepEqual(s.problems({ rows: [row(part([title])), row(part([{ ...title, via: 'unit' }]), 'other', 'Another thing')], runs: [TESTS] }, { read: fake }), ['other scale, proof 1: src/tier.test.ts is not a workflow, so the proof names under via the step that runs it, one of the data\'s runs (tests)'])
  assert.match(wrong(part([{ ...title, via: { file: CI, job: 'page', text: 'Run the tests' } as unknown as string }]))[0], /names under via the step that runs it, one of the data's runs/, 'a step is named by its id in the list, not spelt out again')
  assert.match(wrong(part([{ ...title, text: 'a phone with a large GPU gets the lite profile' }]))[0], /^thing scale, proof 1: no line of src\/tier\.test\.ts holds "a phone with a large GPU gets the lite profile"/)
  assert.deepEqual(wrong(part([{ ...title, job: 'page' }])), ['thing scale, proof 1: src/tier.test.ts is not a workflow, so it has no job; name the step that runs it under via'])
  assert.deepEqual(wrong({ build: cell('ci', { proofs: [{ ...step('Build the page and check its one file'), via: 'tests' }] }) }).slice(0, 1), ['thing build, proof 1: a workflow step is run by its own workflow, so it has no via'])
  assert.deepEqual(wrong(part([{ what: 'x', file: 'docs/site.yml', job: 'pages', text: 'A page of the documentation site' }])), ['thing scale, proof 1: docs/site.yml is not a workflow, so it has no job; name the step that runs it under via', 'thing scale, proof 1: docs/site.yml is not a workflow, so the proof names under via the step that runs it, one of the data\'s runs (there are none yet)'], 'a workflow is a file of .github/workflows, not any YAML with jobs in it')
  // The step named must be said to run the file: a scenario is not run by the unit tests' step.
  const walk: Proof = { what: 'a walk by touch', file: 'tools/browser/smoke.mjs', text: 'a walk on a phone-sized screen with touch', via: 'smoke' }
  assert.deepEqual(wrong(part([walk])), [])
  assert.deepEqual(wrong(part([{ ...walk, via: 'tests' }])), ['thing scale, proof 1: the step tests is not said to run tools/browser/smoke.mjs (it runs src/**/*.test.ts, tools/*.sh): name the step that does, or read that step and add the path to its entry'])
  assert.deepEqual(wrong(part([{ what: 'x', file: 'tools/check.sh', text: 'node tools/verify/page.mjs --every-phone', via: 'tests' }])), [], 'one star is a name inside a folder')
  assert.match(wrong(part([{ what: 'x', file: 'tools/browser/smoke.mjs', text: 'a walk on a phone-sized screen with touch', via: 'tests' }]))[0], /is not said to run tools\/browser\/smoke\.mjs/, 'and does not reach into a folder below')
  const reach = (paths: string[]): string[] => s.problems({ rows: [row(part([walk]))], runs: [{ ...SMOKE, paths }] }, { read: fake })
  for (const paths of [['tools/browser/smoke.mjs'], ['tools/browser/*.mjs'], ['tools/**/*.mjs'], ['tools/**'], ['**/smoke.mjs'], ['src/*.ts', 'tools/browser/smoke.*']]) assert.deepEqual(reach(paths), [], paths.join(' '))
  for (const paths of [['tools/*.mjs'], ['tools/*'], ['browser/smoke.mjs'], ['tools/browser/smoke'], ['tools/browser/smoke.mjs.bak'], ['tools/browser/smokeXmjs'], ['tools/**/*.ts']]) assert.match(reach(paths)[0] ?? '', /^thing scale, proof 1: the step smoke is not said to run tools\/browser\/smoke\.mjs/, paths.join(' '))
  // A comment, a skipped test and a text on two lines are not a check that runs.
  assert.match(wrong(part([{ ...title, text: 'a phone with no GPU gets the software profile' }]))[0], /^thing scale, proof 1: no line of src\/tier\.test\.ts holds "a phone with no GPU gets the software profile"/, 'a test someone commented out')
  assert.match(wrong(part([{ ...title, text: 'a watch gets no profile at all, said in a block comment' }]))[0], /^thing scale, proof 1: no line of src\/tier\.test\.ts holds/, 'a line of a block comment')
  assert.match(wrong(part([{ what: 'x', file: 'tools/check.sh', text: 'check the page on every phone we own', via: 'tests' }]))[0], /^thing scale, proof 1: no line of tools\/check\.sh holds/, 'a comment of a script')
  assert.deepEqual(wrong(part([{ ...title, text: 'a_rust_attribute_line_is_code' }])), [], '#[ opens an attribute, not a comment')
  assert.deepEqual(wrong(part([{ ...title, text: 'a tablet gets the standard profile' }])), ['thing scale, proof 1: the line of src/tier.test.ts that holds "a tablet gets the standard profile" is a test that is skipped: a check that never runs shows nothing'])
  assert.match(wrong(part([{ ...title, text: 'a laptop gets the high profile' }]))[0], /is a test that is skipped/)
  assert.deepEqual(wrong(part([{ ...title, text: 'a console gets the elite profile' }])), [`thing scale, proof 1: 2 lines of src/tier.test.ts hold "a console gets the elite profile": ${TWICE}`])
  assert.deepEqual(wrong(part([{ ...title, text: 'a console gets the elite profile\'' }])), [], 'named with its closing quote, it is one line')

  // The list itself: each step is anchored like a proof, stands in a step, and names the lines that make it run the files.
  const one = (run: unknown): string[] => s.problems({ rows: [row(part([title]))], runs: [run] }, { read: fake })
  assert.deepEqual(one(TESTS), [])
  assert.deepEqual(s.problems({ rows: [row(part([title]))], runs: 'tests' }, { read: fake }).slice(0, 1), ['runs is a list: the steps that run the tests and scripts the proofs name'])
  assert.deepEqual(one(null).slice(0, 1), ['runs, entry 1: not a step'])
  assert.deepEqual(one({ ...TESTS, id: 'Unit Tests' }).slice(0, 1), ['runs, entry 1: has no id of small letters, digits and "-"'])
  assert.deepEqual(s.problems({ rows: [row(part([title]))], runs: [TESTS, TESTS] }, { read: fake }), ['runs tests: listed twice'])
  assert.deepEqual(one({ ...TESTS, how: 'npm test' }), ['runs tests: "how" is not a field here (id, file, job, text, paths, by), so what it says would be lost'])
  assert.deepEqual(one({ ...TESTS, file: 'src/tier.test.ts' }), ['runs tests: names the workflow step that runs the files (file, job, text)'])
  assert.match(one({ ...TESTS, text: 'Run the unit tests' })[0], /^runs tests: no line of job page in \.github\/workflows\/ci\.yml holds "Run the unit tests"/)
  assert.deepEqual(one({ ...TESTS, text: 'runs-on: ubuntu-24.04' }), ['runs tests: "runs-on: ubuntu-24.04" stands in no step of job page: what runs a file is a step'])
  for (const paths of [[], [''], ['../src/**'], 'src/**/*.test.ts']) assert.deepEqual(one({ ...TESTS, paths }).slice(0, 1), ['runs tests: paths lists the files the step runs, each a path from the repository\'s root (* and ** stand for any name)'], JSON.stringify(paths))
  for (const by of [[], undefined, Array.from({ length: 5 }, () => TESTS.by[0])]) assert.deepEqual(one({ ...TESTS, by }), ['runs tests: by names one to four lines that show the step runs those files: its own command first, then the line of the script that command reaches'])
  assert.deepEqual(one({ ...TESTS, by: [null] }), ['runs tests, line 1 of by: not a line'])
  assert.deepEqual(one({ ...TESTS, by: [{ file: CI, job: 'page', text: 'run: npm run build' }] }), ['runs tests, line 1 of by: the first line is the step\'s own command, so it stands inside the step named "Run the tests"'])
  assert.deepEqual(one({ ...TESTS, by: [{ file: CI, job: 'browser', text: 'run: node tools/browser/smoke.mjs' }] }), ['runs tests, line 1 of by: the first line is the step\'s own command, so it stands inside the step named "Run the tests"'])
  assert.deepEqual(one({ ...TESTS, text: 'Build the page and check its one file', by: [{ file: CI, job: 'browser', text: 'run: node tools/browser/smoke.mjs' }] }), ['runs tests, line 1 of by: the first line is the step\'s own command, so it stands inside the step named "Build the page and check its one file"'], 'a line of another job, though it is as far down its job as the step is down its own')
  assert.match(one({ ...TESTS, by: [{ file: CI, job: 'page', text: 'run: npm run test' }] })[0], /^runs tests, line 1 of by: no line of job page in /)
  assert.deepEqual(one({ ...TESTS, by: [...TESTS.by, { file: 'tools/check.sh', text: 'node tools/verify/page.mjs --every-phone' }] }), [], 'a further line may be in the script the command reaches')
  assert.match(one({ ...TESTS, by: [...TESTS.by, { file: 'tools/check.sh', text: 'node tools/verify/page.mjs --no-phone' }] })[0], /^runs tests, line 2 of by: no line of tools\/check\.sh holds/)
  assert.deepEqual(one({ ...TESTS, by: [{ ...TESTS.by[0], why: 'x' }] }), ['runs tests, line 1 of by: "why" is not a field here (file, text, job), so what it says would be lost'])
  assert.deepEqual(one({ ...TESTS, text: 'Start the app on a Windows runner', by: [{ file: CI, job: 'page', text: 'run: start app.exe' }] }).filter((p) => /^runs tests: /.test(p)), [`runs tests: the step that holds "Start the app on a Windows runner" in ${CI} is switched off (if: false): a check that never runs shows nothing`])
  // A step no proof names is taken out, so the list stays what the table rests on.
  assert.deepEqual(s.problems({ rows: [row(part([title]))], runs: [TESTS, SMOKE] }, { read: fake }), ['runs smoke: no proof names it under via: take the entry out'])
})

test('a "yes" rests on a workflow that runs for pull requests or on main', () => {
  for (const [yaml, runs] of [
    ['on: push\njobs:\n', true], ['on: [push, pull_request]\njobs:\n', true], ['on: workflow_dispatch\njobs:\n', false], ['on: [schedule, workflow_dispatch]   # push\njobs:\n', false], ['on: [schedule] # , push\njobs:\n', false],
    ['on:\n  pull_request:\n    paths:\n      - src/**\njobs:\n', true], ['on:\n  workflow_run:\n    workflows: [ci]\njobs:\n', true],
    ['on:\n  push:\n    branches: [main]\njobs:\n', true], ['on:\n  push:\njobs:\n', true], ['on:\n  push:\n    branches: [main]\n    tags: [\'v*\']\njobs:\n', true],
    ['on:\n  push:\n    tags: [\'v*\']\n  workflow_dispatch:\njobs:\n', false], ['on:\n  schedule:\n    - cron: \'7 3 * * *\'\n  workflow_dispatch:\njobs:\n', false],
    ['on:\n  workflow_call:\n    inputs:\n      push:\n        type: string\njobs:\n', false], ['on:\n  # pull_request:\n  workflow_dispatch:\njobs:\n', false],
    ['\'on\':\n  pull_request:\njobs:\n', true], ['name: x\njobs:\n  push:\n    steps: []\n', false], ['on:\n  workflow_dispatch:\nenv:\n  pull_request: 1\njobs:\n', false],
  ] as [string, boolean][]) assert.equal(s.runsOnChange(yaml), runs, yaml)
  for (const file of ['ci.yml', 'current.yml', 'build-matrix.yml', 'web.yml', 'nix.yml', 'windows-app.yml', 'native-e2e.yml', 'native-llm.yml', 'sync.yml']) assert.equal(s.runsOnChange(read(`.github/workflows/${file}`)), true, file)
  for (const file of ['build-release.yml', 'fuzz.yml']) assert.equal(s.runsOnChange(read(`.github/workflows/${file}`)), false, `${file} runs for a tag, on a schedule or by hand`)
  const bake = step('Bake the release media for the tag', 'bake', RELEASE)
  assert.deepEqual(wrong({ build: cell('ci', { proofs: [bake] }) }), ['thing build: says "ci", and every proof is in a workflow that runs only for a tag, on a schedule or by hand: "yes" is for what pull requests or main show'])
  assert.deepEqual(wrong({ build: cell('ci', { proofs: [bake, step('Build the installer for this target', 'build', APP)] }) }), [], 'one proof in a workflow that runs for pull requests is enough')
  assert.deepEqual(wrong({ build: cell('partial', { note: 'For a tag only.', proofs: [bake] }) }), [], '"in part" may rest on a release build: its note says so')
  // A test's workflow is that of the step that runs it.
  assert.deepEqual(wrong({ scale: cell('ci', { proofs: [{ what: 'x', file: 'src/tier.test.ts', text: 'a phone with a small GPU gets the lite profile', via: 'tests' }] }) }), [])
  const tagged: Run = { id: 'tests', file: RELEASE, job: 'bake', text: 'Bake the release media for the tag', paths: ['src/**/*.test.ts'], by: [{ file: RELEASE, job: 'bake', text: '        run: x' }] }
  assert.match(s.problems({ rows: [row({ scale: cell('ci', { proofs: [{ what: 'x', file: 'src/tier.test.ts', text: 'a phone with a small GPU gets the lite profile', via: 'tests' }] }) })], runs: [tagged] }, { read: fake })[0], /^thing scale: says "ci", and every proof is in a workflow that runs only for a tag/)
})

test('a person\'s run is anchored to the sentence that records it; nothing shown says what would; a real device is never a check\'s', () => {
  const sentence: Proof = { what: 'the installer run by its owner', file: 'MANUAL.md', text: 'run on the owner\'s Windows laptop' }
  assert.deepEqual(wrong({ hardware: cell('hand', { note: 'The owner, on his laptop.', proofs: [sentence] }) }), [])
  assert.match(wrong({ hardware: cell('hand', { note: 'The owner.', proofs: [{ ...sentence, text: 'run on the owner\'s Linux laptop' }] }) })[0], /^thing hardware, proof 1: no line of MANUAL\.md holds/)
  assert.deepEqual(wrong({ hardware: cell('hand', { proofs: [sentence] }) }), ['thing hardware: says "hand", so its note says who saw what'])
  assert.deepEqual(wrong({ hardware: cell('hand', { note: 'The owner.' }) }), ['thing hardware: says "hand", so it names one to four proofs, and it names 0'])
  assert.deepEqual(wrong({ hardware: cell('hand', { note: 'The owner.', proofs: [step('Build the page and check its one file')] }) }), ['thing hardware, proof 1: a person\'s run is anchored to the sentence of a document (.md) that records it, not to a check'])
  assert.match(wrong({ hardware: cell('hand', { note: 'The owner.', proofs: [{ what: 'x', file: 'src/tier.test.ts', text: 'a phone with a small GPU gets the lite profile' }] }) })[0], /anchored to the sentence of a document/)
  assert.match(s.problems({ rows: [row({ hardware: cell('hand', { note: 'The owner.', proofs: [{ ...sentence, via: 'tests' }] }), scale: cell('partial', { note: 'A test.', proofs: [{ what: 'x', file: 'src/tier.test.ts', text: 'a phone with a small GPU gets the lite profile', via: 'tests' }] }) })], runs: [TESTS] }, { read: fake })[0], /^thing hardware, proof 1: a person's run is anchored to the sentence of a document/, 'a recorded run has no step that runs it')
  // The section the tool writes quotes each recorded sentence: that quotation is no record.
  const quoted = (manual: string) => s.problems({ rows: [row({ hardware: cell('hand', { note: 'The owner.', proofs: [sentence] }) })] }, { read: (p: string) => (p === 'MANUAL.md' ? manual : fake(p)) })
  const section = `${s.BEGIN}\n- Real device: by hand. Recorded in: \`MANUAL.md\`, "run on the owner's Windows laptop".\n${s.END}\n`
  assert.deepEqual(quoted(`${FILES['MANUAL.md']}\n${section}`), [])
  assert.deepEqual(quoted(`The installer has not been run.\n\n${section}`), [`thing hardware, proof 1: no line of MANUAL.md holds "run on the owner's Windows laptop": ${GONE}`])
  assert.deepEqual(quoted(`${section}\n${FILES['MANUAL.md']}`), [], 'a record after the section counts as one before it does')
  assert.deepEqual(quoted(`${FILES['MANUAL.md']}\nIt was run on the owner's Windows laptop again in November.\n`), [], 'a sentence recorded twice is still recorded')
  for (const state of ['ci', 'partial']) assert.ok(wrong({ hardware: cell(state, { note: 'A runner.', proofs: [step('- name: Run the tests')] }) }).includes('thing hardware: a real device is seen by a person ("hand") or not at all ("none"), or the question does not apply ("na"): a check on a hosted runner is not the device'), state)
  const NEEDS = 'thing start: says nothing shows it, so it must say what would (needs), in more than 10 characters'
  assert.deepEqual(wrong({ start: cell('none') }), [NEEDS])
  assert.deepEqual(wrong({ start: cell('none', { note: 'Nothing starts it.' }) }), [NEEDS], 'a note is not what would show it')
  assert.deepEqual(wrong({ start: cell('none', { needs: 'A job. Yes' }) }), [NEEDS], '10 characters say too little')
  assert.deepEqual(wrong({ start: cell('none', { needs: 'A job. Yes.' }) }), [])
  assert.deepEqual(wrong({ start: cell('none', { needs: 'A job that launches the installer on a Windows runner.' }) }), [])
  assert.deepEqual(wrong({ start: cell('none', { needs: 'A job that starts it.', proofs: [step('- name: Run the tests')] }) }), ['thing start: says "none" and names a proof: one of the two is wrong'])
  assert.deepEqual(wrong({ pad: cell('na') }), ['thing pad: says the question does not apply, so its note says why'])
  assert.match(wrong({ pad: cell('na', { note: 'x', proofs: [step('- name: Run the tests')] }) })[0], /says "na" and names a proof/)
  // A state is one of the five words, as a word.
  const STATE = 'its state must be one of ci, partial, hand, none, na'
  assert.deepEqual(wrong({ pad: cell('maybe') }), [`thing pad: ${STATE}`])
  assert.deepEqual(wrong({ pad: cell('constructor') }), [`thing pad: ${STATE}`])
  assert.deepEqual(wrong({ start: { state: ['ci'] as unknown as string } }), [`thing start: ${STATE}`], 'a list holding the word is not the word: it would print "yes" with no proof')
  assert.deepEqual(wrong({ hardware: { state: ['partial'] as unknown as string } }), [`thing hardware: ${STATE}`])
  // Notes are one short line each, in plain words, and cannot end the manual's section from inside it.
  assert.match(wrong({ start: cell('none', { needs: 'x'.repeat(161) }) })[0], /^thing start: its needs is one line of at most 160 characters/)
  assert.deepEqual(wrong({ start: cell('none', { needs: 'x'.repeat(160) }) }), [])
  assert.match(wrong({ pad: cell('na', { note: 'No pad — none at all.' }) })[0], /^thing pad: its note is one line of at most 160 characters, without a long dash or one of the manual's own marks$/)
  assert.match(wrong({ pad: cell('na', { note: 'two\nlines' }) })[0], /its note is one line/)
  assert.match(wrong({ start: cell('none', { needs: 'A scenario — with a long dash in it.' }) })[0], /^thing start: its needs is one line/)
  assert.match(wrong({ start: cell('none', { needs: 'two\nlines of what would show it' }) })[0], /^thing start: its needs is one line/)
  assert.match(wrong({ start: cell('none', { needs: 'See <!-- support-table: end --> for more.' }) })[0], /^thing start: its needs is one line of at most 160 characters, without a long dash or one of the manual's own marks$/)
  assert.match(wrong({ pad: cell('na', { note: 'It ends --> here.' }) })[0], /its note is one line/)
})

test('every platform answers every kind, once; every target has a row; nothing the data says is dropped unread', () => {
  const whole = row({})
  const of = (data: unknown, targets: string[] = []): string[] => s.problems(data, { read: fake, targets })
  assert.deepEqual(of({ rows: [whole] }), [])
  const { touch: _touch, ...rest } = whole.cells
  assert.deepEqual(of({ rows: [{ ...whole, cells: rest }] }), ['thing touch: no cell: every platform answers every kind, with "na" where the question does not apply'])
  assert.deepEqual(of({ rows: [{ ...whole, cells: { ...whole.cells, speed: na() } }] }), ['thing: speed is not a kind of proof (build, package, start, keys, touch, pad, scale, model, hardware)'])
  assert.deepEqual(of({ rows: [whole, row({}, 'thing', 'Another thing')] }), ['thing: listed twice'])
  assert.deepEqual(of({ rows: [whole, row({}, 'other')] }), ['other: another row is already named "A thing": a reader could not tell the two apart'])
  assert.deepEqual(of({ rows: [] }), ['the data names no platform (rows)'])
  assert.deepEqual(of([whole]), ['the data is an object with rows, runs and remarks'])
  assert.deepEqual(of(null), ['the data is an object with rows, runs and remarks'])
  const NAME = 'thing: a row has a name a reader knows the platform by, on one line and without "|" (it stands in a table)'
  for (const name of ['A | B', '', 'a\nb', 7, 'A thing <!-- here']) assert.deepEqual(of({ rows: [{ ...whole, name }] }), [NAME], JSON.stringify(name))
  assert.deepEqual(of({ rows: [{ ...whole, id: '' }] }), ['a row has no id'])
  for (const id of ['a`|b', 'Web Copy', 'uefi_x64']) assert.deepEqual(of({ rows: [{ ...whole, id }] }), [`${id}: an id is small letters, digits and "-", as the build matrix writes its targets`])
  for (const id of matrix.IDS as string[]) assert.match(id, /^[a-z0-9-]+$/, 'the build matrix\'s own ids are written so')
  assert.deepEqual(of({ rows: [whole] }, ['thing', 'uefi-riscv64']), ['uefi-riscv64: the build matrix builds it and no row says what is proven of it'])
  // A field the tool does not know is a caveat that would vanish: a misspelt note, a proof's stray key, a second list.
  assert.deepEqual(of({ rows: [whole], remark: ['A hosted runner has no GPU.'] }), ['the data: "remark" is not a field here (rows, runs, remarks), so what it says would be lost'])
  assert.deepEqual(of({ rows: [{ ...whole, cell: {} }] }), ['thing: "cell" is not a field here (id, name, cells), so what it says would be lost'])
  assert.deepEqual(wrong({ build: { ...cell('ci', { proofs: [step('Build the page and check its one file')] }), notes: 'Linux only, never Windows.' } as Cell }), ['thing build: "notes" is not a field here (state, note, needs, proofs), so what it says would be lost'])
  assert.deepEqual(wrong({ start: { ...cell('none', { needs: 'A Windows run of it.' }), need: 'x' } as Cell }), ['thing start: "need" is not a field here (state, note, needs, proofs), so what it says would be lost'])
  assert.deepEqual(wrong({ build: cell('ci', { proofs: [{ ...step('Build the page and check its one file'), vai: 'tests', disabled: true } as Proof] }) }), ['thing build, proof 1: "vai" is not a field here (what, file, text, job, via), so what it says would be lost', 'thing build, proof 1: "disabled" is not a field here (what, file, text, job, via), so what it says would be lost'])
  // Remarks are a list of one-line sentences.
  assert.match(of({ rows: [whole], remarks: ['fine', 'two\nlines'] })[0], /^a remark is one line/)
  assert.match(of({ rows: [whole], remarks: [''] })[0], /^a remark is one line of at most 400 characters/)
  assert.match(of({ rows: [whole], remarks: ['x'.repeat(401)] })[0], /^a remark is one line/)
  assert.deepEqual(of({ rows: [whole], remarks: ['x'.repeat(400)] }), [])
  assert.deepEqual(of({ rows: [whole], remarks: 'one remark' }), ['remarks is a list of sentences'])
  assert.deepEqual(of({ rows: [whole], remarks: { a: 1 } }), ['remarks is a list of sentences'])
  // Everything wrong is named at once.
  assert.equal(wrong({ build: cell('ci'), start: cell('none'), pad: cell('na') }).length, 3)
})

test('a job\'s lines are its own: from its key to the next job, whatever stands between and after; and a step\'s are its own', () => {
  const yaml = FILES[CI]
  assert.deepEqual(s.jobBlock(yaml, 'page').slice(0, 2), ['  page:', '    runs-on: ubuntu-24.04'])
  assert.equal(s.jobBlock(yaml, 'page').at(-1), '  # the browser job', 'a comment before the next job is no job')
  assert.deepEqual(s.jobBlock(yaml, 'browser'), ['  browser:', '    steps:', '      - name: Smoke the city in headless Chrome', '        run: node tools/browser/smoke.mjs'])
  assert.equal(s.jobBlock(yaml, 'brows'), null, 'a job by its whole name')
  assert.equal(s.jobBlock(yaml, 'steps'), null, 'a key deeper in a job is not a job')
  assert.equal(s.jobBlock('name: x\non: push\n', 'page'), null)
  // CRLF, trailing comments, and a dot that is a dot: a job named axb is not the job a.b.
  assert.deepEqual(s.jobBlock('jobs: # all of them\n  axb:\n    steps: []\n  a.b:   # one\r\n    steps: []\r\n  ab:\n    steps: []\n', 'a.b'), ['  a.b:   # one', '    steps: []'])
  assert.equal(s.jobBlock('jobs:\n  axb:\n    steps: []\n', 'a.b'), null)
  // Only what stands under jobs: is a job: not a key of on:, and not a key of what follows the jobs.
  assert.equal(s.jobBlock('on:\n  push:\n    branches: [main]\njobs:\n  a:\n    steps: []\n', 'push'), null)
  assert.equal(s.jobBlock('jobs:\n  a:\n    steps: []\ndefaults:\n  run:\n    shell: bash\n', 'run'), null)
  assert.deepEqual(s.jobBlock('jobs:\n  a:\n    steps: []\n# between two jobs, at the margin\n  b:\n    steps: [x]\n', 'b'), ['  b:', '    steps: [x]', ''], 'a comment at the margin does not end the jobs')

  // A step is an item of the job's steps list: from its dash to the next item, whichever key it opens with.
  const page: string[] = s.jobBlock(yaml, 'page')
  const stepOf = (text: string) => { const at = page.findIndex((l) => l.includes(text)); const found = s.stepAround(page, at); return found === null ? null : page.slice(found.start, found.end) }
  assert.deepEqual(stepOf('Build the page and check its one file'), ['      - name: Build the page and check its one file', '        run: npm run build'])
  assert.deepEqual(stepOf('run: npm test'), ['      - name: Run the tests   # was: Check the page in every browser', '        run: npm test', '      # - name: Check the page on a real phone', '      #   run: x', '#     - name: Check the page on a real tablet'], 'a comment after a step ends nothing')
  assert.deepEqual(stepOf('Pick the commit to publish'), ['      - id: pick', '        name: Pick the commit to publish', '        if: ${{ false }}   # until the release', '        run: pick'])
  assert.deepEqual(stepOf('npx oxlint --fix'), ['      - name: Lint the page, second pass', '        run: npx oxlint --fix', '  # the browser job'])
  assert.equal(stepOf('runs-on: ubuntu-24.04'), null, 'a job\'s own setting is in no step')
  assert.equal(stepOf('    steps:'), null)
  const build: string[] = s.jobBlock(FILES[APP], 'build')
  assert.equal(s.stepAround(build, build.findIndex((l) => l.includes('- target: windows-x64-installer'))), null, 'a build-target entry is a list item, and no step')
  assert.deepEqual(s.stepAround(build, build.length - 1), { start: build.length - 2, end: build.length })
  // A steps list whose dashes stand under the key itself, and a line after the list has ended.
  const flat = ['  a:', '    steps:', '    - name: one', '      run: x', '    - name: two', '      run: y', '    timeout-minutes: 5']
  assert.deepEqual(s.stepAround(flat, 3), { start: 2, end: 4 })
  assert.deepEqual(s.stepAround(flat, 5), { start: 4, end: 6 })
  assert.equal(s.stepAround(flat, 6), null)
  assert.equal(s.stepAround(['  a:', '    with:', '      steps:', '        - name: not a step'], 3), null, 'a key named steps deeper in the job is not its list of steps')
})

test('the manual\'s section: the table, what the words mean, and below it every cell that is not a plain yes', () => {
  const sentence: Proof = { what: 'the installer run by its owner', file: 'MANUAL.md', text: 'run on the owner\'s Windows laptop' }
  const all = (cells: Record<string, Cell>): Record<string, Cell> => ({ ...Object.fromEntries(KINDS.map((k) => [k, cell('ci', { proofs: [step('Build the installer for this target', 'build', APP)] })])), ...cells })
  const data: Data = {
    rows: [
      row({
        build: cell('ci', { proofs: [step('Build the page and check its one file')] }),
        package: cell('ci', { needs: 'A check of the published copy', proofs: [step('Build the page and check its one file')] }),
        start: cell('ci', { note: 'Under an emulator, not on a machine.', proofs: [step('Smoke the city in headless Chrome', 'browser')] }),
        touch: cell('partial', { note: 'A desktop browser set to a phone\'s size.', needs: 'A run in the phone\'s own browser.', proofs: [{ what: 'a walk by touch', file: 'tools/browser/smoke.mjs', text: 'a walk on a phone-sized screen with touch', via: 'smoke' }] }),
        pad: cell('none', { needs: 'A scenario that drives a gamepad' }),
        hardware: cell('hand', { note: 'The owner, on his laptop.', proofs: [sentence] }),
      }, 'first'),
      { id: 'second', name: 'Another thing', cells: all({ hardware: cell('none', { needs: 'A person with the device.' }) }) },
      { id: 'third', name: 'A third thing', cells: all({}) },
    ],
    runs: [SMOKE],
    remarks: ['A hosted runner has no GPU'],
  }
  assert.deepEqual(s.problems(data, { read: fake }).filter((p: string) => !/^third hardware: a real device/.test(p)), [], 'the third row exists to print a row of plain yeses')
  const text: string = s.table(data)
  assert.ok(text.startsWith(`${s.BEGIN}\n\n| Platform | Built | Package checked | Started | Keys and mouse | Touch | Gamepad | Auto-scaling | Default model | Real device |\n|---|---|---|---|---|---|---|---|---|---|\n| A thing | yes | yes | yes | n/a | in part | no | n/a | n/a | by hand |\n| Another thing | yes | yes | yes | yes | yes | yes | yes | yes | no |\n| A third thing | yes | yes | yes | yes | yes | yes | yes | yes | yes |\n\nThe columns:\n- **Built**: CI builds this platform's copy from the commit.\n`))
  assert.ok(text.endsWith(`\n\nTo read with the table:\n- A hosted runner has no GPU.\n\n${s.END}`))
  assert.match(text, /^- \*\*in part\*\*: a named check shows a part of it, or shows it in a stand-in/m)
  assert.match(text, /^- \*\*yes\*\*: a check named in the data shows it for this platform, in a workflow that runs for pull requests or on main$/m)
  // The proofs of checks are counted apart from the sentences that record a person's run.
  assert.ok(text.includes('\n\nEvery "yes" and "in part" names its check in `tools/verify/support.json` (21 proofs for 3 platforms; 1 more is a\nsentence that records a person\'s run), and a test fails when a named line is renamed, removed or commented out.\nBelow, platform by platform, is every cell that is not a plain yes.\n\n'), text)
  const plain: string = s.table({ rows: [row({ build: cell('ci', { proofs: [step('Build the page and check its one file')] }) })] })
  assert.ok(plain.includes('(1 proof for 1 platform), and a test fails'), 'no person\'s run, no clause for one')
  // A plain yes is not repeated below; a yes with a caveat or with something still to show is, without its proof; the
  // rest with theirs; a question that does not apply with its reason.
  assert.ok(text.includes([
    '**A thing** (`first`)',
    '- Package checked: yes. Still to show: A check of the published copy.',
    '- Started: yes. Under an emulator, not on a machine.',
    '- Keys and mouse: n/a. It has no such control.',
    '- Touch: in part. A desktop browser set to a phone\'s size. Still to show: A run in the phone\'s own browser. Shown by:',
    '  `tools/browser/smoke.mjs`, "a walk on a phone-sized screen with touch" (run by `ci.yml`, job `browser`, "Smoke the',
    '  city in headless Chrome").',
    '- Gamepad: no. What would show it: A scenario that drives a gamepad.',
    '- Auto-scaling: n/a. It has no such control.',
    '- Default model: n/a. It has no such control.',
    '- Real device: by hand. The owner, on his laptop. Recorded in: `MANUAL.md`, "run on the owner\'s Windows laptop".',
    '',
    '**Another thing** (`second`)',
    '- Real device: no. What would show it: A person with the device.',
    '',
    '**A third thing** (`third`)',
    '- Every kind is shown by a check.',
    '',
  ].join('\n')), text)
  for (const line of text.split('\n').filter((l) => !l.startsWith('|') && !l.startsWith('<!--'))) assert.ok(line.length <= 117, line)
  const runs = new Map([[SMOKE.id, SMOKE], [TESTS.id, TESTS]])
  assert.equal(s.whereOf(step('Run the tests')), '`ci.yml`, job `page`, "Run the tests"')
  // Several checks of one file that one step runs are named together, and the step once; another step keeps them apart.
  const smoke = (text: string, via = 'smoke'): Proof => ({ what: 'a check of the smoke', file: 'tools/browser/smoke.mjs', text, via })
  const said = (text: string): Proof => ({ what: 'a sentence', file: 'MANUAL.md', text })
  assert.equal(s.whereAll([smoke('one check of the walk'), step('Run the tests'), smoke('another check of it'), said('a sentence'), said('another sentence')], runs),
    '`tools/browser/smoke.mjs`, "one check of the walk", "another check of it" (all run by `ci.yml`, job `browser`, "Smoke the city in headless Chrome"); `ci.yml`, job `page`, "Run the tests"; `MANUAL.md`, "a sentence", "another sentence"')
  assert.equal(s.whereAll([smoke('one check of the walk')], runs), s.whereOf(smoke('one check of the walk'), runs))
  assert.equal(s.whereOf(smoke('one check of the walk'), runs), '`tools/browser/smoke.mjs`, "one check of the walk" (run by `ci.yml`, job `browser`, "Smoke the city in headless Chrome")')
  assert.equal(s.whereAll([smoke('one check of the walk'), smoke('another check of it', 'tests')], runs), `${s.whereOf(smoke('one check of the walk'), runs)}; \`tools/browser/smoke.mjs\`, "another check of it" (run by \`ci.yml\`, job \`page\`, "Run the tests")`)
  assert.equal(s.whereAll([step('Run the tests'), step('Run the tests')], runs), '`ci.yml`, job `page`, "Run the tests"; `ci.yml`, job `page`, "Run the tests"', 'workflow steps are each their own')

  // No folded line begins with a word Markdown reads as a list item, a heading or a quotation: the word before it
  // comes down with it.
  for (const opener of ['-', '+', '*', '>', '#', '###', '1.', '2)']) {
    const needs = `${'word '.repeat(12)}words reaches the fold ${opener} and more words follow it here to the end`
    const folded: string = s.table({ rows: [row({ start: cell('none', { needs }) })] })
    const at = folded.split('\n').findIndex((l) => l.startsWith('- Started: no.'))
    const [first, second] = folded.split('\n').slice(at, at + 2)
    assert.ok(first.endsWith(' the') && second === `  fold ${opener} and more words follow it here to the end.`, `${opener}: ${first}\n${second}`)
    assert.deepEqual(wrong({ start: cell('none', { needs }) }), [])
  }
  const unfolded: string = s.table({ rows: [row({ start: cell('none', { needs: `${'word '.repeat(12)}words reaches the fold x and more words follow it here to the end` }) })] })
  assert.ok(unfolded.includes(' the fold\n  x and more words follow it here to the end.'), 'any other word starts the line as it falls')

  // Placing it: between the two marker lines, which the document holds once each and in order.
  const doc = `# Manual\n\nBefore.\n\n${s.BEGIN}\nold\n${s.END}\n\nAfter.\n`
  assert.equal(s.placed(doc, text), `# Manual\n\nBefore.\n\n${text}\n\nAfter.\n`)
  assert.equal(s.placed(s.placed(doc, text), text), s.placed(doc, text), 'writing it twice changes nothing')
  assert.equal(s.placed('# Manual\n', text), null)
  assert.equal(s.placed(`${s.END}\n${s.BEGIN}\n`, text), null)
  assert.equal(s.placed(`${s.BEGIN}\n${s.BEGIN}\n${s.END}\n`, text), null, 'two openings: which one is the table\'s is not guessed')
  assert.equal(s.placed(`${s.BEGIN}\n${s.END}\n${s.END}\n`, text), null, 'two ends')
})

test('the command line: it checks, it writes only on --write, and anything wrong is a failure with its reason', () => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'support-table-')))
  try {
    const put = (path: string, text: string) => { mkdirSync(dirname(join(root, path)), { recursive: true }); writeFileSync(join(root, path), text) }
    const written = (data: unknown) => `${JSON.stringify(data, null, 2)}\n`
    for (const [path, text] of Object.entries(FILES)) put(path, text)
    const data: Data = { rows: [row({ build: cell('ci', { proofs: [step('Build the page and check its one file')] }), pad: cell('none', { needs: 'A scenario that drives a gamepad.' }) })] }
    const run = (argv: string[], targets: string[] = []) => { const lines: string[] = []; return { code: s.main(argv, { root, log: (l: string) => lines.push(l), targets }), lines } }
    assert.deepEqual(run([]), { code: 1, lines: ['support: tools/verify/support.json is missing'] })
    put(s.DATA, '{ not json')
    assert.match(run([]).lines[0], /^support: tools\/verify\/support\.json is not JSON \(/)
    // The data file prints back as it stands, or a key written twice would be lost without a word.
    const FORM = 'support: tools/verify/support.json is not in its written form (two spaces a level, one line end at the end): a key stands twice, or the file was reformatted'
    put(s.DATA, JSON.stringify(data))
    assert.deepEqual(run([]), { code: 1, lines: [FORM] })
    put(s.DATA, written(data).replace('"rows": [', '"rows": [],\n  "rows": ['))
    assert.deepEqual(run([]), { code: 1, lines: [FORM] }, 'the second "rows" would have replaced the first')
    assert.deepEqual(s.parsed(written(data)), { data })
    assert.deepEqual(s.parsed(`\uFEFF${written(data).replace(/\n/g, '\r\n')}`), { data }, 'a byte order mark and CRLF line ends are a checkout\'s, not a change')
    put(s.DATA, written(data))
    assert.deepEqual(run([]), { code: 1, lines: ['support: MANUAL.md does not hold the table\'s two marker lines, once each and in order'] })
    put('MANUAL.md', `${FILES['MANUAL.md']}\n${s.BEGIN}\n${s.END}\n`)
    assert.deepEqual(run([]), { code: 1, lines: ['support: the table in MANUAL.md is not what tools/verify/support.json gives: node tools/verify/support.mjs --write'] })
    assert.equal(readFileSync(join(root, 'MANUAL.md'), 'utf8').includes('| Platform |'), false, 'a check writes nothing')
    assert.deepEqual(run(['--write']), { code: 0, lines: ['support: 1 platform written to MANUAL.md'] })
    const manual = readFileSync(join(root, 'MANUAL.md'), 'utf8')
    assert.equal(manual, `${FILES['MANUAL.md']}\n${s.table(data)}\n`)
    assert.deepEqual(run([]), { code: 0, lines: ['support: 1 platform, every proof anchored, and the manual\'s table is current'] })
    assert.deepEqual(run(['--table']), { code: 0, lines: [s.table(data)] })
    // A checkout with CRLF line ends is the same manual: the check passes, and a write keeps the line ends it found.
    put('MANUAL.md', manual.replace(/\n/g, '\r\n'))
    assert.deepEqual(run([]), { code: 0, lines: ['support: 1 platform, every proof anchored, and the manual\'s table is current'] })
    put('MANUAL.md', `${FILES['MANUAL.md']}\n${s.BEGIN}\n${s.END}\n`.replace(/\n/g, '\r\n'))
    assert.equal(run(['--write']).code, 0)
    assert.equal(readFileSync(join(root, 'MANUAL.md'), 'utf8'), manual.replace(/\n/g, '\r\n'), 'no lone LF beside CRLF')
    put('MANUAL.md', manual)
    // A check that went away, and a target with no row, fail the run before anything is written.
    put(CI, FILES[CI].replace('Build the page and check its one file', 'Build the page'))
    const gone = run(['--write'], ['thing', 'uefi-x64'])
    assert.equal(gone.code, 1)
    assert.match(gone.lines[0], /^support: thing build, proof 1: no line of job page in \.github\/workflows\/ci\.yml holds "Build the page and check its one file"/)
    assert.equal(gone.lines[1], 'support: uefi-x64: the build matrix builds it and no row says what is proven of it')
    assert.equal(readFileSync(join(root, 'MANUAL.md'), 'utf8'), manual)
    for (const argv of [['--frobnicate'], ['--write', 'x']]) assert.deepEqual(run(argv), { code: 1, lines: ['usage: node tools/verify/support.mjs [--write | --table]'] })

    // Started as a program, it takes the build matrix's own targets: a copy of the script beside a build matrix
    // that builds two things, one of them without a row.
    put(CI, FILES[CI])
    mkdirSync(join(root, 'tools/build'), { recursive: true })
    copyFileSync(join(ROOT, 'tools/verify/support.mjs'), join(root, 'tools/verify/support.mjs'))
    put('tools/build/matrix.mjs', 'export const IDS = [\'thing\', \'uefi-x64\']\n')
    const started = spawnSync(process.execPath, [join(root, 'tools/verify/support.mjs')], { encoding: 'utf8' })
    assert.equal(started.status, 1, started.stderr)
    assert.equal(started.stdout, 'support: uefi-x64: the build matrix builds it and no row says what is proven of it\n')
    put('tools/build/matrix.mjs', 'export const IDS = [\'thing\']\n')
    const passed = spawnSync(process.execPath, [join(root, 'tools/verify/support.mjs')], { encoding: 'utf8' })
    assert.deepEqual([passed.status, passed.stdout], [0, 'support: 1 platform, every proof anchored, and the manual\'s table is current\n'])
  } finally { rmSync(root, { recursive: true, force: true }) }
})
