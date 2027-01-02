// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It holds the page's own start of the site's model (siteAuto.ts) to its rules: the
 * connection is read from whatever the browser offers and only data saver, mobile data and a 2G link hold it back;
 * the verdict refuses, in order, a browser that cannot run it, a provider or a model file of the visitor's own (chosen
 * or kept), a file being kept, a copy kept already, a page that cannot keep one and a page that cannot keep the
 * record; the record between visits remembers the visitor's Stop, waits an hour then a day after tries that ended
 * short and gives up after three, counts a page that closed mid-way (a mark with no lock held behind it) once however
 * many tabs judge it and gives up after two, tells a tab still getting it from a page that died, lets one tab try at a
 * time (a tapped download holds the lock too), reads its holds again once the lock is held, and never throws when the
 * storage does; and the start itself (createSiteAuto) waits to be seen, stops at every hold before anything is asked
 * of the site, reads the facts again once it holds the lock, stops on a costly connection, and records and says how
 * each try ended. A returning visitor who kept the model the site served before (siteModel.ts RETIRED, by its name and
 * its size) is not held back by it: the page gets the current one as for a fresh visitor, with the same checks, and
 * forgets the former copy only once the new one is kept and lasts (keepReplacing); a download that fails or is
 * stopped leaves it kept and chosen, and a file of that name but another size is still the visitor's own and blocks.
 * The room is counted with the former copy still in the storage's use. A former copy an earlier visit left beside the
 * kept pin goes at a later start or at the pin's load once the pin has loaded here and nothing holds it (tidyFormer,
 * said in a toast), and a former model chosen just now is never forgotten.
 * The storage, the locks and the page are fakes, the job is the real one over a work the test steps;
 * two records over one storage are two tabs, a fresh lock manager is a browser whose earlier page is gone.
 * What breaks if it is removed? A phone on mobile data, a device that dies in the copy or a visitor who said Stop could
 * be handed the download again on every visit, with no test going red.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { ASK_LOOK_MS, AUTO_KEY, AUTO_LOCK, BACKOFF_MS, SAID_NOT_NOW, STOPPED, autoVerdict, createAutoRecord, createSiteAuto, forgetFormer, formerKept, keepReplacing, linkHold, ownChoice, ownModel, readLink, tidyFormer, type AutoFacts, type AutoHost, type AutoLocks, type AutoRecord, type AutoStore, type AutoTry, type FormerHost, type KeptName, type Link } from './siteAuto.ts'
import { CONSENT_KEY, askLine, createAsk, createConsent, withdrawOnStop } from './modelConsent.ts'
import { SPARE_BYTES, roomRefusal } from './modelStore.ts'
import { createSiteJob, SiteJobHeld, type SiteGet, type SiteJobHow } from './siteJob.ts'
import { APP_MODEL, RETIRED, SITE_MODEL, formerOf, type SiteModelProgress } from './siteModel.ts'

/** A page's local storage in memory; `broken` makes every call throw. */
function memoryStore(broken = false): AutoStore & { map: Map<string, string> } {
  const map = new Map<string, string>()
  const fail = (): never => { throw new Error('storage refused') }
  return {
    map,
    getItem: (k) => (broken ? fail() : map.get(k) ?? null),
    setItem: (k, v) => { if (broken) fail(); map.set(k, v) },
    removeItem: (k) => { if (broken) fail(); map.delete(k) },
  }
}

/** Web Locks in memory, shared by the tabs of one browser: ifAvailable grants a free name, and null for a held one. */
function lockManager(): AutoLocks & { held: Set<string> } {
  const held = new Set<string>()
  return {
    held,
    request: async (name, _options, granted) => {
      if (held.has(name)) return granted(null)
      held.add(name)
      try {
        return await granted({ name })
      } finally {
        held.delete(name)
      }
    },
    query: async () => ({ held: [...held].map((name) => ({ name })) }),
  }
}

const HOUR = 60 * 60 * 1000
/** The pin the records below are written under (createAutoRecord's default, the web copy's). */
const PIN = SITE_MODEL.sha256
/** The record as `s` keeps it now ({} for none). */
const saved = (s: { map: Map<string, string> }): unknown => JSON.parse(s.map.get(AUTO_KEY) ?? '{}')
/** A record as kept under the current pin, with `o` set. */
const under = (o: object): object => ({ v: 1, pin: PIN, ...o })
/** Lines of code in this order, each the next line's start apart (any indent), matched literally. */
const lines = (...l: string[]): RegExp =>
  new RegExp(l.map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\n\\s+'))
/** A turn of the event loop: a lock let go is free again once its request's promise has settled. */
const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0))
const facts = (o: Partial<AutoFacts> = {}): AutoFacts => ({ cannot: null, provider: 'auto', own: null, busy: null, kept: false, lasting: true, remembers: true, link: null, ...o })
/** A try, from begin's answer (a string is why there is none). */
function tryOf(t: AutoTry | string): AutoTry {
  assert.equal(typeof t, 'object', `a try begins, not: ${String(t)}`)
  return t as AutoTry
}
/** Steps until `pred` holds (a few hundred turns at most). */
async function until(pred: () => boolean, what: string): Promise<void> {
  for (let i = 0; i < 300 && !pred(); i++) await tick()
  assert.ok(pred(), what)
}

test('readLink reads what the browser says of the connection, and null where it says nothing', () => {
  assert.equal(readLink(undefined), null)
  assert.equal(readLink(null), null)
  assert.equal(readLink({}), null)
  assert.equal(readLink({ connection: 'wifi' }), null)
  assert.deepEqual(readLink({ connection: {} }), { type: null, saveData: false, effectiveType: null })
  assert.deepEqual(readLink({ connection: { type: 'cellular', saveData: true, effectiveType: '4g' } }), { type: 'cellular', saveData: true, effectiveType: '4g' })
  assert.deepEqual(readLink({ connection: { type: 7, saveData: 'yes', effectiveType: null } }), { type: null, saveData: false, effectiveType: null })
  // A navigator whose connection getter throws is a browser that says nothing.
  assert.equal(readLink({ get connection(): unknown { throw new Error('denied') } }), null)
})

test('linkHold holds back on data saver, mobile data and a 2G link, and nothing else', () => {
  assert.equal(linkHold(null), null)
  assert.equal(linkHold({ type: null, saveData: false, effectiveType: null }), null, 'Firefox, Safari, Brave: nothing said, nothing held')
  assert.equal(linkHold({ type: 'wifi', saveData: false, effectiveType: '4g' }), null)
  assert.equal(linkHold({ type: 'ethernet', saveData: false, effectiveType: '3g' }), null)
  assert.equal(linkHold({ type: null, saveData: false, effectiveType: '4g' }), null, 'desktop Chrome says no type')
  assert.match(linkHold({ type: 'wifi', saveData: true, effectiveType: '4g' }) ?? '', /save data/)
  assert.match(linkHold({ type: 'cellular', saveData: false, effectiveType: '4g' }) ?? '', /mobile data/)
  assert.match(linkHold({ type: null, saveData: false, effectiveType: '2g' }) ?? '', /too slow/)
  assert.match(linkHold({ type: null, saveData: false, effectiveType: 'slow-2g' }) ?? '', /too slow/)
})

test('autoVerdict goes only where the browser can run and keep it, nothing else was chosen or kept, and the connection does not say the data costs', () => {
  assert.deepEqual(autoVerdict(facts()), { go: true })
  assert.deepEqual(autoVerdict(facts({ provider: 'inpage' })), { go: true }, 'the in-page provider with no file chosen yet')
  assert.deepEqual(autoVerdict(facts({ own: SITE_MODEL.file })), { go: true }, 'the site\'s own file chosen but gone from the store')
  assert.deepEqual(autoVerdict(facts({ link: { type: 'wifi', saveData: false, effectiveType: '4g' } })), { go: true })
  const why = (f: AutoFacts): string => {
    const v = autoVerdict(f)
    assert.equal(v.go, false)
    return v.go ? '' : v.why
  }
  assert.equal(why(facts({ cannot: 'this browser lacks JSPI' })), 'this browser lacks JSPI')
  assert.match(why(facts({ provider: 'scripted' })), /scripted provider is chosen/)
  for (const p of ['claude', 'ollama', 'llamacpp', 'openai', 'something-new']) assert.match(why(facts({ provider: p })), new RegExp(`the ${p} provider is chosen`))
  assert.match(why(facts({ own: 'my-own-7b.gguf' })), /a model file of your own \(my-own-7b\.gguf\) is in this page/)
  assert.equal(why(facts({ busy: 'a model file is being kept in this page just now' })), 'a model file is being kept in this page just now')
  assert.match(why(facts({ kept: true })), /is kept in this page already/)
  assert.match(why(facts({ lasting: false })), /cannot keep files for the page, so the model would download again on every visit/)
  assert.match(why(facts({ remembers: false })), /cannot keep the page's record of it, so a Stop could not be remembered/)
  assert.match(why(facts({ link: { type: 'cellular', saveData: false, effectiveType: '4g' } })), /mobile data/)
  // In order: the browser, the provider, the visitor's own file, a keep under way, the copy, lasting, the record, the connection.
  assert.equal(why(facts({ cannot: 'no runtime', provider: 'scripted' })), 'no runtime')
  assert.match(why(facts({ provider: 'ollama', own: 'x.gguf' })), /ollama/)
  assert.match(why(facts({ own: 'x.gguf', busy: 'busy', kept: true })), /of your own/)
  assert.equal(why(facts({ busy: 'busy', kept: true })), 'busy')
  assert.match(why(facts({ kept: true, lasting: false })), /kept in this page already/)
  assert.match(why(facts({ lasting: false, remembers: false })), /cannot keep files/)
  assert.match(why(facts({ remembers: false, link: { type: 'cellular', saveData: true, effectiveType: '2g' } })), /record/)
})

test('the record: nothing held at first; one try at a time; kept clears it; the visitor\'s Stop is remembered', async () => {
  const store = memoryStore()
  const locks = lockManager()
  const rec = createAutoRecord(store, locks)
  assert.equal(rec.remembers(), true)
  assert.equal(await rec.hold(0), null)
  const t = tryOf(await rec.begin(1000))
  assert.ok(locks.held.has(AUTO_LOCK), 'the try holds the lock while it runs')
  assert.deepEqual(saved(store), under({ mark: { at: 1000, lock: AUTO_LOCK } }), 'marked with its lock')
  assert.equal(await rec.begin(1001), 'it is being got in this tab already', 'a second try in the same tab waits for the first')
  // Another tab of the same browser: the mark has its lock held behind it, so it is a try running, not a page that died.
  const other = createAutoRecord(store, locks)
  assert.equal(await other.hold(1002), 'another tab is getting it')
  assert.equal(await other.begin(1002), 'another tab is getting it', 'and its lock is not free')
  t.end('done', 2000)
  await tick()
  assert.equal(store.map.has(AUTO_KEY), false, 'kept: nothing left in the record')
  assert.equal(locks.held.has(AUTO_LOCK), false, 'and the lock is let go')
  t.end('failed', 2001)
  assert.equal(store.map.has(AUTO_KEY), false, 'a try ends once')
  tryOf(await rec.begin(3000)).end('stopped', 3100)
  assert.equal(await rec.hold(4000), STOPPED)
  assert.equal(await createAutoRecord(store, lockManager()).hold(10 * 24 * HOUR), STOPPED, 'remembered on later visits')
  assert.equal(store.map.has(`${AUTO_KEY}:probe`), false, 'remembers() leaves nothing behind')
})

test('the record: a try that ended short waits an hour, a second a day, and a third leaves it to the button', async () => {
  const store = memoryStore()
  const rec = createAutoRecord(store, lockManager())
  const fail = async (at: number): Promise<void> => {
    tryOf(await rec.begin(at)).end('failed', at)
    await tick()
  }
  await fail(0)
  assert.match((await rec.hold(1)) ?? '', /the last try to get it ended short: the next one is in 60 minutes, or now with the button/)
  assert.match((await rec.hold(BACKOFF_MS[0] - 30 * 60_000)) ?? '', /in 30 minutes/)
  assert.equal(await rec.hold(BACKOFF_MS[0]), null, 'an hour later it tries again')
  await fail(BACKOFF_MS[0])
  assert.match((await rec.hold(BACKOFF_MS[0] + 1)) ?? '', /in 24 hours/)
  assert.equal(await rec.hold(BACKOFF_MS[0] + BACKOFF_MS[1]), null, 'a day later it tries again')
  await fail(BACKOFF_MS[0] + BACKOFF_MS[1])
  assert.match((await rec.hold(100 * 24 * HOUR)) ?? '', /the last tries to get it ended short, so it waits for the button/, 'after three, for good')
  // A paused try (the network changed, a choice, the city ended) counts for nothing.
  const store2 = memoryStore()
  const rec2 = createAutoRecord(store2, lockManager())
  tryOf(await rec2.begin(0)).end('paused', 0)
  assert.equal(await rec2.hold(1), null)
  assert.equal(store2.map.has(AUTO_KEY), false)
  // After three, not even begin starts one (it reads the holds again once the lock is its own).
  assert.match(String(await rec.begin(200 * 24 * HOUR)), /waits for the button/)
  // Kept after a failure: the failures are forgotten.
  tryOf(await rec2.begin(1)).end('failed', 1)
  await tick()
  tryOf(await rec2.begin(1 + BACKOFF_MS[0])).end('done', 2 + BACKOFF_MS[0])
  assert.equal(await rec2.hold(3 + BACKOFF_MS[0]), null)
  assert.equal(store2.map.has(AUTO_KEY), false)
})

test('the record: a page that closed mid-way is counted once, lets the next visit try again, and the second leaves it to the button', async () => {
  const store = memoryStore()
  const first = createAutoRecord(store, lockManager())
  tryOf(await first.begin(0)) // a try begins, and the page dies in it (no pagehide, no end)
  // The next visit: a new page in a browser whose earlier page (and its lock) is gone.
  const second = createAutoRecord(store, lockManager())
  assert.equal(await second.hold(10), null, 'one page that died: the next visit tries once more')
  assert.deepEqual(saved(store), under({ kills: 1 }), 'counted, and its mark taken away')
  assert.equal(await second.hold(11), null, 'counted once')
  assert.deepEqual(saved(store), under({ kills: 1 }))
  tryOf(await second.begin(20)) // and dies again
  const third = createAutoRecord(store, lockManager())
  assert.match((await third.hold(30)) ?? '', /the page closed while it was getting the model, twice, so it waits for the button/)
  // A try that runs to its end, whatever its outcome, starts the count again; a pause does not.
  const s2 = memoryStore()
  tryOf(await createAutoRecord(s2, lockManager()).begin(0))
  const b = createAutoRecord(s2, lockManager())
  assert.equal(await b.hold(1), null)
  tryOf(await b.begin(2)).end('paused', 3)
  assert.deepEqual(saved(s2), under({ kills: 1 }), 'a pause keeps the count')
  await tick()
  tryOf(await b.begin(4)).end('failed', 5)
  assert.deepEqual(saved(s2), under({ fails: 1, failedAt: 5 }), 'a try that ended (short) is no page that died')
})

test('the record: two tabs that judge the same dead mark count it once; a mark that changed while one looked is not counted', async () => {
  // Locks whose query waits until the test lets it go: both tabs read the mark before either has counted it.
  const slow = (): AutoLocks & { go: () => void } => {
    const base = lockManager()
    const waiting: (() => void)[] = []
    return { ...base, query: () => new Promise((resolve) => { waiting.push(() => resolve({ held: [] })) }), go: () => { for (const w of waiting.splice(0)) w() } }
  }
  const store = memoryStore()
  store.map.set(AUTO_KEY, JSON.stringify(under({ mark: { at: 5, lock: AUTO_LOCK } })))
  const locks = slow()
  const a = createAutoRecord(store, locks), b = createAutoRecord(store, locks)
  const ha = a.hold(10), hb = b.hold(10)
  await tick()
  locks.go()
  assert.deepEqual([await ha, await hb], [null, null])
  assert.deepEqual(saved(store), under({ kills: 1 }), 'one page died, one counted, never two')
  // While a tab looks, another tab's try ends (its mark goes, its outcome is written): no kill is counted for it.
  store.map.set(AUTO_KEY, JSON.stringify(under({ mark: { at: 7, lock: AUTO_LOCK } })))
  const locks2 = slow()
  const c = createAutoRecord(store, locks2)
  const hc = c.hold(20)
  await tick()
  store.map.set(AUTO_KEY, JSON.stringify(under({ fails: 1, failedAt: 19 })))
  locks2.go()
  assert.match((await hc) ?? '', /ended short/)
  assert.deepEqual(saved(store), under({ fails: 1, failedAt: 19 }), 'no kill that never happened')
  // And one whose mark another tab replaced with its own while it looked: that tab's try is running.
  store.map.set(AUTO_KEY, JSON.stringify(under({ mark: { at: 8, lock: AUTO_LOCK } })))
  const locks3 = slow()
  const d = createAutoRecord(store, locks3)
  const hd = d.hold(30)
  await tick()
  store.map.set(AUTO_KEY, JSON.stringify(under({ mark: { at: 9, lock: AUTO_LOCK } })))
  locks3.go()
  assert.equal(await hd, 'another tab is getting it')
  assert.deepEqual(saved(store), under({ mark: { at: 9, lock: AUTO_LOCK } }), 'its live mark is left alone')
})

test('the record: begin reads the holds again once the lock is its own, so a Stop or a failure another tab wrote meanwhile holds it back', async () => {
  const store = memoryStore()
  const locks = lockManager()
  const a = createAutoRecord(store, locks)
  assert.equal(await a.hold(0), null)
  // Another tab's try ended short between this tab's hold and its begin.
  store.map.set(AUTO_KEY, JSON.stringify(under({ fails: 1, failedAt: 1 })))
  assert.match(String(await a.begin(2)), /ended short: the next one is in 60 minutes/)
  assert.equal(locks.held.has(AUTO_LOCK), false, 'the lock is let go')
  assert.equal(JSON.parse(store.map.get(AUTO_KEY) ?? '{}').mark, undefined, 'and nothing is marked')
  // Or the visitor pressed Stop there.
  store.map.set(AUTO_KEY, JSON.stringify(under({ off: STOPPED })))
  assert.equal(await a.begin(3), STOPPED)
  await tick()
  assert.equal(locks.held.has(AUTO_LOCK), false)
})

test('the record: a tapped download holds the lock while it is free, so another tab\'s page does not start beside it', async () => {
  const store = memoryStore()
  const locks = lockManager()
  const tab = createAutoRecord(store, locks)
  const release = await tab.claim()
  assert.ok(locks.held.has(AUTO_LOCK), 'the tap holds the lock')
  assert.equal(store.map.has(AUTO_KEY), false, 'and leaves no mark (a tap the system ends is not the page\'s try)')
  assert.equal(await tab.begin(0), 'it is being got in this tab already')
  const other = createAutoRecord(store, locks)
  assert.equal(await other.hold(0), null)
  assert.equal(await other.begin(0), 'another tab is getting it')
  // A second claim while it is held (another tab's tap) holds nothing, and its release lets nothing go.
  const none = await other.claim()
  none()
  assert.ok(locks.held.has(AUTO_LOCK))
  release()
  release()
  await tick()
  assert.equal(locks.held.has(AUTO_LOCK), false, 'let go once the tap ends')
  tryOf(await other.begin(1)).end('done', 2)
  // Without Web Locks a claim holds nothing.
  ;(await createAutoRecord(store, null).claim())()
})

test('the record: a page that unloads mid-way (pagehide) takes its mark with it, so it is not counted as one that died', async () => {
  const store = memoryStore()
  const locks = lockManager()
  const rec = createAutoRecord(store, locks)
  tryOf(await rec.begin(0))
  // Another tab with no try of its own closes while this one runs: this tab's mark stays.
  const quiet = createAutoRecord(store, locks)
  quiet.leave()
  assert.deepEqual(saved(store), under({ mark: { at: 0, lock: AUTO_LOCK } }), 'a tab with no try takes nothing')
  rec.leave()
  assert.equal(store.map.has(AUTO_KEY), false)
  assert.equal(await createAutoRecord(store, lockManager()).hold(1), null)
  assert.equal(store.map.has(AUTO_KEY), false, 'nothing counted')
  // A leave after another tab's mark replaced its own takes nothing.
  const again = createAutoRecord(store, lockManager())
  tryOf(await again.begin(50))
  store.map.set(AUTO_KEY, JSON.stringify(under({ mark: { at: 99, lock: AUTO_LOCK } })))
  again.leave()
  assert.deepEqual(saved(store), under({ mark: { at: 99, lock: AUTO_LOCK } }))
})

test('the record without Web Locks marks its try with no lock (any mark found is a page that died) and never throws when the storage does', async () => {
  const store = memoryStore()
  const rec = createAutoRecord(store, null)
  const t = tryOf(await rec.begin(0))
  assert.deepEqual(saved(store), under({ mark: { at: 0, lock: null } }))
  assert.equal(await rec.begin(1), 'it is being got in this tab already', 'one try at a time in a tab, locks or none')
  assert.deepEqual(saved(store), under({ mark: { at: 0, lock: null } }), 'its mark untouched')
  t.end('paused', 2)
  tryOf(await rec.begin(3))
  assert.equal(await createAutoRecord(store, null).hold(4), null)
  assert.deepEqual(saved(store), under({ kills: 1 }))
  // Unreadable or odd records are nothing held.
  for (const raw of ['not json', '[1,2]', 'null', `{"v":1,"pin":"${PIN}","fails":-3,"kills":"x","off":""}`]) {
    const s = memoryStore()
    s.map.set(AUTO_KEY, raw)
    assert.equal(await createAutoRecord(s, lockManager()).hold(0), null, raw)
  }
  const broken = createAutoRecord(memoryStore(true), lockManager())
  assert.equal(broken.remembers(), false, 'a storage that refuses cannot remember a Stop')
  assert.equal(createAutoRecord(null, lockManager()).remembers(), false, 'nor can no storage')
  assert.equal(await broken.hold(0), null)
  tryOf(await broken.begin(0)).end('failed', 1)
  broken.leave()
  // Locks that throw are no locks granted: no try.
  const bad: AutoLocks = { request: () => { throw new Error('denied') }, query: async () => { throw new Error('denied') } }
  assert.equal(await createAutoRecord(memoryStore(), bad).begin(0), 'another tab is getting it')
})

/** A work the test steps, for the real job (siteJob.ts). */
function steppedWork(): { get: SiteGet; calls: { how: SiteJobHow; progress: (p: SiteModelProgress) => void; signal: AbortSignal; resolve: (line: string) => void; reject: (e: unknown) => void }[] } {
  const calls: ReturnType<typeof steppedWork>['calls'] = []
  const get: SiteGet = (how, progress, signal) => new Promise<string>((resolve, reject) => { calls.push({ how, progress, signal, resolve, reject }) })
  return { get, calls }
}

const WIFI: Link = { type: 'wifi', saveData: false, effectiveType: '4g' }
const CELL: Link = { type: 'cellular', saveData: false, effectiveType: '4g' }

/** A page for createSiteAuto: every step it asks is logged, each answer can be swapped. */
function page(o: { facts?: () => AutoFacts; host?: Partial<AutoHost>; store?: ReturnType<typeof memoryStore>; pin?: typeof SITE_MODEL } = {}) {
  const store = o.store ?? memoryStore()
  const locks = lockManager()
  const rec = createAutoRecord(store, locks, o.pin)
  const calls: string[] = []
  const record: AutoRecord = {
    hold: (n) => { calls.push('hold'); return rec.hold(n) },
    begin: (n) => { calls.push('begin'); return rec.begin(n) },
    claim: () => rec.claim(),
    busy: () => { calls.push('busy'); return rec.busy() },
    remembers: () => rec.remembers(),
    decline: () => { calls.push('decline'); rec.decline() },
    leave: () => rec.leave(),
  }
  const work = steppedWork()
  const job = createSiteJob(work.get)
  const said: string[] = []
  const state = { link: WIFI as Link | null, offline: false, changed: null as (() => void) | null }
  const h: AutoHost = {
    seen: async () => { calls.push('seen') },
    ended: () => null,
    served: () => { calls.push('served'); return true },
    facts: async () => { calls.push('facts'); return o.facts ? o.facts() : facts({ link: state.link }) },
    offer: async () => { calls.push('offer'); return { kept: false } },
    refusal: async () => { calls.push('refusal'); return null },
    link: () => state.link,
    onLink: (cb) => { calls.push('onLink'); state.changed = cb; return () => { calls.push('unlink'); state.changed = null } },
    offline: () => state.offline,
    record,
    job,
    say: (l) => { said.push(l) },
    now: () => 10 * 24 * HOUR,
    ...o.host,
  }
  return { h, calls, store, locks, work, job, said, state, saved: () => JSON.parse(store.map.get(AUTO_KEY) ?? 'null') as Record<string, unknown> | null }
}

test('the start: once seen, the facts, the record, the manifest, the room, the lock, the facts again, then the job; kept, said, and the record cleared', async () => {
  const p = page()
  const auto = createSiteAuto(p.h)
  const run = auto()
  await until(() => p.work.calls.length === 1, 'the job is started')
  assert.deepEqual(p.calls, ['seen', 'served', 'facts', 'hold', 'offer', 'refusal', 'begin', 'facts', 'onLink'])
  assert.equal(p.work.calls[0].how, 'auto')
  assert.deepEqual(p.saved()?.mark, { at: 10 * 24 * HOUR, lock: AUTO_LOCK }, 'marked while it runs')
  p.work.calls[0].resolve(`${SITE_MODEL.file} is kept in this page (553 MB)`)
  assert.equal(await run, `${SITE_MODEL.file} is kept in this page (553 MB)`)
  assert.equal(p.calls.at(-1), 'unlink', 'it stops listening to the connection once the job ends')
  assert.deepEqual(p.said, [`${SITE_MODEL.file} is kept in this page (553 MB)`], 'the toast says what was kept')
  assert.equal(p.saved(), null, 'kept: nothing left in the record')
  assert.equal(await auto(), 'the page has looked already this visit', 'once a city')
  assert.equal(p.work.calls.length, 1)
})

test('the Windows app\'s start: the same steps over the model it carries, with no connection, in the app\'s words', async () => {
  // The host reports no connection (the copy never leaves the machine), so nothing about the link holds it back.
  const p = page({ host: { link: () => null, offline: () => false } })
  const run = createSiteAuto(p.h, APP_MODEL, 'Sloane', 'app')()
  await until(() => p.work.calls.length === 1, 'the job is started')
  assert.deepEqual(p.calls, ['seen', 'served', 'facts', 'hold', 'offer', 'refusal', 'begin', 'facts', 'onLink'])
  p.work.calls[0].resolve(`${APP_MODEL.file} is kept in this page (1.3 GB)`)
  assert.equal(await run, `${APP_MODEL.file} is kept in this page (1.3 GB)`)
  // What it says where it cannot: the app's words, never the site's.
  assert.equal(await createSiteAuto(page({ host: { served: () => false } }).h, APP_MODEL, 'Sloane', 'app')(), 'this app cannot read a model of its own')
  assert.equal(await createSiteAuto(page({ host: { offer: async () => null } }).h, APP_MODEL, 'Sloane', 'app')(), 'this app carries no model (the installer puts one beside the app; the bare .exe has none)')
  const kept = await createSiteAuto(page({ host: { offer: async () => ({ kept: true }) } }).h, APP_MODEL, 'Sloane', 'app')()
  assert.equal(kept, `${APP_MODEL.file} is kept in this page already`)
})

test('the NixOS launcher\'s start: the same steps over the model it serves beside the page, with no connection, in the launcher\'s words', async () => {
  const p = page({ host: { link: () => null, offline: () => false } })
  const run = createSiteAuto(p.h, APP_MODEL, 'Sloane', 'launcher')()
  await until(() => p.work.calls.length === 1, 'the job is started')
  assert.deepEqual(p.calls, ['seen', 'served', 'facts', 'hold', 'offer', 'refusal', 'begin', 'facts', 'onLink'])
  p.work.calls[0].resolve(`${APP_MODEL.file} is kept in this page (1.3 GB)`)
  assert.equal(await run, `${APP_MODEL.file} is kept in this page (1.3 GB)`)
  assert.equal(await createSiteAuto(page({ host: { served: () => false } }).h, APP_MODEL, 'Sloane', 'launcher')(), 'only a page the launcher opened with models=1 is served its model')
  assert.equal(await createSiteAuto(page({ host: { offer: async () => null } }).h, APP_MODEL, 'Sloane', 'launcher')(), 'the launcher serves no model beside the page (its package was built without one, or another server took its address)')
})

test('the start waits until the page is seen, and a city that ended or halted starts nothing', async () => {
  let show!: () => void
  const p = page({ host: { seen: () => new Promise<void>((resolve) => { show = resolve }) } })
  const run = createSiteAuto(p.h)()
  for (let i = 0; i < 20; i++) await tick()
  assert.deepEqual(p.calls, [], 'nothing is read or asked while the page is in the background')
  show()
  await until(() => p.work.calls.length === 1, 'then it goes')
  p.work.calls[0].resolve('kept')
  await run
  for (const why of ['the city ended', 'the city halted']) {
    const q = page({ host: { ended: () => why } })
    assert.equal(await createSiteAuto(q.h)(), why)
    assert.deepEqual(q.calls, ['seen'], 'nothing read, nothing asked')
  }
  // A halt while it asks: the lock is its own, but the job is never started, and the try is only paused.
  let halted: string | null = null
  const r = page({ host: { ended: () => halted, refusal: async () => { halted = 'the city halted'; return null } } })
  assert.equal(await createSiteAuto(r.h)(), 'the city halted')
  assert.equal(r.work.calls.length, 0)
  assert.equal(r.saved(), null, 'a pause counts for nothing')
  assert.equal(r.locks.held.has(AUTO_LOCK), false)
})

test('the start stops at each hold before the site is asked for anything, and starts no job', async () => {
  const cases: { name: string; p: ReturnType<typeof page>; want: RegExp; asked: string[] }[] = []
  const add = (name: string, p: ReturnType<typeof page>, want: RegExp, asked: string[]): void => { cases.push({ name, p, want, asked }) }
  add('not the web copy', page({ host: { served: () => false } }), /only the web copy/, ['seen'])
  add('on mobile data', page({ facts: () => facts({ link: CELL }) }), /mobile data/, ['seen', 'served', 'facts'])
  add('a model server chosen', page({ facts: () => facts({ provider: 'ollama' }) }), /ollama provider is chosen/, ['seen', 'served', 'facts'])
  add('a file of the visitor\'s own kept', page({ facts: () => facts({ own: 'mine.gguf' }) }), /of your own \(mine\.gguf\)/, ['seen', 'served', 'facts'])
  add('a record it cannot keep', page({ facts: () => facts({ remembers: false }) }), /record/, ['seen', 'served', 'facts'])
  const stopped = page()
  stopped.store.map.set(AUTO_KEY, JSON.stringify(under({ off: STOPPED })))
  add('the visitor stopped it before', stopped, new RegExp(STOPPED), ['seen', 'served', 'facts', 'hold'])
  add('no model beside the page', page({ host: { offer: async () => null } }), /serves no model/, ['seen', 'served', 'facts', 'hold'])
  add('kept already, by the manifest\'s look', page({ host: { offer: async () => ({ kept: true }) } }), /kept in this page already/, ['seen', 'served', 'facts', 'hold'])
  add('another tab holds the lock', page(), /another tab is getting it/, ['seen', 'served', 'facts', 'hold', 'offer', 'refusal', 'begin'])
  add('no room', page({ host: { refusal: async () => 'the page\'s storage has room for 100 MB' } }), /room for 100 MB/, ['seen', 'served', 'facts', 'hold', 'offer'])
  const blocker = cases.find((c) => c.name === 'another tab holds the lock')?.p
  assert.ok(blocker)
  const releaseOther = await createAutoRecord(blocker.store, blocker.locks).claim()
  for (const c of cases) {
    const run = createSiteAuto(c.p.h)()
    // Bounded: a start that went past its hold would wait on the stepped work for ever.
    const out = await Promise.race([run, new Promise<string>((resolve) => setTimeout(() => resolve('it went on to the job'), 200))])
    assert.match(out, c.want, c.name)
    assert.equal(c.p.work.calls.length, 0, `${c.name}: no job`)
    if (c.p !== blocker) assert.equal(c.p.locks.held.has(AUTO_LOCK), false, `${c.name}: no lock`)
    // Exactly the steps before the hold, nothing after: the manifest is never asked before the record's holds.
    assert.deepEqual(c.p.calls.filter((x) => x !== 'onLink' && x !== 'unlink'), c.asked, `${c.name}: what it asked`)
  }
  releaseOther()
  // A job running already (a tap that came first), or another tab holding the lock.
  // A job running already in this tab (a tap that came first).
  const tapped = page()
  void tapped.job.start('tap')
  const out = await Promise.race([createSiteAuto(tapped.h)(), new Promise<string>((resolve) => setTimeout(() => resolve('it waited on the tap\'s job'), 200))])
  assert.equal(out, 'it is being got already')
  assert.equal(tapped.work.calls.length, 1, 'the tap\'s, and no other')
  assert.ok(!tapped.calls.includes('begin'), 'and no try of its own begins')
})

test('the start reads the facts again once the lock is its own: what changed while it asked holds it back, as a pause', async () => {
  for (const [name, late, want] of [
    ['the connection turned to mobile data', facts({ link: CELL }), /mobile data/],
    ['the visitor chose a model server', facts({ provider: 'claude' }), /claude provider/],
    ['the visitor picked a file of their own', facts({ busy: 'a model file is being kept in this page just now' }), /being kept/],
    ['another tab kept it', facts({ kept: true }), /kept in this page already/],
  ] as const) {
    let n = 0
    const p = page({ facts: () => (++n === 1 ? facts({ link: WIFI }) : late) })
    const out = await Promise.race([createSiteAuto(p.h)(), new Promise<string>((resolve) => setTimeout(() => resolve('it went on to the job'), 200))])
    assert.match(out, want, name)
    assert.equal(p.work.calls.length, 0, `${name}: no job`)
    assert.equal(p.saved(), null, `${name}: a pause, nothing counted`)
    await tick()
    assert.equal(p.locks.held.has(AUTO_LOCK), false, `${name}: the lock let go`)
  }
})

test('the start: the visitor\'s Stop is remembered; the connection turning costly stops it as a pause, and says so', async () => {
  const p = page()
  const run = createSiteAuto(p.h)()
  await until(() => p.work.calls.length === 1, 'started')
  p.state.changed?.()
  assert.equal(p.job.state()?.phase, 'running', 'a change that is not costly changes nothing')
  p.state.link = CELL
  p.state.changed?.()
  assert.equal(p.job.state()?.phase, 'stopped', 'mobile data stops it')
  assert.equal(p.work.calls[0].signal.aborted, true)
  p.work.calls[0].reject(p.work.calls[0].signal.reason)
  assert.equal(await run, 'stopped (network)')
  assert.equal(p.saved(), null, 'a pause: nothing counted')
  assert.match(p.said.join(' | '), /^Sloane's model waits: this device is on mobile data; the page gets it on a later visit, or now with the button on Sloane's card$/)
  const q = page()
  const run2 = createSiteAuto(q.h)()
  await until(() => q.work.calls.length === 1, 'started')
  assert.ok(q.job.stop('person'))
  q.work.calls[0].reject(new DOMException('stopped', 'AbortError'))
  assert.equal(await run2, 'stopped (person)')
  assert.equal(q.saved()?.off, STOPPED, 'the visitor\'s Stop is remembered')
  assert.deepEqual(q.said, [], 'and needs no toast')
})

test('the start: a try that ended short is counted and said, unless the connection says why (then a pause); a choice made meanwhile is a pause; a tap that came first is the visitor\'s', async () => {
  const p = page()
  const run = createSiteAuto(p.h)()
  await until(() => p.work.calls.length === 1, 'started')
  p.work.calls[0].reject(new Error('its SHA-256 differs from the one this page was built for'))
  assert.match(await run, /SHA-256 differs/)
  assert.equal(p.saved()?.fails, 1, 'counted')
  assert.deepEqual(p.said, ['Sloane\'s model was not kept: its SHA-256 differs from the one this page was built for'])
  // The network dropped it (Chrome cuts a fetch when the network changes, often before the change is told).
  for (const [name, set] of [['offline', (q: ReturnType<typeof page>) => { q.state.offline = true }], ['now on mobile data', (q: ReturnType<typeof page>) => { q.state.link = CELL }]] as const) {
    const q = page()
    const r = createSiteAuto(q.h)()
    await until(() => q.work.calls.length === 1, 'started')
    set(q)
    q.work.calls[0].reject(new TypeError('Failed to fetch'))
    assert.match(await r, /^paused: /, name)
    assert.equal(q.saved(), null, `${name}: nothing counted`)
    assert.match(q.said.join(' | '), /^Sloane's model waits: /, `${name}: said`)
  }
  // The work held itself back (the visitor chose a provider while it came): a pause, no toast.
  const c = page()
  const rc = createSiteAuto(c.h)()
  await until(() => c.work.calls.length === 1, 'started')
  c.work.calls[0].reject(new SiteJobHeld('choice', 'the ollama provider is chosen'))
  assert.equal(await rc, 'stopped (choice)')
  assert.equal(c.saved(), null)
  assert.deepEqual(c.said, [])
  // A tap that started the job once the lock was this tab's (as the facts were read again): the end is the tap's.
  let reads = 0
  const t = page({ facts: () => { if (++reads === 2) void t.job.start('tap'); return facts({ link: WIFI }) } })
  const rt = createSiteAuto(t.h)()
  await until(() => t.work.calls.length === 1, 'the tap\'s job')
  t.work.calls[0].reject(new Error('the site did not send the model (HTTP 503)'))
  await rt
  assert.equal(t.work.calls[0].how, 'tap')
  assert.equal(t.work.calls.length, 1, 'one job, the tap\'s')
  assert.equal(t.saved(), null, 'a tap\'s failure is not the page\'s')
  assert.deepEqual(t.said, [], 'and its card says why, not a toast')
})

/** The site's former model as the page keeps it: the old pin's name and size (siteModel.ts RETIRED). */
const OLD_SITE: KeptName = Object.freeze({ name: 'Qwen2.5-0.5B-Instruct-Q4_K_M.gguf', bytes: 397_808_192, durable: true })
/** The Windows app's and the launcher's former model as the page keeps it. */
const OLD_APP: KeptName = Object.freeze({ name: 'Qwen2.5-1.5B-Instruct-Q4_K_M.gguf', bytes: 986_048_768, durable: true })
/** A file the visitor picked that only shares the former model's name. */
const SAME_NAME: KeptName = Object.freeze({ name: OLD_SITE.name, bytes: 397_808_000, durable: true })
const NEW_SITE: KeptName = Object.freeze({ name: SITE_MODEL.file, bytes: SITE_MODEL.bytes, durable: true })

test('the former pins are the old site and app pins, by source, and a kept file is one only by its name and its size', () => {
  assert.deepEqual(RETIRED.site, [{ file: 'Qwen2.5-0.5B-Instruct-Q4_K_M.gguf', bytes: 397_808_192, sha256: '6eb923e7d26e9cea28811e1a8e852009b21242fb157b26149d3b188f3a8c8653', title: 'Qwen2.5 0.5B Instruct' }])
  assert.deepEqual(RETIRED.app, [{ file: 'Qwen2.5-1.5B-Instruct-Q4_K_M.gguf', bytes: 986_048_768, sha256: '1adf0b11065d8ad2e8123ea110d1ec956dab4ab038eab665614adba04b6c3370', title: 'Qwen2.5 1.5B Instruct' }])
  assert.equal(RETIRED.launcher, RETIRED.app, 'the launcher carried the app\'s model')
  assert.ok(Object.isFrozen(RETIRED) && Object.isFrozen(RETIRED.site) && Object.isFrozen(RETIRED.site[0]) && Object.isFrozen(RETIRED.app[0]))
  for (const [from, list] of Object.entries(RETIRED)) {
    const pin = from === 'site' ? SITE_MODEL : APP_MODEL
    for (const r of list) {
      assert.match(r.sha256, /^[0-9a-f]{64}$/)
      assert.notEqual(r.file, pin.file, `${from}: a former pin is not the current one`)
      assert.notEqual(r.sha256, pin.sha256, `${from}: nor its SHA-256 (the smoke's pinnedPage refuses a second copy of the current one)`)
    }
  }
  assert.equal(formerOf(OLD_SITE, RETIRED.site), RETIRED.site[0])
  assert.equal(formerOf(SAME_NAME, RETIRED.site), null, 'the same name at another size is not the former model')
  assert.equal(formerOf({ name: 'qwen2.5-0.5b-instruct-q4_k_m.gguf', bytes: OLD_SITE.bytes }, RETIRED.site), null, 'nor another name of the same size')
  assert.equal(formerOf(OLD_APP, RETIRED.site), null, 'the app\'s former model is not the site\'s')
  assert.equal(formerOf(OLD_APP, RETIRED.launcher), RETIRED.app[0])
})

test('a kept copy of the site\'s former model is not a model of the visitor\'s own, so the page\'s own get goes as for a fresh visitor', () => {
  const site = (chosen: string | null, kept: readonly KeptName[]): string | null => ownModel(chosen, kept, SITE_MODEL, RETIRED.site)
  // A returning visitor: the old 0.5B kept, chosen (the page chose it when it kept it), or only kept.
  assert.equal(site(OLD_SITE.name, [OLD_SITE]), null)
  assert.equal(site(null, [OLD_SITE]), null)
  assert.deepEqual(autoVerdict(facts({ own: site(OLD_SITE.name, [OLD_SITE]) })), { go: true }, 'the kept 0.5B no longer blocks the page\'s own get')
  assert.deepEqual(autoVerdict(facts({ provider: 'inpage', own: site(null, [OLD_SITE]) })), { go: true })
  // The rule as it stood (any kept or chosen file not of the pin's name) held this visitor back for good.
  const before = (chosen: string | null, kept: readonly KeptName[]): string | null => (chosen !== null && chosen !== SITE_MODEL.file ? chosen : (kept.find((m) => m.name !== SITE_MODEL.file)?.name ?? null))
  assert.equal(autoVerdict(facts({ own: before(OLD_SITE.name, [OLD_SITE]) })).go, false, 'the old rule refused it')
  // A former model's name chosen but no longer kept: no file of the visitor's own to keep, so nothing blocks.
  assert.equal(site(OLD_SITE.name, []), null)
  assert.equal(ownChoice(OLD_SITE.name, [], SITE_MODEL, RETIRED.site), null)
  // The current pin chosen, the former one kept beside it: nothing of the visitor's own either.
  assert.equal(site(SITE_MODEL.file, [OLD_SITE]), null)
})

test('a file of the visitor\'s own still blocks: the former model\'s name at another size, any other name, and the other source\'s former model', () => {
  const site = (chosen: string | null, kept: readonly KeptName[]): string | null => ownModel(chosen, kept, SITE_MODEL, RETIRED.site)
  const why = (own: string | null): string => {
    const v = autoVerdict(facts({ own }))
    assert.equal(v.go, false)
    return v.go ? '' : v.why
  }
  // The same name, another size: the visitor's own, chosen or only kept.
  assert.equal(site(SAME_NAME.name, [SAME_NAME]), SAME_NAME.name)
  assert.equal(site(null, [SAME_NAME]), SAME_NAME.name)
  assert.match(why(site(SAME_NAME.name, [SAME_NAME])), /a model file of your own \(Qwen2\.5-0\.5B-Instruct-Q4_K_M\.gguf\) is in this page/)
  // Both kept under the one name: the name chosen may be either, so it is the visitor's.
  assert.equal(site(OLD_SITE.name, [OLD_SITE, SAME_NAME]), OLD_SITE.name)
  assert.equal(ownChoice(OLD_SITE.name, [OLD_SITE, SAME_NAME], SITE_MODEL, RETIRED.site), OLD_SITE.name)
  // Any other file kept or chosen beside the former model.
  assert.equal(site(null, [OLD_SITE, { name: 'my-own-7b.gguf', bytes: 4_000_000_000 }]), 'my-own-7b.gguf')
  assert.equal(site(OLD_SITE.name, [{ name: 'my-own-7b.gguf', bytes: 4_000_000_000 }, OLD_SITE]), 'my-own-7b.gguf', 'the former model chosen, another file kept: the other is the visitor\'s')
  assert.equal(site('my-own-7b.gguf', [OLD_SITE]), 'my-own-7b.gguf', 'another file chosen (gone or not)')
  // Per source: in the web copy the app's former model is a file the visitor picked, and in the app the site's is.
  assert.equal(site(null, [OLD_APP]), OLD_APP.name)
  assert.equal(ownModel(null, [OLD_APP], APP_MODEL, RETIRED.app), null)
  assert.equal(ownModel(OLD_APP.name, [OLD_APP], APP_MODEL, RETIRED.launcher), null)
  assert.equal(ownModel(null, [OLD_SITE], APP_MODEL, RETIRED.app), OLD_SITE.name)
  // With no former pins given, the rule is the one it was.
  assert.equal(ownModel(OLD_SITE.name, [OLD_SITE], SITE_MODEL), OLD_SITE.name)
  assert.equal(ownChoice(SITE_MODEL.file, [], SITE_MODEL, RETIRED.site), null)
  assert.equal(ownChoice(null, [OLD_SITE], SITE_MODEL, RETIRED.site), null)
  // The former model kept, as the brain readout is told: by its name and size, and only where it would be forgotten
  // (no file of another size under its name).
  assert.equal(formerKept([NEW_SITE, OLD_SITE], RETIRED.site), OLD_SITE)
  assert.equal(formerKept([NEW_SITE, SAME_NAME], RETIRED.site), null)
  assert.equal(formerKept([NEW_SITE, SAME_NAME, OLD_SITE], RETIRED.site), null)
  assert.equal(formerKept([OLD_APP], RETIRED.site), null)
  assert.equal(formerKept([OLD_APP], RETIRED.app), OLD_APP)
})

test('the start for a returning visitor with the former model kept: the same checks as a fresh visitor, the room among them, then the job', async () => {
  const kept = [OLD_SITE]
  const returning = (): AutoFacts => facts({ link: WIFI, own: ownModel(OLD_SITE.name, kept, SITE_MODEL, RETIRED.site) })
  const p = page({ facts: returning })
  const run = createSiteAuto(p.h)()
  await until(() => p.work.calls.length === 1, 'the job is started')
  assert.deepEqual(p.calls, ['seen', 'served', 'facts', 'hold', 'offer', 'refusal', 'begin', 'facts', 'onLink'])
  p.work.calls[0].resolve(`${SITE_MODEL.file} is kept in this page (553 MB)`)
  assert.equal(await run, `${SITE_MODEL.file} is kept in this page (553 MB)`)
  // The room is counted with the former copy still in the storage's use: a refusal holds it back, as for anyone.
  const room = 'this model needs 553 MB and this page\'s storage has 300 MB free (64 MB is kept spare as well): free some space in this browser, or choose a smaller model'
  const q = page({ facts: returning, host: { refusal: async () => { q.calls.push('refusal'); return room } } })
  assert.equal(await createSiteAuto(q.h)(), room)
  assert.equal(q.work.calls.length, 0, 'no job')
  // The connection and the browser's checks hold it back too.
  const c = page({ facts: () => ({ ...returning(), link: CELL }) })
  assert.match(await createSiteAuto(c.h)(), /mobile data/)
  const b = page({ facts: () => ({ ...returning(), lasting: false }) })
  assert.match(await createSiteAuto(b.h)(), /cannot keep files for the page/)
  assert.equal(c.work.calls.length + b.work.calls.length, 0)
})

/**
 * The page's kept models and its choice, in memory, with the forget the in-page mind makes (every file of a name).
 * The pin has loaded on this device (`loaded`) unless a test says otherwise, this tab's mind holds no file unless
 * `using` names one, and no other tab uses a file unless `others` names it.
 */
function keptPage(models: KeptName[], chosen: string | null) {
  const events: string[] = []
  const state = {
    models, chosen, listFails: false, forgetFails: false, forgetKeeps: false, loaded: true, others: new Set<string>(),
    using: null as string | null,
  }
  const host: FormerHost = {
    kept: async () => {
      events.push('list')
      if (state.listFails) throw new Error('storage refused')
      return [...state.models]
    },
    chosen: () => state.chosen,
    using: () => state.using,
    loaded: () => state.loaded,
    inUse: async (name) => state.others.has(name),
    forget: async (name) => {
      events.push(`forget ${name}`)
      if (state.forgetFails) throw new Error('could not remove it')
      if (!state.forgetKeeps) state.models = state.models.filter((m) => m.name !== name)
      if (state.chosen === name) state.chosen = null
      return `forgot ${name}`
    },
  }
  /** The keep at the download's end: the new file kept (newest first) and chosen, as App.tsx keepWith and inPage.adopt
   *  do. */
  const keepNew = (durable = true): string => {
    events.push('kept')
    state.models = [{ ...NEW_SITE, durable }, ...state.models]
    state.chosen = NEW_SITE.name
    return `${NEW_SITE.name} is kept in this page (553 MB)`
  }
  return { host, events, state, keepNew }
}

/** A deferred keep: the download and keep the test ends by hand. */
function deferred<T>(): { promise: Promise<T>; resolve: (v: T) => void; reject: (e: unknown) => void } {
  let resolve!: (v: T) => void
  let reject!: (e: unknown) => void
  const promise = new Promise<T>((a, b) => { resolve = a; reject = b })
  return { promise, resolve, reject }
}

test('keepReplacing forgets the former model only once the new one is kept, and says so', async () => {
  const k = keptPage([OLD_SITE], OLD_SITE.name)
  const d = deferred<string>()
  const run = keepReplacing(() => d.promise.then(() => k.keepNew()), k.host, SITE_MODEL, RETIRED.site)
  for (let i = 0; i < 20; i++) await tick()
  assert.equal(k.events.length, 0, 'nothing listed or forgotten while the download runs')
  assert.deepEqual(k.state.models, [OLD_SITE], 'the former model stays kept meanwhile')
  assert.equal(k.state.chosen, OLD_SITE.name, 'and chosen, so it still answers')
  d.resolve('arrived')
  const line = await run
  assert.deepEqual(k.events, ['kept', 'list', `forget ${OLD_SITE.name}`, 'list'], 'kept first, then listed, forgotten and listed again')
  assert.deepEqual(k.state.models.map((m) => m.name), [SITE_MODEL.file])
  assert.equal(k.state.chosen, SITE_MODEL.file)
  assert.equal(line, `${SITE_MODEL.file} is kept in this page (553 MB); Qwen2.5-0.5B-Instruct-Q4_K_M.gguf, the model it replaces, is no longer kept in this page`)
  // The app's and the launcher's former model goes the same way, under their own pin.
  const a = keptPage([OLD_APP], OLD_APP.name)
  const appKept = { name: APP_MODEL.file, bytes: APP_MODEL.bytes, durable: true }
  // Kept and chosen, as the real keep does (inPage.ts adopt chooses the file it kept).
  const keepApp = async (): Promise<string> => { a.state.models = [appKept, ...a.state.models]; a.state.chosen = appKept.name; return 'kept' }
  assert.match(await keepReplacing(keepApp, a.host, APP_MODEL, RETIRED.app), /^kept; Qwen2\.5-1\.5B-Instruct-Q4_K_M\.gguf, the model it replaces, is no longer kept in this page$/)
  assert.deepEqual(a.state.models, [appKept])
})

test('a download that fails or is stopped leaves the former model kept and chosen; the next try that keeps the new one forgets it', async () => {
  const k = keptPage([OLD_SITE], OLD_SITE.name)
  // Ended short, then not the pin.
  for (const e of [new Error('the download stopped at 120 of 553 MB: try again'), new Error('what this site sent is not the model this page was built for (its SHA-256 differs), so nothing was kept')]) {
    await assert.rejects(keepReplacing(() => Promise.reject(e), k.host, SITE_MODEL, RETIRED.site), (err: unknown) => err === e, 'the keep\'s own rejection, as it was')
  }
  assert.equal(k.events.length, 0, 'nothing listed or forgotten')
  assert.deepEqual(k.state.models, [OLD_SITE])
  assert.equal(k.state.chosen, OLD_SITE.name)
  // Through the real job: the visitor's Stop while it downloads.
  const job = createSiteJob((_how, onProgress, signal) => keepReplacing(() => new Promise<string>((resolve, reject) => {
    onProgress({ step: 'download', done: 1, total: SITE_MODEL.bytes })
    signal.addEventListener('abort', () => reject(signal.reason), { once: true })
    // The first try waits for its Stop; the second runs to the end.
    if (k.events.includes('second')) resolve(k.keepNew())
  }), k.host, SITE_MODEL, RETIRED.site))
  const first = job.start('tap')
  await until(() => job.state()?.phase === 'running' && (job.state() as { done: number }).done === 1, 'downloading')
  assert.equal(job.stop('person'), true)
  assert.deepEqual(await first, { id: 1, how: 'tap', phase: 'stopped', by: 'person' })
  for (let i = 0; i < 10; i++) await tick()
  assert.equal(k.events.length, 0, 'a stopped download forgets nothing')
  assert.deepEqual(k.state.models, [OLD_SITE], 'the former model is still kept')
  assert.equal(k.state.chosen, OLD_SITE.name, 'and still chosen: it answers as before')
  // The city ends mid-way, the same.
  const ended = createSiteJob((_how, _p, signal) => keepReplacing(() => new Promise<string>((_resolve, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason), { once: true })
  }), k.host, SITE_MODEL, RETIRED.site))
  const gone = ended.start('auto')
  await tick()
  ended.stop('page')
  assert.equal((await gone).phase, 'stopped')
  assert.deepEqual(k.state.models, [OLD_SITE])
  // The next try keeps it: only then is the former model forgotten.
  k.events.push('second')
  const second = await job.start('tap')
  assert.equal(second.phase, 'done')
  assert.match(second.phase === 'done' ? second.line : '', /the model it replaces, is no longer kept in this page$/)
  assert.deepEqual(k.events, ['second', 'kept', 'list', `forget ${OLD_SITE.name}`, 'list'])
  assert.deepEqual(k.state.models.map((m) => m.name), [SITE_MODEL.file])
})

test('forgetFormer forgets nothing until the pin is kept to last, never a file that only shares the name, and claims only what went', async () => {
  // The pin not kept (another tab forgot it since, or the keep's line came without it): nothing.
  const none = keptPage([OLD_SITE], null)
  assert.deepEqual(await forgetFormer(none.host, SITE_MODEL, RETIRED.site), [])
  assert.deepEqual(none.events, ['list'])
  // The pin's name at another size is not the pin.
  const odd = keptPage([{ ...NEW_SITE, bytes: 1 }, OLD_SITE], null)
  assert.deepEqual(await forgetFormer(odd.host, SITE_MODEL, RETIRED.site), [])
  assert.equal(odd.state.models.length, 2)
  // Kept for this visit only: the former copy, which lasts, stays.
  const visit = keptPage([OLD_SITE], OLD_SITE.name)
  assert.equal(await keepReplacing(async () => visit.keepNew(false), visit.host, SITE_MODEL, RETIRED.site), `${SITE_MODEL.file} is kept in this page (553 MB)`)
  assert.deepEqual(visit.state.models.map((m) => m.name), [SITE_MODEL.file, OLD_SITE.name])
  // A file of the visitor's own under the former model's name, at another size: the forget is by name, so neither goes.
  const mixed = keptPage([OLD_SITE, SAME_NAME], null)
  assert.equal(await keepReplacing(async () => mixed.keepNew(), mixed.host, SITE_MODEL, RETIRED.site), `${SITE_MODEL.file} is kept in this page (553 MB)`)
  assert.ok(!mixed.events.some((e) => e.startsWith('forget')), 'no forget asked')
  assert.deepEqual(mixed.state.models.map((m) => m.bytes), [SITE_MODEL.bytes, OLD_SITE.bytes, SAME_NAME.bytes])
  const own = keptPage([SAME_NAME], SAME_NAME.name)
  await keepReplacing(async () => own.keepNew(), own.host, SITE_MODEL, RETIRED.site)
  assert.deepEqual(own.state.models.map((m) => m.bytes), [SITE_MODEL.bytes, SAME_NAME.bytes], 'the same name alone, at another size, is never forgotten')
  // No former model kept: nothing asked.
  const fresh = keptPage([], null)
  assert.equal(await keepReplacing(async () => fresh.keepNew(), fresh.host, SITE_MODEL, RETIRED.site), `${SITE_MODEL.file} is kept in this page (553 MB)`)
  assert.deepEqual(fresh.events, ['kept', 'list'])
  // A forget that fails, or one that leaves the file there, is not said; a list that fails forgets nothing.
  for (const set of [(q: ReturnType<typeof keptPage>) => { q.state.forgetFails = true }, (q: ReturnType<typeof keptPage>) => { q.state.forgetKeeps = true }]) {
    const q = keptPage([OLD_SITE], OLD_SITE.name)
    set(q)
    assert.equal(await keepReplacing(async () => q.keepNew(), q.host, SITE_MODEL, RETIRED.site), `${SITE_MODEL.file} is kept in this page (553 MB)`)
    assert.ok(q.state.models.some((m) => m.name === OLD_SITE.name))
  }
  const blind = keptPage([NEW_SITE, OLD_SITE], null)
  blind.state.listFails = true
  assert.deepEqual(await forgetFormer(blind.host, SITE_MODEL, RETIRED.site), [])
  assert.equal(blind.state.models.length, 2)
  assert.deepEqual(await forgetFormer(keptPage([NEW_SITE, OLD_SITE], null).host, SITE_MODEL, []), [], 'no former pins: nothing')
  // The file this tab's in-page model holds stays too (the page's own keep lets an answer the former model gives run
  // to its end), for a later tidy once it is no longer held.
  const held = keptPage([NEW_SITE, OLD_SITE], NEW_SITE.name)
  held.state.using = OLD_SITE.name
  assert.deepEqual(await forgetFormer(held.host, SITE_MODEL, RETIRED.site), [], 'held by this tab')
  assert.ok(!held.events.some((e) => e.startsWith('forget')), 'no forget asked')
  held.state.using = NEW_SITE.name
  assert.deepEqual((await forgetFormer(held.host, SITE_MODEL, RETIRED.site)).map((r) => r.file), [OLD_SITE.name])
})

test('App.tsx reads the visitor\'s own model and forgets the former one through these rules, for its own source', () => {
  const app = readFileSync(new URL('../App.tsx', import.meta.url), 'utf8')
  assert.match(app, /const retired = RETIRED\[source\.from\]/)
  assert.match(app, /const listed = await PAGE_MODELS\(\)\.list\(\)\.catch\(\(\) => null\)\n\s*const kept = listed \?\? \[\]/)
  assert.match(app, /own: ownModel\(chosen, kept, pin, listed !== null \? retired : \[\]\)/, 'the facts\' own is ownModel\'s, the former model aside only where the list was read')
  assert.doesNotMatch(app, /kept\.find\(\(m\) => m\.name !== pin\.file\)/, 'the old rule is gone')
  assert.match(app, /ownChoice\(inPage\.settings\(\)\.model, kept \?\? \[\], pin, kept !== null \? retired : \[\]\)/, 'the choice check at the download\'s end')
  assert.match(app, /return keepReplacing\(\(\) => kept\.then\(/, 'the keep, then the forget')
  // Forgotten through the in-page mind; never the file chosen now or the one this tab's mind holds, never before the
  // pin has loaded on this device (the city's one mark), never one another tab has chosen or loaded as far as its
  // in-use lock tells.
  assert.match(app, lines(
    'chosen: () => inPage.settings().model,',
    'using: () => inPage.inUse(),',
    'loaded: () => (siteLoaded = loadedMark.has()),',
    'inUse: (name) => inPage.othersUse(name),',
    'forget: (name) => inPage.forget(name),',
  ))
  // At the pin's load here too, said in a toast.
  assert.ok(app.includes('void tidyFormer(formerHost, pin, retired).then((line) => {'
    + ' if (line) e.toast(MODEL_FILE, line) })'), 'the tidy at the pin\'s load, said in a toast')
  assert.match(app, /tidy: \(\) => tidyFormer\(formerHost, pin, retired\),\n\s*\}, pin, 'Sloane', source\.from\)/, 'what an earlier visit left, at the page\'s own start')
  // The room the page's own get counts: the former copy's bytes are in the storage's use until the keep has forgotten
  // it, so nothing takes them off.
  const refusal = app.slice(app.indexOf('const siteRefusal = async (): Promise<string | null> => {'), app.indexOf('const autoRecord = createAutoRecord('))
  assert.ok(refusal.length > 100, 'the room check is found')
  assert.match(refusal, /const room = await PAGE_MODELS\(\)\.usage\(\)/)
  assert.match(refusal, /return part \? roomRefusal\(pin\.bytes - part\.at, room, true\) : roomRefusal\(pin\.bytes, room\)/)
  assert.doesNotMatch(refusal, /retired|former|RETIRED/, 'no room is counted as freed before the new one is kept')
})

test('the former copy waits for the pin\'s first load on this device and for no other tab to use it', async () => {
  // Kept, not yet loaded here (a phone, a lite profile, or the page closed first): the keep forgets nothing.
  const k = keptPage([OLD_SITE], OLD_SITE.name)
  k.state.loaded = false
  assert.equal(await keepReplacing(async () => k.keepNew(), k.host, SITE_MODEL, RETIRED.site),
    `${SITE_MODEL.file} is kept in this page (553 MB)`, 'nothing said of the former copy')
  assert.ok(!k.events.some((e) => e.startsWith('forget')), 'no forget asked')
  assert.equal(await tidyFormer(k.host, SITE_MODEL, RETIRED.site), null, 'nor at a start before the load')
  // Loaded once (App.tsx onPageLoaded): the tidy at that load forgets it.
  k.state.loaded = true
  assert.equal(await tidyFormer(k.host, SITE_MODEL, RETIRED.site),
    `${OLD_SITE.name}, the model ${SITE_MODEL.file} replaces, is no longer kept in this page`)
  // Another tab has it chosen or loaded, or the browser could not say: left kept, for a later tidy.
  const o = keptPage([NEW_SITE, OLD_SITE], NEW_SITE.name)
  o.state.others.add(OLD_SITE.name)
  assert.deepEqual(await forgetFormer(o.host, SITE_MODEL, RETIRED.site), [])
  assert.ok(!o.events.some((e) => e.startsWith('forget')), 'no forget while another tab uses it')
  const unsure = keptPage([NEW_SITE, OLD_SITE], NEW_SITE.name)
  unsure.host.inUse = async () => { throw new Error('the locks could not be read') }
  assert.deepEqual(await forgetFormer(unsure.host, SITE_MODEL, RETIRED.site), [], 'unanswered counts as in use')
  // That tab lets it go: the next tidy forgets it.
  o.state.others.clear()
  assert.deepEqual((await forgetFormer(o.host, SITE_MODEL, RETIRED.site)).map((r) => r.file), [OLD_SITE.name])
})

test('two tidies at once (a start and a load, or two loads) forget the former copy once, said once', async () => {
  const k = keptPage([NEW_SITE, OLD_SITE], NEW_SITE.name)
  const said = await Promise.all([
    tidyFormer(k.host, SITE_MODEL, RETIRED.site), tidyFormer(k.host, SITE_MODEL, RETIRED.site),
  ])
  assert.equal(said.filter((l) => l !== null).length, 1, `one toast (${JSON.stringify(said)})`)
  assert.equal(k.events.filter((e) => e.startsWith('forget')).length, 1, 'one forget')
  // One that throws lets the next run: the queue never sticks.
  const f = keptPage([NEW_SITE, OLD_SITE], NEW_SITE.name)
  const list = f.host.kept
  let asks = 0
  f.host.kept = () => (++asks === 1 ? Promise.reject(new Error('storage refused')) : list())
  const [first, second] = await Promise.all([
    forgetFormer(f.host, SITE_MODEL, RETIRED.site), forgetFormer(f.host, SITE_MODEL, RETIRED.site),
  ])
  assert.deepEqual([first, second.map((r) => r.file)], [[], [OLD_SITE.name]])
})

test('the room for a returning visitor: the former copy is still in the storage\'s use, so the new model needs its own room beside it', () => {
  const MB = 1024 * 1024
  // What the storage uses holds the former copy (and a little else) until the keep's end forgets it.
  const used = OLD_SITE.bytes + 50 * MB
  // Room for the new model only if the former copy were freed first: refused, as the old file goes only after the keep.
  const tight = { used, quota: used + SITE_MODEL.bytes + SPARE_BYTES - 1 }
  assert.ok(tight.quota - (used - OLD_SITE.bytes) >= SITE_MODEL.bytes + SPARE_BYTES, 'it would fit with the former copy gone')
  assert.match(roomRefusal(SITE_MODEL.bytes, tight) ?? '', /^this model needs 553 MB and this page's storage has 616 MB free \(64 MB is kept spare as well\)/)
  // Room for both at once: it goes ahead.
  assert.equal(roomRefusal(SITE_MODEL.bytes, { used, quota: used + SITE_MODEL.bytes + SPARE_BYTES }), null)
  // The app's former model beside the app's new one, the same.
  assert.notEqual(roomRefusal(APP_MODEL.bytes, { used: OLD_APP.bytes, quota: OLD_APP.bytes + APP_MODEL.bytes }), null)
})

test('a former model chosen again since the pin was kept is left; one an earlier visit left beside the pin goes at the next start', async () => {
  // The visitor chose the former model again (ask model) once the pin was kept: neither forget touches it.
  const again = keptPage([NEW_SITE, OLD_SITE], OLD_SITE.name)
  assert.deepEqual(await forgetFormer(again.host, SITE_MODEL, RETIRED.site), [])
  assert.equal(await tidyFormer(again.host, SITE_MODEL, RETIRED.site), null)
  assert.ok(!again.events.some((e) => e.startsWith('forget')), 'no forget asked')
  assert.deepEqual(again.state.models, [NEW_SITE, OLD_SITE])
  // The keep chooses the pin, so the same rule never holds the keep's own forget back.
  const k = keptPage([OLD_SITE], OLD_SITE.name)
  assert.match(await keepReplacing(async () => k.keepNew(), k.host, SITE_MODEL, RETIRED.site), /Qwen2\.5-0\.5B-Instruct-Q4_K_M\.gguf, the model it replaces, is no longer kept in this page$/)
  // Left by an earlier visit (the page closed between the keep and its forget), the pin chosen or none: forgotten, and
  // the line says what went and what replaced it.
  for (const chosen of [NEW_SITE.name, null]) {
    const left = keptPage([NEW_SITE, OLD_SITE], chosen)
    assert.equal(await tidyFormer(left.host, SITE_MODEL, RETIRED.site), `Qwen2.5-0.5B-Instruct-Q4_K_M.gguf, the model ${SITE_MODEL.file} replaces, is no longer kept in this page`)
    assert.deepEqual(left.state.models.map((m) => m.name), [SITE_MODEL.file])
  }
  // Before the pin is kept (a returning visitor's first start), and for a file that only shares the name: nothing.
  const before = keptPage([OLD_SITE], OLD_SITE.name)
  assert.equal(await tidyFormer(before.host, SITE_MODEL, RETIRED.site), null)
  assert.deepEqual(before.state.models, [OLD_SITE])
  const own = keptPage([NEW_SITE, SAME_NAME], null)
  assert.equal(await tidyFormer(own.host, SITE_MODEL, RETIRED.site), null)
  assert.deepEqual(own.state.models, [NEW_SITE, SAME_NAME])
  // The app's former model beside the app's pin, under the app's own words.
  const appKept = { name: APP_MODEL.file, bytes: APP_MODEL.bytes, durable: true }
  const a = keptPage([appKept, OLD_APP], APP_MODEL.file)
  assert.equal(await tidyFormer(a.host, APP_MODEL, RETIRED.app), `Qwen2.5-1.5B-Instruct-Q4_K_M.gguf, the model ${APP_MODEL.file} replaces, is no longer kept in this page`)
})

test('the start tidies once the page is seen and served, before the facts: what went is said, and a tidy that fails holds nothing back', async () => {
  const line = `Qwen2.5-0.5B-Instruct-Q4_K_M.gguf, the model ${SITE_MODEL.file} replaces, is no longer kept in this page`
  // The pin is kept already (an earlier visit kept it): the tidy, its toast, then the facts say it is kept.
  const p = page({ facts: () => facts({ kept: true }), host: { tidy: async () => { p.calls.push('tidy'); return line } } })
  assert.equal(await createSiteAuto(p.h)(), `${SITE_MODEL.file} is kept in this page already`)
  assert.deepEqual(p.calls, ['seen', 'served', 'tidy', 'facts'])
  assert.deepEqual(p.said, [line])
  // Nothing went: nothing said, and the start goes on as for anyone.
  const q = page({ host: { tidy: async () => { q.calls.push('tidy'); return null } } })
  const run = createSiteAuto(q.h)()
  await until(() => q.work.calls.length === 1, 'the job is started')
  assert.deepEqual(q.calls, ['seen', 'served', 'tidy', 'facts', 'hold', 'offer', 'refusal', 'begin', 'facts', 'onLink'])
  q.work.calls[0].resolve('kept')
  assert.equal(await run, 'kept')
  assert.deepEqual(q.said, ['kept'])
  // A tidy that throws: the start goes on, and says nothing of it.
  const t = page({ facts: () => facts({ kept: true }), host: { tidy: async () => { t.calls.push('tidy'); throw new Error('storage refused') } } })
  assert.equal(await createSiteAuto(t.h)(), `${SITE_MODEL.file} is kept in this page already`)
  assert.deepEqual(t.calls, ['seen', 'served', 'tidy', 'facts'])
  assert.deepEqual(t.said, [])
  // A page its source does not serve, or a city that ended: no tidy.
  let tidied = 0
  const tidy = async (): Promise<string | null> => { tidied++; return line }
  assert.equal(await createSiteAuto(page({ host: { tidy, served: () => false } }).h)(), 'only the web copy is served with a model beside it')
  assert.equal(await createSiteAuto(page({ host: { tidy, ended: () => 'the city ended' } }).h)(), 'the city ended')
  assert.equal(tidied, 0)
})

/** A page whose start asks first (the web copy's), over `store`: the yes, and a line the test answers. */
function asking(store = memoryStore(), host: Partial<AutoHost> = {}, pin = SITE_MODEL) {
  const words = askLine(pin.title, '553 MB')
  const consent = createConsent(store, words)
  const line = createAsk(words)
  let asked = 0
  const ask = (moot: AbortSignal): Promise<boolean | null> => {
    asked++
    p.calls.push('ask')
    moot.addEventListener('abort', () => line.dismiss(), { once: true })
    return line.open()
  }
  const p = page({ store, pin, host: { consent, ask, ...host } })
  // As App.tsx wires it: the visitor's Stop of any download of the model takes the yes back.
  withdrawOnStop(p.job, consent)
  return { ...p, consent, line, asked: () => asked, words }
}

test('the web copy asks once before its first download by itself: Get it keeps the yes, with the words and the time, and the download starts', async () => {
  const p = asking()
  const run = createSiteAuto(p.h)()
  await until(() => p.line.line() !== null, 'the line shows')
  assert.equal(p.line.line(), p.words)
  assert.deepEqual(p.calls, ['seen', 'served', 'facts', 'hold', 'offer', 'refusal', 'busy', 'hold', 'onLink', 'ask'], 'asked after every check (the record and the lock looked at again just before, the connection listened to while it shows), before the lock')
  assert.equal(p.work.calls.length, 0, 'nothing is downloaded while it asks')
  assert.equal(p.saved(), null, 'no try is marked while it asks')
  p.line.answer(true)
  await until(() => p.work.calls.length === 1, 'the job is started')
  assert.deepEqual(p.calls.slice(10), ['unlink', 'begin', 'facts', 'onLink'], 'the line\'s listener let go once answered')
  assert.equal(p.line.line(), null, 'the line goes once answered')
  assert.deepEqual(JSON.parse(p.store.map.get(CONSENT_KEY) ?? 'null'), { v: 1, at: 10 * 24 * HOUR, words: p.words }, 'what was asked and when')
  p.work.calls[0].resolve('kept')
  assert.equal(await run, 'kept')
  // The next visit, and the next pin (an update), come by themselves: the yes covered them.
  const again = asking(p.store)
  const run2 = createSiteAuto(again.h)()
  await until(() => again.work.calls.length === 1, 'started with no question')
  assert.equal(again.asked(), 0)
  again.work.calls[0].resolve('kept')
  assert.equal(await run2, 'kept')
  const next = { ...SITE_MODEL, sha256: 'f'.repeat(64) }
  const later = asking(p.store, {}, next)
  const run3 = createSiteAuto(later.h, next)()
  await until(() => later.work.calls.length === 1, 'an update starts with no question')
  assert.equal(later.asked(), 0)
  later.work.calls[0].resolve('kept')
  assert.equal(await run3, 'kept')
})

test('Not now is kept as a Stop is: the page waits for the button, which still gets it in a tap', async () => {
  const p = asking()
  const run = createSiteAuto(p.h)()
  await until(() => p.line.line() !== null, 'the line shows')
  p.line.answer(false)
  p.line.answer(true)
  assert.equal(await run, SAID_NOT_NOW, 'the first answer counts')
  assert.equal(p.calls.at(-1), 'decline')
  assert.equal(p.work.calls.length, 0)
  assert.equal(p.saved()?.off, SAID_NOT_NOW)
  assert.equal(p.consent.given(), false)
  assert.equal(p.store.map.has(CONSENT_KEY), false, 'no yes kept')
  assert.deepEqual(p.said, [], 'and needs no toast')
  const again = asking(p.store)
  assert.equal(await createSiteAuto(again.h)(), SAID_NOT_NOW, 'the next visit waits for the button')
  assert.equal(again.asked(), 0, 'and does not ask again')
  // The button on Sloane's card still gets it (a tap is not held by the record).
  const tapped = again.job.start('tap')
  await until(() => again.work.calls.length === 1, 'the tap gets it')
  again.work.calls[0].resolve('kept')
  assert.equal((await tapped).phase, 'done')
  assert.equal(again.consent.given(), false, 'a tap is a yes to that download alone')
  // A change of the site's model carries it (formerModel.test.ts: the record read under the next pin).
})

test('a line that goes away unanswered starts nothing and keeps nothing, so the next visit asks again; a tap that came first is the visitor\'s', async () => {
  const p = asking()
  const run = createSiteAuto(p.h)()
  await until(() => p.line.line() !== null, 'the line shows')
  p.line.dismiss()
  assert.equal(await run, 'the line asking for it went away unanswered')
  assert.equal(p.work.calls.length, 0)
  assert.equal(p.saved(), null)
  assert.equal(p.consent.given(), false)
  // The button on Sloane's card, pressed while the line shows: the page's own start leaves it to that download.
  const q = asking(p.store)
  const run2 = createSiteAuto(q.h)()
  await until(() => q.line.line() !== null, 'asked again on the next visit')
  const tapped = q.job.start('tap')
  q.line.dismiss()
  assert.equal(await run2, 'it is being got already')
  assert.equal(q.work.calls.length, 1)
  assert.equal(q.work.calls[0].how, 'tap')
  assert.equal(q.consent.given(), false, 'a tap is a yes to that download, not to the updates')
  q.work.calls[0].resolve('kept')
  await tapped
  // The city ended while it asked: a yes given then is kept, and nothing starts.
  let ended: string | null = null
  const r = asking(memoryStore(), { ended: () => ended })
  const run3 = createSiteAuto(r.h)()
  await until(() => r.line.line() !== null, 'the line shows')
  ended = 'the city ended'
  r.line.answer(true)
  assert.equal(await run3, 'the city ended')
  assert.equal(r.work.calls.length, 0)
  assert.equal(r.consent.given(), true)
})

test('the visitor\'s Stop of any download of the model takes the yes back; a Stop the page made does not', async () => {
  const p = asking()
  p.consent.give(1)
  const run = createSiteAuto(p.h)()
  await until(() => p.work.calls.length === 1, 'started with no question')
  assert.equal(p.asked(), 0)
  assert.ok(p.job.stop('person'))
  p.work.calls[0].reject(new DOMException('stopped', 'AbortError'))
  assert.equal(await run, 'stopped (person)')
  assert.equal(p.saved()?.off, STOPPED)
  assert.equal(p.consent.given(), false)
  assert.equal(p.store.map.has(CONSENT_KEY), false)
  // A pause (the connection turned costly) is not the visitor's Stop: the yes stays.
  const q = asking()
  q.consent.give(1)
  const run2 = createSiteAuto(q.h)()
  await until(() => q.work.calls.length === 1, 'started')
  q.state.link = CELL
  q.state.changed?.()
  q.work.calls[0].reject(q.work.calls[0].signal.reason)
  assert.equal(await run2, 'stopped (network)')
  assert.equal(q.consent.given(), true)
  // The button on Sloane's card, its download stopped by the visitor (the line's words: "until you press Stop on her
  // card"): the yes goes too, and as no record of the tap holds the page back, the next visit asks again.
  const t = asking()
  t.consent.give(1)
  const tapped = t.job.start('tap')
  await until(() => t.work.calls.length === 1, 'the tap starts')
  assert.ok(t.job.stop('person'))
  t.work.calls[0].reject(new DOMException('stopped', 'AbortError'))
  assert.equal((await tapped).phase, 'stopped')
  assert.equal(t.consent.given(), false)
  assert.equal(t.store.map.has(CONSENT_KEY), false)
  const next = asking(t.store)
  const run3 = createSiteAuto(next.h)()
  await until(() => next.line.line() !== null, 'the next visit asks again')
  assert.equal(next.work.calls.length, 0)
  next.line.dismiss()
  await run3
})

test('just before the line opens the record and the lock are looked at again: another tab\'s Not now, or its download, holds it back unasked', async () => {
  // Another tab's Not now, written while this one asked the site for its manifest.
  let release!: () => void
  const gate = new Promise<void>((resolve) => { release = resolve })
  const p = asking(memoryStore(), { offer: async () => { p.calls.push('offer'); await gate; return { kept: false } } })
  const run = createSiteAuto(p.h)()
  await until(() => p.calls.includes('offer'), 'it asks for the manifest')
  p.store.map.set(AUTO_KEY, JSON.stringify(under({ off: SAID_NOT_NOW })))
  release()
  assert.equal(await run, SAID_NOT_NOW)
  assert.equal(p.asked(), 0, 'what was answered is not asked again')
  assert.equal(p.consent.given(), false)
  // Another tab getting it (its tap holds the lock, and writes no record): nothing asked, nothing started.
  const q = asking()
  const other = createAutoRecord(q.store, q.locks)
  const release2 = await other.claim()
  assert.equal(await createSiteAuto(q.h)(), 'another tab is getting it')
  assert.equal(q.asked(), 0)
  assert.equal(q.work.calls.length, 0)
  release2()
  await tick()
  // With the lock free again, the same page's next start asks.
  const run3 = createSiteAuto(q.h)()
  await until(() => q.line.line() !== null, 'asked once the other tab is done')
  q.line.dismiss()
  await run3
})

/** Waits up to `ms` of the clock (for what the start looks for on a timer, ASK_LOOK_MS), then holds `pred` true. */
async function within(pred: () => boolean, ms: number, what: string): Promise<void> {
  const end = Date.now() + ms
  while (!pred() && Date.now() < end) await new Promise((resolve) => setTimeout(resolve, 25))
  assert.ok(pred(), what)
}

test('the last looks before the line are followed by the city\'s state, a tap here and the connection, read in the line\'s own task', async () => {
  // The city halts while the start asks the lock whether another tab is getting the model: nothing is asked.
  const p = asking()
  let halted = false
  p.h.ended = () => (halted ? 'the city halted' : null)
  const busy = p.h.record.busy
  ;(p.h.record as { busy: () => Promise<boolean> }).busy = async () => {
    halted = true
    return busy()
  }
  assert.equal(await createSiteAuto(p.h)(), 'the city halted')
  assert.equal(p.asked(), 0)
  assert.equal(p.line.line(), null)
  // A tap on Sloane's card in those same moments: her button's download runs, and the line never shows.
  const q = asking()
  const busy2 = q.h.record.busy
  ;(q.h.record as { busy: () => Promise<boolean> }).busy = async () => {
    void q.job.start('tap')
    return busy2()
  }
  assert.equal(await createSiteAuto(q.h)(), 'it is being got already')
  assert.equal(q.asked(), 0)
  assert.equal(q.work.calls.length, 1)
  q.work.calls[0].resolve('kept')
  // The connection turns costly in those moments, its change heard by nobody yet: the line never shows, and nothing
  // is kept, so a later visit on a free connection asks again.
  const r = asking()
  const busy3 = r.h.record.busy
  ;(r.h.record as { busy: () => Promise<boolean> }).busy = async () => {
    r.state.link = CELL
    return busy3()
  }
  assert.equal(await createSiteAuto(r.h)(), 'this device is on mobile data')
  assert.equal(r.asked(), 0)
  assert.equal(r.line.line(), null)
  assert.equal(r.saved(), null, 'nothing kept as a Not now')
  assert.equal(r.consent.given(), false)
})

test('while the line shows it goes away unanswered once it is moot: the connection turns costly, or another tab begins getting the model', async () => {
  const p = asking()
  const run = createSiteAuto(p.h)()
  await until(() => p.line.line() !== null, 'the line shows')
  p.state.link = CELL
  p.state.changed?.()
  assert.equal(await run, 'this device is on mobile data')
  assert.equal(p.line.line(), null, 'the line went')
  assert.equal(p.consent.given(), false, 'nothing was said yes to')
  assert.equal(p.saved(), null, 'nor kept as a Not now: a later visit asks again')
  assert.equal(p.work.calls.length, 0)
  assert.equal(p.state.changed, null, 'its listener let go')
  // Another tab's tap takes the lock and writes no record (no storage event): the start looks every ASK_LOOK_MS.
  const q = asking()
  const run2 = createSiteAuto(q.h)()
  await until(() => q.line.line() !== null, 'the line shows')
  const release = await createAutoRecord(q.store, q.locks).claim()
  await within(() => q.line.line() === null, ASK_LOOK_MS * 3, 'the line went once another tab began getting it')
  assert.equal(await run2, 'another tab is getting it')
  assert.equal(q.consent.given(), false)
  assert.equal(q.saved(), null)
  assert.equal(q.work.calls.length, 0)
  release()
})

test('a Get it that cannot start just now says why in a toast and keeps the yes; a model kept meanwhile is no news', async () => {
  // The connection turned costly while the line showed, unheard (no change event): the facts under the lock say so.
  const p = asking()
  const run = createSiteAuto(p.h)()
  await until(() => p.line.line() !== null, 'the line shows')
  p.state.link = CELL
  p.line.answer(true)
  assert.equal(await run, 'this device is on mobile data')
  assert.deepEqual(p.said, ['Sloane\'s model waits: this device is on mobile data (your yes is kept)'])
  assert.equal(p.consent.given(), true)
  assert.equal(p.work.calls.length, 0)
  assert.equal(p.saved()?.off, undefined, 'a pause, not a Stop')
  // Another tab took the lock in the moment before the press: begin says so, and so does a toast.
  const q = asking()
  const run2 = createSiteAuto(q.h)()
  await until(() => q.line.line() !== null, 'the line shows')
  const release = await createAutoRecord(q.store, q.locks).claim()
  q.line.answer(true)
  assert.equal(await run2, 'another tab is getting it')
  assert.deepEqual(q.said, ['Sloane\'s model waits: another tab is getting it (your yes is kept)'])
  release()
  // Kept meanwhile (another tab's keep, a pick of the same file): nothing to tell.
  let kept = false
  const r = asking(memoryStore(), { facts: async () => facts({ link: WIFI, kept }) })
  const run3 = createSiteAuto(r.h)()
  await until(() => r.line.line() !== null, 'the line shows')
  kept = true
  r.line.answer(true)
  assert.equal(await run3, `${SITE_MODEL.file} is kept in this page already`)
  assert.deepEqual(r.said, [])
  // And a plain yes that starts says nothing before the download's own toasts.
  const t = asking()
  const run4 = createSiteAuto(t.h)()
  await until(() => t.line.line() !== null, 'the line shows')
  t.line.answer(true)
  await until(() => t.work.calls.length === 1, 'it starts')
  assert.deepEqual(t.said, [])
  t.work.calls[0].resolve('kept')
  assert.equal(await run4, 'kept')
})

test('the apps\' copies and a page with no line ask nothing; a held start asks nothing either', async () => {
  for (const host of [{ consent: undefined }, { ask: undefined }] as const) {
    const p = asking(memoryStore(), host)
    const run = createSiteAuto(p.h)()
    await until(() => p.work.calls.length === 1, 'started with no question')
    assert.equal(p.asked(), 0)
    p.work.calls[0].resolve('kept')
    assert.equal(await run, 'kept')
  }
  const store = memoryStore()
  store.map.set(AUTO_KEY, JSON.stringify(under({ off: STOPPED })))
  const held = asking(store)
  assert.equal(await createSiteAuto(held.h)(), STOPPED)
  assert.equal(held.asked(), 0, 'a held start is held before it asks')
  const kept = asking(memoryStore(), { offer: async () => ({ kept: true }) })
  assert.match(await createSiteAuto(kept.h)(), /kept in this page already/)
  assert.equal(kept.asked(), 0)
})
