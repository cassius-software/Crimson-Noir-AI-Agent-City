// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? The web copy asks once before its first large download by itself: one line, with the
 * model's name, its size, where it comes from, where it is kept and that later updates come too, and two answers, Get
 * it and Not now (the line: ModelAskBar.tsx). This file keeps the visitor's yes between visits (createConsent), apart
 * from the record of tries (siteAuto.ts createAutoRecord), which is about one pin and is cleared once the page's own
 * try keeps the model (the visitor's Stop or Not now outlasts a keep from Sloane's button, and is carried to the
 * source's later pins): the yes is not tied to a pin, so the next pin (an update) comes by itself as the line said,
 * until the visitor presses Stop on her card on any download of the model, which takes the yes back (withdrawOnStop).
 * It also holds the one question while it waits (createAsk): what the line says, its answer (another tab's yes
 * answers it too), and its going away unanswered (a download started from Sloane's card, another tab's record, the
 * city's end, or the start finding it moot). The page's own start (siteAuto.ts) asks it only for the web copy; the
 * apps' copies never leave the machine and ask nothing. Nothing here reads the DOM, the global or the network: the
 * storage and the job are handed in, so the Node tests hand them fakes.
 * What breaks if it is removed? The web copy would start a download of half a gigabyte without asking, as the law
 * check's report says it should not (Automatic downloads and updates), or ask again on every visit.
 */
import type { SiteJob } from './siteJob.ts'

/** Where the yes is kept between visits (the page's local storage): not tied to a pin, so it covers later updates. */
export const CONSENT_KEY = 'civic-simulation:sitemodel:consent:v1'

/** The two answers, as the line's buttons say them. */
export const GET_IT = 'Get it'
export const NOT_NOW = 'Not now'

/**
 * The line (one sentence asks, the next says what a yes covers and how it ends): `title` is the pin's plain name
 * (siteModel.ts SiteModelPin title), `size` the page's words for its bytes ("553 MB"), `who` whose model it is.
 */
export function askLine(title: string, size: string, who = 'Sloane'): string {
  return `Get ${who}’s model? ${title}, ${size}, from this site, kept in this browser. Its later updates come too, until you press Stop on her card.`
}

/** The page's local storage, as far as the yes uses it. */
export type ConsentStore = { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }

/** The visitor's yes, kept between visits. */
export interface ModelConsent {
  /** The visitor said yes (on this visit, or one before it that this browser kept). */
  given(): boolean
  /** The visitor said yes now: kept with the time and the words they said it to (a record of what was asked). */
  give(now: number): void
  /** The yes is taken back (the visitor's Stop of a download of the model): the next one asks again. */
  withdraw(): void
}

/**
 * The yes over `store` (null: none; then the page's start does not run by itself at all, siteAuto.ts autoVerdict),
 * kept as `{ v: 1, at, words }`, `words` being the line it was given to. A record that cannot be read is no yes.
 * Where the storage refuses the write, the yes lasts for this visit.
 */
export function createConsent(store: ConsentStore | null, words: string): ModelConsent {
  let here: boolean | null = null
  const read = (): boolean => {
    let raw: string | null = null
    try {
      raw = store?.getItem(CONSENT_KEY) ?? null
    } catch {
      return false
    }
    if (raw === null) return false
    try {
      const v: unknown = JSON.parse(raw)
      if (typeof v !== 'object' || v === null || Array.isArray(v)) return false
      const o = v as Record<string, unknown>
      return o.v === 1 && typeof o.at === 'number' && Number.isFinite(o.at) && typeof o.words === 'string' && o.words.length > 0
    } catch {
      return false
    }
  }
  return Object.freeze<ModelConsent>({
    given: () => here ?? read(),
    give: (now) => {
      here = true
      try {
        store?.setItem(CONSENT_KEY, JSON.stringify({ v: 1, at: now, words }))
      } catch {
        // storage refused: the yes lasts for this visit
      }
    },
    withdraw: () => {
      here = false
      try {
        store?.removeItem(CONSENT_KEY)
      } catch {
        // storage refused: the yes is gone for this visit, and an earlier one kept may be read on the next
      }
    },
  })
}

/**
 * Takes `consent` back at the visitor's own Stop of any download of the model, the one the button on her card started
 * as much as the page's own: the line's words say its later updates come "until you press Stop on her card", and both
 * show that one Stop. A Stop the page made (the connection turned costly, the city ended, another model chosen) is
 * not the visitor's. Returns the unsubscribe.
 */
export function withdrawOnStop(job: Pick<SiteJob, 'state' | 'subscribe'>, consent: ModelConsent): () => void {
  return job.subscribe(() => {
    const s = job.state()
    if (s?.phase === 'stopped' && s.by === 'person') consent.withdraw()
  })
}

/** The one question while it waits. */
export interface ModelAsk {
  /** The line while it asks, or null. */
  line(): string | null
  /**
   * Shows the line until it is answered: resolves true (Get it), false (Not now), or null where it went away
   * unanswered (dismiss). Asked again while it shows, the same answer.
   */
  open(): Promise<boolean | null>
  /** The visitor's answer (the line's buttons, the pad menu's items): only the first counts. */
  answer(yes: boolean): void
  /** The line goes away unanswered (a download started from Sloane's card, another tab's record, the city's end). */
  dismiss(): void
  /** Calls back each time the line shows or goes; returns the unsubscribe. */
  subscribe(listener: () => void): () => void
}

/** The question for `words` (askLine). */
export function createAsk(words: string): ModelAsk {
  let waiting: { promise: Promise<boolean | null>; settle: (v: boolean | null) => void } | null = null
  const listeners = new Set<() => void>()
  const tell = (): void => {
    for (const l of [...listeners]) {
      try {
        l()
      } catch {
        // a listener's fault is its own
      }
    }
  }
  const settle = (v: boolean | null): void => {
    if (!waiting) return
    const w = waiting
    waiting = null
    w.settle(v)
    tell()
  }
  return Object.freeze<ModelAsk>({
    line: () => (waiting ? words : null),
    open: () => {
      if (waiting) return waiting.promise
      let settleIt!: (v: boolean | null) => void
      const promise = new Promise<boolean | null>((resolve) => { settleIt = resolve })
      waiting = { promise, settle: settleIt }
      tell()
      return promise
    },
    answer: (yes) => settle(yes),
    dismiss: () => settle(null),
    subscribe: (listener) => {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
  })
}
