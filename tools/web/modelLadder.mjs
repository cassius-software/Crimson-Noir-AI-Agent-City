#!/usr/bin/env node
// Copyright (c) 2026 Julian Cassius Subban
// SPDX-License-Identifier: MIT
// Auxiliary tooling of Crimson Noir OS / Agent City, open source under the MIT License (LICENSES/MIT.txt).
/**
 * Why does this file exist? It checks the model ladder (src/09_Cognition/modelLadder.ts) against Hugging Face, the one
 * place a build may fetch a model from: every file of every rung has exactly its pinned size and SHA-256 at the pinned
 * revision, and each official repository's licence text at its pinned revision is the copy in third_party/model-ladder/
 * byte for byte. It also checks three statements the notice there makes of the repositories, at the pinned revisions:
 * no official repository has a NOTICE file at its root, no GGUF repository has a licence or NOTICE file of its own
 * there, and every repository of both kinds names its licence as apache-2.0. That no official repository is gated,
 * which the notice also says, it does not check. It fetches nothing itself: `plan` names what to fetch (every
 * address on huggingface.co, at a pinned revision), the workflow fetches it with curl
 * (.github/workflows/model-ladder.yml), and `check` and `hash` read what was fetched.
 * Usage:
 *   node tools/web/modelLadder.mjs plan                  what to fetch, one `<name>\t<address>` line each: the file
 *                                                        lists of every rung's GGUF repository (its root and, for a
 *                                                        split rung, its folder) and of each official repository,
 *                                                        each repository's information, and each official LICENSE
 *   node tools/web/modelLadder.mjs check --from <dir>    those files, as fetched into <dir>: each pin's size and SHA-256
 *                                                        as Hugging Face lists them, each LICENSE's size and git blob id,
 *                                                        each LICENSE byte for byte against the copy here, no NOTICE
 *                                                        file at an official repository's root, no licence or NOTICE
 *                                                        file at a GGUF repository's root, and the licence each
 *                                                        repository names at its pinned revision (apache-2.0)
 *   node tools/web/modelLadder.mjs files --rung <id>     a rung's files to fetch, one `<name>\t<address>` line each
 *   node tools/web/modelLadder.mjs hash --rung <id> --from <dir>
 *                                                        each of those files, as fetched into <dir>, hashed whole
 * What breaks if it is removed? A pin that names a file Hugging Face does not serve, a size or hash that is off, or a
 * licence copy that drifted from the official text would pass review, and a build would refuse the file (or ship a
 * licence text that is not the one the model carries); and the notice could say there is no NOTICE file to pass on,
 * or that a repository names apache-2.0, when at the pinned revision that is not so.
 */
import { createHash } from 'node:crypto'
import { createReadStream, existsSync, readFileSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { LADDER } from '../../src/09_Cognition/modelLadder.ts'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
/** The licence texts and the notice, beside the ladder's record. */
export const LICENCE_DIR = join(ROOT, 'third_party', 'model-ladder')
const API = 'https://huggingface.co/api/models'

/** Where a file of a rung is fetched: Hugging Face, at the pinned revision, and nowhere else. */
export function fileUrl(r, f) {
  return `https://huggingface.co/${r.repo}/resolve/${r.revision}/${f.path}`
}

/** The folder of a rung's files in its repository ('' at the top), one for all its files. */
export function folderOf(r) {
  const folders = [...new Set(r.files.map((f) => (f.path.includes('/') ? f.path.slice(0, f.path.lastIndexOf('/')) : '')))]
  if (folders.length !== 1) throw new Error(`${r.id}: its files are in ${folders.length} folders`)
  return folders[0]
}

/**
 * The file `check` reads for the root of a rung's GGUF repository: the rung's own file list when its files are at the
 * root, else the root's list, fetched beside it.
 */
export function rootName(r) {
  return folderOf(r) ? `root-${r.id}.json` : `tree-${r.id}.json`
}

/** A NOTICE file at an official repository's root: Apache-2.0 section 4(d) would have its text passed on. */
export const NOTICE_FILE = /^NOTICE/i
/** A licence or NOTICE file at the root of a GGUF repository: the notice says each carries none of its own. */
export const OWN_LICENCE_FILE = /^(LICEN[CS]E|NOTICE)/i
/** The licence the notice says every repository names. */
export const NAMED_LICENCE = 'apache-2.0'

/** What `check` reads, by the name it is fetched under: [name, address]. */
export function planLines() {
  const lines = []
  for (const r of LADDER) {
    const folder = folderOf(r)
    lines.push([`tree-${r.id}.json`, `${API}/${r.repo}/tree/${r.revision}${folder ? `/${folder}` : ''}`])
    if (folder) lines.push([rootName(r), `${API}/${r.repo}/tree/${r.revision}`])
    lines.push([`info-${r.id}.json`, `${API}/${r.repo}/revision/${r.revision}`])
    lines.push([`source-${r.id}.json`, `${API}/${r.source.repo}/tree/${r.source.revision}`])
    lines.push([`source-info-${r.id}.json`, `${API}/${r.source.repo}/revision/${r.source.revision}`])
    lines.push([`licence-${r.id}`, `https://huggingface.co/${r.source.repo}/resolve/${r.source.revision}/LICENSE`])
  }
  return lines
}

/** A rung's files to fetch: [the file's own name, its address]. */
export function fileLines(r) {
  return r.files.map((f) => [basename(f.path), fileUrl(r, f)])
}

/** The git blob id of `bytes`, as Hugging Face lists a file that is not in LFS. */
export function blobId(bytes) {
  return createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex')
}

/** A fetched JSON file, parsed; a failure names the file. */
function parsed(file) {
  if (!existsSync(file)) throw new Error(`${file} is missing`)
  try {
    return JSON.parse(readFileSync(file, 'utf8'))
  } catch (e) {
    throw new Error(`${file} is not JSON (${e instanceof Error ? e.message : String(e)})`)
  }
}

function readJson(file) {
  const v = parsed(file)
  if (!Array.isArray(v)) throw new Error(`${file} is not a file list`)
  return v
}

/** A repository's information as Hugging Face gives it at one revision: an object, never a list. */
function readInfo(file) {
  const v = parsed(file)
  if (v === null || typeof v !== 'object' || Array.isArray(v)) {
    throw new Error(`${file} is not a repository's information`)
  }
  return v
}

/** The paths in a file list that match `pattern`. */
function pathsLike(list, pattern) {
  return list.filter((x) => x && typeof x.path === 'string' && pattern.test(x.path)).map((x) => x.path)
}

/**
 * Every check of the fetched files in `from`: one line each, `ok` or `FAIL`, and a list of what failed. A licence copy
 * that differs is also given whole, base64, in its failure line, so the right text can be taken from the log.
 */
export function checkFetched(from, licenceDir = LICENCE_DIR) {
  const lines = []
  const failed = []
  const say = (ok, text) => {
    lines.push(`${ok ? 'ok  ' : 'FAIL'}  ${text}`)
    if (!ok) failed.push(text)
  }
  /** The licence a repository names in its information at `revision`, which must be that revision's. */
  const named = (r, repo, revision, name) => {
    let info
    try {
      info = readInfo(join(from, name))
    } catch (e) {
      say(false, `${r.id}: ${e.message}`)
      return
    }
    const licence = info.cardData?.license
    if (info.sha !== revision) {
      const at = info.sha ?? '(none given)'
      say(false, `${r.id}: ${name} is ${repo}'s information at revision ${at}, not at ${revision}`)
    } else if (licence !== NAMED_LICENCE) {
      const as = licence === undefined ? 'nothing' : JSON.stringify(licence)
      say(false, `${r.id}: ${repo} at ${revision} names its licence as ${as}; the notice says ${NAMED_LICENCE}`)
    } else say(true, `${r.id}: ${repo} at ${revision} names its licence as ${NAMED_LICENCE}`)
  }
  for (const r of LADDER) {
    const folder = folderOf(r)
    let tree
    let treeRead = true
    try {
      tree = readJson(join(from, `tree-${r.id}.json`))
    } catch (e) {
      say(false, `${r.id}: ${e.message}`)
      tree = []
      treeRead = false
    }
    for (const f of r.files) {
      const e = tree.find((x) => x && x.path === f.path)
      if (!e) {
        say(false, `${r.id}: ${r.repo} at ${r.revision} lists no ${f.path}`)
        continue
      }
      const size = e.lfs?.size ?? e.size
      const sha = e.lfs?.oid
      if (e.type !== 'file' || size !== f.bytes || sha !== f.sha256) {
        say(false, `${r.id}: ${f.path} is listed at ${size} bytes, sha256 ${sha}; the pin says ${f.bytes} bytes, sha256 ${f.sha256}`)
      } else say(true, `${r.id}: ${f.path}  ${f.bytes} bytes  sha256 ${f.sha256}`)
    }
    // The root of the GGUF repository: no licence or NOTICE file of its own (a list that could not be read has
    // failed already, and says nothing here).
    let root = treeRead ? tree : null
    if (folder) {
      try {
        root = readJson(join(from, rootName(r)))
      } catch (e) {
        say(false, `${r.id}: ${e.message}`)
        root = null
      }
    }
    if (root) {
      const own = pathsLike(root, OWN_LICENCE_FILE)
      if (folder && !root.some((x) => x && x.type === 'directory' && x.path === folder)) {
        say(false, `${r.id}: ${rootName(r)} lists no folder ${folder}, ` +
          `so it is not the root of ${r.repo} at ${r.revision}`)
      } else if (own.length > 0) {
        say(false, `${r.id}: ${r.repo} at ${r.revision} has ${own.join(', ')} at its root; ` +
          'the notice says it has no licence or NOTICE file of its own')
      } else say(true, `${r.id}: ${r.repo} at ${r.revision} has no licence or NOTICE file of its own at its root`)
    }
    named(r, r.repo, r.revision, `info-${r.id}.json`)
    let source
    let sourceRead = true
    try {
      source = readJson(join(from, `source-${r.id}.json`))
    } catch (e) {
      say(false, `${r.id}: ${e.message}`)
      source = []
      sourceRead = false
    }
    const lic = source.find((x) => x && x.path === 'LICENSE')
    if (!lic) {
      say(false, `${r.id}: ${r.source.repo} at ${r.source.revision} lists no LICENSE`)
    } else if (lic.size !== r.licence.bytes || lic.oid !== r.licence.blob) {
      say(false, `${r.id}: ${r.source.repo} at ${r.source.revision} lists its LICENSE at ${lic?.size} bytes, blob ${lic?.oid}; the record says ${r.licence.bytes}, blob ${r.licence.blob}`)
    } else say(true, `${r.id}: ${r.source.repo} LICENSE  ${lic.size} bytes  blob ${lic.oid}`)
    if (sourceRead) {
      const notices = pathsLike(source, NOTICE_FILE)
      if (notices.length > 0) {
        say(false, `${r.id}: ${r.source.repo} at ${r.source.revision} has ${notices.join(', ')}; ` +
          'the notice says it has no NOTICE file')
      } else say(true, `${r.id}: ${r.source.repo} at ${r.source.revision} has no NOTICE file`)
    }
    named(r, r.source.repo, r.source.revision, `source-info-${r.id}.json`)
    const got = join(from, `licence-${r.id}`)
    if (!existsSync(got)) {
      say(false, `${r.id}: ${got} is missing`)
      continue
    }
    const bytes = readFileSync(got)
    const ours = readFileSync(join(licenceDir, r.licence.file))
    if (!bytes.equals(ours)) {
      say(false, `${r.id}: ${r.source.repo}'s LICENSE (${bytes.length} bytes, blob ${blobId(bytes)}) is not ${r.licence.file} (${ours.length} bytes); it is, base64: ${bytes.toString('base64')}`)
    } else say(true, `${r.id}: ${r.source.repo}'s LICENSE is ${r.licence.file}, byte for byte`)
  }
  return { lines, failed }
}

async function sha256Of(file) {
  const hash = createHash('sha256')
  let bytes = 0
  for await (const chunk of createReadStream(file)) {
    hash.update(chunk)
    bytes += chunk.length
  }
  return { bytes, sha256: hash.digest('hex') }
}

/** Each of a rung's files in `from`, hashed whole: resolves to lines and what failed. */
export async function hashFetched(r, from) {
  const lines = []
  const failed = []
  const say = (ok, text) => {
    lines.push(`${ok ? 'ok  ' : 'FAIL'}  ${text}`)
    if (!ok) failed.push(text)
  }
  for (const f of r.files) {
    const file = join(from, basename(f.path))
    if (!existsSync(file)) {
      say(false, `${file} is missing`)
      continue
    }
    const got = await sha256Of(file)
    const ok = got.bytes === f.bytes && got.sha256 === f.sha256
    say(ok, `${r.id}: ${basename(f.path)}  ${got.bytes} bytes  sha256 ${got.sha256}${ok ? '  matches the pin' : `; the pin says ${f.bytes} bytes, sha256 ${f.sha256}`}`)
  }
  return { lines, failed }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (name) => {
    const i = process.argv.indexOf(`--${name}`)
    return i > 0 ? process.argv[i + 1] : undefined
  }
  const need = (name) => {
    const v = arg(name)
    if (!v) throw new Error(`--${name} is needed`)
    return v
  }
  const rungArg = () => {
    const id = need('rung')
    const r = LADDER.find((x) => x.id === id)
    if (!r) throw new Error(`--rung takes one of ${LADDER.map((x) => x.id).join(', ')}, not ${id}`)
    return r
  }
  const command = process.argv[2]
  try {
    if (command === 'plan') {
      console.log(planLines().map((l) => l.join('\t')).join('\n'))
    } else if (command === 'files') {
      console.log(fileLines(rungArg()).map((l) => l.join('\t')).join('\n'))
    } else if (command === 'check' || command === 'hash') {
      const from = resolve(need('from'))
      const { lines, failed } = command === 'check' ? checkFetched(from) : await hashFetched(rungArg(), from)
      console.log(lines.join('\n'))
      if (failed.length > 0) {
        console.error(`model_ladder: ${failed.length} check(s) failed`)
        process.exit(1)
      }
      console.log(`model_ladder: ${lines.length} check(s) passed`)
    } else {
      throw new Error('usage: node tools/web/modelLadder.mjs plan | check --from <dir> | files --rung <id> | hash --rung <id> --from <dir>')
    }
  } catch (e) {
    console.error(e instanceof Error ? e.message : String(e))
    process.exit(1)
  }
}
