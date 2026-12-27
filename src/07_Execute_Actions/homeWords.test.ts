// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It holds a home's card (HomeCard.tsx) and its furnishing visit (furnishVisit.ts) to the
 * English they said before their words moved into the catalogs (../lang/en/home.ts): each line here is the old template,
 * copied as it was, and the catalog's English must match it to the letter over a spread of names, numbers and states
 * (the smoke test and the wiring tests read these words). Then the same lines come out in French and German, with the
 * names left as they are.
 * What breaks if it is removed? A word of the card could change in English, or a translation lose a value, unseen.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DEPTH, GRID } from '../02_Define_The_Rules/homeGrid.ts'
import { FLOORS, WALLS, shapeOf, type Verdict } from '../02_Define_The_Rules/homeLayout.ts'
import { setLang, stateFor, tr } from '../lang/store.ts'
import { TABS, finishWords, nameOf, placeWords, skyWalls, tabWord, verdictWords } from './furnishVisit.ts'
import { CITY_LINES } from './homeView.ts'
import { cr } from './shopWords.ts'
import { credits } from './storeCatalog.ts'

const english = (): void => setLang(stateFor('en', 'default'))
const yn = (b: boolean): string => (b ? 'yes' : 'no')
const NAMES = ['Mara', 'Theo', 'Abcdefghijklmnopqrstuvwx']
const WHERES = ['column 1, row 1', 'column 12, row 30']

// ------------------------------------------------ the old English, as the card and the visit wrote it

const OLD_VERDICTS: Readonly<Record<Verdict, string>> = {
  ok: 'Fits', outside: 'Outside the room', overlap: 'Something is already there', doorway: 'Keeps the doorway clear',
  wall: 'Goes against a wall', copies: 'N of these is the most for one room', full: '16 pieces is the most a room holds',
  you: 'You are standing there', sealed: 'Would cut off part of the room', seat: 'Would block a workstation\'s seat',
  unowned: 'Not yours yet: Order it',
}
const OLD_SHORT: Readonly<Record<number, string>> = {
  160: 'Desk', 161: 'Console', 162: 'Holo table', 163: 'Sofa', 164: 'Bookcase', 165: 'Espresso bar', 166: 'Piano', 167: 'Green wall', 168: 'Workstation',
}
const oldVerdict = (v: Verdict, id: number, room: number): string =>
  (v === 'doorway' && room >= DEPTH.length ? 'Keeps the arrival clear' : OLD_VERDICTS[v].replace(/^N\b/, String(shapeOf(id)?.cap ?? '')))

test('the visit\'s words: verdicts, short names, the cursor, the finishes and the tabs, to the letter', () => {
  english()
  const verdicts = Object.keys(OLD_VERDICTS) as Verdict[]
  for (const id of [160, 161, 162, 163, 164, 165, 166, 167, 168]) {
    assert.equal(nameOf(id), OLD_SHORT[id], `line ${id}`)
    for (const v of verdicts) for (const room of [0, 3, 6, 7, 8]) assert.equal(verdictWords(v, id, room), oldVerdict(v, id, room), `${v} ${id} ${room}`)
  }
  for (const home of [0, 3, 6, 7, 8]) {
    for (const at of [{ c: 0, r: 0 }, { c: 11, r: 23 }, { c: 31, r: 31 }]) {
      const words = placeWords(home, at)
      assert.match(words, /^column -?\d+, row -?\d+$/, words)
    }
  }
  assert.equal(placeWords(7, { c: 6, r: 6 }).split(', ').length, 2)
  for (const line of [...FLOORS, ...WALLS]) assert.equal(finishWords(line), line.name, line.name)
  assert.deepEqual([0, 1, 2, 3, 4, 5].map(tabWord), [...TABS, 'Tower'])
  assert.equal(skyWalls(), "The sky floor's walls are its windows: there is nothing to finish here")
})

test('the card\'s own lines: the floor row, the strip, the workstations, the plan and the toolbar, to the letter', () => {
  english()
  for (const metres of [4, 87, 312, 999]) {
    assert.equal(tr('home.rideLabel', { up: 'yes', metres }), `Go up to the sky floor, ${metres} metres up`)
    assert.equal(tr('home.floorUp', { metres }), `${metres} m up the tower, behind clear glass on all four sides.`)
    assert.equal(tr('home.floorHere', { metres }), `You are ${metres} m up the tower.`)
  }
  assert.equal(tr('home.rideLabel', { up: 'no', metres: 87 }), "Go down to the home's doorway")
  assert.deepEqual([tr('home.ride', { up: 'yes' }), tr('home.ride', { up: 'no' })], ['Go up', 'Go down'])
  assert.deepEqual(['tower', 'spire'].map((tower) => tr('home.skyNote', { tower })), [
    'The residence at the foot of Crimson Tower, with a sky floor up the tower.',
    'The residence at the foot of the Crown Spire, with a sky floor up the spire.',
  ])
  const tags = ['MicroLoft', 'Brownstone', 'TimberLoft', 'Penthouse', 'GlassVilla', 'Estate', 'SkyMansion'] as const
  assert.deepEqual(tags.map((k) => tr(`home.tagline${k}`)), [...CITY_LINES])
  for (const item of ['Lintel Desk', 'Arc Sofa']) {
    for (const price of [0, 450, 12_500]) {
      for (const [n, cap] of [[0, 1], [2, 4], [16, 16]]) {
        assert.equal(tr('home.pickLabel', { owned: 'yes', item, n, cap, price: cr(price) }), `${item}: ${n} of ${cap} placed here`)
        assert.equal(tr('home.placedCount', { n, cap }), `${n}/${cap} placed`)
      }
      assert.equal(tr('home.pickLabel', { owned: 'no', item, n: 0, cap: 1, price: cr(price) }), `${item}: ${credits(price)}, not yours yet`)
      assert.equal(tr('home.orderLabel', { item, price: cr(price) }), `Order the ${item} for ${credits(price)}`)
    }
  }
  for (const who of [...NAMES, 'Nobody']) {
    for (const n of [1, 2, 9]) {
      for (const where of WHERES) assert.equal(tr('home.stationLabel', { n, where, who }), `Workstation ${n}, ${where}: ${who}`)
      assert.equal(tr('home.stationRow', { n, who }), `Workstation ${n} · ${who}`)
    }
  }
  for (const n of [1, 3, 16]) assert.equal(tr('home.notPlaced', { n }), `Not placed here (${n})`)
  for (const sky of [true, false]) {
    for (const staffTab of [true, false]) {
      for (const where of WHERES) {
        const old = `Floor plan: ${sky ? 'the far windows at the top, the arrival' : 'the back wall at the top, the doorway'} at the bottom; 5 of 16 pieces placed; the cursor at ${where}${staffTab ? '; 1 of 2 workstations staffed' : ''}`
        assert.equal(tr('home.planLabel', { sky: yn(sky), placed: 5, max: 16, where, staff: yn(staffTab), staffed: staffTab ? 1 : 0, stations: staffTab ? 2 : 0 }), old)
      }
    }
  }
  // The toolbar's names for a screen reader: the words, then the key.
  const keyed = (label: string, key: string) => tr('home.withKey', { label, key })
  const cycles = { agent: 'agent', finish: 'finish', piece: 'piece' } as const
  for (const what of Object.values(cycles)) {
    assert.equal(keyed(tr('home.prevLabel', { what }), 'Q'), `Previous ${what} (Q)`)
    assert.equal(keyed(tr('home.nextLabel', { what }), 'E'), `Next ${what} (E)`)
  }
  assert.equal(keyed(tr('home.rotateLabel'), 'R'), 'Rotate the piece (R)')
  assert.equal(keyed(tr('home.restLabel'), 'Enter'), 'Rest here (Enter)')
  assert.equal(keyed(tr('home.postLabel', { name: 'Mara' }), 'Enter'), 'Post Mara at the workstation under the cursor (Enter)')
  assert.equal(keyed(tr('home.post'), 'Enter'), 'Post (Enter)')
  assert.equal(keyed(tr('home.placeLabel', { piece: nameOf(163) }), 'Enter'), 'Place the Sofa (Enter)')
  assert.equal(keyed(tr('home.pickUpLabel'), 'Enter'), 'Pick up the piece under the cursor (Enter)')
  assert.equal(keyed(tr('home.standDownLabel'), 'Delete'), 'Stand down the agent at this workstation (Delete)')
  assert.equal(keyed(tr('home.removeLabel'), 'Delete'), 'Remove the piece (Delete)')
  assert.equal(keyed(tr('home.undo'), 'Z'), 'Undo (Z)')
  assert.equal(keyed(tr('home.viewLabel'), 'C'), 'Turn the camera (C)')
  assert.equal(keyed(tr('shop.done'), 'Esc'), 'Done (Esc)')
  assert.equal(keyed(tr('home.rideLabel', { up: 'yes', metres: 312 }), 'Enter'), 'Go up to the sky floor, 312 metres up (Enter)')
  // The reason line.
  for (const where of WHERES) {
    assert.equal(tr('home.reasonHand', { piece: 'Sofa', where, verdict: 'Fits' }), `Sofa at ${where}: Fits`)
    assert.equal(tr('home.reasonUnder', { piece: 'Sofa', where }), `Sofa at ${where}: Place picks it up, Remove takes it out`)
    assert.equal(tr('home.reasonEmpty', { where }), `Nothing in hand at ${where}: choose a piece in the strip`)
  }
})

test('what the visit says after a press, to the letter, in every state its old template had', () => {
  english()
  for (const piece of ['Sofa', 'Workstation']) {
    for (const name of [null, ...NAMES]) {
      const old = `${piece} picked up: Place puts it down, Undo puts it back${name ? `; ${name} waits until it is back in its place` : ''}`
      assert.equal(tr('home.pickedUp', { piece, waits: yn(name !== null), name: name ?? '' }), old)
    }
    for (const where of WHERES) {
      for (const moved of [true, false]) assert.equal(tr('home.placed', { piece, moved: yn(moved), where }), `${piece} ${moved ? 'moved' : 'placed'} at ${where}`)
    }
    assert.equal(tr('home.takenOut', { piece }), `${piece} taken out of the home`)
    assert.equal(tr('home.removed', { piece }), `${piece} removed`)
  }
  for (const n of [1, 2, 7]) {
    assert.equal(tr('home.station', { start: 'yes', n }), `Workstation ${n}`)
    assert.equal(tr('home.station', { start: 'no', n }), `workstation ${n}`)
    for (const name of NAMES) {
      assert.equal(tr('home.alreadyAt', { name, n }), `${name} is already at workstation ${n}`)
      assert.equal(tr('home.left', { name, n }), `${name} left workstation ${n}`)
      for (const from of [null, 'workstation 3', 'Brownstone Walk-Up']) {
        for (const was of [null, 'Theo']) {
          for (const out of [true, false]) {
            const old = `${name} is at workstation ${n} now${from ? ` (moved from ${from})` : ''}${was ? `; ${was} is free` : ''}${out ? '; out with you until you part' : ''}`
            assert.equal(tr('home.posted', { name, n, moved: yn(from !== null), from: from ?? '', freed: yn(was !== null), was: was ?? '', out: yn(out) }), old)
          }
        }
      }
      for (const where of WHERES) {
        for (const who of [null, name, 'Theo']) {
          const old = `Workstation ${n} at ${where}: ${who ? `${who} is here` : 'free'}; ${who === name ? 'Stand down frees it' : `Post puts ${name} here`}`
          assert.equal(tr('home.stationLine', { n, where, here: yn(who !== null), who: who ?? '', mine: yn(who === name), name }), old)
        }
      }
    }
    assert.equal(tr('home.nobodyAt', { n }), `Nobody is at workstation ${n}`)
  }
  for (const name of [null, ...NAMES]) {
    const to = name ? ` to post ${name}` : ''
    assert.equal(tr('home.noStation', { post: yn(name !== null), name: name ?? '' }), `No workstation stands here yet: place one in the Furniture tab${to}`)
    for (const where of WHERES) {
      assert.equal(tr('home.nothingToStaff', { where, post: yn(name !== null), name: name ?? '' }), `Nothing to staff at ${where}: move onto a workstation${to}`)
    }
  }
  for (const where of ['Workstation 2', 'Free', 'Workstation moved or put away', 'Brownstone Walk-Up']) {
    assert.equal(tr('home.outWithYou', { where }), `${where} · out with you`)
  }
  assert.deepEqual([tr('home.stationFree'), tr('home.stationGone')], ['Free', 'Workstation moved or put away'])
  for (const line of FLOORS) assert.equal(tr('home.finishSet', { part: 'floor', finish: finishWords(line) }), `Floor: ${line.name}`)
  for (const line of WALLS) assert.equal(tr('home.finishSet', { part: 'walls', finish: finishWords(line) }), `Walls: ${line.name}`)
  for (const [price, left] of [[450, 0], [1200, 12_500]]) {
    assert.equal(tr('home.ordered', { item: 'Arc Sofa', price: cr(price), left: cr(left) }), `Arc Sofa bought for ${credits(price)}; ${credits(left)} left: move it into place and press Place`)
  }
})

test('French and German: the same values, the language\'s own words, the names left as they are', () => {
  const NBSP = String.fromCodePoint(0xa0)
  try {
    setLang(stateFor('fr', 'url'))
    assert.equal(placeWords(0, { c: 0, r: GRID - DEPTH[0] }), 'colonne 1, rangée 1')
    assert.equal(nameOf(163), 'Canapé')
    assert.equal(tabWord(5), 'Tour')
    assert.equal(tr('home.posted', { name: 'Mara', n: 2, moved: 'no', from: '', freed: 'yes', was: 'Theo', out: 'no' }), `Mara est maintenant au poste 2${NBSP}; Theo est libre`)
    assert.equal(tr('home.floorUp', { metres: 312 }), `312${NBSP}m en haut de la tour, derrière du verre clair sur les quatre côtés.`)
    setLang(stateFor('de', 'url'))
    assert.equal(nameOf(166), 'Klavier')
    assert.equal(verdictWords('copies', 163, 0), `Höchstens ${shapeOf(163)?.cap} davon pro Raum`)
    assert.equal(verdictWords('doorway', 163, 7), 'Die Ankunft muss frei bleiben')
    assert.equal(tr('home.stationRow', { n: 1, who: 'Mara' }), 'Arbeitsplatz 1 · Mara')
  } finally {
    english()
  }
})
