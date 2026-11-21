// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the ladder of local models every build chooses from, smallest to biggest, and the
 * one rule that picks a rung for a machine: the biggest the machine can just about run, by its memory and how fast it
 * would answer, so a phone gets a small one and a server with several big GPUs gets the biggest. Every rung is a
 * licence-clean model (the Apache License 2.0, nothing added: third_party/model-ladder/ holds the texts and the
 * notice), pinned here by the Hugging Face repository and revision it comes from and each file's exact size and SHA-256,
 * the only place a build may fetch a model from (decided 2026-11-21: Hugging Face only, pinned and hash-checked). The
 * model-ladder workflow checks every pin against Hugging Face, and each official repository's licence text against the
 * copy here, byte for byte.
 * Everything here is a pure function of what it is given: the readings (memory, bandwidth) and what a build can get
 * come from the caller, and nothing here fetches, stores or loads, nor names an address (the page's air gap admits
 * none off this machine: airgap.test.ts); the address of each file at its pinned revision is the workflow tool's
 * (tools/web/modelLadder.mjs fileUrl).
 * What breaks if it is removed? Every build is back to the one model it was built with, whatever the machine.
 *
 * The rule (pickRung), with every number a starting value the MANUAL names as one:
 * - What a rung needs: its weights, its context's key-value cache (only one layer in four of these models keeps one:
 *   kvBytes), its fixed per-sequence state, and working memory (WORK_BYTES, or WORK_SHARE of the weights if more).
 * - What the machine gives: on GPUs, the free memory less max(1 GiB, 10%) and less what the city itself holds there;
 *   in system memory, what is available less max(2 GiB, 15%) (a server: 3 GiB, 20%); on a phone, whose memory is
 *   shared, 45% of all it has, and nothing else.
 * - Where it would sit: all on GPUs when it fits there; else, where the runtime can split and the GPUs hold at least
 *   the cache, the state and working memory, its weights between GPUs and system memory (the weights fill what is left
 *   on the GPUs first, a mixture of experts like any other, and each token's reads split in the same proportion);
 *   else all in system memory.
 * - How fast: bytes read a token (the weights times the share of parameters active a token) over the memory bandwidth
 *   where they sit. Below 1.5 times the floor (8 tokens a second on a desktop, 5 on a phone, 15 on a server) it is
 *   too slow. Bandwidths not read are taken as DEFAULT_BANDWIDTH, a careful guess.
 * - The pick: the biggest rung the build can get that fits and is fast enough, no higher than the cap a crash or a
 *   slow run set (a note written before each load is stepped down from after a crash, and the cap never rises by
 *   itself), then stepped down once more for each step the caller asks.
 */

export const GIB = 2 ** 30
export const MIB = 2 ** 20

/** One file of a rung: its path in the repository (a split model's parts are in order), size and SHA-256. */
export interface RungFile {
  readonly path: string
  readonly bytes: number
  readonly sha256: string
}

/** The licence text a rung's official repository carries: the file here and the git blob id Hugging Face gives it. */
export interface RungLicence {
  /** The file under third_party/model-ladder/. */
  readonly file: string
  /** The official repository's LICENSE at `revision`: its size and git blob id, which the copy here must equal. */
  readonly bytes: number
  readonly blob: string
}

export type RungId = 'q0.8b' | 'q2b' | 'q4b' | 'q9b' | 'q27b' | 'q35b-a3b' | 'q122b-a10b' | 'q397b-a17b'

/** One rung of the ladder. */
export interface Rung {
  readonly id: RungId
  /** The model's name, as plain fact (never as the product's own name). */
  readonly title: string
  /** The GGUF files: the repository on Hugging Face and the revision pinned there. */
  readonly repo: string
  readonly revision: string
  readonly files: readonly RungFile[]
  /** Every file together. */
  readonly bytes: number
  /** The model's official repository, at the revision whose licence was read. */
  readonly source: { readonly repo: string; readonly revision: string }
  readonly licence: RungLicence
  /** Parameters in billions: all of them, and those active a token (fewer in a mixture of experts). */
  readonly params: number
  readonly active: number
  /** Layers, those with a key-value cache (one in four: the rest keep a fixed state), and the cache's shape. */
  readonly layers: number
  readonly kvLayers: number
  readonly kvHeads: number
  readonly headDim: number
  /** The fixed state a sequence keeps in the other layers, bytes (an estimate from the model's config, f32). */
  readonly stateBytes: number
  /** True for a mixture of experts. */
  readonly experts: boolean
  /** Whether its chat template thinks by default: the bigger rungs must be sent enable_thinking=false. */
  readonly thinksByDefault: boolean
}

/** The licence text seven of the official repositories carry, and the one Qwen/Qwen3.6-35B-A3B carries. */
const APACHE = Object.freeze({ file: 'LICENSE', bytes: 11_544, blob: 'f938136e3adacfd92be087f6e113b5d6d97f678f' })
const APACHE_35B = Object.freeze({ file: 'LICENSE.Qwen3.6-35B-A3B', bytes: 11_343, blob: '1d5180a42f1c3383ba7c7bd0a50f0837ef0168df' })

function rung(r: Omit<Rung, 'bytes' | 'kvLayers'>): Rung {
  return Object.freeze({
    ...r,
    files: Object.freeze(r.files.map((f) => Object.freeze({ ...f }))),
    source: Object.freeze({ ...r.source }),
    bytes: r.files.reduce((a, f) => a + f.bytes, 0),
    kvLayers: r.layers / 4,
  })
}

/**
 * The ladder, smallest first: Alibaba Cloud's Qwen3.5 family (and the two later models of the same architecture at
 * 27B and 35B), each at Q4_K_M as quantized by bartowski, served unchanged. All Apache-2.0, Copyright 2026 Alibaba
 * Cloud, none gated. llama.cpp names their architecture qwen35 (qwen35moe for a mixture of experts).
 */
export const LADDER: readonly Rung[] = Object.freeze([
  rung({
    id: 'q0.8b', title: 'Qwen3.5 0.8B',
    repo: 'bartowski/Qwen_Qwen3.5-0.8B-GGUF', revision: 'f36b1ea49a332ede8fe5f389bbf5b3575ef71f48',
    files: [{ path: 'Qwen_Qwen3.5-0.8B-Q4_K_M.gguf', bytes: 579_615_840, sha256: 'fb044e93939a70469c905781334f5de1e6c8b608ced6cbc8c9249bd4127d9526' }],
    source: { repo: 'Qwen/Qwen3.5-0.8B', revision: '2fc06364715b967f1860aea9cf38778875588b17' }, licence: APACHE,
    params: 0.8, active: 0.8, layers: 24, kvHeads: 2, headDim: 256, stateBytes: 19 * MIB, experts: false, thinksByDefault: false,
  }),
  rung({
    id: 'q2b', title: 'Qwen3.5 2B',
    repo: 'bartowski/Qwen_Qwen3.5-2B-GGUF', revision: '7d26695454df6de5fbcce2e58681e62dae06ce43',
    files: [{ path: 'Qwen_Qwen3.5-2B-Q4_K_M.gguf', bytes: 1_396_198_496, sha256: '57a1085840f497d764a7fc5d346922dbde961efb54cc792ea81d694fd846a1d8' }],
    source: { repo: 'Qwen/Qwen3.5-2B', revision: '15852e8c16360a2fea060d615a32b45270f8a8fc' }, licence: APACHE,
    params: 2, active: 2, layers: 24, kvHeads: 2, headDim: 256, stateBytes: 19 * MIB, experts: false, thinksByDefault: false,
  }),
  rung({
    id: 'q4b', title: 'Qwen3.5 4B',
    repo: 'bartowski/Qwen_Qwen3.5-4B-GGUF', revision: '4168f45a16a1290d65a4ec0fa312ae917a4c15d6',
    files: [{ path: 'Qwen_Qwen3.5-4B-Q4_K_M.gguf', bytes: 3_013_027_808, sha256: '13c16f426047e2de38cd075bdade4a7bcbc8c774384876f677740cda65f8a983' }],
    source: { repo: 'Qwen/Qwen3.5-4B', revision: '851bf6e806efd8d0a36b00ddf55e13ccb7b8cd0a' }, licence: APACHE,
    params: 4, active: 4, layers: 32, kvHeads: 4, headDim: 256, stateBytes: 50 * MIB, experts: false, thinksByDefault: true,
  }),
  rung({
    id: 'q9b', title: 'Qwen3.5 9B',
    repo: 'bartowski/Qwen_Qwen3.5-9B-GGUF', revision: '182be2fd6c7bc44887d88a91cb03ff009cc9f549',
    files: [{ path: 'Qwen_Qwen3.5-9B-Q4_K_M.gguf', bytes: 6_169_341_984, sha256: 'd784ce9eda1a5a7b51e8f705a9e6310844bf4f173654d115823c775fdea56d43' }],
    source: { repo: 'Qwen/Qwen3.5-9B', revision: 'c202236235762e1c871ad0ccb60c8ee5ba337b9a' }, licence: APACHE,
    params: 9, active: 9, layers: 32, kvHeads: 4, headDim: 256, stateBytes: 50 * MIB, experts: false, thinksByDefault: true,
  }),
  rung({
    id: 'q27b', title: 'Qwen3.8 27B',
    repo: 'bartowski/Qwen3.8-27B-GGUF', revision: '87410e7b9a5c21e6ca70c0c9cc5237de909fe621',
    files: [{ path: 'Qwen3.8-27B-Q4_K_M.gguf', bytes: 17_442_399_968, sha256: '880a52af8317974f7b4b064a6bc29ff49e188b91aa218e08eea3078b6b1cc673' }],
    source: { repo: 'Qwen/Qwen3.8-27B', revision: '37561816e66b5b9153b1b64c10968c18c1e6f4a0' }, licence: APACHE,
    params: 27, active: 27, layers: 64, kvHeads: 4, headDim: 256, stateBytes: 150 * MIB, experts: false, thinksByDefault: true,
  }),
  rung({
    id: 'q35b-a3b', title: 'Qwen3.6 35B-A3B',
    repo: 'bartowski/Qwen_Qwen3.6-35B-A3B-GGUF', revision: '5c2410d71524f4f72b023ce8daf7a80528226d5f',
    files: [{ path: 'Qwen_Qwen3.6-35B-A3B-Q4_K_M.gguf', bytes: 22_285_080_192, sha256: 'b46fedd33e0bfb0cae308aa3c158d0a4b2c4a1d2185a1ed6f093cdaf39064772' }],
    source: { repo: 'Qwen/Qwen3.6-35B-A3B', revision: '345d467b117d1fd5eda9b879a5988de9ae5f47a7' }, licence: APACHE_35B,
    params: 35, active: 3, layers: 40, kvHeads: 2, headDim: 256, stateBytes: 63 * MIB, experts: true, thinksByDefault: true,
  }),
  rung({
    id: 'q122b-a10b', title: 'Qwen3.5 122B-A10B',
    repo: 'bartowski/Qwen_Qwen3.5-122B-A10B-GGUF', revision: 'fec8b222a2eddc3346d6b6d7f7c85efea93cd6bf',
    files: [
      { path: 'Qwen_Qwen3.5-122B-A10B-Q4_K_M/Qwen_Qwen3.5-122B-A10B-Q4_K_M-00001-of-00002.gguf', bytes: 39_925_205_312, sha256: 'e6f74fc4e5ff7da7888cb0a135f9fafbf1265b748f5db9f72c7794061a333843' },
      { path: 'Qwen_Qwen3.5-122B-A10B-Q4_K_M/Qwen_Qwen3.5-122B-A10B-Q4_K_M-00002-of-00002.gguf', bytes: 37_691_305_984, sha256: '1c07a0f86507ad661830a2c317f9c4450e40a836bf9133225926054ab0722316' },
    ],
    source: { repo: 'Qwen/Qwen3.5-122B-A10B', revision: 'dc4d348443bc740c68e2d77492492c11606384d5' }, licence: APACHE,
    params: 122, active: 10, layers: 48, kvHeads: 2, headDim: 256, stateBytes: 149 * MIB, experts: true, thinksByDefault: true,
  }),
  rung({
    id: 'q397b-a17b', title: 'Qwen3.5 397B-A17B',
    repo: 'bartowski/Qwen_Qwen3.5-397B-A17B-GGUF', revision: '69ed2f05fdcea0e9a880dd4c518be64c01663157',
    files: [
      { path: 'Qwen_Qwen3.5-397B-A17B-Q4_K_M/Qwen_Qwen3.5-397B-A17B-Q4_K_M-00001-of-00007.gguf', bytes: 38_976_606_304, sha256: '4604c9783eae2b962fa02e52161c65ced32003fa93f7fce358c1c52878df75b4' },
      { path: 'Qwen_Qwen3.5-397B-A17B-Q4_K_M/Qwen_Qwen3.5-397B-A17B-Q4_K_M-00002-of-00007.gguf', bytes: 39_507_125_984, sha256: '47c0b3cbaf536cc22ec8b2e831ffde2893303d900a2cb46495c6106dc04cc862' },
      { path: 'Qwen_Qwen3.5-397B-A17B-Q4_K_M/Qwen_Qwen3.5-397B-A17B-Q4_K_M-00003-of-00007.gguf', bytes: 38_890_068_064, sha256: 'ff4dde98a9236d5d0a1a5032b0b22ff8ef05713550973db96b34b1171002f347' },
      { path: 'Qwen_Qwen3.5-397B-A17B-Q4_K_M/Qwen_Qwen3.5-397B-A17B-Q4_K_M-00004-of-00007.gguf', bytes: 38_950_430_432, sha256: '5b366aaf5dc8ce4bcb8d4e4d4ee93d0df23e891c74244c7797eccf5b93bfb109' },
      { path: 'Qwen_Qwen3.5-397B-A17B-Q4_K_M/Qwen_Qwen3.5-397B-A17B-Q4_K_M-00005-of-00007.gguf', bytes: 39_464_065_120, sha256: '64637a7f5b2a2ee3d242f3a97def536af41896310c131c09e098f403eadba47f' },
      { path: 'Qwen_Qwen3.5-397B-A17B-Q4_K_M/Qwen_Qwen3.5-397B-A17B-Q4_K_M-00006-of-00007.gguf', bytes: 39_928_649_440, sha256: '9c037c5853e5ed404c4fb95fa01ed80f12af378849c541caa67756c3eaebe67b' },
      { path: 'Qwen_Qwen3.5-397B-A17B-Q4_K_M/Qwen_Qwen3.5-397B-A17B-Q4_K_M-00007-of-00007.gguf', bytes: 12_542_115_808, sha256: 'f041520dc7bc47084823f79597d2228ac233c2df20f744b761bd1cf26e91c3df' },
    ],
    source: { repo: 'Qwen/Qwen3.5-397B-A17B', revision: '8472618112abcbd45acbcdc58436aff4233c23f7' }, licence: APACHE,
    params: 397, active: 17, layers: 60, kvHeads: 2, headDim: 256, stateBytes: 186 * MIB, experts: true, thinksByDefault: true,
  }),
])

/** The rung by its id. */
export function rungOf(id: RungId): Rung {
  const r = LADDER.find((x) => x.id === id)
  if (!r) throw new RangeError(`no rung ${String(id)}`)
  return r
}

/** The key-value cache for `ctx` tokens at f16: keys and values, in the layers that keep one. */
export function kvBytes(r: Rung, ctx: number): number {
  return 2 * r.kvLayers * r.kvHeads * r.headDim * 2 * ctx
}

/** Starting values: working memory, the larger of a fixed amount and a share of the weights. */
export const WORK_BYTES = 512 * MIB
export const WORK_SHARE = 0.05

/** What a rung needs with `ctx` tokens of context, all together, bytes. */
export function needBytes(r: Rung, ctx: number): number {
  return r.bytes + kvBytes(r, ctx) + r.stateBytes + Math.max(WORK_BYTES, WORK_SHARE * r.bytes)
}

export type MachineKind = 'phone' | 'desktop' | 'server'

/** Starting values: the context each kind of machine is given, tokens. */
export const CONTEXT: Readonly<Record<MachineKind, number>> = Object.freeze({ phone: 4096, desktop: 8192, server: 32768 })
/** Starting values: slower than this many tokens a second is too slow; a pick must reach SPEED_MARGIN times it. */
export const SPEED_FLOOR: Readonly<Record<MachineKind, number>> = Object.freeze({ phone: 5, desktop: 8, server: 15 })
export const SPEED_MARGIN = 1.5
/**
 * Starting values, bytes a second, used where the caller read no bandwidth: a careful guess for each place, below
 * what most machines of the kind reach (a dual-channel desktop's memory, a phone's shared memory, a mid-range GPU, a
 * server's many channels).
 */
export const DEFAULT_BANDWIDTH = Object.freeze({ ram: 40e9, phone: 40e9, gpu: 200e9, server: 150e9 })
/** Starting values: what is held back on GPUs (the larger of the two), in system memory, and a phone's share. */
export const GPU_KEEP = Object.freeze({ bytes: GIB, share: 0.1 })
export const RAM_KEEP: Readonly<Record<'desktop' | 'server', { bytes: number; share: number }>> = Object.freeze({
  desktop: Object.freeze({ bytes: 2 * GIB, share: 0.15 }),
  server: Object.freeze({ bytes: 3 * GIB, share: 0.2 }),
})
export const PHONE_SHARE = 0.45

/** What the caller read of the machine, and what the build can do. Bytes and bytes a second throughout. */
export interface Machine {
  readonly kind: MachineKind
  /**
   * Free memory on the GPUs the runtime can use, summed (absent: no GPU it can use). An integrated GPU's memory is
   * system memory: it is given as ramAvailable, not here.
   */
  readonly gpuFree?: number
  readonly gpuBandwidth?: number
  /** What the city itself holds on those GPUs while the model runs beside it. */
  readonly cityGpu?: number
  /** System memory available now; a phone's total (its memory is shared). */
  readonly ramAvailable?: number
  readonly ramTotal?: number
  readonly ramBandwidth?: number
  /** Whether the runtime can split weights between GPUs and system memory (llama.cpp can; the page's cannot). */
  readonly split?: boolean
  /**
   * The biggest model, all files, the runtime loads where it will place it; the caller gives the limit for that
   * placement (the page's are inPagePlan.ts LIMITS: 3.75 GB on a desktop's processor, none on its GPU, the smaller
   * of 2 GB and 40% of memory on a phone).
   */
  readonly ceiling?: number
  /** The rungs this build can get (carried, or allowed to fetch). */
  readonly offered: readonly RungId[]
  /** The cap a crash or a slow run set: no rung above it. */
  readonly cap?: RungId
  /** Steps down from the pick, asked by the caller. */
  readonly down?: number
}

export type Placement = 'gpu' | 'split' | 'memory'

/** How a rung would sit on the machine, what it needs and has, and how fast it would answer. */
export interface Fit {
  readonly id: RungId
  readonly need: number
  readonly placement: Placement | null
  /** Estimated tokens a second (0 when it does not fit). */
  readonly speed: number
  /** Why it is not picked, in plain words; null when it could be. */
  readonly refusal: string | null
}

/** The pick: the rung (null when none), how it sits, and every rung's fit, smallest first, for the readout. */
export interface Pick {
  readonly rung: Rung | null
  readonly fit: Fit | null
  readonly fits: readonly Fit[]
}

const gb = (n: number) => `${(n / 1e9).toFixed(1)} GB`
const nonNeg = (n: number | undefined): number => (typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : 0)

/** The GPUs' room for a model: free less max(1 GiB, 10%) and less the city's. */
export function gpuRoom(m: Machine): number {
  const free = nonNeg(m.gpuFree)
  return Math.max(0, free - Math.max(GPU_KEEP.bytes, GPU_KEEP.share * free) - nonNeg(m.cityGpu))
}

/** System memory's room for a model: a phone's share of all it has; else what is available less what is held back. */
export function memoryRoom(m: Machine): number {
  if (m.kind === 'phone') return PHONE_SHARE * (nonNeg(m.ramTotal) || nonNeg(m.ramAvailable))
  const avail = nonNeg(m.ramAvailable)
  const keep = RAM_KEEP[m.kind]
  return Math.max(0, avail - Math.max(keep.bytes, keep.share * avail))
}

/** How `r` would sit on `m` and how fast it would answer; refusal says why not. */
export function fitOf(r: Rung, m: Machine): Fit {
  const ctx = CONTEXT[m.kind]
  const need = needBytes(r, ctx)
  const no = (refusal: string): Fit => ({ id: r.id, need, placement: null, speed: 0, refusal })
  if (!m.offered.includes(r.id)) return no('this build cannot get it')
  const ceiling = nonNeg(m.ceiling)
  if (m.ceiling !== undefined && r.bytes > ceiling) return no(`its ${gb(r.bytes)} is over what this runtime loads (${gb(ceiling)})`)
  const gpu = m.kind === 'phone' ? 0 : gpuRoom(m)
  const mem = memoryRoom(m)
  const gpuBw = nonNeg(m.gpuBandwidth) || DEFAULT_BANDWIDTH.gpu
  const memBw = nonNeg(m.ramBandwidth) || (m.kind === 'phone' ? DEFAULT_BANDWIDTH.phone : m.kind === 'server' ? DEFAULT_BANDWIDTH.server : DEFAULT_BANDWIDTH.ram)
  // Bytes read a token: the weights times the share of parameters active a token.
  const perToken = r.bytes * (r.active / r.params)
  // The cache, the state and working memory stay on the GPUs when split; the weights fill what is left there first.
  const rest = need - r.bytes
  let placement: Placement
  let onGpu: number
  if (gpu > 0 && need <= gpu) {
    placement = 'gpu'
    onGpu = 1
  } else if (m.split && gpu > rest && need <= gpu + mem) {
    placement = 'split'
    onGpu = Math.min(1, (gpu - rest) / r.bytes)
  } else if (need <= mem) {
    placement = 'memory'
    onGpu = 0
  } else if (m.split && gpu > 0 && gpu <= rest && need <= gpu + mem) {
    return no(`its working memory does not fit the GPUs' ${gb(gpu)}, and the rest of this machine's memory is too small for it alone`)
  } else {
    const room = m.split ? gpu + mem : Math.max(gpu, mem)
    return no(`it needs ${gb(need)}; this machine has room for ${gb(room)}`)
  }
  const seconds = perToken * (onGpu / gpuBw + (1 - onGpu) / memBw)
  const speed = seconds > 0 ? 1 / seconds : 0
  const floor = SPEED_FLOOR[m.kind] * SPEED_MARGIN
  if (speed < floor) return { id: r.id, need, placement, speed, refusal: `it would answer at about ${speed.toFixed(1)} tokens a second; the floor here is ${floor}` }
  return { id: r.id, need, placement, speed, refusal: null }
}

/**
 * The biggest rung `m` can get, fits and runs fast enough, no higher than its cap, then `down` rungs lower among those
 * that fit (never below the smallest that fits). Null when none fits. A cap that names no rung (a note read back
 * damaged) caps at the smallest: the careful reading, until the cap is cleared.
 */
export function pickRung(m: Machine): Pick {
  const named = LADDER.findIndex((r) => r.id === m.cap)
  const capAt = m.cap === undefined ? LADDER.length - 1 : Math.max(0, named)
  const fits = LADDER.map((r, i): Fit => {
    const f = fitOf(r, m)
    return i > capAt && f.refusal === null ? { ...f, refusal: 'a crash or a slow run capped the ladder below it' } : f
  })
  const ok = fits.map((f, i) => (f.refusal === null ? i : -1)).filter((i) => i >= 0)
  if (ok.length === 0) return { rung: null, fit: null, fits }
  const down = Math.max(0, Math.floor(nonNeg(m.down)))
  const at = ok[Math.max(0, ok.length - 1 - down)]
  return { rung: LADDER[at], fit: fits[at], fits }
}

/** The rung one below `id` (the cap after a crash or a slow run on it), or null below the smallest. */
export function below(id: RungId): RungId | null {
  const i = LADDER.findIndex((r) => r.id === id)
  return i > 0 ? LADDER[i - 1].id : null
}
