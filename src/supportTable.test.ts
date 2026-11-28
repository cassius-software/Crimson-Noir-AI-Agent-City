// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? The manual carries a table of what is proven on which platform (the web copy in each
 * browser, the apps, the NixOS launcher, the three UEFI images), for nine kinds of proof. A table like that turns
 * into a boast the first time a workflow changes and nobody corrects it. tools/verify/support.json is its data and
 * tools/verify/support.mjs holds it to the repository; this runs that check with every test run and pins how it
 * judges: a cell says CI shows something only while it names a check that is still there (a workflow step inside
 * its job, a test or scenario with the step that runs it), a person's own run is anchored to the sentence that
 * records it, "nothing shows it" must say what would, a real device is never a check's to claim, every target the
 * build matrix builds has a row, and the manual's section is exactly what the data gives.
 * What breaks if it is removed? A step is renamed or a test deleted, and the manual goes on saying it proves a
 * platform works.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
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
interface Proof extends Anchor { what: string; via?: Anchor }
interface Cell { state: string; note?: string; needs?: string; proofs?: Proof[] }
interface Row { id: string; name: string; cells: Record<string, Cell> }
interface Data { rows: Row[]; remarks?: string[] }

const DATA: Data = JSON.parse(read(s.DATA)!)
const KINDS: string[] = s.KINDS.map((k: { id: string }) => k.id)

// ---------------------------------------------------------------------------------------------------------------
// The committed table

test('the support table holds: every proof it names is still in the repository, and every target the build matrix builds has a row', () => {
  assert.deepEqual(s.problems(DATA, { read, targets: matrix.IDS }), [])
  assert.deepEqual(KINDS, ['build', 'package', 'start', 'keys', 'touch', 'pad', 'scale', 'model', 'hardware'])
  const ids = DATA.rows.map((r) => r.id)
  for (const id of matrix.IDS as string[]) assert.ok(ids.includes(id), id)
  for (const id of ['web-chromium-desktop', 'web-firefox-desktop', 'web-safari-mac', 'web-android', 'web-iphone', 'web-headset', 'nixos']) assert.ok(ids.includes(id), `${id}: the web copy in each kind of browser, and the NixOS launcher`)
  // What the owner asked to be told plainly: no real device is claimed by a check, and where nothing shows a thing
  // the row says what would.
  for (const row of DATA.rows) {
    assert.ok(['hand', 'none', 'na'].includes(row.cells.hardware.state), `${row.id}: a real device is a person's to report`)
    for (const kind of KINDS) if (row.cells[kind].state === 'none') assert.ok((row.cells[kind].needs ?? '').length > 10, `${row.id} ${kind}: what would show it`)
  }
})

test('the manual carries the table the data gives, and the command line agrees', () => {
  const manual = read(s.MANUAL)!
  const section: string = s.table(DATA)
  assert.equal(s.placed(manual, section), manual, 'after a change to tools/verify/support.json run node tools/verify/support.mjs --write')
  assert.ok(manual.indexOf('## What is proven on which platform') < manual.indexOf(s.BEGIN) && manual.indexOf(s.END) < manual.indexOf('## Browser support and what is verified'), 'under its own heading, before the older notes on what was verified')
  // One line of the table for each platform, one column for each kind, in the data's order.
  const lines = section.split('\n')
  const head = lines.indexOf(`| Platform | ${s.KINDS.map((k: { head: string }) => k.head).join(' | ')} |`)
  assert.ok(head > 0)
  assert.deepEqual(lines.slice(head + 2, head + 2 + DATA.rows.length), DATA.rows.map((r) => `| ${r.name} | ${KINDS.map((k) => s.STATES[r.cells[k].state]).join(' | ')} |`))
  const said: string[] = []
  assert.equal(s.main([], { root: ROOT, log: (l: string) => said.push(l), targets: matrix.IDS }), 0, said.join('\n'))
  assert.match(said[0], /^support: \d+ platforms, every proof anchored, and the manual's table is current$/)
})

// ---------------------------------------------------------------------------------------------------------------
// How it judges

/** A small repository that exists only here: a workflow with two jobs, a test file, a scenario file and a document. */
const FILES: Record<string, string> = {
  '.github/workflows/ci.yml': [
    'name: ci', 'on: [push]', 'jobs:',
    '  page:', '    runs-on: ubuntu-24.04', '    steps:', '      - name: Build the page and check its one file', '        run: npm run build', '      - name: Run the tests', '        run: npm test', '      # - name: Check the page on a real phone', '      #   run: x',
    '  # the browser job', '  browser:', '    steps:', '      - name: Smoke the city in headless Chrome', '        run: node tools/browser/smoke.mjs',
    'env:', '  NOTE: Smoke the city in a line that belongs to no job',
  ].join('\n'),
  '.github/workflows/app.yml': ['jobs:', '  build:', '    steps:', '      - name: Build the installer for this target', '        run: x'].join('\n'),
  'src/tier.test.ts': 'test(\'a phone with a small GPU gets the lite profile\', () => {})\n',
  'tools/browser/smoke.mjs': 'const SCENARIOS = { walkphone: { label: \'a walk on a phone-sized screen with touch\' } }\n',
  'MANUAL.md': 'The installer was run on the owner\'s Windows laptop on 3 October.\n',
}
const fake = (path: string) => FILES[path] ?? null
const step = (text: string, job = 'page', file = '.github/workflows/ci.yml'): Proof => ({ what: 'what the step shows', file, job, text })
const viaTests: Anchor = { file: '.github/workflows/ci.yml', job: 'page', text: 'Run the tests' }
const cell = (state: string, more: Partial<Cell> = {}): Cell => ({ state, ...more })
const na = () => cell('na', { note: 'It has no such control.' })
/** One row whose cells are all "na" but those given. */
const row = (cells: Record<string, Cell>, id = 'thing'): Row => ({ id, name: 'A thing', cells: { ...Object.fromEntries(KINDS.map((k) => [k, na()])), ...cells } })
const wrong = (cells: Record<string, Cell>, targets: string[] = []): string[] => s.problems({ rows: [row(cells)] }, { read: fake, targets })

test('a cell says CI shows something only while it names a check that is still there', () => {
  assert.deepEqual(wrong({ build: cell('ci', { proofs: [step('Build the page and check its one file')] }) }), [])
  // A step renamed, a step that is in another job, a job that is gone, a file that is gone.
  assert.deepEqual(wrong({ build: cell('ci', { proofs: [step('Build the page and check its single file')] }) }), ['thing build, proof 1: no line of job page in .github/workflows/ci.yml holds "Build the page and check its single file": the check was renamed, moved or removed, so read what shows this now and correct the row'])
  assert.match(wrong({ start: cell('ci', { proofs: [step('Smoke the city in headless Chrome')] }) })[0], /^thing start, proof 1: no line of job page in \.github\/workflows\/ci\.yml holds "Smoke the city in headless Chrome"/)
  assert.deepEqual(wrong({ start: cell('ci', { proofs: [step('Smoke the city in headless Chrome', 'browser')] }) }), [], 'a comment line between two jobs ends neither')
  assert.match(wrong({ start: cell('ci', { proofs: [step('Smoke the city in a line that belongs to no job', 'browser')] }) })[0], /no line of job browser/, 'what follows the jobs is not the last job\'s')
  assert.match(wrong({ hardware: cell('none', { needs: 'x' }), start: cell('ci', { proofs: [step('Check the page on a real phone')] }) })[0], /^thing start, proof 1: no line of job page in \.github\/workflows\/ci\.yml holds "Check the page on a real phone"/, 'a step someone commented out is not a step')
  assert.deepEqual(wrong({ start: cell('ci', { proofs: [step('Smoke the city in headless Chrome', 'e2e')] }) }), ['thing start, proof 1: .github/workflows/ci.yml has no job e2e'])
  assert.deepEqual(wrong({ start: cell('ci', { proofs: [step('Smoke the city in headless Chrome', 'browser', '.github/workflows/gone.yml')] }) }), ['thing start, proof 1: .github/workflows/gone.yml is not in the repository'])
  assert.deepEqual(wrong({ start: cell('ci', { proofs: [{ what: 'x', file: '.github/workflows/ci.yml', text: 'Smoke the city in headless Chrome' }] }) }), ['thing start, proof 1: .github/workflows/ci.yml is a workflow, so the proof must name the job that holds the step (job)'])
  // A text short enough to match by accident, or broken over lines, is no anchor.
  assert.match(wrong({ build: cell('ci', { proofs: [step('Build')] }) })[0], /^thing build, proof 1: the text "Build" must be one line of at least 12 characters, so it cannot match by accident$/)
  assert.match(wrong({ build: cell('ci', { proofs: [step('Build the page and check its one file\n        run: npm run build')] }) })[0], /must be one line/)
  // A test or a scenario is a proof with the step that runs it; alone it shows nothing on any change.
  const title: Proof = { what: 'the lite profile for a small GPU', file: 'src/tier.test.ts', text: 'a phone with a small GPU gets the lite profile' }
  assert.deepEqual(wrong({ scale: cell('partial', { note: 'A test fed a phone\'s readings.', proofs: [{ ...title, via: viaTests }] }) }), [])
  assert.deepEqual(wrong({ scale: cell('partial', { note: 'A test fed a phone\'s readings.', proofs: [title] }) }), ['thing scale, proof 1: src/tier.test.ts is not a workflow, so the proof names the workflow step that runs it (via: file, job, text)'])
  assert.match(wrong({ scale: cell('partial', { note: 'A test.', proofs: [{ ...title, via: { ...viaTests, text: 'Run the unit tests' } }] }) })[0], /^thing scale, proof 1, the step that runs it: no line of job page in \.github\/workflows\/ci\.yml holds "Run the unit tests"/)
  assert.match(wrong({ scale: cell('partial', { note: 'A test.', proofs: [{ ...title, text: 'a phone with a large GPU gets the lite profile', via: viaTests }] }) })[0], /^thing scale, proof 1: no line of src\/tier\.test\.ts holds "a phone with a large GPU gets the lite profile"/)
  assert.match(wrong({ scale: cell('partial', { note: 'A test.', proofs: [{ ...title, via: { file: 'src/tier.test.ts', job: 'page', text: 'a phone with a small GPU' } }] }) })[0], /is not a workflow, so the proof names the workflow step that runs it/)
  assert.deepEqual(wrong({ scale: cell('partial', { note: 'A test.', proofs: [{ ...title, job: 'page', via: viaTests }] }) }), ['thing scale, proof 1: src/tier.test.ts is not a workflow, so it has no job; name the step that runs it under via'])
  assert.deepEqual(wrong({ build: cell('ci', { proofs: [{ ...step('Build the page and check its one file'), via: viaTests }] }) }), ['thing build, proof 1: a workflow step is run by its own workflow, so it has no via'])
  // One to four proofs, each saying what it shows; "in part" says which part.
  assert.deepEqual(wrong({ build: cell('ci') }), ['thing build: says "ci", so it names one to four proofs, and it names 0'])
  assert.match(wrong({ build: cell('ci', { proofs: Array.from({ length: 5 }, () => step('Build the page and check its one file')) }) })[0], /names one to four proofs, and it names 5$/)
  assert.deepEqual(wrong({ touch: cell('partial', { proofs: [step('Smoke the city in headless Chrome', 'browser')] }) }), ['thing touch: says "partial", so its note says which part is shown, or in which stand-in'])
  assert.match(wrong({ build: cell('ci', { proofs: [{ ...step('Build the page and check its one file'), what: '' }] }) })[0], /^thing build, proof 1: says what the check shows \(what\)/)
})

test('a person\'s run is anchored to the sentence that records it; nothing shown says what would; a real device is never a check\'s', () => {
  const sentence: Proof = { what: 'the installer run by its owner', file: 'MANUAL.md', text: 'run on the owner\'s Windows laptop' }
  assert.deepEqual(wrong({ hardware: cell('hand', { note: 'The owner, on his laptop.', proofs: [sentence] }) }), [])
  assert.match(wrong({ hardware: cell('hand', { note: 'The owner.', proofs: [{ ...sentence, text: 'run on the owner\'s Linux laptop' }] }) })[0], /^thing hardware, proof 1: no line of MANUAL\.md holds/)
  assert.deepEqual(wrong({ hardware: cell('hand', { proofs: [sentence] }) }), ['thing hardware: says "hand", so its note says who saw what'])
  assert.deepEqual(wrong({ hardware: cell('hand', { note: 'The owner.', proofs: [step('Build the page and check its one file')] }) }), ['thing hardware, proof 1: a person\'s run is anchored to the sentence of a document (.md) that records it, not to a check'])
  assert.match(wrong({ hardware: cell('hand', { note: 'The owner.', proofs: [{ what: 'x', file: 'src/tier.test.ts', text: 'a phone with a small GPU gets the lite profile' }] }) })[0], /anchored to the sentence of a document/)
  for (const state of ['ci', 'partial']) assert.ok(wrong({ hardware: cell(state, { note: 'A runner.', proofs: [step('Run the tests')] }) }).includes('thing hardware: a real device is seen by a person ("hand") or not at all ("none"): a check on a hosted runner is not the device'), state)
  assert.deepEqual(wrong({ start: cell('none') }), ['thing start: says nothing shows it, so it must say what would (needs)'])
  assert.deepEqual(wrong({ start: cell('none', { needs: 'A job that launches the installer on a Windows runner.' }) }), [])
  assert.deepEqual(wrong({ start: cell('none', { needs: 'A job.', proofs: [step('Run the tests')] }) }), ['thing start: says "none" and names a proof: one of the two is wrong'])
  assert.deepEqual(wrong({ pad: cell('na') }), ['thing pad: says the question does not apply, so its note says why'])
  assert.match(wrong({ pad: cell('na', { note: 'x', proofs: [step('Run the tests')] }) })[0], /says "na" and names a proof/)
  assert.deepEqual(wrong({ pad: cell('maybe') }), ['thing pad: its state must be one of ci, partial, hand, none, na'])
  // Notes are one short line each, in plain words.
  assert.match(wrong({ start: cell('none', { needs: 'x'.repeat(161) }) })[0], /^thing start: its needs is one line of at most 160 characters/)
  assert.match(wrong({ pad: cell('na', { note: 'No pad — none at all.' }) })[0], /^thing pad: its note is one line of at most 160 characters, without a long dash$/)
  assert.match(wrong({ pad: cell('na', { note: 'two\nlines' }) })[0], /its note is one line/)
})

test('every platform answers every kind, once; every target the build matrix builds has a row', () => {
  const whole = row({})
  assert.deepEqual(s.problems({ rows: [whole] }, { read: fake }), [])
  const { touch: _touch, ...rest } = whole.cells
  assert.deepEqual(s.problems({ rows: [{ ...whole, cells: rest }] }, { read: fake }), ['thing touch: no cell: every platform answers every kind, with "na" where the question does not apply'])
  assert.deepEqual(s.problems({ rows: [{ ...whole, cells: { ...whole.cells, speed: na() } }] }, { read: fake }), ['thing: speed is not a kind of proof (build, package, start, keys, touch, pad, scale, model, hardware)'])
  assert.deepEqual(s.problems({ rows: [whole, row({}, 'thing')] }, { read: fake }), ['thing: listed twice'])
  assert.deepEqual(s.problems({ rows: [] }, { read: fake }), ['the data names no platform (rows)'])
  assert.match(s.problems({ rows: [{ ...whole, name: 'A | B' }] }, { read: fake })[0], /^thing: a row has a name a reader knows the platform by, on one line$/)
  assert.deepEqual(s.problems({ rows: [whole] }, { read: fake, targets: ['thing', 'uefi-riscv64'] }), ['uefi-riscv64: the build matrix builds it and no row says what is proven of it'])
  assert.match(s.problems({ rows: [whole], remarks: ['fine', 'two\nlines'] }, { read: fake })[0], /^a remark is one line/)
  // Everything wrong is named at once.
  assert.equal(wrong({ build: cell('ci'), start: cell('none'), pad: cell('na') }).length, 3)
})

test('a job\'s lines are its own: from its key to the next job, whatever stands between and after', () => {
  const yaml = FILES['.github/workflows/ci.yml']
  assert.deepEqual(s.jobBlock(yaml, 'page').slice(0, 2), ['  page:', '    runs-on: ubuntu-24.04'])
  assert.equal(s.jobBlock(yaml, 'page').at(-1), '  # the browser job', 'a comment before the next job is no job')
  assert.deepEqual(s.jobBlock(yaml, 'browser'), ['  browser:', '    steps:', '      - name: Smoke the city in headless Chrome', '        run: node tools/browser/smoke.mjs'])
  assert.equal(s.jobBlock(yaml, 'brows'), null, 'a job by its whole name')
  assert.equal(s.jobBlock(yaml, 'steps'), null, 'a key deeper in a job is not a job')
  assert.equal(s.jobBlock('name: x\non: push\n', 'page'), null)
  assert.deepEqual(s.jobBlock('jobs: # all of them\n  a.b:   # one\r\n    steps: []\r\n  ab:\n    steps: []\n', 'a.b'), ['  a.b:   # one', '    steps: []'], 'CRLF, trailing comments, and a dot that is a dot')
  // The real workflows read the same way.
  const ci = read('.github/workflows/ci.yml')!
  assert.ok(s.jobBlock(ci, 'page').length > 5 && s.jobBlock(ci, 'page').length < ci.split('\n').length)
})

test('the manual\'s section: the table, what the words mean, and below it everything that is not a plain yes', () => {
  const sentence: Proof = { what: 'the installer run by its owner', file: 'MANUAL.md', text: 'run on the owner\'s Windows laptop' }
  const data: Data = {
    rows: [
      row({
        build: cell('ci', { proofs: [step('Build the page and check its one file')] }),
        start: cell('ci', { note: 'Under an emulator, not on a machine.', proofs: [step('Smoke the city in headless Chrome', 'browser')] }),
        touch: cell('partial', { note: 'A desktop browser set to a phone\'s size.', needs: 'A run in the phone\'s own browser.', proofs: [{ what: 'a walk by touch', file: 'tools/browser/smoke.mjs', text: 'a walk on a phone-sized screen with touch', via: step('Smoke the city in headless Chrome', 'browser') }] }),
        pad: cell('none', { needs: 'A scenario that drives a gamepad' }),
        hardware: cell('hand', { note: 'The owner, on his laptop.', proofs: [sentence] }),
      }, 'first'),
      row({ build: cell('ci', { proofs: [step('Build the installer for this target', 'build', '.github/workflows/app.yml')] }) }, 'second'),
    ],
    remarks: ['A hosted runner has no GPU'],
  }
  data.rows[1].name = 'Another thing'
  assert.deepEqual(s.problems(data, { read: fake }), [])
  const text: string = s.table(data)
  assert.ok(text.startsWith(`${s.BEGIN}\n\n| Platform | Built | Package checked | Started | Keys and mouse | Touch | Gamepad | Auto-scaling | Default model | Real device |\n|---|---|---|---|---|---|---|---|---|---|\n| A thing | yes | n/a | yes | n/a | in part | no | n/a | n/a | by hand |\n| Another thing | yes | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a |\n\nThe columns:\n- **Built**: CI builds this platform's copy from the commit.\n`))
  assert.ok(text.endsWith(`\n\nTo read with the table:\n- A hosted runner has no GPU.\n\n${s.END}`))
  assert.match(text, /^- \*\*in part\*\*: a named check shows a part of it, or shows it in a stand-in/m)
  assert.ok(text.includes('\n\nEvery "yes" and "in part" names its check in `tools/verify/support.json` (5 proofs for 2 platforms), and a test fails\nwhen a named check is renamed or removed. Below, platform by platform, is everything that is not a plain yes.\n\n'))
  // A plain yes is not repeated below; a yes with a caveat is, without its proof; the rest with theirs.
  assert.ok(text.includes([
    '**A thing** (`first`)',
    '- Started: yes. Under an emulator, not on a machine.',
    '- Touch: in part. A desktop browser set to a phone\'s size. Still to show: A run in the phone\'s own browser. Shown by:',
    '  `tools/browser/smoke.mjs`, "a walk on a phone-sized screen with touch" (run by `ci.yml`, job `browser`, "Smoke the',
    '  city in headless Chrome").',
    '- Gamepad: no. What would show it: A scenario that drives a gamepad.',
    '- Real device: by hand. The owner, on his laptop. Recorded in: `MANUAL.md`, "run on the owner\'s Windows laptop".',
    '',
    '**Another thing** (`second`)',
    '- Every kind that applies is shown by a check.',
    '',
  ].join('\n')), text)
  for (const line of text.split('\n').filter((l) => !l.startsWith('|') && !l.startsWith('<!--'))) assert.ok(line.length <= 117, line)
  assert.equal(s.whereOf(step('Run the tests')), '`ci.yml`, job `page`, "Run the tests"')
  // Several checks of one file that one step runs are named together, and the step once; another step keeps them apart.
  const smoke = (text: string): Proof => ({ what: 'a check of the smoke', file: 'tools/browser/smoke.mjs', text, via: step('Smoke the city in headless Chrome', 'browser') })
  const said = (text: string): Proof => ({ what: 'a sentence', file: 'MANUAL.md', text })
  assert.equal(s.whereAll([smoke('one check of the walk'), step('Run the tests'), smoke('another check of it'), said('a sentence'), said('another sentence')]),
    '`tools/browser/smoke.mjs`, "one check of the walk", "another check of it" (all run by `ci.yml`, job `browser`, "Smoke the city in headless Chrome"); `ci.yml`, job `page`, "Run the tests"; `MANUAL.md`, "a sentence", "another sentence"')
  assert.equal(s.whereAll([smoke('one check of the walk')]), s.whereOf(smoke('one check of the walk')))
  assert.equal(s.whereAll([smoke('one check of the walk'), { ...smoke('another check of it'), via: viaTests }]), `${s.whereOf(smoke('one check of the walk'))}; \`tools/browser/smoke.mjs\`, "another check of it" (run by \`ci.yml\`, job \`page\`, "Run the tests")`)
  assert.equal(s.whereAll([step('Run the tests'), step('Run the tests')]), '`ci.yml`, job `page`, "Run the tests"; `ci.yml`, job `page`, "Run the tests"', 'workflow steps are each their own')

  // Placing it: between the two marker lines, which the document holds once each and in order.
  const doc = `# Manual\n\nBefore.\n\n${s.BEGIN}\nold\n${s.END}\n\nAfter.\n`
  assert.equal(s.placed(doc, text), `# Manual\n\nBefore.\n\n${text}\n\nAfter.\n`)
  assert.equal(s.placed(s.placed(doc, text), text), s.placed(doc, text), 'writing it twice changes nothing')
  assert.equal(s.placed('# Manual\n', text), null)
  assert.equal(s.placed(`${s.END}\n${s.BEGIN}\n`, text), null)
  assert.equal(s.placed(`${doc}${s.BEGIN}\n${s.END}\n`, text), null, 'two sections: which one is the table\'s is not guessed')
})

test('the command line: it checks, it writes only on --write, and anything wrong is a failure with its reason', () => {
  const root = mkdtempSync(join(tmpdir(), 'support-table-'))
  try {
    const put = (path: string, text: string) => { mkdirSync(dirname(join(root, path)), { recursive: true }); writeFileSync(join(root, path), text) }
    for (const [path, text] of Object.entries(FILES)) put(path, text)
    const data: Data = { rows: [row({ build: cell('ci', { proofs: [step('Build the page and check its one file')] }), pad: cell('none', { needs: 'A scenario that drives a gamepad.' }) })] }
    const run = (argv: string[], targets: string[] = []) => { const lines: string[] = []; return { code: s.main(argv, { root, log: (l: string) => lines.push(l), targets }), lines } }
    assert.deepEqual(run([]), { code: 1, lines: ['support: tools/verify/support.json is missing'] })
    put(s.DATA, '{ not json')
    assert.match(run([]).lines[0], /^support: tools\/verify\/support\.json is not JSON \(/)
    put(s.DATA, JSON.stringify(data))
    assert.deepEqual(run([]), { code: 1, lines: ['support: MANUAL.md does not hold the table\'s two marker lines, once each and in order'] })
    put('MANUAL.md', `${FILES['MANUAL.md']}\n${s.BEGIN}\n${s.END}\n`)
    assert.deepEqual(run([]), { code: 1, lines: ['support: the table in MANUAL.md is not what tools/verify/support.json gives: node tools/verify/support.mjs --write'] })
    assert.equal(readFileSync(join(root, 'MANUAL.md'), 'utf8').includes('| Platform |'), false, 'a check writes nothing')
    assert.deepEqual(run(['--write']), { code: 0, lines: ['support: 1 platform written to MANUAL.md'] })
    const written = readFileSync(join(root, 'MANUAL.md'), 'utf8')
    assert.equal(written, `${FILES['MANUAL.md']}\n${s.table(data)}\n`)
    assert.deepEqual(run([]), { code: 0, lines: ['support: 1 platform, every proof anchored, and the manual\'s table is current'] })
    assert.deepEqual(run(['--table']), { code: 0, lines: [s.table(data)] })
    // A check that went away, and a target with no row, fail the run before anything is written.
    put('.github/workflows/ci.yml', FILES['.github/workflows/ci.yml'].replace('Build the page and check its one file', 'Build the page'))
    const gone = run(['--write'], ['thing', 'uefi-x64'])
    assert.equal(gone.code, 1)
    assert.match(gone.lines[0], /^support: thing build, proof 1: no line of job page in \.github\/workflows\/ci\.yml holds "Build the page and check its one file"/)
    assert.equal(gone.lines[1], 'support: uefi-x64: the build matrix builds it and no row says what is proven of it')
    assert.equal(readFileSync(join(root, 'MANUAL.md'), 'utf8'), written)
    for (const argv of [['--frobnicate'], ['--write', 'x']]) assert.deepEqual(run(argv), { code: 1, lines: ['usage: node tools/verify/support.mjs [--write | --table]'] })
  } finally { rmSync(root, { recursive: true, force: true }) }
})
