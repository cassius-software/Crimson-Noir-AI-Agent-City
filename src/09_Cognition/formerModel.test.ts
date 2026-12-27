// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It holds a returning visitor's page to its word once the model its source served moved
 * on (siteModel.ts RETIRED: the web copy's Qwen2.5 0.5B, the Windows app's and the launcher's Qwen2.5 1.5B), over the
 * real in-page mind (inPage.ts), the real record and start (siteAuto.ts) and the real job (siteJob.ts), with a fake
 * runtime, a fake model store two minds can share (two tabs of one origin) and fake Web Locks:
 * - the record says which pin it was written under, so a Stop, tries that ended short or pages that closed about the
 *   former model never hold the current one back, and a hold under the current pin still does;
 * - a hold under the current pin while the former model is the page's model file: Sloane's card's rule offers the
 *   button it names, under her reply (siteOffer.ts, siteAuto.ts formerInUse);
 * - the page's own keep never cuts off an answer the former model is giving: the pin is chosen and kept at once, so
 *   a page closed or a city halted meanwhile has it chosen next time, and only the switch waits for the answers and
 *   loads in flight (inPage.ts adopt with idle, chooseWhenIdle, pending); an answer whose list of kept files was
 *   read across the keep runs on the pin; a tap meanwhile stops what runs on the former model but not an answer
 *   asked of the pin, a choice of another file wins (a choice of the former model stops what was asked of the pin),
 *   a forget of the former model stops only what runs on it, a forget of the pin stops what was asked of it and
 *   leaves the former model loaded, the console's unload makes no switch and starts no load, a pin whose load failed
 *   meanwhile is not loaded again on its own, a former model whose load failed meanwhile refuses nothing asked of the
 *   pin (nor shows in the runtime row while the pin is chosen), a forget of a file asked of that is neither in use
 *   nor switched to stops what was asked of it, a phone's unload in the background or a runtime that stops
 *   meanwhile says the next ask loads the pin, and the former copy is not forgotten while this tab still answers
 *   with it (siteAuto.ts FormerHost using);
 * - the former copy is forgotten only once the pin has loaded on this device (siteAuto.ts createLoadedMark), by that
 *   load or a later start, and a pin that never loads leaves it kept;
 * - a former model another tab of this build has chosen or loaded is never forgotten under it where the browser has
 *   Web Locks (each mind holds a shared Web Lock named after its file: inPage.ts othersUse), and is once that tab
 *   lets it go;
 * - a choice of a former model's file that is no longer kept heals to the source's current pin where that is kept
 *   (siteAuto.ts healChoice), from the mind's first list, instead of every answer failing.
 * Each test fails against the code before these rules (the record named no pin, forgetFormer asked nothing of a load
 * or another tab, adopt chose at once and unloaded the model in use, the mind had no heal).
 * What breaks if it is removed? A returning visitor could be held back from the new model for good, have an answer
 * cut off by a download they did not ask for, lose the model that ran here for one that will not, or have another
 * tab's model deleted under it, with no test going red.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { AnswerRequest } from '../07_Execute_Actions/operator.ts'
import * as inPage from './inPage.ts'
import { createInPageMind, type ChatOptions, type ChatResult, type InPageDeps, type InPageRuntime } from './inPage.ts'
import { CognitionError } from './localCompute.ts'
import { GONE, type KeptModel, type ModelStore } from './modelStore.ts'
// The rules these tests are about are read off their modules, so a rule that is missing fails its own test only.
import * as auto from './siteAuto.ts'
import { AUTO_KEY, SAID_NOT_NOW, STOPPED, createAutoRecord, createSiteAuto, ownModel } from './siteAuto.ts'
import { forgetFormer, keepReplacing, tidyFormer } from './siteAuto.ts'
import type { AutoFacts, AutoHost, AutoStore, FormerHost } from './siteAuto.ts'
import { createSiteJob } from './siteJob.ts'
import * as offers from './siteOffer.ts'
import { APP_MODEL, RETIRED, SITE_MODEL } from './siteModel.ts'

/** A kept model of `pin`'s name and size (a former pin or a current one), kept at `at`. */
const keptOf = (id: string, pin: { file: string; bytes: number }, at: number): KeptModel => Object.freeze({
  id, name: pin.file, files: [{ name: pin.file, bytes: pin.bytes }], bytes: pin.bytes, keptAt: at, durable: true,
})
/** The web copy's former model as a kept file: the old pin's name and size. */
const OLD = keptOf('old', RETIRED.site[0], 1)
/** The web copy's current pin as a kept file. */
const NEW = keptOf('new', SITE_MODEL, 2)
const CAPS = Object.freeze({
  jspi: true, mem64shared: true, simd: true, exceptions: true, isolated: true, opfs: true, webgpu: true,
  opaque: false,
})
/** A desktop without shader-f16: the model runs on the processor, and both files fit. */
const DESKTOP = Object.freeze({
  mobile: false, lite: false, gpuClass: 'discrete', cores: 8, memoryGb: 16, isolated: true, f16: false,
})
const WIFI = Object.freeze({ type: 'wifi', saveData: false, effectiveType: '4g' })
/** The line tidyFormer says once the web copy's former model is no longer kept. */
const GONE_LINE = `${OLD.name}, the model ${SITE_MODEL.file} replaces, is no longer kept in this page`

/** Lets every pending callback run. */
const flush = async (n = 20): Promise<void> => {
  for (let i = 0; i < n; i++) await new Promise((r) => setImmediate(r))
}
/** A promise settled from outside. */
function deferred<T>() {
  let resolve!: (v: T) => void
  let reject!: (e: unknown) => void
  const promise = new Promise<T>((a, b) => { resolve = a; reject = b })
  return { promise, resolve, reject }
}
/** The page's local storage in memory. */
function memStore(): AutoStore & { map: Map<string, string> } {
  const map = new Map<string, string>()
  return {
    map,
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => { map.set(k, v) },
    removeItem: (k) => { map.delete(k) },
  }
}

/** One origin's model store (its private file system), shared by every tab's mind: `models` newest first. */
function sharedStore(models: KeptModel[]) {
  const s = { models: [...models] }
  const store: ModelStore = {
    keep: async () => { throw new Error('nothing is picked in these tests') },
    list: async () => [...s.models],
    open: async (id) => {
      const m = s.models.find((k) => k.id === id)
      if (!m) throw new CognitionError('offline', GONE)
      return m.files.map((f) => new File([], f.name))
    },
    forget: async (id) => {
      const before = s.models.length
      s.models = id === undefined ? [] : s.models.filter((m) => m.id !== id)
      return before - s.models.length
    },
    forgetParts: async () => 0,
    usage: async () => null,
    storageLine: () => 'kept in this page',
  }
  return { s, store }
}

/**
 * One origin's Web Locks, shared by its tabs: `tab(n)` is tab n's navigator.locks. A shared lock is granted at once
 * and held until its callback's promise settles; query lists every tab's, as the browser does (naming no tab).
 */
function webLocks() {
  const held: { name: string; tab: number }[] = []
  return {
    held,
    tab: (n: number) => ({
      request: async (name: string, _o: { mode: 'shared' }, fn: () => Promise<void>): Promise<unknown> => {
        const entry = { name, tab: n }
        held.push(entry)
        try {
          return await fn()
        } finally {
          held.splice(held.indexOf(entry), 1)
        }
      },
      query: async () => ({ held: held.map((h) => ({ name: h.name, mode: 'shared' })), pending: [] }),
    }),
  }
}

type Chat = (c: ChatOptions) => Promise<ChatResult>
type Load = () => Promise<{ gpu: boolean; ms: number }>
/** The runtime under one tab's mind: a load as asked, and an answer of one piece unless `chat` says otherwise. */
function runtimeOf(o: { chat?: Chat; load?: Load } = {}) {
  const r = { held: false, loads: 0, unloads: 0 }
  const runtime: InPageRuntime = {
    caps: () => CAPS,
    load: async (_files, opts) => {
      r.loads++
      const v = o.load ? await o.load() : { gpu: opts.gpu, ms: 10 }
      r.held = true
      return v
    },
    chat: (_m, c) => {
      if (o.chat) return o.chat(c)
      c.onChunk({ text: 'hello' })
      return Promise.resolve({ reason: 'stop', tokens: 1 })
    },
    unload: async () => { r.unloads++; r.held = false },
    loaded: () => r.held,
    idle: async () => {},
    log: () => [],
  }
  return { r, runtime }
}

/** One tab's in-page mind over `store`, `model` chosen; its settings kept in `kept`. */
function mindOf(store: ModelStore, model: string | null, o: Partial<InPageDeps> = {}) {
  const k = { json: JSON.stringify({ model, think: false, gpu: 'auto' }) as string | null }
  const kept = { load: () => k.json, save: (v: string) => { k.json = v } }
  const mind = createInPageMind({
    runtime: () => runtimeOf().runtime,
    store, kept, env: () => DESKTOP, guard: null, locks: null,
    setTimer: () => 0, clearTimer: () => {}, now: () => 1000,
    ...o,
  })
  return { mind, kept: k }
}

const req = (): AnswerRequest => ({
  tethers: [{ agent: 7, serial: 1, skills: ['Rust'] }], prompt: 'hi', signal: new AbortController().signal,
})

/** A page for createSiteAuto, a returning visitor's on the web copy: the former model kept and chosen, on Wi-Fi. */
function returning(record: ReturnType<typeof createAutoRecord>, work: () => Promise<string>, pin = SITE_MODEL) {
  let started = 0
  const job = createSiteJob(async () => { started++; return work() })
  const facts = async (): Promise<AutoFacts> => ({
    cannot: null, provider: 'auto', own: ownModel(OLD.name, [OLD], pin, RETIRED.site), busy: null, kept: false,
    lasting: true, remembers: true, link: WIFI,
  })
  const h: AutoHost = {
    seen: async () => {}, ended: () => null, served: () => true, facts, offer: async () => ({ kept: false }),
    refusal: async () => null, link: () => WIFI, onLink: () => () => {}, offline: () => false, record, job,
    say: () => {}, now: () => 1e12,
  }
  return { run: createSiteAuto(h, pin), started: () => started }
}

test('a record written under no pin or the former one holds nothing back but the visitor\'s Stop or Not now; one under the pin does', async () => {
  // The visitor stopped the page getting the former model by itself, or said Not now to it: it does not get the
  // current one by itself either.
  const former = RETIRED.site[0].sha256
  const turnedDown: [Record<string, unknown>, string][] = [
    [{ v: 1, off: STOPPED }, STOPPED],
    [{ v: 1, pin: former, off: STOPPED, fails: 2, failedAt: 1 }, STOPPED],
    [{ v: 1, pin: former, off: SAID_NOT_NOW, fails: 2, failedAt: 1 }, SAID_NOT_NOW],
  ]
  for (const [saved, why] of turnedDown) {
    const store = memStore()
    store.map.set(AUTO_KEY, JSON.stringify(saved))
    const p = returning(createAutoRecord(store, null, SITE_MODEL), async () => 'kept')
    assert.equal(await p.run(), why, `${JSON.stringify(saved)}: the page waits for the button`)
    assert.equal(p.started(), 0)
    assert.equal(await createAutoRecord(store, null, SITE_MODEL).hold(1e12), why, 'its failures are not carried')
  }
  const held: Record<string, unknown>[] = [
    { v: 1, pin: RETIRED.site[0].sha256, off: 'the page closed while it was getting the model, twice, so it waits for the button' },
    { v: 1, fails: 3, failedAt: 1 },
    // A page that closed mid-way once before, and its mark left with no lock: it would have made two.
    { v: 1, kills: 1, mark: { at: 1, lock: null } },
  ]
  for (const saved of held) {
    const store = memStore()
    store.map.set(AUTO_KEY, JSON.stringify(saved))
    const arrived = deferred<string>()
    const p = returning(createAutoRecord(store, null, SITE_MODEL), () => arrived.promise)
    const run = p.run()
    await flush()
    assert.equal(p.started(), 1, `${JSON.stringify(saved)}: the job starts, as for a fresh visitor`)
    const mid = JSON.parse(store.map.get(AUTO_KEY) ?? 'null') as Record<string, unknown> | null
    assert.equal(mid?.pin, SITE_MODEL.sha256, 'the record is written under the current pin at its next write')
    assert.equal(mid?.off ?? mid?.fails ?? mid?.kills, undefined, 'and nothing else of the former pin\'s is carried')
    arrived.resolve('kept')
    assert.equal(await run, 'kept')
    assert.equal(store.map.get(AUTO_KEY), undefined, 'kept: nothing left in the record')
  }
  // The visitor's Stop under the current pin is remembered, as it always was.
  const store = memStore()
  store.map.set(AUTO_KEY, JSON.stringify({ v: 1, pin: SITE_MODEL.sha256, off: STOPPED }))
  const p = returning(createAutoRecord(store, null, SITE_MODEL), async () => 'kept')
  assert.equal(await p.run(), STOPPED)
  assert.equal(p.started(), 0)
  // The record is the source's own pin's: the Windows app's and the launcher's is APP_MODEL's.
  assert.equal(await createAutoRecord(store, null, APP_MODEL).hold(1e12), null, 'the web copy\'s Stop is not its')
  store.map.set(AUTO_KEY, JSON.stringify({ v: 1, pin: APP_MODEL.sha256, off: STOPPED }))
  assert.equal(await createAutoRecord(store, null, APP_MODEL).hold(1e12), STOPPED)
})

test('a hold while the former model is the page\'s file: the card\'s rule offers the tap under a reply', async () => {
  // The visitor stopped the current pin's download: the page waits for the button.
  const store = memStore()
  store.map.set(AUTO_KEY, JSON.stringify({ v: 1, pin: SITE_MODEL.sha256, off: STOPPED }))
  const p = returning(createAutoRecord(store, null, SITE_MODEL), async () => 'kept')
  assert.match(await p.run(), /waits for the button$/)
  // The former model chosen (or, with none chosen, in use) in the page: the card offers the button under her reply.
  const title = RETIRED.site[0].title
  assert.equal(offers.siteOffer('said', title), 'former', 'offered under her answer')
  assert.equal(auto.formerInUse(OLD.name, null, [OLD], RETIRED.site), RETIRED.site[0], 'chosen')
  assert.equal(auto.formerInUse(null, OLD.name, [OLD], RETIRED.site), RETIRED.site[0], 'in use with none chosen')
  for (const state of ['slow', 'failed', 'stopped', 'held']) {
    assert.equal(offers.siteOffer(state, title), 'former', state)
  }
  assert.equal(offers.siteOffer('waiting', title), null, 'not while she is answering')
  assert.equal(offers.siteOffer('refused', title), null, 'nor under words the city refused')
  assert.equal(offers.siteOffer(undefined, title), null, 'nor before any conversation')
  assert.equal(offers.siteOffer('none', null), 'none', 'no model answered: the offer in place of a reply, as before')
  assert.equal(offers.siteOffer('none', title), 'none', 'the former model did not answer either: the same')
  assert.equal(offers.siteOffer('said', null), null, 'any other model file: nothing new')
  // The former model's name at another size is the visitor's own, and the current pin is not a former model.
  assert.equal(auto.formerInUse(OLD.name, null, [{ ...OLD, bytes: 1 }], RETIRED.site), null)
  const shared = [OLD, { ...OLD, id: 'b', bytes: 1 }]
  assert.equal(auto.formerInUse(OLD.name, null, shared, RETIRED.site), null, 'a name a file of another size shares')
  assert.equal(auto.formerInUse(NEW.name, NEW.name, [NEW, OLD], RETIRED.site), null, 'the pin chosen and in use')
  assert.equal(auto.formerInUse(null, null, [OLD], RETIRED.site), null, 'kept but neither chosen nor in use')
  // The Windows app's and the launcher's former model under their own pins; not the web copy's.
  const app = keptOf('app-old', RETIRED.app[0], 1)
  assert.equal(auto.formerInUse(app.name, null, [app], RETIRED.app), RETIRED.app[0])
  assert.equal(auto.formerInUse(app.name, null, [app], RETIRED.launcher), RETIRED.launcher[0])
  assert.equal(auto.formerInUse(app.name, null, [app], RETIRED.site), null)
})

test('the page\'s own keep as the former model answers: the pin chosen and kept now, the answer ends', async () => {
  const { s, store } = sharedStore([OLD])
  const chat = deferred<ChatResult>()
  let calls = 0
  const rt = runtimeOf({
    chat: (c) => {
      calls++
      c.onChunk({ text: 'half an ' })
      return calls === 1 ? chat.promise : Promise.resolve({ reason: 'stop', tokens: 1 })
    },
  })
  const { mind, kept: saved } = mindOf(store, OLD.name, { runtime: () => rt.runtime })
  await flush()
  const answering = mind.answer(req(), () => {}).then((a) => a.text, (e: Error) => `rejected: ${e.message}`)
  await flush()
  assert.equal(rt.r.loads, 1, 'the former model loaded for the answer')
  const kept = await mind.adopt(async () => { s.models = [NEW, ...s.models]; return NEW }, { idle: true })
  assert.equal(kept, NEW)
  assert.equal(mind.settings().model, NEW.name, 'chosen at once')
  assert.equal(JSON.parse(saved.json ?? '{}').model, NEW.name, 'and that choice kept, for a page that closes now')
  assert.equal(mind.pending(), NEW.name, 'only the switch waits')
  assert.equal(mind.inUse(), OLD.name, 'the former model stays loaded for the answer under way')
  assert.equal(rt.r.unloads, 0)
  const row = `the model loaded is ${OLD.name}, not the file chosen`
  assert.ok(mind.settings().runtime?.includes(row), 'the console\'s runtime row says so')
  // An answer asked meanwhile waits its turn, then loads the pin: the former model starts nothing new.
  const next = mind.answer(req(), () => {}).then((a) => a.text)
  await flush()
  assert.equal(rt.r.loads, 1, 'nothing loads while the answer under way runs')
  chat.resolve({ reason: 'stop', tokens: 2 })
  assert.equal(await answering, 'half an ', 'the answer ran to its end')
  assert.equal(await next, 'half an ')
  assert.equal(rt.r.loads, 2, 'the answer asked meanwhile loaded the pin')
  assert.equal(mind.inUse(), NEW.name)
  assert.equal(mind.pending(), null, 'the switch made')
  assert.ok(!mind.settings().runtime?.includes('not the file chosen'))
  // With nothing asked meanwhile, the former model is unloaded once the answer ends, with no answer to stop.
  const quiet = sharedStore([OLD])
  const gate = deferred<ChatResult>()
  const rtQ = runtimeOf({ chat: (c) => { c.onChunk({ text: 'all of it' }); return gate.promise } })
  const q = mindOf(quiet.store, OLD.name, { runtime: () => rtQ.runtime })
  await flush()
  const reading = q.mind.answer(req(), () => {}).then((a) => a.text, (e: Error) => `rejected: ${e.message}`)
  await flush()
  await q.mind.adopt(async () => { quiet.s.models = [NEW, ...quiet.s.models]; return NEW }, { idle: true })
  const switched = q.mind.chooseWhenIdle(NEW.name)
  assert.equal(q.mind.chooseWhenIdle(NEW.name), switched, 'asked again: the same promise')
  gate.resolve({ reason: 'stop', tokens: 3 })
  assert.equal(await reading, 'all of it')
  assert.equal(await switched, true)
  assert.equal(q.mind.inUse(), null)
  assert.equal(rtQ.r.unloads, 1)
  // A tap keeps what it always did: chosen at once, and the answer under way stops (the visitor asked for this).
  const tap = sharedStore([OLD])
  const held = deferred<ChatResult>()
  const rtTap = runtimeOf({ chat: () => held.promise })
  const tapped = mindOf(tap.store, OLD.name, { runtime: () => rtTap.runtime })
  await flush()
  const cut = tapped.mind.answer(req(), () => {}).then(() => 'answered', (e: Error) => e.message)
  await flush()
  await tapped.mind.adopt(async () => { tap.s.models = [NEW, ...tap.s.models]; return NEW })
  assert.equal(tapped.mind.settings().model, NEW.name)
  assert.equal(tapped.mind.pending(), null)
  assert.match(await cut, /another model file was chosen/)
  // A tap while the page's own switch waits (the card's button under her reply chooses the pin again) waits for
  // nothing either: the answer under way stops, and the former model is unloaded.
  const both = sharedStore([OLD])
  const gate2 = deferred<ChatResult>()
  const rt2 = runtimeOf({ chat: () => gate2.promise })
  const page = mindOf(both.store, OLD.name, { runtime: () => rt2.runtime })
  await flush()
  const cut2 = page.mind.answer(req(), () => {}).then(() => 'answered', (e: Error) => e.message)
  await flush()
  await page.mind.adopt(async () => { both.s.models = [NEW, ...both.s.models]; return NEW }, { idle: true })
  const waiting = page.mind.chooseWhenIdle(NEW.name)
  page.mind.setModel(NEW.name)
  assert.equal(await waiting, true, 'the switch is made by the tap')
  assert.match(await Promise.race([cut2, flush().then(() => 'still answering')]), /another model file was chosen/)
  assert.equal(page.mind.inUse(), null)
  // Idle at the keep: chosen and switched at once.
  const two = sharedStore([OLD])
  const idle = mindOf(two.store, OLD.name)
  await flush()
  await idle.mind.adopt(async () => { two.s.models = [NEW, ...two.s.models]; return NEW }, { idle: true })
  assert.equal(idle.mind.settings().model, NEW.name)
  assert.equal(idle.mind.pending(), null)
  // A choice the visitor makes meanwhile wins: the switch put off is dropped.
  const three = sharedStore([OLD, { ...OLD, id: 'mine', name: 'mine.gguf' }])
  const gate3 = deferred<ChatResult>()
  const rt3 = runtimeOf({ chat: () => gate3.promise })
  const busy = mindOf(three.store, OLD.name, { runtime: () => rt3.runtime })
  await flush()
  const going = busy.mind.answer(req(), () => {}).catch(() => null)
  await flush()
  const later = busy.mind.chooseWhenIdle(NEW.name)
  busy.mind.setModel('mine.gguf')
  assert.equal(await later, false, 'superseded')
  gate3.resolve({ reason: 'stop', tokens: 0 })
  await going
  await flush()
  assert.equal(busy.mind.settings().model, 'mine.gguf')
  assert.equal(JSON.parse(busy.kept.json ?? '{}').model, 'mine.gguf', 'and kept so')
})

test('a tap during the page\'s own switch stops what runs on the former model, not an ask of the pin', async () => {
  const { s, store } = sharedStore([OLD])
  const gate = deferred<ChatResult>()
  let calls = 0
  const opened: string[] = []
  const rt = runtimeOf({
    chat: (c) => {
      calls++
      c.onChunk({ text: calls === 1 ? 'former ' : 'pin ' })
      return calls === 1 ? gate.promise : Promise.resolve({ reason: 'stop', tokens: 1 })
    },
  })
  const base = rt.runtime
  const runtime: InPageRuntime = {
    ...base,
    load: (files, o) => { opened.push((files[0] as File).name); return base.load(files, o) },
  }
  const { mind } = mindOf(store, OLD.name, { runtime: () => runtime })
  await flush()
  const former = mind.answer(req(), () => {}).then((a) => a.text, (e: Error) => `rejected: ${e.message}`)
  await flush()
  await mind.adopt(async () => { s.models = [NEW, ...s.models]; return NEW }, { idle: true })
  const switched = mind.chooseWhenIdle(NEW.name)
  // Asked during the wait: it targets the pin and waits its turn behind the former model's answer.
  const asked = mind.answer(req(), () => {}).then((a) => a.text, (e: Error) => `rejected: ${e.message}`)
  await flush()
  assert.equal(mind.pending(), NEW.name)
  // The card's 'Use the model kept here' (or ask model <pin>) chooses the pin again: its switch waits no more
  // (App.tsx reads pending() right after the tap for the line its job ends with).
  assert.equal(mind.setModel(NEW.name), NEW.name)
  assert.equal(mind.pending(), null)
  assert.match(await former, /^rejected: another model file was chosen/, 'the former model\'s answer stops')
  assert.equal(await asked, 'pin ', 'the answer asked of the pin runs, with the pin')
  assert.deepEqual(opened, [OLD.name, NEW.name])
  assert.equal(mind.inUse(), NEW.name)
  assert.equal(await switched, true)
  assert.equal(mind.pending(), null)
  // With nothing asked of the pin, the tap unloads the former model as its answer lets go.
  const lone = sharedStore([OLD])
  const gate2 = deferred<ChatResult>()
  const rt2 = runtimeOf({ chat: () => gate2.promise })
  const page = mindOf(lone.store, OLD.name, { runtime: () => rt2.runtime })
  await flush()
  const cut = page.mind.answer(req(), () => {}).then(() => 'answered', (e: Error) => e.message)
  await flush()
  await page.mind.adopt(async () => { lone.s.models = [NEW, ...lone.s.models]; return NEW }, { idle: true })
  page.mind.setModel(NEW.name)
  assert.equal(page.mind.pending(), null)
  assert.match(await cut, /another model file was chosen/)
  await flush()
  assert.equal(page.mind.inUse(), null)
  assert.equal(rt2.r.unloads, 1)
})

test('pending() names no switch once an answer asked during the wait has loaded the pin', async () => {
  const { s, store } = sharedStore([OLD])
  const first = deferred<ChatResult>()
  const second = deferred<ChatResult>()
  let calls = 0
  const rt = runtimeOf({
    chat: (c) => { calls++; c.onChunk({ text: 'x' }); return calls === 1 ? first.promise : second.promise },
  })
  const { mind } = mindOf(store, OLD.name, { runtime: () => rt.runtime })
  await flush()
  const a = mind.answer(req(), () => {})
  await flush()
  await mind.adopt(async () => { s.models = [NEW, ...s.models]; return NEW }, { idle: true })
  const switched = mind.chooseWhenIdle(NEW.name)
  const b = mind.answer(req(), () => {})
  await flush()
  first.resolve({ reason: 'stop', tokens: 1 })
  await a
  await flush()
  assert.equal(mind.inUse(), NEW.name, 'the answer asked meanwhile loaded the pin, and still answers')
  assert.equal(mind.pending(), null)
  second.resolve({ reason: 'stop', tokens: 1 })
  await b
  assert.equal(await switched, true)
})

test('the city halts while the page\'s own keep runs: the pin is chosen and kept for the next visit', async () => {
  const { s, store } = sharedStore([OLD])
  const { mind, kept } = mindOf(store, OLD.name)
  await flush()
  // App.tsx e.onHalt: the job handed to the keep runs to its end, and the mind is shut down meanwhile.
  await mind.adopt(async () => {
    await mind.dispose()
    s.models = [NEW, ...s.models]
    return NEW
  }, { idle: true })
  assert.equal(JSON.parse(kept.json ?? '{}').model, NEW.name, 'kept as a tap\'s choice is')
  const k = { json: kept.json }
  const next = mindOf(store, null, { kept: { load: () => k.json, save: (v: string) => { k.json = v } } })
  await flush()
  assert.equal(next.mind.settings().model, NEW.name, 'the next visit has the pin chosen')
  // The start's kept-already path (chooseWhenIdle) on a mind already shut down keeps its choice as well.
  const late = mindOf(sharedStore([NEW, OLD]).store, OLD.name)
  await flush()
  await late.mind.dispose()
  assert.equal(await late.mind.chooseWhenIdle(NEW.name), false, 'no switch in a mind shut down')
  assert.equal(JSON.parse(late.kept.json ?? '{}').model, NEW.name)
})

test('ask file unload during the page\'s own switch: no load until the next ask, the pin stays chosen', async () => {
  const { s, store } = sharedStore([OLD])
  const gate = deferred<ChatResult>()
  let calls = 0
  const rt = runtimeOf({
    chat: (c) => {
      calls++
      c.onChunk({ text: 'x' })
      return calls === 1 ? gate.promise : Promise.resolve({ reason: 'stop', tokens: 1 })
    },
  })
  const { mind, kept } = mindOf(store, OLD.name, { runtime: () => rt.runtime })
  await flush()
  const going = mind.answer(req(), () => {}).then(() => 'answered', (e: Error) => e.message)
  await flush()
  await mind.adopt(async () => { s.models = [NEW, ...s.models]; return NEW }, { idle: true })
  // App.tsx keepWith on a computer: the warm load follows the switch.
  let warm: Promise<string> | null = null
  const switched = mind.chooseWhenIdle(NEW.name).then((chosen) => {
    if (chosen) warm = mind.load()
    return chosen
  })
  // The model unloaded is the former one, not the file chosen: the line names the file the next ask loads.
  assert.equal(await mind.unload(), `the model in this page is unloaded: the next ask loads ${NEW.name}`)
  assert.match(await going, /unloaded at the console/)
  assert.equal(await switched, false, 'no switch is made')
  await flush()
  assert.equal(warm, null, 'and no load follows')
  assert.equal(rt.r.loads, 1)
  assert.equal(mind.inUse(), null)
  assert.equal(mind.settings().model, NEW.name)
  assert.equal(JSON.parse(kept.json ?? '{}').model, NEW.name)
  // The next ask loads the pin.
  assert.equal((await mind.answer(req(), () => {})).text, 'x')
  assert.equal(mind.inUse(), NEW.name)
})

/**
 * A returning visitor's page in the page's own switch: the former model answering (held open until `done`), the pin
 * kept by the page's own keep, its switch waiting. `opened` lists the file each load opened; a load of the pin fails
 * with 'out of memory' where `failPin` says so; `before` runs just before the keep, and what it gives is `after`;
 * `deps` goes to the mind as well.
 */
async function waitingSwitch<T = never>(o: {
  failPin?: boolean
  before?: (ask: () => Promise<string>, store: ModelStore) => Promise<T>
  deps?: Partial<InPageDeps>
} = {}) {
  const { s, store } = sharedStore([OLD])
  const done = deferred<ChatResult>()
  const opened: string[] = []
  let calls = 0
  const rt = runtimeOf({
    chat: (c) => {
      calls++
      c.onChunk({ text: `${opened.at(-1) === NEW.name ? 'pin' : 'former'} ` })
      return calls === 1 ? done.promise : Promise.resolve({ reason: 'stop', tokens: 1 })
    },
  })
  const runtime: InPageRuntime = {
    ...rt.runtime,
    load: (files, l) => {
      const name = (files[0] as File).name
      opened.push(name)
      if (o.failPin && name === NEW.name) return Promise.reject(new CognitionError('model', 'out of memory'))
      return rt.runtime.load(files, l)
    },
  }
  const page = mindOf(store, OLD.name, { runtime: () => runtime, ...o.deps })
  await flush()
  const ask = (): Promise<string> =>
    page.mind.answer(req(), () => {}).then((a) => a.text, (e: Error) => `rejected: ${e.message}`)
  const former = ask()
  await flush()
  const after = o.before ? await o.before(ask, store) : undefined
  await page.mind.adopt(async () => { s.models = [NEW, ...s.models]; return NEW }, { idle: true })
  assert.equal(page.mind.pending(), NEW.name)
  return { s, store, done, opened, rt, mind: page.mind, kept: page.kept, former, ask, after }
}

/** `store`'s list answering late while held, as reading the page's storage can: read at the call, answered later. */
function lateLists(store: ModelStore) {
  const read = store.list.bind(store)
  const c = { on: false, go: deferred<void>() }
  store.list = async () => {
    const seen = await read()
    if (c.on) await c.go.promise
    return seen
  }
  return { hold: () => { c.on = true }, free: () => { c.on = false; c.go.resolve() } }
}

test('an answer whose list of kept files was read across the page\'s own keep runs on the pin', async () => {
  const { s, store } = sharedStore([OLD])
  const late = lateLists(store)
  const opened: string[] = []
  const rt = runtimeOf()
  const runtime: InPageRuntime = {
    ...rt.runtime,
    load: (files, l) => { opened.push((files[0] as File).name); return rt.runtime.load(files, l) },
  }
  const { mind } = mindOf(store, OLD.name, { runtime: () => runtime })
  await flush()
  // The former model loaded by an answer, and idle now.
  assert.equal((await mind.answer(req(), () => {})).text, 'hello')
  assert.equal(mind.inUse(), OLD.name)
  // Sloane is asked something just as the page's own keep ends: the answer's list, read before the keep ended and
  // so without the pin, comes back once the keep has chosen the pin.
  late.hold()
  const asked = mind.answer(req(), () => {}).then((a) => a.text, (e: Error) => `rejected: ${e.message}`)
  await flush()
  await mind.adopt(async () => { s.models = [NEW, ...s.models]; return NEW }, { idle: true })
  late.free()
  assert.equal(await asked, 'hello', 'its list is read again, and it loads the pin')
  assert.deepEqual(opened, [OLD.name, NEW.name])
  assert.equal(mind.setModel(NEW.name), NEW.name, 'the files known are the ones kept now, the pin among them')
  // The same while the former model answers: an answer asked as the keep ends waits for it, then loads the pin.
  const w = await waitingSwitch({
    before: async (ask, store) => {
      const slow = lateLists(store)
      slow.hold()
      const asked = ask()
      await flush()
      return { asked, free: slow.free }
    },
  })
  w.after?.free()
  await flush()
  w.done.resolve({ reason: 'stop', tokens: 1 })
  assert.equal(await w.former, 'former ')
  assert.equal(await w.after?.asked, 'pin ')
  assert.deepEqual(w.opened, [OLD.name, NEW.name])
})

test('a choice of the former model during the page\'s own switch stops what was asked of the pin', async () => {
  const w = await waitingSwitch()
  // Asked during the wait: it is asked of the pin.
  const asked = w.ask()
  await flush()
  // The console's ask model <former>: the visitor wants the former model back, and it is the one in use.
  assert.equal(w.mind.setModel(OLD.name), OLD.name)
  assert.equal(w.mind.pending(), null)
  const stopped = await Promise.race([asked, flush().then(() => 'still waiting its turn')])
  assert.equal(stopped, `rejected: another model file was chosen (${OLD.name}): ask again`)
  w.done.resolve({ reason: 'stop', tokens: 1 })
  assert.equal(await w.former, 'former ', 'the former model\'s answer runs to its end')
  await flush()
  assert.deepEqual(w.opened, [OLD.name], 'the pin is never loaded against the choice')
  assert.equal(w.mind.inUse(), OLD.name)
  assert.equal(JSON.parse(w.kept.json ?? '{}').model, OLD.name)
  assert.equal(await w.ask(), 'former ', 'the next answer runs on the file chosen, with nothing loaded again')
  assert.deepEqual(w.opened, [OLD.name])
})

test('forgetting the former model during the page\'s own switch stops only what runs on it', async () => {
  const w = await waitingSwitch()
  const switched = w.mind.chooseWhenIdle(NEW.name)
  const asked = w.ask()
  await flush()
  assert.equal(await w.mind.forget(OLD.name), `forgot ${OLD.name}: it is no longer kept in this page`)
  assert.equal(await w.former, 'rejected: the model file was forgotten, so it was unloaded')
  assert.equal(await asked, 'pin ', 'the answer asked of the pin, whose file was not forgotten, runs and loads it')
  assert.deepEqual(w.opened, [OLD.name, NEW.name])
  assert.equal(await switched, true)
  assert.equal(w.mind.inUse(), NEW.name)
  assert.equal(w.mind.settings().model, NEW.name)
  assert.deepEqual(w.s.models.map((m) => m.name), [NEW.name])
})

test('forgetting the pin during the page\'s own switch stops what was asked of it; the former stays', async () => {
  const w = await waitingSwitch()
  const switched = w.mind.chooseWhenIdle(NEW.name)
  // Asked during the wait: it is asked of the pin, and waits its turn behind the former model's answer.
  const asked = w.ask()
  await flush()
  // The console's ask file forget <pin>.
  assert.equal(await w.mind.forget(NEW.name), `forgot ${NEW.name}: it is no longer kept in this page`)
  const stopped = await Promise.race([asked, flush().then(() => 'still waiting its turn')])
  assert.equal(stopped, 'rejected: the model file was forgotten: ask again')
  assert.equal(await switched, false)
  w.done.resolve({ reason: 'stop', tokens: 1 })
  assert.equal(await w.former, 'former ', 'the former model\'s answer runs to its end')
  await flush()
  assert.deepEqual(w.opened, [OLD.name])
  assert.equal(w.rt.r.unloads, 0, 'the former model is not unloaded for a file that has gone')
  assert.equal(w.mind.inUse(), OLD.name)
  assert.equal(w.mind.settings().model, null)
  assert.equal(await w.ask(), 'former ', 'the next answer runs on the former model, with nothing loaded again')
  assert.deepEqual(w.opened, [OLD.name])
})

test('a pin that fails to load for an answer asked during the switch is not loaded again on its own', async () => {
  const w = await waitingSwitch({ failPin: true })
  // App.tsx keepWith on a computer: the warm load follows the switch.
  const warm: string[] = []
  const switched = w.mind.chooseWhenIdle(NEW.name).then((chosen) => {
    if (chosen) void w.mind.load().then((l) => { warm.push(l) }, (e: Error) => { warm.push(e.message) })
    return chosen
  })
  const asked = w.ask()
  await flush()
  w.done.resolve({ reason: 'stop', tokens: 1 })
  assert.equal(await w.former, 'former ')
  assert.equal(await asked, `rejected: ${NEW.name} could not be loaded in this page: out of memory`)
  assert.equal(await switched, false, 'the switch settles false, so no warm load follows')
  await flush()
  assert.deepEqual(warm, [])
  assert.deepEqual(w.opened, [OLD.name, NEW.name], 'the pin is tried once this visit')
  assert.equal(w.mind.settings().model, NEW.name, 'it stays chosen')
  const next = await w.ask()
  assert.match(next, /could not be loaded in this page this visit \(out of memory\): ask file load tries again/)
})

test('a former model that fails to load during the page\'s own switch refuses nothing asked of the pin', async () => {
  const { s, store } = sharedStore([OLD])
  const failNow = deferred<void>()
  const pinChat = deferred<ChatResult>()
  const opened: string[] = []
  const rt = runtimeOf({ chat: (c) => { c.onChunk({ text: 'pin ' }); return pinChat.promise } })
  const runtime: InPageRuntime = {
    ...rt.runtime,
    load: async (files, l) => {
      const name = (files[0] as File).name
      opened.push(name)
      if (name !== OLD.name) return rt.runtime.load(files, l)
      await failNow.promise
      throw new CognitionError('model', 'out of memory')
    },
  }
  const { mind } = mindOf(store, OLD.name, { runtime: () => runtime })
  await flush()
  const ask = (): Promise<string> =>
    mind.answer(req(), () => {}).then((a) => a.text, (e: Error) => `rejected: ${e.message}`)
  // Sloane is asked something: the former model, chosen and not loaded yet, starts loading.
  const former = ask()
  await flush()
  assert.equal(mind.inUse(), OLD.name)
  await mind.adopt(async () => { s.models = [NEW, ...s.models]; return NEW }, { idle: true })
  // App.tsx keepWith on a computer: the warm load follows the switch.
  const warm: string[] = []
  const switched = mind.chooseWhenIdle(NEW.name).then(async (chosen) => {
    if (chosen) warm.push(await mind.load())
    return chosen
  })
  // Asked during the wait: it is asked of the pin, and waits its turn behind the former model's load.
  const asked = ask()
  await flush()
  failNow.resolve()
  assert.equal(await former, `rejected: ${OLD.name} could not be loaded in this page: out of memory`)
  await flush()
  assert.equal(warm.length, 0, 'the switch still waits for the answer asked of the pin')
  assert.deepEqual(opened, [OLD.name, NEW.name], 'the answer asked of the pin loads the pin')
  // The router's look (installed) while the pin answers is not refused for the former model's failure either, nor
  // is an answer asked of the pin after that failure.
  assert.deepEqual(await mind.installed(), [NEW.name, OLD.name])
  const again = ask()
  pinChat.resolve({ reason: 'stop', tokens: 1 })
  assert.equal(await asked, 'pin ', 'and answers')
  assert.equal(await again, 'pin ')
  assert.equal(await switched, true)
  assert.ok(warm[0]?.startsWith(`${NEW.name} is loaded in this page`), warm[0])
  assert.deepEqual(opened, [OLD.name, NEW.name], 'the warm load finds the pin loaded')
  assert.equal(mind.inUse(), NEW.name)
  assert.ok(!mind.settings().runtime?.includes('the last load failed'), 'the former model\'s failure is cleared')
})

test('a former model that failed to load during the switch: the runtime row does not blame the pin', async () => {
  const { s, store } = sharedStore([OLD])
  const failNow = deferred<void>()
  const pinChat = deferred<ChatResult>()
  const opened: string[] = []
  const rt = runtimeOf({ chat: (c) => { c.onChunk({ text: 'pin ' }); return pinChat.promise } })
  const runtime: InPageRuntime = {
    ...rt.runtime,
    load: async (files, l) => {
      const name = (files[0] as File).name
      opened.push(name)
      if (name !== OLD.name) return rt.runtime.load(files, l)
      await failNow.promise
      throw new CognitionError('model', 'out of memory')
    },
  }
  const { mind } = mindOf(store, OLD.name, { runtime: () => runtime })
  await flush()
  const ask = (): Promise<string> =>
    mind.answer(req(), () => {}).then((a) => a.text, (e: Error) => `rejected: ${e.message}`)
  const former = ask()
  await flush()
  await mind.adopt(async () => { s.models = [NEW, ...s.models]; return NEW }, { idle: true })
  const switched = mind.chooseWhenIdle(NEW.name)
  const asked = ask()
  await flush()
  failNow.resolve()
  assert.match(await former, /out of memory/)
  await flush()
  assert.deepEqual(opened, [OLD.name, NEW.name])
  // The pin loaded and answers: its row says nothing of the former model's failure.
  assert.ok(!mind.settings().runtime?.includes('the last load failed'), mind.settings().runtime ?? '')
  // The console's ask file unload while the pin answers: the switch is settled false, so nothing clears the mark.
  assert.equal(await mind.unload(), 'the model in this page is unloaded: the next ask loads it again')
  assert.match(await asked, /unloaded at the console/)
  assert.equal(await switched, false)
  pinChat.resolve({ reason: 'stop', tokens: 1 })
  assert.equal(await ask(), 'pin ', 'the next ask loads the pin and answers')
  assert.deepEqual(opened, [OLD.name, NEW.name, NEW.name])
  assert.ok(!mind.settings().runtime?.includes('the last load failed'), mind.settings().runtime ?? '')
  // A choice of the former model again: its failure this visit is the one the next ask meets, and the row says so.
  await mind.setModel(OLD.name)
  assert.match(mind.settings().runtime ?? '', /the last load failed: out of memory/)
})

test('forgetting a file asked of that is neither in use nor switched to stops what was asked of it', async () => {
  const MINE = keptOf('mine', { file: 'mine.gguf', bytes: 1000 }, 0)
  const { s, store } = sharedStore([OLD, MINE])
  const gate = deferred<ChatResult>()
  const opened: string[] = []
  let calls = 0
  const rt = runtimeOf({
    chat: (c) => {
      calls++
      c.onChunk({ text: `${opened.at(-1)} ` })
      return calls === 1 ? gate.promise : Promise.resolve({ reason: 'stop', tokens: 1 })
    },
  })
  const runtime: InPageRuntime = {
    ...rt.runtime,
    load: (files, l) => { opened.push((files[0] as File).name); return rt.runtime.load(files, l) },
  }
  // The visitor's own file is chosen and answering when the page's own keep runs.
  const { mind } = mindOf(store, MINE.name, { runtime: () => runtime })
  await flush()
  const ask = (): Promise<string> =>
    mind.answer(req(), () => {}).then((a) => a.text, (e: Error) => `rejected: ${e.message}`)
  const mine = ask()
  await flush()
  await mind.adopt(async () => { s.models = [NEW, ...s.models]; return NEW }, { idle: true })
  // The console's ask file forget <pin>: none is chosen, so the next ask is asked of the newest kept, the former.
  await mind.forget(NEW.name)
  assert.equal(mind.settings().model, null)
  const asked = ask()
  await flush()
  // Then ask file forget <former> while that ask waits its turn behind the visitor's answer.
  assert.equal(await mind.forget(OLD.name), `forgot ${OLD.name}: it is no longer kept in this page`)
  const stopped = await Promise.race([asked, flush().then(() => 'still waiting its turn')])
  assert.equal(stopped, 'rejected: the model file was forgotten: ask again')
  gate.resolve({ reason: 'stop', tokens: 1 })
  assert.equal(await mine, `${MINE.name} `)
  await flush()
  assert.equal(rt.r.unloads, 0, 'the visitor\'s file is not unloaded for a file that has gone')
  assert.equal(mind.inUse(), MINE.name)
  assert.deepEqual(opened, [MINE.name])
})

test('the former model\'s runtime stops mid-answer during the switch: the line names the next load', async () => {
  const w = await waitingSwitch()
  const switched = w.mind.chooseWhenIdle(NEW.name)
  // wllamaRuntime.ts's own words when its worker goes mid-answer.
  w.done.reject(new CognitionError('server', 'the in-page runtime stopped: the next ask loads it again'))
  assert.equal(await w.former, `rejected: the in-page runtime stopped: the next ask loads ${NEW.name}`)
  assert.equal(await switched, true)
  assert.equal(await w.ask(), 'pin ', 'the next ask loads the pin, as the line says')
  assert.deepEqual(w.opened, [OLD.name, NEW.name])
})

test('a phone in the background during the page\'s own switch: the line names what the next ask loads', async () => {
  const timers: (() => void)[] = []
  const w = await waitingSwitch({
    deps: {
      env: () => ({ ...DESKTOP, mobile: true }),
      setTimer: (fn) => { timers.push(fn); return timers.length },
    },
  })
  const switched = w.mind.chooseWhenIdle(NEW.name)
  // Asked during the wait: it is asked of the pin.
  const asked = w.ask()
  await flush()
  // A minute in the background on a phone: the model in use (the former one) is unloaded.
  w.mind.background()
  timers.at(-1)?.()
  const line = `the page went to the background, so the model was unloaded: the next ask loads ${NEW.name}`
  assert.equal(await w.former, `rejected: ${line}`)
  assert.equal(await asked, `rejected: ${line}`)
  assert.equal(await switched, true)
  assert.equal(await w.ask(), 'pin ', 'the next ask loads the pin, as the line says')
  assert.deepEqual(w.opened, [OLD.name, NEW.name])
})

test('a page closed while the page\'s own switch waits: the next visit has the pin chosen, then tidies', async () => {
  const { s, store } = sharedStore([OLD])
  const chat = deferred<ChatResult>()
  const rt = runtimeOf({ chat: (c) => { c.onChunk({ text: 'half ' }); return chat.promise } })
  const first = mindOf(store, OLD.name, { runtime: () => rt.runtime })
  await flush()
  const answering = first.mind.answer(req(), () => {}).then(() => 'answered', (e: Error) => e.message)
  await flush()
  await first.mind.adopt(async () => { s.models = [NEW, ...s.models]; return NEW }, { idle: true })
  const switched = first.mind.chooseWhenIdle(NEW.name)
  // A page closed now runs nothing more: what the settings hold is what the next visit reads.
  assert.equal(JSON.parse(first.kept.json ?? '{}').model, NEW.name, 'kept before the page could close')
  // The city restarts (the mind is shut down) before the answer ends: the switch is not made here, the choice stays.
  await first.mind.dispose()
  assert.equal(await switched, false)
  assert.match(await answering, /shut down/)
  assert.equal(JSON.parse(first.kept.json ?? '{}').model, NEW.name, 'still the pin once the mind is shut down')
  // The next visit: a new mind over the same settings and store.
  const k = { json: first.kept.json }
  const heal = (chosen: string, kept: readonly KeptModel[]) => auto.healChoice(chosen, kept, SITE_MODEL, RETIRED.site)
  const rtNext = runtimeOf()
  const next = mindOf(store, null, {
    runtime: () => rtNext.runtime, kept: { load: () => k.json, save: (v: string) => { k.json = v } }, heal,
  })
  await flush()
  assert.equal(next.mind.settings().model, NEW.name, 'the pin is chosen')
  // Its start finds the pin kept and chosen (the former model is not the visitor's own), and asks for nothing.
  const own = ownModel(next.mind.settings().model, s.models, SITE_MODEL, RETIRED.site)
  assert.equal(own, null)
  const facts: AutoFacts = {
    cannot: null, provider: 'auto', own, busy: null, kept: true, lasting: true, remembers: true, link: WIFI,
  }
  const why = `${NEW.name} is kept in this page already`
  assert.deepEqual(auto.autoVerdict(facts, SITE_MODEL), { go: false, why })
  // The next answer loads the pin, and once it has loaded here the former copy goes.
  let loadedHere = false
  const host: FormerHost = {
    kept: () => store.list(), chosen: () => next.mind.settings().model, using: () => next.mind.inUse(),
    loaded: () => loadedHere, forget: (n) => next.mind.forget(n),
  }
  assert.equal((await next.mind.answer(req(), () => {})).text, 'hello')
  assert.equal(next.mind.inUse(), NEW.name)
  loadedHere = true
  assert.equal(await tidyFormer(host, SITE_MODEL, RETIRED.site), GONE_LINE)
  assert.deepEqual(s.models.map((m) => m.name), [NEW.name])
})

test('the former model this tab still answers with is not forgotten under it, even with the pin loaded', async () => {
  const { s, store } = sharedStore([OLD])
  const chat = deferred<ChatResult>()
  const rt = runtimeOf({ chat: (c) => { c.onChunk({ text: 'to the end' }); return chat.promise } })
  const { mind } = mindOf(store, OLD.name, { runtime: () => rt.runtime })
  // The pin loaded on this device on an earlier visit (the visitor went back to the former model since).
  const host: FormerHost = {
    kept: () => store.list(), chosen: () => mind.settings().model, using: () => mind.inUse(), loaded: () => true,
    forget: (n) => mind.forget(n),
  }
  await flush()
  const answering = mind.answer(req(), () => {}).then((a) => a.text, (e: Error) => `rejected: ${e.message}`)
  await flush()
  // The page's own keep: the pin is chosen at once while the former model still answers.
  const keep = async (): Promise<string> => {
    await mind.adopt(async () => { s.models = [NEW, ...s.models]; return NEW }, { idle: true })
    return 'kept'
  }
  assert.equal(await keepReplacing(keep, host, SITE_MODEL, RETIRED.site), 'kept', 'nothing forgotten at the keep')
  assert.deepEqual(s.models.map((m) => m.name), [NEW.name, OLD.name])
  chat.resolve({ reason: 'stop', tokens: 3 })
  assert.equal(await answering, 'to the end', 'the answer ran to its end')
  await flush()
  assert.equal(mind.inUse(), null)
  // No longer held: the next tidy (the pin's load, or a later start) forgets it.
  assert.equal(await tidyFormer(host, SITE_MODEL, RETIRED.site), GONE_LINE)
  assert.deepEqual(s.models.map((m) => m.name), [NEW.name])
})

test('the former copy is forgotten only once the pin has loaded on this device, not at the keep before', async () => {
  const { s, store } = sharedStore([OLD])
  // Whether the pin has loaded here (createLoadedMark's, below, kept between visits).
  let loadedHere = false
  const toasts: string[] = []
  let tidied: Promise<unknown> = Promise.resolve()
  let failing = true
  const rt = runtimeOf({
    load: async () => {
      if (failing) throw new CognitionError('model', 'out of memory')
      return { gpu: false, ms: 10 }
    },
  })
  let host!: FormerHost
  const { mind } = mindOf(store, OLD.name, {
    runtime: () => rt.runtime,
    // As App.tsx does: the pin's load here is noted, and the former copy goes then.
    onLoaded: (m) => {
      if (m.name !== SITE_MODEL.file || m.bytes !== SITE_MODEL.bytes) return
      loadedHere = true
      tidied = tidyFormer(host, SITE_MODEL, RETIRED.site).then((line) => { if (line) toasts.push(line) })
    },
  })
  host = {
    kept: () => store.list(), chosen: () => mind.settings().model, loaded: () => loadedHere,
    forget: (n) => mind.forget(n),
  }
  await flush()
  // The keep (a tap: chosen at once): the pin has never loaded here, so the former copy stays.
  const keep = async (): Promise<string> => {
    await mind.adopt(async () => { s.models = [NEW, ...s.models]; return NEW })
    return 'kept'
  }
  assert.equal(await keepReplacing(keep, host, SITE_MODEL, RETIRED.site), 'kept', 'nothing said of the former copy')
  assert.deepEqual(s.models.map((m) => m.name), [NEW.name, OLD.name], 'the former copy is still kept')
  assert.equal(await tidyFormer(host, SITE_MODEL, RETIRED.site), null, 'a start before the pin has loaded leaves it')
  // A load of the pin that fails (the device could not run it): the former copy stays, for the visitor to go back to.
  await assert.rejects(mind.answer(req(), () => {}), /could not be loaded/)
  await tidied
  assert.equal(loadedHere, false)
  assert.deepEqual(s.models.map((m) => m.name), [NEW.name, OLD.name])
  // The pin loads: that load forgets the former copy, and says so.
  failing = false
  await mind.load()
  await tidied
  assert.equal(loadedHere, true)
  assert.deepEqual(s.models.map((m) => m.name), [NEW.name])
  assert.deepEqual(toasts, [GONE_LINE])
  // The mark is the pin's own, kept between visits: another pin (the app's) has not loaded.
  const marks = memStore()
  const mark = auto.createLoadedMark(marks, SITE_MODEL)
  assert.equal(mark.has(), false, 'nothing noted yet')
  mark.note()
  assert.equal(mark.has(), true)
  assert.equal(auto.createLoadedMark(marks, SITE_MODEL).has(), true, 'a later visit reads it')
  assert.equal(auto.createLoadedMark(marks, APP_MODEL).has(), false)
  marks.map.set(auto.LOADED_KEY, 'not json')
  assert.equal(auto.createLoadedMark(marks, SITE_MODEL).has(), false, 'an unreadable mark is none')
  // Storage that refuses: the mark lasts for this visit.
  const refusing: AutoStore = {
    getItem: () => null, setItem: () => { throw new Error('quota') }, removeItem: () => {},
  }
  const brief = auto.createLoadedMark(refusing, SITE_MODEL)
  brief.note()
  assert.equal(brief.has(), true)
  // A later start once the pin has loaded: a former copy left beside it goes then.
  const later = sharedStore([NEW, OLD])
  const lh: FormerHost = {
    kept: () => later.store.list(), chosen: () => NEW.name, loaded: () => mark.has(),
    forget: async (n) => { later.s.models = later.s.models.filter((m) => m.name !== n) },
  }
  assert.equal(await tidyFormer(lh, SITE_MODEL, RETIRED.site), GONE_LINE)
})

test('two tabs, one store: a former model another tab uses is not forgotten until that tab lets it go', async () => {
  const { s, store } = sharedStore([NEW, OLD])
  const locks = webLocks()
  const a = mindOf(store, NEW.name, { inUseLocks: locks.tab(1) })
  const b = mindOf(store, OLD.name, { inUseLocks: locks.tab(2) })
  await flush()
  const hostA: FormerHost = {
    kept: () => store.list(), chosen: () => a.mind.settings().model, loaded: () => true,
    inUse: (n) => a.mind.othersUse(n), forget: (n) => a.mind.forget(n),
  }
  assert.deepEqual(await forgetFormer(hostA, SITE_MODEL, RETIRED.site), [], 'tab B has the former model chosen')
  assert.deepEqual(s.models.map((m) => m.name), [NEW.name, OLD.name])
  assert.equal((await b.mind.answer(req(), () => {})).text, 'hello', 'and tab B still answers with it')
  assert.equal(await a.mind.othersUse(NEW.name), false, 'a tab\'s own lock is not another tab\'s')
  assert.equal(await b.mind.othersUse(NEW.name), true, 'tab A has the pin chosen')
  // Tab B chooses the pin: the former model is neither chosen nor loaded there now, and tab A's next tidy forgets it.
  b.mind.setModel(NEW.name)
  await flush()
  assert.equal(await tidyFormer(hostA, SITE_MODEL, RETIRED.site), GONE_LINE)
  assert.deepEqual(s.models.map((m) => m.name), [NEW.name])
  // A lock another tab has asked for and not been granted yet counts too, and so does a browser that cannot say.
  const lock = `${inPage.IN_USE_LOCK}:${OLD.name}`
  const pending = {
    request: async (_n: string, _o: { mode: 'shared' }, fn: () => Promise<void>) => fn(),
    query: async () => ({ held: [], pending: [{ name: lock }] }),
  }
  assert.equal(await mindOf(store, null, { inUseLocks: pending }).mind.othersUse(OLD.name), true, 'asked for')
  const mute = { ...pending, query: async () => { throw new Error('no locks here') } }
  assert.equal(await mindOf(store, null, { inUseLocks: mute }).mind.othersUse(OLD.name), true, 'not known')
  assert.equal(await mindOf(store, null).mind.othersUse(OLD.name), false, 'no Web Locks handed in: no tab known')
  // A tab whose mind is shut down lets every lock go.
  await a.mind.dispose()
  await b.mind.dispose()
  await flush()
  assert.deepEqual(locks.held, [])
})

test('a choice of a former model no longer kept heals to the source\'s kept pin; others stay gone', async () => {
  const heal = (chosen: string, kept: readonly KeptModel[]): string | null =>
    auto.healChoice(chosen, kept, SITE_MODEL, RETIRED.site)
  const { store } = sharedStore([NEW])
  const { mind, kept } = mindOf(store, OLD.name, { heal })
  await flush()
  assert.equal(mind.settings().model, NEW.name, 'healed at the mind\'s first list, before anything asks')
  assert.equal(JSON.parse(kept.json ?? '{}').model, NEW.name, 'and the choice kept')
  assert.equal((await mind.answer(req(), () => {})).text, 'hello', 'answered with the pin')
  // At an answer too (a choice written back after the first list), and at a look (the router's installed).
  const late = sharedStore([NEW, OLD])
  const lateMind = mindOf(late.store, OLD.name, { heal })
  await flush()
  assert.equal(lateMind.mind.settings().model, OLD.name, 'still kept: nothing to heal')
  late.s.models = [NEW]
  assert.equal((await lateMind.mind.answer(req(), () => {})).text, 'hello')
  assert.equal(lateMind.mind.settings().model, NEW.name)
  // The Windows app's former model under the app's pin (the launcher's is the same), healed at a look.
  const appNew = keptOf('app', APP_MODEL, 2)
  const app = sharedStore([appNew, keptOf('app-old', RETIRED.app[0], 1)])
  const appHeal = (chosen: string, k: readonly KeptModel[]) => auto.healChoice(chosen, k, APP_MODEL, RETIRED.app)
  const appMind = mindOf(app.store, RETIRED.app[0].file, { heal: appHeal })
  await flush()
  app.s.models = [appNew]
  assert.deepEqual(await appMind.mind.installed(), [APP_MODEL.file])
  assert.equal(appMind.mind.settings().model, APP_MODEL.file)
  assert.equal(auto.healChoice(RETIRED.launcher[0].file, [appNew], APP_MODEL, RETIRED.launcher), APP_MODEL.file)
  // Another source's former model is not this source's: the web copy does not heal the app's to anything.
  assert.equal(auto.healChoice(RETIRED.app[0].file, [NEW, appNew], SITE_MODEL, RETIRED.site), null)
  // The pin not kept, a name that was never a pin, or no heal handed in: the file has gone, said as before.
  const cases: [KeptModel[], string, typeof heal | undefined][] = [
    [[OLD], 'gone.gguf', heal], [[], OLD.name, heal], [[NEW], OLD.name, undefined],
  ]
  for (const [models, chosen, h] of cases) {
    const t = sharedStore([...models])
    const m = mindOf(t.store, chosen, h ? { heal: h } : {})
    await flush()
    const gone = (e: unknown) => e instanceof CognitionError && e.code === 'offline' && e.message === GONE
    const over = models.map((k) => k.name).join(', ')
    await assert.rejects(m.mind.answer(req(), () => {}), gone, `${chosen} over ${over}`)
  }
  assert.equal(auto.healChoice(OLD.name, [OLD, NEW], SITE_MODEL, RETIRED.site), null, 'still kept: nothing to heal')
  const odd = [{ ...NEW, bytes: 1 }]
  assert.equal(auto.healChoice(OLD.name, odd, SITE_MODEL, RETIRED.site), null, 'the pin\'s name at another size')
})
