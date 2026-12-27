// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is what Sloane remembers of the person between visits: until now she kept her voice
 * settings and nothing else, so every visit started from a stranger. It is a small ledger on this device, in the
 * page's local storage (ACQUAINTANCE_KEY), holding two kinds of note and nothing a model wrote:
 * - a visit: the time the page was opened with the city on screen, at most one in VISIT_GAP_MS (a reload is not a
 *   visit), so she knows whether she has met the person before, how many times and how long ago;
 * - what the person asked her to keep, in their own words ("remember that I like the city at night",
 *   06_Make_Decisions/keepsake.ts), each passed through the 14A screen before it is kept and again whenever it is read.
 * Every note is hash-chained (02_Define_The_Rules/integrity.ts, as the swarm's memory is, 08_Swarm/memory.ts): its
 * hash is the SHA-256 of its canonical body followed by the hash of the note before it, from GENESIS to a head the
 * ledger carries, so a note edited, inserted or removed in storage without redoing the chain breaks it where that
 * happened, and only the notes that verify from the start are ever used. The chain carries no secret: someone who can
 * write this page's storage can redo it, so it catches damage and careless edits, not a determined one; the screen
 * at every read is what keeps a planted note's words out of a prompt.
 * The notes reach two places and no other: the block her prompt carries in a conversation (rememberedLine: the person's
 * name from their profile, the visits, the newest notes), and her answer to "what do you remember about me?"
 * (recallLine, the page's own words, no model). Both stay on this device, as she tells the person: the block goes only to
 * a model that runs here (operator.ts AnswerRequest `homePrompt`), the turns that say or may repeat the notes go into
 * no prompt for a model elsewhere (voice.ts ChatTurn `home`), and her answers about them are spoken only by a voice made
 * here (speaker.ts). "Forget everything" (or forget()) removes the ledger from storage, and her card drops the visit's
 * earlier turns with it (voice.ts ChatResult `fresh`); the name stays with the avatar it seeds
 * (05_Observe_Environment/profile.ts) and is changed from her card.
 * What breaks if it is removed? Sloane meets a stranger at every visit, "remember that ..." has nowhere to go, and
 * nothing she says about what she remembers is true.
 */
import { canonical, isDigest, sha256 } from '../../02_Define_The_Rules/integrity.ts'
import { admitWords } from '../../02_Define_The_Rules/ring0Gate.ts'

/** Where the ledger is kept, keyed by the package id like the profile, so a product rename keeps it. */
export const ACQUAINTANCE_KEY = 'civic-simulation:sloane-memory:v1'
/** Characters kept of one note the person asked her to keep. */
export const NOTE_CHARS = 120
/** Notes the person asked her to keep, at most; past this the oldest goes. */
export const TOLD_KEPT = 8
/** Visits kept as notes; older ones are counted (`earlier`) and dropped. */
export const VISITS_KEPT = 12
/** The newest notes her prompt carries: a phone reads every token of it at each turn. */
export const TOLD_SHOWN = 4
/** A page opened again within this long of the last visit is the same visit (a reload, a second tab). */
export const VISIT_GAP_MS = 30 * 60 * 1000
/** The hash before the first note. */
export const GENESIS = '0'.repeat(64)
/** The ledger's text is never read past this (a few kilobytes hold everything it may keep). */
const TEXT_MAX = 16 * 1024

/** One thing she keeps, before it is chained: a visit (no text), or the person's words. */
export interface NoteBody { readonly at: number; readonly kind: 'visit' | 'told'; readonly text: string }
/** A note in the ledger: its body and its link to the note before it. */
export interface Note extends NoteBody { readonly hash: string }
/** The ledger: its notes oldest first, the hash of the last, and how many older visits were counted and dropped. */
export interface Book { readonly notes: readonly Note[]; readonly head: string; readonly earlier: number }

export const emptyBook = (): Book => Object.freeze({ notes: Object.freeze([]), head: GENESIS, earlier: 0 })

/** A note's hash: the SHA-256 of its canonical body followed by the hash before it. */
export const link = (n: NoteBody, previous: string): string => sha256(canonical({ at: n.at, kind: n.kind, text: n.text }) + previous)

/** `bodies` chained from GENESIS, with the count of dropped visits given. */
function sealed(bodies: readonly NoteBody[], earlier: number): Book {
  let prev = GENESIS
  const notes = bodies.map((b) => {
    const note: Note = Object.freeze({ at: b.at, kind: b.kind, text: b.text, hash: link(b, prev) })
    prev = note.hash
    return note
  })
  return Object.freeze({ notes: Object.freeze(notes), head: prev, earlier })
}

/** The person's words as a note: one line, no control or format characters, plain quotes, at most NOTE_CHARS (never half a surrogate pair). */
export function noteText(words: string): string {
  if (typeof words !== 'string') return ''
  return words.normalize('NFC').replace(/[\p{Cc}\p{Cf}]/gu, ' ').replace(/["“”«»]/g, "'").replace(/\s+/g, ' ').trim().slice(0, NOTE_CHARS).replace(/[\uD800-\uDBFF]$/, '').trim()
}

const isBody = (n: unknown): n is Note => {
  if (typeof n !== 'object' || n === null) return false
  const { at, kind, text, hash } = n as Record<string, unknown>
  return typeof at === 'number' && Number.isFinite(at) && at >= 0 && (kind === 'visit' || kind === 'told') && typeof text === 'string' && text.length <= NOTE_CHARS && isDigest(hash)
}

/** What a read of the ledger found: the notes that verify from the start, and whether anything was left out (and why). */
export interface Reading { readonly book: Book; readonly fault: string | null }

/**
 * The ledger a stored text holds. Only the notes that link from GENESIS, in order, are kept; a told note must also be
 * what noteText would keep and pass the 14A screen as it stands today, and a visit carries no text. Anything else ends
 * the reading there: the notes before it stand, the rest is left out, and `fault` says where. Text that is not a
 * ledger at all reads as an empty one with a fault.
 */
export function readBook(text: string | null): Reading {
  if (text === null || text === '') return { book: emptyBook(), fault: null }
  if (typeof text !== 'string' || text.length > TEXT_MAX) return { book: emptyBook(), fault: 'the kept notes are not ones this page wrote' }
  let o: unknown
  try {
    o = JSON.parse(text)
  } catch {
    return { book: emptyBook(), fault: 'the kept notes are not ones this page wrote' }
  }
  const d = (typeof o === 'object' && o !== null ? o : {}) as Record<string, unknown>
  if (d.v !== 1 || !Array.isArray(d.notes)) return { book: emptyBook(), fault: 'the kept notes are not ones this page wrote' }
  const earlier = typeof d.earlier === 'number' && Number.isSafeInteger(d.earlier) && d.earlier >= 0 ? d.earlier : 0
  const kept: NoteBody[] = []
  let prev = GENESIS
  let fault: string | null = null
  const list = d.notes as unknown[]
  for (let i = 0; i < list.length; i++) {
    const n = list[i]
    const where = `note ${i + 1} of ${list.length}`
    if (!isBody(n) || n.hash !== link(n, prev)) { fault = `${where} does not link to ${i === 0 ? 'the start' : `note ${i}`}`; break }
    if (n.kind === 'visit' ? n.text !== '' : n.text === '' || n.text !== noteText(n.text) || !admitWords(n.text).admitted) { fault = `${where} is not a note this page would keep`; break }
    kept.push({ at: n.at, kind: n.kind, text: n.text })
    prev = n.hash
  }
  if (fault === null && d.head !== prev) fault = `the head is not the hash of ${list.length ? `note ${list.length}` : 'the start'}`
  return { book: sealed(kept, earlier), fault }
}

/** The ledger as it is stored. */
export const bookText = (b: Book): string => JSON.stringify({ v: 1, notes: b.notes, head: b.head, earlier: b.earlier })

/** The ledger with a visit at `at`, unless the last visit was within VISIT_GAP_MS (then the ledger as it is). Visits past VISITS_KEPT are counted and dropped. */
export function visited(b: Book, at: number): Book {
  const last = b.notes.findLast((n) => n.kind === 'visit')
  if (last && at - last.at < VISIT_GAP_MS) return b
  const bodies: NoteBody[] = [...b.notes, { at, kind: 'visit', text: '' }]
  let earlier = b.earlier
  while (bodies.filter((n) => n.kind === 'visit').length > VISITS_KEPT) {
    bodies.splice(bodies.findIndex((n) => n.kind === 'visit'), 1)
    earlier++
  }
  return sealed(bodies, earlier)
}

/** The ledger with the person's words kept at `at` (a note already kept word for word moves to the end, never twice); the oldest goes past TOLD_KEPT. Null when the words are nothing to keep. */
export function told(b: Book, words: string, at: number): Book | null {
  const text = noteText(words)
  if (text === '') return null
  const bodies: NoteBody[] = [...b.notes.filter((n) => !(n.kind === 'told' && n.text.toLowerCase() === text.toLowerCase())), { at, kind: 'told', text }]
  while (bodies.filter((n) => n.kind === 'told').length > TOLD_KEPT) bodies.splice(bodies.findIndex((n) => n.kind === 'told'), 1)
  return sealed(bodies, b.earlier)
}

/** What the ledger comes to: how many visits (this one counted), when the one before this was, and the notes, oldest first. */
export interface Recollection { readonly visits: number; readonly before: number | null; readonly notes: readonly string[] }

export function recollect(b: Book): Recollection {
  const visits = b.notes.filter((n) => n.kind === 'visit')
  return {
    visits: b.earlier + visits.length,
    before: visits.length > 1 ? visits[visits.length - 2].at : null,
    notes: b.notes.filter((n) => n.kind === 'told').map((n) => n.text),
  }
}

/** How long ago, in words a person would use: today, yesterday, 3 days ago, about 2 weeks ago, about 4 months ago. */
export function since(at: number, now: number): string {
  const days = Math.floor(Math.max(0, now - at) / 86_400_000)
  if (days < 1) return 'earlier today'
  if (days === 1) return 'yesterday'
  if (days < 14) return `${days} days ago`
  if (days < 60) return `about ${Math.round(days / 7)} weeks ago`
  if (days < 730) return `about ${Math.round(days / 30)} months ago`
  return `about ${Math.round(days / 365)} years ago`
}

/** A name as the block and her answers say it: the profile's own (05_Observe_Environment/profile.ts sanitizeName made it), if the 14A screen passes it. */
const nameOf = (name: string): string => {
  const n = typeof name === 'string' ? name.replace(/["“”«»]/g, "'").replace(/\s+/g, ' ').trim() : ''
  return n !== '' && admitWords(n).admitted ? n : ''
}

/**
 * The block her prompt carries, or '' when she knows nothing (no name, a first visit, no notes): one parenthesis, set
 * after her framing, the same for every turn of a visit unless a note is kept or erased, so it stays part of the
 * prefix a runtime has read. The newest TOLD_SHOWN notes, each in quotes as the person's own words.
 */
export function rememberedLine(b: Book, name: string, now: number): string {
  const r = recollect(b)
  const who = nameOf(name)
  const parts = [
    ...(who === '' ? [] : [`their name is ${who}`]),
    ...(r.visits > 1 ? [`this is visit ${r.visits}${r.before === null ? '' : `, and the one before was ${since(r.before, now)}`}`] : []),
    ...(r.notes.length === 0 ? [] : [`they asked you to remember: ${r.notes.slice(-TOLD_SHOWN).map((t) => `"${t}"`).join('; ')}`]),
  ]
  if (parts.length === 0) return ''
  return `(What you know of this person${r.visits > 1 || r.notes.length > 0 ? ' from earlier' : ''}: ${parts.join('; ')}. Use it only where it helps, and never recite it.)`
}

/** Her answer to "what do you remember about me?", in the page's own words: everything the ledger holds, and how to erase it. */
export function recallLine(b: Book, name: string, now: number, fault: string | null = null): string {
  const r = recollect(b)
  const who = nameOf(name)
  const left = fault === null ? '' : ' Some of what I had kept did not check out and I have left it out.'
  if (r.visits <= 1 && r.notes.length === 0) {
    return `${who === '' ? 'Nothing yet: this is the first time we have met' : `Only your name, ${who}: this is the first time we have met`}. Say "remember that" and what you want kept, and I will keep it on this device.${left}`
  }
  const met = r.visits > 1 ? `this is visit ${r.visits}${r.before === null ? '' : `, and the one before was ${since(r.before, now)}`}` : 'this is our first visit'
  const notes = r.notes.length === 0 ? 'You have not asked me to keep anything.' : `You asked me to remember: ${r.notes.map((t) => `"${t}"`).join('; ')}.`
  return `${who === '' ? 'I remember that' : `I remember your name, ${who}, and that`} ${met}. ${notes} My notes stay on this device; say "forget everything" and they are gone.${left}`
}

/** Where the ledger's text is kept (the page's local storage in the product; a stand-in in the tests). */
export interface NoteStore { getItem(key: string): string | null; setItem(key: string, value: string): void; removeItem(key: string): void }

/** Sloane's memory of the person over a store: read at the start and after another tab's change, written at each change, and kept for the visit where the store refuses. */
export interface Acquaintance {
  /** Notes this visit, once: a page opened within VISIT_GAP_MS of the last visit is the same one. */
  visit(): void
  /** Keeps the person's words; her line about it. The words must already have passed the 14A screen (keep refuses them otherwise). */
  keep(words: string): string
  /** Erases everything kept; her line about it. */
  forget(): string
  /** Her answer to what she remembers, for `name` (the profile's). */
  recall(name: string): string
  /** The block her prompt carries for `name`, '' when she knows nothing. */
  remembered(name: string): string
  /** Whether anything is kept beyond this visit (the card offers to forget it). */
  holds(): boolean
}

/** The page's local storage, or null where the browser refuses it. */
function browserStore(): NoteStore | null {
  try {
    return (globalThis as { localStorage?: NoteStore }).localStorage ?? null
  } catch {
    return null
  }
}

/**
 * Sloane's memory over `store` (null: this visit only), with the clock given. The ledger is read now, and again before
 * each use where the store holds something else than this page last read or wrote there: another tab of the city kept a
 * note, or erased them, and what the person erased in one tab is never written back by another. A write the store
 * refuses is said in her line and the notes last for the visit.
 */
export function createAcquaintance(store: NoteStore | null = browserStore(), now: () => number = Date.now): Acquaintance {
  let text: string | null = null
  try {
    text = store?.getItem(ACQUAINTANCE_KEY) ?? null
  } catch {
    text = null
  }
  let { book, fault } = readBook(text)
  let counted = false
  /** Reads the ledger again where the store no longer holds `text`, what this page last read or wrote there. */
  const sync = (): void => {
    let there: string | null
    try {
      there = store?.getItem(ACQUAINTANCE_KEY) ?? null
    } catch {
      return
    }
    if (there === text) return
    text = there
    ;({ book, fault } = readBook(there))
  }
  /** Writes the ledger; false when it could not be kept past this visit. */
  const write = (): boolean => {
    if (!store) return false
    try {
      const next = bookText(book)
      store.setItem(ACQUAINTANCE_KEY, next)
      text = next
      return true
    } catch {
      return false
    }
  }
  return {
    visit: () => {
      if (counted) return
      counted = true
      sync()
      const next = visited(book, now())
      if (next === book) return
      book = next
      write()
    },
    keep: (words) => {
      const note = noteText(words)
      if (note === '' || !admitWords(note).admitted) return 'That is not something I can keep.'
      sync()
      const next = told(book, note, now())
      if (next === null) return 'That is not something I can keep.'
      book = next
      const kept = write()
      return `I will remember that: "${note}". ${kept ? 'It is kept on this device, and "forget everything" erases it.' : 'This browser will not let me keep notes, so I will only remember it for this visit.'}`
    },
    forget: () => {
      sync()
      const r = recollect(book)
      const had = r.notes.length > 0 || r.visits > 1 || fault !== null
      // This visit stays counted in the fresh ledger only once something is kept again: an erased ledger holds nothing.
      book = emptyBook()
      fault = null
      let gone = true
      try {
        store?.removeItem(ACQUAINTANCE_KEY)
        text = null
      } catch {
        gone = false
      }
      if (!gone) return 'I have let it go for this visit, but this browser would not let me erase what it keeps.'
      return had ? 'Done: I have forgotten everything I had kept about you. Your name stays with your avatar; you can change it from my Help.' : 'There was nothing kept to forget. Your name stays with your avatar; you can change it from my Help.'
    },
    recall: (name) => {
      sync()
      return recallLine(book, name, now(), fault)
    },
    remembered: (name) => {
      sync()
      return rememberedLine(book, name, now())
    },
    holds: () => {
      sync()
      return book.notes.some((n) => n.kind === 'told') || recollect(book).visits > 1
    },
  }
}
