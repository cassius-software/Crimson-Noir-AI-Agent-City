#!/usr/bin/env node
// Copyright (c) 2026 Julian Cassius Subban
// SPDX-License-Identifier: MIT
// Auxiliary tooling of Crimson Noir OS / Agent City, open source under the MIT License (LICENSES/MIT.txt).
/**
 * Why does this file exist? The apps (Windows, Linux, macOS, Android, iOS) are one Rust program around the page, and
 * that program is built with some four hundred open-source crates. Their licences let the product be sold closed
 * (tools/license/gate.mjs holds them to that), and nearly all of them ask one thing in return: that the copyright
 * notice and the licence text travel with every copy; the five under MPL-2.0 also ask that a recipient be told where
 * the source of those files is. This writes that one file, src-tauri/notices/RUST-CRATES.txt, from what cannot be
 * mistyped: the crates `cargo metadata` resolves for src-tauri's lockfile, and the licence, copyright and notice
 * files inside each crate's own package in cargo's registry.
 *   node tools/license/notices.mjs --write           write the file from the registry and the toolchain (needs
 *                                                    cargo, and the rustc the apps are built with)
 *   node tools/license/notices.mjs --check           write nothing; fail when the committed file differs from what
 *                                                    they give (CI's `crate-licences` check runs it)
 *   node tools/license/notices.mjs carried <file>... each file holds the committed notices whole: a text file that
 *                                                    is them, a binary with them inside (the app's executable),
 *                                                    or a zip archive with such a file in it (an .apk, an .ipa:
 *                                                    read here, nothing is unpacked to disk). The build matrix
 *                                                    runs it on what it has just built.
 * The app carries the file twice: inside its binary (src-tauri/src/notices.rs includes it, so the bare .exe and the
 * phones' packages have it), and as a file among its resources (src-tauri/tauri.conf.json), where a person can open
 * it. The file is committed, so its diff shows what a change of dependencies brought in, and src/licenceNotices.test.ts
 * holds it to the lockfile without cargo.
 * What goes in. Every crate of the lockfile, each from crates.io, with its declared licence and where it comes from;
 * every file in a crate's package, at any depth, whose name says licence, copying, copyright, notice, unlicense,
 * authors or patents, each distinct text once, under the crates that ship it; and, for a crate with no licence file
 * of its own at the top of its package, its declared licence with its authors and the licence's text: the MIT
 * License where it is offered (a choice among the licences a crate offers is the user's to make), else the text
 * another crate of the same licence ships (of the same repository first). A crate that offers a choice has every
 * text it ships reproduced, so no choice is forced. It is every crate of the lockfile, not one platform's: a file
 * that lists a crate the platform did not link is harmless, one that misses a crate is not.
 * A file below a package's top folder covers something the package carries inside it (a library in C, tables made
 * from someone's data), which may come under terms the crate's manifest does not declare, so none goes in unread:
 * each must fall under a rule of tools/license/policy.json (notices.nested) that says what it covers. A rule may say
 * the apps are not built with that part, or that the text is one of several licences on offer and not the one taken,
 * and then its text stays out and the file says why. "Not built" must name what makes it so, and cargo is asked on
 * every run: a feature that must be off is looked for in cargo's answer for every platform at once, and a feature
 * that must be on is looked for in each app's own build (BUILDS, `cargo tree` for its platform), because cargo's one
 * answer for all platforms says a feature is on when any of them has it on.
 * Two more things a package can carry have no file of their own to find. A notice written inside a source file,
 * where a crate has taken code from another project: every text file of every package, but for the licence files
 * above and the crate's own manifest, is searched for the wordings in CLAUSES, and each file found must fall under a
 * rule (notices.inSource) that marks where its notice runs, so it is reproduced, or says why no app is built with
 * the file. And a file that is already built (a library, an object, known by its name or by how its bytes begin):
 * each must fall under a rule (notices.binaries) that says what it is and gives the hash of each file that was read
 * for, and where it is somebody else's work that the package gives no terms for, the rule names a committed copy of
 * those terms, which is reproduced. The search knows the wordings it is given and no others, and it does not find
 * code that names where it was taken from and carries no notice; both are said in the file.
 * The rules record readings of the files; this tool holds each to the file it names and cannot judge the reading.
 * Last, the Rust standard library, which every app links and no lockfile names: the Rust project's own statement of
 * its copyrights and licences, from the toolchain that builds the apps (share/doc/rust/COPYRIGHT-library.html),
 * reduced to plain text.
 * It is not a legal opinion: it reproduces what the crates ship. docs/ip-audit.md says what is left for counsel.
 * What breaks if it is removed? The apps go out without the notices their own dependencies' licences ask for.
 */
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { inflateRawSync } from 'node:zlib'
import { cargoMetadata, loadPolicy, parseSpdx } from './gate.mjs'

const ROOT = fileURLToPath(new URL('../..', import.meta.url))

/** The workspace whose lockfile the apps are built from (native/llm comes in through it). */
export const WORKSPACE = 'src-tauri'
/** The committed file, which src-tauri/src/notices.rs includes and src-tauri/tauri.conf.json ships as a resource. */
export const NOTICES_FILE = 'src-tauri/notices/RUST-CRATES.txt'
/** The file's first line; the shell's own test (src-tauri/src/notices.rs) looks for it in the text it compiles in. */
export const TITLE = 'THIRD-PARTY NOTICES: THE RUST CRATES THIS APP IS BUILT WITH'
/**
 * A file of a crate's package that is reproduced, by its name without its folders: the name says what it is, and it
 * is not source code, a build script or a picture.
 */
export const NOTICE_FILE = /^(?!.*\.(?:rs|toml|json|lock|py|sh|ya?ml|js|ts|c|h|cc|cpp|hpp|cmake|in|go|java|kt|swift|m|mm|cs|rb|bat|ps1|css|xml|html|pdf|png|svg)$)(?:(?:third[-_ ]?party[-_ ]?)?(?:licen[sc]es?|copying|copyrights?|notices?|unlicense|authors|patents)(?:[-_.].*)?|[a-z0-9.+_-]+[-_]licen[sc]e(?:\.(?:txt|md))?)$/i
/** A folder whose every file is a licence's text, whatever the file is called (the REUSE layout: LICENSES/MIT.txt). */
export const NOTICE_FOLDER = /(?:^|\/)licenses\/[^/]+$/i
/** Of those, a file whose name says it is a licence's text, not a list of authors, a copyright line or a notice. */
export const LICENCE_TEXT = /^(?!.*\.spdx$)(?:licen[sc]e|copying|unlicense|[a-z0-9.+_-]+[-_]licen[sc]e(?:\.(?:txt|md))?$)/i
/** The one place a crate may come from: the addresses this file prints are crates.io's. */
export const CRATES_IO = 'registry+https://github.com/rust-lang/crates.io-index'
/** Where a Rust toolchain keeps its own statement of the standard library's copyrights, below its sysroot. */
export const STD_FILE = 'share/doc/rust/COPYRIGHT-library.html'
/** A file of a package that is already built (a library, an object, a program), by its name: nothing to read. builtBytes knows one by its bytes. */
export const PREBUILT = /\.(?:a|lib|dll|so|dylib|o|obj|exe|wasm|rlib)$/i
/**
 * A built file by its first bytes, whatever it is called (a versioned libfoo.so.1, a .jar, a program with no
 * extension): ELF, a Windows program (MZ, with a zero byte early on, which no text has), Mach-O in either byte order
 * and its fat form (the bytes a Java class starts with too), an ar archive, WebAssembly, a zip (a .jar, an .aar, an
 * .apk) and Android's dex.
 */
export function builtBytes(bytes) {
  const head = bytes.subarray(0, 8)
  const starts = (...b) => b.every((v, i) => head[i] === v)
  if (starts(0x7f, 0x45, 0x4c, 0x46) || starts(0x00, 0x61, 0x73, 0x6d) || starts(0x50, 0x4b, 0x03, 0x04)) return true
  if (starts(0xfe, 0xed, 0xfa, 0xce) || starts(0xfe, 0xed, 0xfa, 0xcf) || starts(0xce, 0xfa, 0xed, 0xfe) || starts(0xcf, 0xfa, 0xed, 0xfe) || starts(0xca, 0xfe, 0xba, 0xbe)) return true
  if (head.toString('latin1') === '!<arch>\n' || head.subarray(0, 4).toString('latin1') === 'dex\n') return true
  return starts(0x4d, 0x5a) && bytes.subarray(0, 512).includes(0)
}
/** A file that is a document, by its name: it is never compiled, so a licence quoted in it is a quotation. */
export const PROSE = /\.(?:md|markdown|txt|rst|adoc)$/i
/**
 * The wordings looked for inside a package's other files, where a notice can stand that no file's name announces:
 * the condition of the BSD licences, of the MIT License, of the ISC licence and of the W3C's licence that their
 * notice go with copies, a notice that asks to be preserved, a copyright line with the name of the MIT, a BSD or the
 * ISC licence beside it, the names of the GNU licences (in full and in short) and of the Mozilla Public License, and
 * a copyright tag in SPDX's form. `hint` is a word of the wording that no line break can split, looked for in the
 * file's bytes first; `words` is tried against the file with its comment marks and line breaks taken out (prose). A
 * notice in other words is not found, and neither is code that names the project it was written after and carries
 * no notice of it: the file says so.
 */
export const CLAUSES = Object.freeze([
  { id: 'BSD', hint: 'Redistributions', words: /Redistributions in binary form must reproduce/ },
  { id: 'MIT', hint: 'ermission', words: /The above copyright notice and this permission notice (?:\(including the next paragraph\) )?shall be included/ },
  { id: 'ISC', hint: 'ermission', words: /provided that the above copyright notice and this permission notice appear in all copies/ },
  { id: 'a notice to be preserved', hint: 'preserved', words: /provided that this notice is preserved/ },
  { id: 'GPL', hint: 'GNU', words: /GNU (?:Affero |Lesser |Library )?General Public License/ },
  { id: 'a GNU licence by its short name', hint: 'GPL', words: /\b[AL]?GPL(?:-| ?v?)\d/ },
  { id: 'MPL', hint: 'Mozilla', words: /subject to the terms of the Mozilla Public License/ },
  { id: 'SPDX copyright', hint: 'SPDX-FileCopyrightText', words: /SPDX-FileCopyrightText/ },
  { id: 'W3C', hint: 'ALL copies', words: /provided that you include the following on ALL copies/ },
  { id: 'a licence named beside a copyright', hint: 'opyright', words: /\b(?:MIT|BSD|ISC)[- ][Ll]icen[cs]ed?\b[^.]{0,20}\. Copyright\b|\bCopyright\b[^.]{0,120}\. (?:All [Rr]ights [Rr]eserved\. )?(?:Distributed under (?:the )?)?(?:MIT|BSD|ISC) [Ll]icen[cs]e\b|[Ll]icensed under the (?:MIT|BSD|ISC) [Ll]icense\b/ },
])
/**
 * The apps as they are built (tools/build/matrix.mjs, and windows-app.yml for Windows x64): each with the Rust
 * targets it is compiled for and the features of src-tauri it is built with. A rule that says "the apps take this
 * crate with a feature on" is judged in each of these, by `cargo tree` (builtWith).
 */
export const BUILDS = Object.freeze([
  { id: 'windows-x64', triples: ['x86_64-pc-windows-msvc'], features: [] },
  { id: 'windows-arm64', triples: ['aarch64-pc-windows-msvc'], features: [] },
  { id: 'linux-x64', triples: ['x86_64-unknown-linux-gnu'], features: ['native-runner'] },
  { id: 'linux-arm64', triples: ['aarch64-unknown-linux-gnu'], features: ['native-runner'] },
  { id: 'macos-universal', triples: ['aarch64-apple-darwin', 'x86_64-apple-darwin'], features: ['native-runner'] },
  { id: 'android-apk', triples: ['aarch64-linux-android'], features: [] },
  { id: 'ios-ipa', triples: ['aarch64-apple-ios'], features: [] },
])
/**
 * What the Tauri command line adds to the features of every `tauri build` behind the workflow's back: it tells the
 * `tauri` crate to serve the page from inside the program. Cargo is asked with it, so that what is read is the build
 * and not the build less one feature. (Today it changes the feature lists of `tauri` and `tauri-macros` and adds no
 * crate; a test holds the name to the command line the builds run.)
 */
export const CLI_FEATURES = Object.freeze(['tauri/custom-protocol'])
/** The licence taken for a crate that ships no text, in this order of preference among those it offers. */
export const PREFERENCE = Object.freeze(['MIT', 'MIT-0', '0BSD', 'ISC', 'Zlib', 'BSD-2-Clause', 'BSD-3-Clause', 'BSL-1.0', 'Unlicense', 'CC0-1.0', 'Unicode-3.0', 'Unicode-DFS-2016', 'Apache-2.0', 'MPL-2.0'])
const RULE = '-'.repeat(100)
const WIDTH = 100

/** A text as it is compared and printed: no byte-order mark, LF line ends, no trailing blanks, no blank lines around it. */
export function clean(text) {
  return String(text).replace(/^﻿/, '').replace(/\r\n?/g, '\n').replace(/[ \t]+$/gm, '').replace(/^\n+|\n+$/g, '')
}

/** A text with every run of white space as one blank: how a licence's words are compared whatever its line breaks. */
export const words = (text) => String(text).replace(/\s+/g, ' ').trim()

/** A source file's words as prose: each line without the comment marks and rules it starts with, one blank between. */
export const prose = (text) => String(text).split('\n').map((l) => l.replace(/^[\s/*#;!|>%-]+/, '')).join(' ').replace(/\s+/g, ' ')

/** One line of a notice as it is printed: without the comment mark it starts with and the one it may end with. */
const uncomment = (line) => line.replace(/^\s*(?:(?:\/\/[/!]?[ \t]?)+|(?:\/\*+|\*+\/|\*+|#+|;+)[ \t]?)?/, '').replace(/\s*\*+\/\s*$/, '')

/** The clauses (CLAUSES, by id) a file's bytes hold; none for a file with a zero byte near its start: it is not text. */
export function clausesIn(bytes) {
  const hints = HINTS.filter((h) => bytes.includes(h.bytes))
  if (hints.length === 0 || bytes.subarray(0, 8192).includes(0)) return []
  const text = prose(bytes.toString('utf8'))
  return CLAUSES.filter((c) => hints.some((h) => h.word === c.hint) && c.words.test(text)).map((c) => c.id)
}
const HINTS = [...new Set(CLAUSES.map((c) => c.hint))].map((word) => ({ word, bytes: Buffer.from(word, 'utf8') }))

const order = (a, b) => (a < b ? -1 : a > b ? 1 : 0)
const key = (c) => `${c.name} ${c.version}`
const base = (name) => name.slice(name.lastIndexOf('/') + 1)
const nestedName = (name) => name.includes('/')
/** A crate's own licence texts: files named for a licence at the top of its package, and the file its manifest names. */
const ownTexts = (c) => c.files.filter((f) => f.name === c.licenceFile || (!nestedName(f.name) && LICENCE_TEXT.test(f.name)))

/**
 * The crates of `cargo metadata`'s answer that come from the registry, each with what its manifest says, the features
 * and the platforms cargo resolved it for (one answer for every platform at once: a feature is listed when any of them
 * has it on), the features it has at all (`declared`: those its manifest names and its optional dependencies, which a
 * rule's feature names are held to), its build script, and three things read from its package at any depth: the notice files (those at its
 * top first), the other files that hold a notice inside them (`sources`: each with the CLAUSES found and its lines),
 * and the files that are already built (`binaries`: each with its SHA-256). A crate under the Mozilla Public License
 * says so at the head of its own files, which is its own licence and not a find.
 * `fs` reads the registry: `list(dir)` every plain file below a folder as a path with forward slashes, `read(path)` a
 * text, `bytes(path)` a file as it stands (where it is missing, `read` stands in). Throws for a crate that comes from
 * anywhere but crates.io: every address this file prints is crates.io's.
 */
export function crateRecords(metadata, fs = DISK) {
  const nodes = new Map((metadata.resolve?.nodes ?? []).map((n) => [n.id, n]))
  const targets = new Map()
  for (const n of nodes.values()) {
    for (const d of n.deps ?? []) {
      if (!targets.has(d.pkg)) targets.set(d.pkg, new Set())
      for (const k of d.dep_kinds ?? []) targets.get(d.pkg).add(k.target ?? '*')
    }
  }
  const bytes = (path) => (fs.bytes ? fs.bytes(path) : Buffer.from(fs.read(path), 'utf8'))
  const out = []
  for (const p of metadata.packages) {
    if (!p.source) continue
    if (p.source !== CRATES_IO) throw new Error(`${p.name} ${p.version} comes from ${p.source}, not from crates.io: where it is published and where its source is has to be decided before it is listed`)
    const dir = dirname(p.manifest_path)
    const all = fs.list(dir)
    const names = all.filter((n) => NOTICE_FILE.test(base(n)) || NOTICE_FOLDER.test(n))
    if (p.license_file && !names.includes(p.license_file)) names.push(p.license_file)
    names.sort((a, b) => order(nestedName(a) ? 1 : 0, nestedName(b) ? 1 : 0) || order(a.toLowerCase(), b.toLowerCase()) || order(a, b))
    const files = names.map((name) => ({ name, text: clean(fs.read(join(dir, name))) })).filter((f) => f.text !== '')
    const ownMpl = mpl({ licence: p.license })
    const sources = []
    const binaries = []
    for (const name of all) {
      if (names.includes(name)) continue
      // The manifest (and cargo's copy of the one its author wrote) declares the crate's own licence, which section 1
      // prints and the gate judges: naming a licence there is no notice found inside a file.
      if (name === 'Cargo.toml' || name === 'Cargo.toml.orig') continue
      const held = bytes(join(dir, name))
      if (PREBUILT.test(name) || builtBytes(held)) { binaries.push({ name, sha256: createHash('sha256').update(held).digest('hex') }); continue }
      const clauses = clausesIn(held).filter((id) => !(id === 'MPL' && ownMpl))
      if (clauses.length > 0) sources.push({ name, clauses, lines: held.toString('utf8').replace(/\r\n?/g, '\n').split('\n') })
    }
    const built = (p.targets ?? []).find((t) => (t.kind ?? []).includes('custom-build'))?.src_path
    out.push({
      name: p.name, version: p.version, licence: p.license ?? null, licenceFile: p.license_file ?? null, authors: p.authors ?? [], repository: p.repository ?? p.homepage ?? null,
      features: [...(nodes.get(p.id)?.features ?? [])].sort(), declared: [...new Set([...Object.keys(p.features ?? {}), ...(p.dependencies ?? []).filter((d) => d.optional).map((d) => d.rename ?? d.name)])].sort(), targets: [...(targets.get(p.id) ?? [])].sort(), script: built ? relative(dir, built).replace(/\\/g, '/') : null, files,
      sources: sources.sort((a, b) => order(a.name, b.name)), binaries: binaries.sort((a, b) => order(a.name, b.name)),
    })
  }
  return out.sort((a, b) => order(a.name, b.name) || order(a.version, b.version))
}

const DISK = {
  list: (dir) => {
    const walk = (rel) => readdirSync(join(dir, rel), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${rel}${e.name}/`) : e.isFile() ? [`${rel}${e.name}`] : []))
    return walk('')
  },
  // A file that is not UTF-8 would come out with its author's name damaged, and --check would agree with the damage.
  read: (path) => {
    const bytes = readFileSync(path)
    try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes) } catch { throw new Error(`${path} is not UTF-8: how it is read has to be decided before it is reproduced`) }
  },
  bytes: (path) => readFileSync(path),
}

/**
 * What each app is built with, crate by crate: for every build of `builds` and each of its Rust targets, the features
 * `cargo tree` resolves each crate with there, normal and build dependencies alike (a crate can be compiled more than
 * once in one build, with different features: each is listed). Keyed by "name version"; a crate a build does not
 * take is not listed for it. This is cargo's own resolution for one platform, which `cargo metadata` does not give.
 * It is exact for what is compiled into the app. What a build compiles for its own use (build scripts, macros and
 * what they depend on) cargo judges by the machine it runs on, so for those crates the answer is that of the machine
 * running this check and not of the machine the app is built on: a crate that only a build script on Windows takes
 * is not listed here on Linux. Nothing of such a crate is in an app; a rule that rests on one is still better not
 * written.
 */
export function builtWith(run = spawnSync, builds = BUILDS) {
  const out = new Map()
  for (const b of builds) {
    for (const triple of b.triples) {
      // `--color never`: the workflows set CARGO_TERM_COLOR=always, and cargo then paints the "(*)" of a crate it has
      // already listed, which is not a line this reads. The flag wins over the environment.
      const args = ['tree', '--locked', '--manifest-path', join(ROOT, WORKSPACE, 'Cargo.toml'), '--edges', 'normal,build', '--target', triple, '--prefix', 'none', '--format', '{p}|{f}', '--features', [...b.features, ...CLI_FEATURES].join(','), '--color', 'never']
      const r = run('cargo', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
      if (r.error || r.status !== 0) throw new Error(`cargo tree for ${b.id} (${triple}) failed: ${r.error?.message ?? String(r.stderr).trim().split('\n').slice(-3).join(' | ')}`)
      const seen = new Set()
      for (const line of String(r.stdout).split('\n')) {
        const m = /^(\S+) v(\S+)(?: \([^|]*\))?\|(\S*)(?: \(\*\))?$/.exec(line.trim())
        if (!m) { if (line.trim() !== '') throw new Error(`cargo tree for ${b.id} (${triple}) printed a line this does not read: ${line.trim()}`); continue }
        const id = `${m[1]} ${m[2]}`
        if (seen.has(`${id}|${m[3]}`)) continue
        seen.add(`${id}|${m[3]}`)
        if (!out.has(id)) out.set(id, [])
        out.get(id).push({ build: b.id, triple, features: m[3] === '' ? [] : m[3].split(',') })
      }
      if (seen.size === 0) throw new Error(`cargo tree for ${b.id} (${triple}) named no crate`)
    }
  }
  return out
}

/**
 * A line that says whose a work is: "Copyright" with a year, (c) or the sign after it on the line, or the sign or (c)
 * with a year. The word alone is in every licence's conditions ("the above copyright notice") and is not one.
 */
const STATEMENT = /\bcopyright\b[^\n]{0,40}?(?:\(c\)|©|\b(?:19|20)\d{2}\b)|(?:\(c\)|©)\s*(?:19|20)\d{2}/i
/** The conditions a rule of each kind may rest "no app is built with this" on. */
const NEEDS = Object.freeze({ nested: ['features', 'lacks', 'target', 'absent'], inSource: ['features', 'lacks', 'target', 'absent', 'script', 'prose'], binaries: ['features', 'lacks', 'target', 'absent', 'tests'] })
/** Where cargo keeps what it builds for a package's own tests, examples and benchmarks, never for a crate that depends on it. */
const TESTS = /^(?:tests|examples|benches)\//

/** What is wrong with a rule's `needs` before it is tried: it must name something this checks, in the form it checks. */
function needsProblems(needs, allowed) {
  if (typeof needs !== 'object' || needs === null || Array.isArray(needs) || Object.keys(needs).length === 0) return ['it must name what makes it so (needs)']
  const out = []
  for (const [k, v] of Object.entries(needs)) {
    if (!allowed.includes(k)) out.push(`its needs names ${k}, which is not a condition this checks (${allowed.join(', ')})`)
    else if (k === 'features' || k === 'lacks') { if (!Array.isArray(v) || v.length === 0 || v.some((f) => typeof f !== 'string' || f === '')) out.push(`its needs.${k} must be a list of feature names`) }
    else if (k === 'target') { if (typeof v !== 'string' || v === '') out.push('its needs.target must be the one platform the crate is taken for, as cargo writes it') }
    else if (v !== true) out.push(`its needs.${k} must be true`)
  }
  return out
}

/**
 * What a rule's conditions for "no app is built with this" find untrue of a crate. A feature that must be on is
 * looked for in each app's own build (`builds`, from builtWith), every time the crate is compiled there, and so is
 * `absent`, which holds when no app's build takes the crate at all (for a crate only build scripts and macros use,
 * as the machine running this sees it: see builtWith); a feature that must be off, and the one
 * platform, in cargo's answer for all platforms, where a wrong answer can only be a refusal. `names` are the files
 * the rule covers: `script` holds when each is the crate's build script (cargo runs it on the build machine),
 * `prose` when each is a document, `tests` when each lies where a package keeps its own tests, examples and
 * benchmarks, which cargo does not build for a crate that depends on it.
 */
function unmet(c, needs, builds, names) {
  const out = new Set()
  // A feature the crate does not have is never on, so "lacks" would hold of a mistyped name for ever.
  for (const f of [...(needs.features ?? []), ...(needs.lacks ?? [])]) if (!(c.declared ?? []).includes(f)) out.add(`its needs names the feature ${f}, which the crate does not declare`)
  if ((needs.features || needs.absent) && !builds) out.add('what each app is built with was not given, and a feature that is on, or a crate no app takes, is read from there')
  else {
    for (const b of builds?.get(key(c)) ?? []) for (const f of needs.features ?? []) if (!b.features.includes(f)) out.add(`its feature ${f} is off in the ${b.build} build (${b.triple})`)
    if (needs.absent) for (const b of builds.get(key(c)) ?? []) out.add(`the ${b.build} build takes it (${b.triple})`)
  }
  for (const f of needs.lacks ?? []) if (c.features.includes(f)) out.add(`its feature ${f} is on`)
  if (needs.target && (c.targets.length !== 1 || c.targets[0] !== needs.target)) out.add(`it is taken for ${c.targets.length ? c.targets.join(' and ') : 'no platform cargo names'}, not for ${needs.target} alone`)
  if (needs.script) for (const n of names) if (n !== c.script) out.add(`${n} is not its build script`)
  if (needs.prose) for (const n of names) if (!PROSE.test(n)) out.add(`${n} is not a document`)
  if (needs.tests) for (const n of names) if (!TESTS.test(n)) out.add(`${n} is not among the package's own tests, examples or benchmarks`)
  return [...out]
}

/**
 * The crates with everything a package carries inside it accounted for by a rule of tools/license/policy.json
 * (notices). A rule names a `crate` and applies to it alone; `under` is a file or a folder of the package, or a list
 * of them, and where several rules reach a file the one that names it most closely decides.
 *   nested (`rules`): a licence, copyright or notice file below the package's top. `{ crate, under, covers }`
 *     reproduces it. `built: false` keeps its text out because no app is built with what it covers, and must say
 *     `why` and name `needs` (`features` that are on, features the crate `lacks`, the one `target` it is taken for).
 *     `taken: false` keeps it out because it is one of several licences on offer and not the one taken, and must say
 *     `why` and name `instead` the files, reproduced, of the licences that are.
 *   inSource: a file with a notice inside it (crateRecords' `sources`). `from` and `to` are words of the lines its
 *     notice starts and ends at, and that excerpt is reproduced; `spdx: true` reproduces its SPDX tags instead, each
 *     distinct group once, and `licences` names every licence they may name. Whatever is left of the file must hold
 *     no notice; where the words of `from` come again, the notice that starts there is reproduced too. `built:
 *     false` with `why` and `needs` leaves it out (also `script`: the file is the build script; `prose`: the file is
 *     a document). A file no such rule reaches is accounted for when a nested rule says no app is built with its
 *     folder.
 *   binaries: a file that is already built. `{ crate, under, covers }` records what it is, as a reading of it found.
 *     `built: false` with `why` and `needs` adds that no app is built with it, checked as above (also `tests`: it
 *     lies among the package's own tests, examples or benchmarks). `texts` names committed copies of the terms it
 *     came under, reproduced, with `from` saying where they were read and `sha256` the hash of every file covered,
 *     so another file is another reading.
 * `needs.absent` holds, for any kind of rule, when no app's build takes the crate at all.
 * Each crate comes back with `files` holding what is reproduced (a notice from inside a file under that file's name
 * and "(the notice in it)"), and `nested`, `inside` and `carried` saying, rule by rule, what was found and what
 * became of it. `builds` is what each app is built with (builtWith); `text(path)` reads a committed file.
 * Throws, naming everything at once, for anything no rule covers, a rule that covers nothing, a rule that is not
 * whole, and a condition that does not hold.
 */
export function account(crates, rules = [], { inSource = [], binaries = [], builds = null, text = null } = {}) {
  const problems = []
  const unders = (r) => (Array.isArray(r.under) ? r.under : [r.under])
  const label = (r) => `the rule for ${r.crate} ${unders(r).join(', ')}`
  const reach = (r, name) => Math.max(-1, ...unders(r).map((u) => (name === u || name.startsWith(u.endsWith('/') ? u : `${u}/`) ? u.length : -1)))
  const ruleFor = (set, c, name) => set.filter((r) => r.crate === c.name && reach(r, name) >= 0).sort((a, b) => reach(b, name) - reach(a, name))[0] ?? null
  const named = (r) => typeof r.crate === 'string' && r.crate !== '' && unders(r).length > 0 && unders(r).every((u) => typeof u === 'string' && u !== '') && typeof r.covers === 'string' && r.covers !== ''
  const strings = (v) => Array.isArray(v) && v.length > 0 && v.every((x) => typeof x === 'string' && x !== '')
  const unbuilt = (r, kind) => (!r.why ? [`${label(r)} says no app is built with it, so it must say why`] : []).concat(needsProblems(r.needs, NEEDS[kind]).map((p) => `${label(r)} says no app is built with it, so ${p}`))

  for (const r of rules) {
    if (!named(r)) { problems.push(`${label(r)} must name a crate, a file or folder under it, and what that covers`); continue }
    if (r.built === false && r.taken === false) problems.push(`${label(r)} gives two reasons to leave its text out: one decides`)
    else if (r.built === false) problems.push(...unbuilt(r, 'nested'))
    else if (r.taken === false) { if (!r.why || !strings(r.instead)) problems.push(`${label(r)} says its licence is not the one taken, so it must say why and name the files of the licences that are (instead)`) }
    else if (r.needs !== undefined || r.instead !== undefined) problems.push(`${label(r)} reproduces its text, so it has no use for needs or instead: say built or taken is false, or take them out`)
  }
  for (const r of inSource) {
    if (!named(r)) { problems.push(`${label(r)} must name a crate, a file or folder under it, and what that covers`); continue }
    const ways = [r.built === false, r.spdx === true, r.from !== undefined || r.to !== undefined].filter(Boolean).length
    if (ways !== 1) problems.push(`${label(r)} must say one thing of the notice inside the file: where it runs (from, to), that it is SPDX tags (spdx), or that no app is built with the file (built: false)`)
    else if (r.built === false) problems.push(...unbuilt(r, 'inSource'))
    else if (r.spdx === true) { if (!strings(r.licences)) problems.push(`${label(r)} reproduces SPDX tags, so it must name the licences they may name (licences)`) }
    else if (typeof r.from !== 'string' || r.from === '' || typeof r.to !== 'string' || r.to === '') problems.push(`${label(r)} must give words of the line its notice starts at (from) and of the line it ends at (to)`)
    if (ways === 1 && r.built !== false && (r.needs !== undefined || r.why !== undefined)) problems.push(`${label(r)} reproduces its notice, so it has no use for needs or why: say built is false, or take them out`)
  }
  for (const r of binaries) {
    if (!named(r)) { problems.push(`${label(r)} must name a crate, a file or folder under it, and what that covers`); continue }
    if (r.built === false) problems.push(...unbuilt(r, 'binaries'))
    else if (r.needs !== undefined) problems.push(`${label(r)} names needs without saying that no app is built with it (built: false)`)
    if (r.built === false && r.texts !== undefined) problems.push(`${label(r)} says no app is built with it and gives its terms: one decides`)
    else if (r.texts !== undefined && (!strings(r.texts) || typeof r.from !== 'string' || r.from === '' || typeof r.sha256 !== 'object' || r.sha256 === null)) problems.push(`${label(r)} gives the terms of what it covers, so it must name their committed copies (texts), where they were read (from) and the hash of each file they were read for (sha256)`)
    else if (r.texts !== undefined && !text) problems.push(`${label(r)} names committed texts, and nothing was given to read them with`)
    else if (r.built !== false && r.texts === undefined && (typeof r.sha256 !== 'object' || r.sha256 === null)) problems.push(`${label(r)} records what a built file is, so it must give the hash of each file it was read for (sha256): another file is another reading`)
  }
  if (problems.length) throw new Error(problems.join('\n'))

  const used = new Set()
  const group = (map, rule, name) => { used.add(rule); if (!map.has(rule)) map.set(rule, []); map.get(rule).push(name) }
  const out = crates.map((c) => {
    const files = []
    // Files with a licence's name below the top of the package.
    const groups = new Map()
    for (const f of c.files) {
      if (!nestedName(f.name) || f.name === c.licenceFile) { files.push(f); continue }
      const rule = ruleFor(rules, c, f.name)
      if (!rule) { problems.push(`${key(c)} ships ${f.name}, which no rule of tools/license/policy.json (notices.nested) accounts for: read it, then record what it covers and whether the apps are built with it`); continue }
      group(groups, rule, f.name)
      if (rule.built !== false && rule.taken !== false) files.push(f)
    }
    const nested = [...groups].map(([rule, names]) => {
      if (rule.built === false) for (const no of unmet(c, rule.needs, builds, names)) problems.push(`${key(c)}: ${label(rule)} says no app is built with it, but ${no}`)
      if (rule.taken === false) for (const other of rule.instead) if (!files.some((f) => f.name === other)) problems.push(`${key(c)}: ${label(rule)} names ${other} as a licence taken instead, and that file is not among the texts reproduced for the crate`)
      return { names, covers: rule.covers, built: rule.built !== false, taken: rule.taken !== false, why: rule.why ?? null }
    })

    // Files with a notice inside them.
    const found = new Map()
    const under = new Map()
    for (const s of c.sources ?? []) {
      const rule = ruleFor(inSource, c, s.name)
      if (rule) { group(found, rule, s); continue }
      const over = ruleFor(rules, c, s.name)
      if (over && over.built === false) {
        // The rule is tried for this crate here as well: another version of the crate can carry the folder's
        // source without the licence file that would have brought the rule's conditions up above.
        if (!under.has(over)) { under.set(over, []); used.add(over); if (!groups.has(over)) for (const no of unmet(c, over.needs, builds, [])) problems.push(`${key(c)}: ${label(over)} says no app is built with it, but ${no}`) }
        under.get(over).push(s.name)
        continue
      }
      problems.push(`${key(c)}: ${s.name} holds a notice inside it (${s.clauses.join(', ')}) which no rule of tools/license/policy.json (notices.inSource) accounts for: read it, then record what it covers, and where its notice runs or why no app is built with the file`)
    }
    const inside = [...found].map(([rule, hits]) => {
      const names = hits.map((s) => s.name)
      const entry = { names, covers: rule.covers, built: rule.built !== false, why: rule.why ?? null, licences: rule.spdx === true ? rule.licences : null }
      if (rule.built === false) { for (const no of unmet(c, rule.needs, builds, names)) problems.push(`${key(c)}: ${label(rule)} says no app is built with it, but ${no}`); return entry }
      for (const s of hits) {
        let kept
        let rest
        if (rule.spdx === true) {
          const tagged = (l) => /SPDX-[A-Za-z-]+:/i.test(l)
          const blocks = []
          let run = []
          for (const l of [...s.lines, '']) {
            if (tagged(l)) run.push(uncomment(l).trim())
            else if (run.length > 0) { blocks.push(run.join('\n')); run = [] }
          }
          // The identifier wherever it stands in its line (after code, inside <!-- -->, in either case), not only at its start.
          const ids = s.lines.map((l) => /SPDX-License-Identifier:\s*(.+?)\s*(?:\*+\/|-->)?\s*$/i.exec(l)?.[1]).filter(Boolean)
          for (const id of ids) if (!rule.licences.includes(id)) problems.push(`${key(c)}: ${s.name} names the licence ${id} in an SPDX tag, which ${label(rule)} does not list (licences): read what comes under it`)
          if (ids.length === 0) problems.push(`${key(c)}: ${s.name} has SPDX tags and none names a licence, so ${label(rule)} cannot say which licence they come under: read the file, and give where its notice runs (from, to) instead`)
          kept = [...new Set(blocks)].join('\n\n')
          rest = s.lines.filter((l) => !tagged(l))
        } else {
          // Every notice that starts with the rule's words: a file can carry the same kind of notice several times.
          const cuts = []
          let lost = null
          for (let at = 0; ;) {
            const from = s.lines.findIndex((l, i) => i >= at && l.includes(rule.from))
            if (from < 0) { if (cuts.length === 0) lost = ['starts', rule.from]; break }
            const to = s.lines.findIndex((l, i) => i >= from && l.includes(rule.to))
            if (to < 0) { lost = ['ends', rule.to]; break }
            cuts.push([from, to])
            at = to + 1
          }
          if (lost) { problems.push(`${key(c)}: ${s.name} does not hold the words ${label(rule)} gives for where its notice ${lost[0]} (${JSON.stringify(lost[1])}): read the file again`); continue }
          kept = [...new Set(cuts.map(([from, to]) => clean(s.lines.slice(from, to + 1).map(uncomment).join('\n')).replace(/\n{3,}/g, '\n\n')))].filter((t) => t !== '').join('\n\n')
          rest = s.lines.filter((_, i) => !cuts.some(([from, to]) => i >= from && i <= to))
        }
        if (kept === '') { problems.push(`${key(c)}: ${label(rule)} finds no notice to reproduce in ${s.name}`); continue }
        // A notice names whose it is. An excerpt with no such line was cut after it: the rule's words have moved.
        if (rule.spdx !== true && !STATEMENT.test(kept)) { problems.push(`${key(c)}: what ${label(rule)} reproduces from ${s.name} holds no copyright line: a notice names whose it is, so read where it starts again`); continue }
        if (kept.includes('\uFFFD')) { problems.push(`${key(c)}: ${s.name} is not UTF-8 where its notice stands: how it is read has to be decided before it is reproduced`); continue }
        const more = clausesIn(Buffer.from(rest.join('\n'), 'utf8')).filter((id) => !(id === 'MPL' && mpl(c)))
        if (more.length > 0) { problems.push(`${key(c)}: ${s.name} holds a notice (${more.join(', ')}) outside what ${label(rule)} reproduces: a file with two notices needs each accounted for`); continue }
        files.push({ name: `${s.name} (the notice in it)`, text: kept })
      }
      return entry
    })
    for (const [over, names] of under) inside.push({ names, covers: null, built: false, why: null, folder: unders(over).join(', '), licences: null })

    // Files that are already built.
    const held = new Map()
    const loose = []
    for (const b of c.binaries ?? []) {
      const rule = ruleFor(binaries, c, b.name)
      if (!rule) { loose.push(b.name); continue }
      group(held, rule, b)
    }
    if (loose.length > 0) problems.push(`${key(c)} carries ${loose.length === 1 ? loose[0] : `${loose.length} files (${loose[0]} the first)`}, already built, which no rule of tools/license/policy.json (notices.binaries) accounts for: find out what it is and under which terms it comes, then record it`)
    const carried = [...held].map(([rule, hits]) => {
      if (rule.sha256) {
        for (const b of hits) if (rule.sha256[b.name] !== b.sha256) problems.push(`${key(c)}: ${b.name} is not the file ${label(rule)} was written for (its SHA-256 is ${b.sha256}): read the terms of what the package carries now, then record them`)
        for (const name of Object.keys(rule.sha256)) if (!hits.some((b) => b.name === name)) problems.push(`${key(c)}: ${label(rule)} gives a hash for ${name}, which the package does not carry`)
      }
      if (rule.built === false) for (const no of unmet(c, rule.needs, builds, hits.map((b) => b.name))) problems.push(`${key(c)}: ${label(rule)} says no app is built with it, but ${no}`)
      const texts = (rule.texts ?? []).map((path) => ({ name: base(path), text: clean(text(path)) }))
      for (const [i, t] of texts.entries()) if (t.text === '') problems.push(`${label(rule)} names ${rule.texts[i]}, which holds no text: the terms it was read for are not there`)
      return { under: unders(rule), count: hits.length, covers: rule.covers, built: rule.built !== false, why: rule.why ?? null, from: rule.from ?? null, texts }
    })
    return { ...c, files, nested, inside, carried }
  })
  for (const [set, where] of [[rules, 'notices.nested'], [inSource, 'notices.inSource'], [binaries, 'notices.binaries']]) {
    for (const r of set) if (!used.has(r)) problems.push(`${label(r)} covers no file of the lockfile's crates: take it out of tools/license/policy.json (${where})`)
  }
  if (problems.length) throw new Error(problems.join('\n'))
  return out
}

/**
 * The licences taken for a crate that ships no text: of the sets its expression allows (one side of an OR, every
 * side of an AND), the one whose least preferred member is most preferred. An exception (`WITH`) stays with its id.
 * Throws for an expression with a licence PREFERENCE does not rank, so a new kind is a decision, not a default.
 */
export function taken(expression) {
  const rank = (id) => PREFERENCE.indexOf(id.split(' WITH ')[0])
  const sets = (n) => {
    if (n.id) return [[n.with ? `${n.id} WITH ${n.with}` : n.id]]
    const parts = (n.and ?? n.or).map(sets)
    if (n.or) return parts.flat()
    return parts.reduce((all, alts) => all.flatMap((a) => alts.map((b) => [...a, ...b])), [[]])
  }
  const known = sets(parseSpdx(expression)).filter((set) => set.every((id) => rank(id) >= 0))
  if (known.length === 0) throw new Error(`${expression}: no licence it offers has a place in the order of preference`)
  const worst = (set) => Math.max(...set.map(rank))
  return known.reduce((a, b) => (worst(b) < worst(a) ? b : a))
}

/** Every licence an expression names, each once, and whether it asks for several at once (an AND anywhere in it). */
export function licencesOf(expression) {
  const ids = new Set()
  let several = false
  const walk = (n) => {
    if (n.id) { ids.add(n.id); return }
    if (n.and) several = true
    for (const part of n.and ?? n.or) walk(part)
  }
  walk(parseSpdx(expression))
  return { ids: [...ids], several }
}

/** Lines of at most WIDTH columns: `lead`, then the pieces with one blank between, each later line indented. */
function fold(lead, pieces, indent = '') {
  const lines = []
  let line = lead
  for (const piece of pieces) {
    if (line.trim() === '') line = `${line}${piece}`
    else if (line.length + 1 + piece.length > WIDTH) { lines.push(line); line = `${indent}${piece}` }
    else line = `${line} ${piece}`
  }
  lines.push(line)
  return lines
}
/** A paragraph of prose, folded. */
const para = (text) => fold('', text.split(' '))
/** A list of names after a lead, comma between, folded with later lines indented. */
const list = (lead, items, indent = '  ') => fold(lead, items.map((item, i) => (i < items.length - 1 ? `${item},` : item)), indent)

const page = (c) => `https://crates.io/crates/${c.name}/${c.version}`
const mpl = (c) => /\bMPL-/.test(c.licence ?? '')

/**
 * The file's text, from the crates' records (crateRecords, then account) and the body of the MIT License (`mit`:
 * its words from "Permission is hereby granted" on, with no copyright line). `std`, when given, is the standard
 * library's own statement as plain text with the rustc it came with (`{ version, text }`), and becomes the last
 * section. `combined` names crates under several licences at once whose files hold every text between them. Pure,
 * and the same text for the same records.
 * Throws when a crate has no declared licence; when it ships no licence text of its own and none can be given for
 * the licence taken; and when its expression asks for several licences at once (an AND anywhere in it) and it ships
 * fewer licence files than the expression names licences, so a text that may be missing is looked at and not passed
 * over: the alternatives of an OR beside the AND are counted too, because two files for the two sides of
 * the OR would otherwise stand in for the text the AND asks for.
 */
export function notices(crates, { mit, std = null, combined = [] }) {
  const out = []
  const say = (...lines) => out.push(...lines)
  for (const c of crates) if (!c.licence) throw new Error(`${key(c)} declares no licence: it cannot be listed`)
  for (const c of crates) if (!c.nested && (c.files.some((f) => nestedName(f.name) && f.name !== c.licenceFile) || (c.sources ?? []).length > 0 || (c.binaries ?? []).length > 0)) throw new Error(`${key(c)} ships files from inside its package that no rule has accounted for: pass the crates through account() first`)
  // A crate ships its own licence text when a file at the top of its package is named for one. A list of authors, a
  // copyright file or a file from inside the package (it covers what the package carries, not the crate) is not one.
  const bare = crates.filter((c) => ownTexts(c).length === 0)
  for (const c of crates) {
    const own = ownTexts(c).length
    if (own === 0 || combined.includes(c.name)) continue
    const asked = licencesOf(c.licence)
    if (asked.several && own < asked.ids.length) throw new Error(`${key(c)} is under ${c.licence}, which asks for several licences at once and names ${asked.ids.length}, and it ships ${own} licence file${own === 1 ? '' : 's'}: if ${own === 1 ? 'that file holds' : 'those files hold'} every text it asks for, name the crate in tools/license/policy.json (notices.combined); if not, a text is missing`)
  }

  // Each distinct text once, under every crate and file name that ships it, in the order the first of them comes.
  const texts = new Map()
  for (const c of crates) {
    for (const f of c.files) {
      if (!texts.has(f.text)) texts.set(f.text, new Map())
      const by = texts.get(f.text)
      if (!by.has(f.name)) by.set(f.name, [])
      by.get(f.name).push(key(c))
    }
  }

  // For a crate with no text of its own: the licences taken, and for each but MIT the crate whose text stands in.
  const donors = (c, id) => crates
    .filter((d) => ownTexts(d).length > 0 && d.licence === id)
    .sort((a, b) => order(a.repository === c.repository ? 0 : 1, b.repository === c.repository ? 0 : 1) || order(key(a), key(b)))
  const stand = bare.map((c) => {
    const ids = taken(c.licence)
    const from = ids.filter((id) => id !== 'MIT').map((id) => {
      const donor = donors(c, id)[0]
      if (!donor) throw new Error(`${key(c)} ships no licence text and is taken under ${id}, and no crate whose only licence is ${id} ships one to stand in`)
      return { id, donor }
    })
    return { c, ids, from }
  })
  const inside = crates.filter((c) => (c.nested ?? []).length > 0)
  const noticed = crates.filter((c) => (c.inside ?? []).length > 0)
  const carrying = crates.filter((c) => (c.carried ?? []).length > 0)
  // The licences that SPDX tags inside source files name: MIT's text is printed after section 4; no other is known.
  const tagged = [...new Set(noticed.flatMap((c) => c.inside.flatMap((g) => g.licences ?? [])))]
  for (const id of tagged) if (id !== 'MIT') throw new Error(`a source file's SPDX tags name the licence ${id}: where its text comes from has to be decided before the tags are reproduced`)
  // A notice from inside a source file can name the MIT License and leave its text to a file the excerpt does not
  // hold ("MIT license.", "see the LICENSE file"): the text printed after section 4 is for those too, and says so.
  const named = crates.some((c) => c.files.some((f) => f.name.endsWith(' (the notice in it)') && /\bMIT\b/.test(f.text) && !/SPDX-License-Identifier/.test(f.text) && !/Permission is hereby granted/.test(words(f.text))))
  const mitPrinted = stand.some((s) => s.ids.includes('MIT')) || tagged.includes('MIT') || named

  say(TITLE, '')
  say(...para(`Crimson Noir Agent City's apps for Windows, Linux, macOS, Android and iOS are built with the open-source Rust crates listed here: ${crates.length} crates, each used as its authors published it, under the licence they give it. Not every crate is in every platform's app. This file reproduces the licence, copyright and notice files those crates ship in their own packages, at the top of a package and inside it, and the notices found written inside their source files. Where a crate offers a choice of licences, every text it ships is here, so the choice stays the reader's. A text is left out only where it covers a part of a package that no app is built with, or is one of several licences a part is offered under and not one this product takes, and sections 5 and 6 name each such file and say why. It is written by tools/license/notices.mjs from src-tauri/Cargo.lock and the crates' packages, not by hand.`))
  say('', ...para(`These notices are about the crates${std ? ' and the Rust standard library' : ''} alone. The app itself is proprietary; the page inside it carries its own notices for what it is built with, and the model an app carries has its licence and notice beside it.`), '')

  say(RULE, `1. THE CRATES (${crates.length})`, RULE, '', 'name version | licence its manifest declares | where it is published', '')
  for (const c of crates) say(`${key(c)} | ${c.licence} | ${page(c)}`)

  const copyleft = crates.filter(mpl)
  say('', RULE, '2. SOURCE CODE OF THE CRATES UNDER THE MOZILLA PUBLIC LICENSE 2.0', RULE, '')
  if (copyleft.length === 0) say('None of the crates is under the Mozilla Public License.')
  else {
    say(...para('These crates are under the Mozilla Public License 2.0, whose text is among those below. They are compiled into the app unchanged. The source code of each, exactly as used, is the package its authors published, which anyone can download free of charge:'), '')
    for (const c of copyleft) {
      say(`${key(c)}`, `  package: https://crates.io/api/v1/crates/${c.name}/${c.version}/download`, `  page:    ${page(c)}`)
      if (c.repository) say(`  project: ${c.repository}`)
    }
  }

  say('', RULE, `3. THE TEXTS THE CRATES SHIP (${texts.size} distinct)`, RULE)
  let n = 0
  for (const [text, by] of texts) {
    n += 1
    say('', RULE, `Text ${n} of ${texts.size}`)
    for (const [name, users] of by) say(...list(`${name} of`, users))
    say(RULE, '', text)
  }

  say('', RULE, `4. CRATES WITH NO LICENCE TEXT OF THEIR OWN (${bare.length})`, RULE, '')
  if (bare.length === 0) say('Every crate ships a text.')
  else {
    say(...para('The packages of these crates have no file named for a licence at their top, so each is listed with the licence its manifest declares, the licence taken here where it offers a choice, its authors as its manifest names them, and where its text is: the MIT License follows this list, and any other is the text another crate ships above. What such a package does ship (a list of authors, a copyright file, the notices of something it carries inside) is among the texts above.'), '')
    for (const { c, ids, from } of stand) {
      say(`${key(c)}`, `  declared: ${c.licence}`, `  taken:    ${ids.join(' AND ')}`)
      say(...list('  authors: ', c.authors.length ? c.authors : [`the authors of ${c.name}`], '            '))
      if (c.repository) say(`  project:  ${c.repository}`)
      if (ids.includes('MIT')) say(`  notice:   Copyright (c) ${c.authors.length ? c.authors.join(', ') : `the authors of ${c.name}`}`)
      for (const { id, donor } of from) {
        const names = ownTexts(donor).map((f) => f.name).join(', ')
        say(`  text:     ${id}, as ${key(donor)} ships it above (${names})`)
      }
      say('')
    }
  }
  if (mitPrinted) {
    const uses = [stand.some((s) => s.ids.includes('MIT')) ? 'for each crate above taken under it, with the copyright notice given beside the crate' : null, tagged.includes('MIT') ? 'for the source files of section 6 whose copyright tags name it' : null, named ? 'for the notices of section 6 that name it and do not give its text' : null].filter(Boolean)
    say(...(bare.length === 0 ? [''] : []), RULE, ...fold('The MIT License,', (uses.length > 1 ? `${uses.slice(0, -1).join(', ')}, and ${uses.at(-1)}` : uses.join('')).split(' ')), RULE, '', clean(mit))
  }

  const files = inside.reduce((sum, c) => sum + c.nested.reduce((m, g) => m + g.names.length, 0), 0)
  say('', RULE, `5. FILES FROM INSIDE A PACKAGE (${files})`, RULE, '')
  if (inside.length === 0) say('No crate ships a licence, copyright or notice file below the top of its package.', '')
  else {
    say(...para('A file below the top of a package covers something the package carries inside it, such as a library written in another language or tables made from someone else\'s data, and not the crate as a whole. Each is listed here with what it covers. Its text is among those above unless no app is built with the part it covers, or it is one of several licences that part is offered under and not one this product takes; then the text is left out, and the reason is given. A reason that rests on how cargo resolved the crate is checked again each time this file is written: a feature that must be on is looked for in every app\'s own build, and a feature that must be off in cargo\'s answer for all platforms at once.'), '')
    for (const c of inside) {
      say(key(c))
      for (const g of c.nested) {
        for (const name of g.names) say(`  ${name}`)
        say(...fold('    covers:', g.covers.split(' '), '            '))
        if (!g.built) say(...fold('    text:   not reproduced, because no app is built with it.', g.why.split(' '), '            '))
        else if (g.taken === false) say(...fold('    text:   not reproduced, because it is a licence this product does not take.', g.why.split(' '), '            '))
        else say('    text:   reproduced above')
      }
      say('')
    }
  }

  const found = noticed.reduce((sum, c) => sum + c.inside.reduce((m, g) => m + g.names.length, 0), 0)
  say(RULE, `6. NOTICES WRITTEN INSIDE SOURCE FILES (${found})`, RULE, '')
  say(...para(`A notice does not always have a file of its own: where a crate has taken code from another project, that project's notice may stand at the head of a source file, or inside it. Every file of every package that is text, and is neither one of the licence files above nor the crate's own manifest, was searched for the wording by which the BSD licences, the MIT License, the ISC licence and the W3C's licence ask that their notice go with copies, for a notice that asks to be preserved, for a copyright line with the name of the MIT, a BSD or the ISC licence beside it, for the names of the GNU licences, in full or in short, and of the Mozilla Public License (in a crate that is not itself under it), and for copyright tags in SPDX's form. A notice in any other words is not found by this search, and neither is code that names the project it was written after and carries no notice of it.${found === 0 ? ' It found none.' : ' Each file it found is listed here with what its notice covers. The notice is among the texts above, under the file\'s name and "(the notice in it)", unless no app is built with the file; then the reason is given.'}`), '')
  for (const c of noticed) {
    say(key(c))
    for (const g of c.inside) {
      if (g.folder) {
        say(...fold(`  ${g.names.length} file${g.names.length === 1 ? '' : 's'} under ${g.folder}`, [], '    '))
        say(...fold('    text:   not reproduced, because no app is built with that folder: section 5 says why.', [], '            '))
        continue
      }
      for (const name of g.names) say(`  ${name}`)
      say(...fold('    covers:', g.covers.split(' '), '            '))
      if (!g.built) say(...fold('    text:   not reproduced, because no app is built with it.', g.why.split(' '), '            '))
      else if (g.licences) say(...fold('    text:   its copyright tags are reproduced above. They name the', `${g.licences.join(', ')} licence, whose text follows section 4.`.split(' '), '            '))
      else say('    text:   reproduced above')
    }
    say('')
  }

  const builtFiles = carrying.reduce((sum, c) => sum + c.carried.reduce((m, g) => m + g.count, 0), 0)
  say(RULE, `7. FILES THAT ARE ALREADY BUILT (${builtFiles})`, RULE, '')
  if (carrying.length === 0) say('No package carries a library, an object or a program that is already built.', '')
  else {
    say(...para('A package may also carry files that are already built: libraries, objects or programs, not source code. Each is listed here with what it is, as it was found by looking at the file. Where it says no app is built with such a file, the reason rests on cargo\'s answer for each app\'s own build or on where the file lies in its package, and is checked each time this file is written. Where such a file is somebody else\'s work and the package gives no terms for it, the terms it was published under are reproduced below the list, from where its makers publish them; they were read for the very files the package carries, which are told by their SHA-256.'), '')
    for (const c of carrying) {
      say(key(c))
      for (const g of c.carried) {
        say(...list(`  ${g.count} file${g.count === 1 ? '' : 's'} under`, g.under, '    '))
        say(...fold('    covers:', g.covers.split(' '), '            '))
        if (!g.built) say(...fold('    use:    none: no app is built with it.', g.why.split(' '), '            '))
        if (g.texts.length > 0) say(...fold('    terms:  reproduced below, from', g.from.split(' '), '            '))
      }
      say('')
    }
    for (const c of carrying) {
      for (const g of c.carried) {
        for (const t of g.texts) say(RULE, ...fold(`${t.name}, for what ${key(c)} carries, from`, g.from.split(' ')), RULE, '', t.text, '')
      }
    }
  }

  if (std) {
    say(RULE, `8. THE RUST STANDARD LIBRARY (rustc ${std.version})`, RULE, '')
    say(...para(`Every app is also built with the Rust standard library and the crates that library is itself built from. They come with the Rust toolchain, not from the lockfile, so no line above names them. What follows is the Rust project's own statement of their copyrights and licences for rustc ${std.version}, the toolchain the apps are built with, reduced to plain text from the file the toolchain ships (${STD_FILE}). It names packages for every platform the library supports, which is more than any one app holds.`), '')
    say(std.text)
  }
  return `${out.join('\n').replace(/\n+$/, '')}\n`
}

const MARK = '\uE000'
const PLACE = new RegExp(`^\\s*${MARK}(\\d+)${MARK}\\s*$`)
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', copy: '©', reg: '®' }
/** A text with its HTML character references read: numbered ones and the few named ones above; another name throws. */
function unescape(text) {
  return text.replace(/&(#x[0-9a-f]+|#[0-9]+|[a-z][a-z0-9]*);/gi, (all, ref) => {
    if (ref[0] === '#') return String.fromCodePoint(/^#x/i.test(ref) ? parseInt(ref.slice(2), 16) : parseInt(ref.slice(1), 10))
    const named = ENTITIES[ref.toLowerCase()]
    if (named === undefined) throw new Error(`the standard library's notices use the character reference ${all}, which this does not read`)
    return named
  })
}

/**
 * The toolchain's statement of the standard library's copyrights (COPYRIGHT-library.html) as plain text: headings
 * on lines of their own, each paragraph folded, each licence text (`<pre>`) as it stands, links written out. Nothing
 * of its wording is changed or left out but the table of contents. Throws when the file does not read as that
 * statement, so another file in its place is never printed as the library's notices.
 */
export function stdText(html) {
  const src = String(html).replace(/\r\n?/g, '\n')
  // Each licence text is set aside under a mark while the prose around it is folded: a private-use character, which
  // the page must not hold itself.
  if (src.includes(MARK)) throw new Error(`${STD_FILE} holds the character this tool marks a licence text's place with`)
  const body = /<body[^>]*>([^]*)<\/body>/i.exec(src)?.[1] ?? src
  const pres = []
  const text = body
    .replace(/<pre[^>]*>([^]*?)<\/pre>/gi, (all, inner) => { pres.push(clean(unescape(inner))); return `\n\n${MARK}${pres.length - 1}${MARK}\n\n` })
    .replace(/<h2[^>]*>\s*Table of Contents\s*<\/h2>\s*<ul[^>]*>[^]*?<\/ul>/i, '\n')
    .replace(/<a\s[^>]*href="([^"]*)"[^>]*>([^]*?)<\/a>/gi, (all, href, label) => (href.startsWith('#') || label.trim() === href ? label : `${label} (${href})`))
    .replace(/<h[12][^>]*>([^]*?)<\/h[12]>/gi, (all, t) => `\n\n${t.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim().toUpperCase()}\n\n`)
    .replace(/<h3[^>]*>([^]*?)<\/h3>/gi, (all, t) => `\n\n${t.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim().replace(/^[^A-Za-z0-9]+/, '')}\n\n`)
    .replace(/<summary[^>]*>([^]*?)<\/summary>/gi, (all, t) => `\n\n${t.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim()}:\n\n`)
    .replace(/<li[^>]*>/gi, '\n- ')
    .replace(/<\/?(?:p|div|details|ul|li|br)\b[^>]*>/gi, '\n\n')
    .replace(/<[^>]+>/g, '')
  const lines = []
  for (const block of unescape(text).split(/\n{2,}/)) {
    const at = PLACE.exec(block)
    const piece = at ? pres[Number(at[1])] : para(block.replace(/\s+/g, ' ').trim()).join('\n')
    if (piece !== '') lines.push(piece, '')
  }
  const out = clean(lines.join('\n'))
  if (pres.length < 10 || !/Rust Standard Library/i.test(out) || !/Apache License/.test(out) || out.includes(MARK)) throw new Error(`${STD_FILE} does not read as the Rust standard library's copyright notices (${pres.length} licence texts in it)`)
  return out
}

/** The rustc this machine builds with and its statement of the standard library's copyrights, as plain text. */
export function stdNotices(run = spawnSync, fs = DISK) {
  const ask = (args) => {
    const r = run('rustc', args, { encoding: 'utf8' })
    if (r.error || r.status !== 0) throw new Error(`rustc ${args.join(' ')} failed: ${r.error?.message ?? String(r.stderr).trim()}`)
    return String(r.stdout).trim()
  }
  const version = /^rustc (\S+)/.exec(ask(['--version']))?.[1]
  if (!version) throw new Error('rustc --version did not name a version')
  const path = join(ask(['--print', 'sysroot']), STD_FILE)
  let html
  try { html = fs.read(path) } catch (e) { throw new Error(`the Rust toolchain's ${STD_FILE} could not be read (${e.code ?? e.message}): rustc ${version} should ship it with its rustc component`) }
  return { version, text: stdText(html) }
}

/** The body of the MIT License from the repository's own copy: its words from "Permission is hereby granted" on. */
export function mitBody(text = readFileSync(join(ROOT, 'LICENSES', 'MIT.txt'), 'utf8')) {
  const at = text.indexOf('Permission is hereby granted')
  if (at < 0) throw new Error('LICENSES/MIT.txt does not hold the MIT License')
  return clean(text.slice(at))
}

/**
 * What is wrong with the MIT body before it is printed for other people's crates: it must be, word for word, the
 * text that crates themselves ship. At least `least` of the crates' own texts must contain it.
 */
export function mitProblems(crates, mit, least = 10) {
  const body = words(mit)
  const seen = new Set()
  for (const c of crates) for (const f of c.files) if (words(f.text).includes(body)) seen.add(key(c))
  return seen.size >= least ? [] : [`the MIT License as LICENSES/MIT.txt has it is word for word in the texts of ${seen.size} crates; at least ${least} were expected, so it is not printed for crates that ship no text`]
}

/** Where two texts first differ, as one line for a person: the line's number and both lines. */
export function firstDifference(a, b) {
  const x = a.split('\n')
  const y = b.split('\n')
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    if (x[i] !== y[i]) return `line ${i + 1}: the committed file has ${JSON.stringify(x[i] ?? '(nothing)')}, a fresh one has ${JSON.stringify(y[i] ?? '(nothing)')}`
  }
  return null
}

/**
 * The entries of a zip archive (an .apk, an .ipa), read from its central directory: each with its name, its method
 * (0 stored, 8 deflated), its sizes and where its local header starts. Null for bytes that are not a zip this reads:
 * no end record, or one that points past 4 GiB (zip64), which neither package is.
 */
export function zipEntries(bytes) {
  if (bytes.length < 22 || bytes.readUInt32LE(0) !== 0x04034b50) return null
  let end = -1
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 22 - 0xffff); i--) {
    if (bytes.readUInt32LE(i) === 0x06054b50) { end = i; break }
  }
  if (end < 0) return null
  const count = bytes.readUInt16LE(end + 10)
  let at = bytes.readUInt32LE(end + 16)
  if (count === 0xffff || at === 0xffffffff) return null
  const out = []
  for (let n = 0; n < count; n++) {
    if (at + 46 > bytes.length || bytes.readUInt32LE(at) !== 0x02014b50) return null
    const nameLen = bytes.readUInt16LE(at + 28)
    out.push({
      name: bytes.toString('utf8', at + 46, at + 46 + nameLen),
      method: bytes.readUInt16LE(at + 10),
      packed: bytes.readUInt32LE(at + 20),
      size: bytes.readUInt32LE(at + 24),
      header: bytes.readUInt32LE(at + 42),
    })
    at += 46 + nameLen + bytes.readUInt16LE(at + 30) + bytes.readUInt16LE(at + 32)
  }
  return out
}

/** One zip entry's bytes, inflated when it is deflated; null for a method this does not read or a damaged entry. */
export function zipRead(bytes, entry) {
  const at = entry.header
  if (at + 30 > bytes.length || bytes.readUInt32LE(at) !== 0x04034b50) return null
  const start = at + 30 + bytes.readUInt16LE(at + 26) + bytes.readUInt16LE(at + 28)
  const packed = bytes.subarray(start, start + entry.packed)
  if (entry.method === 0) return packed
  if (entry.method !== 8) return null
  try { return inflateRawSync(packed, { maxOutputLength: Math.max(entry.size, 1) }) } catch { return null }
}

/**
 * Where `bytes` hold `text` whole: the names of the entries that hold it for a zip archive (an .apk's library, an
 * .ipa's program and its resource), stored or deflated; `['']` for any other file that holds it itself (a text file
 * that is it, a binary with it inside); and none when it is nowhere. Entries smaller than the text are not opened.
 */
export function carries(bytes, text) {
  const needle = Buffer.from(text, 'utf8')
  const buf = Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes)
  const named = (zipEntries(buf) ?? []).filter((e) => e.size >= needle.length && zipRead(buf, e)?.includes(needle)).map((e) => e.name)
  if (named.length > 0) return named
  return buf.includes(needle) ? [''] : []
}

const USAGE = 'usage: node tools/license/notices.mjs --write            write the notices from the registry (needs cargo)\n       node tools/license/notices.mjs --check            the committed notices against the registry (needs cargo)\n       node tools/license/notices.mjs carried <file>...  each file holds the committed notices whole'

/**
 * The command line. Returns the exit code: 0, 1 when something is wrong, 2 when cargo could not answer. `policy` is
 * the rules to use (tools/license/policy.json's notices); without it `load` reads the repository's own.
 */
export function main(argv, { run = spawnSync, log = console.log, fs = DISK, root = ROOT, policy = null, load = loadPolicy } = {}) {
  const [cmd, ...rest] = argv
  const path = join(root, NOTICES_FILE)
  if ((cmd === '--write' || cmd === '--check') && rest.length === 0) {
    let fresh
    try {
      // The policy is read only here: `carried` runs on the build machines and needs the committed file alone.
      const rules = policy ?? load().notices ?? {}
      const records = crateRecords(cargoMetadata(WORKSPACE, run), fs)
      const crates = account(records, rules.nested ?? [], { inSource: rules.inSource ?? [], binaries: rules.binaries ?? [], builds: builtWith(run), text: (file) => fs.read(join(root, file)) })
      const mit = mitBody()
      const problems = mitProblems(crates, mit)
      if (problems.length) { for (const p of problems) log(`crate-notices: ${p}`); return 1 }
      const std = stdNotices(run, fs)
      fresh = { text: notices(crates, { mit, std, combined: rules.combined ?? [] }), crates: crates.length, rustc: std.version }
    } catch (e) { for (const line of e.message.split('\n')) log(`crate-notices: ${line}`); return /^cargo (?:metadata|tree) for .* failed: /.test(e.message) ? 2 : 1 }
    if (cmd === '--write') {
      mkdirSync(dirname(path), { recursive: true })
      writeFileSync(path, fresh.text)
      log(`crate-notices: ${fresh.crates} crates and the standard library of rustc ${fresh.rustc}, ${Buffer.byteLength(fresh.text)} bytes written to ${NOTICES_FILE}`)
      return 0
    }
    let committed
    try { committed = readFileSync(path, 'utf8') } catch { log(`crate-notices: ${NOTICES_FILE} is missing: node tools/license/notices.mjs --write`); return 1 }
    // The standard library's notices are those of one rustc: with another, every line of them may differ, and the
    // answer is not to write the file again but to check it with the toolchain the apps are built with.
    const held = /^\d+\. THE RUST STANDARD LIBRARY \(rustc (\S+)\)$/m.exec(committed)?.[1]
    if (held && held !== fresh.rustc) { log(`crate-notices: ${NOTICES_FILE} holds the standard library's notices of rustc ${held}, and this machine's rustc is ${fresh.rustc}: check it with the toolchain the apps are built with (RUST_TOOLCHAIN in the workflows), and write it again only when they are built with ${fresh.rustc}`); return 1 }
    const differs = firstDifference(committed, fresh.text)
    if (differs) { log(`crate-notices: ${NOTICES_FILE} is not what the registry and the toolchain give (${differs}): node tools/license/notices.mjs --write, and read the diff`); return 1 }
    log(`crate-notices: ${fresh.crates} crates and the standard library of rustc ${fresh.rustc}, ${Buffer.byteLength(fresh.text)} bytes, as the registry and the toolchain give them`)
    return 0
  }
  if (cmd === 'carried' && rest.length > 0) {
    const text = readFileSync(path, 'utf8')
    let wrong = 0
    for (const file of rest) {
      let bytes
      try { bytes = readFileSync(file) } catch (e) { log(`crate-notices: ${file} could not be read (${e.code ?? e.message})`); wrong += 1; continue }
      const where = carries(bytes, text)
      if (where.length === 0) { log(`crate-notices: ${file} does not hold ${NOTICES_FILE} whole`); wrong += 1 }
      else log(`crate-notices: ${file} holds the ${Buffer.byteLength(text)} bytes of ${NOTICES_FILE}${where[0] === '' ? '' : ` (inside ${where.join(', ')})`}`)
    }
    return wrong ? 1 : 0
  }
  log(USAGE)
  return cmd === '--help' ? 0 : 1
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(main(process.argv.slice(2)))
