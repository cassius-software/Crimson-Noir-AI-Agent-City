// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It holds the model ladder (modelLadder.ts) to its record and its rule. The record: eight
 * rungs, smallest first, each pinned to a Hugging Face repository and revision with every file's size and SHA-256, a
 * split model's parts in order in one folder; the SHA256SUMS and the notice beside the licence texts name the same;
 * and each licence copy is, byte for byte, the text its official repository carries (its git blob id is the one
 * Hugging Face lists, and, where the tree is a git checkout, git converts neither on checkout; with no checkout that
 * one check is skipped). The rule: what a rung needs, the room on GPUs and in system memory, where it would sit and
 * how fast it would answer, each at its edges; the pick on machines from an old phone to a server of eight GPUs; a
 * build that cannot get a rung, a runtime's ceiling, a cap after a crash (a damaged one caps at the smallest), steps
 * down, and readings that are missing or nonsense. The tool the workflow runs passes the pins as Hugging Face would
 * list them and fails each kind of drift by name; it fails, by name too, each of three statements the notice makes
 * of the repositories that does not hold at the pinned revision (a NOTICE file at an official repository's root, a
 * licence or NOTICE file at the root of bartowski's, a licence named other than apache-2.0; and information for
 * another revision fails too); and the workflow asks Hugging Face only, at the pinned revisions. That none of the
 * official repositories is gated, which the notice also says, nothing here checks.
 * What breaks if it is removed? A pin, a licence copy, those three statements of the notice or the pick could drift
 * and nothing would say so.
 */
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync, copyFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  below, CONTEXT, DEFAULT_BANDWIDTH, fitOf, GIB, gpuRoom, kvBytes, LADDER, memoryRoom, MIB, needBytes, PHONE_SHARE, pickRung, rungOf, SPEED_FLOOR, SPEED_MARGIN,
  WORK_BYTES, WORK_SHARE, type Machine, type RungId,
} from './modelLadder.ts'

const ROOT = fileURLToPath(new URL('../../', import.meta.url))
const read = (p: string): string => readFileSync(join(ROOT, p), 'utf8')
const blobId = (b: Buffer): string => createHash('sha1').update(`blob ${b.length}\0`).update(b).digest('hex')
const ALL: RungId[] = LADDER.map((r) => r.id)
const TOOL = join(ROOT, 'tools/web/modelLadder.mjs')

test('eight rungs, smallest first, each pinned whole: repository, revision, every file\'s size and SHA-256', () => {
  assert.deepEqual(ALL, ['q0.8b', 'q2b', 'q4b', 'q9b', 'q27b', 'q35b-a3b', 'q122b-a10b', 'q397b-a17b'])
  assert.ok(Object.isFrozen(LADDER))
  for (let i = 0; i < LADDER.length; i++) {
    const r = LADDER[i]
    assert.ok(Object.isFrozen(r) && Object.isFrozen(r.files) && Object.isFrozen(r.source), `${r.id} is frozen`)
    if (i > 0) assert.ok(r.bytes > LADDER[i - 1].bytes, `${r.id} is bigger than the rung below`)
    assert.match(r.repo, /^bartowski\/[A-Za-z0-9._-]+-GGUF$/)
    assert.match(r.source.repo, /^Qwen\/Qwen3\.[568]-[0-9.]+B(-A[0-9]+B)?$/)
    assert.match(r.revision, /^[0-9a-f]{40}$/)
    assert.match(r.source.revision, /^[0-9a-f]{40}$/)
    assert.equal(r.bytes, r.files.reduce((a, f) => a + f.bytes, 0))
    for (const f of r.files) {
      assert.match(f.sha256, /^[0-9a-f]{64}$/)
      assert.ok(Number.isSafeInteger(f.bytes) && f.bytes > 0)
      assert.ok(f.bytes < 50e9, `${f.path} is one file Hugging Face serves (each under 50 GB)`)
      assert.match(f.path, /^([A-Za-z0-9._-]+\/)?[A-Za-z0-9._-]+-Q4_K_M(-\d{5}-of-\d{5})?\.gguf$/)
    }
    if (r.files.length > 1) {
      const folder = r.files[0].path.split('/')[0]
      r.files.forEach((f, k) => {
        assert.equal(f.path.split('/')[0], folder, 'every part in one folder')
        assert.ok(f.path.endsWith(`-${String(k + 1).padStart(5, '0')}-of-${String(r.files.length).padStart(5, '0')}.gguf`), `${f.path} is part ${k + 1}`)
      })
    }
    assert.equal(rungOf(r.id), r)
  }
  assert.equal(new Set(LADDER.flatMap((r) => r.files.map((f) => f.sha256))).size, LADDER.reduce((a, r) => a + r.files.length, 0), 'no two files share a hash')
  assert.throws(() => rungOf('q1b' as RungId), RangeError)
})

test('each rung\'s shape: a key-value cache in one layer in four, the parameters active a token, thinking by default from 4B up', () => {
  const perToken = Object.fromEntries(LADDER.map((r) => [r.id, kvBytes(r, 1)]))
  assert.deepEqual(perToken, { 'q0.8b': 12_288, q2b: 12_288, q4b: 32_768, q9b: 32_768, q27b: 65_536, 'q35b-a3b': 20_480, 'q122b-a10b': 24_576, 'q397b-a17b': 30_720 })
  for (const r of LADDER) {
    assert.equal(r.kvLayers * 4, r.layers)
    assert.ok(r.active <= r.params)
    assert.equal(r.experts, r.active < r.params, `${r.id}: a mixture of experts exactly when fewer parameters are active`)
    assert.equal(r.thinksByDefault, r.params >= 4)
    assert.ok(r.title.startsWith('Qwen3.') && r.source.repo.endsWith(r.title.slice(r.title.indexOf(' ') + 1)), `${r.id}: its title is its model's name`)
  }
  assert.equal(kvBytes(rungOf('q0.8b'), 32_768), 384 * MIB, 'the 0.8B at 32k context keeps 384 MiB')
})

test('the record beside the licence: SHA256SUMS and the notice name every pin, and each licence copy is its ' +
  'official text byte for byte', (t) => {
  const sums = LADDER.flatMap((r) => r.files.map((f) => `${f.sha256}  ${f.path}\n`)).join('')
  assert.equal(read('third_party/model-ladder/SHA256SUMS'), sums)
  const notice = read('third_party/model-ladder/NOTICE')
  // The models paragraph names each official repository (published as Qwen/<name>), apart from bartowski's names.
  const models = notice.slice(notice.indexOf('- The models:'), notice.indexOf('- The licence texts:')).replace(/\s+/g, ' ')
  assert.ok(models.includes('published on Hugging Face as Qwen/<name>'))
  const rows = notice.split('\n')
  for (const r of LADDER) {
    const name = r.source.repo.slice('Qwen/'.length)
    assert.ok(notice.includes(r.repo) && models.includes(name), `the notice names ${r.repo} and, among the models, ${name}`)
    assert.ok(rows.some((l) => l.startsWith(`  ${r.title} `) && l.endsWith(` ${r.bytes} bytes`)), `the notice gives ${r.title} and its size on one row`)
  }
  assert.match(notice, /Copyright 2026 Alibaba Cloud/)
  // Which rungs the builds use today: the two smallest, each from its own folder (siteModel.ts SITE_MODEL and
  // APP_MODEL; siteLadder.test.ts holds them to these rungs), and none of the others.
  const flat = notice.replace(/\s+/g, ' ')
  assert.match(flat, /the web copy serves Qwen3\.5 0\.8B beside its page \(third_party\/qwen3\.5-0\.8b\/\), and the desktop apps and the NixOS package carry Qwen3\.5 2B \(third_party\/qwen3\.5-2b\/\)\./)
  assert.match(flat, /No build yet carries or fetches the other rungs/)
  const files = new Set(LADDER.map((r) => r.licence.file))
  assert.deepEqual([...files].sort(), ['LICENSE', 'LICENSE.Qwen3.6-35B-A3B'])
  for (const r of LADDER) {
    const b = readFileSync(join(ROOT, 'third_party/model-ladder', r.licence.file))
    assert.equal(b.length, r.licence.bytes, `${r.licence.file} is ${r.licence.bytes} bytes`)
    assert.equal(blobId(b), r.licence.blob, `${r.licence.file} is byte for byte the LICENSE ${r.source.repo} carries (git blob ${r.licence.blob})`)
    const text = b.toString('utf8')
    assert.match(text, /^\r?\n\s+Apache License\r?\n\s+Version 2\.0, January 2004/)
    assert.match(text, /\n {3}Copyright 2026 Alibaba Cloud\r?\n/)
  }
  const crlf = readFileSync(join(ROOT, 'third_party/model-ladder/LICENSE')).toString('latin1')
  const lf = readFileSync(join(ROOT, 'third_party/model-ladder/LICENSE.Qwen3.6-35B-A3B')).toString('latin1')
  assert.equal(crlf, lf.replace(/\n/g, '\r\n'), 'the two texts differ only in their line ends')
  // What git applies, not only what the file says (a later line could override it). Only a git checkout can say;
  // the checks above, which need no git, already fail any conversion of the texts themselves.
  const inside = spawnSync('git', ['rev-parse', '--is-inside-work-tree'], { cwd: ROOT, encoding: 'utf8' })
  if (inside.error || inside.status !== 0 || inside.stdout.trim() !== 'true') {
    t.skip('no git checkout here (the self-heal sandbox streams the tree in without .git): ' +
      'what git applies is not checked')
    return
  }
  const attr = spawnSync('git', ['check-attr', 'text', '--', 'third_party/model-ladder/LICENSE', 'third_party/model-ladder/LICENSE.Qwen3.6-35B-A3B'], { cwd: ROOT, encoding: 'utf8' })
  assert.equal(attr.stdout, 'third_party/model-ladder/LICENSE: text: unset\nthird_party/model-ladder/LICENSE.Qwen3.6-35B-A3B: text: unset\n', 'git converts neither text on checkout')
})

const G = GIB
const m = (o: Partial<Machine> & Pick<Machine, 'kind'>): Machine => ({ offered: ALL, split: true, ...o })
const pickOf = (o: Partial<Machine> & Pick<Machine, 'kind'>) => pickRung(m(o))

test('what a rung needs, and the room a machine gives, at their edges', () => {
  const r = rungOf('q4b')
  assert.equal(needBytes(r, 8192), r.bytes + kvBytes(r, 8192) + r.stateBytes + Math.max(WORK_BYTES, WORK_SHARE * r.bytes))
  const big = rungOf('q27b')
  assert.ok(Math.abs(needBytes(big, 0) - big.bytes - big.stateBytes - WORK_SHARE * big.bytes) < 1e-3, 'working memory is a share of the weights once that is more')
  // GPUs: 1 GiB is held back up to 10 GiB free, 10% above, then the city's share.
  assert.equal(gpuRoom(m({ kind: 'desktop', gpuFree: 8 * G })), 7 * G)
  assert.equal(gpuRoom(m({ kind: 'desktop', gpuFree: 10 * G })), 9 * G)
  assert.equal(gpuRoom(m({ kind: 'desktop', gpuFree: 20 * G })), 18 * G)
  assert.equal(gpuRoom(m({ kind: 'desktop', gpuFree: 20 * G, cityGpu: 2 * G })), 16 * G)
  assert.equal(gpuRoom(m({ kind: 'desktop', gpuFree: G / 2 })), 0, 'never below nothing')
  // System memory: 2 GiB or 15% on a desktop, 3 GiB or 20% on a server, a phone's share of all it has.
  assert.equal(memoryRoom(m({ kind: 'desktop', ramAvailable: 10 * G })), 10 * G - 2 * G)
  assert.equal(memoryRoom(m({ kind: 'desktop', ramAvailable: 40 * G })), 40 * G * 0.85)
  assert.equal(memoryRoom(m({ kind: 'server', ramAvailable: 10 * G })), 7 * G)
  assert.equal(memoryRoom(m({ kind: 'server', ramAvailable: 100 * G })), 80 * G)
  assert.equal(memoryRoom(m({ kind: 'phone', ramTotal: 8 * G, ramAvailable: 2 * G })), PHONE_SHARE * 8 * G, 'a phone counts all it has, shared')
  assert.equal(memoryRoom(m({ kind: 'phone', ramAvailable: 6 * G })), PHONE_SHARE * 6 * G)
  // A nonsense total gives way to a good reading, as a missing one does.
  for (const ramTotal of [-1, Infinity, Number.NaN, 0]) assert.equal(memoryRoom(m({ kind: 'phone', ramTotal, ramAvailable: 8 * G })), PHONE_SHARE * 8 * G, `a phone's total of ${ramTotal}`)
  assert.equal(memoryRoom(m({ kind: 'desktop' })), 0)
})

test('the pick on machines from an old phone to a server of eight GPUs: the biggest each can just about run', () => {
  const rows: [string, Partial<Machine> & Pick<Machine, 'kind'>, RungId | null, string | null][] = [
    ['a phone with 3 GB', { kind: 'phone', ramTotal: 3 * G }, 'q0.8b', 'memory'],
    ['a phone with 4 GB', { kind: 'phone', ramTotal: 4 * G }, 'q0.8b', 'memory'],
    ['a phone with 6 GB', { kind: 'phone', ramTotal: 6 * G }, 'q2b', 'memory'],
    ['the latest iPhone, 12 GB', { kind: 'phone', ramTotal: 12 * G }, 'q4b', 'memory'],
    ['a laptop with 8 GB and no GPU', { kind: 'desktop', ramAvailable: 5 * G }, 'q2b', 'memory'],
    ['a laptop with 16 GB, an integrated GPU', { kind: 'desktop', ramAvailable: 11 * G }, 'q4b', 'memory'],
    ['a desktop with 32 GB and no GPU', { kind: 'desktop', ramAvailable: 26 * G }, 'q35b-a3b', 'memory'],
    ['a PS5-Pro-class PC: 16 GB GPU, 32 GB memory', { kind: 'desktop', gpuFree: 15 * G, cityGpu: 2 * G, ramAvailable: 26 * G }, 'q35b-a3b', 'split'],
    ['the same PC with no split and a 4 GiB ceiling', { kind: 'desktop', gpuFree: 15 * G, cityGpu: 2 * G, ramAvailable: 26 * G, split: false, ceiling: 4 * G }, 'q4b', 'gpu'],
    ['a 24 GB GPU and 64 GB', { kind: 'desktop', gpuFree: 23 * G, gpuBandwidth: 1008e9, cityGpu: 2 * G, ramAvailable: 56 * G, ramBandwidth: 80e9 }, 'q35b-a3b', 'split'],
    ['a server: 2 x 80 GB GPUs, 512 GB', { kind: 'server', gpuFree: 158 * G, gpuBandwidth: 2000e9, ramAvailable: 480 * G }, 'q397b-a17b', 'split'],
    ['a server: 4 x 80 GB GPUs', { kind: 'server', gpuFree: 316 * G, gpuBandwidth: 2000e9, ramAvailable: 960 * G }, 'q397b-a17b', 'gpu'],
    ['a server: 8 x 80 GB GPUs', { kind: 'server', gpuFree: 632 * G, gpuBandwidth: 2000e9, ramAvailable: 1900 * G }, 'q397b-a17b', 'gpu'],
    ['a server of processors, 512 GB', { kind: 'server', ramAvailable: 500 * G, ramBandwidth: 300e9 }, 'q397b-a17b', 'memory'],
    ['a desktop with 32 GB and a small GPU, split', { kind: 'desktop', gpuFree: 2 * G, ramAvailable: 26 * G }, 'q35b-a3b', 'memory'],
    ['a server of processors with a small GPU, split', { kind: 'server', gpuFree: 8 * G, ramAvailable: 500 * G, ramBandwidth: 300e9 }, 'q397b-a17b', 'memory'],
    ['a server: one 80 GB GPU that cannot split', { kind: 'server', gpuFree: 79 * G, gpuBandwidth: 2000e9, split: false }, 'q35b-a3b', 'gpu'],
    ['a phone with 1 GB', { kind: 'phone', ramTotal: G }, null, null],
  ]
  for (const [what, o, want, where] of rows) {
    const p = pickOf(o)
    assert.equal(p.rung?.id ?? null, want, what)
    assert.equal(p.fit?.placement ?? null, where, `${what}: where it sits`)
    assert.equal(p.fits.length, LADDER.length)
    if (p.fit) {
      assert.equal(p.fit.refusal, null)
      assert.ok(p.fit.speed >= SPEED_FLOOR[o.kind] * SPEED_MARGIN, `${what}: fast enough`)
      const above = p.fits.slice(LADDER.findIndex((r) => r.id === want) + 1)
      assert.ok(above.every((f) => f.refusal !== null), `${what}: every bigger rung says why not`)
    }
  }
  // A phone never counts a GPU apart from its shared memory.
  assert.equal(pickOf({ kind: 'phone', ramTotal: 4 * G, gpuFree: 100 * G }).rung?.id, 'q0.8b')
})

test('how fast: bytes read a token over the bandwidth where they sit, against 1.5 times the floor, at the edge', () => {
  const r = rungOf('q9b')
  const floor = SPEED_FLOOR.desktop * SPEED_MARGIN
  // All in system memory with the bandwidth that answers at the floor (a hair over, for rounding): picked; a hair
  // under: too slow.
  const exact = r.bytes * floor
  const at = fitOf(r, m({ kind: 'desktop', ramAvailable: 64 * G, ramBandwidth: exact * (1 + 1e-9) }))
  assert.equal(at.placement, 'memory')
  assert.ok(Math.abs(at.speed - floor) < 1e-6)
  assert.equal(at.refusal, null)
  const under = fitOf(r, m({ kind: 'desktop', ramAvailable: 64 * G, ramBandwidth: exact * (1 - 1e-9) }))
  assert.match(under.refusal ?? '', /^it would answer at about 12\.0 tokens a second; the floor here is 12$/)
  // A mixture of experts reads only its active share a token.
  const moe = rungOf('q35b-a3b')
  const f = fitOf(moe, m({ kind: 'desktop', ramAvailable: 64 * G, ramBandwidth: 40e9 }))
  assert.ok(Math.abs(f.speed - 40e9 / (moe.bytes * 3 / 35)) < 1e-6)
  // Bandwidths not read are the careful defaults.
  const d = fitOf(rungOf('q4b'), m({ kind: 'desktop', ramAvailable: 64 * G }))
  assert.ok(Math.abs(d.speed - DEFAULT_BANDWIDTH.ram / rungOf('q4b').bytes) < 1e-9)
  // Split: the cache, the state and working memory on the GPUs, the weights filling what is left there first.
  const s = fitOf(moe, m({ kind: 'desktop', gpuFree: 15 * G, cityGpu: 2 * G, ramAvailable: 26 * G }))
  const gpu = 15 * G - 1.5 * G - 2 * G
  const onGpu = (gpu - (needBytes(moe, CONTEXT.desktop) - moe.bytes)) / moe.bytes
  const perToken = moe.bytes * 3 / 35
  assert.equal(s.placement, 'split')
  assert.ok(Math.abs(s.speed - 1 / (perToken * (onGpu / DEFAULT_BANDWIDTH.gpu + (1 - onGpu) / DEFAULT_BANDWIDTH.ram))) < 1e-9)
  // The GPUs' room under the cache, the state and working memory: no split. Where system memory holds the rung alone
  // it sits there; where it falls short, the rung is refused, though both together would hold it.
  const big = rungOf('q397b-a17b')
  const needBig = needBytes(big, CONTEXT.server)
  const small = fitOf(big, m({ kind: 'server', gpuFree: 4 * G, ramAvailable: 1000 * G, ramBandwidth: 1000e9 }))
  assert.equal(small.placement, 'memory')
  assert.equal(small.refusal, null)
  const short = fitOf(big, m({ kind: 'server', gpuFree: 4 * G, ramAvailable: (needBig - G) / 0.8, ramBandwidth: 1000e9 }))
  assert.equal(short.placement, null)
  assert.match(short.refusal ?? '', /^its working memory does not fit the GPUs' 3\.2 GB, and the rest of this machine's memory is too small for it alone$/)
})

test('what a build can get, a runtime\'s ceiling, a cap after a crash, steps down, and readings missing or nonsense', () => {
  const server = { kind: 'server' as const, gpuFree: 632 * G, gpuBandwidth: 2000e9, ramAvailable: 1900 * G }
  // Only what the build can get.
  const page = pickOf({ ...server, offered: ['q0.8b', 'q2b'] })
  assert.equal(page.rung?.id, 'q2b')
  assert.equal(page.fits[2].refusal, 'this build cannot get it')
  assert.equal(pickOf({ ...server, offered: [] }).rung, null)
  // A ceiling of 4 GiB: no rung whose files are bigger.
  const capped = pickOf({ ...server, ceiling: 4 * G })
  assert.equal(capped.rung?.id, 'q4b')
  assert.match(capped.fits[3].refusal ?? '', /^its 6\.2 GB is over what this runtime loads \(4\.3 GB\)$/)
  // A cap after a crash: nothing above it, and the reason says so.
  const cap = pickOf({ ...server, cap: 'q27b' })
  assert.equal(cap.rung?.id, 'q27b')
  assert.equal(cap.fits[5].refusal, 'a crash or a slow run capped the ladder below it')
  assert.equal(below('q27b'), 'q9b')
  assert.equal(below('q0.8b'), null)
  // A damaged cap (a note read back wrong) caps at the smallest.
  assert.equal(pickOf({ ...server, cap: 'nonsense' as RungId }).rung?.id, 'q0.8b')
  // Steps down among the rungs that fit, never below the smallest.
  assert.equal(pickOf({ ...server, down: 1 }).rung?.id, 'q122b-a10b')
  assert.equal(pickOf({ ...server, down: 3 }).rung?.id, 'q27b')
  assert.equal(pickOf({ ...server, down: 99 }).rung?.id, 'q0.8b')
  assert.equal(pickOf({ ...server, down: -2 }).rung?.id, 'q397b-a17b')
  assert.equal(pickOf({ ...server, down: Number.NaN }).rung?.id, 'q397b-a17b')
  // Readings missing or nonsense count as nothing.
  assert.equal(pickOf({ kind: 'desktop' }).rung, null)
  assert.equal(pickOf({ kind: 'desktop', ramAvailable: Number.NaN, gpuFree: -5 }).rung, null)
  assert.equal(pickOf({ kind: 'desktop', ramAvailable: Infinity }).rung, null)
  assert.equal(pickOf({ kind: 'desktop', ramAvailable: 26 * G, ramBandwidth: Number.NaN }).rung?.id, 'q35b-a3b', 'a nonsense bandwidth is the default')
  assert.equal(pickOf({ ...server, ceiling: Number.NaN }).rung, null, 'a nonsense ceiling loads nothing')
  // Nothing fits: every rung says why.
  const none = pickOf({ kind: 'desktop', ramAvailable: 2 * G })
  assert.equal(none.rung, null)
  assert.equal(none.fit, null)
  assert.ok(none.fits.every((f) => f.refusal !== null && /needs .* GB; this machine has room for/.test(f.refusal)))
})

/** One entry of a file list as Hugging Face gives it, and a repository's information at a revision. */
type Listed = { type: string; oid: string; size: number; path: string; lfs?: { oid: string; size: number } }
/** The tool does not read `gated`: nothing here checks that a repository is not gated. */
type Info = { id: string; sha: string; gated: boolean; cardData?: { license?: string } }
const file = (path: string, size = 1519): Listed => ({ type: 'file', oid: 'y'.repeat(40), size, path })

/**
 * Hugging Face's file lists, repository information and licences, as the workflow fetches them, made from the pins.
 * Each list also holds files whose names come close to the ones the tool fails (a README, LICENSE or NOTICE inside a
 * file's name), so a pattern that caught more than it should would fail the clean folder.
 */
function fetched(): string {
  const dir = mkdtempSync(join(tmpdir(), 'ladder-'))
  const put = (name: string, v: unknown) => writeFileSync(join(dir, name), JSON.stringify(v))
  const info = (id: string, sha: string): Info => ({ id, sha, gated: false, cardData: { license: 'apache-2.0' } })
  for (const r of LADDER) {
    const entries = r.files.map((f): Listed => ({
      type: 'file', oid: 'x'.repeat(40), size: f.bytes, path: f.path, lfs: { oid: f.sha256, size: f.bytes },
    }))
    const near = [file('.gitattributes'), file('README.md'), file(`${r.repo.split('/')[1]}.imatrix`)]
    near.push(file('about-LICENSE-and-NOTICE.txt'))
    const folder = r.files[0].path.includes('/') ? r.files[0].path.split('/')[0] : ''
    if (folder) {
      put(`tree-${r.id}.json`, entries)
      put(`root-${r.id}.json`, [...near, { type: 'directory', oid: 'z'.repeat(40), size: 0, path: folder }])
    } else put(`tree-${r.id}.json`, [...near, ...entries])
    put(`info-${r.id}.json`, info(r.repo, r.revision))
    const licence: Listed = { type: 'file', oid: r.licence.blob, size: r.licence.bytes, path: 'LICENSE' }
    put(`source-${r.id}.json`, [file('.gitattributes'), licence, file('README.md'), file('THE-NOTICE-BOARD.md')])
    put(`source-info-${r.id}.json`, info(r.source.repo, r.source.revision))
    copyFileSync(join(ROOT, 'third_party/model-ladder', r.licence.file), join(dir, `licence-${r.id}`))
  }
  return dir
}
const run = (...args: string[]) => spawnSync(process.execPath, [TOOL, ...args], { encoding: 'utf8' })
/** Changes one fetched JSON file in place: `change` edits what it is given, or returns what replaces it. */
function edit<T>(dir: string, name: string, change: (v: T) => T | void): void {
  const v = JSON.parse(readFileSync(join(dir, name), 'utf8')) as T
  writeFileSync(join(dir, name), JSON.stringify(change(v) ?? v))
}
const gguf = (list: Listed[]) => list.find((x) => x.path.endsWith('.gguf'))!.lfs!

test('the tool passes the pins as Hugging Face lists them and fails each kind of drift by name', () => {
  const dir = fetched()
  try {
    const ok = run('check', '--from', dir)
    assert.equal(ok.status, 0, ok.stderr)
    assert.match(ok.stdout, /model_ladder: 63 check\(s\) passed/)
    // The three statements, for each rung's two repositories, pass by name on the clean folder.
    for (const r of LADDER) {
      for (const said of [
        `${r.repo} at ${r.revision} has no licence or NOTICE file of its own at its root`,
        `${r.repo} at ${r.revision} names its licence as apache-2.0`,
        `${r.source.repo} at ${r.source.revision} has no NOTICE file`,
        `${r.source.repo} at ${r.source.revision} names its licence as apache-2.0`,
      ]) assert.ok(ok.stdout.includes(`ok    ${r.id}: ${said}\n`), `${r.id}: ${said}`)
    }
    // A size, a hash, a missing file, a licence's blob and a licence's text, each failed by name.
    edit<Listed[]>(dir, 'tree-q2b.json', (tree) => {
      gguf(tree).oid = '0'.repeat(64)
    })
    edit<Listed[]>(dir, 'tree-q9b.json', (tree) => {
      gguf(tree).size += 1
    })
    const t397 = JSON.parse(readFileSync(join(dir, 'tree-q397b-a17b.json'), 'utf8'))
    writeFileSync(join(dir, 'tree-q397b-a17b.json'), JSON.stringify(t397.slice(0, -1)))
    writeFileSync(join(dir, 'source-q4b.json'), JSON.stringify([{ type: 'file', oid: 'z'.repeat(40), size: 11_544, path: 'LICENSE' }]))
    const lic = readFileSync(join(dir, 'licence-q27b'))
    lic[200] ^= 1
    writeFileSync(join(dir, 'licence-q27b'), lic)
    const no = run('check', '--from', dir)
    assert.equal(no.status, 1)
    assert.match(no.stdout, /FAIL {2}q2b: Qwen_Qwen3\.5-2B-Q4_K_M\.gguf is listed at 1396198496 bytes, sha256 0{64}; the pin says/)
    assert.match(no.stdout, /FAIL {2}q9b: Qwen_Qwen3\.5-9B-Q4_K_M\.gguf is listed at 6169341985 bytes/)
    assert.match(no.stdout, /FAIL {2}q397b-a17b: bartowski\/Qwen_Qwen3\.5-397B-A17B-GGUF at 69ed2f05\S+ lists no \S+-00007-of-00007\.gguf/)
    assert.match(no.stdout, /FAIL {2}q4b: Qwen\/Qwen3\.5-4B at \S+ lists its LICENSE at 11544 bytes, blob z{40}/)
    assert.match(no.stdout, new RegExp(`FAIL {2}q27b: Qwen/Qwen3\\.8-27B's LICENSE \\(11544 bytes, blob [0-9a-f]{40}\\) is not LICENSE \\(11544 bytes\\); it is, base64: ${lic.toString('base64').replace(/[+/]/g, (c) => `\\${c}`)}`))
    assert.match(no.stderr, /model_ladder: 5 check\(s\) failed/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
  // Missing fetches, and a file list or information that is not one, fail too, never pass in silence (on a folder
  // with nothing else wrong, so the exit and the count are theirs alone). A list that could not be read fails once,
  // and the statements read from it are not passed on nothing.
  const lost = fetched()
  try {
    rmSync(join(lost, 'licence-q0.8b'))
    rmSync(join(lost, 'source-q0.8b.json'))
    rmSync(join(lost, 'tree-q2b.json'))
    writeFileSync(join(lost, 'tree-q4b.json'), JSON.stringify({ error: 'Invalid rev id' }))
    rmSync(join(lost, 'root-q122b-a10b.json'))
    rmSync(join(lost, 'info-q9b.json'))
    writeFileSync(join(lost, 'source-info-q27b.json'), JSON.stringify([{ path: 'LICENSE' }]))
    writeFileSync(join(lost, 'info-q35b-a3b.json'), '<!doctype html><title>Hugging Face</title>')
    const gone = run('check', '--from', lost)
    assert.equal(gone.status, 1)
    assert.match(gone.stdout, /FAIL {2}q0\.8b: \S+source-q0\.8b\.json is missing/)
    assert.match(gone.stdout, /FAIL {2}q0\.8b: Qwen\/Qwen3\.5-0\.8B at \S+ lists no LICENSE\n/)
    assert.match(gone.stdout, /FAIL {2}q0\.8b: \S+licence-q0\.8b is missing/)
    assert.match(gone.stdout, /FAIL {2}q2b: \S+tree-q2b\.json is missing/)
    assert.match(gone.stdout, /FAIL {2}q2b: bartowski\/Qwen_Qwen3\.5-2B-GGUF at \S+ lists no Qwen_Qwen3\.5-2B-Q4_K_M\.gguf/)
    assert.match(gone.stdout, /FAIL {2}q4b: \S+tree-q4b\.json is not a file list/)
    assert.match(gone.stdout, /FAIL {2}q4b: bartowski\/Qwen_Qwen3\.5-4B-GGUF at \S+ lists no Qwen_Qwen3\.5-4B-Q4_K_M\.gguf/)
    assert.match(gone.stdout, /FAIL {2}q122b-a10b: \S+root-q122b-a10b\.json is missing/)
    assert.match(gone.stdout, /FAIL {2}q9b: \S+info-q9b\.json is missing/)
    assert.match(gone.stdout, /FAIL {2}q27b: \S+source-info-q27b\.json is not a repository's information/)
    assert.match(gone.stdout, /FAIL {2}q35b-a3b: \S+info-q35b-a3b\.json is not JSON \(/)
    const q08 = rungOf('q0.8b').source
    const notRead = `ok    q0.8b: ${q08.repo} at ${q08.revision} has no NOTICE file`
    assert.ok(!gone.stdout.includes(notRead), 'no NOTICE file is passed on a list not read')
    for (const id of ['q2b', 'q4b', 'q122b-a10b'] as const) {
      const said = `ok    ${id}: ${rungOf(id).repo} at ${rungOf(id).revision} has no licence or NOTICE file`
      assert.ok(!gone.stdout.includes(said), `${id}: no licence of its own is passed on a root list not read`)
    }
    assert.match(gone.stderr, /^model_ladder: 11 check\(s\) failed\n$/)
  } finally {
    rmSync(lost, { recursive: true, force: true })
  }
})

test('the tool checks three statements the notice makes of the repositories (no NOTICE file in Qwen\'s, no ' +
  'licence or NOTICE file of bartowski\'s own, apache-2.0 named by each), and fails each by name', () => {
  const dir = fetched()
  try {
    // A NOTICE file at an official repository's root, by any case and ending.
    edit<Listed[]>(dir, 'source-q0.8b.json', (list) => [...list, file('NOTICE', 600)])
    edit<Listed[]>(dir, 'source-q35b-a3b.json', (list) => [...list, file('notice.txt', 600)])
    // A licence or NOTICE file of bartowski's own, at the root of a rung's repository: one with its files at the
    // root (the rung's own list) and one split into a folder (the root's list fetched beside it), and each spelling.
    edit<Listed[]>(dir, 'tree-q2b.json', (list) => [...list, file('LICENSE', 11_357)])
    edit<Listed[]>(dir, 'tree-q4b.json', (list) => [...list, file('Licence.md', 11_357)])
    edit<Listed[]>(dir, 'root-q122b-a10b.json', (list) => [...list, file('NOTICE.md', 600)])
    // A root list that is not the root: it does not list the rung's folder.
    edit<Listed[]>(dir, 'root-q397b-a17b.json', (list) => list.filter((x) => x.type !== 'directory'))
    // A licence named other than apache-2.0, or none, by either repository; and information for another revision.
    edit<Info>(dir, 'info-q9b.json', (v) => {
      v.cardData = { license: 'other' }
    })
    edit<Info>(dir, 'source-info-q27b.json', (v) => {
      delete v.cardData
    })
    edit<Info>(dir, 'info-q0.8b.json', (v) => {
      v.sha = 'a'.repeat(40)
    })
    const no = run('check', '--from', dir)
    assert.equal(no.status, 1)
    const says = (id: RungId, text: string) => {
      assert.ok(no.stdout.includes(`FAIL  ${id}: ${text}\n`), `${id}: ${text}`)
    }
    const [q08, q2, q122, q397] = (['q0.8b', 'q2b', 'q122b-a10b', 'q397b-a17b'] as const).map(rungOf)
    const noNotice = 'the notice says it has no NOTICE file'
    says('q0.8b', `${q08.source.repo} at ${q08.source.revision} has NOTICE; ${noNotice}`)
    says('q35b-a3b', `Qwen/Qwen3.6-35B-A3B at ${rungOf('q35b-a3b').source.revision} has notice.txt; ${noNotice}`)
    const noOwn = 'the notice says it has no licence or NOTICE file of its own'
    says('q2b', `${q2.repo} at ${q2.revision} has LICENSE at its root; ${noOwn}`)
    says('q4b', `bartowski/Qwen_Qwen3.5-4B-GGUF at ${rungOf('q4b').revision} has Licence.md at its root; ${noOwn}`)
    says('q122b-a10b', `${q122.repo} at ${q122.revision} has NOTICE.md at its root; ${noOwn}`)
    says('q397b-a17b', 'root-q397b-a17b.json lists no folder Qwen_Qwen3.5-397B-A17B-Q4_K_M, ' +
      `so it is not the root of ${q397.repo} at ${q397.revision}`)
    const apache = 'the notice says apache-2.0'
    says('q9b', `bartowski/Qwen_Qwen3.5-9B-GGUF at ${rungOf('q9b').revision} names its licence as "other"; ${apache}`)
    says('q27b', `Qwen/Qwen3.8-27B at ${rungOf('q27b').source.revision} names its licence as nothing; ${apache}`)
    const other = 'a'.repeat(40)
    says('q0.8b', `info-q0.8b.json is ${q08.repo}'s information at revision ${other}, not at ${q08.revision}`)
    assert.match(no.stderr, /^model_ladder: 9 check\(s\) failed\n$/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('the tool hashes a rung\'s files whole, and names what it fetches: Hugging Face only, at the pinned revisions', () => {
  const plan = run('plan')
  assert.equal(plan.status, 0)
  const lines = plan.stdout.trimEnd().split('\n').map((l) => l.split('\t'))
  // Five fetches a rung, and a sixth, the root's list, for the two split into a folder.
  assert.equal(lines.length, LADDER.length * 5 + 2)
  // Every address on Hugging Face, each at its own rung's pinned revision of its own repository.
  const api = 'https://huggingface.co/api/models'
  assert.deepEqual(lines, LADDER.flatMap((r) => {
    const dir = r.files[0].path.includes('/') ? `/${r.files[0].path.split('/')[0]}` : ''
    return [
      [`tree-${r.id}.json`, `${api}/${r.repo}/tree/${r.revision}${dir}`],
      ...(dir ? [[`root-${r.id}.json`, `${api}/${r.repo}/tree/${r.revision}`]] : []),
      [`info-${r.id}.json`, `${api}/${r.repo}/revision/${r.revision}`],
      [`source-${r.id}.json`, `${api}/${r.source.repo}/tree/${r.source.revision}`],
      [`source-info-${r.id}.json`, `${api}/${r.source.repo}/revision/${r.source.revision}`],
      [`licence-${r.id}`, `https://huggingface.co/${r.source.repo}/resolve/${r.source.revision}/LICENSE`],
    ]
  }))
  assert.ok(lines.some(([n, u]) => n === 'tree-q397b-a17b.json' && u.endsWith('/tree/69ed2f05fdcea0e9a880dd4c518be64c01663157/Qwen_Qwen3.5-397B-A17B-Q4_K_M')))
  assert.deepEqual(lines.filter(([n]) => n.startsWith('root-')).map(([n, u]) => [n, u.slice(api.length)]), [
    ['root-q122b-a10b.json', `/${rungOf('q122b-a10b').repo}/tree/${rungOf('q122b-a10b').revision}`],
    ['root-q397b-a17b.json', '/bartowski/Qwen_Qwen3.5-397B-A17B-GGUF/tree/69ed2f05fdcea0e9a880dd4c518be64c01663157'],
  ])
  assert.equal(new Set(lines.map(([n]) => n)).size, lines.length, 'no two fetches under one name')
  const r122 = rungOf('q122b-a10b')
  const files = run('files', '--rung', 'q122b-a10b').stdout.trimEnd().split('\n').map((l) => l.split('\t'))
  assert.deepEqual(files, r122.files.map((f) => [f.path.split('/')[1], `https://huggingface.co/${r122.repo}/resolve/${r122.revision}/${f.path}`]))
  assert.match(run('files', '--rung', 'q1b').stderr, /--rung takes one of q0\.8b, /)
  // hash: a stand-in rung file of the wrong bytes fails by name, and a missing one too.
  const dir = mkdtempSync(join(tmpdir(), 'ladder-hash-'))
  try {
    writeFileSync(join(dir, 'Qwen_Qwen3.5-0.8B-Q4_K_M.gguf'), 'not the model')
    const h = run('hash', '--rung', 'q0.8b', '--from', dir)
    assert.equal(h.status, 1)
    assert.match(h.stdout, /FAIL {2}q0\.8b: Qwen_Qwen3\.5-0\.8B-Q4_K_M\.gguf {2}13 bytes {2}sha256 [0-9a-f]{64}; the pin says 579615840 bytes/)
    assert.match(h.stderr, /^model_ladder: 1 check\(s\) failed\n$/)
    const gone = run('hash', '--rung', 'q2b', '--from', dir)
    assert.equal(gone.status, 1)
    assert.match(gone.stdout, /FAIL {2}\S+Qwen_Qwen3\.5-2B-Q4_K_M\.gguf is missing/)
    assert.match(gone.stderr, /^model_ladder: 1 check\(s\) failed\n$/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('the workflow asks Hugging Face for every pin and licence and checks them with the tool, with no step that can skip', () => {
  const wf = read('.github/workflows/model-ladder.yml')
  for (const p of ['src/09_Cognition/modelLadder.ts', 'tools/web/modelLadder.mjs', 'third_party/model-ladder/**', '.gitattributes', '.github/workflows/model-ladder.yml']) {
    assert.ok(wf.includes(`      - ${p}\n`), `a pull request that touches ${p} runs it`)
  }
  assert.match(wf, /node tools\/web\/modelLadder\.mjs plan > "\$RUNNER_TEMP\/plan\.tsv"/)
  assert.match(wf, /run: node tools\/web\/modelLadder\.mjs check --from "\$RUNNER_TEMP\/ladder"\n/)
  assert.match(wf, /run: node tools\/web\/modelLadder\.mjs hash --rung "\$RUNG" --from "\$RUNNER_TEMP\/files"\n/)
  assert.match(wf, /rung: \[q0\.8b, q2b\]/)
  assert.doesNotMatch(wf, /continue-on-error|\|\||^\s+if:/m)
  const hosts = [...wf.matchAll(/https?:\/\/([^/\s"']+)/g)].map((x) => x[1])
  assert.deepEqual(hosts, [], 'the workflow names no address of its own: the tool gives every one')
  assert.equal((wf.match(/curl --proto '=https' --tlsv1\.2 -sSfL/g) ?? []).length, 2)
})
