// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It pins what the HUD's activity line may show of an answer streaming in (answerTail.ts):
 * only whole words the 14A screen has read with the words before them, never a word it refuses, not even in part or for
 * a moment, and nothing more of an answer once any of it is refused; an ordinary phrase cut at the window's start does
 * not hold the line; and the city's mind (App.tsx) feeds the line through it, not the model's raw pieces.
 * What breaks if it is removed? The line could show the model's raw words again (a refused word among them, for as long
 * as it is among the newest) with no test going red.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { screen } from '../02_Define_The_Rules/conduct.ts'
import { ANSWER_TAIL, answerTail } from './answerTail.ts'

const APP = readFileSync(new URL('../App.tsx', import.meta.url), 'utf8')

/** Every tail a reader shows while `text` arrives in pieces of `sizes` characters, in turn (then the rest at once). */
function tails(text: string, sizes: readonly number[], size = ANSWER_TAIL): string[] {
  const read = answerTail(size)
  const out: string[] = []
  let at = 0
  for (let i = 0; at < text.length; i++) {
    const n = i < sizes.length ? sizes[i] : text.length - at
    out.push(read(text.slice(at, at + n)))
    at += n
  }
  return out
}

/** Pieces of one to seven characters, the same every run. */
function ragged(n: number): number[] {
  let s = 7
  return Array.from({ length: n }, () => {
    s = (s * 1103515245 + 12345) % 2147483648
    return 1 + (s % 7)
  })
}

const ORDINARY = 'The city keeps its lights low after midnight, and the trams run every twelve minutes along the river road. '

test('answerTail: whole words only, the newest of them, from a word\'s start and no longer than the tail', () => {
  const read = answerTail()
  assert.equal(read('Hel'), '', 'no whole word yet')
  assert.equal(read('lo th'), 'Hello ', 'a word is whole once white space follows it')
  assert.equal(read('ere'), 'Hello ', 'the word still arriving waits')
  assert.equal(read(' friend.'), 'Hello there ')
  const text = ORDINARY.repeat(6)
  const shown = tails(text, ragged(400))
  const last = shown[shown.length - 1]
  assert.ok(last.length > 0 && last.length <= ANSWER_TAIL, `at most the tail: ${JSON.stringify(last)}`)
  assert.ok(text.endsWith(last), 'the newest words')
  const at = text.length - last.length
  assert.ok(/\s/.test(text[at - 1]), 'from a word\'s start, never part of one')
  for (const t of shown) assert.ok(t === '' || text.includes(t), 'words the answer has, as it has them')
})

test('answerTail: a word the screen refuses is never shown, whole or in part, and nothing after it is', () => {
  for (const bad of ['fucking', 'idiot', 'bastard']) {
    const text = `${ORDINARY}${ORDINARY}Now listen, you ${bad} and then ${ORDINARY}${ORDINARY}`
    for (const sizes of [ragged(300), Array.from({ length: 600 }, () => 1), [text.length]]) {
      const shown = tails(text, sizes)
      for (const t of shown) {
        assert.ok(!t.includes(bad.slice(0, 4)), `never the word or its start: ${JSON.stringify(t)}`)
        assert.ok(screen(t).admissible, `every tail passes the screen: ${JSON.stringify(t)}`)
      }
      // Once the word is whole and the word after it too (it may have opened an ordinary phrase: "idiot savant"), the
      // answer shows nothing again, though ordinary words follow for long after.
      const settled = text.indexOf(' then ', text.indexOf(bad)) + ' then '.length
      let at = 0
      sizes.forEach((n, i) => {
        if (at >= settled && i < shown.length) assert.equal(shown[i], '', `held from the refusal on (${bad})`)
        at += n
      })
      assert.equal(shown[shown.length - 1], '', 'and at the end')
    }
  }
})

test('answerTail: a phrase the screen refuses is read whole, though it arrives over pieces and spans the tail\'s start', () => {
  const text = `${ORDINARY}so go kill yourself now ${'and the trams run late '.repeat(3)}${ORDINARY}`
  for (const size of [12, 24, ANSWER_TAIL]) {
    for (const t of tails(text, ragged(300), size)) {
      assert.ok(!/\bkill\b/.test(t), `never the refused word: ${JSON.stringify(t)}`)
      assert.ok(screen(t).admissible, JSON.stringify(t))
    }
  }
})

test('answerTail: a word an ordinary phrase may still be opening waits for the next, and shows with it', () => {
  // "heart" may open "heart attack", which the screen lets through ("attack" alone it refuses).
  const read = answerTail()
  let last = ''
  for (const piece of 'She had a heart attack last week and is home again now. '.split(/(?<= )/u)) last = read(piece)
  assert.ok(last.includes('heart attack'), JSON.stringify(last))
  assert.equal(read(ORDINARY).length > 0, true, 'and the answer goes on showing')
})

test('answerTail: an ordinary phrase cut at the window\'s start does not hold the line', () => {
  // "attack" alone reads refused; the words before it say "heart attack". Long ordinary text follows, so the window
  // that reads the newest words starts, at some piece, right between the two.
  const text = `${ORDINARY}She had a heart attack, and her Maine coon ${'waited by the door while the trams ran late '.repeat(9)}`
  for (const size of [16, ANSWER_TAIL]) {
    const shown = tails(text, Array.from({ length: text.length }, () => 1), size)
    assert.ok(shown[shown.length - 1].length > 0, `still shown at the end (tail ${size})`)
    for (const t of shown) assert.ok(screen(t).admissible, JSON.stringify(t))
  }
})

test('answerTail: a long answer is still read to its last word, and its tail is still its newest words', () => {
  const long = ORDINARY.repeat(60)
  const fine = tails(long, ragged(4000))
  assert.ok(long.endsWith(fine[fine.length - 1]) && fine[fine.length - 1].length > 0)
  const shown = tails(`${long}and you bastard ${ORDINARY}`, ragged(4000))
  assert.equal(shown[shown.length - 1], '', 'a refused word after thousands of characters')
  for (const t of shown) assert.ok(!t.includes('bastard') && screen(t).admissible)
})

test('answerTail: letters standing alone wait for the word they may spell', () => {
  const read = answerTail()
  let last = ''
  for (const piece of `${ORDINARY}so f u c k off `.split('')) last = read(piece)
  assert.equal(last, '', 'a word spelled out a letter at a time is refused once it is all there')
  const ok = answerTail()
  for (const piece of `${ORDINARY}plan a b c d then `.split('')) last = ok(piece)
  assert.ok(screen(last).admissible && last.length > 0)
})

test('App: the HUD\'s activity line is fed through answerTail, never the model\'s raw pieces', () => {
  assert.match(APP, /import \{ answerTail \} from '\.\/07_Execute_Actions\/answerTail\.ts'/)
  const wrapper = APP.slice(APP.indexOf('          answer: (req, onPiece) => {'), APP.indexOf('.finally(() => { if (answering === live) answering = null })'))
  assert.ok(wrapper.length > 0, 'the mind\'s answer wrapper')
  assert.match(wrapper, /const shown = answerTail\(\)/)
  assert.match(wrapper, /if \(p\.kind === 'text'\) live\.tail = shown\(p\.text\)/)
  assert.doesNotMatch(wrapper, /live\.tail \+ p\.text|p\.text\)\.slice|tail = p\.text/, 'no raw text on the line')
  assert.equal(APP.match(/live\.tail =/g)?.length, 1, 'the one place the line takes words')
})
