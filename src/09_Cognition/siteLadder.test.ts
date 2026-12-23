// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It holds the two models the builds use today to the model ladder whose two smallest rungs
 * they are: the web copy's pin (siteModel.ts SITE_MODEL) is rung q0.8b and the apps' pin (APP_MODEL) rung q2b, in file,
 * size, SHA-256, repository, revision and name, each written in siteModel.ts as a literal with its file, size and hash
 * side by side (the browser smoke finds that triple once in the page: tools/browser/smoke.mjs pinnedPage). Each pin's
 * licence copy (third_party/qwen3.5-0.8b/, third_party/qwen3.5-2b/) is the ladder's own text byte for byte, with the
 * git blob id the rung records, and git converts neither on checkout (asked of git in a git checkout; a tree with no
 * .git skips that one check); each SHA256SUMS line is the ladder's line for that file, and each notice names the
 * official repository, the revision its licence was read at and that blob id.
 * It also pins what the page decides for the two: the in-page plan (inPagePlan.ts fits) takes the site's model with no
 * warning on a phone that reports 2 GB of memory or more or does not say, and on the lite profile, and refuses it on a
 * phone that reports 1 GB (a decision, pinned here: the 0.4 GB share of 1 GB is less than the 0.54 GB file); a
 * desktop takes the apps' model with no warning on its processor or its GPU, and ?lite=1 with a warning. And the GGUF
 * reader (gguf.ts) reads the qwen35 architecture's context length and takes both files' names as text models.
 * What breaks if it is removed? A pin could leave its rung, or a licence copy its official text, with nothing to say
 * so; a change to the plan's limits could drop phones from the site's model unnoticed.
 */
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { APP_MODEL, SITE_MODEL, type SiteModelPin } from './siteModel.ts'
import { LADDER, rungOf, type Rung } from './modelLadder.ts'
import { fits, placement, type PlanEnv } from './inPagePlan.ts'
import { readGgufHeader, textModel } from './gguf.ts'

// The writer is plain JavaScript (tools/ carries no types); a computed specifier keeps the page's typecheck off it.
const WRITER: string = '../../tools/browser/tinyGguf.mjs'
type Kv = readonly [string, number, unknown, number?]
const { ggufBytes, GGUF_TYPE: T, CHAT_TEMPLATE } = (await import(WRITER)) as {
  ggufBytes(kvs: readonly Kv[]): Uint8Array
  GGUF_TYPE: Readonly<Record<'U32' | 'STRING', number>>
  CHAT_TEMPLATE: string
}

const ROOT = fileURLToPath(new URL('../../', import.meta.url))
const bytesOf = (p: string): Buffer => readFileSync(join(ROOT, p))
const textOf = (p: string): string => readFileSync(join(ROOT, p), 'utf8')
const blobId = (b: Buffer): string => createHash('sha1').update(`blob ${b.length}\0`).update(b).digest('hex')

/** Each pin, the rung it is, and the folder that holds its licence and notice. */
const PINS: readonly { readonly name: string; readonly pin: SiteModelPin; readonly rung: Rung; readonly dir: string }[] = [
  { name: 'SITE_MODEL', pin: SITE_MODEL, rung: rungOf('q0.8b'), dir: 'third_party/qwen3.5-0.8b' },
  { name: 'APP_MODEL', pin: APP_MODEL, rung: rungOf('q2b'), dir: 'third_party/qwen3.5-2b' },
]

test('the two pins are the ladder\'s two smallest rungs: file, size, SHA-256, repository, revision and name', () => {
  assert.deepEqual(PINS.map((p) => p.rung), LADDER.slice(0, 2))
  for (const { name, pin, rung } of PINS) {
    assert.equal(rung.files.length, 1, `${rung.id} is one file`)
    const [f] = rung.files
    assert.ok(!f.path.includes('/'), `${rung.id}'s file is at its repository's root, so its path is the name the pin serves it by`)
    assert.deepEqual({ ...pin }, { file: f.path, bytes: f.bytes, sha256: f.sha256, repo: rung.repo, revision: rung.revision, title: rung.title }, `${name} is ${rung.id}, and nothing more`)
    assert.equal(pin.bytes, rung.bytes)
  }
  // Written out, not taken from the ladder: the page's bundle holds each pin as one literal triple, and the ladder's
  // rows (a path, not a file) never enter it, or the smoke would find the SHA-256 twice.
  const src = textOf('src/09_Cognition/siteModel.ts')
  for (const { name, pin } of PINS) {
    const triple = `  file: '${pin.file}',\n  bytes: ${pin.bytes.toLocaleString('en-US').replace(/,/g, '_')},\n  sha256: '${pin.sha256}',\n`
    assert.equal(src.split(triple).length - 1, 1, `${name} is written as a literal, file, bytes and sha256 in that order`)
  }
  assert.doesNotMatch(src, /^import[^\n]*modelLadder/m, 'siteModel.ts does not import the ladder')
})

test('each pin\'s licence copy is the ladder\'s text byte for byte, kept as it is on checkout, ' +
  'and its record names the rung\'s', (t) => {
  const ladder = bytesOf('third_party/model-ladder/LICENSE')
  const ladderSums = textOf('third_party/model-ladder/SHA256SUMS').split('\n')
  for (const { pin, rung, dir } of PINS) {
    assert.equal(rung.licence.file, 'LICENSE')
    const b = bytesOf(`${dir}/LICENSE`)
    assert.deepEqual(b, ladder, `${dir}/LICENSE is third_party/model-ladder/LICENSE byte for byte`)
    assert.equal(b.length, rung.licence.bytes, `${dir}/LICENSE is ${rung.licence.bytes} bytes`)
    assert.equal(blobId(b), rung.licence.blob, `${dir}/LICENSE is the LICENSE ${rung.source.repo} carries (git blob ${rung.licence.blob})`)
    assert.match(b.toString('latin1'), /^\r\n\s+Apache License\r\n\s+Version 2\.0, January 2004/)
    assert.match(b.toString('latin1'), /\r\n {3}Copyright 2026 Alibaba Cloud\r\n/)
    const sums = textOf(`${dir}/SHA256SUMS`)
    assert.equal(sums, `${pin.sha256}  ${pin.file}\n`)
    assert.ok(ladderSums.includes(sums.slice(0, -1)), `${dir}/SHA256SUMS is the ladder's line for ${pin.file}`)
    const notice = textOf(`${dir}/NOTICE`).replace(/\s+/g, ' ')
    assert.ok(notice.includes(`(${rung.source.repo})`) && notice.includes(rung.source.revision), `the notice names ${rung.source.repo} and the revision its licence was read at`)
    assert.ok(notice.includes(`git blob ${rung.licence.blob}`), 'and the licence\'s blob id')
    assert.ok(notice.includes(`${rung.source.repo.slice('Qwen/'.length)}, by the Qwen team, Alibaba Cloud. Licence: Apache License 2.0. Copyright 2026 Alibaba Cloud.`))
    assert.ok(notice.includes(`modelLadder.ts ${rung.id}`), `and that it is rung ${rung.id}`)
  }
  // What git applies, not only what .gitattributes says (a later line could override it). With no git checkout (the
  // self-heal sandbox streams the tree in without .git) git applies nothing and the test is skipped, after the checks
  // above, which still hold each file byte for byte.
  const inside = spawnSync('git', ['rev-parse', '--is-inside-work-tree'], { cwd: ROOT, encoding: 'utf8' })
  if (inside.error || inside.status !== 0 || inside.stdout.trim() !== 'true') {
    t.skip('no git checkout here (a tree with no .git): what git applies on checkout is not checked')
    return
  }
  const attr = spawnSync('git', ['check-attr', 'text', '--', ...PINS.map((p) => `${p.dir}/LICENSE`)], { cwd: ROOT, encoding: 'utf8' })
  assert.equal(attr.stdout, 'third_party/qwen3.5-0.8b/LICENSE: text: unset\nthird_party/qwen3.5-2b/LICENSE: text: unset\n', 'git converts neither text on checkout')
})

/** A device as the page reads it (inPagePlan.ts PlanEnv): a desktop with a discrete GPU unless told otherwise. */
const env = (over: Partial<PlanEnv> = {}): PlanEnv => ({
  mobile: false, lite: false, gpuClass: 'discrete', cores: 8, memoryGb: 8, isolated: true, f16: true, gpuMode: 'auto', gpuFailed: false, ...over,
})
const phone = (memoryGb: number | undefined, over: Partial<PlanEnv> = {}): PlanEnv => env({ mobile: true, gpuClass: 'mobile', memoryGb, f16: false, ...over })
const fitOf = (pin: SiteModelPin, e: PlanEnv) => fits([{ name: pin.file, bytes: pin.bytes }], e, placement(e))

test('the in-page plan for the two: the site\'s model on a phone of 2 GB or more and on lite, never on a phone of 1 GB; the apps\' on a desktop', () => {
  // The site's model: 579,615,840 bytes, 0.54 GB as the plan counts (GiB).
  for (const memory of [2, 4, 8, undefined]) {
    assert.equal(placement(phone(memory)).profile, 'phone')
    assert.deepEqual(fitOf(SITE_MODEL, phone(memory)), { ok: true }, `a phone that reports ${memory ?? 'nothing'}: no warning`)
  }
  assert.equal(placement(phone(2, { lite: true })).profile, 'lite')
  assert.deepEqual(fitOf(SITE_MODEL, phone(2, { lite: true })), { ok: true }, 'the lite profile on a phone: under its 0.6 GB warning')
  assert.deepEqual(fitOf(SITE_MODEL, env({ lite: true })), { ok: true }, 'and on a desktop asked for ?lite=1')
  assert.deepEqual(fitOf(SITE_MODEL, env({ gpuMode: 'off' })), { ok: true }, 'a desktop\'s processor')
  // A phone that reports 1 GB (or less) may give the model 0.4 GB of it: the site's model is refused there.
  for (const memory of [1, 0.5]) {
    assert.deepEqual(fitOf(SITE_MODEL, phone(memory)), { ok: false, reason: `this model is 0.5 GB; this phone can hold about ${memory === 1 ? '0.4' : '0.2'} GB` }, `a phone that reports ${memory} GB`)
  }
  // The apps' model: 1,396,198,496 bytes, 1.3 GB, under the processor's 3 GB warning and the GPU's 4 GB.
  const cpu = env({ gpuClass: 'integrated', f16: false })
  assert.equal(placement(cpu).gpu, false)
  assert.deepEqual(fitOf(APP_MODEL, cpu), { ok: true }, 'a desktop\'s processor: no warning')
  assert.deepEqual(fitOf(APP_MODEL, env({ gpuMode: 'off' })), { ok: true })
  assert.equal(placement(env()).gpu, true)
  assert.deepEqual(fitOf(APP_MODEL, env()), { ok: true }, 'a desktop\'s GPU: no warning')
  assert.deepEqual(fitOf(APP_MODEL, env({ lite: true })), { ok: true, warn: 'this model is 1.3 GB; above 0.6 GB this device may answer slowly or close the page' }, '?lite=1 loads it with a warning')
})

test('the GGUF reader takes the qwen35 architecture: its context length from qwen35.context_length, and both files as text models', async () => {
  // A header as llama.cpp names this architecture's keys (qwen35.*). 262,144 stands for Qwen3.5's context length: the
  // real files' headers were not read here (no copy of them on this machine), so that value is not verified.
  const kvs: Kv[] = [
    ['general.architecture', T.STRING, 'qwen35'],
    ['general.name', T.STRING, 'Qwen3.5 0.8B'],
    ['general.file_type', T.U32, 15],
    ['qwen35.context_length', T.U32, 262_144],
    ['tokenizer.chat_template', T.STRING, CHAT_TEMPLATE],
  ]
  const bytes = ggufBytes(kvs)
  const h = await readGgufHeader(async (o, n) => bytes.slice(o, o + n), bytes.length)
  assert.deepEqual(h, { version: 3, arch: 'qwen35', name: 'Qwen3.5 0.8B', fileType: 15, contextLength: 262_144, hasTemplate: true })
  for (const { pin } of PINS) assert.deepEqual(textModel(h, pin.file), { ok: true }, pin.file)
  // Another architecture's context length is not this one's.
  const other = ggufBytes([['qwen3.context_length', T.U32, 40_960], ...kvs.filter(([k]) => k !== 'qwen35.context_length')])
  assert.equal((await readGgufHeader(async (o, n) => other.slice(o, o + n), other.length)).contextLength, undefined)
})
