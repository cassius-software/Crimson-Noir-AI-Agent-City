// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It runs tools/verify/manual_refs.mjs on every change: every file a document names in
 * backticks is a file of the repository, every `npm run` it prints is a script of package.json, every address option
 * the manual lists is read by the page's sources, and every command in the console's table is written up in the
 * manual. It also pins how the tool reads a document (what counts as a file name, how a fenced block is skipped, how a
 * short name finds its file), that it fails on a name that leads nowhere with the line that holds it, and that its
 * list of names that are not repository files holds no name the repository has and no name no document uses.
 * It reads names only. Whether a sentence is true of the file it names is docs/MANUAL_AUDIT.md's subject.
 * What breaks if it is removed? A document can name a file that was renamed away, an option nothing reads or a script
 * that is gone, and a console command can ship unwritten, with nothing to say so.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// A computed specifier: the script is tooling under tools/, outside the page's build, loaded as the test's own module.
const TOOL: string = '../tools/verify/manual_refs.mjs'
const refs = await import(TOOL)
const ROOT = fileURLToPath(new URL('..', import.meta.url))

interface Missing { line: number; heading: string; name: string }
interface Checked { files: string[]; missing: Missing[]; scripts: string[]; scriptsMissing: Missing[] }

test('the documents: every file, script, address option and console command they name is in the repository', () => {
  const r = refs.checkAll(ROOT)
  assert.deepEqual(refs.problems(r), [])
  // The check proves nothing if it found nothing to check.
  const manual = r.documents.find((d: { doc: string }) => d.doc === 'MANUAL.md')
  assert.ok(manual.files.length >= 400, `the manual names ${manual.files.length} files`)
  for (const script of ['build', 'lint', 'verify', 'smoke:net', 'smoke:bridge']) assert.ok(manual.scripts.includes(script), `the manual prints npm run ${script}`)
  assert.ok(r.options.length >= 40, `${r.options.length} address options`)
  assert.ok(r.options.some((o: { name: string }) => o.name === 'crowd') && r.options.some((o: { name: string }) => o.name === 'debug'))
  assert.ok(r.commands.length >= 56, `${r.commands.length} console commands`)
  assert.equal(r.documents.length, refs.DOCUMENTS.length, 'every listed document is tracked and was read')
})

test('what counts as a file name: a source extension always, a data extension only with a folder, never a pattern or an address', () => {
  assert.equal(refs.fileName('07_Execute_Actions/vehicles.ts'), '07_Execute_Actions/vehicles.ts')
  assert.equal(refs.fileName('collision.test.ts'), 'collision.test.ts')
  assert.equal(refs.fileName('physics.ts solidBoxes'), 'physics.ts', 'the first word of a span')
  assert.equal(refs.fileName('./tools/verify/fvps.sh,'), 'tools/verify/fvps.sh', 'a leading ./ and closing punctuation are dropped')
  assert.equal(refs.fileName('tools/verify/support.json'), 'tools/verify/support.json')
  assert.equal(refs.fileName('manifest.json'), null, 'a bare data file is as often one the page makes')
  assert.equal(refs.fileName('note.txt'), null)
  assert.equal(refs.fileName('.wgsl'), null, 'a kind of file, not a file')
  assert.equal(refs.fileName('.node.ts'), null)
  assert.equal(refs.fileName('src/**/*.test.ts'), null, 'a pattern')
  assert.equal(refs.fileName('~/lessons/train.ts'), null, 'a path in a home folder')
  assert.equal(refs.fileName('/bin/cns.ts'), null, 'a path from a root that is not the repository\'s')
  assert.equal(refs.fileName('https://example.invalid/a.ts'), null)
  assert.equal(refs.fileName('COLLISION.avatarThroughCars'), null)
  assert.equal(refs.fileName('npm run verify'), null)
})

test('a document is read as written: fenced blocks hold no spans, a heading names what follows it', () => {
  const doc = ['# Top', 'Before `a.ts`.', '```sh', 'npm run build   # `not-a-span.ts`', '```', '## Under', 'See `b.ts` and `c.ts`.'].join('\n')
  const { spans, fenced, sections } = refs.readSpans(doc)
  assert.deepEqual(spans.map((s: { text: string; line: number; heading: string }) => [s.text, s.line, s.heading]), [['a.ts', 2, 'Top'], ['b.ts', 7, 'Under'], ['c.ts', 7, 'Under']])
  assert.deepEqual(fenced.map((f: { text: string; line: number }) => [f.text, f.line]), [['npm run build   # `not-a-span.ts`', 4]])
  assert.deepEqual(sections, [{ level: 1, title: 'Top', line: 1 }, { level: 2, title: 'Under', line: 6 }])
})

test('a name finds its file by its whole path, under src/ or tools/, or by the end of its path; a name that leads nowhere is reported with its line', () => {
  const index = refs.indexFiles(['src/07_Execute_Actions/vehicles.ts', 'src/02_Define_The_Rules/collision.ts', 'src/02_Define_The_Rules/collision.test.ts', 'tools/verify/fvps.mjs', 'package.json', 'src/a/physics.ts', 'src/b/physics.ts'])
  assert.deepEqual(refs.resolveFile('07_Execute_Actions/vehicles.ts', index), ['src/07_Execute_Actions/vehicles.ts'])
  assert.deepEqual(refs.resolveFile('vehicles.ts', index), ['src/07_Execute_Actions/vehicles.ts'])
  assert.deepEqual(refs.resolveFile('verify/fvps.mjs', index), ['tools/verify/fvps.mjs'])
  assert.deepEqual(refs.resolveFile('physics.ts', index), ['src/a/physics.ts', 'src/b/physics.ts'], 'a short name two folders hold means both')
  assert.deepEqual(refs.resolveFile('02_Define_The_Rules/vehicles.ts', index), [], 'the right name in the wrong folder is not found')
  assert.deepEqual(refs.resolveFile('ehicles.ts', index), [], 'the end of a path, not the end of a name')

  const doc = ['## Cars', 'The fleet is `vehicles.ts`; the rule is `02_Define_The_Rules/sanctuary.ts`.', 'Run `npm run test` and `npm run gate:all`, then open `dist/index.html`.', '```', 'npm run nothing', '```'].join('\n')
  const c: Checked = refs.checkDocument(doc, index, { test: 'node --test' })
  assert.deepEqual(c.files, ['src/07_Execute_Actions/vehicles.ts'])
  assert.deepEqual(c.missing, [{ line: 2, heading: 'Cars', name: '02_Define_The_Rules/sanctuary.ts' }])
  assert.deepEqual(c.scripts, ['test'])
  assert.deepEqual(c.scriptsMissing.map((m) => [m.line, m.name]), [[3, 'gate:all'], [5, 'nothing']], 'in a span and in a fenced block alike')
  const lines = refs.problems({ documents: [{ doc: 'X.md', ...c }], options: [{ name: 'gone', line: 9, read: false }], commands: [{ name: 'hidden', written: false }] })
  assert.equal(lines.length, 5)
  assert.match(lines[0], /^X\.md:2 \(Cars\): `02_Define_The_Rules\/sanctuary\.ts` is not a file of the repository/)
  assert.match(lines[1], /^X\.md:3 \(Cars\): package\.json has no script `gate:all`$/)
  assert.match(lines[3], /^MANUAL\.md:9: no source of the page reads the address option `\?gone`$/)
  assert.match(lines[4], /the console's command `hidden` \(terminal\/commands\.ts\) is nowhere in the manual$/)
})

test('an address option is a ?name in backticks, and it is read when some call takes its name first', () => {
  const doc = 'Use `?crowd=14000`, `?peak=1`, `?peak=0`, `?debug` or `ask ?` but not `a ? b : c`; `?quality=0`…`4`; `?dwell=1`, `?scan=1`.'
  assert.deepEqual([...refs.addressOptions(doc).keys()], ['crowd', 'peak', 'debug', 'quality', 'dwell', 'scan'])
  assert.equal(refs.readsOption('crowd', "const n = num('crowd', 14000, 256, 60000)"), true)
  assert.equal(refs.readsOption('debug', 'if (params.has("debug")) hooks()'), true)
  assert.equal(refs.readsOption('dwell', "dwell: flag('dwell', base.dwell),"), true)
  assert.equal(refs.readsOption('crowd', "const crowd = 'crowd'"), false, 'named, but nothing reads it')
  assert.equal(refs.readsOption('row', "num('crowd', 1)"), false)
})

test('the console\'s table is read from commands.ts as written there, and a test file\'s tests are counted where they open', () => {
  const names: string[] = refs.consoleCommands(readFileSync(`${ROOT}src/07_Execute_Actions/terminal/commands.ts`, 'utf8'))
  for (const n of ['help', 'laws', 'kernel', 'tutorial', 'operator', 'ring0', 'ask', 'act', 'sim']) assert.ok(names.includes(n), n)
  assert.equal(new Set(names).size, names.length, 'no command twice')
  assert.throws(() => refs.consoleCommands('const COMMANDS = []'), /not where this reads them/)
  assert.equal(refs.declaredTests("test('a', () => {})\n  await test('b', async () => {})\ntest.skip('c', () => {})\n// test('d')\nconst latest('e')\n"), 3)
})

test('the names listed as not of the repository: none is a tracked file, and each is used by a document', () => {
  const files = new Set<string>(refs.trackedFiles(ROOT))
  const texts = (refs.DOCUMENTS as string[]).map((d) => readFileSync(`${ROOT}${d}`, 'utf8')).join('\n')
  for (const [name, why] of Object.entries(refs.GENERATED as Record<string, string>)) {
    assert.equal(files.has(name), false, `${name} is tracked: it is a repository file, not a generated one`)
    assert.ok(texts.includes(`\`${name}`), `${name} is listed as generated and no document names it`)
    assert.ok(why.length > 20, `${name} carries its reason`)
  }
})

test('the manual\'s sections: each top heading once, in order, covering every line after the first; a tool is paired with the tests that name it', () => {
  const r = refs.checkAll(ROOT)
  const manual: string = r.read('MANUAL.md')
  const sections: { title: string; from: number; to: number; sources: string[]; tests: string[]; declared: number }[] = refs.manualSections(manual, r.files, r.read)
  assert.ok(sections.length >= 30)
  for (let i = 1; i < sections.length; i++) assert.equal(sections[i].from, sections[i - 1].to + 1, `${sections[i].title} starts where ${sections[i - 1].title} ends`)
  assert.equal(sections[sections.length - 1].to, manual.split('\n').length)
  const by = (title: string) => sections.find((s) => s.title === title)!
  assert.ok(by('Ghost-mode collision').sources.includes('src/02_Define_The_Rules/collision.ts'))
  assert.ok(by('Ghost-mode collision').tests.includes('src/02_Define_The_Rules/collision.test.ts'))
  assert.ok(by('Ghost-mode collision').tests.includes('src/07_Execute_Actions/vehiclePassThrough.test.ts'), 'a test file the section names itself')
  assert.ok(by('The build matrix').tests.includes('src/buildMatrix.test.ts'), 'tools/build/matrix.mjs has no test beside it: the test that names it counts')
  assert.ok(by('The ethical kernel').declared > 100)
})
