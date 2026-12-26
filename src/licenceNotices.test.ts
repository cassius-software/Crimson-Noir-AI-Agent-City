// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? The apps are built with some four hundred open-source Rust crates whose licences ask that
 * their notices travel with every copy. tools/license/notices.mjs writes those notices into one committed file
 * (src-tauri/notices/RUST-CRATES.txt), the shell compiles it in and ships it as a resource, and the build matrix
 * reads what it built for it. This holds each link without cargo: the committed file names every crate of the
 * lockfile once, under the licence the inventory records, with the source of each MPL-2.0 crate; how the file is
 * made is pinned on small sets (one copy of a text many crates share, a crate that ships no text, the licence taken
 * when one is offered, a stand-in text only from a crate of that very licence; a licence file inside a package, a
 * notice written inside a source file and a file that is already built each going in under a rule of the policy, or
 * staying out for a reason that cargo's answer for each app's own build must bear out); the check of a built file
 * reads a plain binary and a zip archive alike; and the shell, its config, the audits and the workflows all name the
 * same file. The registry half (the committed file against the crates' own packages) needs cargo and a network, so it is
 * part of CI's `crate-licences` check, pinned here by its place in checks.sh.
 * What breaks if it is removed? A dependency added without its notice, or a package that stopped carrying the file,
 * reaches a release unseen.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { deflateRawSync } from 'node:zlib'
import { createHash } from 'node:crypto'

// Computed specifiers: both are tooling under tools/, outside the page's build, loaded as the test's own modules.
const NOTICES: string = '../tools/license/notices.mjs'
const GATE: string = '../tools/license/gate.mjs'
const MATRIX: string = '../tools/build/matrix.mjs'
const n = await import(NOTICES)
const g = await import(GATE)
const matrix = await import(MATRIX)
const ROOT = fileURLToPath(new URL('..', import.meta.url))
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8')

const COMMITTED = read(n.NOTICES_FILE)
const MIT = n.mitBody()

interface Pkg { id: string; name: string; version: string; license: string | null; authors?: string[]; repository?: string | null; source: string | null; manifest_path: string; license_file?: string | null; features: Record<string, string[]>; dependencies: { name: string; rename?: string | null; optional: boolean }[]; targets: { kind: string[]; src_path: string }[] }
interface Nested { names: string[]; covers: string; built: boolean; taken: boolean; why: string | null }
interface Inside { names: string[]; covers: string | null; built: boolean; why: string | null; licences: string[] | null; folder?: string }
interface Carried { under: string[]; count: number; covers: string; built: boolean; why: string | null; from: string | null; texts: { name: string; text: string }[] }
interface Rec { name: string; version: string; licence: string | null; authors: string[]; repository: string | null; features: string[]; declared: string[]; targets: string[]; licenceFile: string | null; script: string | null; files: { name: string; text: string }[]; sources: { name: string; clauses: string[]; lines: string[] }[]; binaries: { name: string; sha256: string }[]; nested?: Nested[]; inside?: Inside[]; carried?: Carried[] }
/** What account() is given besides the nested rules. */
interface With { inSource?: unknown[]; binaries?: unknown[]; builds?: Map<string, { build: string; triple: string; features: string[] }[]> | null; text?: ((path: string) => string) | null }

/**
 * A registry that exists only here: each crate's folder with the files given (a name may hold folders), and cargo's
 * answer naming them, with the features each was resolved with, the platforms it is taken for (`null`: any) and its
 * build script where it has one (`script`, a path inside the package). A crate declares the features it is resolved
 * with, those given as `declared`, and one for each optional dependency (`optional`).
 */
function registry(crates: { name: string; version?: string; licence?: string | null; authors?: string[]; repository?: string | null; files?: Record<string, string>; source?: string | null; licenseFile?: string; features?: string[]; declared?: string[]; optional?: string[]; targets?: (string | null)[]; script?: string }[]) {
  const disk = new Map<string, Record<string, string>>()
  const packages: Pkg[] = crates.map((c) => {
    const version = c.version ?? '1.0.0'
    const dir = `/registry/${c.name}-${version}`
    disk.set(dir, { 'Cargo.toml': '[package]', 'README.md': 'read me', ...(c.files ?? {}) })
    return { id: `${c.name} ${version}`, name: c.name, version, license: c.licence === undefined ? 'MIT' : c.licence, authors: c.authors ?? [], repository: c.repository ?? null, source: c.source === undefined ? 'registry+https://github.com/rust-lang/crates.io-index' : c.source, manifest_path: `${dir}/Cargo.toml`, license_file: c.licenseFile ?? null, features: Object.fromEntries([...(c.features ?? []), ...(c.declared ?? [])].map((f) => [f, []])), dependencies: (c.optional ?? []).map((name) => ({ name, optional: true })), targets: [{ kind: ['lib'], src_path: `${dir}/src/lib.rs` }, ...(c.script ? [{ kind: ['custom-build'], src_path: `${dir}/${c.script}` }] : [])] }
  })
  const nodes = [
    { id: 'the app 0.0.0', features: [] as string[], deps: crates.map((c, i) => ({ pkg: packages[i].id, dep_kinds: (c.targets ?? [null]).map((target) => ({ kind: null, target })) })) },
    ...crates.map((c, i) => ({ id: packages[i].id, features: c.features ?? [], deps: [] })),
  ]
  const folder = (path: string) => [...disk.keys()].find((dir) => path.startsWith(`${dir}/`))!
  const fs = {
    list: (dir: string) => Object.keys(disk.get(dir) ?? {}),
    read: (path: string) => disk.get(folder(path))![path.slice(folder(path).length + 1)],
  }
  return { metadata: { packages, resolve: { nodes } }, fs }
}
type Spec = Parameters<typeof registry>[0][number]
const records = (crates: Parameters<typeof registry>[0]): Rec[] => { const r = registry(crates); return n.crateRecords(r.metadata, r.fs) }
const mitOf = (who: string) => `MIT License\n\nCopyright (c) ${who}\n\n${MIT}\n`
/** What each app is built with, as builtWith gives it: for a crate ("name version"), each build that takes it, its Rust target and the features it has there. */
const builtIn = (crates: Record<string, [build: string, triple: string, features: string[]][]>) => new Map(Object.entries(crates).map(([id, uses]) => [id, uses.map(([build, triple, features]) => ({ build, triple, features }))]))
const WIN_X64: [string, string] = ['windows-x64', 'x86_64-pc-windows-msvc']
const WIN_ARM: [string, string] = ['windows-arm64', 'aarch64-pc-windows-msvc']
/** account() must throw, and its one message must hold every pattern: everything wrong is named at once. */
const refuses = (crates: Spec[], nested: unknown[], opts: With, ...patterns: RegExp[]) => assert.throws(() => n.account(records(crates), nested, opts), (e: Error) => { for (const p of patterns) assert.match(e.message, p); return true })
/** `fn` must throw, and its message itself (not "Error: ..." as assert.throws shows a pattern) must hold every pattern. */
const says = (fn: () => unknown, ...patterns: RegExp[]) => assert.throws(fn, (e: Error) => { for (const p of patterns) assert.match(e.message, p); return true })
/** One of the file's texts by the line that names it ("<file> of <crate> <version>"), up to the rule that ends it. */
const textUnder = (file: string, head: string) => { const at = file.indexOf(`\n${head}`); assert.ok(at > 0, head); const from = file.indexOf(`\n${'-'.repeat(100)}\n\n`, at) + 103; return file.slice(from, file.indexOf(`\n\n${'-'.repeat(100)}\n`, from)) }

// ---------------------------------------------------------------------------------------------------------------
// The committed file

test('the committed notices name every crate of the apps\' lockfile once, under the licence the inventory records', () => {
  assert.ok(COMMITTED.startsWith(`${n.TITLE}\n\n`), 'the title the shell\'s own test looks for is its first line')
  assert.ok(COMMITTED.endsWith('\n') && !COMMITTED.endsWith('\n\n') && !COMMITTED.includes('\r'), 'one newline at its end, LF throughout')
  assert.doesNotMatch(COMMITTED, /[ \t]\n/, 'no trailing blanks')
  const listed = [...COMMITTED.matchAll(/^(\S+) (\S+) \| (.+) \| https:\/\/crates\.io\/crates\/(\S+)\/(\S+)$/gm)]
  for (const m of listed) assert.deepEqual([m[4], m[5]], [m[1], m[2]], `${m[1]}'s page is its own`)
  const lock: string[] = g.lockCrates(read(`${n.WORKSPACE}/Cargo.lock`)).map((c: { name: string; version: string }) => `${c.name} ${c.version}`).sort()
  assert.deepEqual(listed.map((m) => `${m[1]} ${m[2]}`).sort(), lock, 'the lockfile\'s registry crates, each once: after a change of dependencies run node tools/license/notices.mjs --write')
  assert.ok(lock.length > 400, 'the whole tree, not a sample')
  assert.match(COMMITTED, new RegExp(`^1\\. THE CRATES \\(${lock.length}\\)$`, 'm'))
  assert.match(COMMITTED, new RegExp(`${lock.length} crates, each used as its authors published it`))
  const inventory: Record<string, string | null> = g.loadInventory().crates
  for (const m of listed) assert.equal(m[3], inventory[`${m[1]} ${m[2]}`], `${m[1]} ${m[2]}: the licence tools/license/crates.json records`)
})

test('the committed notices say where the source of each MPL-2.0 crate is, number their texts without a gap, and give a text for every crate that ships none', () => {
  const policy = g.loadPolicy()
  const mpl: string[] = policy.licences.byCrate['MPL-2.0'].crates
  const section = COMMITTED.slice(COMMITTED.indexOf('\n2. SOURCE CODE OF THE CRATES UNDER THE MOZILLA PUBLIC LICENSE 2.0\n'), COMMITTED.indexOf('\n3. THE TEXTS THE CRATES SHIP'))
  for (const name of mpl) {
    assert.match(section, new RegExp(`^${name} \\S+\\n  package: https://crates\\.io/api/v1/crates/${name}/\\S+/download\\n  page:    https://crates\\.io/crates/${name}/\\S+$`, 'm'), `${name}: where its source is`)
  }
  assert.equal([...section.matchAll(/^ {2}package: /gm)].length, mpl.length, 'the crates the policy names, and no other')
  assert.match(COMMITTED, /Mozilla Public License Version 2\.0/, 'and the licence itself is among the texts')

  const numbers = [...COMMITTED.matchAll(/^Text (\d+) of (\d+)$/gm)]
  assert.ok(numbers.length > 100)
  numbers.forEach((m, i) => assert.deepEqual([Number(m[1]), Number(m[2])], [i + 1, numbers.length]))
  assert.match(COMMITTED, new RegExp(`^3\\. THE TEXTS THE CRATES SHIP \\(${numbers.length} distinct\\)$`, 'm'))

  const last = COMMITTED.slice(COMMITTED.indexOf('\n4. CRATES WITH NO LICENCE TEXT OF THEIR OWN'), COMMITTED.indexOf('\n5. FILES FROM INSIDE A PACKAGE'))
  const bare = [...last.matchAll(/^(\S+) (\S+)\n {2}declared: (.+)\n {2}taken: {4}(.+)\n/gm)]
  assert.match(last, new RegExp(`^4\\. CRATES WITH NO LICENCE TEXT OF THEIR OWN \\(${bare.length}\\)$`, 'm'))
  for (const m of bare) {
    for (const id of m[4].split(' AND ')) assert.equal(g.permits(id, m[1], policy).ok, true, `${m[1]} is taken under ${id}, which the policy allows`)
    assert.deepEqual(n.taken(m[3]), m[4].split(' AND '), `${m[1]}: taken as the tool takes it`)
  }
  const mitTaken = bare.filter((m) => m[4] === 'MIT')
  assert.equal([...last.matchAll(/^ {2}notice: {3}Copyright \(c\) \S/gm)].length, mitTaken.length, 'each crate taken under MIT has its copyright notice beside it')
  assert.ok(last.replace(/\n-{100}\s*$/, '').trimEnd().endsWith(MIT), 'and the MIT License follows them, as LICENSES/MIT.txt has it from "Permission is hereby granted"')
  for (const m of bare.filter((b) => b[4] !== 'MIT')) {
    assert.match(last, new RegExp(`^${m[1]} ${m[2].replace(/[.+]/g, '\\$&')}\\n(?: {2}.*\\n)*? {2}text: {5}${m[4].replace(/[.+]/g, '\\$&')}, as \\S+ \\S+ ships it above \\(`, 'm'), `${m[1]}: the text another crate of ${m[4]} ships`)
  }
})

test('the committed notices account for every file from inside a package by a rule of the policy, and leave a text out only with a reason', () => {
  const rules: { crate: string; under: string; covers: string; built?: boolean; taken?: boolean; why?: string; needs?: Record<string, unknown>; instead?: string[] }[] = g.loadPolicy().notices.nested
  const section = COMMITTED.slice(COMMITTED.indexOf('\n5. FILES FROM INSIDE A PACKAGE'), COMMITTED.indexOf('\n6. NOTICES WRITTEN INSIDE SOURCE FILES'))
  const texts = COMMITTED.slice(COMMITTED.indexOf('\n3. THE TEXTS THE CRATES SHIP'), COMMITTED.indexOf('\n4. CRATES WITH NO LICENCE TEXT OF THEIR OWN'))
  const groups = [...section.matchAll(/^((?: {2}\S.*\n)+) {4}covers: ([^]*?)\n {4}text: {3}(reproduced above|not reproduced, because (?:no app is built with it|it is a licence this product does not take)\.[^]*?)\n(?= {2}\S|\n)/gm)]
  const files = groups.flatMap((m) => m[1].trim().split(/\n\s+/))
  assert.match(section, new RegExp(`^5\\. FILES FROM INSIDE A PACKAGE \\(${files.length}\\)$`, 'm'))
  assert.ok(files.length >= 10 && groups.length === rules.length, 'one group for each rule, and no rule that covers nothing')
  const named = (name: string) => new RegExp(`^${name.replace(/[.+]/g, '\\$&')} of \\S`, 'm').test(texts)
  for (const m of groups) {
    const names = m[1].trim().split(/\n\s+/)
    const rule = rules.find((r) => names.every((name) => name === r.under || name.startsWith(`${r.under}/`)) && m[2].replace(/\s+/g, ' ') === r.covers)
    assert.ok(rule, `${names[0]}: what it covers is the policy's own sentence`)
    const kept = m[3] === 'reproduced above'
    assert.equal(kept, rule.built !== false && rule.taken !== false, names[0])
    // A text that is reproduced has its file named over a text of section 3; one that is left out is named nowhere there.
    for (const name of names) assert.equal(named(name), kept, name)
    if (rule.built === false) {
      assert.equal(m[3].replace(/\s+/g, ' '), `not reproduced, because no app is built with it. ${rule.why}`)
      assert.ok(rule.why && Object.keys(rule.needs ?? {}).length > 0, `${rule.under}: a reason, and what cargo is asked to make it so`)
    }
    if (rule.taken === false) {
      assert.equal(m[3].replace(/\s+/g, ' '), `not reproduced, because it is a licence this product does not take. ${rule.why}`)
      assert.ok(rule.why && rule.instead && rule.instead.length > 0, `${rule.under}: a reason, and the licences taken in its place`)
      for (const other of rule.instead) assert.ok(named(other), `${other}: a licence taken instead is reproduced`)
    }
  }
  // The Unicode data licence of the tables compiled into every app is one of the texts; so are the terms of what the
  // Windows apps are built with: the copy of spin's once cell that tracing-core compiles there, and HIDAPI, whose
  // Windows source the hidapi crate carries over into Rust.
  assert.match(texts, /^src\/unicode_tables\/LICENSE-UNICODE of regex-syntax \S+$/m)
  assert.match(COMMITTED, /UNICODE, INC\. LICENSE AGREEMENT - DATA FILES AND SOFTWARE/)
  assert.match(texts, /^src\/spin\/LICENSE of tracing-core \S+$/m)
  for (const name of ['etc/hidapi/LICENSE.txt', 'etc/hidapi/LICENSE-bsd.txt', 'etc/hidapi/LICENSE-orig.txt']) assert.ok(named(name), name)
  assert.match(textUnder(COMMITTED, 'etc/hidapi/LICENSE-bsd.txt of hidapi '), /Copyright \(c\) 2010, Alan Ott, Signal 11 Software/)
  const left = rules.filter((r) => r.built === false || r.taken === false).map((r) => `${r.crate} ${r.under}`)
  assert.deepEqual(left, ['hidapi etc/hidapi/LICENSE-gpl3.txt', 'libdbus-sys vendor/dbus'], 'the texts left out, each under a rule that records a reading: a new one is a new reading')
  assert.deepEqual(rules.filter((r) => r.built === false).map((r) => [r.crate, r.needs]), [['libdbus-sys', { lacks: ['vendored'] }]], 'and what "no app is built with it" rests on: another condition is another claim')
  // No text of a licence the gate refuses is in the file. (A crate may name such a licence as one it also offers, the
  // MPL names them as secondary licences, and section 5 names the one HIDAPI is also offered under: it is the
  // licence's own text that is looked for, by the words each opens with, whatever the line breaks. Each pattern is
  // first held to the opening as its publisher prints it, so a pattern that cannot match is not a pass.)
  const openings: [RegExp, string[]][] = [
    [/Everyone is permitted to copy and distribute verbatim copies of this license document/i, ['                    GNU GENERAL PUBLIC LICENSE\n                       Version 3, 29 June 2007\n\n Copyright (C) 2007 Free Software Foundation, Inc. <https://fsf.org/>\n Everyone is permitted to copy and distribute verbatim copies\n of this license document, but changing it is not allowed.', '                  GNU LESSER GENERAL PUBLIC LICENSE\n                       Version 2.1, February 1999\n\n Everyone is permitted to copy and distribute verbatim copies\n of this license document, but changing it is not allowed.']],
    [/Server Side Public License VERSION \d/i, ['                     Server Side Public License\n                     VERSION 1, OCTOBER 16, 2018']],
    [/Creative Commons Attribution-(?:NonCommercial|ShareAlike|NoDerivatives)\S* \d\.\d International Public License|Attribution-(?:NonCommercial|ShareAlike|NoDerivs)\S* \d\.\d (?:Unported|Generic)/i, [
      'Creative Commons Attribution-ShareAlike 4.0 International Public\nLicense\n\nBy exercising the Licensed Rights (defined below), You accept and agree',
      'Creative Commons Attribution-NonCommercial 4.0 International Public\nLicense',
      'Creative Commons Attribution-NonCommercial-ShareAlike 4.0 International\nPublic License',
      'Creative Commons Attribution-NoDerivatives 4.0 International Public\nLicense',
      'Creative Commons Legal Code\n\nAttribution-ShareAlike 3.0 Unported',
      'Creative Commons Legal Code\n\nAttribution-NonCommercial 2.0 Generic',
    ]],
  ]
  const flat: string = n.words(COMMITTED)
  for (const [pattern, samples] of openings) {
    for (const sample of samples) assert.match(n.words(sample), pattern, 'the pattern finds the opening it is written for')
    assert.doesNotMatch(flat, pattern)
  }
})

test('the committed notices reproduce the notices written inside source files, each under a rule of the policy, and say what the search does not find', () => {
  const rules: { crate: string; under: string | string[]; covers: string; built?: boolean; why?: string; needs?: Record<string, unknown>; spdx?: boolean; licences?: string[]; from?: string; to?: string }[] = g.loadPolicy().notices.inSource
  const section = COMMITTED.slice(COMMITTED.indexOf('\n6. NOTICES WRITTEN INSIDE SOURCE FILES'), COMMITTED.indexOf('\n7. FILES THAT ARE ALREADY BUILT'))
  const texts = COMMITTED.slice(COMMITTED.indexOf('\n3. THE TEXTS THE CRATES SHIP'), COMMITTED.indexOf('\n4. CRATES WITH NO LICENCE TEXT OF THEIR OWN'))
  const unders = (r: (typeof rules)[number]) => (Array.isArray(r.under) ? r.under : [r.under])
  assert.ok(n.words(section).includes('A notice in any other words is not found by this search, and neither is code that names the project it was written after and carries no notice of it.'), 'the search knows its wordings and no others, and the file says so')
  assert.ok(n.words(section).includes('Every file of every package that is text, and is neither one of the licence files above nor the crate\'s own manifest, was searched'), 'and which files it went through')
  for (const wording of ['the W3C\'s licence', 'a copyright line with the name of the MIT, a BSD or the ISC licence beside it', 'the names of the GNU licences, in full or in short']) assert.ok(n.words(section).includes(wording), wording)
  // Crate by crate: the files a rule names, then what they cover and what became of the notice; or a count of files
  // under a folder that section 5 already says no app is built with.
  const crates = [...section.matchAll(/^(\S+) (\d\S*)\n((?: {2,}\S.*\n)+)/gm)]
  let count = 0
  const seen = new Set<unknown>()
  for (const c of crates) {
    const groups = [...c[3].matchAll(/((?: {2}\S.*\n)+?)(?: {4}covers: ([^]*?)\n)? {4}text: {3}([^]*?)\n(?= {2}\S|$)/g)]
    assert.ok(groups.length > 0, c[1])
    for (const m of groups) {
      const names = m[1].trim().split(/\n\s+/)
      const folder = /^(\d+) files? under (\S+)$/.exec(names[0])
      if (folder) {
        count += Number(folder[1])
        assert.equal(m[3].replace(/\s+/g, ' '), 'not reproduced, because no app is built with that folder: section 5 says why.')
        const over = (g.loadPolicy().notices.nested as { crate: string; under: string; built?: boolean }[]).find((r) => r.crate === c[1] && r.under === folder[2])
        assert.equal(over?.built, false, `${c[1]} ${folder[2]}: a rule of section 5 that says no app is built with the folder`)
        continue
      }
      count += names.length
      const rule = rules.find((r) => r.crate === c[1] && m[2]?.replace(/\s+/g, ' ') === r.covers && names.every((name) => unders(r).some((u) => name === u || name.startsWith(`${u}/`))))
      assert.ok(rule, `${c[1]} ${names[0]}: what it covers is the policy's own sentence`)
      seen.add(rule)
      const heads = names.map((name) => new RegExp(`^${name.replace(/[.+]/g, '\\$&')} \\(the notice in it\\) of \\S`, 'm').test(texts))
      if (rule.built === false) {
        assert.equal(m[3].replace(/\s+/g, ' '), `not reproduced, because no app is built with it. ${rule.why}`)
        assert.ok(rule.why && Object.keys(rule.needs ?? {}).length > 0, `${c[1]} ${names[0]}`)
        assert.deepEqual(heads, names.map(() => false), `${names[0]}: left out`)
      } else {
        assert.equal(m[3].replace(/\s+/g, ' '), rule.spdx ? `its copyright tags are reproduced above. They name the ${rule.licences!.join(', ')} licence, whose text follows section 4.` : 'reproduced above')
        assert.deepEqual(heads, names.map(() => true), `${names[0]}: reproduced under the file's own name`)
      }
    }
  }
  assert.match(section, new RegExp(`^6\\. NOTICES WRITTEN INSIDE SOURCE FILES \\(${count}\\)$`, 'm'))
  assert.equal(seen.size, rules.length, 'every rule is seen at work, and no rule covers nothing')
  // The notices themselves, by a name or a condition each must hold.
  const notice = (file: string, crate: string) => textUnder(COMMITTED, `${file} (the notice in it) of ${crate} `)
  assert.match(notice('src/mpsc/queue.rs', 'futures-channel'), /^Copyright \(c\) 2010-2011 Dmitry Vyukov\. All rights reserved\.\n[^]*Redistributions in binary form must reproduce[^]*either expressed or implied, of Dmitry Vyukov\.$/)
  assert.match(notice('llama.cpp/ggml/src/ggml-cpu/llamafile/sgemm.cpp', 'llama-cpp-sys-2'), /^Copyright 2024 Mozilla Foundation\n[^]*The above copyright notice and this permission notice shall be[^]*SOFTWARE\.$/)
  assert.match(notice('llama.cpp/vendor/nlohmann/json.hpp', 'llama-cpp-sys-2'), /^SPDX-FileCopyrightText: 2013 - \d{4} Niels Lohmann <https:\/\/nlohmann\.me>\nSPDX-License-Identifier: MIT\n\n/)
  assert.doesNotMatch(notice('llama.cpp/vendor/nlohmann/json.hpp', 'llama-cpp-sys-2'), /^SPDX-License-Identifier: (?!MIT$)/m, 'every tag names the one licence whose text the file prints for them')
  assert.match(notice('llama.cpp/ggml/src/ggml-cpu/kleidiai/kleidiai.h', 'llama-cpp-sys-2'), /^SPDX-FileCopyrightText: Copyright \d{4}[^\n]* Arm Limited[^\n]*\nSPDX-License-Identifier: MIT$/m)
  assert.equal(notice('src/libm.rs', 'minimal-lexical').split('Sun Microsystems, Inc. All rights reserved.').length - 1, 4, 'four routines, each under its own notice')
  assert.match(notice('src/libm.rs', 'minimal-lexical'), /is preserved\.$/)
  assert.match(notice('src/raw_field.rs', 'memoffset'), /^Copyright \(c\) 2020 Gilad Naaman, Ralf Jung\n/)
  assert.match(notice('src/rng.rs', 'uuid'), /Permission is hereby granted/)
  assert.ok(n.words(COMMITTED).includes(`${'-'.repeat(100)} The MIT License, for each crate above taken under it, with the copyright notice given beside the crate, for the source files of section 6 whose copyright tags name it, and for the notices of section 6 that name it and do not give its text ${'-'.repeat(100)} Permission is hereby granted, free of charge`), 'the text the copyright tags name is in the file, and its heading says it is for them too, and for a notice that names the licence and leaves its text to another file')
  // Which notices are left out, and on what each "no app is built with it" rests: a rule turned into one of these,
  // or resting on another condition, is a new claim and fails here until it is read.
  assert.deepEqual(rules.filter((r) => r.built === false).map((r) => [`${r.crate} ${unders(r).join(', ')}`, r.needs]), [
    ['hidapi build.rs', { script: true }],
    ['hidapi etc/hidapi', { features: ['windows-native'], target: 'cfg(windows)' }],
    ['libdbus-sys README.md', { prose: true }],
    ['llama-cpp-sys-2 llama.cpp/examples/retrieval/README.md', { prose: true }],
    ['r-efi README.md', { prose: true }],
  ])
  // Both ends of every excerpt a rule cuts, by the first and the last line of one file for each form it takes: a
  // rule whose words have moved past the copyright line, or stop short of the disclaimer, gives another excerpt.
  const excerpt = (file: string, crate: string) => {
    const head = new RegExp(`^${file.replace(/[.+*]/g, '\\$&')} \\(the notice in it\\) of (?:\\S+ \\S+, )*${crate.replace(/[.+*]/g, '\\$&')} `, 'm').exec(COMMITTED)
    assert.ok(head, `${crate} ${file}`)
    const from = COMMITTED.indexOf(`\n${'-'.repeat(100)}\n\n`, head.index) + 103
    return COMMITTED.slice(from, COMMITTED.indexOf(`\n\n${'-'.repeat(100)}\n`, from)).split('\n')
  }
  const gtk: [string, string] = ['Copyright 2013-2017, The Gtk-rs Project Developers.', 'Licensed under the MIT license, see the LICENSE file or <https://opensource.org/licenses/MIT>']
  const ends: [crate: string, file: string, first: string, last: string][] = [
    ['brotli', 'src/enc/entropy_encode.rs', 'Copyright 2010 Google Inc. All Rights Reserved.', 'See file LICENSE for detail or copy at https://opensource.org/licenses/MIT'],
    ['brotli-decompressor', 'src/context.rs', 'Copyright 2013 Google Inc. All Rights Reserved.', 'See file LICENSE for detail or copy at https://opensource.org/licenses/MIT'],
    ['dtoa', 'src/diyfp.rs', 'The C++ implementation preserved here in comments is licensed as follows:', 'the License.'],
    ['futures-channel', 'src/mpsc/queue.rs', 'Copyright (c) 2010-2011 Dmitry Vyukov. All rights reserved.', 'policies, either expressed or implied, of Dmitry Vyukov.'],
    ['glib', 'src/lib.rs', 'Based on the stdext cratelicensed under the MIT license.', 'Copyright (c) 2020 Igor Aleksanov'],
    ['hidapi', 'etc/hidapi/windows/hid.c', 'HIDAPI - Multi-Platform library for', 'https://github.com/libusb/hidapi .'],
    ['javascriptcore-rs', 'src/lib.rs', ...gtk],
    ['soup3', 'src/lib.rs', ...gtk],
    ['llama-cpp-sys-2', 'llama.cpp/ggml/include/ggml-cann.h', 'Copyright (c) 2023-2026 The ggml authors', 'IN THE SOFTWARE.'],
    ['llama-cpp-sys-2', 'llama.cpp/ggml/src/ggml-cpu/llamafile/sgemm.cpp', 'Copyright 2024 Mozilla Foundation', 'SOFTWARE.'],
    ['llama-cpp-sys-2', 'llama.cpp/ggml/src/ggml-cpu/ops.cpp', 'YaRN algorithm based on LlamaYaRNScaledRotaryEmbedding.py from https://github.com/jquesnelle/yarn', 'MIT licensed. Copyright (c) 2023 Jeffrey Quesnelle and Bowen Peng.'],
    ['llama-cpp-sys-2', 'llama.cpp/vendor/cpp-httplib/httplib.h', ' Copyright (c) 2026 Yuji Hirose. All rights reserved.', ' MIT License'],
    ['llama-cpp-sys-2', 'llama.cpp/vendor/hash/xxhash/xxhash.c', 'xxHash - Extremely Fast Hash algorithm', '  - xxHash source repository: https://github.com/Cyan4973/xxHash'],
    ['llama-cpp-sys-2', 'llama.cpp/vendor/stb/stb_image.h', 'This software is available under 2 licenses -- choose whichever you prefer.', 'WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.'],
    ['memoffset', 'src/lib.rs', 'Copyright (c) 2017 Gilad Naaman', 'SOFTWARE.'],
    ['memoffset', 'src/raw_field.rs', 'Copyright (c) 2020 Gilad Naaman, Ralf Jung', 'SOFTWARE.'],
    ['minimal-lexical', 'src/libm.rs', 'origin: FreeBSD /usr/src/lib/msun/src/e_powf.c', 'is preserved.'],
    ['schemars', 'src/_private/regex_syntax.rs', 'Copied from regex_syntax crate to avoid pulling in the whole crate just for a utility function', 'DEALINGS IN THE SOFTWARE.'],
    ['schemars_derive', 'src/regex_syntax.rs', 'Copied from regex_syntax crate to avoid pulling in the whole crate just for a utility function', 'DEALINGS IN THE SOFTWARE.'],
    ['tao', 'src/keyboard.rs', 'This file contains a substantial portion of the UI Events Specification by the W3C. In', '--------- END OF W3C SHORT NOTICE ---------------------------------------------------------------'],
    ['tauri', 'src/resources/mod.rs', 'Copyright 2018-2023 the Deno authors. All rights reserved. MIT license.', 'Copyright 2018-2023 the Deno authors. All rights reserved. MIT license.'],
    ['urlpattern', '.rustfmt.toml', 'Copyright 2018-2021 the Deno authors. All rights reserved. MIT license.', 'Copyright 2018-2021 the Deno authors. All rights reserved. MIT license.'],
    ['uuid', 'src/rng.rs', 'Vendored from `getrandom`: https://github.com/rust-random/getrandom/blob/ce3b017fdee0233c6ecd61e68b96a84bf6f911bf/src/backends/wasm_js.rs', 'DEALINGS IN THE SOFTWARE.'],
    ['winreg', 'examples/basic_usage.rs', 'Copyright 2023, Igor Shaula', 'except according to those terms.'],
    ['winreg', 'src/encoder/serialization_serde.rs', 'Copyright 2017, Igor Shaula', 'except according to those terms.'],
    ['winreg', 'src/enum_keys.rs', 'Copyright 2026, Igor Shaula', 'except according to those terms.'],
  ]
  for (const [crate, file, first, last] of ends) { const lines = excerpt(file, crate); assert.deepEqual([lines[0], lines.at(-1)], [first, last], `${crate} ${file}: another excerpt is another reading`) }
  for (const r of rules.filter((x) => x.from)) assert.ok(ends.some(([crate, file]) => crate === r.crate && unders(r).some((u) => file === u || file.startsWith(`${u}/`))), `${r.crate} ${unders(r).join(', ')}: a rule that cuts an excerpt has both its ends held here`)
  // Notices in words the search first had no name for: a licence that asks for its notice on all copies in its own
  // words, a copyright line with only a licence's name beside it, and the heading of the C source a backend is
  // written after.
  assert.match(notice('src/keyboard.rs', 'tao'), /^This file contains a substantial portion of the UI Events Specification by the W3C\.[^]*provided that you include the following on\s+ALL copies[^]*Copyright © 2021 World Wide Web Consortium[^]*END OF W3C SHORT NOTICE -+$/)
  assert.match(notice('src/dtoa.rs', 'dtoa'), /^The C\+\+ implementation preserved here in comments is licensed as follows:\n[^]*Copyright \(C\) 2015 THL A29 Limited, a Tencent company, and Milo Yip\.[^]*the License\.$/)
  assert.match(notice('src/lib.rs', 'glib'), /^Based on the stdext crate[^]*Copyright \(c\) 2020 Igor Aleksanov$/)
  assert.equal(notice('src/resources/mod.rs', 'tauri'), 'Copyright 2018-2023 the Deno authors. All rights reserved. MIT license.')
  assert.match(notice('src/enc/entropy_encode.rs', 'brotli'), /^Copyright 2010 Google Inc\. All Rights Reserved\.\n\nDistributed under MIT license\./)
  assert.match(notice('llama.cpp/ggml/src/ggml-cpu/ops.cpp', 'llama-cpp-sys-2'), /^YaRN algorithm based on [^\n]*\nMIT licensed\. Copyright \(c\) 2023 Jeffrey Quesnelle and Bowen Peng\.$/)
  assert.match(notice('llama.cpp/vendor/cpp-httplib/httplib.h', 'llama-cpp-sys-2'), /^ Copyright \(c\) \d{4} Yuji Hirose\. All rights reserved\.\n MIT License$/)
  assert.match(notice('etc/hidapi/windows/hidapi_descriptor_reconstruct.h', 'hidapi'), /^HIDAPI - Multi-Platform library for\ncommunication with HID devices\.\n\nlibusb\/hidapi Team\n\nCopyright 2022, All Rights Reserved\.[^]*https:\/\/github\.com\/libusb\/hidapi \.$/)
  assert.match(notice('etc/hidapi/windows/hid.c', 'hidapi'), /^HIDAPI - Multi-Platform library for[^]*Alan Ott\nSignal 11 Software/)
  // The files that name a licence the gate refuses are left out, each with its reason: a build script, which runs on
  // the build machine, and two documents, which are not compiled.
  const refused = rules.filter((r) => r.built === false && /GNU|GPL/.test(r.covers)).map((r) => `${r.crate} ${r.under} ${Object.keys(r.needs ?? {}).join(',')}`)
  assert.deepEqual(refused, ['hidapi build.rs script', 'libdbus-sys README.md prose', 'r-efi README.md prose'])
  assert.match(n.words(section), /hidapi \S+ build\.rs covers: the crate's build script, whose heading still places it under the GNU General Public License, version 3 or later, though the crate's manifest declares MIT text: not reproduced, because no app is built with it\. It is the crate's build script/)
})

test('the committed notices name every file that is already built, and reproduce the terms of the one the Windows apps link', () => {
  const rules: { crate: string; under: string | string[]; covers: string; built?: boolean; why?: string; needs?: Record<string, unknown>; texts?: string[]; from?: string; sha256?: Record<string, string> }[] = g.loadPolicy().notices.binaries
  const section = COMMITTED.slice(COMMITTED.indexOf('\n7. FILES THAT ARE ALREADY BUILT'), COMMITTED.indexOf('\n8. THE RUST STANDARD LIBRARY'))
  const groups = [...section.matchAll(/^(\S+) (\d\S*)\n {2}(\d+) files? under ([^]*?)\n {4}covers: ([^]*?)\n(?: {4}use: {4}none: no app is built with it\. ([^]*?)\n)?(?: {4}terms: {2}reproduced below, from ([^]*?)\n)?(?=\n)/gm)]
  assert.match(section, new RegExp(`^7\\. FILES THAT ARE ALREADY BUILT \\(${groups.reduce((sum, m) => sum + Number(m[3]), 0)}\\)$`, 'm'))
  const flat = (text: string | undefined) => text?.replace(/\s+/g, ' ')
  const unders = (r: (typeof rules)[number]) => (Array.isArray(r.under) ? r.under : [r.under])
  const seen = new Set<unknown>()
  for (const m of groups) {
    const rule = rules.find((r) => r.crate === m[1] && unders(r).join(', ') === flat(m[4]) && r.covers === flat(m[5]))
    assert.ok(rule, `${m[1]} ${m[4]}: what it is, in the policy's own sentence`)
    seen.add(rule)
    assert.equal(flat(m[6]), rule.built === false ? rule.why : undefined, `${m[1]}: no app is built with it only where the rule says so, for its reason`)
    if (rule.built === false) assert.ok(rule.why && Object.keys(rule.needs ?? {}).length > 0, m[1])
    assert.equal(flat(m[7]), rule.texts ? rule.from : undefined, m[1])
    if (rule.sha256) assert.equal(Number(m[3]), Object.keys(rule.sha256).length, `${m[1]}: as many files as the rule holds hashes for`)
  }
  assert.equal(seen.size, rules.length, 'every rule is seen at work')
  assert.deepEqual(rules.filter((r) => r.built === false).map((r) => [`${r.crate} ${unders(r).join(', ')}`, r.needs]), [
    ['libloading tests', { tests: true }],
    ...['winapi-i686-pc-windows-gnu', 'winapi-x86_64-pc-windows-gnu', 'windows_aarch64_gnullvm', 'windows_aarch64_msvc', 'windows_i686_gnu', 'windows_i686_msvc', 'windows_x86_64_gnu', 'windows_x86_64_gnullvm', 'windows_x86_64_msvc'].map((crate) => [`${crate} lib`, { absent: true }]),
    ['wit-bindgen src/rt, wasi-cli@0.2.0.wasm', { absent: true }],
    ['wry examples', { tests: true }],
  ], 'what each "no app is built with it" rests on: another condition is another claim')
  // One file of them is somebody else's work that an app is built with: the WebView2 loader the Windows apps link.
  // Its terms are committed beside the notices, as its SDK publishes them, and reproduced whole; the rule holds the
  // hash of each of the nine files they were read for, so another loader is another reading.
  const used = rules.filter((r) => r.built !== false && r.texts)
  assert.deepEqual(used.map((r) => r.crate), ['webview2-com-sys'])
  const loader = used[0]
  assert.deepEqual(loader.texts, ['src-tauri/notices/carried/webview2-sdk-1.0.3800.47/LICENSE.txt', 'src-tauri/notices/carried/webview2-sdk-1.0.3800.47/NOTICE.txt'])
  assert.match(loader.from!, /Microsoft\.Web\.WebView2 1\.0\.3800\.47/)
  for (const path of loader.texts!) {
    const name = path.slice(path.lastIndexOf('/') + 1)
    assert.match(section, new RegExp(`^${name.replace('.', '\\.')}, for what webview2-com-sys \\S+ carries, from the NuGet package`, 'm'))
    assert.ok(section.includes(`\n\n${n.clean(read(path))}\n`), `${name}: reproduced as it is committed`)
  }
  assert.match(n.words(section), /The name of Microsoft Corporation, or the names of its contributors may not be used to endorse or promote products/)
  // The committed copies are the ones that were read: by their hashes, since nothing else in the repository reads them.
  assert.deepEqual(loader.texts!.map((path) => createHash('sha256').update(readFileSync(join(ROOT, path))).digest('hex')), ['0af8f1b807512aae39c2ac1aa4d0cae65cabecb6fd554b8439a5162a0d6eca55', '106423785c5b7eba0a8e61d1837f2132e9c828e20ad530f565d981c1df60dd90'])
  const hashed = Object.keys(loader.sha256!).sort()
  assert.deepEqual(hashed, ['arm64', 'x64', 'x86'].flatMap((arch) => ['WebView2Loader.dll', 'WebView2Loader.dll.lib', 'WebView2LoaderStatic.lib'].map((file) => `${arch}/${file}`)).sort())
  for (const hash of Object.values(loader.sha256!)) assert.match(hash, /^[0-9a-f]{64}$/)
  // Every other rule that does not say "no app is built with it" is for a file no app can hold: said in its sentence.
  assert.deepEqual(rules.filter((r) => r.built !== false && !r.texts).map((r) => r.crate), ['system-deps'])
})

test('the builds a rule is judged in are the apps the build matrix builds: the same targets, the same features', () => {
  const apps: { id: string; plan: (o: { version: string; out: string }) => { kind: string; cmd?: string; argv?: string[] }[] }[] = matrix.TARGETS.filter((t: { id: string }) => !t.id.startsWith('uefi-'))
  assert.deepEqual(n.BUILDS.map((b: { id: string }) => b.id), apps.map((t) => t.id), 'every app target, and no other')
  // A build with no --target is for the machine it runs on.
  const host: Record<string, string> = { 'windows-x64': 'x86_64-pc-windows-msvc', 'linux-x64': 'x86_64-unknown-linux-gnu', 'linux-arm64': 'aarch64-unknown-linux-gnu' }
  for (const t of apps) {
    const steps = t.plan({ version: '1.0.0', out: '/nowhere' }).filter((s) => s.kind === 'run')
    const build = steps.find((s) => /tauri\.js$/.test(s.argv![0]) && s.argv!.includes('build'))
    assert.ok(build, t.id)
    const after = (flag: string) => (build.argv!.includes(flag) ? build.argv![build.argv!.indexOf(flag) + 1] : null)
    const added = steps.filter((s) => s.cmd === 'rustup').flatMap((s) => s.argv!.slice(2))
    const b = n.BUILDS.find((x: { id: string }) => x.id === t.id)
    assert.deepEqual(b.features, after('--features')?.split(',') ?? [], `${t.id}: the features its build passes`)
    assert.deepEqual(b.triples, added.length > 0 ? added : [host[t.id]], `${t.id}: the Rust targets it is compiled for`)
    if (after('--target')) assert.ok(added.length > 0, `${t.id}: a build for another machine adds its targets first`)
    // A config given inline could turn a feature on behind --features: none does.
    for (const s of steps) for (const [i, a] of (s.argv ?? []).entries()) if (a === '--config' && s.argv![i + 1].trim().startsWith('{')) assert.equal(JSON.parse(s.argv![i + 1]).build?.features, undefined, `${t.id}: ${s.argv![i + 1]}`)
  }
  // Windows x64 is built by its own workflow, with no feature either; and no config turns a feature on behind cargo.
  const windows = new RegExp(String.raw`^ {10}npm run app:build -- --config src-tauri/tauri\.model\.conf\.json `
    + String.raw`--config src-tauri/tauri\.speech\.conf\.json$`, 'm')
  assert.match(read('.github/workflows/windows-app.yml'), windows)
  assert.equal(JSON.parse(read('package.json')).scripts['app:build'], 'tauri build')
  for (const name of ['tauri.conf.json', 'tauri.model.conf.json', 'tauri.tiny.conf.json', 'tauri.speech.conf.json']) {
    assert.equal(JSON.parse(read(`src-tauri/${name}`)).build?.features, undefined, name)
  }
})

test('the committed notices end with the Rust standard library\'s own, of the rustc every workflow builds with', () => {
  const at = COMMITTED.indexOf('\n8. THE RUST STANDARD LIBRARY (rustc ')
  assert.ok(at > 0)
  const section = COMMITTED.slice(at)
  const version = /^8\. THE RUST STANDARD LIBRARY \(rustc (\d+\.\d+\.\d+)\)$/m.exec(section)![1]
  const pinned = ['ci.yml', 'build-matrix.yml', 'windows-app.yml', 'native-e2e.yml', 'build-release.yml'].map((name) => [name, /^ {2}RUST_TOOLCHAIN: '([^']+)'$/m.exec(read(`.github/workflows/${name}`))?.[1]])
  for (const [name, toolchain] of pinned) assert.equal(toolchain, version, `${name} builds with the rustc whose notices the file holds: after a change of toolchain run node tools/license/notices.mjs --write`)
  assert.match(section, new RegExp(`for rustc ${version.replace(/\./g, '\\.')}, the\\s+toolchain the apps are built with`))
  assert.match(section, /^COPYRIGHT NOTICES FOR THE RUST STANDARD LIBRARY$/m)
  assert.match(section, /^The Rust Standard Library is dual-licensed under Apache 2\.0 and MIT terms\.$/m)
  assert.match(section, /^IN-TREE FILES$/m)
  assert.match(section, /^OUT-OF-TREE DEPENDENCIES$/m)
  for (const name of ['hashbrown', 'libc', 'rustc-demangle', 'gimli', 'unwinding']) assert.match(section, new RegExp(`^${name}-\\d+\\.\\d+\\.\\d+$`, 'm'), `${name}, which the library is built from`)
  assert.ok(section.split('TERMS AND CONDITIONS FOR USE, REPRODUCTION, AND DISTRIBUTION').length > 5, 'the licence texts themselves, not their names')
  assert.doesNotMatch(section, /<\/?(?:p|div|pre|details|summary|code|h[1-6]|ul|li|b)\b|&(?:#\d+|#x[0-9a-f]+|amp|lt|gt|quot);/i, 'plain text: no tag and no character reference is left')
  assert.match(COMMITTED, /^These notices are about the crates and the Rust standard library alone\./m)
})

// ---------------------------------------------------------------------------------------------------------------
// How the file is made

test('a text is compared without its byte-order mark, its line ends or its trailing blanks, and a licence\'s words whatever its line breaks', () => {
  assert.equal(n.clean('﻿MIT  \r\n\r\nline\t\rend \n\n'), 'MIT\n\nline\nend')
  assert.equal(n.words(' Permission  is\nhereby\r\n granted '), 'Permission is hereby granted')
  assert.match(MIT, /^Permission is hereby granted, free of charge/)
  assert.match(MIT, /OTHER DEALINGS IN THE\nSOFTWARE\.$/)
  assert.doesNotMatch(MIT, /Copyright \(c\)/, 'the body alone: the notice is each crate\'s own')
  assert.throws(() => n.mitBody('Apache License'), /does not hold the MIT License/)
})

test('the licence taken for a crate with no text: MIT where it is offered, every side of an AND, and nothing the order does not rank', () => {
  assert.deepEqual(n.taken('MIT'), ['MIT'])
  assert.deepEqual(n.taken('MIT OR Apache-2.0'), ['MIT'])
  assert.deepEqual(n.taken('Apache-2.0 OR MIT'), ['MIT'])
  assert.deepEqual(n.taken('MIT/Apache-2.0'), ['MIT'], 'the older slash is OR')
  assert.deepEqual(n.taken('Zlib OR Apache-2.0 OR MIT'), ['MIT'])
  assert.deepEqual(n.taken('Apache-2.0 WITH LLVM-exception OR Apache-2.0 OR MIT'), ['MIT'])
  assert.deepEqual(n.taken('Zlib OR Apache-2.0'), ['Zlib'])
  assert.deepEqual(n.taken('MPL-2.0'), ['MPL-2.0'])
  assert.deepEqual(n.taken('BSD-3-Clause'), ['BSD-3-Clause'])
  assert.deepEqual(n.taken('(MIT OR Apache-2.0) AND Unicode-3.0'), ['MIT', 'Unicode-3.0'])
  assert.deepEqual(n.taken('Zlib OR (MIT AND Apache-2.0)'), ['Zlib'], 'a set is ranked by its least preferred member: Zlib alone, before MIT with Apache-2.0')
  assert.deepEqual(n.taken('(MIT AND Apache-2.0) OR Zlib'), ['Zlib'])
  assert.deepEqual(n.taken('Apache-2.0 WITH LLVM-exception'), ['Apache-2.0 WITH LLVM-exception'])
  assert.deepEqual(n.taken('MIT OR GPL-3.0-only'), ['MIT'], 'a side the order does not rank is never the one taken')
  assert.throws(() => n.taken('GPL-3.0-only'), /no licence it offers has a place in the order of preference/)
  assert.throws(() => n.taken('MIT AND LGPL-2.1-or-later'), /no licence it offers has a place/)
  for (const id of g.loadPolicy().licences.allowed as string[]) assert.ok(n.PREFERENCE.includes(id), `${id}: every licence the policy allows has a place`)
  assert.equal(n.PREFERENCE[0], 'MIT')
})

test('a crate\'s record: registry crates alone, the files whose names say licence, copyright or notice, cleaned, in a fixed order', () => {
  const recs = records([
    { name: 'zeta', files: { 'LICENSE-MIT': 'mit\r\n', 'LICENSE-APACHE': 'apache', 'license.rs': 'fn main() {}', 'NOTICE': '  \n', 'COPYRIGHT': 'c', 'UNLICENSE': 'u', 'licensing': 'no', 'AUTHORS': 'a' }, authors: ['Z'], repository: 'https://example.invalid/zeta' },
    { name: 'alpha', version: '2.0.0', licence: 'Zlib', files: { 'docs.md': 'x' } },
    { name: 'alpha', version: '1.0.0', licence: null },
    { name: 'ours', source: null, files: { LICENSE: 'the workspace\'s own crate' } },
    { name: 'odd', files: { 'TERMS.txt': 'terms' }, licenseFile: 'TERMS.txt' },
  ])
  assert.deepEqual(recs.map((r) => `${r.name} ${r.version}`), ['alpha 1.0.0', 'alpha 2.0.0', 'odd 1.0.0', 'zeta 1.0.0'], 'by name, then version; a crate with no source is the repository\'s own')
  const zeta = recs.at(-1)!
  assert.deepEqual(zeta.files, [{ name: 'AUTHORS', text: 'a' }, { name: 'COPYRIGHT', text: 'c' }, { name: 'LICENSE-APACHE', text: 'apache' }, { name: 'LICENSE-MIT', text: 'mit' }, { name: 'UNLICENSE', text: 'u' }], 'no source file, no empty file, no file that only starts like one')
  assert.deepEqual([zeta.licence, zeta.authors, zeta.repository], ['MIT', ['Z'], 'https://example.invalid/zeta'])
  assert.deepEqual(recs[2].files, [{ name: 'TERMS.txt', text: 'terms' }], 'the file a manifest names as its licence, whatever it is called')
  assert.deepEqual([recs[2].licenceFile, zeta.licenceFile], ['TERMS.txt', null])
  assert.deepEqual([recs[0].licence, recs[0].files, recs[1].files], [null, [], []])
  for (const name of ['LICENSE', 'Licence', 'license.txt', 'LICENSE-APACHE-2.0_WITH_LLVM-exception', 'COPYING', 'COPYRIGHT-rust.txt', 'NOTICE', 'UNLICENSE', 'AUTHORS', 'PATENTS', 'LICENSE.spdx', 'LICENSE.BSD-3-Clause', 'LICENSE-UNICODE', 'LICENSE.md', 'NOTICES', 'LICENSES', 'Copyrights.txt', 'THIRD-PARTY-NOTICES.txt', 'ThirdPartyNotices.txt', 'third_party_licenses.md', 'MIT-LICENSE', 'mit_license.txt', 'Apache-2.0-LICENSE.md']) assert.match(name, n.NOTICE_FILE)
  for (const name of ['README.md', 'Cargo.toml', 'licensing', 'relicense.md', 'mit-licensed', 'MIT-LICENSE.rs', 'license.rs', 'LICENSE.json', 'LICENSE.png', 'notice_helper.py', 'unlicensed', 'license.cmake', 'license.h', 'LICENSE.html', 'copyright.go', 'notice.in']) assert.doesNotMatch(name, n.NOTICE_FILE)
  for (const name of ['LICENSE', 'license-mit.txt', 'LICENCE', 'COPYING', 'UNLICENSE', 'LICENSE.BSD-3-Clause', 'MIT-LICENSE', 'mit_license.txt']) assert.match(name, n.LICENCE_TEXT)
  for (const name of ['AUTHORS', 'COPYRIGHT', 'COPYRIGHT-RUST.txt', 'NOTICE', 'NOTICES', 'THIRD-PARTY-NOTICES.txt', 'PATENTS', 'LICENSE.spdx']) assert.doesNotMatch(name, n.LICENCE_TEXT, `${name} is reproduced, and is not a licence's text`)
  // A folder named for licences holds one text to a file, whatever each is called (LICENSES/MIT.txt).
  for (const name of ['LICENSES/MIT.txt', 'vendor/x/licenses/BSD-3-Clause', 'Licenses/zlib.md']) assert.match(name, n.NOTICE_FOLDER)
  for (const name of ['LICENSES/deep/MIT.txt', 'src/licenses.rs', 'licenses', 'relicenses/MIT.txt']) assert.doesNotMatch(name, n.NOTICE_FOLDER)
})

test('a crate\'s record reaches into its package: files in its folders by their paths, after those at its top; what cargo resolved it with; crates.io alone', () => {
  const [deep] = records([{ name: 'deep', features: ['std', 'alloc'], targets: ['cfg(windows)'], files: { 'vendor/lib/COPYING': 'the library\'s terms', LICENSE: 'the crate\'s', 'vendor/lib/src/license.c': 'code', 'a/b/c/NOTICE.txt': 'deep notice', 'vendor/lib/README': 'no', AUTHORS: 'who', 'LICENSES/Zlib.txt': 'a text in a folder of licences', 'vendor/lib/THIRD-PARTY-NOTICES': 'what the library is built from' } }])
  assert.deepEqual(deep.files.map((f) => f.name), ['AUTHORS', 'LICENSE', 'a/b/c/NOTICE.txt', 'LICENSES/Zlib.txt', 'vendor/lib/COPYING', 'vendor/lib/THIRD-PARTY-NOTICES'], 'the name without its folders decides, or a folder of licences; the top of the package first')
  assert.deepEqual([deep.features, deep.targets], [['alloc', 'std'], ['cfg(windows)']])
  const [any, both] = records([{ name: 'any' }, { name: 'both', targets: [null, 'cfg(unix)'] }])
  assert.deepEqual([any.targets, both.targets], [['*'], ['*', 'cfg(unix)']], 'a dependency with no condition is for every platform')
  // A fork or another registry is not where the printed addresses point: refused, not listed.
  assert.throws(() => records([{ name: 'forked', source: 'git+https://example.invalid/fork?rev=abc#abc' }]), /forked 1\.0\.0 comes from git\+https:\/\/example\.invalid\/fork\?rev=abc#abc, not from crates\.io/)
  assert.throws(() => records([{ name: 'inhouse', source: 'registry+https://crates.example.invalid/index' }]), /inhouse 1\.0\.0 comes from registry\+https:\/\/crates\.example\.invalid\/index, not from crates\.io/)
  assert.equal(n.CRATES_IO, 'registry+https://github.com/rust-lang/crates.io-index')

  // The real reader: every folder of the package is walked, and a file that is not UTF-8 stops the run.
  const root = mkdtempSync(join(tmpdir(), 'crate-package-'))
  try {
    const dir = join(root, 'real-1.0.0')
    mkdirSync(join(dir, 'src', 'tables'), { recursive: true })
    writeFileSync(join(dir, 'Cargo.toml'), '[package]')
    writeFileSync(join(dir, 'LICENSE-MIT'), '﻿mit, with a byte-order mark\r\n')
    writeFileSync(join(dir, 'src', 'tables', 'LICENSE-DATA'), 'Copyright © the data\'s owners\n')
    writeFileSync(join(dir, 'src', 'tables', 'license.rs'), '// code')
    const metadata = { packages: [{ id: 'real 1.0.0', name: 'real', version: '1.0.0', license: 'MIT', source: n.CRATES_IO, manifest_path: join(dir, 'Cargo.toml') }] }
    assert.deepEqual(n.crateRecords(metadata)[0].files, [{ name: 'LICENSE-MIT', text: 'mit, with a byte-order mark' }, { name: 'src/tables/LICENSE-DATA', text: 'Copyright © the data\'s owners' }])
    writeFileSync(join(dir, 'COPYING'), Buffer.from([0x43, 0x6f, 0x70, 0x79, 0x72, 0x69, 0x67, 0x68, 0x74, 0x20, 0xa9, 0x20, 0x4a, 0x6f, 0x73, 0xe9]))
    assert.throws(() => n.crateRecords(metadata), /COPYING is not UTF-8: how it is read has to be decided before it is reproduced/)
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('files from inside a package go in only under a rule: what they cover, and whether an app is built with it', () => {
  const set: Spec[] = [
    { name: 'tables', files: { LICENSE: 'the crate\'s', 'src/data/LICENSE-DATA': 'the data\'s terms' } },
    { name: 'binding', features: ['native'], targets: ['cfg(windows)'], files: { 'LICENSE.txt': 'the binding\'s', 'etc/lib/LICENSE.txt': 'three licences', 'etc/lib/LICENSE-gpl3.txt': 'a licence the gate refuses', 'etc/libfoo/NOTICE': 'another library' } },
    { name: 'plain', files: { LICENSE: 'plain' } },
  ]
  const rules = [
    { crate: 'tables', under: 'src/data/LICENSE-DATA', covers: 'the tables' },
    { crate: 'binding', under: 'etc/lib', covers: 'the library in C', built: false, why: 'It is compiled only without native.', needs: { features: ['native'], target: 'cfg(windows)' } },
    { crate: 'binding', under: 'etc/libfoo/', covers: 'another library' },
  ]
  const builds = builtIn({ 'binding 1.0.0': [[...WIN_X64, ['native']], [...WIN_ARM, ['native', 'more']]] })
  const done: Rec[] = n.account(records(set), rules, { builds })
  const [binding, plain, tables] = done
  assert.deepEqual(binding.files.map((f) => f.name), ['LICENSE.txt', 'etc/libfoo/NOTICE'], 'what no app is built with is not reproduced; a folder\'s rule does not reach a folder that only starts like it')
  assert.deepEqual(binding.nested, [
    { names: ['etc/lib/LICENSE-gpl3.txt', 'etc/lib/LICENSE.txt'], covers: 'the library in C', built: false, taken: true, why: 'It is compiled only without native.' },
    { names: ['etc/libfoo/NOTICE'], covers: 'another library', built: true, taken: true, why: null },
  ])
  assert.deepEqual([plain.nested, plain.files.length, tables.files.map((f) => f.name)], [[], 1, ['LICENSE', 'src/data/LICENSE-DATA']])
  assert.deepEqual(tables.nested, [{ names: ['src/data/LICENSE-DATA'], covers: 'the tables', built: true, taken: true, why: null }])
  assert.deepEqual([binding.inside, binding.carried, plain.inside, plain.carried], [[], [], [], []])

  const text: string = n.notices(done, { mit: MIT })
  assert.match(text, /^5\. FILES FROM INSIDE A PACKAGE \(4\)$/m)
  assert.match(text, /^binding 1\.0\.0\n {2}etc\/lib\/LICENSE-gpl3\.txt\n {2}etc\/lib\/LICENSE\.txt\n {4}covers: the library in C\n {4}text: {3}not reproduced, because no app is built with it\. It is compiled only without native\.\n {2}etc\/libfoo\/NOTICE\n {4}covers: another library\n {4}text: {3}reproduced above\n\ntables 1\.0\.0\n {2}src\/data\/LICENSE-DATA\n {4}covers: the tables\n {4}text: {3}reproduced above\n$/m)
  assert.match(text, /^src\/data\/LICENSE-DATA of tables 1\.0\.0\n-{100}\n\nthe data's terms$/m)
  assert.equal(text.includes('a licence the gate refuses'), false)
  assert.equal(text.includes('three licences'), false)
  assert.ok(n.words(text).includes('A text is left out only where it covers a part of a package that no app is built with, or is one of several licences a part is offered under and not one this product takes, and sections 5 and 6 name each such file and say why.'))
  assert.match(text, /^4\. CRATES WITH NO LICENCE TEXT OF THEIR OWN \(0\)$/m, 'each of the three has a licence file of its own at its top')
  // With nothing inside any package, each of the three sections says so.
  const bare: string = n.notices(n.account(records([{ name: 'plain', files: { LICENSE: 'plain' } }])), { mit: MIT })
  assert.match(bare, /^5\. FILES FROM INSIDE A PACKAGE \(0\)\n-{100}\n\nNo crate ships a licence, copyright or notice file below the top of its package\.\n\n-{100}\n6\. NOTICES WRITTEN INSIDE SOURCE FILES \(0\)\n-{100}\n\nA notice does not always have a file of its own/m)
  assert.ok(n.words(bare).endsWith(`carries no notice of it. It found none. ${'-'.repeat(100)} 7. FILES THAT ARE ALREADY BUILT (0) ${'-'.repeat(100)} No package carries a library, an object or a program that is already built.`))

  // A folder's rule ends at the folder: one whose name only starts like it is another folder (no closer rule here
  // to decide it first).
  refuses([{ name: 'binding', files: { 'LICENSE.txt': 'x', 'etc/libfoo/NOTICE': 'another library' } }], [{ crate: 'binding', under: 'etc/lib', covers: 'the library in C' }], {}, /^binding 1\.0\.0 ships etc\/libfoo\/NOTICE, which no rule/m)
  // Everything wrong is named at once, and nothing is written.
  refuses(set, rules.slice(1), { builds }, /^tables 1\.0\.0 ships src\/data\/LICENSE-DATA, which no rule of tools\/license\/policy\.json \(notices\.nested\) accounts for: read it, then record what it covers and whether the apps are built with it$/m)
  refuses(set, [...rules, { crate: 'gone', under: 'vendor', covers: 'a crate no longer in the lockfile' }], { builds }, /^the rule for gone vendor covers no file of the lockfile's crates: take it out of tools\/license\/policy\.json \(notices\.nested\)$/m)
  refuses(set, [{ crate: 'tables', under: 'src/data/LICENSE-DATA' }, rules[1], rules[2]], { builds }, /^the rule for tables src\/data\/LICENSE-DATA must name a crate, a file or folder under it, and what that covers$/m)
  refuses(set, [rules[0], { crate: 'binding', under: 'etc/lib', covers: 'the library in C', built: false, needs: { features: ['native'] } }, rules[2]], { builds }, /^the rule for binding etc\/lib says no app is built with it, so it must say why$/m)
  refuses(set, [rules[0], { ...rules[1], needs: {} }, rules[2]], { builds }, /^the rule for binding etc\/lib says no app is built with it, so it must name what makes it so \(needs\)$/m)
  // A rule that reproduces its text rests on no condition, so one written beside it would never be checked.
  refuses(set, [{ ...rules[0], needs: { lacks: ['x'] } }, rules[1], rules[2]], { builds }, /^the rule for tables src\/data\/LICENSE-DATA reproduces its text, so it has no use for needs or instead: say built or taken is false, or take them out$/m)
  // A rule reaches its own crate alone: the same path inside another crate's package is another reading.
  const twins: Spec[] = [{ name: 'one', files: { LICENSE: 'one', 'vendor/x/LICENSE': 'x, as one carries it' } }, { name: 'two', files: { LICENSE: 'two', 'vendor/x/LICENSE': 'x, as two carries it' } }]
  refuses(twins, [{ crate: 'one', under: 'vendor/x', covers: 'x' }], {}, /^two 1\.0\.0 ships vendor\/x\/LICENSE, which no rule of tools\/license\/policy\.json \(notices\.nested\) accounts for/m)
  assert.throws(() => n.account(records(twins), [{ crate: 'one', under: 'vendor/x', covers: 'x' }]), (e: Error) => !/^one 1\.0\.0/m.test(e.message) && e.message.split('\n').length === 1)
  const both: Rec[] = n.account(records(twins), [{ crate: 'one', under: 'vendor/x', covers: 'x in one' }, { crate: 'two', under: 'vendor/x', covers: 'x in two' }])
  assert.deepEqual(both.map((c) => c.nested![0].covers), ['x in one', 'x in two'])
  // The file is never written from records nobody accounted for.
  assert.throws(() => n.notices(records(set), { mit: MIT }), /binding 1\.0\.0 ships files from inside its package that no rule has accounted for: pass the crates through account\(\) first/)

  // The policy's own rules are whole.
  const policy = g.loadPolicy().notices
  assert.ok(policy.why.length > 100 && Array.isArray(policy.combined))
  for (const r of [...policy.nested, ...policy.inSource, ...policy.binaries]) {
    assert.ok(r.crate && r.under && r.covers, JSON.stringify(r))
    if (r.built === false) assert.ok(r.why && Object.keys(r.needs).length > 0, `${r.crate} ${r.under}`)
    if (r.taken === false) assert.ok(r.why && r.instead.length > 0, `${r.crate} ${r.under}`)
  }
})

test('"no app is built with it" must name what makes it so, and cargo\'s answer for each app\'s own build must bear it out', () => {
  const set: Spec[] = [{ name: 'binding', features: ['native'], declared: ['vendored', 'more'], targets: ['cfg(windows)'], files: { 'LICENSE.txt': 'the binding\'s', 'etc/lib/LICENSE.txt': 'the library\'s' } }]
  const rule = (needs: unknown) => [{ crate: 'binding', under: 'etc/lib', covers: 'the library in C', built: false, why: 'It is not compiled.', needs }]
  const on = builtIn({ 'binding 1.0.0': [[...WIN_X64, ['native']], [...WIN_ARM, ['native']]] })
  const moved = (over: Partial<Spec>) => set.map((c) => ({ ...c, ...over }))
  assert.equal(n.account(records(set), rule({ features: ['native'], target: 'cfg(windows)' }), { builds: on })[0].nested![0].built, false)

  // A feature that must be on is looked for in every app's own build. cargo's one answer for all platforms lists a
  // feature when any platform has it on: here it says "native" is on, and the Windows arm64 build has it off.
  const offInOne = builtIn({ 'binding 1.0.0': [[...WIN_X64, ['native']], [...WIN_ARM, []]] })
  assert.deepEqual(records(set)[0].features, ['native'], 'cargo\'s answer for all platforms at once')
  refuses(set, rule({ features: ['native'] }), { builds: offInOne }, /^binding 1\.0\.0: the rule for binding etc\/lib says no app is built with it, but its feature native is off in the windows-arm64 build \(aarch64-pc-windows-msvc\)$/)
  // A crate compiled twice in one build, once as a build dependency with other features: each time counts.
  const twice = builtIn({ 'binding 1.0.0': [[...WIN_X64, ['native']], [...WIN_X64, ['std']]] })
  refuses(set, rule({ features: ['native'] }), { builds: twice }, /but its feature native is off in the windows-x64 build \(x86_64-pc-windows-msvc\)$/)
  // Without the builds there is nothing to read it from, and that is a refusal, not a pass.
  refuses(set, rule({ features: ['native'] }), {}, /^binding 1\.0\.0: the rule for binding etc\/lib says no app is built with it, but what each app is built with was not given, and a feature that is on, or a crate no app takes, is read from there$/)
  refuses(set, rule({ absent: true }), { builds: null }, /what each app is built with was not given/)
  // A crate no app's build takes at all: `absent` holds, and stops holding with the first build that takes it.
  assert.equal(n.account(records(set), rule({ absent: true }), { builds: builtIn({ 'other 1.0.0': [[...WIN_X64, []]] }) })[0].nested![0].built, false)
  refuses(set, rule({ absent: true }), { builds: on }, /but the windows-x64 build takes it \(x86_64-pc-windows-msvc\)\n.*but the windows-arm64 build takes it \(aarch64-pc-windows-msvc\)$/)
  // A feature that must be off, and the one platform, are read from cargo's answer for all platforms, where a wrong
  // answer can only be a refusal.
  refuses(moved({ targets: [null] }), rule({ target: 'cfg(windows)' }), { builds: on }, /^binding 1\.0\.0: the rule for binding etc\/lib says no app is built with it, but it is taken for \*, not for cfg\(windows\) alone$/)
  refuses(moved({ targets: ['cfg(windows)', 'cfg(unix)'] }), rule({ target: 'cfg(windows)' }), { builds: on }, /but it is taken for cfg\(unix\) and cfg\(windows\), not for cfg\(windows\) alone$/)
  assert.equal(n.account(records(set), rule({ lacks: ['vendored'] }))[0].nested![0].built, false, 'needs no build to be read')
  refuses(moved({ features: ['native', 'vendored'] }), rule({ lacks: ['vendored'] }), {}, /but its feature vendored is on$/)
  // The one platform is the only one, whichever of two sorts first; and of a list of features every one counts.
  refuses(moved({ targets: ['cfg(unix)', 'cfg(windows)'] }), rule({ target: 'cfg(unix)' }), { builds: on }, /but it is taken for cfg\(unix\) and cfg\(windows\), not for cfg\(unix\) alone$/)
  refuses(set, rule({ features: ['native', 'more'] }), { builds: on }, /but its feature more is off in the windows-x64 build/)
  refuses(moved({ features: ['native', 'vendored'] }), rule({ lacks: ['more', 'vendored'] }), {}, /but its feature vendored is on$/)
  // A feature the crate does not have is never on: a mistyped name would make "lacks" true for ever, so it is held
  // to the features the crate declares, an optional dependency among them.
  refuses(set, rule({ lacks: ['vendorred'] }), {}, /^binding 1\.0\.0: the rule for binding etc\/lib says no app is built with it, but its needs names the feature vendorred, which the crate does not declare$/)
  refuses(set, rule({ features: ['nativ'] }), { builds: on }, /but its needs names the feature nativ, which the crate does not declare/)
  assert.deepEqual(records(moved({ optional: ['cc'] }))[0].declared, ['cc', 'more', 'native', 'vendored'])
  assert.equal(n.account(records(moved({ optional: ['cc'] })), rule({ lacks: ['cc'] }))[0].nested![0].built, false)

  // A condition this does not check is not a condition: a mistyped name, an empty list, a value of the wrong kind.
  const says = 'the rule for binding etc/lib says no app is built with it, so '
  const unread = (needs: unknown, message: string) => assert.throws(() => n.account(records(set), rule(needs), { builds: on }), (e: Error) => { assert.equal(e.message, `${says}${message}`); return true })
  unread({ feature: ['native'] }, 'its needs names feature, which is not a condition this checks (features, lacks, target, absent)')
  unread({ features: [] }, 'its needs.features must be a list of feature names')
  unread({ features: 'native' }, 'its needs.features must be a list of feature names')
  unread({ lacks: [''] }, 'its needs.lacks must be a list of feature names')
  unread({ target: '' }, 'its needs.target must be the one platform the crate is taken for, as cargo writes it')
  unread({ target: ['cfg(windows)'] }, 'its needs.target must be the one platform the crate is taken for, as cargo writes it')
  unread({ absent: 'yes' }, 'its needs.absent must be true')
  unread({ absent: false }, 'its needs.absent must be true')
  unread({ lacks: [1] }, 'its needs.lacks must be a list of feature names')
  unread({ script: true }, 'its needs names script, which is not a condition this checks (features, lacks, target, absent)')
  unread(['native'], 'it must name what makes it so (needs)')
  unread(undefined, 'it must name what makes it so (needs)')
})

test('a licence that is on offer and not taken stays out only beside the ones that are; where two rules reach a file, the closer one decides', () => {
  const set: Spec[] = [{ name: 'binding', declared: ['gpl'], files: { 'LICENSE.txt': 'the binding\'s', 'etc/lib/LICENSE.txt': 'any one of three', 'etc/lib/LICENSE-bsd.txt': 'the BSD one', 'etc/lib/LICENSE-orig.txt': 'the original one', 'etc/lib/LICENSE-gpl3.txt': 'a licence the gate refuses' } }]
  const folder = { crate: 'binding', under: 'etc/lib', covers: 'the library' }
  const one = { crate: 'binding', under: 'etc/lib/LICENSE-gpl3.txt', covers: 'one of its three licences', taken: false, why: 'Another is taken.', instead: ['etc/lib/LICENSE-bsd.txt', 'etc/lib/LICENSE-orig.txt'] }
  for (const rules of [[folder, one], [one, folder]]) {
    const [binding]: Rec[] = n.account(records(set), rules)
    assert.deepEqual(binding.files.map((f) => f.name), ['LICENSE.txt', 'etc/lib/LICENSE-bsd.txt', 'etc/lib/LICENSE-orig.txt', 'etc/lib/LICENSE.txt'], 'whatever order the rules come in')
    assert.deepEqual(binding.nested!.map((g_) => [g_.names, g_.built, g_.taken, g_.why]).sort(), [[['etc/lib/LICENSE-bsd.txt', 'etc/lib/LICENSE-orig.txt', 'etc/lib/LICENSE.txt'], true, true, null], [['etc/lib/LICENSE-gpl3.txt'], true, false, 'Another is taken.']])
    const text: string = n.notices([binding], { mit: MIT })
    assert.match(text, /^ {2}etc\/lib\/LICENSE-gpl3\.txt\n {4}covers: one of its three licences\n {4}text: {3}not reproduced, because it is a licence this product does not take\. Another is taken\.\n/m)
    assert.equal(text.includes('a licence the gate refuses'), false)
    assert.match(text, /^etc\/lib\/LICENSE-bsd\.txt of binding 1\.0\.0\n-{100}\n\nthe BSD one$/m)
  }
  // Each of them, not the first alone; and a rule that reproduces its text has no use for the word.
  refuses(set.map((c) => ({ ...c, files: Object.fromEntries(Object.entries(c.files!).filter(([name]) => name !== 'etc/lib/LICENSE-orig.txt')) })), [folder, one], {}, /names etc\/lib\/LICENSE-orig\.txt as a licence taken instead, and that file is not among the texts reproduced for the crate$/)
  refuses(set, [{ ...folder, instead: ['etc/lib/LICENSE-bsd.txt'] }, one], {}, /^the rule for binding etc\/lib reproduces its text, so it has no use for needs or instead/m)
  // The licences taken instead must be there to read: a name that is not a reproduced file of the crate is refused.
  refuses(set, [folder, { ...one, instead: ['etc/lib/LICENSE-mit.txt'] }], {}, /^binding 1\.0\.0: the rule for binding etc\/lib\/LICENSE-gpl3\.txt names etc\/lib\/LICENSE-mit\.txt as a licence taken instead, and that file is not among the texts reproduced for the crate$/)
  refuses(set, [{ ...folder, built: false, why: 'Not compiled.', needs: { lacks: ['c'] } }, one], {}, /names etc\/lib\/LICENSE-bsd\.txt as a licence taken instead, and that file is not among the texts reproduced/)
  for (const broken of [{ ...one, instead: undefined }, { ...one, instead: [] }, { ...one, why: undefined }]) refuses(set, [folder, broken], {}, /^the rule for binding etc\/lib\/LICENSE-gpl3\.txt says its licence is not the one taken, so it must say why and name the files of the licences that are \(instead\)$/)
  refuses(set, [folder, { ...one, built: false, needs: { lacks: ['c'] } }], {}, /^the rule for binding etc\/lib\/LICENSE-gpl3\.txt gives two reasons to leave its text out: one decides$/)
  // A closer rule that says "not built" takes its files out of the folder's rule, and the folder's still stand.
  const [split]: Rec[] = n.account(records(set), [folder, { crate: 'binding', under: 'etc/lib/LICENSE-gpl3.txt', covers: 'a part no app has', built: false, why: 'Off.', needs: { lacks: ['gpl'] } }])
  assert.deepEqual(split.files.map((f) => f.name), ['LICENSE.txt', 'etc/lib/LICENSE-bsd.txt', 'etc/lib/LICENSE-orig.txt', 'etc/lib/LICENSE.txt'])
})

test('a notice written inside a source file is found by its wording, and goes in as the excerpt a rule marks, or stays out for a reason', () => {
  const bsd = (who: string) => [`// Copyright (c) 2010 ${who}. All rights reserved.`, '// Redistribution and use in source and binary forms, with or without', '// modification, are permitted provided that the following conditions are met:', '//', '//    1. Redistributions of source code must retain the above copyright notice.', '//    2. Redistributions in binary', '//       form must reproduce the above copyright notice.', '//', '// THIS SOFTWARE IS PROVIDED "AS IS".']
  const queue = [...bsd('Some Author'), '', 'pub fn queue() {}', ''].join('\n')
  const set: Spec[] = [{ name: 'taker', files: { LICENSE: 'the crate\'s', 'src/queue.rs': queue, 'src/lib.rs': 'pub mod queue; // Redistributions are mentioned, the condition is not' } }]
  // The search: the wording, whatever comment marks and line breaks split it; a word of it alone is no find.
  const [found] = records(set)
  assert.deepEqual(found.sources.map((s) => [s.name, s.clauses]), [['src/queue.rs', ['BSD']]])
  assert.deepEqual(found.sources[0].lines, queue.split('\n'))
  assert.deepEqual(found.files.map((f) => f.name), ['LICENSE'], 'a notice file is read as a file, not searched')
  assert.equal(n.prose(' * Redistributions in binary\r\n * form must reproduce\n#   the above'), 'Redistributions in binary form must reproduce the above')
  const holds = (text: string) => n.clausesIn(Buffer.from(text))
  assert.deepEqual(holds('/* Permission is granted. The above copyright notice and this\n * permission notice (including the next paragraph) shall be included in all copies. */'), ['MIT'])
  assert.deepEqual(holds('# Permission to use is granted, provided that the above copyright notice\n# and this permission notice appear in all copies.'), ['ISC'])
  assert.deepEqual(holds('; Permission to use is granted, provided that this notice\n; is preserved.'), ['a notice to be preserved'])
  assert.deepEqual(holds('// under the terms of the GNU Lesser General Public License'), ['GPL'])
  assert.deepEqual(holds('// This Source Code Form is subject to the terms of the Mozilla Public\n// License, v. 2.0.'), ['MPL'])
  assert.deepEqual(holds('// SPDX-FileCopyrightText: 2020 Some One'), ['SPDX copyright'])
  assert.deepEqual(holds('Redistributions in binary form must reproduce; The above copyright notice and this permission notice shall be included'), ['BSD', 'MIT'])
  assert.deepEqual(holds('the General Public License of GNU; Permission; Mozilla; preserved'), [], 'the words of a wording, not the wording')
  assert.deepEqual(n.clausesIn(Buffer.concat([Buffer.from([0x7f, 0x45, 0x4c, 0x46, 0, 0]), Buffer.from('Redistributions in binary form must reproduce')])), [], 'a file with a zero byte near its start is not text')
  // "Near its start" is its first 8192 bytes: a zero byte further on does not hide a source file from the search.
  const wording = 'Redistributions in binary form must reproduce'
  assert.deepEqual(n.clausesIn(Buffer.concat([Buffer.from(wording), Buffer.alloc(8192, 0x20), Buffer.from([0])])), ['BSD'])
  assert.deepEqual(n.clausesIn(Buffer.concat([Buffer.alloc(8000, 0x20), Buffer.from([0]), Buffer.from(wording)])), [])
  // Every mark a comment's lines start with, and each of the GNU licences by its full name.
  for (const mark of ['//!', '///', '|', '>', '%', '--']) assert.deepEqual(holds(`${mark} Redistributions in binary\n${mark} form must reproduce the above`), ['BSD'], mark)
  for (const name of ['GNU Affero General Public License', 'GNU Library General Public License', 'GNU Lesser General Public License', 'GNU General Public License']) assert.deepEqual(holds(`// under the terms of the ${name}`), ['GPL'], name)
  // The files found come in the order of their names, whatever order the folder is listed in.
  assert.deepEqual(records([{ name: 'taker', files: { 'src/z.rs': queue, 'src/a.rs': queue } }])[0].sources.map((s) => s.name), ['src/a.rs', 'src/z.rs'])
  // A GNU licence by its short name, as an SPDX identifier or as people write it; the letters alone are no find.
  for (const short of ['// SPDX-License-Identifier: GPL-2.0-or-later', '/* LGPLv2.1 or later */', '# AGPL 3', '; under GPL v3', 'license = "MIT OR LGPL-2.1-or-later"']) assert.deepEqual(holds(short), ['a GNU licence by its short name'], short)
  assert.deepEqual(holds('// not compatible with the GPL; see GPL.txt'), [])
  // The W3C's licence asks for its notice on all copies in words of its own.
  assert.deepEqual(holds('// Permission to copy, modify, and distribute this work is hereby granted, provided that you include the following on\n// ALL copies of the work or portions thereof'), ['W3C'])
  // A copyright line with nothing but a licence's name beside it, in the forms met so far.
  const beside = 'a licence named beside a copyright'
  for (const line of ['// MIT licensed. Copyright (c) 2023 Some One and Another.', '// Copyright 2018-2023 the Some authors. All rights reserved. MIT license.', '/* Copyright 2010 Some Inc. All Rights Reserved.\n\n   Distributed under MIT license. */', '// Copyright (C) 2015 Some Company. All rights reserved.\n//\n// Licensed under the MIT License (the "License"); you may not use this file except in compliance', '// Based on the other crate licensed under the MIT license. Copyright (c) 2020 Some One', '// Copyright (c) 2019 Some One. BSD license.']) assert.deepEqual(holds(line), [beside], line)
  // The heading most Rust files carry offers a choice the crate's own licence files answer, and is no find.
  assert.deepEqual(holds('// Copyright 2015 The Some Project Developers. See the COPYRIGHT file.\n// Licensed under the Apache License, Version 2.0 <LICENSE-APACHE> or the MIT license <LICENSE-MIT>, at your\n// option.'), [])
  // Code kept in comments has its own comments: the marks are taken off however many stand at the line's start.
  assert.equal(n.prose('// // Redistributions in binary\n// // form must reproduce\n//! /// the above'), 'Redistributions in binary form must reproduce the above')
  assert.deepEqual(holds('// // The above copyright notice and this\n// // permission notice shall be included in all copies.'), ['MIT'])
  assert.deepEqual(n.CLAUSES.map((c: { id: string }) => c.id), ['BSD', 'MIT', 'ISC', 'a notice to be preserved', 'GPL', 'a GNU licence by its short name', 'MPL', 'SPDX copyright', 'W3C', beside])
  // The crate's own manifest declares its licence, which is listed and judged as such: naming one there is no find.
  // A manifest deeper in the package is another project's, and is searched like any file.
  const manifest = '[package]\nlicense = "MIT OR LGPL-2.1-or-later"\n'
  assert.deepEqual(records([{ name: 'own', files: { 'Cargo.toml': manifest, 'Cargo.toml.orig': manifest, 'vendor/other/Cargo.toml': manifest } }])[0].sources.map((s) => [s.name, s.clauses]), [['vendor/other/Cargo.toml', ['a GNU licence by its short name']]])
  // A crate under the Mozilla Public License says so at the head of its own files: its own licence, not a find.
  const header = '// This Source Code Form is subject to the terms of the Mozilla Public License, v. 2.0.\n'
  assert.deepEqual(records([{ name: 'own', licence: 'MPL-2.0', files: { 'src/lib.rs': header } }, { name: 'other', licence: 'MIT', files: { 'src/lib.rs': header } }]).map((c) => c.sources.map((s) => s.clauses)), [[['MPL']], []], 'in a crate under another licence it is one')

  // No rule: named, with what was found. A rule that marks where the notice runs: the excerpt, without its comment marks.
  refuses(set, [], {}, /^taker 1\.0\.0: src\/queue\.rs holds a notice inside it \(BSD\) which no rule of tools\/license\/policy\.json \(notices\.inSource\) accounts for: read it, then record what it covers, and where its notice runs or why no app is built with the file$/)
  const rule = { crate: 'taker', under: 'src/queue.rs', covers: 'a queue from another project', from: 'Copyright (c) 2010', to: 'PROVIDED "AS IS"' }
  const notice = (who: string) => `Copyright (c) 2010 ${who}. All rights reserved.\nRedistribution and use in source and binary forms, with or without\nmodification, are permitted provided that the following conditions are met:\n\n   1. Redistributions of source code must retain the above copyright notice.\n   2. Redistributions in binary\n      form must reproduce the above copyright notice.\n\nTHIS SOFTWARE IS PROVIDED "AS IS".`
  const [taker]: Rec[] = n.account(records(set), [], { inSource: [rule] })
  assert.deepEqual(taker.files, [{ name: 'LICENSE', text: 'the crate\'s' }, { name: 'src/queue.rs (the notice in it)', text: notice('Some Author') }])
  assert.deepEqual(taker.inside, [{ names: ['src/queue.rs'], covers: 'a queue from another project', built: true, why: null, licences: null }])
  const text: string = n.notices([taker], { mit: MIT })
  assert.match(text, /^6\. NOTICES WRITTEN INSIDE SOURCE FILES \(1\)$/m)
  assert.match(text, /^taker 1\.0\.0\n {2}src\/queue\.rs\n {4}covers: a queue from another project\n {4}text: {3}reproduced above\n$/m)
  assert.ok(text.includes(`\nsrc/queue.rs (the notice in it) of taker 1.0.0\n${'-'.repeat(100)}\n\n${notice('Some Author')}\n`))
  assert.match(text, /^4\. CRATES WITH NO LICENCE TEXT OF THEIR OWN \(0\)$/m, 'a notice from inside a file is not the crate\'s own licence text, and does not stand in for one')
  // The same kind of notice several times in one file: each that starts with the rule's words, a repeat only once.
  const many = (files: Record<string, string>, r: unknown = rule): Rec => n.account(records([{ name: 'taker', files: { LICENSE: 'the crate\'s', ...files } }]), [], { inSource: [r] })[0]
  const thrice = [...bsd('First Author'), 'fn a() {}', ...bsd('Second Author'), 'fn b() {}', ...bsd('First Author'), 'fn c() {}'].join('\n')
  assert.equal(many({ 'src/queue.rs': thrice }).files[1].text, `${notice('First Author')}\n\n${notice('Second Author')}`)
  // What is left of the file must hold no notice: a second one in other words is not passed over.
  const second = `${queue}\n/* Permission is hereby granted. The above copyright notice and this permission notice shall be included in all copies. */\n`
  says(() => many({ 'src/queue.rs': second }), /^taker 1\.0\.0: src\/queue\.rs holds a notice \(MIT\) outside what the rule for taker src\/queue\.rs reproduces: a file with two notices needs each accounted for$/)
  // ... wherever it stands: before the excerpt, or between two of them. A Mozilla header there is a find in a crate
  // under another licence, and the crate's own licence in one under the Mozilla Public License.
  const mit = '/* Permission is hereby granted. The above copyright notice and this permission notice shall be included in all copies. */'
  says(() => many({ 'src/queue.rs': `${mit}\n${queue}` }), /holds a notice \(MIT\) outside what the rule for taker src\/queue\.rs reproduces/)
  says(() => many({ 'src/queue.rs': [...bsd('First Author'), mit, ...bsd('Second Author')].join('\n') }), /holds a notice \(MIT\) outside/)
  const mozilla = '// This Source Code Form is subject to the terms of the Mozilla Public License, v. 2.0.'
  says(() => many({ 'src/queue.rs': `${mozilla}\n${queue}` }), /holds a notice \(MPL\) outside/)
  assert.equal(n.account(records([{ name: 'taker', licence: 'MPL-2.0', files: { LICENSE: 'the crate\'s', 'src/queue.rs': `${mozilla}\n${queue}` } }]), [], { inSource: [rule] })[0].files[1].text, notice('Some Author'))
  // An excerpt names whose notice it is: one cut after the copyright line is not the notice. (The word alone, as
  // the conditions use it, is no such line.)
  says(() => many({ 'src/queue.rs': queue }, { ...rule, from: 'Redistribution and use' }), /^taker 1\.0\.0: what the rule for taker src\/queue\.rs reproduces from src\/queue\.rs holds no copyright line: a notice names whose it is, so read where it starts again$/)
  // The marks of a comment are taken off the excerpt, whichever the file uses, and twice over where code kept in
  // comments has comments of its own.
  for (const mark of ['#', ';', '//!', '///', ' *', '// //']) assert.equal(many({ 'src/queue.rs': queue.replace(/^\/\//gm, mark) }).files[1].text, notice('Some Author'), mark)
  // The rule's words are the file's, or the file has changed since it was read.
  says(() => many({ 'src/queue.rs': queue }, { ...rule, from: 'Copyright (c) 2011' }), /^taker 1\.0\.0: src\/queue\.rs does not hold the words the rule for taker src\/queue\.rs gives for where its notice starts \("Copyright \(c\) 2011"\): read the file again$/)
  assert.throws(() => many({ 'src/queue.rs': queue }, { ...rule, to: 'IN THE SOFTWARE.' }), /gives for where its notice ends \("IN THE SOFTWARE\."\): read the file again$/)
  // A file read as UTF-8 that is not: what stands in for the bytes it could not read must not go out as a name.
  says(() => many({ 'src/queue.rs': queue.replace('Some Author', 'Some Auth\uFFFDr') }), /^taker 1\.0\.0: src\/queue\.rs is not UTF-8 where its notice stands: how it is read has to be decided before it is reproduced$/)
  // A rule that reproduces its notice rests on no condition, so one written beside it would never be checked.
  says(() => many({ 'src/queue.rs': queue }, { ...rule, needs: { fetures: ['std'] } }), /^the rule for taker src\/queue\.rs reproduces its notice, so it has no use for needs or why: say built is false, or take them out$/)
  says(() => many({ 'src/queue.rs': queue }, { ...rule, why: 'It is never compiled.' }), /reproduces its notice, so it has no use for needs or why/)
  // One rule for a folder, or for several places: each file under it is cut by the same words.
  const folder: Rec = many({ 'src/a/one.rs': queue, 'src/b/two.rs': queue.replace('Some Author', 'Another Author') }, { ...rule, under: ['src/a', 'src/b/two.rs'] })
  assert.deepEqual(folder.files.slice(1), [{ name: 'src/a/one.rs (the notice in it)', text: notice('Some Author') }, { name: 'src/b/two.rs (the notice in it)', text: notice('Another Author') }])
  assert.deepEqual(folder.inside![0].names, ['src/a/one.rs', 'src/b/two.rs'])

  // A rule says one thing of the notice, and says it whole.
  const broken = (r: unknown, message: RegExp) => says(() => many({ 'src/queue.rs': queue }, r), message)
  broken({ ...rule, spdx: true, licences: ['MIT'] }, /^the rule for taker src\/queue\.rs must say one thing of the notice inside the file: where it runs \(from, to\), that it is SPDX tags \(spdx\), or that no app is built with the file \(built: false\)$/)
  broken({ crate: 'taker', under: 'src/queue.rs', covers: 'a queue' }, /must say one thing of the notice inside the file/)
  broken({ ...rule, to: undefined }, /^the rule for taker src\/queue\.rs must give words of the line its notice starts at \(from\) and of the line it ends at \(to\)$/)
  broken({ ...rule, from: '' }, /must give words of the line its notice starts at \(from\) and of the line it ends at \(to\)$/)
  broken({ ...rule, to: '' }, /must give words of the line its notice starts at \(from\) and of the line it ends at \(to\)$/)
  broken({ crate: 'taker', under: 'src/queue.rs', covers: 'a queue', spdx: true }, /^the rule for taker src\/queue\.rs reproduces SPDX tags, so it must name the licences they may name \(licences\)$/)
  broken({ crate: 'taker', under: 'src/queue.rs', from: 'a', to: 'b' }, /must name a crate, a file or folder under it, and what that covers$/)
  says(() => n.account(records(set), [], { inSource: [rule, { ...rule, crate: 'gone' }] }), /^the rule for gone src\/queue\.rs covers no file of the lockfile's crates: take it out of tools\/license\/policy\.json \(notices\.inSource\)$/)
  // Records with a find in them are never printed unaccounted.
  assert.throws(() => n.notices(records(set), { mit: MIT }), /taker 1\.0\.0 ships files from inside its package that no rule has accounted for/)
})

test('copyright tags in a source file go in as the tags, under the licences a rule lists; a build script, a document and a folder no app is built with stay out, each for its reason', () => {
  const tagged = ['//     __ _____ _____ _____', '// SPDX-FileCopyrightText: 2013 - 2025 A Person <https://example.invalid>', '// SPDX-License-Identifier: MIT', '', 'namespace json {', '// SPDX-FileCopyrightText: 2009 Someone Else', '// SPDX-FileCopyrightText: 2013 - 2025 A Person <https://example.invalid>', '// SPDX-License-Identifier: MIT', '}', '/* SPDX-FileCopyrightText: 2013 - 2025 A Person <https://example.invalid> */', '/* SPDX-License-Identifier: MIT */', ''].join('\n')
  const one = (files: Record<string, string>, inSource: unknown[], more: Partial<Spec> = {}, nested: unknown[] = [], opts: With = {}): Rec => n.account(records([{ name: 'carrier', declared: ['native', 'vendored'], files: { LICENSE: 'the crate\'s', ...files }, ...more }]), nested, { inSource, ...opts })[0]
  const spdx = { crate: 'carrier', under: 'vendor/json', covers: 'a JSON library', spdx: true, licences: ['MIT'] }
  const json = one({ 'vendor/json/json.hpp': tagged }, [spdx])
  assert.deepEqual(json.files[1], { name: 'vendor/json/json.hpp (the notice in it)', text: 'SPDX-FileCopyrightText: 2013 - 2025 A Person <https://example.invalid>\nSPDX-License-Identifier: MIT\n\nSPDX-FileCopyrightText: 2009 Someone Else\nSPDX-FileCopyrightText: 2013 - 2025 A Person <https://example.invalid>\nSPDX-License-Identifier: MIT' }, 'each distinct group of tags once, the licence line with it')
  assert.deepEqual(json.inside, [{ names: ['vendor/json/json.hpp'], covers: 'a JSON library', built: true, why: null, licences: ['MIT'] }])
  const text: string = n.notices([json], { mit: MIT })
  assert.match(text, /^carrier 1\.0\.0\n {2}vendor\/json\/json\.hpp\n {4}covers: a JSON library\n {4}text: {3}its copyright tags are reproduced above\. They name the MIT licence, whose text follows\n {12}section 4\.\n$/m)
  assert.match(text, /^-{100}\nThe MIT License, for the source files of section 6 whose copyright tags name it\n-{100}\n\nPermission is hereby granted, free of charge/m, 'the licence the tags name is printed, though no crate is taken under it for want of a text')
  assert.equal(text.split('Permission is hereby granted').length - 1, 1)
  // A licence the rule does not list is a new reading; one whose text this cannot print is refused before it is promised.
  says(() => one({ 'vendor/json/json.hpp': tagged.replace('SPDX-License-Identifier: MIT */', 'SPDX-License-Identifier: Apache-2.0 */') }, [spdx]), /^carrier 1\.0\.0: vendor\/json\/json\.hpp names the licence Apache-2\.0 in an SPDX tag, which the rule for carrier vendor\/json does not list \(licences\): read what comes under it$/)
  // The identifier is read wherever it stands in its line: after code, inside a mark-up comment, in small letters.
  for (const line of ['int x; // SPDX-License-Identifier: Apache-2.0', '<!-- SPDX-License-Identifier: Apache-2.0 -->', '  spdx-license-identifier: Apache-2.0', 'static const char id[] = 1; /* SPDX-License-Identifier: Apache-2.0 */']) {
    says(() => one({ 'vendor/json/json.hpp': `${tagged}${line}\n` }, [spdx]), /^carrier 1\.0\.0: vendor\/json\/json\.hpp names the licence Apache-2\.0 in an SPDX tag, which the rule for carrier vendor\/json does not list \(licences\): read what comes under it$/)
  }
  // Tags that name no licence at all say nothing of the terms, so the rule's list would be taken on its word: refused.
  says(() => one({ 'vendor/json/json.hpp': '// SPDX-FileCopyrightText: 2013 A Person\nnamespace json {}\n' }, [spdx]), /^carrier 1\.0\.0: vendor\/json\/json\.hpp has SPDX tags and none names a licence, so the rule for carrier vendor\/json cannot say which licence they come under: read the file, and give where its notice runs \(from, to\) instead$/)
  // A rule that reproduces tags rests on no condition either.
  says(() => one({ 'vendor/json/json.hpp': tagged }, [{ ...spdx, needs: { prose: true } }]), /^the rule for carrier vendor\/json reproduces its notice, so it has no use for needs or why: say built is false, or take them out$/)
  // A group of tags on the last lines of a file with no newline after it is a group like any other.
  const last = one({ 'vendor/json/json.hpp': `${tagged}int a;\n// SPDX-FileCopyrightText: 2021 Another\n// SPDX-License-Identifier: MIT` }, [spdx])
  assert.ok(last.files[1].text.endsWith('\n\nSPDX-FileCopyrightText: 2021 Another\nSPDX-License-Identifier: MIT'))
  says(() => one({ 'vendor/json/json.hpp': `${tagged}int a;\n// SPDX-FileCopyrightText: 2021 Another\n// SPDX-License-Identifier: GPL-3.0-only` }, [spdx]), /names the licence GPL-3\.0-only in an SPDX tag/)
  const bsdTags = one({ 'vendor/json/json.hpp': tagged.replace(/Identifier: MIT/g, 'Identifier: BSD-3-Clause') }, [{ ...spdx, licences: ['BSD-3-Clause'] }])
  says(() => n.notices([bsdTags], { mit: MIT }), /^a source file's SPDX tags name the licence BSD-3-Clause: where its text comes from has to be decided before the tags are reproduced$/)
  // A notice in other words beside the tags is not covered by them.
  assert.throws(() => one({ 'vendor/json/json.hpp': `${tagged}// Redistributions in binary form must reproduce the above copyright notice.\n` }, [spdx]), /holds a notice \(BSD\) outside what the rule for carrier vendor\/json reproduces/)

  // The build script: cargo runs it on the machine that builds, and none of it is in the app. Only the file cargo
  // names as the build script passes for one.
  const gpl = '// This program is free software: you can redistribute it under the terms of the GNU General Public License.\nfn main() {}\n'
  const script = { crate: 'carrier', under: 'build.rs', covers: 'the build script', built: false, why: 'It runs on the build machine.', needs: { script: true } }
  const built = one({ 'build.rs': gpl }, [script], { script: 'build.rs' })
  assert.deepEqual([built.script, built.files.length, built.inside], ['build.rs', 1, [{ names: ['build.rs'], covers: 'the build script', built: false, why: 'It runs on the build machine.', licences: null }]])
  assert.match(n.notices([built], { mit: MIT }), /^ {2}build\.rs\n {4}covers: the build script\n {4}text: {3}not reproduced, because no app is built with it\. It runs on the build machine\.\n/m)
  // (A crate cargo names no build script for has none, whatever a file is called.)
  says(() => one({ 'build.rs': gpl }, [script]), /^carrier 1\.0\.0: the rule for carrier build\.rs says no app is built with it, but build\.rs is not its build script$/)
  assert.throws(() => one({ 'src/main.rs': gpl, 'build.rs': 'fn main() {}' }, [{ ...script, under: 'src/main.rs' }], { script: 'build.rs' }), /but src\/main\.rs is not its build script$/)
  // Every file the rule covers must be it, not one of them.
  says(() => one({ 'build.rs': gpl, 'src/gpl.rs': gpl }, [{ ...script, under: ['build.rs', 'src/gpl.rs'] }], { script: 'build.rs' }), /^carrier 1\.0\.0: the rule for carrier build\.rs, src\/gpl\.rs says no app is built with it, but src\/gpl\.rs is not its build script$/)
  // A document: a licence quoted in it is a quotation. Only a file named as one passes.
  const quoted = 'The program prints:\n\n    The above copyright notice and this permission notice shall be included in all copies.\n'
  const doc = { crate: 'carrier', under: 'examples', covers: 'sample output', built: false, why: 'It is a document.', needs: { prose: true } }
  assert.equal(one({ 'examples/out/README.md': quoted }, [doc]).inside![0].built, false)
  assert.throws(() => one({ 'examples/out/README.md': quoted, 'examples/out/main.c': `/* ${quoted} */` }, [doc]), /but examples\/out\/main\.c is not a document$/)
  for (const name of ['README.md', 'NOTES.markdown', 'out.txt', 'index.rst', 'guide.adoc']) assert.match(name, n.PROSE)
  for (const name of ['main.c', 'lib.rs', 'README', 'page.html', 'txt.rs']) assert.doesNotMatch(name, n.PROSE)
  // A condition of the other kinds serves here too, judged the same way.
  const cond = { crate: 'carrier', under: 'etc', covers: 'the C source', built: false, why: 'Not compiled.', needs: { features: ['native'] } }
  assert.equal(one({ 'etc/hid.c': gpl }, [cond], {}, [], { builds: builtIn({ 'carrier 1.0.0': [[...WIN_X64, ['native']]] }) }).inside![0].built, false)
  assert.throws(() => one({ 'etc/hid.c': gpl }, [cond], {}, [], { builds: builtIn({ 'carrier 1.0.0': [[...WIN_X64, []]] }) }), /but its feature native is off in the windows-x64 build/)
  says(() => one({ 'etc/hid.c': gpl }, [{ ...cond, needs: { tests: true } }]), /^the rule for carrier etc says no app is built with it, so its needs names tests, which is not a condition this checks \(features, lacks, target, absent, script, prose\)$/)

  // A folder that a rule of section 5 says no app is built with takes its source files with it: counted, not listed.
  const vendored = [{ crate: 'carrier', under: 'vendor/c', covers: 'a library in C', built: false, why: 'The system\'s is linked.', needs: { lacks: ['vendored'] } }]
  const under = one({ 'vendor/c/COPYING': 'the library\'s terms', 'vendor/c/a.c': gpl, 'vendor/c/deep/b.c': gpl }, [], {}, vendored)
  assert.deepEqual(under.inside, [{ names: ['vendor/c/a.c', 'vendor/c/deep/b.c'], covers: null, built: false, why: null, folder: 'vendor/c', licences: null }])
  const listed: string = n.notices([under], { mit: MIT })
  assert.match(listed, /^6\. NOTICES WRITTEN INSIDE SOURCE FILES \(2\)$/m)
  assert.match(listed, /^carrier 1\.0\.0\n {2}2 files under vendor\/c\n {4}text: {3}not reproduced, because no app is built with that folder: section 5 says why\.\n$/m)
  // The folder's rule is tried for the crate even where no licence file brings it up: another version of the crate
  // can carry the folder's source without its COPYING, and "no app is built with it" must still be so there.
  const bare = one({ 'vendor/c/a.c': gpl }, [], {}, vendored)
  assert.deepEqual([bare.nested, bare.inside], [[], [{ names: ['vendor/c/a.c'], covers: null, built: false, why: null, folder: 'vendor/c', licences: null }]], 'and the rule counts as one that covers a file')
  says(() => one({ 'vendor/c/a.c': gpl }, [], { features: ['vendored'] }, vendored), /^carrier 1\.0\.0: the rule for carrier vendor\/c says no app is built with it, but its feature vendored is on$/)
  // (With the licence file there the conditions are tried once, not twice.)
  assert.throws(() => one({ 'vendor/c/COPYING': 'the library\'s terms', 'vendor/c/a.c': gpl }, [], { features: ['vendored'] }, vendored), (e: Error) => e.message.split('\n').length === 1)
  // It is the "not built" that carries over: under a folder whose licence file is reproduced, a find still needs its rule.
  says(() => one({ 'vendor/c/COPYING': 'the library\'s terms', 'vendor/c/a.c': gpl }, [], {}, [{ crate: 'carrier', under: 'vendor/c', covers: 'a library in C' }]), /^carrier 1\.0\.0: vendor\/c\/a\.c holds a notice inside it \(GPL\) which no rule of tools\/license\/policy\.json \(notices\.inSource\) accounts for/)
  // The closest rule above a file decides: inside a folder that is not built, a part whose licence is reproduced is
  // built, and a find there needs its own rule.
  says(() => one({ 'vendor/c/COPYING': 'the library\'s terms', 'vendor/c/used/LICENSE': 'the terms of a part that is used', 'vendor/c/used/a.c': gpl }, [], {}, [...vendored, { crate: 'carrier', under: 'vendor/c/used', covers: 'a part that is used' }]), /^carrier 1\.0\.0: vendor\/c\/used\/a\.c holds a notice inside it \(GPL\) which no rule/)
  // And a rule of its own for a file there decides before the folder does.
  const own = one({ 'vendor/c/COPYING': 'the library\'s terms', 'vendor/c/a.c': gpl, 'vendor/c/b.c': gpl }, [{ crate: 'carrier', under: 'vendor/c/b.c', covers: 'one file of it', built: false, why: 'Its own reason.', needs: { lacks: ['vendored'] } }], {}, vendored)
  assert.deepEqual(own.inside!.map((g_) => [g_.names, g_.folder ?? null, g_.why]), [[['vendor/c/b.c'], null, 'Its own reason.'], [['vendor/c/a.c'], 'vendor/c', null]])
})

test('a file that is already built goes in only under a rule: what it is, whether an app is built with it, and the terms of somebody else\'s work read for those very bytes', () => {
  const set: Spec[] = [{ name: 'loader', files: { LICENSE: 'the crate\'s', 'x64/Loader.lib': 'the loader, for x64', 'arm64/Loader.lib': 'the loader, for arm64', 'tests/fixture.dll': 'a test library', 'src/lib.rs': 'code' } }]
  const [raw] = records(set)
  const sha = Object.fromEntries(raw.binaries.map((b) => [b.name, b.sha256]))
  assert.deepEqual(Object.keys(sha), ['arm64/Loader.lib', 'tests/fixture.dll', 'x64/Loader.lib'], 'by their names: a library, an object, a program')
  for (const hash of Object.values(sha)) assert.match(hash, /^[0-9a-f]{64}$/)
  assert.notEqual(sha['x64/Loader.lib'], sha['arm64/Loader.lib'])
  for (const name of ['a.lib', 'b.DLL', 'libc.so', 'libc.dylib', 'x.o', 'x.obj', 'tool.exe', 'mod.wasm', 'libx.rlib', 'libx.a']) assert.match(name, n.PREBUILT)
  for (const name of ['a.rs', 'lib', 'so.txt', 'x.object', 'exe.md', 'a.c']) assert.doesNotMatch(name, n.PREBUILT)
  // And by how its bytes begin, whatever it is called: a versioned library, a Java archive, a program with no extension.
  const begins = (...head: number[]) => n.builtBytes(Buffer.concat([Buffer.from(head), Buffer.alloc(600, 1)]))
  for (const head of [[0x7f, 0x45, 0x4c, 0x46], [0x00, 0x61, 0x73, 0x6d], [0x50, 0x4b, 0x03, 0x04], [0xfe, 0xed, 0xfa, 0xce], [0xfe, 0xed, 0xfa, 0xcf], [0xce, 0xfa, 0xed, 0xfe], [0xcf, 0xfa, 0xed, 0xfe], [0xca, 0xfe, 0xba, 0xbe], [...Buffer.from('!<arch>\n')], [...Buffer.from('dex\n035')]]) assert.equal(begins(...head), true, head.map((b) => b.toString(16)).join(' '))
  assert.equal(n.builtBytes(Buffer.concat([Buffer.from('MZ'), Buffer.alloc(100, 0x20), Buffer.from([0]), Buffer.alloc(500, 0x20)])), true, 'a Windows program: MZ, and a zero byte early on')
  for (const words of ['MZ is how a Windows program begins, and this is a sentence about it.', 'PK is not enough', '//! ELF files begin with 0x7f', '', 'dex']) assert.equal(n.builtBytes(Buffer.from(words)), false, words)
  const [named] = records([{ name: 'odd', files: { 'lib/libc.so.6': '\x7fELF\x02\x01\x01', 'java/classes.jar': 'PK\x03\x04\x14', 'bin/tool': '\x7fELF\x02', 'bin/tool.sh': '#!/bin/sh\n# Redistributions in binary form must reproduce\n' } }])
  assert.deepEqual([named.binaries.map((b) => b.name), named.sources.map((s) => s.name)], [['bin/tool', 'java/classes.jar', 'lib/libc.so.6'], ['bin/tool.sh']], 'a built file is listed for a rule and not searched; a script is text')

  const tests = { crate: 'loader', under: 'tests', covers: 'a library its tests load', built: false, why: 'Tests are not built for a dependant.', needs: { tests: true } }
  const terms = { 'notices/carried/sdk/LICENSE.txt': 'Copyright (C) The Loader\'s Makers.\r\n\r\nRedistribution is permitted.\r\n', 'notices/carried/sdk/NOTICE.txt': 'What the loader is built from.\n' }
  const read_: string[] = []
  const text = (path: string) => { read_.push(path); return terms[path as keyof typeof terms] }
  const libs = { crate: 'loader', under: ['arm64', 'x64'], covers: 'the loader its makers publish', texts: Object.keys(terms), from: 'the makers\' own package 1.2.3 (https://example.invalid/sdk/1.2.3)', sha256: { 'arm64/Loader.lib': sha['arm64/Loader.lib'], 'x64/Loader.lib': sha['x64/Loader.lib'] } }
  // No rule: named, one line for the crate however many files.
  refuses(set, [], {}, /^loader 1\.0\.0 carries 3 files \(arm64\/Loader\.lib the first\), already built, which no rule of tools\/license\/policy\.json \(notices\.binaries\) accounts for: find out what it is and under which terms it comes, then record it$/)
  refuses(set, [], { binaries: [libs], text }, /^loader 1\.0\.0 carries tests\/fixture\.dll, already built, which no rule/)

  read_.length = 0
  const [loader]: Rec[] = n.account(records(set), [], { binaries: [tests, libs], text })
  assert.deepEqual(loader.carried, [
    { under: ['arm64', 'x64'], count: 2, covers: 'the loader its makers publish', built: true, why: null, from: 'the makers\' own package 1.2.3 (https://example.invalid/sdk/1.2.3)', texts: [{ name: 'LICENSE.txt', text: 'Copyright (C) The Loader\'s Makers.\n\nRedistribution is permitted.' }, { name: 'NOTICE.txt', text: 'What the loader is built from.' }] },
    { under: ['tests'], count: 1, covers: 'a library its tests load', built: false, why: 'Tests are not built for a dependant.', from: null, texts: [] },
  ])
  assert.deepEqual(read_, Object.keys(terms), 'the committed copies, by the paths the rule gives')
  assert.deepEqual(loader.files.map((f) => f.name), ['LICENSE'], 'the terms are printed in their own section, not among the crates\' texts')
  const out: string = n.notices([loader], { mit: MIT })
  assert.match(out, /^7\. FILES THAT ARE ALREADY BUILT \(3\)$/m)
  assert.match(out, /^loader 1\.0\.0\n {2}2 files under arm64, x64\n {4}covers: the loader its makers publish\n {4}terms: {2}reproduced below, from the makers' own package 1\.2\.3 \(https:\/\/example\.invalid\/sdk\/1\.2\.3\)\n {2}1 file under tests\n {4}covers: a library its tests load\n {4}use: {4}none: no app is built with it\. Tests are not built for a dependant\.\n\n-{100}\nLICENSE\.txt, for what loader 1\.0\.0 carries, from the makers' own package 1\.2\.3\n\(https:\/\/example\.invalid\/sdk\/1\.2\.3\)\n-{100}\n\nCopyright \(C\) The Loader's Makers\.\n\nRedistribution is permitted\.\n\n-{100}\nNOTICE\.txt, for what loader 1\.0\.0 carries, from the makers' own package 1\.2\.3\n\(https:\/\/example\.invalid\/sdk\/1\.2\.3\)\n-{100}\n\nWhat the loader is built from\.\n$/m)
  // A rule with no terms records what the files were found to be, and prints no more than that. It is bound to
  // those very bytes all the same: what was read is the file, and another file under the rule is another reading.
  const small = { crate: 'loader', under: ['arm64', 'x64'], covers: 'a small library of the crate\'s own', sha256: libs.sha256 }
  const plain: Rec[] = n.account(records(set), [], { binaries: [tests, small] })
  refuses(set, [], { binaries: [tests, { ...small, sha256: undefined }] }, /^the rule for loader arm64, x64 records what a built file is, so it must give the hash of each file it was read for \(sha256\): another file is another reading$/)
  refuses(set.map((c) => ({ ...c, files: { ...c.files, 'x64/Loader.lib': 'not what was read' } })), [], { binaries: [tests, small] }, /^loader 1\.0\.0: x64\/Loader\.lib is not the file the rule for loader arm64, x64 was written for/)
  assert.deepEqual(plain[0].carried![0], { under: ['arm64', 'x64'], count: 2, covers: 'a small library of the crate\'s own', built: true, why: null, from: null, texts: [] })
  assert.doesNotMatch(n.notices(plain, { mit: MIT }), /terms: {2}reproduced below/)

  // The terms were read for those very bytes: another file under the rule, or a hash for a file that is gone, is another reading.
  const other = set.map((c) => ({ ...c, files: { ...c.files, 'x64/Loader.lib': 'a newer loader' } }))
  refuses(other, [], { binaries: [tests, libs], text }, /^loader 1\.0\.0: x64\/Loader\.lib is not the file the rule for loader arm64, x64 was written for \(its SHA-256 is [0-9a-f]{64}\): read the terms of what the package carries now, then record them$/)
  const added = set.map((c) => ({ ...c, files: { ...c.files, 'x64/LoaderStatic.lib': 'one more' } }))
  refuses(added, [], { binaries: [tests, libs], text }, /^loader 1\.0\.0: x64\/LoaderStatic\.lib is not the file the rule for loader arm64, x64 was written for/)
  refuses(set, [], { binaries: [tests, { ...libs, sha256: { ...libs.sha256, 'x86/Loader.lib': 'f'.repeat(64) } }], text }, /^loader 1\.0\.0: the rule for loader arm64, x64 gives a hash for x86\/Loader\.lib, which the package does not carry$/)
  // A rule that gives terms gives them whole, and they can be read.
  for (const cut of [{ ...libs, from: undefined }, { ...libs, sha256: undefined }, { ...libs, texts: [] }]) refuses(set, [], { binaries: [tests, cut], text }, /^the rule for loader arm64, x64 gives the terms of what it covers, so it must name their committed copies \(texts\), where they were read \(from\) and the hash of each file they were read for \(sha256\)$/)
  for (const cut of [{ ...libs, sha256: null }, { ...libs, from: '' }]) refuses(set, [], { binaries: [tests, cut], text }, /gives the terms of what it covers, so it must name their committed copies \(texts\), where they were read \(from\) and the hash of each file they were read for \(sha256\)$/)
  refuses(set, [], { binaries: [tests, { ...small, covers: undefined }] }, /^the rule for loader arm64, x64 must name a crate, a file or folder under it, and what that covers$/)
  // A committed copy with nothing in it is not the terms that were read.
  refuses(set, [], { binaries: [tests, libs], text: (path: string) => (path.endsWith('NOTICE.txt') ? ' \r\n' : terms[path as keyof typeof terms]) }, /^the rule for loader arm64, x64 names notices\/carried\/sdk\/NOTICE\.txt, which holds no text: the terms it was read for are not there$/)
  refuses(set, [], { binaries: [tests, libs] }, /^the rule for loader arm64, x64 names committed texts, and nothing was given to read them with$/)
  refuses(set, [], { binaries: [tests, { ...libs, built: false, why: 'x', needs: { absent: true } }], text }, /^the rule for loader arm64, x64 says no app is built with it and gives its terms: one decides$/)
  refuses(set, [], { binaries: [tests, { crate: 'loader', under: ['arm64', 'x64'], covers: 'x', needs: { absent: true }, sha256: libs.sha256 }] }, /^the rule for loader arm64, x64 names needs without saying that no app is built with it \(built: false\)$/)
  // "No app is built with it": where the file lies, or cargo's answer for each app's build.
  refuses(set, [], { binaries: [{ ...tests, under: ['tests', 'arm64', 'x64'] }] }, /^loader 1\.0\.0: the rule for loader tests, arm64, x64 says no app is built with it, but arm64\/Loader\.lib is not among the package's own tests, examples or benchmarks\n.*but x64\/Loader\.lib is not among the package's own tests, examples or benchmarks$/)
  for (const where of ['src/tests/lib/x.a', 'testsuite/x.a', 'examples-extra/x.wasm']) refuses([{ name: 'loader', files: { [where]: 'x' } }], [], { binaries: [{ ...tests, under: where.slice(0, where.lastIndexOf('/')) }] }, /is not among the package's own tests, examples or benchmarks$/)
  // A folder's files are counted, each of them, at any depth.
  const three: Rec[] = n.account(records([{ name: 'loader', files: { 'tests/a.dll': 'a', 'tests/b.dll': 'b', 'tests/deep/c.o': 'c' } }]), [], { binaries: [tests] })
  assert.equal(three[0].carried![0].count, 3)
  assert.match(n.notices(three, { mit: MIT }), /^7\. FILES THAT ARE ALREADY BUILT \(3\)\n-{100}\n[^]*^ {2}3 files under tests$/m)
  for (const where of ['examples/a.wasm', 'benches/b.o']) assert.equal(n.account(records([{ name: 'loader', files: { [where]: 'x' } }]), [], { binaries: [{ ...tests, under: where.split('/')[0] }] })[0].carried![0].built, false)
  const absent = { crate: 'loader', under: ['arm64', 'x64'], covers: 'import libraries for another toolchain', built: false, why: 'No app takes the crate.', needs: { absent: true } }
  assert.equal(n.account(records(set), [], { binaries: [tests, absent], builds: builtIn({}) })[0].carried![0].built, false)
  refuses(set, [], { binaries: [tests, absent], builds: builtIn({ 'loader 1.0.0': [[...WIN_ARM, []]] }) }, /^loader 1\.0\.0: the rule for loader arm64, x64 says no app is built with it, but the windows-arm64 build takes it \(aarch64-pc-windows-msvc\)$/)
  refuses(set, [], { binaries: [tests, { ...absent, needs: { prose: true } }] }, /so its needs names prose, which is not a condition this checks \(features, lacks, target, absent, tests\)$/)
  refuses(set, [], { binaries: [tests, libs, { ...tests, crate: 'gone' }], text }, /^the rule for gone tests covers no file of the lockfile's crates: take it out of tools\/license\/policy\.json \(notices\.binaries\)$/)
  assert.throws(() => n.notices(records(set), { mit: MIT }), /loader 1\.0\.0 ships files from inside its package that no rule has accounted for/)
})

test('what each app is built with is cargo\'s own answer for its platform: one question for each Rust target of each build', () => {
  const asked: string[][] = []
  const tree = ['crimson-noir-app v1.0.0 (/repo/src-tauri)|native-runner', 'alpha v1.2.3|alloc,std', 'beta v0.4.0|', 'alpha v1.2.3|alloc,std (*)', 'alpha v1.2.3|std', 'derive v2.0.0 (proc-macro)|default', 'beta v0.4.0| (*)', ''].join('\n')
  const run = (cmd: string, args: string[]) => { asked.push([cmd, ...args]); return { status: 0, stdout: tree, stderr: '' } }
  const builds = n.builtWith(run)
  const triples: string[] = n.BUILDS.flatMap((b: { triples: string[] }) => b.triples)
  assert.equal(asked.length, triples.length)
  assert.deepEqual(asked.map((a) => a[8]), triples, 'each target of each build, in order')
  const manifest = join(ROOT, n.WORKSPACE, 'Cargo.toml')
  assert.deepEqual(asked[0], ['cargo', 'tree', '--locked', '--manifest-path', manifest, '--edges', 'normal,build', '--target', 'x86_64-pc-windows-msvc', '--prefix', 'none', '--format', '{p}|{f}', '--features', 'tauri/custom-protocol', '--color', 'never'], 'the lockfile as it stands; what is compiled into the app and what builds it, not its tests; with the feature the Tauri command line adds to every build; unpainted, whatever CARGO_TERM_COLOR says')
  assert.deepEqual(asked.find((a) => a[8] === 'x86_64-unknown-linux-gnu')!.slice(13), ['--features', 'native-runner,tauri/custom-protocol', '--color', 'never'], 'with the features that app is built with, and the command line\'s after them')
  assert.deepEqual(asked.filter((a) => a[14].startsWith('native-runner,')).map((a) => a[8]), ['x86_64-unknown-linux-gnu', 'aarch64-unknown-linux-gnu', 'aarch64-apple-darwin', 'x86_64-apple-darwin'])
  // The feature is the one the command line the builds run pushes onto cargo: its name is in that program, and the
  // two it could add for a choice of TLS are not, so nothing else comes in behind the workflow's back.
  assert.deepEqual(n.CLI_FEATURES, ['tauri/custom-protocol'])
  const cli = readdirSync(join(ROOT, 'node_modules/@tauri-apps')).filter((d) => d.startsWith('cli-')).flatMap((d) => readdirSync(join(ROOT, 'node_modules/@tauri-apps', d)).filter((f) => f.endsWith('.node')).map((f) => join(ROOT, 'node_modules/@tauri-apps', d, f)))
  assert.ok(cli.length > 0, 'the command line\'s own program for this machine is installed (npm ci)')
  for (const file of cli) {
    const program = readFileSync(file).toString('latin1')
    assert.ok(program.includes('tauri/custom-protocol'), `${file}: the feature it adds`)
    for (const other of ['tauri/native-tls', 'tauri/rustls-tls']) assert.equal(program.includes(other), false, `${file}: ${other}`)
  }
  // Each time a crate is compiled in a build, with the features it has that time; a repeat cargo marks is not one.
  assert.deepEqual(builds.get('alpha 1.2.3').slice(0, 2), [{ build: 'windows-x64', triple: 'x86_64-pc-windows-msvc', features: ['alloc', 'std'] }, { build: 'windows-x64', triple: 'x86_64-pc-windows-msvc', features: ['std'] }])
  assert.equal(builds.get('alpha 1.2.3').length, 2 * triples.length)
  assert.deepEqual(builds.get('beta 0.4.0')[0], { build: 'windows-x64', triple: 'x86_64-pc-windows-msvc', features: [] })
  assert.equal(builds.get('beta 0.4.0').length, triples.length)
  assert.deepEqual(builds.get('derive 2.0.0')[0].features, ['default'], 'a crate cargo labels (a path, a proc-macro) is read by its name and version')
  assert.deepEqual(builds.get('crimson-noir-app 1.0.0')[0].features, ['native-runner'])
  assert.deepEqual(builds.get('alpha 1.2.3').filter((b: { build: string }) => b.build === 'macos-universal').map((b: { triple: string }) => b.triple), ['aarch64-apple-darwin', 'aarch64-apple-darwin', 'x86_64-apple-darwin', 'x86_64-apple-darwin'], 'a build for two processors is asked about each')
  // A crate one platform's build takes and another's does not.
  const perTarget = (_cmd: string, args: string[]) => ({ status: 0, stdout: args[7].includes('windows') ? 'app v1.0.0|\nwin-only v1.0.0|a\n' : 'app v1.0.0|\n', stderr: '' })
  assert.deepEqual(n.builtWith(perTarget).get('win-only 1.0.0').map((b: { build: string }) => b.build), ['windows-x64', 'windows-arm64'])
  assert.deepEqual(n.builtWith(perTarget, [{ id: 'only', triples: ['riscv64gc-unknown-linux-gnu'], features: ['a', 'b'] }]).get('app 1.0.0'), [{ build: 'only', triple: 'riscv64gc-unknown-linux-gnu', features: [] }])
  // cargo not answering, or answering in a form this does not read, is never an empty answer.
  says(() => n.builtWith(() => ({ status: 101, stdout: '', stderr: 'error: failed to load\nCaused by: the lock file needs to be updated but --locked was passed\n' })), /^cargo tree for windows-x64 \(x86_64-pc-windows-msvc\) failed: error: failed to load \| Caused by: the lock file needs to be updated but --locked was passed$/)
  says(() => n.builtWith(() => ({ error: new Error('spawn cargo ENOENT'), status: null, stdout: '', stderr: '' })), /^cargo tree for windows-x64 \(x86_64-pc-windows-msvc\) failed: spawn cargo ENOENT$/)
  says(() => n.builtWith(() => ({ status: 0, stdout: 'alpha v1.2.3|std\n├── beta v0.4.0\n', stderr: '' })), /^cargo tree for windows-x64 \(x86_64-pc-windows-msvc\) printed a line this does not read: ├── beta v0\.4\.0$/)
  says(() => n.builtWith(() => ({ status: 0, stdout: '\n', stderr: '' })), /^cargo tree for windows-x64 \(x86_64-pc-windows-msvc\) named no crate$/)
  // What CI met first: the workflows set CARGO_TERM_COLOR=always, and cargo paints the mark of a repeat. A painted
  // line is still not read as something else; cargo is told not to paint (the flag above).
  says(() => n.builtWith(() => ({ status: 0, stdout: 'alpha v1.2.3|std\nalpha v1.2.3|std \u001b[33m\u001b[2m(*)\u001b[39m\u001b[22m\n', stderr: '' })), /^cargo tree for windows-x64 \(x86_64-pc-windows-msvc\) printed a line this does not read: alpha v1\.2\.3\|std .\[33m.\[2m\(\*\)/)
})

test('the file: one copy of a text many crates share, under each name it is shipped as; the same file whatever order cargo answers in', () => {
  const shared = mitOf('The Shared Authors')
  const set: Spec[] = [
    { name: 'b', files: { 'LICENSE-MIT': shared, 'LICENSE-APACHE': 'Apache text' }, licence: 'MIT OR Apache-2.0' },
    { name: 'a', files: { LICENSE: shared } },
    { name: 'c', files: { 'LICENSE-MIT': `${shared}\r\n` }, licence: 'MIT OR Apache-2.0' },
  ]
  const text: string = n.notices(records(set), { mit: MIT })
  assert.equal(text, n.notices(records([...set].reverse()), { mit: MIT }), 'the same records, the same file')
  assert.ok(text.startsWith(`${n.TITLE}\n\n`) && text.endsWith('\n') && !text.endsWith('\n\n'))
  assert.match(text, /^1\. THE CRATES \(3\)$/m)
  assert.match(text, /^a 1\.0\.0 \| MIT \| https:\/\/crates\.io\/crates\/a\/1\.0\.0\nb 1\.0\.0 \| MIT OR Apache-2\.0 \| https:\/\/crates\.io\/crates\/b\/1\.0\.0\nc 1\.0\.0 \| /m)
  assert.match(text, /^3\. THE TEXTS THE CRATES SHIP \(2 distinct\)$/m)
  assert.equal(text.split('The Shared Authors').length - 1, 1, 'three crates, one copy')
  assert.match(text, /^Text 1 of 2\nLICENSE of a 1\.0\.0\nLICENSE-MIT of b 1\.0\.0, c 1\.0\.0\n-{100}\n\nMIT License\n\nCopyright \(c\) The Shared Authors\n/m)
  assert.match(text, /^Text 2 of 2\nLICENSE-APACHE of b 1\.0\.0\n-{100}\n\nApache text$/m)
  assert.match(text, /^None of the crates is under the Mozilla Public License\.$/m)
  assert.match(text, /^4\. CRATES WITH NO LICENCE TEXT OF THEIR OWN \(0\)\n-{100}\n\nEvery crate ships a text\.\n$/m)
  for (const line of text.split('\n').filter((l) => !/^https?:|\| https:/.test(l) && !l.includes('The Shared Authors'))) assert.ok(line.length <= 100, `no line of the tool's own is wider than 100: ${line}`)
  // Many crates under one text: the list folds, each later line indented.
  const many = Array.from({ length: 30 }, (_, i) => ({ name: `shared-crate-${String(i).padStart(2, '0')}`, files: { LICENSE: shared } }))
  const folded: string = n.notices(records(many), { mit: MIT })
  const head = folded.slice(folded.indexOf('Text 1 of 1\n'), folded.indexOf('\n\nMIT License'))
  assert.ok(head.split('\n').length > 5 && head.split('\n').slice(1, -1).every((l) => l.length <= 100))
  assert.match(head, /^LICENSE of shared-crate-00 1\.0\.0, .+,\n {2}shared-crate-\d\d 1\.0\.0,/m)
})

test('a crate that ships no text is listed with its authors and the licence taken; MIT is printed once, any other is the text a crate of that very licence ships, of its own repository first', () => {
  const mpl = 'Mozilla Public License Version 2.0\n==================================\n...'
  const set: Spec[] = [
    { name: 'bare-mit', licence: 'Zlib OR Apache-2.0 OR MIT', authors: ['Ann <ann@example.invalid>', 'Bo'], repository: 'https://example.invalid/bare' },
    { name: 'bare-anon', licence: 'MIT' },
    { name: 'bare-mpl', licence: 'MPL-2.0', authors: ['The Project'], repository: 'https://example.invalid/css' },
    { name: 'bare-bsd', licence: 'BSD-3-Clause', repository: 'https://example.invalid/alloc' },
    { name: 'donor-css', licence: 'MPL-2.0', files: { LICENSE: mpl }, repository: 'https://example.invalid/other' },
    { name: 'donor-bsd-elsewhere', licence: 'BSD-3-Clause', files: { LICENSE: 'BSD of someone else' }, repository: 'https://example.invalid/elsewhere' },
    { name: 'donor-bsd-sibling', licence: 'BSD-3-Clause', files: { 'LICENSE.txt': 'BSD of the same project' }, repository: 'https://example.invalid/alloc' },
    // Of the same repository and first by name, so it would stand in if a crate that offers a choice could.
    { name: 'a-choice-crate', licence: 'BSD-3-Clause OR MIT', files: { LICENSE: 'a choice is not that very licence' }, repository: 'https://example.invalid/alloc' },
    // Files that are reproduced and are not a licence's text: the crate is still without one of its own.
    { name: 'bare-authors', licence: 'BSD-3-Clause', authors: ['Di'], files: { AUTHORS: 'Di and friends', 'COPYRIGHT-OTHER.txt': 'see the licence files', 'LICENSE.spdx': 'SPDXVersion: SPDX-2.1' }, repository: 'https://example.invalid/none' },
    { name: 'bare-inside', licence: 'MIT', files: { 'vendor/c/LICENSE': 'the terms of what it carries' } },
  ]
  const accounted: Rec[] = n.account(records(set), [{ crate: 'bare-inside', under: 'vendor/c', covers: 'a library in C' }])
  const text: string = n.notices(accounted, { mit: MIT })
  assert.match(text, /^4\. CRATES WITH NO LICENCE TEXT OF THEIR OWN \(6\)$/m)
  assert.match(text, /^bare-authors 1\.0\.0\n {2}declared: BSD-3-Clause\n {2}taken: {4}BSD-3-Clause\n {2}authors: {2}Di\n {2}project: {2}https:\/\/example\.invalid\/none\n {2}text: {5}BSD-3-Clause, as donor-bsd-elsewhere 1\.0\.0 ships it above \(LICENSE\)\n$/m, 'a list of authors, a copyright file and an SPDX record are not the licence')
  assert.match(text, /^AUTHORS of bare-authors 1\.0\.0\n-{100}\n\nDi and friends$/m, 'and what it does ship is still reproduced')
  assert.match(text, /^bare-inside 1\.0\.0\n {2}declared: MIT\n {2}taken: {4}MIT\n/m, 'the terms of something a package carries are not the crate\'s own')
  assert.match(text, /^bare-mit 1\.0\.0\n {2}declared: Zlib OR Apache-2\.0 OR MIT\n {2}taken: {4}MIT\n {2}authors: {2}Ann <ann@example\.invalid>, Bo\n {2}project: {2}https:\/\/example\.invalid\/bare\n {2}notice: {3}Copyright \(c\) Ann <ann@example\.invalid>, Bo\n$/m)
  assert.match(text, /^bare-anon 1\.0\.0\n {2}declared: MIT\n {2}taken: {4}MIT\n {2}authors: {2}the authors of bare-anon\n {2}notice: {3}Copyright \(c\) the authors of bare-anon\n$/m)
  assert.match(text, /^bare-mpl 1\.0\.0\n {2}declared: MPL-2\.0\n {2}taken: {4}MPL-2\.0\n {2}authors: {2}The Project\n {2}project: {2}https:\/\/example\.invalid\/css\n {2}text: {5}MPL-2\.0, as donor-css 1\.0\.0 ships it above \(LICENSE\)\n$/m)
  assert.match(text, /^bare-bsd 1\.0\.0\n(?: {2}.*\n)* {2}text: {5}BSD-3-Clause, as donor-bsd-sibling 1\.0\.0 ships it above \(LICENSE\.txt\)\n$/m, 'the crate of its own repository, not the first by name')
  assert.equal(text.split('Permission is hereby granted').length - 1, 1, 'the MIT License once, after the list')
  assert.ok(text.slice(0, text.indexOf('\n5. FILES FROM INSIDE A PACKAGE')).replace(/\n-{100}\s*$/, '').trimEnd().endsWith(MIT), 'and it closes the section')
  // The MPL crates, shipping a text or not, are in the source section.
  assert.match(text, /^bare-mpl 1\.0\.0\n {2}package: https:\/\/crates\.io\/api\/v1\/crates\/bare-mpl\/1\.0\.0\/download\n {2}page: {4}https:\/\/crates\.io\/crates\/bare-mpl\/1\.0\.0\n {2}project: https:\/\/example\.invalid\/css\ndonor-css 1\.0\.0\n {2}package: /m)
  // What has no answer is refused, not guessed.
  assert.throws(() => n.notices(records([{ name: 'lonely', licence: 'MPL-2.0' }]), { mit: MIT }), /lonely 1\.0\.0 ships no licence text and is taken under MPL-2\.0, and no crate whose only licence is MPL-2\.0 ships one to stand in/)
  assert.throws(() => n.notices(records([{ name: 'silent', licence: null }]), { mit: MIT }), /silent 1\.0\.0 declares no licence/)
  assert.throws(() => n.notices(records([{ name: 'closed', licence: 'GPL-3.0-only' }]), { mit: MIT }), /no licence it offers has a place/)
  // The file a manifest names is the crate's own text, whatever it is called.
  assert.match(n.notices(records([{ name: 'odd', files: { 'TERMS.txt': 'terms' }, licenseFile: 'TERMS.txt' }]), { mit: MIT }), /^4\. CRATES WITH NO LICENCE TEXT OF THEIR OWN \(0\)$/m)
  // Under several licences at once with fewer licence files than licences: looked at, not passed over.
  const two = { name: 'two', licence: 'MIT AND BSD-3-Clause', files: { 'LICENSE-MIT': mitOf('Two') } }
  says(() => n.notices(records([two]), { mit: MIT }), /^two 1\.0\.0 is under MIT AND BSD-3-Clause, which asks for several licences at once and names 2, and it ships 1 licence file: if that file holds every text it asks for, name the crate in tools\/license\/policy\.json \(notices\.combined\); if not, a text is missing$/)
  assert.match(n.notices(records([two]), { mit: MIT, combined: ['two'] }), /^two 1\.0\.0 \| MIT AND BSD-3-Clause \| /m)
  assert.match(n.notices(records([{ ...two, files: { 'LICENSE-MIT': mitOf('Two'), 'LICENSE-BSD': 'bsd' } }]), { mit: MIT }), /^3\. THE TEXTS THE CRATES SHIP \(2 distinct\)$/m)
  // Every licence the expression names is counted, the alternatives of an OR beside the AND too: with a file for each
  // side of the OR and none for the licence the AND asks for, the count would otherwise be met and the text missed.
  const choice = { name: 'choice', licence: '(MIT OR Apache-2.0) AND Unicode-3.0' }
  says(() => n.notices(records([{ ...choice, files: { 'LICENSE-MIT': mitOf('C'), 'LICENSE-APACHE': 'apache' } }]), { mit: MIT }), /^choice 1\.0\.0 is under \(MIT OR Apache-2\.0\) AND Unicode-3\.0, which asks for several licences at once and names 3, and it ships 2 licence files: if those files hold every text it asks for, name the crate/)
  assert.match(n.notices(records([{ ...choice, files: { 'LICENSE-MIT': mitOf('C'), 'LICENSE-APACHE': 'apache', 'LICENSE-UNICODE': 'unicode' } }]), { mit: MIT }), /^3\. THE TEXTS THE CRATES SHIP \(3 distinct\)$/m)
  assert.match(n.notices(records([{ ...choice, files: { 'LICENSE-MIT': mitOf('C'), 'LICENSE-UNICODE': 'unicode' } }]), { mit: MIT, combined: ['choice'] }), /^1\. THE CRATES \(1\)$/m, 'the policy records that the two files were read and hold every text it asks for')
  // An expression with no AND asks for one licence, however many it offers: one file is enough.
  assert.match(n.notices(records([{ name: 'offer', licence: 'MIT OR Apache-2.0 OR Zlib', files: { LICENSE: mitOf('O') } }]), { mit: MIT }), /^1\. THE CRATES \(1\)$/m)
  assert.deepEqual(n.licencesOf('MIT'), { ids: ['MIT'], several: false })
  assert.deepEqual(n.licencesOf('MIT OR Apache-2.0 OR MIT'), { ids: ['MIT', 'Apache-2.0'], several: false }, 'each licence once')
  assert.deepEqual(n.licencesOf('(MIT OR Apache-2.0) AND Unicode-3.0'), { ids: ['MIT', 'Apache-2.0', 'Unicode-3.0'], several: true })
  assert.deepEqual(n.licencesOf('Zlib OR (MIT AND Apache-2.0)'), { ids: ['Zlib', 'MIT', 'Apache-2.0'], several: true }, 'an AND anywhere in it')
  assert.deepEqual(n.licencesOf('Apache-2.0 WITH LLVM-exception OR MIT'), { ids: ['Apache-2.0', 'MIT'], several: false }, 'an exception is not another licence')
})

test('the MIT License is printed for other crates only while it is, word for word, the text crates themselves ship', () => {
  const ten = records(Array.from({ length: 10 }, (_, i) => ({ name: `m${i}`, files: { 'LICENSE-MIT': mitOf(`author ${i}`).replace(/\n/g, '\r\n').replace(/ of /g, '\n  of ') } })))
  assert.deepEqual(n.mitProblems(ten, MIT), [], 'ten copies, whatever their line breaks')
  assert.match(n.mitProblems(ten.slice(1), MIT)[0], /word for word in the texts of 9 crates; at least 10 were expected/)
  assert.match(n.mitProblems(ten, MIT.replace('free of charge', 'free of all charge'))[0], /in the texts of 0 crates/)
  assert.deepEqual(n.mitProblems(ten, MIT, 3), [])
})

// ---------------------------------------------------------------------------------------------------------------
// The standard library

/** A page laid out as the toolchain's COPYRIGHT-library.html is, with `texts` licence texts in it. */
const stdHtml = (texts = 12, more = '') => `<!DOCTYPE html>
<html>
<head><meta charset="UTF-8"><title>Copyright notices for The Rust Standard Library</title></head>
<body>
<h1>Copyright notices for The Rust Standard Library</h1>
<p>This file describes the copyright and licensing information for the Rust
Standard Library, including its dependencies. See <a href="https://example.invalid/rust">the project</a> &amp; <a href="#in-tree-files">what follows</a>.</p>
<h2>Table of Contents</h2>
<ul>
    <li><a href="#in-tree-files">In-tree files</a></li>
    <li><a href="#out-of-tree-dependencies">Out-of-tree dependencies</a></li>
</ul>
<h2 id="in-tree-files">In-tree files</h2>
<p>The following licenses cover the in-tree source files that were used in this release:</p>
<h3>\u{1F4C1} <code>library/core</code></h3>
<p><strong>File/Directory:</strong> <code>library/core</code></p>
<p><strong>License:</strong> Apache-2.0 OR MIT</p>
<p><strong>Copyright:</strong> The Rust Project Developers &copy; 2010 &#169; &#xA9; &lt;see AUTHORS&gt;</p>
<h2 id="out-of-tree-dependencies">Out-of-tree dependencies</h2>
${Array.from({ length: texts }, (_, i) => `<h3>\u{1F4E6} dep${i}-1.0.${i}</h3>
<p><b>URL:</b> <a href="https://crates.io/crates/dep${i}/1.0.${i}">https://crates.io/crates/dep${i}/1.0.${i}</a></p>
<p><b>Authors:</b> Someone &lt;someone@example.invalid&gt;</p>
<details><summary><code>LICENSE-APACHE</code></summary>
<pre>

                              Apache License   \t
   a line that is kept as it stands, however wide it is: ${'wide '.repeat(30)}&lt;end&gt;
        indented, for dep${i}

</pre>
</details>`).join('\n')}
${more}
</body>
</html>
`

test('the standard library\'s notices are the toolchain\'s own page as plain text: its words whole, each licence text as it stands, links written out', () => {
  const text: string = n.stdText(stdHtml())
  const lines = text.split('\n')
  assert.equal(lines[0], 'COPYRIGHT NOTICES FOR THE RUST STANDARD LIBRARY', 'the page\'s heading; its <title> is no part of the text')
  assert.match(text, /^This file describes the copyright and licensing information for the Rust Standard Library, including\nits dependencies\. See the project \(https:\/\/example\.invalid\/rust\) & what follows\.$/m, 'a paragraph folded at 100; a link out is written with its address, a link into the page is its words')
  assert.doesNotMatch(text, /Table of Contents|^- /im, 'the table of contents is the one thing left out')
  assert.match(text, /^IN-TREE FILES\n\nThe following licenses cover the in-tree source files that were used in this release:\n\nlibrary\/core\n\nFile\/Directory: library\/core\n\nLicense: Apache-2\.0 OR MIT\n\nCopyright: The Rust Project Developers © 2010 © © <see AUTHORS>\n\nOUT-OF-TREE DEPENDENCIES\n\ndep0-1\.0\.0\n\nURL: https:\/\/crates\.io\/crates\/dep0\/1\.0\.0\n\nAuthors: Someone <someone@example\.invalid>\n\nLICENSE-APACHE:\n\n {30}Apache License\n {3}a line that is kept as it stands, however wide it is: (?:wide ){30}<end>\n {8}indented, for dep0\n\ndep1-1\.0\.1\n/m)
  assert.equal([...text.matchAll(/^ {30}Apache License$/gm)].length, 12, 'every licence text')
  assert.ok(lines.filter((l) => !l.includes('wide wide')).every((l) => l.length <= 100) && !/[ \t]$/m.test(text) && !text.includes('\r') && !/\n{3}/.test(text))
  assert.doesNotMatch(text, /<\/?(?:p|pre|details|summary|code|b|strong|h[1-6]|a|ul|li|body|html)\b|&(?:amp|lt|gt|copy|#\d+|#x[0-9a-f]+);/i, 'no tag and no character reference is left; what a reference stood for is')
  assert.equal(n.stdText(stdHtml().replace(/\n/g, '\r\n')), text, 'whatever the page\'s line ends')
  // Another file in its place, a page cut short, or a reference this does not read, is not printed as the notices.
  assert.throws(() => n.stdText(stdHtml(9)), /share\/doc\/rust\/COPYRIGHT-library\.html does not read as the Rust standard library's copyright notices \(9 licence texts in it\)/)
  assert.throws(() => n.stdText('<html><body><h1>Copyright notices for The Rust Compiler</h1></body></html>'), /does not read as the Rust standard library's copyright notices \(0 licence texts in it\)/)
  assert.throws(() => n.stdText(stdHtml().replace(/Rust\s+Standard Library/g, 'Rust Compiler')), /does not read as/)
  assert.throws(() => n.stdText(stdHtml(12, '<p>Jos&eacute;</p>')), /the standard library's notices use the character reference &eacute;, which this does not read/)
  assert.throws(() => n.stdText(stdHtml(12, '<p></p>')), /holds the character this tool marks a licence text's place with/)

  // The toolchain is asked which rustc it is and where it lives, and the page is read from below that.
  const asked: string[][] = []
  const rustc = (answers: Record<string, { status: number; stdout?: string; stderr?: string }>) => (cmd: string, args: string[]) => { asked.push([cmd, ...args]); return { stdout: '', stderr: '', ...answers[args.join(' ')] } }
  const good = { '--version': { status: 0, stdout: 'rustc 1.97.0 (0123456789 2026-08-06)\n' }, '--print sysroot': { status: 0, stdout: '/toolchains/1.97.0-host\n' } }
  const read_: string[] = []
  const fs = { list: () => [], read: (path: string) => { read_.push(path); return stdHtml() } }
  assert.deepEqual(n.stdNotices(rustc(good), fs), { version: '1.97.0', text })
  assert.deepEqual(asked, [['rustc', '--version'], ['rustc', '--print', 'sysroot']])
  assert.deepEqual(read_, [join('/toolchains/1.97.0-host', n.STD_FILE)])
  assert.equal(n.STD_FILE, 'share/doc/rust/COPYRIGHT-library.html')
  assert.throws(() => n.stdNotices(rustc({ ...good, '--version': { status: 1, stderr: 'no default toolchain\n' } }), fs), /rustc --version failed: no default toolchain/)
  assert.throws(() => n.stdNotices(rustc({ ...good, '--version': { status: 0, stdout: 'cargo 1.97.0' } }), fs), /rustc --version did not name a version/)
  assert.throws(() => n.stdNotices(rustc({ ...good, '--print sysroot': { status: 1, stderr: 'broken' } }), fs), /rustc --print sysroot failed: broken/)
  const gone = { list: () => [], read: () => { throw Object.assign(new Error('no such file'), { code: 'ENOENT' }) } }
  assert.throws(() => n.stdNotices(rustc(good), gone), /the Rust toolchain's share\/doc\/rust\/COPYRIGHT-library\.html could not be read \(ENOENT\): rustc 1\.97\.0 should ship it with its rustc component/)

  // In the file it is the last section, under the rustc it came with.
  const withStd: string = n.notices(records([{ name: 'plain', files: { LICENSE: 'plain' } }]), { mit: MIT, std: { version: '1.97.0', text } })
  assert.ok(withStd.endsWith(`${text}\n`))
  assert.match(withStd, /^-{100}\n8\. THE RUST STANDARD LIBRARY \(rustc 1\.97\.0\)\n-{100}\n\nEvery app is also built with the Rust standard library and the crates that library is itself built/m)
  assert.deepEqual([...withStd.matchAll(/^-{100}\n(\d)\. [A-Z][A-Z ]+[A-Z](?: \([^)\n]*\))?(?: \d\.\d)?\n-{100}$/gm)].map((m) => Number(m[1])), [1, 2, 3, 4, 5, 6, 7, 8], 'eight sections, in order')
  assert.match(withStd, /^These notices are about the crates and the Rust standard library alone\./m)
  const without: string = n.notices(records([{ name: 'plain', files: { LICENSE: 'plain' } }]), { mit: MIT })
  assert.doesNotMatch(without, /THE RUST STANDARD LIBRARY/)
  assert.match(without, /^These notices are about the crates alone\./m)
})

// ---------------------------------------------------------------------------------------------------------------
// A built file

/**
 * A zip archive of the entries given, each stored or deflated, as an .apk or an .ipa is laid out. An entry may carry
 * an extra field in its local header (`extra`, as zipalign pads an .apk) and another in the directory
 * (`centralExtra`), or leave its sizes to a record after its bytes (`descriptor`, as a streamed archive does); the
 * archive may end with a comment.
 */
function zip(entries: { name: string; data: Buffer; store?: boolean; extra?: Buffer; centralExtra?: Buffer; descriptor?: boolean }[], comment = ''): Buffer {
  const locals: Buffer[] = []
  const central: Buffer[] = []
  let at = 0
  for (const e of entries) {
    const name = Buffer.from(e.name)
    const body = e.store ? e.data : deflateRawSync(e.data)
    const extra = e.extra ?? Buffer.alloc(0)
    const centralExtra = e.centralExtra ?? Buffer.alloc(0)
    const flags = e.descriptor ? 8 : 0
    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(flags, 6); local.writeUInt16LE(e.store ? 0 : 8, 8)
    if (!e.descriptor) { local.writeUInt32LE(body.length, 18); local.writeUInt32LE(e.data.length, 22) }
    local.writeUInt16LE(name.length, 26); local.writeUInt16LE(extra.length, 28)
    const after = Buffer.alloc(e.descriptor ? 16 : 0)
    if (e.descriptor) { after.writeUInt32LE(0x08074b50, 0); after.writeUInt32LE(body.length, 8); after.writeUInt32LE(e.data.length, 12) }
    const head = Buffer.alloc(46)
    head.writeUInt32LE(0x02014b50, 0); head.writeUInt16LE(20, 4); head.writeUInt16LE(20, 6); head.writeUInt16LE(flags, 8); head.writeUInt16LE(e.store ? 0 : 8, 10)
    head.writeUInt32LE(body.length, 20); head.writeUInt32LE(e.data.length, 24); head.writeUInt16LE(name.length, 28); head.writeUInt16LE(centralExtra.length, 30); head.writeUInt32LE(at, 42)
    locals.push(local, name, extra, body, after)
    central.push(head, name, centralExtra)
    at += 30 + name.length + extra.length + body.length + after.length
  }
  const dir = Buffer.concat(central)
  const note = Buffer.from(comment)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10); end.writeUInt32LE(dir.length, 12); end.writeUInt32LE(at, 16); end.writeUInt16LE(note.length, 20)
  return Buffer.concat([...locals, dir, end, note])
}

test('a built file holds the notices when they are inside it whole: a text file, a binary, or an entry of a zip archive, stored or deflated', () => {
  const text = 'THE NOTICES\nline two\n'.repeat(200)
  const noise = (len: number, seed: number) => Buffer.from(Array.from({ length: len }, (_, i) => (i * 31 + seed) % 251))
  const binary = Buffer.concat([noise(5000, 1), Buffer.from(text), noise(700, 2)])
  assert.deepEqual(n.carries(Buffer.from(text), text), [''])
  assert.deepEqual(n.carries(binary, text), [''], 'a program with the text compiled in')
  assert.deepEqual(n.carries(noise(9000, 3), text), [])
  assert.deepEqual(n.carries(Buffer.from(text.slice(0, -1)), text), [], 'all but its last byte is not the notices')
  const apk = zip([
    { name: 'classes.dex', data: noise(300, 4) },
    { name: 'lib/arm64-v8a/libcrimson_noir_app_lib.so', data: binary },
    { name: 'assets/licenses/RUST-CRATES.txt', data: Buffer.from(text), store: true },
    { name: 'assets/other.txt', data: Buffer.from(text.replace('line two', 'line 2')) },
  ])
  assert.deepEqual(n.zipEntries(apk).map((e: { name: string; method: number; size: number }) => [e.name, e.method, e.size]), [['classes.dex', 8, 300], ['lib/arm64-v8a/libcrimson_noir_app_lib.so', 8, binary.length], ['assets/licenses/RUST-CRATES.txt', 0, text.length], ['assets/other.txt', 8, text.length - 2]])
  // An archive names the entries that hold the notices, stored or deflated, and never passes as a plain file.
  assert.deepEqual(n.carries(apk, text), ['lib/arm64-v8a/libcrimson_noir_app_lib.so', 'assets/licenses/RUST-CRATES.txt'])
  assert.deepEqual(n.zipRead(apk, n.zipEntries(apk)[2]), Buffer.from(text), 'a stored entry is read as it stands')
  assert.deepEqual(n.zipRead(apk, n.zipEntries(apk)[1]), binary)
  // As real packages are laid out: padding in a local header, a field in the directory, sizes after the bytes, and a
  // comment at the archive's end.
  const laid = zip([
    { name: 'padded.so', data: binary, store: true, extra: Buffer.alloc(37, 0) },
    { name: 'stream.txt', data: Buffer.from(text), descriptor: true, centralExtra: Buffer.from([0x55, 0x54, 5, 0, 1, 0, 0, 0, 0]) },
    { name: 'other.bin', data: noise(4000, 8), centralExtra: Buffer.alloc(12, 1), extra: Buffer.alloc(4, 2) },
  ], 'signed by nobody')
  assert.deepEqual(n.zipEntries(laid).map((e: { name: string }) => e.name), ['padded.so', 'stream.txt', 'other.bin'])
  assert.deepEqual(n.zipRead(laid, n.zipEntries(laid)[0]), binary)
  assert.deepEqual(n.zipRead(laid, n.zipEntries(laid)[1]), Buffer.from(text), 'its sizes are the directory\'s, not the zeroes of its local header')
  assert.deepEqual(n.carries(laid, text), ['padded.so', 'stream.txt'])
  // A directory that points at bytes which are not an entry: not read.
  const lost = Buffer.from(laid)
  lost.writeUInt32LE(0, n.zipEntries(laid)[1].header)
  assert.equal(n.zipRead(lost, n.zipEntries(lost)[1]), null, 'no local header where the directory says')
  assert.deepEqual(n.carries(lost, text), ['padded.so'])
  const deflated = zip([{ name: 'classes.dex', data: noise(300, 4) }, { name: 'Payload/App.app/App', data: binary }, { name: 'Payload/App.app/licenses/RUST-CRATES.txt', data: Buffer.from(text) }])
  assert.deepEqual(n.carries(deflated, text), ['Payload/App.app/App', 'Payload/App.app/licenses/RUST-CRATES.txt'], 'each entry that holds them is named')
  assert.deepEqual(n.carries(zip([{ name: 'a', data: noise(9000, 5) }, { name: 'b', data: Buffer.from(text.slice(0, 100)) }]), text), [])
  // Bytes that are not a zip this reads, or a damaged one, hold nothing; nothing throws.
  assert.equal(n.zipEntries(noise(100, 6)), null)
  assert.equal(n.zipEntries(deflated.subarray(0, deflated.length - 30)), null, 'no end record')
  // Damage that takes the first entry's bytes and the second's own header: neither is read, neither is named, the
  // third still is.
  const broken = Buffer.from(deflated)
  broken.fill(0xff, 60, 400)
  assert.equal(n.zipRead(broken, n.zipEntries(broken)[0]), null, 'bytes that do not inflate')
  assert.equal(n.zipRead(broken, n.zipEntries(broken)[1]), null, 'no local header where the directory says')
  assert.deepEqual(n.carries(broken, text), ['Payload/App.app/licenses/RUST-CRATES.txt'])
  const only = zip([{ name: 'licenses/RUST-CRATES.txt', data: Buffer.from(text) }])
  only.fill(0xff, 30 + 'licenses/RUST-CRATES.txt'.length, 30 + 'licenses/RUST-CRATES.txt'.length + 8)
  assert.deepEqual(n.carries(only, text), [], 'an entry that does not inflate is not a pass')
  // A method this does not read (anything but stored and deflated) is not a pass either.
  const odd = zip([{ name: 'a', data: Buffer.from(text) }])
  odd.writeUInt16LE(93, odd.length - 22 - 47 + 10)
  assert.equal(n.zipEntries(odd)[0].method, 93)
  assert.deepEqual(n.carries(odd, text), [])
})

// ---------------------------------------------------------------------------------------------------------------
// The command line

test('the command line: --write writes what the registry and the toolchain give, --check passes on it, names the first line that differs and refuses another rustc; cargo failing is neither', () => {
  const root = mkdtempSync(join(tmpdir(), 'crate-notices-'))
  try {
    const set: Spec[] = [
      ...Array.from({ length: 10 }, (_, i) => ({ name: `mit-${i}`, files: { 'LICENSE-MIT': mitOf(`the authors of mit-${i}`) } })),
      { name: 'bare', licence: 'MIT OR Apache-2.0', authors: ['Cy'] },
      { name: 'carrier', features: ['system'], files: { LICENSE: mitOf('the authors of carrier'), 'vendor/c/COPYING': 'the terms of a library in C' } },
    ]
    const policy = { nested: [{ crate: 'carrier', under: 'vendor/c', covers: 'a library in C', built: false, why: 'The system\'s copy is linked.', needs: { features: ['system'] } }], combined: [] }
    // The tool's world: cargo's two answers (the crates of the lockfile; for each app's build, the crates it takes and
    // their features there, here the same for every build), a rustc with its page below its sysroot, the registry's
    // folders, and the files committed under the repository's root (`committed`).
    const world = (crates: Spec[], rustc = '1.97.0', committed: Record<string, string> = {}) => {
      const { metadata, fs } = registry(crates)
      const asked: string[][] = []
      const tree = crates.map((c) => `${c.name} v${c.version ?? '1.0.0'}|${(c.features ?? []).join(',')}`).join('\n')
      const run = (cmd: string, args: string[]) => {
        asked.push([cmd, ...args])
        if (cmd === 'cargo') return { status: 0, stdout: args[0] === 'tree' ? `${tree}\n` : JSON.stringify(metadata), stderr: '' }
        return { status: 0, stdout: args[0] === '--version' ? `rustc ${rustc} (0123456789 2026-08-06)\n` : '/sysroot\n', stderr: '' }
      }
      const std = join('/sysroot', n.STD_FILE)
      const kept = new Map(Object.entries(committed).map(([file, text]) => [join(root, file), text]))
      return { metadata, asked, run, fs: { list: fs.list, read: (path: string) => (path === std ? stdHtml() : kept.get(path) ?? fs.read(path)) } }
    }
    const w = world(set)
    const run = (argv: string[], over: Record<string, unknown> = {}) => { const lines: string[] = []; const code = n.main(argv, { run: w.run, log: (l: string) => lines.push(l), fs: w.fs, root, policy, ...over }); return { code, lines } }

    const missing = run(['--check'])
    assert.equal(missing.code, 1)
    assert.match(missing.lines[0], /^crate-notices: src-tauri\/notices\/RUST-CRATES\.txt is missing: node tools\/license\/notices\.mjs --write$/)
    const wrote = run(['--write'])
    assert.equal(wrote.code, 0)
    assert.match(wrote.lines[0], /^crate-notices: 12 crates and the standard library of rustc 1\.97\.0, \d+ bytes written to src-tauri\/notices\/RUST-CRATES\.txt$/)
    const file = join(root, n.NOTICES_FILE)
    const written = readFileSync(file, 'utf8')
    assert.equal(written, n.notices(n.account(n.crateRecords(w.metadata, w.fs), policy.nested, { builds: n.builtWith(w.run) }), { mit: MIT, std: { version: '1.97.0', text: n.stdText(stdHtml()) } }))
    assert.equal(wrote.lines[0], `crate-notices: 12 crates and the standard library of rustc 1.97.0, ${Buffer.byteLength(written)} bytes written to src-tauri/notices/RUST-CRATES.txt`)
    assert.match(written, /^carrier 1\.0\.0\n {2}vendor\/c\/COPYING\n {4}covers: a library in C\n {4}text: {3}not reproduced, because no app is built with it\. The system's copy is linked\.\n$/m, 'the policy\'s rules are applied')
    assert.equal(written.includes('the terms of a library in C'), false)
    assert.match(written, /^8\. THE RUST STANDARD LIBRARY \(rustc 1\.97\.0\)$/m)
    const cargo = w.asked.find((a) => a[0] === 'cargo')!
    assert.deepEqual(cargo.slice(0, 6), ['cargo', 'metadata', '--locked', '--all-features', '--format-version', '1'], 'every feature on, so the crates are the lockfile\'s')
    assert.equal(cargo[7], join(ROOT, n.WORKSPACE, 'Cargo.toml'))
    // And each app's own build is asked about, once for each of its Rust targets, on every run.
    const trees = w.asked.filter((a) => a[0] === 'cargo' && a[1] === 'tree')
    assert.deepEqual(trees.slice(0, 8).map((a) => a[8]), n.BUILDS.flatMap((b: { triples: string[] }) => b.triples))
    assert.equal(trees.length % 8, 0)
    const same = run(['--check'])
    assert.equal(same.code, 0)
    assert.equal(same.lines[0], `crate-notices: 12 crates and the standard library of rustc 1.97.0, ${Buffer.byteLength(written)} bytes, as the registry and the toolchain give them`)

    writeFileSync(file, written.replace('Copyright (c) the authors of mit-3', 'Copyright (c) someone else'))
    const differs = run(['--check'])
    assert.equal(differs.code, 1)
    assert.match(differs.lines[0], /^crate-notices: src-tauri\/notices\/RUST-CRATES\.txt is not what the registry and the toolchain give \(line \d+: the committed file has "Copyright \(c\) someone else", a fresh one has "Copyright \(c\) the authors of mit-3"\): node tools\/license\/notices\.mjs --write, and read the diff$/)
    assert.equal(readFileSync(file, 'utf8').includes('someone else'), true, '--check writes nothing')
    writeFileSync(file, written)

    // Another rustc on this machine: its standard library's notices are not the ones the apps are built with, so
    // the answer is the toolchain, not a rewrite; and nothing is compared line by line.
    const newer = world(set, '1.98.0')
    const other = run(['--check'], { run: newer.run, fs: newer.fs })
    assert.equal(other.code, 1)
    assert.deepEqual(other.lines, ['crate-notices: src-tauri/notices/RUST-CRATES.txt holds the standard library\'s notices of rustc 1.97.0, and this machine\'s rustc is 1.98.0: check it with the toolchain the apps are built with (RUST_TOOLCHAIN in the workflows), and write it again only when they are built with 1.98.0'])
    assert.equal(readFileSync(file, 'utf8'), written)

    const failed = run(['--check'], { run: () => ({ status: 101, stdout: '', stderr: 'error: failed to download\nCaused by: network' }) })
    assert.equal(failed.code, 2, 'cargo could not answer: not a pass, and not a finding')
    assert.match(failed.lines[0], /^crate-notices: cargo metadata for src-tauri failed: /)
    // The same when it answers for the lockfile and not for an app's build.
    const noTree = run(['--check'], { run: (cmd: string, args: string[]) => (cmd === 'cargo' && args[0] === 'tree' ? { status: 101, stdout: '', stderr: 'error: the target is not known' } : w.run(cmd, args)) })
    assert.deepEqual([noTree.code, noTree.lines], [2, ['crate-notices: cargo tree for windows-x64 (x86_64-pc-windows-msvc) failed: error: the target is not known']])
    // A feature the rule needs on, off in the apps' builds: the rule no longer holds, and the run says in which build.
    const off = world(set.map((c) => (c.name === 'carrier' ? { ...c, features: [], declared: ['system'] } : c)))
    const unheld = run(['--check'], { run: off.run, fs: off.fs })
    assert.equal(unheld.code, 1)
    assert.equal(unheld.lines[0], 'crate-notices: carrier 1.0.0: the rule for carrier vendor/c says no app is built with it, but its feature system is off in the windows-x64 build (x86_64-pc-windows-msvc)')
    assert.equal(unheld.lines.length, n.BUILDS.flatMap((b: { triples: string[] }) => b.triples).length, 'and in each of the others')
    const noRustc = run(['--check'], { run: (cmd: string, args: string[]) => (cmd === 'rustc' ? { status: 1, stdout: '', stderr: 'no toolchain' } : w.run(cmd, args)) })
    assert.deepEqual([noRustc.code, noRustc.lines], [1, ['crate-notices: rustc --version failed: no toolchain']])
    const few = world(set.slice(3))
    const tooFew = run(['--write'], { run: few.run, fs: few.fs })
    assert.equal(tooFew.code, 1)
    assert.match(tooFew.lines[0], /^crate-notices: the MIT License as LICENSES\/MIT\.txt has it is word for word in the texts of 8 crates/)
    // What the policy does not account for is named, every line of it, and nothing is written.
    const unruled = run(['--write'], { policy: { nested: [{ crate: 'gone', under: 'x', covers: 'nothing now' }] } })
    assert.equal(unruled.code, 1)
    assert.deepEqual(unruled.lines, [
      'crate-notices: carrier 1.0.0 ships vendor/c/COPYING, which no rule of tools/license/policy.json (notices.nested) accounts for: read it, then record what it covers and whether the apps are built with it',
      'crate-notices: the rule for gone x covers no file of the lockfile\'s crates: take it out of tools/license/policy.json (notices.nested)',
    ])
    assert.equal(readFileSync(file, 'utf8'), written)
    // With no policy given, the repository's own is read, all three kinds of its rules.
    const own: string[] = []
    assert.equal(n.main(['--check'], { run: w.run, log: (l: string) => own.push(l), fs: w.fs, root }), 1)
    assert.match(own.join('\n'), /^crate-notices: carrier 1\.0\.0 ships vendor\/c\/COPYING, which no rule/m)
    assert.match(own.join('\n'), /^crate-notices: the rule for regex-syntax src\/unicode_tables\/LICENSE-UNICODE covers no file of the lockfile's crates: take it out of tools\/license\/policy\.json \(notices\.nested\)$/m)
    assert.match(own.join('\n'), /^crate-notices: the rule for futures-channel src\/mpsc\/queue\.rs covers no file of the lockfile's crates: take it out of tools\/license\/policy\.json \(notices\.inSource\)$/m)
    assert.match(own.join('\n'), /^crate-notices: the rule for webview2-com-sys arm64, x64, x86 covers no file of the lockfile's crates: take it out of tools\/license\/policy\.json \(notices\.binaries\)$/m)
    let loaded = 0
    assert.equal(n.main(['--check'], { run: w.run, log: () => {}, fs: w.fs, root, load: () => { loaded += 1; return { notices: policy } } }), 0)
    assert.equal(loaded, 1, 'through the reader it is given')

    // Every part of the policy's notices reaches the file: the rules for notices inside source files and for files
    // already built, the committed terms (read from under the root), and the crates whose files hold several licences.
    const more: Spec[] = [
      ...set,
      { name: 'taker', files: { LICENSE: mitOf('the authors of taker'), 'src/queue.rs': '// Copyright (c) 2010 A Queue\'s Author.\n// Redistributions in binary form must reproduce the above copyright notice.\nfn q() {}\n' } },
      { name: 'loader', files: { LICENSE: mitOf('the authors of loader'), 'x64/Loader.lib': 'the loader' } },
      { name: 'two', licence: 'MIT AND BSD-3-Clause', files: { 'LICENSE-MIT': `${mitOf('the authors of two')}\nand the BSD licence's text` } },
    ]
    const wide = world(more, '1.97.0', { 'src-tauri/notices/carried/sdk/LICENSE.txt': 'The loader\'s own terms.\n' })
    const loaderHash: string = n.crateRecords(wide.metadata, wide.fs).find((c: Rec) => c.name === 'loader').binaries[0].sha256
    const whole = {
      ...policy,
      inSource: [{ crate: 'taker', under: 'src/queue.rs', covers: 'a queue', from: 'Copyright (c) 2010', to: 'must reproduce' }],
      binaries: [{ crate: 'loader', under: 'x64', covers: 'a loader', texts: ['src-tauri/notices/carried/sdk/LICENSE.txt'], from: 'its makers\' package', sha256: { 'x64/Loader.lib': loaderHash } }],
      combined: ['two'],
    }
    const all = run(['--write'], { run: wide.run, fs: wide.fs, policy: whole })
    assert.deepEqual([all.code, all.lines.length], [0, 1], all.lines.join('\n'))
    const full = readFileSync(file, 'utf8')
    assert.match(full, /^src\/queue\.rs \(the notice in it\) of taker 1\.0\.0\n-{100}\n\nCopyright \(c\) 2010 A Queue's Author\.\nRedistributions in binary form must reproduce the above copyright notice\.$/m)
    assert.match(full, /^LICENSE\.txt, for what loader 1\.0\.0 carries, from its makers' package\n-{100}\n\nThe loader's own terms\.$/m)
    assert.match(full, /^two 1\.0\.0 \| MIT AND BSD-3-Clause \| /m)
    // Each of the three is needed: without its part of the policy the run stops and says which.
    for (const [part, message] of [['inSource', /^crate-notices: taker 1\.0\.0: src\/queue\.rs holds a notice inside it \(BSD\) which no rule of tools\/license\/policy\.json \(notices\.inSource\) accounts for/], ['binaries', /^crate-notices: loader 1\.0\.0 carries x64\/Loader\.lib, already built, which no rule of tools\/license\/policy\.json \(notices\.binaries\) accounts for/], ['combined', /^crate-notices: two 1\.0\.0 is under MIT AND BSD-3-Clause, which asks for several licences at once and names 2, and it ships 1 licence file/]] as const) {
      const without = run(['--write'], { run: wide.run, fs: wide.fs, policy: { ...whole, [part]: undefined } })
      assert.equal(without.code, 1, part)
      assert.match(without.lines[0], message)
    }
    assert.equal(readFileSync(file, 'utf8'), full, 'and nothing is written')
    writeFileSync(file, written)

    // carried: the committed file of this root, looked for in each file named.
    mkdirSync(join(root, 'out'))
    const exe = join(root, 'out', 'app.exe')
    writeFileSync(exe, Buffer.concat([Buffer.alloc(4000, 9), Buffer.from(written), Buffer.alloc(100, 8)]))
    const apk = join(root, 'out', 'app.apk')
    writeFileSync(apk, zip([{ name: 'lib/arm64-v8a/libapp.so', data: readFileSync(exe) }, { name: 'assets/licenses/RUST-CRATES.txt', data: Buffer.from(written), store: true }]))
    const empty = join(root, 'out', 'empty.bin')
    writeFileSync(empty, Buffer.alloc(5000, 7))
    const cut = join(root, 'out', 'cut.exe')
    writeFileSync(cut, Buffer.concat([Buffer.alloc(4000, 9), Buffer.from(written).subarray(0, -1)]))
    // It runs on the build machines with the committed file alone: the policy is not read and cargo is not asked.
    const alone = { load: () => { throw new Error('the policy was read') }, run: () => { throw new Error('a program was run') }, policy: null }
    const held = run(['carried', exe, apk, file], alone)
    assert.equal(held.code, 0)
    assert.equal(held.lines[0], `crate-notices: ${exe} holds the ${Buffer.byteLength(written)} bytes of src-tauri/notices/RUST-CRATES.txt`)
    assert.equal(held.lines[1], `crate-notices: ${apk} holds the ${Buffer.byteLength(written)} bytes of src-tauri/notices/RUST-CRATES.txt (inside lib/arm64-v8a/libapp.so, assets/licenses/RUST-CRATES.txt)`)
    assert.equal(held.lines.length, 3)
    // Each way of failing by itself: a file without them, a file with all but their last byte, a file that is not there.
    assert.deepEqual(run(['carried', empty]), { code: 1, lines: [`crate-notices: ${empty} does not hold src-tauri/notices/RUST-CRATES.txt whole`] })
    assert.deepEqual(run(['carried', cut]), { code: 1, lines: [`crate-notices: ${cut} does not hold src-tauri/notices/RUST-CRATES.txt whole`] })
    const gone = join(root, 'out', 'gone.exe')
    assert.deepEqual(run(['carried', gone]), { code: 1, lines: [`crate-notices: ${gone} could not be read (ENOENT)`] })
    // One bad file among good ones fails the run, and the good ones are still named.
    const mixed = run(['carried', exe, empty, apk])
    assert.equal(mixed.code, 1)
    assert.deepEqual(mixed.lines.map((l) => / holds the \d+ bytes /.test(l)), [true, false, true])

    for (const argv of [[], ['carried'], ['--check', 'x'], ['--frobnicate']]) {
      const usage = run(argv)
      assert.equal(usage.code, 1)
      assert.match(usage.lines[0], /^usage: node tools\/license\/notices\.mjs --write/)
    }
    assert.equal(run(['--help']).code, 0)
  } finally { rmSync(root, { recursive: true, force: true }) }
})

// ---------------------------------------------------------------------------------------------------------------
// Where the file travels

test('the shell compiles the notices in and lends them to the page, every package ships them as a resource, and the name scan leaves other people\'s texts alone', () => {
  const rs = read('src-tauri/src/notices.rs')
  assert.match(rs, /^pub const RUST_CRATES: &str = include_str!\("\.\.\/notices\/RUST-CRATES\.txt"\);$/m)
  assert.match(rs, /^#\[tauri::command\]\npub fn third_party_notices\(\) -> &'static str \{\n {4}RUST_CRATES\n\}$/m)
  assert.ok(rs.includes(`const TITLE: &str = "${n.TITLE}\\n";`), 'its own test looks for the title the tool writes')
  const lib = read('src-tauri/src/lib.rs')
  assert.match(lib, /^mod notices;$/m)
  assert.match(lib, /generate_handler!\[[^\]]*\bnotices::third_party_notices\]/)
  assert.equal(n.NOTICES_FILE, 'src-tauri/notices/RUST-CRATES.txt')
  // What is built is compared with this file byte for byte on every runner, so git converts no line end in it.
  assert.match(read('.gitattributes'), /^src-tauri\/notices\/RUST-CRATES\.txt -text$/m)
  assert.equal(read(n.NOTICES_FILE).includes('\r'), false)

  const conf = JSON.parse(read('src-tauri/tauri.conf.json'))
  assert.deepEqual(conf.bundle.resources, { 'notices/RUST-CRATES.txt': 'licenses/RUST-CRATES.txt' }, 'the base config, so every target\'s package has it')
  // The model overlay adds its own resources as a map too: a config given with --config is merged key by key, so
  // both maps survive; a list there would replace this one.
  const overlay = JSON.parse(read('src-tauri/tauri.model.conf.json'))
  assert.equal(Array.isArray(overlay.bundle.resources), false)
  assert.equal('notices/RUST-CRATES.txt' in overlay.bundle.resources, false)
  for (const name of ['tauri.tiny.conf.json', 'tauri.speech.conf.json']) {
    assert.equal(Array.isArray(JSON.parse(read(`src-tauri/${name}`)).bundle?.resources ?? {}), false, name)
  }
  assert.match(JSON.parse(read('src-tauri/capabilities/default.json')).description, /src\/notices\.rs, the notices of the crates the app is built with, one fixed text, read only/)

  const policy = g.loadPolicy()
  assert.match(n.NOTICES_FILE, new RegExp(policy.marks.notOurs), 'other people\'s licence texts are not searched for names')
  assert.deepEqual(g.gate().problems, { crates: [], names: [], assets: [] })
})

test('CI reads the registry for the notices, and the build matrix and the Windows workflow read what they built for them', () => {
  const checks = read('tools/selfheal/checks.sh')
  assert.match(checks, /^ {4}crate-licences\) node tools\/license\/gate\.mjs crates --check && node tools\/license\/notices\.mjs --check ;;$/m)
  const matrix = read('.github/workflows/build-matrix.yml')
  const step = /\n {6}- name: What was built holds the notices of the Rust crates it is built with, whole[^\n]*\n {8}if: \$\{\{ !startsWith\(matrix\.target, 'uefi-'\) \}\}\n(?: {8}#[^\n]*\n)+ {8}run: \|\n((?: {10}[^\n]*\n)+)/.exec(matrix)
  assert.ok(step, 'one step for every app target')
  const body = step[1]
  assert.match(body, /^ {10}\[ -f tools\/license\/notices\.mjs \] \|\| \{ echo "this commit predates the crates' notices: there is nothing to hold"; exit 0; \}$/m, 'a commit from before the notices, built by hand, has none')
  assert.match(body, /^ {12}windows-arm64\) files=\(out\/windows-arm64\/crimson-noir-app_\*\.exe\) ;;$/m, 'the bare executable, as published')
  assert.match(body, /^ {12}linux-\*\) files=\(src-tauri\/target\/release\/crimson-noir-app\) ;;$/m)
  assert.match(body, /^ {12}macos-universal\) files=\("\$MAC_APP"\/\*\.app\/Contents\/MacOS\/\* "\$MAC_APP"\/\*\.app\/Contents\/Resources\/licenses\/RUST-CRATES\.txt\) ;;$/m)
  assert.match(body, /^ {12}android-apk\) files=\(out\/android-apk\/\*\.apk\) ;;$/m, 'the package itself, read as an archive')
  assert.match(body, /^ {12}ios-ipa\) files=\(out\/ios-ipa\/\*\.ipa\) ;;$/m)
  assert.match(body, /^ {12}\*\) echo "::error::no file is named for \$\{\{ matrix\.target \}\}"; exit 1 ;;$/m, 'a new target cannot slip past unnamed')
  assert.match(body, /^ {10}node tools\/license\/notices\.mjs carried "\$\{files\[@\]\}"$/m)
  assert.ok(matrix.indexOf('- name: What was built holds the notices') > matrix.indexOf('- name: Build the target'), 'after the build')
  // Every app target the build matrix names has a line; the UEFI ones carry NOTICE.txt on their media instead.
  const targets = [...matrix.matchAll(/^ {10}- target: (\S+)$/gm)].map((m) => m[1]).filter((t) => !t.startsWith('uefi-'))
  assert.deepEqual(targets, ['windows-arm64', 'linux-x64', 'linux-arm64', 'macos-universal', 'android-apk', 'ios-ipa'])
  for (const t of targets) assert.ok(new RegExp(`^ {12}${t.startsWith('linux-') ? 'linux-\\*' : t}\\) files=`, 'm').test(body), t)
  // The step runs notices.mjs, which loads gate.mjs, which loads held.mjs: a pull request that changes only one of
  // them still builds every target with it. (`carried` does not read the policy, so the policy is not a path.)
  const paths = /\n {2}pull_request:\n {4}paths:\n((?: {6}- [^\n]+\n)+)/.exec(matrix)
  assert.ok(paths)
  for (const tool of ['tools/license/notices.mjs', 'tools/license/gate.mjs', 'tools/test/held.mjs']) assert.match(paths[1], new RegExp(`^ {6}- ${tool.replace(/[.]/g, '\\.')}$`, 'm'), `${tool} is one of the paths that start the build matrix on a pull request`)

  const windows = read('.github/workflows/windows-app.yml')
  assert.match(windows, /\n {6}- name: The bare executable holds the notices of the Rust crates it is built with, whole\n(?: {8}#[^\n]*\n)+ {8}run: \|\n {10}\[ -f tools\/license\/notices\.mjs \] \|\| \{ echo "this commit predates the crates' notices: there is nothing to hold"; exit 0; \}\n {10}node tools\/license\/notices\.mjs carried out\/portable\/\*\.exe\n/)
  assert.ok(windows.indexOf('- name: The bare executable holds the notices') > windows.indexOf('- name: Collect the installers and the bare executable'))
})
