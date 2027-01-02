// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It holds the words of the headset notice (headsetNotice.ts) to what a warning owes its
 * reader: every hazard named by itself (seizures, nausea and dizziness, sore eyes, a fall in a room nobody sees,
 * loud sound, breaks, children under 13, how to stop, and that the mode is experimental and untried); a statement of
 * what is read that says why, and where it stays; a short form that fits the plate drawn inside the headset; no claim
 * the product cannot stand behind (that the mode is ready, comfortable or safe, any frame rate, any conformance); no
 * maker's or product's name; a version that moves whenever a word does, so any build can be asked what it warned of;
 * and no copy in the language catalogs, whose translations nobody fluent has checked.
 * It cannot show that the wording is adequate in law: no lawyer has read it, and that is a person's question.
 * What breaks if it is removed? A hazard could drop out of the notice in an edit, a line could grow past the plate, a
 * claim or a maker's name could slip in, or the words could change under a version that was already shown to people.
 */
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { HEADSET_NOTICE, HEADSET_NOTICE_SHORT, HEADSET_NOTICE_VERSION, noticeParagraphs } from './headsetNotice.ts'

const N = HEADSET_NOTICE
const SOURCE = readFileSync(new URL('./headsetNotice.ts', import.meta.url), 'utf8')
const SEE_THROUGH = noticeParagraphs('alpha-blend')
/** Every line a person can be shown from this file, with where it sits. */
const LINES: readonly (readonly [string, string])[] = [
  ['title', N.title], ...N.paragraphs.map((p, i) => [`paragraph ${i + 1}`, p] as const), ['start', N.start], ['later', N.later],
  ['readsTitle', N.readsTitle], ['reads', N.reads], ['room', N.room],
  ...SEE_THROUGH.map((p, i) => [`see-through paragraph ${i + 1}`, p] as const), ...HEADSET_NOTICE_SHORT.map((l, i) => [`short line ${i + 1}`, l] as const),
]

/**
 * The dated record of the text: one line per version, never edited, only added to. The print is of every word a
 * person can be shown. A changed word with no new line fails below, which is the point: a changed warning is a new
 * warning, and whoever answers for it reads the change first.
 */
const RECORD: readonly { version: number; date: string; print: string }[] = [
  { version: 1, date: '2026-12-27', print: 'fca8c150ee3f0125' },
]
const printOf = (): string => createHash('sha256')
  .update(JSON.stringify([N.title, N.paragraphs, N.start, N.later, N.readsTitle, N.reads, N.room, HEADSET_NOTICE_SHORT, SEE_THROUGH]))
  .digest('hex').slice(0, 16)

test('the version is a positive whole number, and it moves whenever a word does', () => {
  assert.ok(Number.isInteger(HEADSET_NOTICE_VERSION) && HEADSET_NOTICE_VERSION > 0, String(HEADSET_NOTICE_VERSION))
  assert.deepEqual(RECORD.map((r) => r.version), RECORD.map((_, i) => i + 1), 'the record counts up from 1 with no gap')
  for (const r of RECORD) assert.match(r.date, /^20\d\d-[01]\d-[0-3]\d$/, `version ${r.version} is dated`)
  assert.equal(new Set(RECORD.map((r) => r.print)).size, RECORD.length, 'no two versions are the same text')
  const last = RECORD[RECORD.length - 1]
  assert.equal(HEADSET_NOTICE_VERSION, last.version, 'the version in force is the record\'s last line')
  assert.equal(printOf(), last.print, 'the words changed: raise HEADSET_NOTICE_VERSION, and add a dated line to the record here and in headsetNotice.ts')
  // The other half of the record says in words what each version is; a version with a print and no words is half a record.
  for (const r of RECORD) assert.ok(SOURCE.includes(`Version ${r.version}, ${r.date}`), `headsetNotice.ts records version ${r.version} of ${r.date}`)
})

/** Each hazard a warning must name by itself, and the words that name it. */
const HAZARDS: readonly (readonly [string, RegExp])[] = [
  ['the mode is experimental', /\bexperimental\b/i],
  ['it has not been tried on a headset', /\bnot been tested on a real headset\b/],
  ['seizures', /\bseizures?\b|\bphotosensitiv/i],
  ['patterns, which can bring one on as flashes can', /\bflashing lights and patterns\b[^.]*\bseizures\b/i],
  ['that nobody can know they are not at risk', /\beven in people who have never had one\b/],
  ['what one may feel like as it begins', /\bstop at once if your sight or awareness changes\b/i],
  ['nausea', /\bnausea\b/i],
  ['dizziness', /\bdizziness\b/i],
  ['the eyes', /\bsore eyes\b/i],
  ['the time after, at a real wheel', /\bdo not drive a real car until you feel normal\b/i],
  ['falls and collisions', /\btrip, fall or hit something\b/],
  ['the room around you', /\bfloor around you\b/],
  ['the edge the headset itself draws round the room', /\bkeep your headset's boundary on\b/],
  ['driving on your feet', /\bsit down to drive in the city\b/i],
  ['loud sound', /\bloud sound can harm your hearing\b/i],
  ['what to do about it before it is loud', /\bset the volume low before you put the headset or headphones on\b/i],
  ['breaks', /\bbreak\b[^.]*\b30 minutes\b/],
  ['children under 13', /\bchildren under 13\b/],
  ['the age limit of the headset itself, where that is higher', /\bunder your headset's own age limit\b/],
  ['how to stop', /\bstop\b[^.]*\btake the headset off\b/i],
]

test('the notice names every hazard by itself, for a headset that hides the room and for one that shows it', () => {
  for (const [blend, paragraphs] of [['opaque', N.paragraphs], ['alpha-blend', SEE_THROUGH], ['additive', noticeParagraphs('additive')]] as const) {
    for (const [hazard, words] of HAZARDS) {
      assert.ok(paragraphs.some((p) => words.test(p)), `${blend}: ${hazard} is not named`)
    }
    // What is untried is said first, in one paragraph, before anything else is read.
    assert.match(paragraphs[0], /\bexperimental\b[^.]*\bnot been tested on a real headset\b/, blend)
    // A person with epilepsy is told what to do, not only what may happen.
    assert.ok(paragraphs.some((p) => /\bepilepsy\b/.test(p) && /\bask a doctor\b/.test(p)), blend)
    // Feeling unwell has an instruction too.
    assert.ok(paragraphs.some((p) => /\bStop as soon as you feel unwell\b/.test(p)), blend)
  }
  // Only a headset that hides the room is told so.
  assert.ok(N.paragraphs.some((p) => p.includes('You will not see the room')))
  assert.equal(N.title, 'Before you put the headset on')
  assert.ok(N.start.length > 0 && N.later.length > 0 && N.start !== N.later, 'two different answers, neither empty')
})

test('the statement of what is read says what, why, that it stays here, and the one case in which something is sent', () => {
  assert.match(N.reads, /^Your head and hand movements are used\b/, 'what')
  // Why, whole: the head draws the view, but it also steers the walk and points, and the hands draw nothing. A purpose
  // left out would make a promise about privacy untrue.
  for (const use of [/\bto draw the view\b/, /\bto move you\b/, /\bto point\b/]) assert.match(N.reads, use, 'why')
  assert.match(N.reads, /\bonly on this device\b/)
  assert.match(N.reads, /\bnot saved or sent\b/)
  assert.match(N.room, /\bshared room\b[^.]*\bsent\b/)
  // And the one thing about the wearer that this lets others see.
  assert.match(N.room, /\bgoes the way you look\b[^.]*\bshows the way you faced\b/)
})

test('wherever the mode is named, the same line says that it is experimental and that no real headset has run it', () => {
  const both = (line: string): boolean => /\bexperimental\b/i.test(line) && /\bnot (?:been )?tested on a real headset\b/i.test(line)
  // The link's own title is let off: it stands under the notice, whose first paragraph has just said both.
  const naming = LINES.filter(([where, line]) => /\bheadset mode\b|\bexperimental\b/i.test(line) && where !== 'readsTitle')
  assert.ok(naming.length >= 3, 'the page, its see-through form and the short form each name it')
  for (const [where, line] of naming) assert.ok(both(line), `${where} names the mode and leaves half of it out: ${line}`)
  // A wearer who never saw the page has only the short form to learn it from.
  assert.ok(both(HEADSET_NOTICE_SHORT[0]), 'the short form opens with both')
})

test('the short form fits the plate: at most four lines of at most 48 characters, and says what a wearer must act on', () => {
  assert.ok(HEADSET_NOTICE_SHORT.length >= 1 && HEADSET_NOTICE_SHORT.length <= 4, `${HEADSET_NOTICE_SHORT.length} lines`)
  for (const line of HEADSET_NOTICE_SHORT) {
    assert.ok(line.length > 0 && line.length <= 48, `${line.length} characters: ${line}`)
    assert.equal(line, line.trim())
    assert.doesNotMatch(line, /[\r\n\t]/)
  }
  const short = HEADSET_NOTICE_SHORT.join(' ')
  for (const [what, words] of [
    ['the mode is experimental', /\bexperimental\b/i], ['seizures', /\bflashing lights\b[^.]*\bseizures\b/i],
    ['how to stop when unwell', /\bunwell\b[^.]*\bstop\b[^.]*\btake the headset off\b/i], ['the room around you', /\bspace around you\b/],
  ] as const) assert.match(short, words, what)
  // The break has its own line in the headset when it is due (xrWearer.ts), so it takes none of these four.
  assert.ok(N.paragraphs.includes('Take a break every 30 minutes.'))
})

/**
 * Claims the product cannot stand behind for a mode nobody has run on a physical headset: readiness, comfort, safety,
 * any frame rate, any conformance to a standard or a law, and the privacy slogans that say more than "it is not kept".
 * ("uncomfortable" in the notice is a warning, not the claim: the word boundary keeps the two apart.)
 */
const CLAIMS: readonly RegExp[] = [
  /\bVR[- ]ready\b/i, /\bVR support\b/i, /\bworks with\b/i, /\bcomfortable\b/i, /\bsafe(?:ly|r)?\b/i, /\bseizure-safe\b/i, /\bno motion sickness\b/i,
  /\b\d+(?:\.\d+)?\s*(?:fps|hz|hertz)\b/i, /\bframes? (?:per|a) second\b/i, /\b(?:frame|refresh) rate\b/i,
  /\bcomplian(?:t|ce)\b/i, /\bconform(?:s|ant|ance|ing)?\b/i, /\bcertified\b/i, /\bofficial(?:ly)?\b/i, /\boptimi[sz]ed\b/i, /\baccessible\b/i, /\bWCAG\b/i, /\bPIPEDA\b/i,
  /\banonymous\b/i, /\bno personal information\b/i, /\bprivate by design\b/i, /\bguarantee/i,
  /\bsupport(?:s|ed)?\b/i, /\bplay in VR\b/i, /\bfully immersive\b/i, /\w-free\b/i, /\b\w+-friendly\b/i, /\blatency\b/i,
]

test('no line makes a claim: not ready, comfortable or safe, no frame rate, no conformance', () => {
  for (const [where, line] of LINES) for (const claim of CLAIMS) assert.doesNotMatch(line, claim, where)
  // The list bites (lines made here, never shown) and lets the warning's own words through.
  for (const made of [
    'This mode is VR ready.', 'It works with your headset.', 'A comfortable ride.', 'It is safe to use.', 'Runs at 90 fps.', 'Holds 72 Hz.', 'A steady frame rate.',
    'It is compliant.', 'Conforms to the standard.', 'Your movements are anonymous.', 'Your headset is supported.', 'A nausea-free walk.', 'Kid-friendly.', 'Low latency.',
  ]) assert.ok(CLAIMS.some((c) => c.test(made)), `not caught: ${made}`)
  for (const kept of ['It may fail or feel uncomfortable.', 'Take a break every 30 minutes.', 'They are not saved or sent.']) {
    assert.ok(!CLAIMS.some((c) => c.test(kept)), `wrongly caught: ${kept}`)
  }
})

/** The capitals of a line that do not open a sentence and are not the word "I": a name would be among them. */
function capitalsInside(line: string): string[] {
  return line.split(/(?<=[.?!])\s+/).flatMap((sentence) => sentence.slice(1).replace(/\bI\b/g, '').match(/[A-Z]\w*/g) ?? [])
}

test('no maker and no product is named: no capital inside a sentence, no number but the notice\'s two, plain characters only', () => {
  // The makers cannot be listed here (no file of this project names one), so the shape any such name has is refused
  // instead: a name is capitalised, a model carries a number, a mark carries a sign.
  for (const [where, line] of LINES) {
    assert.deepEqual(capitalsInside(line), [], `${where}: a capital inside a sentence`)
    assert.match(line, /^[A-Z]/, `${where} opens with a capital`)
    for (const n of line.match(/\d+(?:[.,]\d+)*/g) ?? []) assert.ok(n === '13' || n === '30', `${where}: the number ${n}`)
    // Letters, digits, spaces, and . , ? ' only: no long dash, no mark sign, no symbol the plate's font may lack.
    assert.match(line, /^[A-Za-z0-9 .,?']+$/, where)
    assert.doesNotMatch(line, / {2}|^ | $/, `${where}: spacing`)
  }
  assert.deepEqual(capitalsInside('Put the Brandname headset on. I agree, and I start. Then press Start.'), ['Brandname', 'Start'], 'the check bites')
})

test('a see-through session swaps one sentence and nothing else; anything else gets the full warning', () => {
  assert.equal(noticeParagraphs('opaque'), N.paragraphs, 'the same list, not a copy')
  for (const blend of ['alpha-blend', 'additive']) {
    const p = noticeParagraphs(blend)
    assert.equal(p, noticeParagraphs(blend), 'the same list every time')
    assert.equal(p.length, N.paragraphs.length)
    const changed = p.map((text, i) => (text === N.paragraphs[i] ? -1 : i)).filter((i) => i >= 0)
    assert.equal(changed.length, 1, `${blend}: one paragraph differs`)
    const rest = "Clear the floor around you and keep your headset's boundary on, or sit down. Sit down to drive in the city."
    assert.equal(N.paragraphs[changed[0]], `You will not see the room, so you could trip, fall or hit something. ${rest}`)
    assert.equal(p[changed[0]], `You could still trip, fall or hit something. ${rest}`)
    assert.ok(!p.some((text) => text.includes('You will not see the room')), `${blend}: nothing untrue of a room that shows`)
  }
  // Where it is not known that the room shows, the stronger warning is given: the page's own mode words, a wrong
  // case, a stray space, nothing at all.
  for (const other of ['', 'opaque', 'ALPHA-BLEND', 'Additive', ' additive', 'alpha-blend ', 'ar', 'vr', 'immersive-ar', 'see-through', 'unknown', undefined, null]) {
    assert.equal(noticeParagraphs(other as string), N.paragraphs, JSON.stringify(other))
  }
})

test('the words cannot be changed while the page runs', () => {
  for (const [what, value] of [['the notice', N], ['its paragraphs', N.paragraphs], ['the short form', HEADSET_NOTICE_SHORT], ['the see-through paragraphs', SEE_THROUGH]] as const) {
    assert.ok(Object.isFrozen(value), what)
  }
  assert.throws(() => { (N.paragraphs as string[]).push('It is safe.') }, TypeError)
  assert.throws(() => { (N as { title: string }).title = '' }, TypeError)
})

test('English only, by design: no line of the notice is in a language catalog, and the file is words and nothing else', () => {
  // A warning is shown only in a language a fluent person has checked; the catalogs' translations are unchecked
  // previews. Moving these lines into src/lang would hand a wearer a warning nobody has read in their language.
  const lang = new URL('../lang/', import.meta.url)
  const catalogs: [string, string][] = []
  const walk = (rel: string): void => {
    for (const e of readdirSync(new URL(rel, lang), { withFileTypes: true })) {
      if (e.isDirectory()) walk(`${rel}${e.name}/`)
      else if (/\.tsx?$/.test(e.name)) catalogs.push([`${rel}${e.name}`, readFileSync(new URL(`${rel}${e.name}`, lang), 'utf8')])
    }
  }
  walk('./')
  assert.ok(catalogs.length >= 15, `${catalogs.length} files read under src/lang`)
  // The sentences of the notice (a two-word button label may well be some other card's too, so those are left out).
  const sentences = [N.title, ...N.paragraphs, N.readsTitle, N.reads, N.room, ...HEADSET_NOTICE_SHORT, ...SEE_THROUGH, 'You could still trip, fall or hit something.']
  for (const [file, text] of catalogs) {
    for (const s of sentences) assert.ok(!text.includes(s) && !text.includes(s.replace(/'/g, "\\'")), `src/lang/${file.slice(2)} holds a line of the notice: ${s}`)
    assert.doesNotMatch(text, /headsetNotice/, `src/lang/${file.slice(2)} reaches for the notice`)
  }
  /** The code without its comments (a line comment starts at // not preceded by a colon). */
  const code = SOURCE.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
  assert.doesNotMatch(code, /\bimport\b|\brequire\s*\(/, 'no import: not the catalogs, not the engine')
  assert.doesNotMatch(code, /\b(?:navigator|window|document|globalThis|self|location|localStorage|sessionStorage|indexedDB|fetch|XMLHttpRequest|WebSocket|sendBeacon|postMessage)\b/, 'no browser global, no store, no network')
})
