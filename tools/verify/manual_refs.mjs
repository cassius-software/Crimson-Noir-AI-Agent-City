#!/usr/bin/env node
// Copyright (c) 2026 Julian Cassius Subban
// SPDX-License-Identifier: MIT
// Auxiliary tooling of Crimson Noir OS / Agent City, open source under the MIT License (LICENSES/MIT.txt).
/**
 * Why does this file exist? It keeps the documents pointing at things that exist. MANUAL.md alone names over five
 * hundred files, forty address options and every console command, and each of those can go stale without a test
 * failing: a file is renamed, an option is dropped, a command is added and never written up. This reads the documents
 * the way a reader does and checks every such name against the repository:
 *   - a backticked file name (`07_Execute_Actions/vehicles.ts`, `collision.test.ts`) is a file git tracks, by its whole
 *     path, under src/ or tools/, or by the end of its path;
 *   - `npm run <script>` is a script of package.json;
 *   - an address option of the manual (`?crowd=14000`) is read by the page's own sources, as the first argument of a
 *     call (`get('crowd')`, `num('crowd', …)`, `flag('dwell', …)`);
 *   - every command in the console's table (07_Execute_Actions/terminal/commands.ts CORE and OPERATOR) is named in the
 *     manual.
 * A name with a source extension is always checked; one with a data extension (json, md, html, txt, a picture) only
 * when it is written with a folder, since a bare `manifest.json` or `note.txt` is as often a file the running page
 * makes as one the repository holds. GENERATED lists the names with a folder that are not repository files, each with
 * why: a file a build writes, a file the page keeps in the browser, a path inside a package. A name that fits neither
 * fails, and says which line of which document holds it.
 *   node tools/verify/manual_refs.mjs             every document; one line each, exit 1 when a name leads nowhere
 *   node tools/verify/manual_refs.mjs --sections  the manual's sections as a Markdown table: the source and test files
 *                                                 each one names, and how many tests those files declare
 * It reads names, not meanings: a sentence that names a real file and says something false about it passes here.
 * docs/MANUAL_AUDIT.md says what was read by hand and what was not. src/manualRefs.test.ts runs it on every change.
 * What breaks if it is removed? Nothing at run time; a document can again name a file, an option or a script that is
 * gone, or leave a console command unwritten, and nobody is told.
 */
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')

/** The documents read: the manual, the one-page overview, the audit that began this check, and the specifications under docs/. */
export const DOCUMENTS = Object.freeze([
  'MANUAL.md', 'README.md', 'docs/MANUAL_AUDIT.md', 'docs/crimson-noir-script.md', 'docs/zero-trust-audit.md', 'docs/zero-trust-sandbox.md', 'docs/nightglass.md', 'docs/progression.md',
  'docs/console-operating-layer.md', 'docs/joint-bridge-spec.md', 'docs/hal-peripherals-spec.md', 'docs/zero-copy-bridge.md', 'docs/stutter-and-depth.md',
])

/** Extensions that are always a repository file when a document names one. */
const SOURCE_EXT = /\.(?:ts|tsx|mjs|wgsl|rs|yml|yaml|sh|py|ps1|nix|toml)$/
/** Extensions checked only when the name carries a folder: as often something the running page or a build makes. */
const DATA_EXT = /\.(?:json|md|html|css|txt|lock|png|jpg|svg|wasm)$/

/**
 * Names with a folder that are not repository files, and why each is named in a document all the same. Add a name
 * here only with its reason; a file that was renamed or removed is corrected in the document instead.
 */
export const GENERATED = Object.freeze({
  'dist/index.html': 'the single page `npm run build` writes (dist/ is not tracked)',
  'models/manifest.json': 'the list of model files beside a served copy of the page, written when a model is placed there',
  'speech/manifest.json': 'the list of the speech pack\'s files beside a served copy of the page (tools/web/speechPack.mjs writes it)',
  '.ollama/server.json': 'a file in the user\'s home that the NixOS launcher reads, never one of the repository',
  'share/doc/rust/COPYRIGHT-library.html': 'a file of the Rust toolchain\'s own installation',
  'licenses/RUST-CRATES.txt': 'the crates\' notices as an app package carries them (the repository keeps src-tauri/notices/RUST-CRATES.txt)',
})

/** Every file git tracks, with forward slashes. */
export function trackedFiles(root = ROOT) {
  return execFileSync('git', ['ls-files'], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 27 }).split('\n').filter((f) => f.length > 0)
}

/**
 * A document's backticked spans outside fenced blocks (`spans`, each with its 1-based line and the heading it stands
 * under) and the lines inside them (`fenced`). A fence is a line that starts with three backticks; its own line is
 * neither.
 */
export function readSpans(text) {
  const spans = [], fenced = [], sections = []
  let fence = false, heading = '(top)'
  text.split('\n').forEach((line, i) => {
    if (/^\s*```/.test(line)) { fence = !fence; return }
    if (fence) { fenced.push({ line: i + 1, text: line.trim(), heading }); return }
    const h = /^(#{1,6}) (.*)$/.exec(line)
    if (h) {
      heading = h[2].trim()
      sections.push({ level: h[1].length, title: heading, line: i + 1 })
    }
    for (const m of line.matchAll(/`([^`]+)`/g)) spans.push({ line: i + 1, text: m[1], heading })
  })
  return { spans, fenced, sections }
}

/** The file a span names, or null: its first word, less closing punctuation, when it ends in a known extension. */
export function fileName(span) {
  const word = span.trim().split(/\s+/)[0].replace(/[,;:)]+$/, '').replace(/^\.\//, '')
  if (word.includes('*') || word.includes('<') || word.includes('…') || /^https?:/.test(word) || /^[~/$]/.test(word)) return null
  const base = word.slice(word.lastIndexOf('/') + 1)
  // A bare extension (`.wgsl`), or a name that is one (`.node.ts`), names a kind of file, not a file.
  if (base.startsWith('.') && !word.includes('/')) return null
  if (SOURCE_EXT.test(word)) return word
  if (DATA_EXT.test(word) && word.includes('/')) return word
  return null
}

/** An index of the tracked files: the set of them and, by base name, the paths that end with it. */
export function indexFiles(files) {
  const set = new Set(files), byBase = new Map()
  for (const f of files) {
    const base = f.slice(f.lastIndexOf('/') + 1)
    const list = byBase.get(base)
    if (list) list.push(f)
    else byBase.set(base, [f])
  }
  return { set, byBase }
}

/** The tracked files a name can mean: itself, itself under src/ or tools/, or every path that ends with it. */
export function resolveFile(name, index) {
  for (const c of [name, `src/${name}`, `tools/${name}`]) if (index.set.has(c)) return [c]
  const base = name.slice(name.lastIndexOf('/') + 1)
  return (index.byBase.get(base) ?? []).filter((f) => f === name || f.endsWith(`/${name}`))
}

/**
 * One document's names checked: the files found and the lines whose name leads nowhere, the scripts found and missing.
 * `scripts`: package.json's own.
 */
export function checkDocument(text, index, scripts) {
  const { spans, fenced } = readSpans(text)
  const found = new Set(), missing = [], scriptsFound = new Set(), scriptsMissing = []
  const seen = new Set()
  for (const s of spans) {
    const name = fileName(s.text)
    if (name === null || seen.has(name)) continue
    seen.add(name)
    if (name in GENERATED) continue
    const hits = resolveFile(name, index)
    if (hits.length > 0) for (const h of hits) found.add(h)
    else missing.push({ line: s.line, heading: s.heading, name })
  }
  for (const s of [...spans, ...fenced]) {
    for (const m of s.text.matchAll(/\bnpm run ([A-Za-z0-9:_-]*[A-Za-z0-9])/g)) {
      if (Object.hasOwn(scripts, m[1])) scriptsFound.add(m[1])
      else scriptsMissing.push({ line: s.line, heading: s.heading, name: m[1] })
    }
  }
  return { files: [...found].sort(), missing, scripts: [...scriptsFound].sort(), scriptsMissing }
}

/** The address options a document names in backticks (`?crowd=14000`, `?debug`): each name once, with its first line. */
export function addressOptions(text) {
  const out = new Map()
  for (const s of readSpans(text).spans) {
    for (const m of s.text.matchAll(/(?:^|[\s(])\?([a-zA-Z][a-zA-Z0-9]*)(?==|$|[\s,)&])/g)) if (!out.has(m[1])) out.set(m[1], s.line)
  }
  return out
}

/** True when a source reads option `name`: some call takes it as its first argument, in quotes. */
export function readsOption(name, source) {
  return new RegExp(`[A-Za-z_$][\\w$.]*\\(\\s*['"]${name}['"]`).test(source)
}

/** The names in the console's command table: every `{ name: '…'` between `const CORE = [` and `const COMMANDS =`. */
export function consoleCommands(commandsSource) {
  const from = commandsSource.indexOf('const CORE = ['), to = commandsSource.indexOf('const COMMANDS =')
  if (from < 0 || to < from) throw new Error('commands.ts: the CORE and OPERATOR tables are not where this reads them')
  return [...commandsSource.slice(from, to).matchAll(/\{ name: '([^']+)'/g)].map((m) => m[1])
}

/** The tests a test file declares: lines that open with `test(` (awaited or not), `test.skip(` or `it(`. */
export function declaredTests(source) {
  return (source.match(/^\s*(?:await\s+)?(?:test|it)(?:\.skip|\.only|\.todo)?\(/gm) ?? []).length
}

/**
 * The manual's top sections (level two), each with its lines, the source files it names and the test files that go
 * with them: the test files it names itself, `foo.test.ts` and `foo.*.test.ts` beside each `foo.ts` it names under
 * src/, and for a file outside src/ (a tool, a workflow) every test file whose text names it by folder and name.
 */
export function manualSections(text, files, read) {
  const index = indexFiles(files)
  const { spans, sections } = readSpans(text)
  const tops = sections.filter((s) => s.level === 2)
  const total = text.split('\n').length
  const tests = files.filter((f) => /\.test\.ts$/.test(f))
  const texts = new Map()
  const testText = (t) => texts.get(t) ?? texts.set(t, read(t)).get(t)
  return tops.map((s, i) => {
    const end = i + 1 < tops.length ? tops[i + 1].line - 1 : total
    const named = new Set()
    for (const sp of spans) {
      if (sp.line < s.line || sp.line > end) continue
      const name = fileName(sp.text)
      if (name === null || name in GENERATED) continue
      for (const hit of resolveFile(name, index)) named.add(hit)
    }
    const sources = [...named].filter((f) => !/\.test\.ts$/.test(f)).sort()
    const testFiles = new Set([...named].filter((f) => /\.test\.ts$/.test(f)))
    for (const f of sources) {
      if (f.startsWith('src/')) {
        const stem = f.replace(/\.(?:ts|tsx|wgsl|mjs)$/, '').replace(/\.node$/, '')
        for (const t of tests) if (t === `${stem}.test.ts` || (t.startsWith(`${stem}.`) && t.endsWith('.test.ts'))) testFiles.add(t)
      } else {
        // A tool, a workflow or a deploy file has no test beside it: the tests that go with it are the ones that name it.
        const tail = f.split('/').slice(-2).join('/')
        for (const t of tests) if (testText(t).includes(tail)) testFiles.add(t)
      }
    }
    const list = [...testFiles].sort()
    return { title: s.title, from: s.line, to: end, sources, tests: list, declared: list.reduce((n, t) => n + declaredTests(testText(t)), 0) }
  })
}

/** Everything at once, as the test and the command line read it. */
export function checkAll(root = ROOT) {
  const files = trackedFiles(root)
  const index = indexFiles(files)
  const read = (f) => readFileSync(join(root, f), 'utf8')
  const scripts = JSON.parse(read('package.json')).scripts
  const documents = DOCUMENTS.filter((d) => index.set.has(d)).map((doc) => ({ doc, ...checkDocument(read(doc), index, scripts) }))
  const manual = read('MANUAL.md')
  // The page's own sources and the pages that launch it; a test reading an option proves nothing about the page.
  const sources = files.filter((f) => (/^src\/.*\.(?:ts|tsx)$/.test(f) && !/\.test\.ts$/.test(f)) || f === 'index.html').map(read).join('\n')
  const options = [...addressOptions(manual)].map(([name, line]) => ({ name, line, read: readsOption(name, sources) }))
  const spans = readSpans(manual)
  const firstWords = new Set([...spans.spans, ...spans.fenced].map((s) => s.text.trim().split(/\s+/)[0]))
  const commands = consoleCommands(read('src/07_Execute_Actions/terminal/commands.ts')).map((name) => ({ name, written: firstWords.has(name) }))
  return { documents, options, commands, files, read }
}

/** The failures of a checkAll() result, one line each; empty when every name leads somewhere. */
export function problems(r) {
  const out = []
  for (const d of r.documents) {
    for (const m of d.missing) out.push(`${d.doc}:${m.line} (${m.heading}): \`${m.name}\` is not a file of the repository: correct the name, or list it in GENERATED (tools/verify/manual_refs.mjs) with why`)
    for (const m of d.scriptsMissing) out.push(`${d.doc}:${m.line} (${m.heading}): package.json has no script \`${m.name}\``)
  }
  for (const o of r.options) if (!o.read) out.push(`MANUAL.md:${o.line}: no source of the page reads the address option \`?${o.name}\``)
  for (const c of r.commands) if (!c.written) out.push(`MANUAL.md: the console's command \`${c.name}\` (terminal/commands.ts) is nowhere in the manual`)
  return out
}

const isMain = process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1]
if (isMain) {
  const r = checkAll()
  if (process.argv.includes('--sections')) {
    console.log('| Section of MANUAL.md | Lines | Source files it names | Test files beside them | Tests those declare |')
    console.log('|---|---|---|---|---|')
    let sources = 0, declared = 0
    const allTests = new Set()
    for (const s of manualSections(r.read('MANUAL.md'), r.files, r.read)) {
      sources += s.sources.length
      declared += s.declared
      for (const t of s.tests) allTests.add(t)
      console.log(`| ${s.title} | ${s.from}–${s.to} | ${s.sources.length} | ${s.tests.length} | ${s.declared} |`)
    }
    console.log(`\n${allTests.size} different test files in all (a file named in two sections is counted in both rows above).`)
  } else {
    for (const d of r.documents) console.log(`${d.doc}: ${d.files.length} files named, ${d.missing.length} that lead nowhere; ${d.scripts.length} npm scripts named, ${d.scriptsMissing.length} missing`)
    console.log(`MANUAL.md: ${r.options.length} address options, ${r.options.filter((o) => !o.read).length} that no source reads; ${r.commands.length} console commands, ${r.commands.filter((c) => !c.written).length} not written up`)
    const bad = problems(r)
    for (const line of bad) console.error(line)
    process.exitCode = bad.length > 0 ? 1 : 0
  }
}
