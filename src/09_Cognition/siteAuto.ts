// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It decides whether the page gets the model its site serves (siteModel.ts) by itself, with
 * no tap, once the city is on screen: the rules (autoVerdict, linkHold) and the one record kept between visits
 * (createAutoRecord). The model is the default wherever the site serves one, so a visitor talks to Sloane without
 * finding a model first, and the page gets it only where that is safe to do unasked:
 * - where this browser can run it and keep it (a copy that could not last would download again on every visit), and
 *   can keep this record (a Stop it could not remember would be met again on every visit);
 * - where the visitor has not chosen otherwise (the scripted provider, a model server by name, a model file of their
 *   own, chosen or kept in the page), and is not keeping a file of their own just now. The page's own copy of the
 *   model its source served before (siteModel.ts RETIRED: a kept file of that name and size) is not the visitor's
 *   own: a returning visitor who kept it gets the current one as a fresh visitor does (the record below is about the
 *   pin it was written under: of the former model's, only the visitor's Stop holds it back), and the former copy is
 *   forgotten only once the new one is kept and has loaded on this device (keepReplacing, createLoadedMark), so a
 *   download that fails or is stopped leaves it kept and chosen, and a new one this device cannot load leaves it
 *   kept; the page's own keep chooses the new one at once but lets an answer the former one gives run to its end
 *   (one left beside the kept pin is forgotten at the pin's load here or at a later start: tidyFormer; never while
 *   this tab uses it, or another tab running this build has it chosen or loaded, each such tab holding a Web Lock
 *   for its file; a tab of an earlier build, or a browser without Web Locks, is not seen; a choice of it that is no
 *   longer kept heals to the pin: healChoice);
 * - where the browser does not say the data costs (data saver on, mobile data, a 2G link: the Network Information API,
 *   which only Chromium has, and only Chrome on Android says which kind of network it is);
 * - where the visitor has not stopped it before, nor said Not now to the line the web copy asks with once (both are
 *   remembered: the card's button still gets it in a tap, offered where no model answers or where the former model
 *   is the one chosen or in use: siteOffer.ts), and on the web copy where they said yes to it (modelConsent.ts: kept,
 *   and covering later pins until they press Stop on any download of it: withdrawOnStop);
 * - and not again and again where it keeps failing: a try that ended short waits an hour, a second one a day, a third
 *   leaves it to the tap. A page that closed in the middle of a try (no pagehide: the system killed it, often for its
 *   memory) leaves a mark with no lock held behind it; the first such mark lets the next visit try once more, the
 *   second leaves it to the tap.
 * One tab gets it at a time (a Web Lock, asked for only if it is free, which a tapped download in another tab holds
 * too). createSiteAuto runs the page's own start in that order, reads the facts again once it holds the lock, and
 * records how the try ended. Nothing here fetches, reads the DOM or the global: the facts, the storage, the locks and
 * the page's own steps are handed in, so the Node tests hand it fakes.
 * The Windows app runs the same start over the model its installer puts beside the app (siteModel.ts APP_MODEL, read
 * through the shell): its host reports no connection (the copy never leaves the machine), and the words say "app".
 * What breaks if it is removed? The served model would wait for a tap again on every platform, or a page that cannot
 * keep it, a phone on mobile data or a device that dies in the copy would download it on every visit.
 */
import type { SiteJob, SiteJobState } from './siteJob.ts'
import type { ModelConsent } from './modelConsent.ts'
import { APP_MODEL, RETIRED, SITE_MODEL, formerOf, type RetiredPin, type SiteModelFrom, type SiteModelPin } from './siteModel.ts'

/** Where the record is kept between visits (the page's local storage), with the pin it was written under. */
export const AUTO_KEY = 'civic-simulation:sitemodel:auto:v1'
/** The Web Lock one try holds while it runs, asked for only if it is free: one tab gets the model at a time. */
export const AUTO_LOCK = `${AUTO_KEY}:get`

/** What the browser says of the connection (the Network Information API), each part null where it says nothing. */
export interface Link {
  /** 'cellular', 'wifi', 'ethernet', … (Chrome on Android and ChromeOS only). */
  readonly type: string | null
  /** The visitor asked the browser to save data. */
  readonly saveData: boolean
  /** 'slow-2g', '2g', '3g' or '4g', as measured. */
  readonly effectiveType: string | null
}

/** The connection as `nav` (the page's navigator) reports it, or null where it reports nothing (Firefox, Safari, Brave). */
export function readLink(nav: unknown): Link | null {
  let c: unknown
  try {
    c = (nav as { connection?: unknown } | null | undefined)?.connection
  } catch {
    return null
  }
  if (typeof c !== 'object' || c === null) return null
  const o = c as { type?: unknown; saveData?: unknown; effectiveType?: unknown }
  return {
    type: typeof o.type === 'string' ? o.type : null,
    saveData: o.saveData === true,
    effectiveType: typeof o.effectiveType === 'string' ? o.effectiveType : null,
  }
}

/** Why the connection says not to download unasked, or null: data saver, mobile data, or a 2G link. */
export function linkHold(link: Link | null): string | null {
  if (!link) return null
  if (link.saveData) return 'the browser is set to save data'
  if (link.type === 'cellular') return 'this device is on mobile data'
  if (link.effectiveType === 'slow-2g' || link.effectiveType === '2g') return 'the connection is too slow for it'
  return null
}

/** What the page knows when it decides, all of it read without a request. */
export interface AutoFacts {
  /** Why this page cannot run a model in it (inPageCaps.ts runtimeMode), or null. */
  readonly cannot: string | null
  /** The provider the router is set to (router.ts Provider). */
  readonly provider: string
  /**
   * A model file of the visitor's own in this page, or null: the one chosen for the in-page provider, else any kept
   * that is not the site's (under the inpage provider the newest kept file answers when none is chosen). The site's
   * former model is not the visitor's own (ownModel reads it so).
   */
  readonly own: string | null
  /** Why a model file is being kept in this page just now (a pick, a drop, the console), or null. */
  readonly busy: string | null
  /** The site's model is kept in this page already. */
  readonly kept: boolean
  /** The page can keep files that last: its origin private file system answers. */
  readonly lasting: boolean
  /** The page can keep this record (createAutoRecord remembers), so a Stop is remembered. */
  readonly remembers: boolean
  /** The connection, as readLink read it. */
  readonly link: Link | null
}

/** Go, or the plain reason not to. */
export type AutoVerdict = { readonly go: true } | { readonly go: false; readonly why: string }

/** The providers that ask a model server by name: the visitor chose one, and the page gets nothing unasked. */
const SERVERS: ReadonlySet<string> = new Set(['claude', 'ollama', 'llamacpp', 'openai'])

/**
 * Whether to get the site's model unasked, by the facts alone (the record's holds are asked after, createAutoRecord
 * hold): the browser can run it, no other model was chosen or kept, no file is being kept, it is not kept yet, a copy
 * and this record would last, and the connection does not say the data costs. Under auto a model server on this
 * machine (Ollama, llama.cpp, an OpenAI-compatible server) still answers first once it is got, so none is looked for
 * here: a look reaches the loopback, which a browser may ask the visitor about before any word of theirs.
 */
export function autoVerdict(f: AutoFacts, pin: SiteModelPin = SITE_MODEL): AutoVerdict {
  const no = (why: string): AutoVerdict => ({ go: false, why })
  if (f.cannot !== null) return no(f.cannot)
  if (f.provider === 'scripted') return no('the scripted provider is chosen')
  if (SERVERS.has(f.provider)) return no(`the ${f.provider} provider is chosen`)
  if (f.provider !== 'auto' && f.provider !== 'inpage') return no(`the ${f.provider} provider is chosen`)
  if (f.own !== null && f.own !== pin.file) return no(`a model file of your own (${f.own}) is in this page`)
  if (f.busy !== null) return no(f.busy)
  if (f.kept) return no(`${pin.file} is kept in this page already`)
  if (!f.lasting) return no('this browser cannot keep files for the page, so the model would download again on every visit')
  if (!f.remembers) return no('this browser cannot keep the page\'s record of it, so a Stop could not be remembered')
  const held = linkHold(f.link)
  if (held !== null) return no(held)
  return { go: true }
}

/**
 * A model kept in this page as the page reads it (modelStore.ts KeptModel): its name, its size, and whether it lasts.
 */
export interface KeptName {
  readonly name: string
  readonly bytes: number
  /** False: kept for this visit only (the browser's storage refused it). */
  readonly durable?: boolean
}

/**
 * The chosen file's name when it is a model of the visitor's own (AutoFacts own; App.tsx autoChoice, as the page's
 * download ends), else null: no file chosen, the pin's own name, or the site's former model (a retired pin's name, with
 * no file of that name kept at another size: then it is the page's copy of what its source served before, gone or
 * kept, and the current pin replaces it).
 */
export function ownChoice(chosen: string | null, kept: readonly KeptName[], pin: SiteModelPin, retired: readonly RetiredPin[] = []): string | null {
  if (chosen === null || chosen === pin.file) return null
  const former = retired.some((r) => r.file === chosen) && kept.every((m) => m.name !== chosen || formerOf(m, retired) !== null)
  return former ? null : chosen
}

/**
 * A model file of the visitor's own in this page (AutoFacts own), or null: the chosen one when it is theirs
 * (ownChoice), else the newest kept that is neither of the pin's name nor the site's former model by its name and its
 * size (siteModel.ts RETIRED, formerOf). A file of a former model's name but another size is the visitor's own.
 */
export function ownModel(chosen: string | null, kept: readonly KeptName[], pin: SiteModelPin, retired: readonly RetiredPin[] = []): string | null {
  return ownChoice(chosen, kept, pin, retired) ?? kept.find((m) => m.name !== pin.file && formerOf(m, retired) === null)?.name ?? null
}

/**
 * The newest kept file that is the site's former model by its name and its size (siteModel.ts RETIRED), where no kept
 * file of another size shares its name (forgetFormer forgets only such a one), or null.
 */
export function formerKept(kept: readonly KeptName[], retired: readonly RetiredPin[]): KeptName | null {
  return kept.find((m) => formerOf(m, retired) !== null && kept.every((o) => o.name !== m.name || o.bytes === m.bytes)) ?? null
}

/**
 * The former pin whose kept file (by its name and size, with no kept file of another size under its name, as
 * formerKept reads it) is the in-page model chosen now (`chosen`) or in use (`using`: loaded or loading, inPage.ts
 * inUse), or null. Sloane's card offers the current pin beside it (App.tsx SiteModelHost former, siteOffer.ts),
 * so a returning visitor whose page waits for the button sees the button while the former model answers.
 */
export function formerInUse(
  chosen: string | null, using: string | null, kept: readonly KeptName[], retired: readonly RetiredPin[],
): RetiredPin | null {
  for (const m of kept) {
    if (m.name !== chosen && m.name !== using) continue
    const r = formerOf(m, retired)
    if (r !== null && kept.every((o) => o.name !== m.name || o.bytes === m.bytes)) return r
  }
  return null
}

/**
 * The model file to choose in place of `chosen`, the in-page model's choice, where no file of that name is kept any
 * more: `pin`, the page's source's current pin, where `chosen` is one of that source's former pins' names (`retired`,
 * siteModel.ts RETIRED) and a file of the pin's name and size is kept; else null (the choice has gone, and the mind
 * says so). A tab that chose the former model can find it gone (a tab it could not see forgot it, or it wrote that
 * choice back after another tab forgot it): the pin that replaced it answers instead of none.
 */
export function healChoice(
  chosen: string, kept: readonly KeptName[], pin: SiteModelPin, retired: readonly RetiredPin[],
): string | null {
  if (kept.some((m) => m.name === chosen) || !retired.some((r) => r.file === chosen)) return null
  return kept.some((m) => m.name === pin.file && m.bytes === pin.bytes) ? pin.file : null
}

/** Where the page notes that its source's current pin has loaded on this device (createLoadedMark). */
export const LOADED_KEY = 'civic-simulation:sitemodel:loaded:v1'

/** Whether a pin has loaded on this device, as the page noted it (createLoadedMark). */
export interface LoadedMark {
  /** The pin has loaded here once (noted in this visit or an earlier one). */
  has(): boolean
  /** Notes that the pin has loaded here (App.tsx: the in-page mind's onLoaded, for a file of its name and size). */
  note(): void
}

/**
 * The mark over `store` (the page's local storage; null: none, so it lasts for this visit only) that `pin` has loaded
 * on this device, kept as the pin's SHA-256, so a mark another pin left reads as none. forgetFormer asks it: the
 * former copy, a model that ran here, is forgotten only once the one replacing it has run here too. A storage that
 * refuses keeps the mark for this visit.
 */
export function createLoadedMark(store: AutoStore | null, pin: SiteModelPin): LoadedMark {
  let noted = false
  return Object.freeze<LoadedMark>({
    has: () => {
      if (noted) return true
      try {
        const v: unknown = JSON.parse(store?.getItem(LOADED_KEY) ?? 'null')
        return typeof v === 'object' && v !== null && (v as { sha256?: unknown }).sha256 === pin.sha256
      } catch {
        return false
      }
    },
    note: () => {
      noted = true
      try {
        store?.setItem(LOADED_KEY, JSON.stringify({ v: 1, sha256: pin.sha256 }))
      } catch {
        // storage refused: noted for this visit
      }
    },
  })
}

/**
 * What keepReplacing and tidyFormer read and ask of the page: the models kept now, the model file chosen now, the one
 * this tab's in-page model holds, whether the pin has loaded on this device, whether another tab uses a file, and the
 * forget of every kept file of a name.
 */
export interface FormerHost {
  /** The models kept in this page now (App.tsx: the model store's list). */
  kept(): Promise<readonly KeptName[]>
  /**
   * The model file chosen for the in-page provider now, or null (App.tsx: inPage.ts settings). Optional: a host that
   * does not say has none chosen.
   */
  chosen?(): string | null
  /**
   * The model file this tab's in-page model holds or is loading now, or null (App.tsx: inPage.ts inUse; another file
   * than the one chosen while the page's own keep lets an answer run to its end). Optional: a host that does not say
   * holds none.
   */
  using?(): string | null
  /** The pin has loaded on this device once, this visit or an earlier one (App.tsx: createLoadedMark has). */
  loaded(): boolean
  /**
   * Whether another tab's in-page mind has the file named `name` chosen or loaded now (App.tsx: inPage.ts othersUse,
   * by the shared Web Lock each mind of this build holds for its file; a tab of an earlier build holds none).
   * Optional: a host that does not say knows of no other tab. A rejection counts as in use.
   */
  inUse?(name: string): Promise<boolean>
  /** Forgets every kept file named `name` (App.tsx: inPage.ts forget, which unloads it first if it is in use). */
  forget(name: string): Promise<unknown>
}

/** Each host's last forget (forgetFormer), for the next to wait on. */
const forgetting = new WeakMap<FormerHost, Promise<unknown>>()

/**
 * The site's former model forgotten, once the pin is kept to last and has run here (see keepReplacing): nothing
 * unless a file of the pin's name and size is kept and lasts (a copy kept for this visit only leaves the former one
 * where it is) and the pin has loaded on this device once (h.loaded: until then the former copy, a model that ran
 * here, stays, in case this device cannot run the new one); then each former pin's name whose kept files are all of
 * that pin's size is forgotten, and a name a file of another size shares is left as it is (the forget is by name, and
 * that file is the visitor's own). A former model that is the file chosen just now is left too (the keep chooses the
 * pin, so the former one is chosen again only where a visitor chose it again since, or a tab opened before the keep
 * wrote its choice of it back), so is the one this tab's in-page model holds (h.using: the page's own keep lets an
 * answer the former one gives run to its end), and so is one another tab has chosen or loaded as far as the page can
 * tell (h.inUse), for a later tidy (tidyFormer). One host's forgets run one after another (the keep's, a load's, a
 * start's), so two that overlap never both forget the same file and both say so: the later one lists the models
 * again once the first has ended. Resolves with the former pins no longer kept once the models are listed again; a
 * list or a forget that fails leaves what it could not forget kept, and a host that throws resolves with none.
 */
export function forgetFormer(
  h: FormerHost, pin: SiteModelPin, retired: readonly RetiredPin[],
): Promise<readonly RetiredPin[]> {
  const run = (forgetting.get(h) ?? Promise.resolve())
    .then(() => forgetNow(h, pin, retired))
    .catch((): readonly RetiredPin[] => [])
  forgetting.set(h, run)
  return run
}

/** forgetFormer's work, once the host's forget before it has ended. */
async function forgetNow(h: FormerHost, pin: SiteModelPin, retired: readonly RetiredPin[]): Promise<RetiredPin[]> {
  if (!retired.length) return []
  const kept = await h.kept().catch(() => null)
  if (kept === null || !kept.some((m) => m.name === pin.file && m.bytes === pin.bytes && m.durable !== false)) return []
  if (!h.loaded()) return []
  const chosen = h.chosen?.() ?? null
  const using = h.using?.() ?? null
  const candidates = retired.filter((r) => {
    const named = kept.filter((m) => m.name === r.file)
    return r.file !== chosen && r.file !== using && named.length > 0 && named.every((m) => m.bytes === r.bytes)
  })
  const due: RetiredPin[] = []
  for (const r of candidates) {
    // Another tab has it chosen or loaded (or the browser could not say): left for a later tidy.
    const used = await (h.inUse?.(r.file) ?? Promise.resolve(false)).catch(() => true)
    if (!used) due.push(r)
  }
  if (!due.length) return []
  for (const r of due) await h.forget(r.file).catch(() => undefined)
  const after = await h.kept().catch(() => null)
  if (after === null) return []
  return due.filter((r) => !after.some((m) => m.name === r.file))
}

/**
 * The job's keep, then the site's former model forgotten, in that order: `keep` (App.tsx siteWork: the download, its
 * checks and the keep, resolving with the keep's line) runs first, and forgetFormer is asked only once it has
 * resolved (it forgets only once the pin has loaded here; a pin that has not loaded yet leaves the former copy to the
 * pin's load here or a later start: tidyFormer); a keep that rejects (the download failed or was stopped, what
 * arrived was not the pin, the storage refused it) rejects as it did and forgets nothing, so the former copy stays
 * kept, and chosen where it was, for the next try. The line says which former files are no longer kept.
 */
export async function keepReplacing(keep: () => Promise<string>, h: FormerHost, pin: SiteModelPin, retired: readonly RetiredPin[]): Promise<string> {
  const line = await keep()
  const gone = await forgetFormer(h, pin, retired)
  return gone.length ? `${line}; ${goneLine(gone, 'it')}` : line
}

/** The words for the former pins `gone` (forgetFormer) no longer kept, the new model named by `it`. */
const goneLine = (gone: readonly RetiredPin[], it: string): string =>
  `${gone.map((r) => r.file).join(' and ')}, ${gone.length === 1 ? `the model ${it} replaces, is` : `the models ${it} replaces, are`} no longer kept in this page`

/**
 * A former model still kept beside the pin, tidied at the page's own start (AutoHost tidy) and at each load of the
 * pin on this device (App.tsx: the in-page mind's onLoaded): one the keep's forget did not reach (the pin had not
 * loaded here yet, this tab or another had the former one in use, the page closed between the keep and the forget,
 * or the forget failed), forgotten by the same rules (forgetFormer: only once the pin is kept to last and has loaded
 * here, never a file that only shares the name, never the file chosen or the one this tab holds, never one another
 * tab of this build has chosen or loaded as the browser's Web Locks tell, where a browser without them tells of
 * none). The line says what went, or null where nothing did.
 */
export async function tidyFormer(h: FormerHost, pin: SiteModelPin, retired: readonly RetiredPin[]): Promise<string | null> {
  const gone = await forgetFormer(h, pin, retired)
  return gone.length ? goneLine(gone, pin.file) : null
}

/** How a try ended, for the record: kept, stopped by the visitor, ended short, or paused (the network, a choice, the city's end). */
export type AutoOutcome = 'done' | 'stopped' | 'failed' | 'paused'

/** One try in this tab: it ends once, with its outcome (the lock goes with it). */
export interface AutoTry {
  end(outcome: AutoOutcome, now: number): void
}

/** The record between visits (see the file's comment). */
export interface AutoRecord {
  /**
   * Why the page should not try by itself now, or null: the visitor's Stop, the tries that failed (waiting their hour
   * or day, or for good after three), or two pages that closed mid-way. A mark a page left with no lock held behind it
   * is counted here, once, and taken away.
   */
  hold(now: number): Promise<string | null>
  /**
   * The one try in this origin, marked while it runs; or why not: another tab holds the lock, or a hold another tab
   * wrote since this one asked (its Stop, its try that ended short) is read again once the lock is this tab's.
   */
  begin(now: number): Promise<AutoTry | string>
  /**
   * A tapped download in this tab: the lock while it is free, so another tab's page does not start beside it (no mark:
   * a tap the system ends is not the page's try); returns its release, which does nothing where it was not free.
   */
  claim(): Promise<() => void>
  /**
   * Another tab holds the lock now (its download under way, tapped or its own page's), read through the lock manager;
   * false where there is none, or where this tab holds it.
   */
  busy(): Promise<boolean>
  /** This browser keeps the record (its local storage takes a write), so a Stop can be remembered. */
  remembers(): boolean
  /**
   * The visitor's Not now on the line that asks first (AutoHost ask): kept as a Stop is, so the page waits for the
   * button on Sloane's card, also once the source's pin changes (read carries it from the source's former pins).
   */
  decline(): void
  /** The page is going (pagehide): its own mark goes, so a reload or a closed tab is not counted as a page that died. */
  leave(): void
}

/** The page's local storage, as far as the record uses it. */
export type AutoStore = { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }
/** The page's Web Locks, as far as the record uses them. */
export type AutoLocks = {
  request(name: string, options: { ifAvailable: true }, granted: (lock: unknown) => Promise<void> | void): Promise<unknown>
  query(): Promise<{ held?: readonly { name?: string }[] }>
}

/** An hour and a day, in ms: how long the next try waits after the first and the second that ended short. */
export const BACKOFF_MS: readonly number[] = Object.freeze([60 * 60 * 1000, 24 * 60 * 60 * 1000])
/** Tries that end short in a row before the page leaves it to the tap. */
export const FAILS_TO_STOP = 3
/** Pages that close mid-way in a row before the page leaves it to the tap. */
export const KILLS_TO_STOP = 2

/** The visitor's Stop, as the record says it. */
export const STOPPED = 'you stopped it last time, so it waits for the button'
/** The visitor's Not now on the line that asks first (AutoHost ask), as the record says it. */
export const SAID_NOT_NOW = 'you said not now, so it waits for the button'

/**
 * The record as kept: v 1, the SHA-256 of the pin it was written under (`pin`, added by write and checked by read,
 * not held here), and only what is set.
 */
interface Saved {
  off?: string
  fails?: number
  failedAt?: number
  kills?: number
  mark?: { at: number; lock: string | null }
}

/** The same mark: the same try's. */
const sameMark = (a: { at: number; lock: string | null }, b: { at: number; lock: string | null }): boolean => a.at === b.at && a.lock === b.lock

/** The SHA-256 of the pins the source whose pin is `pin` served or carried before (siteModel.ts RETIRED). */
function formerPins(pin: SiteModelPin): ReadonlySet<string> {
  const from = pin.sha256 === SITE_MODEL.sha256 ? RETIRED.site : pin.sha256 === APP_MODEL.sha256 ? RETIRED.app : []
  return new Set(from.map((r) => r.sha256))
}

/** Why the record holds the page back now (the visitor's Stop, tries that ended short), or null; marks aside. */
function heldBy(s: Saved, now: number): string | null {
  if (s.off) return s.off
  const fails = s.fails ?? 0
  if (fails >= FAILS_TO_STOP) return 'the last tries to get it ended short, so it waits for the button'
  if (fails > 0) {
    const wait = BACKOFF_MS[Math.min(fails, BACKOFF_MS.length) - 1]
    const left = (s.failedAt ?? 0) + wait - now
    if (left > 0) return `the last try to get it ended short: the next one is ${inWords(left)}, or now with the button`
  }
  return null
}

/** "in 42 minutes", "in 3 hours". */
function inWords(ms: number): string {
  const min = Math.max(1, Math.ceil(ms / 60_000))
  if (min < 90) return `in ${min} minute${min === 1 ? '' : 's'}`
  const h = Math.round(min / 60)
  return `in ${h} hour${h === 1 ? '' : 's'}`
}

/**
 * The record over `store` and `locks` (null: none; then every mark found is a page that died, and tabs are not kept
 * apart), about `pin`, the source's current pin: a record written under another pin, or before the record named one
 * (about the model its source served before: siteModel.ts RETIRED), reads as clear but for the visitor's own Stop
 * or Not now (failures, closed pages and mark alike are dropped), and the next write puts this pin's record in its
 * place. A visitor who stopped the former model's download, or said Not now to it, is not handed the current one by
 * itself either: the page waits for the button, as they said. A Stop under another source's pin (the web copy's,
 * read by the app) is not this one's.
 */
export function createAutoRecord(
  store: AutoStore | null, locks: AutoLocks | null, pin: SiteModelPin = SITE_MODEL,
): AutoRecord {
  const read = (): Saved => {
    let raw: string | null = null
    try {
      raw = store?.getItem(AUTO_KEY) ?? null
    } catch {
      return {}
    }
    if (raw === null) return {}
    try {
      const v: unknown = JSON.parse(raw)
      if (typeof v !== 'object' || v === null || Array.isArray(v)) return {}
      const o = v as Record<string, unknown>
      // Written under another pin, or before the record named one: of it, only the visitor's own Stop or Not now is
      // about this pin too (they turned down the page getting a model by itself), where it was this source's (a
      // former pin, or none named); its failures, closed pages and mark are not.
      if (o.pin !== pin.sha256) {
        const theirs = o.off === STOPPED || o.off === SAID_NOT_NOW
        return theirs && (o.pin === undefined || formerPins(pin).has(o.pin as string)) ? { off: o.off as string } : {}
      }
      const count = (n: unknown): number | undefined => (typeof n === 'number' && Number.isSafeInteger(n) && n > 0 ? n : undefined)
      const m = o.mark as { at?: unknown; lock?: unknown } | undefined
      return {
        ...(typeof o.off === 'string' && o.off && { off: o.off }),
        ...(count(o.fails) !== undefined && { fails: count(o.fails) }),
        ...(typeof o.failedAt === 'number' && Number.isFinite(o.failedAt) && { failedAt: o.failedAt }),
        ...(count(o.kills) !== undefined && { kills: count(o.kills) }),
        ...(typeof m === 'object' && m !== null && { mark: { at: typeof m.at === 'number' ? m.at : 0, lock: typeof m.lock === 'string' ? m.lock : null } }),
      }
    } catch {
      // Unreadable: nothing held, nothing marked.
      return {}
    }
  }
  const write = (s: Saved): void => {
    try {
      if (!Object.keys(s).length) store?.removeItem(AUTO_KEY)
      else store?.setItem(AUTO_KEY, JSON.stringify({ v: 1, pin: pin.sha256, ...s }))
    } catch {
      // storage refused: the record lasts for this visit
    }
  }
  const heldLocks = async (): Promise<ReadonlySet<string> | null> => {
    if (!locks) return null
    try {
      const q = await locks.query()
      return new Set((q.held ?? []).map((l) => l.name).filter((n): n is string => typeof n === 'string'))
    } catch {
      return null
    }
  }
  /** The lock, if it is free: its release, or null where another tab holds it (or the browser refused). */
  const take = async (): Promise<(() => void) | null> => {
    if (!locks) return null
    let free!: () => void
    const held = new Promise<void>((resolve) => { free = resolve })
    const granted = await new Promise<boolean>((resolve) => {
      try {
        locks.request(AUTO_LOCK, { ifAvailable: true }, (l) => {
          if (l === null || l === undefined) {
            resolve(false)
            return
          }
          resolve(true)
          return held
        }).catch(() => resolve(false))
      } catch {
        resolve(false)
      }
    })
    if (!granted) {
      free()
      return null
    }
    return free
  }
  /** This tab's try, while it runs (its mark is written as `mine`), and whether a tap of this tab holds the lock. */
  let mine: { at: number; lock: string | null } | null = null
  let claimed = false

  return Object.freeze<AutoRecord>({
    hold: async (now) => {
      let s = read()
      // A mark with no lock held behind it: a page that closed mid-way (a mark of this tab's own is never found here).
      if (s.mark && mine === null) {
        const judged = s.mark
        const held = judged.lock !== null ? await heldLocks() : null
        if (judged.lock !== null && held !== null && held.has(judged.lock)) return 'another tab is getting it'
        // Read again after the wait: counted only if it is still the mark judged, so two tabs that judged the same dead
        // mark count it once, and a mark another tab took away (its try ended) or wrote since is not counted at all.
        s = read()
        if (s.mark && sameMark(s.mark, judged)) {
          const { mark: _gone, ...rest } = s
          const kills = (rest.kills ?? 0) + 1
          s = { ...rest, kills, ...(kills >= KILLS_TO_STOP && !rest.off && { off: 'the page closed while it was getting the model, twice, so it waits for the button' }) }
          write(s)
        } else if (s.mark) return 'another tab is getting it'
      }
      return heldBy(s, now)
    },

    begin: async (now) => {
      if (mine !== null || claimed) return 'it is being got in this tab already'
      let release = (): void => undefined
      let lock: string | null = null
      if (locks) {
        const free = await take()
        if (!free) return 'another tab is getting it'
        lock = AUTO_LOCK
        release = free
      }
      // What another tab wrote since hold() (its Stop, its try that ended short) holds this one back too.
      const why = heldBy(read(), now)
      if (why !== null) {
        release()
        return why
      }
      const mark = { at: now, lock }
      mine = mark
      write({ ...read(), mark })
      let ended = false
      return Object.freeze<AutoTry>({
        end: (outcome, at) => {
          if (ended) return
          ended = true
          const { mark: _gone, ...rest } = read()
          let s: Saved = rest
          if (outcome === 'done') s = {}
          else if (outcome === 'stopped') s = { ...rest, off: STOPPED }
          else if (outcome === 'failed') {
            const fails = (rest.fails ?? 0) + 1
            s = { ...rest, fails, failedAt: at }
          }
          // A try that ran to its end (whatever its outcome) is not a page that died: the kills in a row start again.
          if (outcome !== 'paused' && s.kills !== undefined) {
            const { kills: _k, ...no } = s
            s = no
          }
          write(s)
          mine = null
          release()
        },
      })
    },

    busy: async () => {
      if (mine !== null || claimed) return false
      return (await heldLocks())?.has(AUTO_LOCK) ?? false
    },
    claim: async () => {
      if (mine !== null || claimed) return () => undefined
      const free = await take()
      if (!free) return () => undefined
      claimed = true
      let done = false
      return () => {
        if (done) return
        done = true
        claimed = false
        free()
      }
    },

    decline: () => {
      const s = read()
      if (!s.off) write({ ...s, off: SAID_NOT_NOW })
    },

    remembers: () => {
      if (!store) return false
      const probe = `${AUTO_KEY}:probe`
      try {
        store.setItem(probe, '1')
        store.removeItem(probe)
        return true
      } catch {
        return false
      }
    },

    leave: () => {
      if (mine === null) return
      const s = read()
      if (s.mark && s.mark.at === mine.at && s.mark.lock === mine.lock) {
        const { mark: _gone, ...rest } = s
        write(rest)
      }
    },
  })
}

/** What the page's own start needs of the page (App.tsx hands the real ones, the tests fakes). */
export interface AutoHost {
  /** Resolves once the page is in view (at once when it is), or once the city ends. */
  seen(): Promise<void>
  /** Why nothing more may start (the city ended or halted), or null. */
  ended(): string | null
  /** The page is the web copy, served with a model beside it (or the Windows app, which can read the one it carries). */
  served(): boolean
  /** The facts, read now, with no request. */
  facts(): Promise<AutoFacts>
  /** The site's offer of the pin (it asks for the manifest), or null where it serves none; kept: this browser has it. */
  offer(): Promise<{ readonly kept: boolean } | null>
  /** Why this device or its storage cannot take it now (the checks a tap meets), or null. */
  refusal(): Promise<string | null>
  /** The connection as the browser reports it now (null where the copy uses none: the app's own file, the launcher's). */
  link(): Link | null
  /** Calls back on each change of the connection; returns the unsubscribe. */
  onLink(changed: () => void): () => void
  /** The browser says it is offline. */
  offline(): boolean
  readonly record: AutoRecord
  readonly job: SiteJob
  /** Tells the visitor (a toast). */
  say(line: string): void
  now(): number
  /**
   * Optional, the web copy's alone: the visitor's yes, kept between visits and not tied to a pin (modelConsent.ts),
   * and the line that asks for it before the first download by itself (resolving true for Get it, false for Not now,
   * null where it went away unanswered). `moot` aborts once the question no longer stands (another tab began getting
   * the model, the connection turned costly): the host then takes the line away unanswered. Without both, nothing is
   * asked: the apps' copies never leave the machine.
   */
  consent?: ModelConsent
  ask?(moot: AbortSignal): Promise<boolean | null>
  /**
   * Optional: tidies what an earlier visit left in this page, once the page is seen and served, before the facts are
   * read (App.tsx: tidyFormer, the site's former model still kept beside the pin). Resolves with the line to say, or
   * null; what it says or throws has no say in the start.
   */
  tidy?(): Promise<string | null>
}

/** The page's own start's words for where the model comes from (siteModel.ts SiteModelFrom). */
const WHERE = Object.freeze({
  site: Object.freeze({ unserved: 'only the web copy is served with a model beside it', none: 'this site serves no model beside the page' }),
  app: Object.freeze({ unserved: 'this app cannot read a model of its own', none: 'this app carries no model (the installer puts one beside the app; the bare .exe has none)' }),
  launcher: Object.freeze({ unserved: 'only a page the launcher opened with models=1 is served its model', none: 'the launcher serves no model beside the page (its package was built without one, or another server took its address)' }),
})

/**
 * How often, in milliseconds, the start looks while its line asks whether another tab began getting the model: a tap
 * there takes the lock and writes no record, so no storage event says so.
 */
export const ASK_LOOK_MS = 2_000

/**
 * How a try that ended short is recorded: as a pause when the connection says why (it turned costly, or dropped) or
 * the visitor chose otherwise meanwhile, so a train ride does not count against the next visit; else as ended short.
 */
function outcomeOf(end: SiteJobState, link: string | null, offline: boolean): AutoOutcome {
  if (end.how !== 'auto') return 'paused'
  if (end.phase === 'done') return 'done'
  if (end.phase === 'stopped') return end.by === 'person' ? 'stopped' : 'paused'
  if (end.phase === 'failed') return link !== null || offline ? 'paused' : 'failed'
  return 'paused'
}

/**
 * The page's own start, run once a city (the returned function says why it did or did not get the model, for the
 * console): once the page is in view, where its source serves it a model (the web copy, the Windows app, the page the
 * NixOS launcher opened), the host's tidy (a former model left beside the kept pin, said in a toast where one went),
 * the facts (autoVerdict), the record's holds, the site's manifest naming the pin, the device's and the storage's
 * room, the visitor's yes on the web copy (asked once, on a line, where none is kept; a Not now is kept as a Stop
 * is), then the lock; once the lock is this tab's the facts are read again, so what changed while it asked (the
 * connection, a pick, a provider, another tab's keep, the city's halt) holds it back. The connection turning costly
 * while it downloads stops it. How it ended goes in the record, and to the visitor in a toast: kept, ended short
 * (why), or waiting for a better connection.
 */
export function createSiteAuto(h: AutoHost, pin: SiteModelPin = SITE_MODEL, who = 'Sloane', from: SiteModelFrom = 'site'): () => Promise<string> {
  const where = WHERE[from]
  let ran = false
  return async () => {
    if (ran) return 'the page has looked already this visit'
    ran = true
    const later = `the page gets it on a later visit, or now with the button on ${who}'s card`
    // Where the visitor said Get it just now and the model still cannot come (another tab is getting it, the
    // connection turned costly, another model was chosen), a toast says why, so the press is not met with silence;
    // not where another tab's answer to its own line (a Stop or Not now there) came first, which is theirs too.
    let yesNow = false
    const notNow = (why: string): string => {
      if (yesNow && why !== STOPPED && why !== SAID_NOT_NOW) h.say(`${who}'s model waits: ${why} (your yes is kept)`)
      return why
    }
    await h.seen()
    const ended = h.ended()
    if (ended !== null) return ended
    if (!h.served()) return where.unserved
    if (h.tidy) {
      const tidied = await h.tidy().catch(() => null)
      if (tidied) h.say(tidied)
    }
    const first = autoVerdict(await h.facts(), pin)
    if (!first.go) return first.why
    const held = await h.record.hold(h.now())
    if (held !== null) return held
    const offer = await h.offer()
    if (!offer) return where.none
    if (offer.kept) return `${pin.file} is kept in this page already`
    const refused = await h.refusal()
    if (refused !== null) return refused
    if (h.job.state()?.phase === 'running') return 'it is being got already'
    // The web copy asks once, before its first download by itself (the yes covers later pins too), and waits for the
    // answer holding no lock. What changed while the line showed is read again below, once the lock is this tab's.
    if (h.consent && h.ask && !h.consent.given()) {
      // Looked at again just before the line opens: another tab's Not now or Stop since the first look, or its
      // download under way (tapped or its own), holds this one back, and so do the city's end or halt, a tap here
      // and a connection that turned costly during those looks (read in the same task as the line's opening, so
      // nothing comes between; the watch below hears only later changes).
      const late = (await h.record.busy()) ? 'another tab is getting it' : await h.record.hold(h.now())
      if (late !== null) return late
      const halted = h.ended()
      if (halted !== null) return halted
      if (h.job.state()?.phase === 'running') return 'it is being got already'
      const dear = linkHold(h.link())
      if (dear !== null) return dear
      // While it shows, what makes it moot takes it away unanswered: the connection turning costly, and another tab's
      // download, looked for every ASK_LOOK_MS (a tap there writes no record, so no storage event says so). A tap
      // here, another tab's answer and the city's end the host hears itself (App.tsx).
      const moot = new AbortController()
      let mootWhy: string | null = null
      const drop = (why: string): void => {
        if (mootWhy !== null) return
        mootWhy = why
        moot.abort()
      }
      const offLink = h.onLink(() => {
        const costly = linkHold(h.link())
        if (costly !== null) drop(costly)
      })
      const look = setInterval(() => {
        h.record.busy().then((other) => { if (other) drop('another tab is getting it') }, () => {})
      }, ASK_LOOK_MS)
      // Under Node (the tests) the look holds no process open: a line a failed test left asking ends with the file.
      ;(look as { unref?: () => void }).unref?.()
      let yes: boolean | null
      try {
        yes = await h.ask(moot.signal)
      } finally {
        clearInterval(look)
        offLink()
      }
      if (yes === false) {
        h.record.decline()
        return SAID_NOT_NOW
      }
      if (yes === true) {
        h.consent.give(h.now())
        yesNow = true
      }
      const gone = h.ended()
      if (gone !== null) return gone
      if (h.job.state()?.phase === 'running') return 'it is being got already'
      if (yes === null) return mootWhy ?? 'the line asking for it went away unanswered'
    }
    const attempt = await h.record.begin(h.now())
    if (typeof attempt === 'string') return notNow(attempt)
    // The lock is this tab's: the facts again, for what changed while it asked.
    const late = h.ended()
    const facts = late !== null ? null : await h.facts()
    const again = facts === null ? { go: false as const, why: late as string } : autoVerdict(facts, pin)
    if (!again.go) {
      attempt.end('paused', h.now())
      // Kept meanwhile (by another tab, or a pick of the same file) is no news to tell, nor the city's end.
      return facts === null || facts.kept ? again.why : notNow(again.why)
    }
    const unlink = h.onLink(() => { if (linkHold(h.link()) !== null) h.job.stop('network') })
    let end: SiteJobState
    try {
      end = await h.job.start('auto')
    } finally {
      unlink()
    }
    const costly = linkHold(h.link())
    const offline = h.offline()
    const outcome = outcomeOf(end, costly, offline)
    attempt.end(outcome, h.now())
    if (end.how === 'auto') {
      if (end.phase === 'done') h.say(end.line)
      else if (end.phase === 'failed' && outcome === 'failed') h.say(`${who}'s model was not kept: ${end.why}`)
      else if ((end.phase === 'failed' || (end.phase === 'stopped' && end.by === 'network')) && outcome === 'paused') h.say(`${who}'s model waits: ${costly ?? 'the connection dropped'}; ${later}`)
    }
    if (end.phase === 'done') return end.line
    if (end.phase === 'failed') return outcome === 'paused' ? `paused: ${costly ?? 'the connection dropped'} (${end.why})` : end.why
    return `stopped (${end.phase === 'stopped' ? end.by : end.phase})`
  }
}
