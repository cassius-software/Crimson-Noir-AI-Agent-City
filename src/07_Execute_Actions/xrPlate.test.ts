// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It proves in Node which words a wearer of the headset mode is shown and where they stand
 * (xrPlate.ts): that every combination of things to say comes out in the design's order, inside its limits, with the
 * microphone's row never the one to go; that any text at all comes out as one clean line, cut between words and never
 * through a character; that a caption reads as the page's own strip words it; and that the plate stands still while it
 * can be read, comes round without overshoot at any frame rate, and goes round the wearer's head and never through it,
 * checked against three's own objects and head.ts's ray. The random cases are seeded, so a failure repeats. Nobody has
 * read this plate in a headset: UNCONFIRMED on real hardware.
 * What breaks if it is removed? A name with a line break or a direction mark in it could wreck the plate, a warning
 * could share it with a toast, a live microphone could go unmentioned, and a change to the glide could send the plate
 * through a wearer's face or lock it to their head, with nothing to notice.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { Object3D, Quaternion, Vector3 } from 'three/webgpu'
import type { CaptionSize } from './access.ts'
import { ARROWS, CAPTIONS, captionText as pageCaption, CaptionTrack, type SoundKind } from './captions.ts'
import { aimRay, yawFacing, type AimRay } from './head.ts'
import { HEADSET_NOTICE_SHORT } from './headsetNotice.ts'
import {
  captionText, dashText, dmmToMetres, PLATE, PLATE_DMM, PLATE_PLACE, PlateFollow, plateKey, plateLines, plateRows, wheelPose,
  type CaptionLineLike, type PlateInput, type PlatePose, type PlateRow, type PlateSize,
} from './xrPlate.ts'

const TAU = Math.PI * 2
const DEG = Math.PI / 180
/** An angle wrapped into [-pi, pi). */
const wrap = (a: number) => a - TAU * Math.floor((a + Math.PI) / TAU)
const near = (a: number, b: number, eps: number, what = '') => assert.ok(Math.abs(a - b) <= eps, `${what} ${a} is not within ${eps} of ${b}`)
const BROKEN = [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]

type Rnd = () => number
/** A small seeded generator (mulberry32): the same seed gives the same numbers, so a failing case can be run again. */
function seeded(seed: number): Rnd {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const between = (rnd: Rnd, lo: number, hi: number) => lo + (hi - lo) * rnd()

/** Nothing to say, but for what a test puts in. */
const say = (over: Partial<PlateInput> = {}): PlateInput => ({
  safety: null, ask: null, notices: [], prompt: null, captions: [], mic: 'off', driving: null, clock: null, breakDue: false, ...over,
})
const texts = (rows: readonly PlateRow[]) => rows.map((r) => `${r.kind}${r.strong ? '!' : ''} ${r.text}`)
/** What becomes of a text of any kind: as a prompt (one line) or as a notice's body (two). '' where it makes no row. */
const asPrompt = (text: string) => plateRows(say({ prompt: text }))[0]?.text ?? ''
const asBody = (body: string) => plateRows(say({ notices: [{ title: 'T', body }] }))[1]?.text ?? ''
const graphemes = (text: string) => Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text), (s) => s.segment)

// ---------------------------------------------------------------------------------------------------------------------
// The numbers

test('the sizes are the design\'s, inside the range that reads fluently, and one type with the page\'s own caption size', () => {
  assert.deepEqual(PLATE_DMM, { normal: { caption: 32, text: 24 }, large: { caption: 44, text: 32 }, huge: { caption: 60, text: 40 } })
  type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false
  // Does not compile (tsc -b checks this file) once either union gains, loses or renames a member.
  const same: Same<PlateSize, CaptionSize> = true
  assert.ok(same)
  for (const { caption, text } of Object.values(PLATE_DMM)) {
    for (const dmm of [caption, text]) {
      // An x-height of half the em, seen from where the size is meant for: 0.2 to 2 degrees reads fluently.
      const xHeight = Math.atan(dmmToMetres(dmm, 1) / 2) / DEG
      assert.ok(xHeight >= 0.2 && xHeight <= 2, `${dmm} dmm has an x-height of ${xHeight} degrees`)
    }
    assert.ok(caption > text)
  }
  assert.equal(dmmToMetres(1, 1), 0.001)
  // The same angle from any distance.
  for (const d of [0.5, 1.6, 7]) near(Math.atan(dmmToMetres(24, d) / d), Math.atan(0.024), 1e-15)
  for (const o of [PLATE, PLATE_DMM, ...Object.values(PLATE_DMM), PLATE_PLACE, PLATE_PLACE.wheel]) assert.ok(Object.isFrozen(o))
})

test('the limits and the places are the design\'s, and a plate can be read to both its ends without setting it moving', () => {
  assert.deepEqual([PLATE.rows, PLATE.captions], [8, 3])
  assert.equal(PLATE.captions, CAPTIONS.maxLines, 'as many captions as the page\'s own strip')
  assert.deepEqual([PLATE_PLACE.distance, PLATE_PLACE.reaimMetres, PLATE_PLACE.easeS], [1.6, 0.6, 0.35])
  near(PLATE_PLACE.dropRad / DEG, 17, 1e-9)
  near(PLATE_PLACE.reaimRad / DEG, 30, 1e-9)
  // The widest plate the drawer makes is half as wide again (the largest letters).
  for (const wide of [PLATE.widthDmm, PLATE.widthDmm * 1.5]) assert.ok(Math.atan(wide / 2000) < PLATE_PLACE.reaimRad)
  // Up or down it follows sooner than along the ground: until it does, its middle is 6 to 27 degrees below the eye.
  assert.equal(PLATE_PLACE.reaimRise, 0.3)
  for (const [way, degrees] of [[-1, 6.3], [1, 26.7]]) {
    const { distance, dropRad, reaimRise } = PLATE_PLACE
    near(Math.atan((distance * Math.sin(dropRad) + way * reaimRise) / (distance * Math.cos(dropRad))) / DEG, degrees, 0.1)
  }
  // At the wheel: a metre from the eye or more, where the eyes rest, and short of the foot of the sedan's windscreen.
  const { ahead, down } = PLATE_PLACE.wheel, below = Math.atan(down / ahead) / DEG
  assert.ok(Math.hypot(ahead, down) >= 1 && ahead < 1.22)
  assert.ok(below >= 10 && below <= 20, `${below} degrees down`)
})

// ---------------------------------------------------------------------------------------------------------------------
// The rows

test('nothing worth saying gives no rows at all, so the plate is hidden: blank texts of every kind are nothing', () => {
  assert.deepEqual(plateRows(say()), [])
  for (const blank of ['', '   ', '\n\t\r\n', '\u200b\u200e\u2066', '\u3000\u00a0', '\ud800', '\ufe0f', '\u2800']) {
    const rows = plateRows(say({
      safety: [blank, blank], ask: { title: blank, body: blank }, notices: [{ title: blank, body: blank }], prompt: blank, captions: [blank, blank],
    }))
    assert.deepEqual(rows, [], JSON.stringify(blank))
  }
})

test('the speed and the clock never make a row, nor change one: they would redraw the plate all day and never let it go', () => {
  const driving = { kmh: 48, gear: 'D', limitKmh: 50 }
  assert.deepEqual(plateRows(say({ driving, clock: '22:00' })), [])
  const full = say({ prompt: 'Enter vehicle', captions: ['a horn'], mic: 'live' })
  assert.deepEqual(plateRows({ ...full, driving, clock: '22:00' }), plateRows(full))
})

test('the safety form stands alone while it shows, whatever else there is to say, every line of it strong and whole; only an open microphone is said under it', () => {
  const all = say({
    safety: HEADSET_NOTICE_SHORT, ask: { title: 'City action', body: 'May it?' }, notices: [{ title: 'Ping', body: 'here' }], prompt: 'Enter vehicle',
    captions: ['a horn'], mic: 'live', breakDue: true,
  })
  const form = HEADSET_NOTICE_SHORT.map((text) => ({ kind: 'safety', text, strong: true }))
  assert.deepEqual(plateRows({ ...all, mic: 'off' }), form)
  // A session begins under it, and a wearer who is heard must not learn so only when it has gone.
  for (const mic of ['live', 'muted'] as const) assert.deepEqual(plateRows({ ...all, mic }), [...form, { kind: 'status', text: `Microphone ${mic}`, strong: false }])
  // The lines are written to the plate's own width, so that each stays one line.
  for (const line of HEADSET_NOTICE_SHORT) assert.ok(line.length <= PLATE.lineChars, line)
  // A blank line of it is dropped; one with no words left is no warning, and what stands behind it shows again.
  assert.deepEqual(texts(plateRows({ ...all, safety: ['', 'Sit down.', ' '] })), ['safety! Sit down.', 'status Microphone live'])
  for (const none of [[], ['', ' \n']]) assert.deepEqual(plateRows({ ...all, safety: none }), plateRows({ ...all, safety: null }))
  const thirty = Array.from({ length: 30 }, (_, i) => `line ${i}`)
  assert.equal(plateRows(say({ safety: thirty })).length, PLATE.rows)
  assert.deepEqual(texts(plateRows(say({ safety: thirty, mic: 'live' }))).slice(-2), [`safety! line ${PLATE.rows - 2}`, 'status Microphone live'])
  // A long line of a warning is not cut where a title would be.
  const long = 'Take the headset off and sit down '.repeat(4).trim()
  assert.equal(plateRows(say({ safety: [long] }))[0].text, long)
})

test('every combination of things to say: the design\'s order, at most eight rows, and the last captions are what gives way', () => {
  let seen = 0
  const spoken = ['one', 'two', 'three', 'four', 'five']
  for (const ask of [null, { title: 'City action', body: 'Vance asks to set the clock' }]) {
    for (const notices of [[], [{ title: 'Ping', body: 'by the harbour' }]]) {
      for (const prompt of [null, 'Enter vehicle']) {
        for (let heard = 0; heard <= spoken.length; heard++) {
          for (const mic of ['live', 'muted', 'off'] as const) {
            for (const breakDue of [false, true]) {
              const rows = plateRows(say({ ask, notices, prompt, captions: spoken.slice(0, heard), mic, breakDue }))
              const status = [...(mic === 'off' ? [] : [`status Microphone ${mic}`]), ...(breakDue ? ['status Time for a break'] : [])]
              const rest = [
                ...(ask ? ['ask! City action', 'ask Vance asks to set the clock'] : []),
                ...(notices.length > 0 ? ['notice! Ping', 'notice by the harbour'] : []),
                ...(prompt ? ['prompt Enter vehicle'] : []),
                ...spoken.slice(0, Math.min(heard, 3)).map((c) => `caption ${c}`),
              ]
              assert.deepEqual(texts(rows), [...rest.slice(0, 8 - status.length), ...status])
              // What a press does or a question asks is never cut to make room.
              for (const kind of ['ask', 'notice', 'prompt', 'status']) {
                assert.equal(rows.filter((r) => r.kind === kind).length, [...rest, ...status].filter((t) => t.startsWith(kind)).length)
              }
              seen++
            }
          }
        }
      }
    }
  }
  assert.equal(seen, 2 * 2 * 2 * 6 * 3 * 2)
})

test('of the notices the newest that says anything shows, with whatever it has of a title and a body', () => {
  const [old, late] = [{ title: 'Old', body: 'first' }, { title: 'Late', body: 'second' }]
  assert.deepEqual(texts(plateRows(say({ notices: [old, late] }))), ['notice! Late', 'notice second'])
  assert.deepEqual(texts(plateRows(say({ notices: [old, late, { title: ' ', body: '\n' }] }))), ['notice! Late', 'notice second'])
  assert.deepEqual(texts(plateRows(say({ notices: [old, { title: 'Mode', body: '' }] }))), ['notice! Mode'])
  assert.deepEqual(texts(plateRows(say({ notices: [old, { title: '', body: 'AR on' }] }))), ['notice AR on'])
  assert.deepEqual(texts(plateRows(say({ ask: { title: 'City action', body: '' }, notices: [old] }))), ['ask! City action', 'notice! Old', 'notice first'])
  const notices = Object.freeze([Object.freeze({ ...old }), Object.freeze({ ...late })])
  assert.doesNotThrow(() => plateRows(Object.freeze(say({ notices }))), 'nothing handed in is written to')
})

test('the microphone: a row while it is live and one while it is muted, none when there is none; the break has its own', () => {
  assert.deepEqual(plateRows(say({ mic: 'live' })), [{ kind: 'status', text: 'Microphone live', strong: false }])
  assert.deepEqual(plateRows(say({ mic: 'muted' })), [{ kind: 'status', text: 'Microphone muted', strong: false }])
  assert.deepEqual(plateRows(say({ mic: 'off' })), [])
  assert.deepEqual(plateRows(say({ breakDue: true })), [{ kind: 'status', text: 'Time for a break', strong: false }])
  assert.deepEqual(texts(plateRows(say({ mic: 'live', breakDue: true }))), ['status Microphone live', 'status Time for a break'])
})

// ---------------------------------------------------------------------------------------------------------------------
// Any text as one line

test('any text comes out as one clean line: breaks, tabs, hidden marks and broken characters', () => {
  for (const [raw, want] of [
    ['  Enter \r\n\t vehicle  ', 'Enter vehicle'],
    ['a\u2028b\u2029c\u0085d\u00a0e\u3000f\u2009g', 'a b c d e f g'],
    ['a \u200b b', 'a b'],
    // A name that turns the line round: what follows it (the distance) must not be read backwards.
    ['\u202eecnaV\u202c \u20665\u2069 m', 'ecnaV 5 m'],
    ['one\u0000two\u0007\u001b[31m', 'onetwo[31m'],
    ['bro\ud83dken \udc4b', 'broken'],
    ['\ufeffsoft\u00adhyphen\ufffc', 'softhyphen'],
    ['Z\u0301\u0302\u0303\u0304\u0305\u0306\u0307algo', 'Z\u0301\u0302\u0303\u0304algo'],
    // What draws nothing must not use up the room of the words after it: tags, a run of joiners, rarer codes.
    [`A${'\u{e0061}'.repeat(100)} opens the door`, 'A opens the door'],
    [`Enter ${'\u200d\u200c'.repeat(40)} vehicle`, 'Enter \u200d\u200c vehicle'],
    [`Enter ${'\u200d\ufe0f'.repeat(40)} vehicle`, 'Enter \u200d\ufe0f vehicle'],
    ['a\u034fb\ufff0c\u{1ffff}d\u17b4e', 'abcde'],
    // Kept as they are: other scripts, with their joiners and a name's own form of a character, and an emoji made of several.
    ['\u0634\u0627\u0631\u0639 \u0627\u0644\u0645\u064a\u0646\u0627\u0621', '\u0634\u0627\u0631\u0639 \u0627\u0644\u0645\u064a\u0646\u0627\u0621'],
    ['\u05e9\u05dc\u05d5\u05dd', '\u05e9\u05dc\u05d5\u05dd'],
    ['\u0645\u06cc\u200c\u0631\u0648\u062f', '\u0645\u06cc\u200c\u0631\u0648\u062f'],
    ['\u6e2f\u3078', '\u6e2f\u3078'], ['\u845b\u{e0100}\u57ce', '\u845b\u{e0100}\u57ce'],
    ['hi \u{1f469}\u200d\u{1f680}\u{1f1ef}\u{1f1f5}', 'hi \u{1f469}\u200d\u{1f680}\u{1f1ef}\u{1f1f5}'],
    ['I \u2764\ufe0f it \u2764\ufe0f\u200d\u{1f525}', 'I \u2764\ufe0f it \u2764\ufe0f\u200d\u{1f525}'],
  ] as const) assert.equal(asPrompt(raw), want, JSON.stringify(raw))
})

test('of a very long text only the beginning is read, and where there is more the row says so', () => {
  // A question padded with blanks must not look as if it ended where they begin: what is allowed is all of it.
  for (const pad of ['\n'.repeat(2000), ' '.repeat(9000), '\u200b'.repeat(3000)]) {
    const asked = plateRows(say({ ask: { title: 'City action', body: `Vance asks to set the clock${pad} and to park every car` } }))
    assert.deepEqual(texts(asked), ['ask! City action', 'ask Vance asks to set the clock\u2026'])
    assert.equal(asPrompt(`${pad}Enter vehicle`), '\u2026', 'words there are, though none was read')
  }
  for (const blanks of ['\n'.repeat(5000), ' \t\u3000'.repeat(3000)]) {
    assert.equal(asPrompt(`Enter vehicle${blanks}`), 'Enter vehicle', 'blanks at the end are nothing more')
    assert.equal(asPrompt(blanks), '')
  }
  const long = 'the car on the corner '.repeat(500)
  assert.ok(long.length > 10000)
  assert.equal(asBody(long), asBody(long.slice(0, 1000)))
})

test('a text too long is cut between two words, inside one only when that word alone is longer than the limit', () => {
  const n = PLATE.noticeChars
  const words = 'the car on the corner waits for a driver '.repeat(6).trim()
  const kept = asBody(words)
  assert.ok(kept.length <= n && kept.length > n - 10, `${kept.length}`)
  assert.ok(kept.endsWith('\u2026') && words.startsWith(kept.slice(0, -1)))
  assert.equal(words[kept.length - 1], ' ', 'the next character of the text is the space after a whole word')
  assert.equal(asBody('x'.repeat(n)), 'x'.repeat(n), 'exactly the limit is not too long')
  assert.equal(asBody('x'.repeat(n + 1)), `${'x'.repeat(n - 1)}\u2026`)
  // A word of just the limit goes over whole; one longer than it is broken where it stands.
  assert.equal(asBody(`To ${'x'.repeat(n)} now`), 'To\u2026')
  assert.equal(asBody(`To ${'x'.repeat(n + 1)} now`), `To ${'x'.repeat(n - 4)}\u2026`)
  // No punctuation hangs before the ellipsis, one mark of it or a row.
  const then = (end: string) => asBody(`${'x'.repeat(n - 8)}${end} ${'y'.repeat(20)}`)
  for (const end of [',', '.', ':', ';', ' (', ' -', ' \u00b7', '...', '. [']) assert.equal(then(end), `${'x'.repeat(n - 8)}\u2026`, end)
  assert.equal(then('?'), `${'x'.repeat(n - 8)}?\u2026`, 'a question mark says something, and stays')
  // Emoji are cut between two of them, and the joined ones stay whole.
  const crew = '\u{1f469}\u200d\u{1f680}'
  assert.equal(asPrompt(crew.repeat(20)), `${crew.repeat(9)}\u2026`)
  assert.equal(asPrompt(`${'x'.repeat(PLATE.lineChars - 2)}\u{1f600}\u{1f600}`), `${'x'.repeat(PLATE.lineChars - 2)}\u2026`)
})

test('any text at all: bounded, one line, a true beginning of what was said, and no character split', () => {
  const rnd = seeded(41)
  const bits = [
    'a', 'word', 'harbour', 'x'.repeat(60), 'y'.repeat(130), ' ', ' ', ' ', '  ', '\n', '\t', '\r\n', ', ', '. ', '-', '\u{1f600}', '\u{1f469}\u200d\u{1f469}\u200d\u{1f467}',
    '\u{1f1fa}\u{1f1f8}', 'e\u0301', '\u05e9\u05dc\u05d5\u05dd', '\u0645\u0631\u062d\u0628\u0627', '\u6e2f\u53e3\u3078\u884c\u304f', '\ud83d', '\udc4b', '\u202e', '\u200b', '\u0000', '\u0e19\u0e49\u0e33',
  ]
  let compared = 0
  for (let i = 0; i < 6000; i++) {
    const raw = Array.from({ length: 1 + Math.floor(rnd() * 24) }, () => bits[Math.floor(rnd() * bits.length)]).join('')
    // The same text with room for all of it, as a question's body has: what cleaning alone leaves.
    const whole = plateRows(say({ ask: { title: 'T', body: raw } }))[1]?.text ?? ''
    for (const [text, most] of [[asPrompt(raw), PLATE.lineChars], [asBody(raw), PLATE.noticeChars], [whole, PLATE.wholeChars]] as const) {
      const at = JSON.stringify(raw)
      assert.ok(text.length <= most, at)
      assert.ok(!/[\p{Cc}\p{Cs}\u2028\u2029]| {2}|^ | $/u.test(text), at)
      assert.equal(text === '', whole === '', at)
      // Cleaned once is clean, and cut once is cut.
      if (most === PLATE.noticeChars) assert.equal(asBody(text), text, at)
      // A question's body can be too long as well, and is then nothing to compare with.
      if (whole.endsWith('\u2026')) continue
      if (whole.length <= most) { assert.equal(text, whole, at); continue }
      compared++
      assert.ok(text.endsWith('\u2026'), at)
      const kept = text.slice(0, -1)
      assert.ok(whole.startsWith(kept), at)
      const all = graphemes(whole), some = graphemes(kept)
      assert.deepEqual(some, all.slice(0, some.length), `${at}: a character was split`)
      const rest = whole.slice(kept.length).replace(/^[.,-]+/, '')
      if (kept !== '' && !rest.startsWith(' ')) {
        const word = whole.slice(whole.lastIndexOf(' ', kept.length - 1) + 1).split(' ')[0]
        assert.ok(word.length >= most, `${at}: a word of ${word.length} was cut`)
      }
    }
  }
  assert.ok(compared > 1000, `${compared} cut texts were compared`)
})

test('plateKey is another whenever the rows are, and the same for the same rows and for what is not drawn', () => {
  const row = (kind: PlateRow['kind'], text: string, strong = false): PlateRow => ({ kind, text, strong })
  const lists: PlateRow[][] = [
    [], [row('prompt', 'a')], [row('prompt', 'a', true)], [row('caption', 'a')], [row('prompt', 'a'), row('prompt', 'b')], [row('prompt', 'b'), row('prompt', 'a')],
    [row('prompt', 'a b')], [row('prompt', 'a"],["prompt",false,"b')], [row('prompt', 'a\\')], [row('prompt', 'A')], [row('status', 'Microphone live')], [row('status', 'Microphone muted')],
  ]
  assert.equal(new Set(lists.map(plateKey)).size, lists.length)
  for (const rows of lists) assert.equal(plateKey(rows.map((r) => ({ ...r }))), plateKey(rows))
  // What is not drawn does not change it: a new input with the same words, another speed.
  const input = say({ prompt: 'Enter vehicle', mic: 'live', driving: { kmh: 10, gear: 'D', limitKmh: 40 } })
  assert.equal(plateKey(plateRows(input)), plateKey(plateRows({ ...input, prompt: ' Enter  vehicle', driving: { kmh: 11, gear: 'D', limitKmh: 40 }, clock: '09:00' })))
})

test('dashText: whole km/h without a sign, the gear, the limit; a speed that is no number is not a zero', () => {
  for (const [kmh, gear, limitKmh, want] of [
    [48, 'D', 50, '48 km/h  D  limit 50'], [47.6, 'D', 40, '48 km/h  D  limit 40'], [-3.2, 'R', 40, '3 km/h  R  limit 40'], [0.4, 'N', 40, '0 km/h  N  limit 40'],
    [-0.4, 'N', 40, '0 km/h  N  limit 40'], [Number.NaN, 'D', 40, '- km/h  D  limit 40'], [Number.POSITIVE_INFINITY, 'D', 40, '- km/h  D  limit 40'],
    [12, 'D', 0, '12 km/h  D'], [12, 'D', 0.3, '12 km/h  D'], [12, 'D', -5, '12 km/h  D'], [12, 'D', Number.NaN, '12 km/h  D'], [12, 'D', Number.POSITIVE_INFINITY, '12 km/h  D'], [12, ' \n', 40, '12 km/h  limit 40'],
  ] as const) assert.equal(dashText({ kmh, gear, limitKmh }), want)
})

// ---------------------------------------------------------------------------------------------------------------------
// Captions

test('a caption reads exactly as the page\'s own strip words it, for every kind of sound and from every side', () => {
  const kinds: readonly SoundKind[] = ['engine', 'tyres', 'murmur', 'walk-signal', 'cue', 'speech', 'cabin', 'peer', 'ping', 'chime']
  const arrows = new Set<string>()
  let checked = 0
  for (let hour = 0; hour < 24; hour++) {
    for (const kind of kinds) {
      const track = new CaptionTrack(), listener = { x: 40, z: -7, yaw: (hour / 24) * TAU }
      const placeless = kind === 'cabin' || kind === 'chime'
      track.push({
        kind, phase: 'start', source: 3, x: placeless ? Number.NaN : 52, z: placeless ? Number.NaN : 9, t: 1, agent: 3, label: 'Vance', text: 'over here',
        detail: kind === 'chime' ? 'success' : kind === 'walk-signal' ? 'ns' : 'busy',
      }, listener)
      for (const line of track.lines(1.1, listener)) {
        assert.equal(captionText(line), pageCaption(line).replace(/\s+/g, ' '))
        arrows.add(line.arrow)
        // It passes the plate's own row unchanged.
        assert.deepEqual(plateRows(say({ captions: [captionText(line)] })), [{ kind: 'caption', text: captionText(line), strong: false }])
        checked++
      }
    }
  }
  assert.ok(checked >= 24 * (kinds.length - 1), `${checked} lines`)
  assert.deepEqual([...arrows].sort(), ['', ...ARROWS].sort(), 'every arrow was met, and a sound with no place')
  assert.equal(captionText.length, 1, 'it can be handed to map()')
})

test('a caption too long loses words and never where the sound came from; without a place it is its words alone', () => {
  const said: CaptionLineLike = { text: `Vance: ${'meet me at the workshop '.repeat(12)}`, arrow: '\u2196', word: 'ahead left', metres: 12 }
  const line = captionText(said)
  assert.ok(line.length <= PLATE.captionChars && line.length > PLATE.captionChars - 12, `${line.length}`)
  assert.match(line, /^\u2196 Vance: meet me at the workshop meet .*\u2026 \u00b7 ahead left, 12 m$/)
  assert.equal(plateRows(say({ captions: [line] }))[0].text, line)
  assert.equal(captionText({ text: 'a\nhorn\t ', arrow: '\u2190', word: 'left', metres: 5 }), '\u2190 a horn \u00b7 left, 5 m')
  for (const metres of BROKEN) assert.equal(captionText({ text: 'Doors locked', arrow: '\u2190', word: 'left', metres }), 'Doors locked')
  assert.equal(captionText({ text: 'Doors locked', arrow: '', word: '', metres: 3 }), 'Doors locked')
  assert.equal(captionText({ text: ' \n', arrow: '\u2190', word: 'left', metres: 5 }), '', 'no words, no caption: it makes no row')
})

// ---------------------------------------------------------------------------------------------------------------------
// Lines

test('plateLines breaks a row where the drawer\'s measure says, between words, and says so when it stops early', () => {
  const ten = (s: string) => s.length <= 10
  assert.deepEqual(plateLines('Enter vehicle now', ten, 4), ['Enter', 'vehicle', 'now'])
  assert.deepEqual(plateLines('a b c d e f', ten, 4), ['a b c d e', 'f'])
  assert.deepEqual(plateLines('', ten, 4), [])
  assert.deepEqual(plateLines('48 km/h  D  limit 50', () => true, 1), ['48 km/h  D  limit 50'], 'the gaps of the dash stay')
  assert.deepEqual(plateLines('one two three four', ten, 1), ['one two\u2026'])
  assert.deepEqual(plateLines('one twothr four', ten, 1), ['one\u2026'], 'a word that leaves the ellipsis no room goes whole')
  assert.deepEqual(plateLines('abcdefghijklmno pq', ten, 4), ['abcdefghij', 'klmno pq'])
  assert.deepEqual(plateLines('abcdefghijklmno', ten, 1), ['abcdefghi\u2026'])
  assert.deepEqual(plateLines('a b', ten, 0), [])
  // A plate too narrow for anything still ends, a whole character to a line.
  assert.deepEqual(plateLines('\u{1f600}\u{1f469}\u200d\u{1f680}', () => false, 9), ['\u{1f600}', '\u{1f469}\u200d\u{1f680}'])
  const rnd = seeded(7)
  for (let i = 0; i < 500; i++) {
    const text = Array.from({ length: 1 + Math.floor(rnd() * 12) }, () => 'abcdefghij'.slice(0, 1 + Math.floor(rnd() * 10))).join(' ')
    const lines = plateLines(text, ten, 99)
    assert.equal(lines.join(' '), text)
    assert.ok(lines.every(ten))
    // As many words on each line as fit: the next one's first word would not have.
    for (let k = 1; k < lines.length; k++) assert.ok(!ten(`${lines[k - 1]} ${lines[k].split(' ')[0]}`))
    const cut = plateLines(text, ten, 2)
    assert.ok(cut.length <= 2 && cut.every(ten))
    if (lines.length > 2) assert.ok(cut[1].endsWith('\u2026') && lines[1].startsWith(cut[1].slice(0, -1)))
    else assert.deepEqual(cut, lines)
  }
})

// ---------------------------------------------------------------------------------------------------------------------
// The place

const AHEAD = PLATE_PLACE.distance * Math.cos(PLATE_PLACE.dropRad)
const DROP = PLATE_PLACE.distance * Math.sin(PLATE_PLACE.dropRad)
const head = (x = 0, y = 1.7, z = 0, yaw = 0): PlatePose => ({ x, y, z, yaw })
const someHead = (rnd: Rnd): PlatePose => head(between(rnd, -400, 400), between(rnd, -2, 30), between(rnd, -400, 400), between(rnd, -20, 20))
const copy = (p: PlatePose): PlatePose => ({ ...p })

/** Where three puts a plate hung in front of a head: a child so far ahead and down of an object that is the head. */
function hung(h: PlatePose): { at: Vector3; facing: Vector3 } {
  const o = new Object3D(), plate = new Object3D()
  o.position.set(h.x, h.y, h.z)
  o.rotation.y = h.yaw
  plate.position.set(0, -DROP, -AHEAD)
  o.add(plate)
  o.updateMatrixWorld(true)
  return { at: plate.getWorldPosition(new Vector3()), facing: new Vector3(0, 0, 1).applyQuaternion(plate.getWorldQuaternion(new Quaternion())) }
}

/** The plate is exactly where it belongs for this head: placed as three places it, and its front (+z) turned to them. */
function inPlace(p: PlatePose, h: PlatePose, eps = 1e-9): void {
  const { at, facing } = hung(h)
  near(p.x, at.x, eps, 'x'); near(p.y, at.y, eps, 'y'); near(p.z, at.z, eps, 'z')
  near(Math.sin(p.yaw), facing.x, eps, 'facing x'); near(Math.cos(p.yaw), facing.z, eps, 'facing z')
  assert.ok(p.yaw >= -Math.PI && p.yaw < Math.PI, `yaw ${p.yaw}`)
}

/** How far the plate is out of place for a head: round them, in distance, in height, and in its own facing. */
function out(p: PlatePose, h: PlatePose): { turn: number; far: number; high: number; skew: number } {
  const bearing = Math.atan2(h.x - p.x, h.z - p.z)
  return { turn: wrap(bearing - h.yaw), far: Math.hypot(h.x - p.x, h.z - p.z) - AHEAD, high: p.y - h.y + DROP, skew: wrap(p.yaw - bearing) }
}

test('the first pose places the plate at once: 1.6 m from the eye, 17 degrees down, facing the head, as three and head.ts have it', () => {
  const rnd = seeded(3)
  for (let i = 0; i < 300; i++) {
    const h = someHead(rnd), follow = new PlateFollow()
    const p = i % 2 ? follow.update(h, 1 / 72, i % 3 === 0) : follow.snap(h)
    assert.equal(p, follow.pose, 'always the same object')
    inPlace(p, h)
    near(Math.hypot(p.x - h.x, p.y - h.y, p.z - h.z), PLATE_PLACE.distance, 1e-9, 'distance')
    // The ray of a head that looks 17 degrees down goes through the plate's middle.
    const ray: AimRay = aimRay({ ...h, pitch: -PLATE_PLACE.dropRad }, { ox: 0, oy: 0, oz: 0, dx: 0, dy: 0, dz: 0 })
    near(ray.ox + ray.dx * PLATE_PLACE.distance, p.x, 1e-9); near(ray.oy + ray.dy * PLATE_PLACE.distance, p.y, 1e-9); near(ray.oz + ray.dz * PLATE_PLACE.distance, p.z, 1e-9)
  }
  // At yaw 0 it stands down -z and its front looks back along +z.
  const p = new PlateFollow().snap(head())
  near(p.x, 0, 1e-12); near(p.z, -AHEAD, 1e-12); assert.equal(p.yaw, 0)
})

test('inside the dead zone it stands exactly still: not one digit moves, however long the head looks about', () => {
  const rnd = seeded(11)
  for (let i = 0; i < 40; i++) {
    const h = someHead(rnd), follow = new PlateFollow(), was = copy(follow.snap(h))
    for (let k = 0; k < 400; k++) {
      const a = between(rnd, 0, TAU), r = between(rnd, 0, 0.2)
      follow.update(head(h.x + Math.sin(a) * r, h.y + between(rnd, -0.3, 0.3), h.z + Math.cos(a) * r, h.yaw + between(rnd, -20, 20) * DEG + TAU * Math.floor(between(rnd, -2, 3))), 1 / 72, k % 2 === 0)
      assert.deepEqual(follow.pose, was)
    }
  }
})

test('it leaves at the limits and not before: 30 degrees of turn away from it, 0.6 m of movement, 0.3 m up or down', () => {
  for (const yaw of [0, 1.2, Math.PI, -Math.PI, 3 * Math.PI + 0.1, -40]) {
    const h = head(200, 1.7, -300, yaw)
    const moves = (next: PlatePose) => {
      const follow = new PlateFollow(), was = copy(follow.snap(h))
      follow.update(next, 1 / 72, false)
      return follow.pose.x !== was.x || follow.pose.y !== was.y || follow.pose.z !== was.z || follow.pose.yaw !== was.yaw
    }
    for (const way of [-1, 1]) {
      assert.equal(moves({ ...h, yaw: yaw + way * PLATE_PLACE.reaimRad }), false, `a turn of just the limit, from ${yaw}`)
      assert.equal(moves({ ...h, yaw: yaw + way * 30.01 * DEG }), true, `a hair more, from ${yaw}`)
      assert.equal(moves({ ...h, y: h.y + way * 0.299 }), false)
      assert.equal(moves({ ...h, y: h.y + way * 0.301 }), true)
    }
    // A step straight back.
    assert.equal(moves({ ...h, x: h.x + Math.sin(yaw) * 0.599, z: h.z + Math.cos(yaw) * 0.599 }), false)
    assert.equal(moves({ ...h, x: h.x + Math.sin(yaw) * 0.601, z: h.z + Math.cos(yaw) * 0.601 }), true)
    // A step aside turns the plate away from where the wearer looks, and then less of a turn is needed.
    assert.equal(moves({ ...h, x: h.x + Math.cos(yaw) * 0.5, z: h.z - Math.sin(yaw) * 0.5, yaw: yaw - 11 * DEG }), false)
    assert.equal(moves({ ...h, x: h.x + Math.cos(yaw) * 0.5, z: h.z - Math.sin(yaw) * 0.5, yaw: yaw - 13 * DEG }), true)
  }
})

test('a wearer who sits down or stands up has the plate below their eye again, and not over the street or at their feet', () => {
  for (const [from, to] of [[1.65, 1.2], [1.2, 1.65], [1.7, 1.3], [1.3, 1.7], [1.8, 0.9]]) {
    for (const calm of [false, true]) {
      const follow = new PlateFollow()
      follow.snap(head(2, from, 3, 0.5))
      // About a second to sit down, and then they stay there.
      for (let i = 1; i <= 72 * 5; i++) follow.update(head(2, from + (to - from) * Math.min(1, i / 72), 3, 0.5), 1 / 72, calm)
      const below = Math.atan((to - follow.pose.y) / AHEAD) / DEG, at = `${from} m to ${to} m, calm ${calm}: ${below} degrees below the eye`
      // The glide goes all the way to where it belongs; calm mode's one jump may come before they are quite down.
      if (calm) assert.ok(below > 6 && below < 27, at)
      else assert.ok(Math.abs(below - 17) < 1.5, at)
    }
  }
})

test('past the dead zone it converges for any time step, each part of what is left shrinking and never changing side', () => {
  const rnd = seeded(23)
  for (const dt of [1e-4, 1 / 120, 1 / 72, 0.05, 0.5, 3, 10, 1e9, Number.POSITIVE_INFINITY]) {
    for (let i = 0; i < 30; i++) {
      const from = someHead(rnd), follow = new PlateFollow()
      follow.snap(from)
      const to = head(from.x + between(rnd, -0.5, 0.5), from.y + between(rnd, -0.5, 0.5), from.z + between(rnd, -0.5, 0.5), from.yaw + (rnd() < 0.5 ? -1 : 1) * between(rnd, 55, 150) * DEG)
      let was = out(follow.pose, to), steps = 0
      for (; steps < 60 / Math.min(dt, 60); steps++) {
        const p = follow.update(to, dt, false), now = out(p, to)
        for (const part of ['turn', 'far', 'high', 'skew'] as const) {
          assert.ok(Math.abs(now[part]) <= Math.abs(was[part]) + 1e-9, `${part} grew from ${was[part]} to ${now[part]} at dt ${dt}`)
          assert.ok(now[part] * was[part] >= -1e-9, `${part} went past its place at dt ${dt}`)
        }
        was = now
        // One step a frame of 10 s and more lands it; at 0.1 ms it is only on its way.
        if (dt === 1e-4 && steps > 200) break
      }
      if (dt === 1e-4) assert.ok(Math.abs(was.turn) > 40 * DEG)
      else inPlace(follow.pose, to)
      if (dt >= 10) { const once = new PlateFollow(); once.snap(from); inPlace(once.update(to, dt, false), to) }
    }
  }
})

test('no time moves nothing: 0, a negative step and one that is no number leave it where it is, and the glide goes on after', () => {
  const follow = new PlateFollow(), was = copy(follow.snap(head()))
  for (const dt of [0, -0, -1, Number.NaN, Number.NEGATIVE_INFINITY]) assert.deepEqual(copy(follow.update(head(0, 1.7, 0, 2), dt, false)), was, `dt ${dt}`)
  follow.update(head(0, 1.7, 0, 2), 10, false)
  inPlace(follow.pose, head(0, 1.7, 0, 2))
})

test('the glide is the same at any frame rate: after one time constant a turn has 1/e of its way left', () => {
  const to = head(0.3, 1.5, -0.2, 100 * DEG), total = PLATE_PLACE.easeS
  const start = new PlateFollow(), first = out(start.snap(head()), to)
  for (const steps of [1, 2, 7, 25, 42, 400]) {
    const follow = new PlateFollow()
    follow.snap(head())
    for (let i = 0; i < steps; i++) follow.update(to, total / steps, false)
    const left = out(follow.pose, to)
    for (const part of ['turn', 'far', 'high', 'skew'] as const) near(left[part], first[part] / Math.E, 1e-9, `${part} in ${steps} steps`)
  }
})

test('across plus and minus pi, and with a yaw many turns round, it goes the short way and its own yaw stays wrapped', () => {
  for (const [from, by] of [[175, 40], [-175, -40], [179.9, 31], [-179.9, -31], [180, 90], [-180, -90], [170, 179], [900, 35], [-900, -35]]) {
    for (const turns of [-3, 0, 5]) {
      const follow = new PlateFollow(), to = head(3, 1.7, 4, (from + by) * DEG + turns * TAU)
      follow.snap(head(3, 1.7, 4, from * DEG))
      for (let i = 0; i < 400; i++) {
        const p = follow.update(to, 1 / 72, false), left = out(p, to)
        assert.ok(Math.abs(left.turn) <= Math.abs(by) * DEG + 1e-9 && left.turn * by <= 1e-9, `${left.turn / DEG} degrees left of ${by}`)
        near(left.skew, 0, 1e-9, 'it faces the head all the way')
        assert.ok(p.yaw >= -Math.PI && p.yaw < Math.PI)
      }
      inPlace(follow.pose, to)
    }
  }
})

test('a wearer who turns about is walked round, not through: at no moment is the plate nearer than 0.9 m or shown from behind', () => {
  const rnd = seeded(31)
  for (let i = 0; i < 60; i++) {
    const from = someHead(rnd), follow = new PlateFollow()
    follow.snap(from)
    const to = head(from.x + between(rnd, -0.4, 0.4), from.y, from.z + between(rnd, -0.4, 0.4), from.yaw + between(rnd, 170, 190) * DEG)
    for (let k = 0; k < 300; k++) {
      const left = out(follow.update(to, 1 / 72, false), to)
      assert.ok(AHEAD + left.far > 0.9, `${AHEAD + left.far} m away`)
      assert.ok(Math.abs(left.skew) < 40 * DEG, `it is seen ${left.skew / DEG} degrees from the side`)
    }
    inPlace(follow.pose, to)
  }
})

test('however fast the wearer goes, and wherever they are put, the plate is never nearer than 0.9 m, and stands again after', () => {
  for (const speed of [0.5, 1.4, 2.8, 5.2, 30]) {
    const follow = new PlateFollow()
    follow.snap(head())
    let h = head()
    for (let i = 1; i <= 72 * 6; i++) {
      // Towards the plate all the way, which is the worst of it.
      h = head(0, 1.7, (-speed * i) / 72)
      const left = out(follow.update(h, 1 / 72, false), h)
      assert.ok(AHEAD + left.far > 0.9, `${AHEAD + left.far} m away at ${speed} m/s`)
      near(left.turn, 0, 1e-9); near(left.high, 0, 1e-9)
    }
    for (let i = 0; i < 72 * 6; i++) follow.update(h, 1 / 72, false)
    near(out(follow.pose, h).far, 0, LANDED, 'back at its distance')
  }
  // Put somewhere else in one frame (a teleport nobody told it of).
  const follow = new PlateFollow(), there = head(300, 9, -80, -2)
  follow.snap(head())
  const left = out(follow.update(there, 1 / 72, false), there)
  assert.ok(Math.abs(left.far) <= PLATE_PLACE.reaimMetres && Math.abs(left.high) <= PLATE_PLACE.reaimMetres)
  for (let i = 0; i < 400; i++) follow.update(there, 1 / 72, false)
  inPlace(follow.pose, there)
})

/** Within this of its place the plate has landed: xrPlate.ts gives up the chase inside it. */
const LANDED = 0.04

test('once it has come round it rests, though the head sways: it is not fixed to the head after all', () => {
  const follow = new PlateFollow()
  follow.snap(head())
  const sway = (t: number) => head(0.02 * Math.sin(t * 2.1), 1.7 + 0.01 * Math.sin(t * 3.3), 0.02 * Math.cos(t * 1.7), 1.2 + 2 * DEG * Math.sin(t * 1.3))
  let t = 0
  for (; t < 5; t += 1 / 72) follow.update(sway(t), 1 / 72, false)
  const was = copy(follow.pose), left = out(was, head(0, 1.7, 0, 1.2))
  assert.ok(Math.abs(left.turn) < 5 * DEG && Math.abs(left.far) < 0.08, 'it stands in front of the wearer')
  for (; t < 60; t += 1 / 72) assert.deepEqual(follow.update(sway(t), 1 / 72, false), was)
})

test('a head that keeps turning always has the plate within reach of its eyes, and it stands between its moves', () => {
  for (const speed of [4, 20, 45]) {
    const follow = new PlateFollow()
    follow.snap(head())
    let stood = 0, moved = 0, worst = 0
    for (let i = 1; i <= 72 * 60; i++) {
      const h = head(0, 1.7, 0, (speed * DEG * i) / 72), was = copy(follow.pose)
      const p = follow.update(h, 1 / 72, false)
      if (p.x === was.x && p.z === was.z) stood++; else moved++
      worst = Math.max(worst, Math.abs(out(p, h).turn) / DEG)
    }
    assert.ok(worst < 31, `${worst} degrees off at ${speed} degrees a second`)
    assert.ok(moved > 0)
    if (speed === 4) assert.ok(stood > moved, `stood ${stood} frames, moved ${moved}`)
  }
})

test('a pose that is not finite is ignored, in every field: the plate stays, and is never broken by it', () => {
  const follow = new PlateFollow(), at = head(1, 1.7, 2, 0.4)
  for (const bad of BROKEN) for (const field of ['x', 'y', 'z', 'yaw'] as const) {
    assert.deepEqual(copy(follow.update({ ...at, [field]: bad }, 0.1, false)), { x: 0, y: 0, z: 0, yaw: 0 }, 'before any pose')
    assert.deepEqual(copy(follow.snap({ ...at, [field]: bad })), { x: 0, y: 0, z: 0, yaw: 0 })
  }
  inPlace(follow.update(at, 0.1, false), at)
  const to = { ...at, yaw: 2 }
  for (let i = 0; i < 20; i++) follow.update(to, 1 / 72, false)
  const was = copy(follow.pose)
  for (const bad of BROKEN) for (const field of ['x', 'y', 'z', 'yaw'] as const) for (const calm of [false, true]) {
    assert.deepEqual(copy(follow.update({ ...to, [field]: bad }, 1, calm)), was)
    assert.deepEqual(copy(follow.snap({ ...to, [field]: bad })), was)
  }
  for (let i = 0; i < 400; i++) follow.update(to, 1 / 72, false)
  inPlace(follow.pose, to)
})

test('calm mode never glides: the plate is where it was or exactly at its new place, and jumps at most twice in any second', () => {
  const rnd = seeded(47)
  const follow = new PlateFollow()
  let h = head(), was = copy(follow.snap(h)), placedFor = h, now = 0
  const jumps: number[] = []
  // The first jump needs no time at all, and is the whole way.
  h = head(0, 1.7, 0, 1); inPlace(follow.update(h, 0, true), h); was = copy(follow.pose); placedFor = h
  now += 1; follow.update(h, 1, true)
  // A wearer who keeps looking about, as quickly as they like.
  for (let i = 0; i < 6000; i++) {
    const dt = between(rnd, 0.004, 0.03)
    now += dt
    if (rnd() < 0.1) h = head(between(rnd, -2, 2), 1.7, between(rnd, -2, 2), between(rnd, -Math.PI, Math.PI))
    const may = rnd() < 0.8, p = follow.update(h, dt, true, may), moved = p.x !== was.x || p.y !== was.y || p.z !== was.z || p.yaw !== was.yaw
    assert.equal(follow.jumped, moved, 'it says when it has')
    if (moved) { assert.ok(may, 'and waits where it may not'); jumps.push(now); placedFor = h; was = copy(p) }
    inPlace(p, placedFor)
  }
  assert.ok(jumps.length > 50, `${jumps.length} jumps`)
  follow.update(head(0, 1.7, 0, 1), 1, true)
  follow.update(head(0, 1.7, 0, -1), 1, true)
  assert.equal(follow.jumped, true)
  follow.snap(head())
  assert.equal(follow.jumped, false, 'put there, not jumped')
  for (let i = 2; i < jumps.length; i++) assert.ok(jumps[i] - jumps[i - 2] >= 1 - 1e-9, 'a third jump inside a second')
  // Asked for in the middle of a glide, it ends the glide at once.
  const late = new PlateFollow(), to = head(0, 1.7, 0, 2)
  late.snap(head())
  for (let i = 0; i < 10; i++) late.update(to, 1 / 72, false)
  inPlace(late.update(to, 1 / 72, true), to)
})

test('snap puts it in front of the head at once, from any state, and it stands there', () => {
  const follow = new PlateFollow()
  follow.snap(head())
  for (let i = 0; i < 10; i++) follow.update(head(0, 1.7, 0, 2), 1 / 72, false)
  const h = head(5, 1.2, -3, -2.5), was = copy(follow.snap(h))
  inPlace(follow.pose, h)
  for (let i = 0; i < 100; i++) assert.deepEqual(follow.update(h, 1 / 72, false), was)
})

test('at the wheel the plate rides the car: ahead over the bonnet and below the eye, facing the driver, for any heading', () => {
  const { ahead, down } = PLATE_PLACE.wheel, rnd = seeded(5)
  for (let i = 0; i < 200; i++) {
    const eye = { x: between(rnd, -400, 400), y: between(rnd, 1, 4), z: between(rnd, -400, 400) }, heading = between(rnd, -10, 10)
    const pose: PlatePose = { x: 0, y: 0, z: 0, yaw: 0 }
    assert.equal(wheelPose(eye, yawFacing(heading), pose), pose)
    // The car's own way is (sin heading, cos heading): what a head with yawFacing(heading) looks along.
    near(pose.x, eye.x + Math.sin(heading) * ahead, 1e-9); near(pose.y, eye.y - down, 1e-9); near(pose.z, eye.z + Math.cos(heading) * ahead, 1e-9)
    near(Math.sin(pose.yaw) * ahead, eye.x - pose.x, 1e-9, 'it faces the driver'); near(Math.cos(pose.yaw) * ahead, eye.z - pose.z, 1e-9, 'it faces the driver')
    assert.ok(pose.yaw >= -Math.PI && pose.yaw < Math.PI)
    const was = copy(pose)
    for (const bad of BROKEN) {
      for (const broken of [{ ...eye, x: bad }, { ...eye, y: bad }, { ...eye, z: bad }]) assert.deepEqual(wheelPose(broken, 1, pose), was)
      assert.deepEqual(wheelPose(eye, bad, pose), was)
    }
  }
})

// ---------------------------------------------------------------------------------------------------------------------
// Purity

test('xrPlate.ts imports nothing, names no browser global and no clock, and keeps and sends nothing of the wearer', () => {
  const text = readFileSync(new URL('./xrPlate.ts', import.meta.url), 'utf8')
  // The legal memo's rule for files that see the head's pose, comments included.
  assert.doesNotMatch(text, /localStorage|sessionStorage|indexedDB|fetch\(|XMLHttpRequest|WebSocket|sendBeacon|postMessage/)
  const code = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
  assert.ok(code.includes('export class PlateFollow'), 'the code was read')
  assert.doesNotMatch(code, /^\s*import\b|\b(?:require|import)\s*\(|\bfrom\s+['"]/m)
  assert.doesNotMatch(code, /\b(?:document|window|navigator|globalThis|self|performance|Date|setTimeout|setInterval|requestAnimationFrame|console|process|crypto|random)\b/)
})
