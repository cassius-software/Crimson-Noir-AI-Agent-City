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
 * out and cannot be skipped, with the step that runs its file, which the data's list of steps must bear out), a
 * "yes" rests on a workflow that runs for pull requests or on main, a run on a real device is anchored to the
 * sentence that records it and not to the table's own quotation of it, "nothing shows it" must say what would, a
 * real device is never a check's to claim, every target the build matrix builds has a row, nothing the data says is
 * dropped unread or printed as markup, and the manual's section is exactly what the data gives.
 * What breaks if it is removed? A step is renamed or a test deleted, and the manual goes on saying it proves a
 * platform works.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { spawnSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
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
    const all = read(file)!.replace(/\r\n/g, '\n').split('\n')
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
const ODD = '.github/workflows/odd.yml'
const TWIN = '.github/workflows/twin.yml'
const FLOW = '.github/workflows/flow.yml'
/** Valid workflow text in the spellings a hand writes less often: every way a step or a job is switched off, a list
 *  of steps under the key itself, wide indents, and three lists of steps the tool does not read. */
const ODD_LINES = [
  'on: [push]', 'jobs:',
  '  quoted:', '    steps:',
  '      - name: A step switched off in quotes', '        if: \'false\'', '        run: x',
  '      - name: A step switched off with spaces after', '        if: false   ', '        run: x',
  '      - name: A step switched off in a tight expression', '        if: ${{false}}', '        run: x',
  '      - if: false', '        name: A step that opens with its condition', '        run: x',
  '      - name: A step switched off with two spaces before the word', '        if:  false', '        run: x',
  '      -   if: false', '          name: A step whose wide dash opens with its condition', '          run: x',
  '      - name: A live step before a blank line', '        run: x',
  '', '      # a comment between two steps',
  '      - name: A step switched off after a blank line and a comment', '        if: "${{ false }}"', '        run: x',
  '      - name: A live step whose script says it is off', '        run: |', '          if: \'false\'',
  '  flat:', '    steps:   # the list, with its dashes under the key', '    # a comment before the first step',
  '    - if: false', '      name: A flat step that is switched off', '      run: x',
  '    - name: A flat step that runs', '      run: y',
  '  wide:', '      if: false   # until the runner is back', '      steps:', '          - name: A step of a job with wide indents', '            run: x',
  '  spaced:', '    if: "false"  ', '    steps:', '      - name: A step of a job switched off in quotes, with spaces after', '        run: x',
  '  doubled:', '    if:  false', '    steps:', '      - name: A step of a job switched off with two spaces before the word', '        run: x',
  '  wider:', '      steps:', '          - name: A live step of a job with wide indents', '            run: x',
  '          -   name: A step with a wide dash, switched off', '              if: false', '              run: x',
  '  named:', '    steps: &shared', '      - name: A step of a list with a name of its own', '        run: x',
  '  lone:', '    steps:', '      -', '        name: A step whose dash stands alone', '        run: x',
  '  inline:', '    steps: [{ name: A step written on the line of its key, run: x }]',
  '  rust:', '    steps:',
  '      - name: The plain native tests of the workspace', '        run: cargo test --locked --workspace',
  '      - name: The native tests that need the model', '        run: cargo test --locked -- --ignored',
  '      - name: Every native test, the ignored ones too', '        run: cargo test --locked -- --include-ignored',
]
/** A small repository that exists only here: six workflows, test files, a scenario file, scripts and a document. */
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
  [ODD]: ODD_LINES.join('\n'),
  [TWIN]: ['on: [push]', 'jobs:', '  page:', '    runs-on: ubuntu-24.04', '    steps:', '      - name: Run the tests of the twin', '        run: npm test --twin'].join('\n'),
  [FLOW]: 'on: { push: { branches: [main] } }\njobs:\n  only:\n    steps:\n      - name: A step of a workflow whose triggers are in braces\n        run: x\n',
  '.github/workflows/sub/deep.yml': 'jobs:\n  deep:\n    steps:\n      - name: A step of a file GitHub does not run\n',
  'src/tier.test.ts': [
    'test(\'a phone with a small GPU gets the lite profile\', () => {})',
    '// test(\'a phone with no GPU gets the software profile\', () => {})',
    '/**', ' * test(\'a watch gets no profile at all, said in a block comment\', () => {})', ' */',
    'test.skip(\'a tablet gets the standard profile\', () => {})',
    'test(\'a laptop gets the high profile\', { skip: true }, () => {})',
    'test(\'a console gets the elite profile\', () => {})',
    'test(\'a console gets the elite profile, twice over\', () => {})',
    '#[test] fn a_rust_attribute_line_is_code() {}',
    'test.todo(\'a headset gets the standard profile\')',
    'test(\'a television gets the high profile\', { todo: true }, () => {})',
    'test(\'a kiosk gets the lite profile\', { skip:true }, () => {})',
    '  it.skip(\'a fridge gets no profile at all\', () => {})',
    'test(\'a car gets the lite profile\', { skip: !process.env.CAR && \'no car here\' }, () => {})',
    'test(\'a desk gets the high profile\', { skip: false }, () => {})',
    'xit(\'a lamp gets the lite profile\', () => {})',
    'stream.skip(\'a chair is no test, so nothing skips it\')',
    '/* test(\'a wall gets the standard profile, in a block of one line\', () => {}) */',
    'test(\'a floor gets the standard profile, after a block of one line\', () => {})',
    '    /*', 'test(\'a door gets the standard profile, inside a block comment\', () => {})', '    and its end */ test(\'a roof gets nothing: it stands after the end of a block\')',
    'test(\'a window gets the standard profile, after a block comment\', () => {})',
    '* 2 // a line that starts with a star, with a star gets the double profile',
    '',
  ].join('\n'),
  'native/tests/model.rs': [
    '#[test]', 'fn the_plan_fits_the_memory() {}',
    '#[test]', '#[ignore = "needs the model file"]', 'fn the_model_answers_a_greeting() {}',
    '#[ignore]', '/// A doc comment between the attribute and the test.', '#[test]', 'fn the_model_answers_twice() {}',
    '#[test] #[ignore] fn the_model_answers_on_one_line() {}',
    '// #[test] fn a_rust_test_someone_commented_out() {}',
    '#[test]', 'fn the_plan_still_fits_after_the_model() {}',
    '',
  ].join('\n'),
  'tools/browser/smoke.mjs': 'const SCENARIOS = { walkphone: { label: \'a walk on a phone-sized screen with touch\' } }\n',
  'docs/site.yml': 'jobs:\n  pages:\n    steps:\n      - name: A page of the documentation site\n',
  'tools/check.sh': '# check the page on every phone we own\nnode tools/verify/page.mjs --every-phone\n#[ -f page.html ] && node tools/verify/page.mjs --an-old-guard\n',
  'tools/package.nix': '/* checkPhase = "node tools/check.mjs --in-a-block";\n*/\n  # checkPhase = "node tools/check.mjs --after-a-hash";\n  // { checkPhase = "node tools/check.mjs --after-two-slashes"; }\n',
  'tools/steps.txt': '#!keep: a line of a file of no known kind that begins like a shebang\n * a starred line of a file of no known kind\n',
  'MANUAL.md': 'The installer was run on the owner\'s Windows laptop on 3 October.\n\n* The phone ran the city on 4 October, a record kept in a list.\n# The tablet ran the city on 5 October, a record kept in a heading.\n',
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
/** What a name, a note or a remark must be, as the tool says it. */
const PLAIN = 'with no space at either end, no long dash, none of the manual\'s own marks and nothing Markdown reads as markup (*, `, \\, ~~, __, a tag)'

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
  // Switched off is switched off in every spelling: quoted, with spaces after it, as a tight expression, on the
  // step's dash line, after a blank line and a comment, in a list whose dashes stand under the key, at any indent.
  const odd = (text: string, job = 'quoted') => wrong({ start: cell('ci', { proofs: [step(text, job, ODD)] }) })
  const off = (what: string, text: string) => [`thing start, proof 1: the ${what} that holds ${JSON.stringify(text)} in ${ODD} is switched off (if: false): a check that never runs shows nothing`]
  for (const text of ['A step switched off in quotes', 'A step switched off with spaces after', 'A step switched off in a tight expression', 'A step that opens with its condition', 'A step switched off after a blank line and a comment', 'A step switched off with two spaces before the word', 'A step whose wide dash opens with its condition']) assert.deepEqual(odd(text), off('step', text))
  assert.deepEqual(odd('A live step before a blank line'), [])
  assert.deepEqual(odd('A live step whose script says it is off'), [], 'quoted words in a script are not the step\'s condition either')
  assert.deepEqual(odd('A flat step that is switched off', 'flat'), off('step', 'A flat step that is switched off'), 'the step is off, and it is the step that is said to be')
  assert.deepEqual(odd('A flat step that runs', 'flat'), [], 'a step that opens with if: false does not switch its whole job off')
  assert.deepEqual(odd('A step of a job with wide indents', 'wide'), off('job', 'A step of a job with wide indents'), 'a job\'s settings stand where its first one stands, whatever the indent')
  assert.deepEqual(odd('A step of a job switched off in quotes, with spaces after', 'spaced'), off('job', 'A step of a job switched off in quotes, with spaces after'))
  assert.deepEqual(odd('A step of a job switched off with two spaces before the word', 'doubled'), off('job', 'A step of a job switched off with two spaces before the word'))
  assert.deepEqual(odd('A live step of a job with wide indents', 'wider'), [])
  assert.deepEqual(odd('A step with a wide dash, switched off', 'wider'), off('step', 'A step with a wide dash, switched off'), 'a step\'s settings stand where the text after its dash begins')
  // A list of steps the tool does not read is said, not passed: it could not tell a switched-off step there.
  const unread = (text: string, job: string) => [`thing start, proof 1: the steps of job ${job} in ${ODD} are written in a way this tool does not read (it reads "steps:" alone on its line, then items that start with "- "), so it cannot tell whether the step that holds ${JSON.stringify(text)} is switched off`]
  assert.deepEqual(odd('A step of a list with a name of its own', 'named'), unread('A step of a list with a name of its own', 'named'))
  assert.deepEqual(odd('A step whose dash stands alone', 'lone'), unread('A step whose dash stands alone', 'lone'))
  assert.deepEqual(odd('A step written on the line of its key', 'inline'), unread('A step written on the line of its key', 'inline'))
  // A text that stands only in a comment is said to: the check was not renamed, it was commented out.
  const DEAD = 'it stands only in a comment, and a check that is commented out shows nothing'
  assert.deepEqual(wrong({ start: cell('ci', { proofs: [step('Check the page on a real phone')] }) }), [`thing start, proof 1: no line of job page in ${CI} holds "Check the page on a real phone": ${DEAD} (a line that starts with "#", or what follows " #")`])
  assert.deepEqual(wrong({ start: cell('ci', { proofs: [step('Check the page in every browser')] }) }), [`thing start, proof 1: no line of job page in ${CI} holds "Check the page in every browser": ${DEAD} (a line that starts with "#", or what follows " #")`])
  // Only a file of .github/workflows itself is a workflow: GitHub runs nothing from a folder below it.
  assert.deepEqual(wrong({ start: cell('ci', { proofs: [step('A step of a file GitHub does not run', 'deep', '.github/workflows/sub/deep.yml')] }) }), ['thing start, proof 1: .github/workflows/sub/deep.yml is not a workflow, so it has no job; name the step that runs it under via', 'thing start, proof 1: .github/workflows/sub/deep.yml is not a workflow, so the proof names under via the step that runs it, one of the data\'s runs (there are none yet)'])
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
  assert.deepEqual(wrong(part([{ ...title, text: 'a_rust_attribute_line_is_code' }])), [], 'in a script of the page # opens no comment')
  const SKIPPED = (text: string) => [`thing scale, proof 1: the line of src/tier.test.ts that holds ${JSON.stringify(text)} is a test that is skipped, or can be (skip, todo): a check that may not run shows nothing`]
  for (const text of ['a tablet gets the standard profile', 'a laptop gets the high profile', 'a headset gets the standard profile', 'a television gets the high profile', 'a kiosk gets the lite profile', 'a fridge gets no profile at all', 'a lamp gets the lite profile']) assert.deepEqual(wrong(part([{ ...title, text }])), SKIPPED(text))
  assert.deepEqual(wrong(part([{ ...title, text: 'a car gets the lite profile' }])), SKIPPED('a car gets the lite profile'), 'a test skipped under a condition can be skipped: the tool cannot tell when')
  assert.deepEqual(wrong(part([{ ...title, text: 'a desk gets the high profile' }])), [], 'skip: false skips nothing')
  assert.deepEqual(wrong(part([{ ...title, text: 'a chair is no test, so nothing skips it' }])), [], 'another thing\'s .skip( is not a test\'s')
  // A block comment is a comment to its last line, and nothing after it is.
  const DEAD = 'it stands only in a comment, and a check that is commented out shows nothing'
  for (const text of ['a wall gets the standard profile, in a block of one line', 'a door gets the standard profile, inside a block comment', 'a roof gets nothing: it stands after the end of a block', 'a phone with no GPU gets the software profile']) assert.deepEqual(wrong(part([{ ...title, text }])), [`thing scale, proof 1: no line of src/tier.test.ts holds ${JSON.stringify(text)}: ${DEAD}`], text)
  for (const text of ['a floor gets the standard profile, after a block of one line', 'a window gets the standard profile, after a block comment', 'with a star gets the double profile']) assert.deepEqual(wrong(part([{ ...title, text }])), [], text)
  assert.deepEqual(s.liveLines('a.ts', ['x', '  /* a', 'b', 'c */ d', 'e', '/* f */', 'g', '// h', '# i', '* j']), [true, false, false, false, true, false, true, false, true, true])
  assert.deepEqual(s.liveLines('a.rs', ['#[test]', '#![no_std]', '// x', '/// doc', 'fn a() {}', '*total += 1;', '# not Rust, and no comment']), [true, true, false, false, true, true, true])
  assert.deepEqual(s.liveLines('a.py', ['#!/usr/bin/env python3', '# x', '#[x]', '// floor division is code', 'x = 1  # after code']), [false, false, false, true, true], 'in a script every line that starts with # is a comment, and a comment after code is not seen')
  assert.deepEqual(s.liveLines('a.nix', ['/* a', 'b */', '# c', '// d', 'e']), [false, false, false, true, true])
  assert.deepEqual(s.liveLines('notes', ['#!x', '#[x]', '# y', ' * z', '// w', '/* v */', 'u']), [true, true, false, false, false, false, true], 'a file of no known kind: every mark, with #! and #[ left as code')
  // The same in a script, a package file and a file of no known kind, each run by a step that is said to run it.
  const SCRIPTS: Run = { id: 'scripts', file: CI, job: 'page', text: 'Lint the page, second pass', paths: ['tools/*.sh', 'tools/*.nix', 'tools/*.txt'], by: [{ file: CI, job: 'page', text: 'run: npx oxlint --fix' }] }
  const script = (file: string, text: string): string[] => s.problems({ rows: [row(part([{ what: 'x', file, text, via: 'scripts' }]))], runs: [SCRIPTS] }, { read: fake })
  const dead = (file: string, text: string) => [`thing scale, proof 1: no line of ${file} holds ${JSON.stringify(text)}: ${DEAD}`]
  assert.deepEqual(script('tools/check.sh', 'node tools/verify/page.mjs --every-phone'), [])
  assert.deepEqual(script('tools/check.sh', 'node tools/verify/page.mjs --an-old-guard'), dead('tools/check.sh', 'node tools/verify/page.mjs --an-old-guard'), 'in a shell script #[ opens a comment like any #')
  assert.deepEqual(script('tools/package.nix', 'node tools/check.mjs --in-a-block'), dead('tools/package.nix', 'node tools/check.mjs --in-a-block'))
  assert.deepEqual(script('tools/package.nix', 'node tools/check.mjs --after-a-hash'), dead('tools/package.nix', 'node tools/check.mjs --after-a-hash'))
  assert.deepEqual(script('tools/package.nix', 'node tools/check.mjs --after-two-slashes'), [], 'two slashes are an operator there')
  assert.deepEqual(script('tools/steps.txt', 'a file of no known kind that begins like a shebang'), [])
  assert.deepEqual(script('tools/steps.txt', 'a starred line of a file of no known kind'), dead('tools/steps.txt', 'a starred line of a file of no known kind'))
  // A Rust test marked #[ignore] runs only in a step that asks for those, and such a step runs no other test.
  const cargo = (id: string, name: string, command: string): Run => ({ id, file: ODD, job: 'rust', text: name, paths: ['native/tests/*.rs'], by: [{ file: ODD, job: 'rust', text: command }] })
  const BARE = cargo('bare', 'The plain native tests of the workspace', 'run: cargo test --locked --workspace')
  const IGNORED = cargo('ignored', 'The native tests that need the model', 'run: cargo test --locked -- --ignored')
  const BOTH = cargo('both', 'Every native test, the ignored ones too', 'cargo test --locked -- --include-ignored')
  const rust = (text: string, run: Run): string[] => s.problems({ rows: [row(part([{ what: 'x', file: 'native/tests/model.rs', text, via: run.id }]))], runs: [run] }, { read: fake })
  assert.deepEqual(rust('fn the_plan_fits_the_memory', BARE), [])
  assert.deepEqual(rust('fn the_plan_still_fits_after_the_model', BARE), [], 'an attribute belongs to the test under it, not to every test below')
  for (const text of ['fn the_model_answers_a_greeting', 'fn the_model_answers_twice', 'fn the_model_answers_on_one_line']) {
    assert.deepEqual(rust(text, BARE), ['thing scale, proof 1: the line of native/tests/model.rs is a test marked #[ignore], and no line of the step bare asks for those (--ignored): a check that does not run shows nothing'], text)
    assert.deepEqual(rust(text, IGNORED), [], text)
    assert.deepEqual(rust(text, BOTH), [], text)
  }
  assert.deepEqual(rust('fn the_plan_fits_the_memory', IGNORED), ['thing scale, proof 1: the step ignored runs only the tests marked #[ignore] (--ignored), and the line of native/tests/model.rs is not one: the step does not run it'])
  assert.deepEqual(rust('fn the_plan_fits_the_memory', BOTH), [])
  assert.deepEqual(rust('fn a_rust_test_someone_commented_out', BARE), dead('native/tests/model.rs', 'fn a_rust_test_someone_commented_out'))
  assert.deepEqual(rust('fn a_rust_test_someone_commented_out', IGNORED), dead('native/tests/model.rs', 'fn a_rust_test_someone_commented_out'), 'a line that is not there is said once')
  // A document is the record of a run, never a check: not the proof of a "yes" or an "in part", with a step or without.
  const DOCS: Run = { ...SCRIPTS, id: 'docs', paths: ['*.md'] }
  const record: Proof = { what: 'x', file: 'MANUAL.md', text: 'run on the owner\'s Windows laptop' }
  assert.deepEqual(s.problems({ rows: [row(part([title, { ...record, via: 'docs' }]))], runs: [TESTS, DOCS] }, { read: fake }).sort(), ['runs docs: no proof names it under via: take the entry out', 'thing scale, proof 2: MANUAL.md is a document, and a document is not a check: "partial" names a workflow step, a test or a line of a script'])
  assert.deepEqual(wrong({ scale: cell('ci', { proofs: [record] }) }), ['thing scale, proof 1: MANUAL.md is a document, and a document is not a check: "ci" names a workflow step, a test or a line of a script'])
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
  const FIRST = (name: string) => [`runs tests, line 1 of by: the first line is the step's own command: another line than ${JSON.stringify(name)}, inside the step that line names`]
  assert.deepEqual(one({ ...TESTS, by: [{ file: CI, job: 'page', text: 'run: npm run build' }] }), FIRST('Run the tests'), 'a line of the step before')
  assert.deepEqual(one({ ...TESTS, by: [{ file: CI, job: 'page', text: 'run: npx oxlint --fix' }] }), FIRST('Run the tests'), 'a line of a step after')
  assert.deepEqual(one({ ...TESTS, by: [{ file: CI, job: 'browser', text: 'run: node tools/browser/smoke.mjs' }] }), FIRST('Run the tests'))
  assert.deepEqual(one({ ...TESTS, text: 'Build the page and check its one file', by: [{ file: CI, job: 'browser', text: 'run: node tools/browser/smoke.mjs' }] }), FIRST('Build the page and check its one file'), 'a line of another job, though it is as far down its job as the step is down its own')
  assert.deepEqual(one({ ...TESTS, file: ODD, job: 'rust', text: 'Every native test, the ignored ones too', by: [{ file: ODD, job: 'flat', text: '      run: y' }] }), FIRST('Every native test, the ignored ones too'), 'a line of another job that stands just as far down its job as the step\'s command does')
  assert.deepEqual(one({ ...TESTS, text: 'Build the page and check its one file', by: [{ file: TWIN, job: 'page', text: 'run: npm test --twin' }] }), FIRST('Build the page and check its one file'), 'a line of another workflow, though its job has the same name and the line stands as far down as the step\'s command')
  assert.deepEqual(one({ ...TESTS, by: [{ file: TWIN, job: 'page', text: 'run: npm test --twin' }] }), FIRST('Run the tests'))
  assert.deepEqual(one({ ...TESTS, by: [{ file: CI, job: 'page', text: 'Run the tests' }] }), FIRST('Run the tests'), 'the step\'s name again shows nothing about what the step runs')
  assert.deepEqual(one({ ...TESTS, by: [...TESTS.by, ...TESTS.by] }), ['runs tests, line 2 of by: the same line as an earlier one: each line shows one more thing'])
  assert.deepEqual(one({ ...TESTS, by: [...TESTS.by, { file: TWIN, job: 'page', text: 'run: npm test' }] }), [], 'the same words on a line of another file are another line')
  assert.deepEqual(one({ ...TESTS, by: [...TESTS.by, { file: 'MANUAL.md', text: 'run on the owner\'s Windows laptop' }] }), ['runs tests, line 2 of by: a document runs nothing: name the line of the workflow or the script'])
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
    ['\'on\':\n  pull_request:\njobs:\n', true], ['on:\n  workflow_dispatch:\nenv:\n  pull_request: 1\njobs:\n', false],
    // A push for tags alone, however it is written: in braces, with wide or narrow indents, in quotes, under a comment.
    ['on:\n  push: { tags: [\'v*\'] }\njobs:\n', false], ['on:\n    push:\n        tags:\n            - \'v*\'\njobs:\n', false], ['on:\n push:\n  tags: [v1]\njobs:\n', false],
    ['on:\n  "push":\n    "tags": [\'v*\']\njobs:\n', false], ['on:\n  push:   # every push\n    # but only these\n    tags: [\'v*\']\njobs:\n', false],
    ['on:\n  push: { branches: [main], tags: [\'v*\'] }\njobs:\n', true], ['on:\n  push:\n    branches:\n      - main\njobs:\n', true], ['on:\n  push:\n    branches: [\'**\']\njobs:\n', true],
    // A push to another branch, a pull request that is only closed or labelled, another event with a like name.
    ['on:\n  push:\n    branches: [gh-pages]\njobs:\n', false], ['on:\n  push:\n    branches:\n      - gh-pages\n      - docs\njobs:\n', false],
    ['on:\n  pull_request:\n    types: [closed]\njobs:\n', false], ['on:\n  pull_request:\n    types: [opened, synchronize]\njobs:\n', true], ['on:\n  pull_request:\n    types: [opened]\njobs:\n', true], ['on:\n  pull_request:\n    types: [synchronize]\njobs:\n', true], ['on:\n  pull_request:\n    types:\n      - labeled\n      - reopened\njobs:\n', true],
    ['on:\n  push:\n    tags: [\'v*\']\n  pull_request:\n    types: [labeled]\njobs:\n', false], ['on:\n  pull_request_target:\njobs:\n', false],
    ['on:\n  workflow_dispatch:\n    inputs:\n      pull_request:\n        type: string\njobs:\n', false],
    // A list of dashes under the key.
    ['on:\n  - push\n  - workflow_dispatch\njobs:\n', true], ['on:\n  - workflow_dispatch\n  - \'schedule\'\njobs:\n', false], ['on: push # main\njobs:\n', true],
    // Not read, and said so: no "on:", the whole of it in braces, a list that runs on to the next line, a value where a mapping belongs.
    ['name: x\njobs:\n  push:\n    steps: []\n', null], ['on: { push: { branches: [main] } }\njobs:\n', null], ['on: [workflow_dispatch,\n  push]\njobs:\n', null], ['on:\n  push: main\njobs:\n', null], ['on: [push, pull-request]\njobs:\n', null],
    ['on:\n  push:\n    branches: [main]\n pull_request:\njobs:\n', null], ['on:\njobs:\n', null], ['on:\n  - push: {}\njobs:\n', null],
  ] as [string, boolean | null][]) assert.equal(s.runsOnChange(yaml), runs, yaml)
  assert.deepEqual([...s.eventsOf('on:\n  push:\n    branches: [main]\n    paths-ignore:\n      - docs/**\n  schedule:\n    - cron: \'7 3 * * *\'\n  workflow_dispatch: ~\njobs:\n')].map(([e, set]: [string, Map<string, string>]) => [e, [...set.keys()]]), [['push', ['branches', 'paths-ignore']], ['schedule', ['-']], ['workflow_dispatch', []]])
  // Every workflow of the repository is read, and each answer is the one a reader of its "on:" gives.
  const AT_A_CHANGE = ['build-matrix.yml', 'ci.yml', 'current.yml', 'iphone.yml', 'model-ladder.yml', 'native-e2e.yml', 'native-llm.yml', 'nix.yml', 'selfheal.yml', 'site-model.yml', 'sync.yml', 'web.yml', 'windows-app.yml']
  const workflows = readdirSync(join(ROOT, '.github/workflows')).filter((f) => /\.ya?ml$/.test(f)).sort()
  assert.deepEqual(workflows, [...AT_A_CHANGE, 'build-release.yml', 'fuzz.yml'].sort(), 'a new workflow is read here by hand before the table rests on it')
  for (const file of workflows) assert.equal(s.runsOnChange(read(`.github/workflows/${file}`)), AT_A_CHANGE.includes(file), AT_A_CHANGE.includes(file) ? file : `${file} runs for a tag, on a schedule or by hand`)
  const bake = step('Bake the release media for the tag', 'bake', RELEASE)
  assert.deepEqual(wrong({ build: cell('ci', { proofs: [bake] }) }), ['thing build: says "ci", and every proof is in a workflow that runs only for a tag, on a schedule or by hand: "yes" is for what pull requests or main show'])
  assert.deepEqual(wrong({ build: cell('ci', { proofs: [bake, step('Build the installer for this target', 'build', APP)] }) }), [], 'one proof in a workflow that runs for pull requests is enough')
  assert.deepEqual(wrong({ build: cell('partial', { note: 'For a tag only.', proofs: [bake] }) }), [], '"in part" may rest on a release build: its note says so')
  // A workflow whose "on:" the tool cannot read holds no "yes", alone or beside one it can read.
  const braces = step('A step of a workflow whose triggers are in braces', 'only', FLOW)
  const UNREAD = `thing build: says "ci", and this tool cannot read when ${FLOW} runs (its "on:" is missing, or written in a way it does not read), so it cannot hold the "yes" to a workflow that runs for changes`
  assert.deepEqual(wrong({ build: cell('ci', { proofs: [braces] }) }), [UNREAD])
  assert.deepEqual(wrong({ build: cell('ci', { proofs: [braces, step('Build the installer for this target', 'build', APP)] }) }), [UNREAD])
  assert.deepEqual(wrong({ build: cell('partial', { note: 'In part.', proofs: [braces] }) }), [], '"in part" does not ask when')
  // A test's workflow is that of the step that runs it.
  assert.deepEqual(wrong({ scale: cell('ci', { proofs: [{ what: 'x', file: 'src/tier.test.ts', text: 'a phone with a small GPU gets the lite profile', via: 'tests' }] }) }), [])
  const tagged: Run = { id: 'tests', file: RELEASE, job: 'bake', text: 'Bake the release media for the tag', paths: ['src/**/*.test.ts'], by: [{ file: RELEASE, job: 'bake', text: '        run: x' }] }
  assert.match(s.problems({ rows: [row({ scale: cell('ci', { proofs: [{ what: 'x', file: 'src/tier.test.ts', text: 'a phone with a small GPU gets the lite profile', via: 'tests' }] }) })], runs: [tagged] }, { read: fake })[0], /^thing scale: says "ci", and every proof is in a workflow that runs only for a tag/)
})

test('a person\'s run is anchored to the sentence that records it; nothing shown says what would; a real device is never a check\'s', () => {
  const sentence: Proof = { what: 'the installer run by its owner', file: 'MANUAL.md', text: 'run on the owner\'s Windows laptop' }
  assert.deepEqual(wrong({ hardware: cell('hand', { note: 'The owner, on his laptop.', proofs: [sentence] }) }), [])
  assert.match(wrong({ hardware: cell('hand', { note: 'The owner.', proofs: [{ ...sentence, text: 'run on the owner\'s Linux laptop' }] }) })[0], /^thing hardware, proof 1: no line of MANUAL\.md holds/)
  for (const text of ['The phone ran the city on 4 October', 'The tablet ran the city on 5 October']) assert.deepEqual(wrong({ hardware: cell('hand', { note: 'The owner.', proofs: [{ ...sentence, text }] }) }), [], 'a sentence in a list or a heading is a sentence: a document has no comments')
  assert.deepEqual(wrong({ hardware: cell('hand', { proofs: [sentence] }) }), ['thing hardware: says "hand", so its note says what was run on the device'])
  assert.deepEqual(wrong({ hardware: cell('hand', { note: 'The owner.' }) }), ['thing hardware: says "hand", so it names one to four proofs, and it names 0'])
  assert.deepEqual(wrong({ hardware: cell('hand', { note: 'The owner.', proofs: [step('Build the page and check its one file')] }) }), ['thing hardware, proof 1: a run on a real device is anchored to the sentence of a document (.md) that records it, not to a check'])
  assert.match(wrong({ hardware: cell('hand', { note: 'The owner.', proofs: [{ what: 'x', file: 'src/tier.test.ts', text: 'a phone with a small GPU gets the lite profile' }] }) })[0], /anchored to the sentence of a document/)
  assert.match(s.problems({ rows: [row({ hardware: cell('hand', { note: 'The owner.', proofs: [{ ...sentence, via: 'tests' }] }), scale: cell('partial', { note: 'A test.', proofs: [{ what: 'x', file: 'src/tier.test.ts', text: 'a phone with a small GPU gets the lite profile', via: 'tests' }] }) })], runs: [TESTS] }, { read: fake })[0], /^thing hardware, proof 1: a run on a real device is anchored to the sentence of a document/, 'a recorded run has no step that runs it')
  // The section the tool writes quotes each recorded sentence: that quotation is no record.
  const quoted = (manual: string) => s.problems({ rows: [row({ hardware: cell('hand', { note: 'The owner.', proofs: [sentence] }) })] }, { read: (p: string) => (p === 'MANUAL.md' ? manual : fake(p)) })
  const section = `${s.BEGIN}\n- Real device: by hand. Recorded in: \`MANUAL.md\`, \`run on the owner's Windows laptop\`.\n${s.END}\n`
  assert.deepEqual(quoted(`${FILES['MANUAL.md']}\n${section}`), [])
  assert.deepEqual(quoted(`The installer has not been run.\n\n${section}`), [`thing hardware, proof 1: no line of MANUAL.md holds "run on the owner's Windows laptop": ${GONE}`])
  assert.deepEqual(quoted(`${section}\n${FILES['MANUAL.md']}`), [], 'a record after the section counts as one before it does')
  assert.deepEqual(quoted(`${FILES['MANUAL.md']}\nIt was run on the owner's Windows laptop again in November.\n`), [], 'a sentence recorded twice is still recorded')
  for (const state of ['ci', 'partial']) assert.ok(wrong({ hardware: cell(state, { note: 'A runner.', proofs: [step('- name: Run the tests')] }) }).includes('thing hardware: a real device is shown by a recorded run on one ("hand") or not at all ("none"), or the question does not apply ("na"): a check on a hosted runner is not the device'), state)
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
  // Notes are one short line each, in plain words, and cannot end the manual's section from inside it or be read as markup there.
  const NOTE = [`thing pad: its note is one line of at most 160 characters, ${PLAIN}`]
  const NEED = [`thing start: its needs is one line of at most 160 characters, ${PLAIN}`]
  assert.deepEqual(wrong({ start: cell('none', { needs: 'x'.repeat(161) }) }), NEED)
  assert.deepEqual(wrong({ start: cell('none', { needs: 'x'.repeat(160) }) }), [])
  for (const note of ['No pad — none at all.', 'two\nlines', 'It ends --> here.', 'It has *no* pad.', 'It has no `pad`.', 'It has <b>no</b> pad.', 'It has no pad\\.', 'It has __no__ pad.', 'It has ~~a~~ no pad.', ' It has no pad.', 'It has no pad. ', 'It has no pad.\t']) assert.deepEqual(wrong({ pad: cell('na', { note }) }), NOTE, JSON.stringify(note))
  assert.deepEqual(wrong({ pad: cell('na', { note: 'It is 2 * 3 keys wide.' }) }), NOTE, 'a star is refused wherever it stands')
  assert.deepEqual(wrong({ pad: cell('na', { note: 'It has fewer than 3 < 4 keys, and 5 > 4.' }) }), [], 'a "<" before a space opens no tag')
  for (const needs of ['A scenario — with a long dash in it.', 'two\nlines of what would show it', 'See <!-- support-table: end --> for more.', 'A scenario that presses `E` at a door.', '  A scenario that presses a key.']) assert.deepEqual(wrong({ start: cell('none', { needs }) }), NEED, JSON.stringify(needs))
  assert.deepEqual(wrong({ pad: cell('na', { note: '   ' }) }), NOTE, 'a note of spaces alone is refused')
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
  const NAME = `thing: a row has a name a reader knows the platform by, of at most 60 characters, without "|", "<" or ">" (it stands in a table), ${PLAIN}`
  for (const name of ['A | B', '', 'a\nb', 7, 'A thing <!-- here', 'x'.repeat(61), 'A <b>thing</b>', 'A thing > B', 'A thing < B', ' A thing', 'A thing ', 'A *thing*', 'A `thing`', 'A thing \u2014 B', 'A__thing__', 'A \\ thing']) assert.deepEqual(of({ rows: [{ ...whole, name }] }), [NAME], JSON.stringify(name))
  assert.deepEqual(of({ rows: [{ ...whole, name: 'x'.repeat(60) }] }), [])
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
  // Remarks are a list of one-line sentences in plain words, none of which Markdown would read as a list, a heading or a quotation.
  const REMARK = (r: string) => [`a remark is one line of at most 400 characters that does not begin like a list item, a heading or a quotation, ${PLAIN}: ${JSON.stringify(r.slice(0, 60))}`]
  for (const r of ['two\nlines', '', 'x'.repeat(401), '# A heading by accident', '###### deep', '> a quotation', '>=4 GB of memory is asked for.', '- a list item', '+ another', '1. first', '2) second', 'It has *stars*.', 'It has a `tick`.', 'A <b>tag</b>.', ' a space before', 'a space after ', '~~~ a fence']) assert.deepEqual(of({ rows: [whole], remarks: ['fine', r] }), REMARK(r), JSON.stringify(r))
  for (const r of ['x'.repeat(400), '#hashtag is a word', '-5 degrees is a number', '10.5 inches is a size', 'A hosted runner has no GPU: 2 > 1, and 1 < 2.']) assert.deepEqual(of({ rows: [whole], remarks: [r] }), [], r)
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
  assert.deepEqual(s.stepAround(['  a:', '    steps:', '      - name: one', '        run: x', '    timeout-minutes: 5'], 3), { start: 2, end: 4 }, 'a step ends where a line stands less deep than its dash')
  assert.equal(s.stepAround(['  a:', '    with:', '      steps:', '        - name: not a step'], 3), null, 'a key named steps deeper in the job is not its list of steps')
  // Wide indents: a job's settings stand where its first line stands, and a step's where the text after its dash does.
  const odd = (job: string): string[] => s.jobBlock(FILES[ODD], job)
  assert.deepEqual(s.stepAround(odd('wider'), 3), { start: 2, end: 4 })
  assert.deepEqual(s.stepAround(odd('wider'), 5), { start: 4, end: 7 })
  assert.deepEqual(s.stepAround(odd('flat'), 4), { start: 3, end: 6 }, 'a comment before the first step is no step')
  // Lists of steps the tool does not read: it says so (false) and never guesses a step.
  for (const job of ['named', 'lone', 'inline']) assert.equal(s.stepAround(odd(job), odd(job).length - 1), false, job)
  assert.equal(s.stepAround(odd('named'), 1), false, 'the key itself, when it is not written plainly')
  assert.equal(s.stepAround(odd('named'), 0), null, 'the job\'s first line stands before its steps')
  assert.equal(s.stepAround(['  a:', '    \'steps\':', '      - name: one'], 2), false, 'a quoted key is the key, and is not read')
  assert.equal(s.stepAround(['  a:', '    steps:', '      name: one', '      run: x'], 2), false, 'what stands under the key and is no list')
  assert.equal(s.stepAround(['  a:', '    steps:', '    timeout-minutes: 5'], 2), null, 'a key with nothing under it, and a setting after it')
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
  assert.match(text, /^- \*\*by hand\*\*: a sentence in this repository records a run on a real device, and no check repeats it; the note says\n {2}what was run and what the sentence leaves out\.$/m)
  assert.match(text, /^- \*\*Real device\*\*: a recorded run on a real device shows it working\.$/m)
  // The proofs of checks are counted apart from the sentences that record a run on a real device, and the sentence
  // says which comments the tool sees and where what each check shows is written.
  assert.ok(text.includes('\n\nEvery "yes" and "in part" names its check in `tools/verify/support.json` (21 proofs for 3 platforms; 1 more is a\nsentence that records a run on a real device), and a test fails when a named line is renamed or removed, or is\ncommented out (a comment mark at the start of its line, or a block comment opened on a line of its own). What each\ncheck is said to show is written beside it in that file. Below, platform by platform, is every cell that is not a\nplain yes.\n\n'), text)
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
    '  `tools/browser/smoke.mjs`, `a walk on a phone-sized screen with touch` (run by `ci.yml`, job `browser`, `Smoke the',
    '  city in headless Chrome`).',
    '- Gamepad: no. What would show it: A scenario that drives a gamepad.',
    '- Auto-scaling: n/a. It has no such control.',
    '- Default model: n/a. It has no such control.',
    '- Real device: by hand. The owner, on his laptop. Recorded in: `MANUAL.md`, `run on the owner\'s Windows laptop`.',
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
  assert.equal(s.whereOf(step('Run the tests')), '`ci.yml`, job `page`, `Run the tests`')
  // Several checks of one file that one step runs are named together, and the step once; another step keeps them apart.
  const smoke = (text: string, via = 'smoke'): Proof => ({ what: 'a check of the smoke', file: 'tools/browser/smoke.mjs', text, via })
  const said = (text: string): Proof => ({ what: 'a sentence', file: 'MANUAL.md', text })
  assert.equal(s.whereAll([smoke('one check of the walk'), step('Run the tests'), smoke('another check of it'), said('a sentence'), said('another sentence')], runs),
    '`tools/browser/smoke.mjs`, `one check of the walk`, `another check of it` (all run by `ci.yml`, job `browser`, `Smoke the city in headless Chrome`); `ci.yml`, job `page`, `Run the tests`; `MANUAL.md`, `a sentence`, `another sentence`')
  assert.equal(s.whereAll([smoke('one check of the walk')], runs), s.whereOf(smoke('one check of the walk'), runs))
  assert.equal(s.whereOf(smoke('one check of the walk'), runs), '`tools/browser/smoke.mjs`, `one check of the walk` (run by `ci.yml`, job `browser`, `Smoke the city in headless Chrome`)')
  assert.equal(s.whereAll([smoke('one check of the walk'), smoke('another check of it', 'tests')], runs), `${s.whereOf(smoke('one check of the walk'), runs)}; \`tools/browser/smoke.mjs\`, \`another check of it\` (run by \`ci.yml\`, job \`page\`, \`Run the tests\`)`)
  assert.equal(s.whereAll([step('Run the tests'), step('Run the tests')], runs), '`ci.yml`, job `page`, `Run the tests`; `ci.yml`, job `page`, `Run the tests`', 'workflow steps are each their own')
  // A text that holds what Markdown reads as markup is printed as it stands, inside a span that holds it.
  assert.equal(s.whereOf(step('run: echo "a `b` *c* <d>" | tee')), '`ci.yml`, job `page`, ``run: echo "a `b` *c* <d>" | tee``')
  // A question set aside may still say what would show it, and that is printed.
  assert.ok(s.table({ rows: [row({ pad: cell('na', { note: 'It has no pad.', needs: 'A pad, should one ever be made for it.' }) })] }).includes('\n- Gamepad: n/a. It has no pad. Still to show: A pad, should one ever be made for it.\n'))

  // No folded line begins with a word Markdown reads as the start of a block: the word before it comes down with it.
  for (const opener of ['-', '+', '>', '#', '###', '1.', '2)', '>=4', '=', '--']) {
    const needs = `${'word '.repeat(12)}words reaches the fold ${opener} and more words follow it here to the end`
    const folded: string = s.table({ rows: [row({ start: cell('none', { needs }) })] })
    const at = folded.split('\n').findIndex((l) => l.startsWith('- Started: no.'))
    const [first, second] = folded.split('\n').slice(at, at + 2)
    assert.ok(first.endsWith(' the') && second === `  fold ${opener} and more words follow it here to the end.`, `${opener}: ${first}\n${second}`)
    assert.deepEqual(wrong({ start: cell('none', { needs }) }), [])
  }
  const unfolded: string = s.table({ rows: [row({ start: cell('none', { needs: `${'word '.repeat(12)}words reaches the fold x and more words follow it here to the end` }) })] })
  assert.ok(unfolded.includes(' the fold\n  x and more words follow it here to the end.'), 'any other word starts the line as it falls')
  // The same wherever the fold falls, for every such word, for two of them together, and inside a code span, which
  // Markdown reads for blocks before it reads it as code.
  const OPENERS = ['-', '+', '*', '>', '#', '######', '1.', '2)', '12.', '>=4', '>quoted', '=', '===', '--', '---', '***', '___', '```', '````sh', '~~~', '<div>', '<!doctype', '</p>']
  for (const opener of [...OPENERS, '- >', '# 1. -']) {
    let pulled = 0
    for (let j = 1; j <= 24; j++) {
      const before = 'x'.repeat(j)
      const text = `${'word '.repeat(20)}${before} ${opener} and more words follow it here to the end of the line`
      const lines: string[] = s.fold(text, '  ')
      assert.equal(lines.map((l) => l.trim()).join(' '), text, 'every word is kept, in its order')
      for (const line of lines.slice(1)) {
        assert.ok(line.startsWith('  ') && !line.startsWith('   '), line)
        assert.ok(!OPENERS.includes(line.trim().split(' ')[0]), `${JSON.stringify(opener)} after ${j}: a line begins ${JSON.stringify(line.slice(0, 20))}`)
      }
      for (const line of lines) assert.ok(line.length <= 117 + before.length + 1 + opener.length, line)
      if (lines.some((l) => l.trim().startsWith(`${before} ${opener} `))) pulled++
    }
    assert.ok(pulled >= 1, `${JSON.stringify(opener)}: at some width the word would have begun a line, and the word before it came down`)
  }
  assert.deepEqual(s.fold('one two', '  '), ['one two'])
  assert.deepEqual(s.fold(`${'a'.repeat(117)} b`, '  '), ['a'.repeat(117), '  b'])
  assert.deepEqual(s.fold(`${'a'.repeat(117)} - b`, '  '), ['a'.repeat(117), '  - b'], 'a first line of one word has nothing to send down: the only case a line begins so')
  for (const word of ['-5', '#hashtag', '10.5', '1.x', '=x', '--flag', '**bold', '__x', '``two', '~~x']) assert.equal(s.fold(`${'a'.repeat(110)} bbbb ${word} c`, '  ')[1], `  ${word} c`, `${word} opens nothing`)
  // A text printed as code: a span fenced by one backtick more than its longest run.
  for (const [text, span] of [['plain', '`plain`'], ['with ` one', '``with ` one``'], ['`starts', '`` `starts ``'], ['ends`', '`` ends` ``'], ['two `` here', '```two `` here```'], ['``` fence', '```` ``` fence ````'], ['`', '`` ` ``'], [' spaced ', '`  spaced  `'], [' led', '` led`'], ['a*b_c<d>[e](f)', '`a*b_c<d>[e](f)`']]) assert.equal(s.span(text), span, text)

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
    const shown = run(['--table'])
    assert.equal(shown.code, 1, 'a table from data that is wrong is not printed as if it were right')
    assert.ok(shown.lines.length === 1 && shown.lines[0].startsWith('support: thing build, proof 1: no line of job page'), shown.lines.join('\n'))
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
    // Reached through a link, it is still the program: it checks, and does not end at once with a pass that checked nothing.
    const link = join(root, 'support-link.mjs')
    let linked = true
    try { symlinkSync(join(root, 'tools/verify/support.mjs'), link) } catch { linked = false }
    if (linked) {
      const through = spawnSync(process.execPath, [link], { encoding: 'utf8' })
      assert.deepEqual([through.status, through.stdout], [0, 'support: 1 platform, every proof anchored, and the manual\'s table is current\n'], through.stderr)
      put('tools/build/matrix.mjs', 'export const IDS = [\'thing\', \'uefi-x64\']\n')
      assert.equal(spawnSync(process.execPath, [link], { encoding: 'utf8' }).status, 1, 'and it fails through the link as it fails directly')
    }
  } finally { rmSync(root, { recursive: true, force: true }) }
})
