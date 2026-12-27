// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It holds what a piece of furniture does when it is used (homeUseHost.ts) to its promises, on
 * a host that writes down everything it is asked. Every kind of use has its words and asks one thing of the page and
 * nothing else; the four reports are commands the console really has; the holographic table goes round the player's own
 * homes in the deeds' order and to no other, from a sky floor as from the hall under it, and says why when it does not
 * go; the prompt names the use and the piece, with no blank left to fill; every sentence passes the screens that the
 * home card's words pass; a key held after it used a piece types nothing until a key is pressed afresh; and MANUAL.md's
 * two tables, of the furniture lines and of the uses, say what the code says.
 * What breaks if it is removed? A new kind of use could open nothing, a report could run a command the console does not
 * know, the table could send the player to a home they do not own or to the one they stand in, a held E could fill the
 * console's prompt, or the manual could list other lines, prices or uses than the city has, with nothing to say so.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { forbiddenWordIn } from '../01_Initialize_World/assets/cc0.ts'
import { screen } from '../02_Define_The_Rules/conduct.ts'
import { DEPTH, SKY_HOMES, skyRoom } from '../02_Define_The_Rules/homeGrid.ts'
import { SHAPES } from '../02_Define_The_Rules/homeLayout.ts'
import { USE_KINDS, USE_OF, lineUse, type UseKind } from '../02_Define_The_Rules/homeUse.ts'
import { BRAND } from '../brand.ts'
import { REAL_PLACES } from '../../tools/world/real-places.mjs'
import { nameOf } from './furnishVisit.ts'
import { NO_OTHER_HOME, USE_COMMAND, USE_WORDS, dropHeldRepeats, nextHome, promptOf, runUse, type UseHost } from './homeUseHost.ts'
import type { HomeUse } from './homeView.ts'
import { CATALOGUE, itemById } from './storeCatalog.ts'
import { offlineBridge } from './terminal/bridge.ts'
import { complete, run } from './terminal/commands.ts'

/** The seven homes' names, as their deeds have them (catalogue lines 224 to 230). */
const NAMES = DEPTH.map((_, home) => itemById(224 + home)!.name)
const HOMES = DEPTH.map((_, home) => home)
/** The first furniture line of each kind of use. */
const lineOf = (kind: UseKind): number => Number(Object.keys(USE_OF).find((id) => USE_OF[Number(id)] === kind))
const at = (kind: UseKind, room = 1): HomeUse => ({ room, id: lineOf(kind), kind, c: 10, r: 20 })
const mask = (...homes: readonly number[]): number => homes.reduce((m, home) => m | (1 << home), 0)

/** A host that does nothing but write down what it is asked to do (`did`) and what it is asked to tell (`asked`). */
function noted(o: { owned?: number; onMap?: readonly number[]; refused?: string | null } = {}) {
  const did: string[] = [], asked: string[] = []
  const host: UseHost = {
    console: { open: () => { did.push('the console') }, run: (line) => { did.push(`the console: ${line}`) } },
    look: () => { did.push('the wardrobe') },
    rest: (room) => { did.push(`a rest in room ${room}`); return 'Rested: hero 2 of 3 and a new round.' },
    travel: (home) => { did.push(`the way to home ${home}`); return o.refused ?? null },
    homeName: (home) => { asked.push('name'); return NAMES[home] },
    owned: () => { asked.push('owned'); return o.owned ?? mask(1, 3) },
    onMap: () => { asked.push('map'); return o.onMap ?? HOMES },
    toast: (title, body) => { did.push(`${title}: ${body}`) },
  }
  return { host, did, asked }
}

test('every kind of use asks one thing of the page, with a word for what a piece gave or why not, and nothing else', () => {
  const does: Readonly<Record<UseKind, readonly string[]>> = {
    rest: ['a rest in room 1', 'Rest: Rested: hero 2 of 3 and a new round.'],
    console: ['the console'],
    progress: ['the console: progress'],
    lessons: ['the console: tutorial'],
    team: ['the console: lanes'],
    hardware: ['the console: hardware'],
    wardrobe: ['the wardrobe'],
    travel: ['the way to home 3', `Home: ${NAMES[3]}`],
  }
  assert.deepEqual(Object.keys(does), [...USE_KINDS])
  assert.deepEqual(Object.keys(USE_WORDS), [...USE_KINDS], 'and every kind has its words')
  assert.equal(new Set(Object.values(USE_WORDS)).size, USE_KINDS.length, 'no two kinds read the same')
  assert.ok(Object.isFrozen(USE_WORDS) && Object.isFrozen(USE_COMMAND))
  for (const kind of USE_KINDS) {
    const { host, did, asked } = noted()
    assert.equal(runUse(at(kind), host), undefined)
    assert.deepEqual(did, does[kind], kind)
    if (kind !== 'travel') assert.deepEqual(asked, [], `${kind}: the homes are none of its business`)
  }
})

test('a rest says what the host says, whole, and names the room the piece stands in: a hall or a sky floor', () => {
  for (const room of [0, 6, 7, 8]) {
    const { host, did } = noted()
    runUse(at('rest', room), { ...host, rest: (r) => `Rest here waits: room ${r}` })
    assert.deepEqual(did, [`Rest: Rest here waits: room ${room}`])
  }
})

test('the four reports are commands the console has for everyone, not the operator tier\'s', () => {
  const commands = Object.values(USE_COMMAND)
  assert.deepEqual(commands, ['progress', 'tutorial', 'lanes', 'hardware'])
  for (const command of commands) {
    assert.ok(complete('').includes(command), `${command} is in the console's table`)
    const said = run(command, offlineBridge(BRAND), []).lines.map((l) => l.text).join('\n')
    assert.ok(said !== '', command)
    assert.doesNotMatch(said, /not found|locked|usage/i, command)
  }
})

// ---------------------------------------------------------------- the holographic table

test('nextHome: the next home of the player\'s in the deeds\' order that stands in this map, round again after the last; null for no other', () => {
  assert.equal(nextHome(mask(1, 3, 6), 1, HOMES), 3)
  assert.equal(nextHome(mask(1, 3, 6), 3, HOMES), 6)
  assert.equal(nextHome(mask(1, 3, 6), 6, HOMES), 1, 'round to the first')
  assert.equal(nextHome(mask(0, 6), 6, HOMES), 0, 'the free loft is a home like the rest')
  assert.equal(nextHome(mask(2), 2, HOMES), null, 'the only home')
  assert.equal(nextHome(0, 2, HOMES), null, 'no home')
  assert.equal(nextHome(mask(1, 3, 6), 1, [1, 6]), 6, 'one that does not stand here is passed over')
  assert.equal(nextHome(mask(1, 3), 1, [1, 2, 4]), null, 'the other stands in another map')
  assert.equal(nextHome(mask(1, 3), 1, []), null)
  assert.equal(nextHome(mask(1, 3), -1, HOMES), 1, 'from no home, the first')
})

test('nextHome over every set of deeds, every home and three maps: only another home of the player\'s in the map, and used again it visits them all', () => {
  for (const onMap of [HOMES, [0, 2, 4, 5], [6, 3, 1]]) {
    const map = Object.freeze([...onMap]), turned = Object.freeze([...onMap].reverse())
    for (let owned = 0; owned < 1 << HOMES.length; owned++) {
      const mine = HOMES.filter((home) => map.includes(home) && (owned >> home) & 1)
      for (const here of HOMES) {
        const next = nextHome(owned, here, map)
        const others = mine.filter((home) => home !== here)
        assert.equal(next === null, others.length === 0, `${owned} at ${here}`)
        assert.equal(nextHome(owned, here, turned), next, 'the map\'s own order is nothing')
        if (next === null) continue
        assert.ok(others.includes(next), `${owned} at ${here}: ${next}`)
        // Nothing of the player's lies between the two on the ring.
        const ahead = (home: number) => (home - here + HOMES.length) % HOMES.length
        assert.ok(others.every((home) => ahead(home) >= ahead(next)), `${owned} at ${here}: ${next} is the nearest ahead`)
      }
      if (mine.length < 2) continue
      const seen: number[] = []
      for (let home = mine[0]; seen.length < mine.length; home = nextHome(owned, home, map)!) seen.push(home)
      assert.deepEqual(seen, mine, 'each in turn, none twice')
      assert.equal(nextHome(owned, seen[seen.length - 1], map), mine[0], 'and back')
    }
  }
})

test('the table: the home\'s name when the player went, the reason when they did not, and no way asked for when there is no other home', () => {
  const went = noted()
  runUse(at('travel', 1), went.host)
  assert.deepEqual(went.did, ['the way to home 3', `Home: ${NAMES[3]}`])
  for (const why of ['not in a shared room: walk there', 'stands in the city, not in this map']) {
    const refused = noted({ refused: why })
    runUse(at('travel', 1), refused.host)
    assert.deepEqual(refused.did, ['the way to home 3', `Home: ${NAMES[3]} · ${why}`], 'never the bare name of a home not gone to')
  }
  for (const o of [{ owned: mask(1) }, { owned: mask(1, 3), onMap: [1] }, { onMap: [] }]) {
    const none = noted(o)
    runUse(at('travel', 1), none.host)
    assert.deepEqual(none.did, [`Home: ${NO_OTHER_HOME}`])
  }
  // On a sky floor the home the player stands in is the tower's own: the table never sends them down to its doorstep.
  for (const home of SKY_HOMES) {
    const sky = noted({ owned: mask(home) })
    runUse(at('travel', skyRoom(home)), sky.host)
    assert.deepEqual(sky.did, [`Home: ${NO_OTHER_HOME}`], `up home ${home}'s tower`)
    const other = noted({ owned: mask(home, 0) })
    runUse(at('travel', skyRoom(home)), other.host)
    assert.deepEqual(other.did, ['the way to home 0', `Home: ${NAMES[0]}`])
  }
})

// ---------------------------------------------------------------- the prompt's words

test('promptOf: what every line with a use does and its short name; the table names the home it goes to, the one a press then goes to', () => {
  const { host, did } = noted()
  const words = Object.fromEntries(Object.entries(USE_OF).map(([id, kind]) => [id, promptOf({ room: 1, id: Number(id), kind, c: 0, r: 0 }, host)]))
  assert.deepEqual(words, {
    160: { verb: 'Read your progress', piece: 'Desk' },
    161: { verb: 'Open the console', piece: 'Console' },
    162: { verb: `Go to ${NAMES[3]}`, piece: 'Holo table' },
    163: { verb: 'Rest', piece: 'Sofa' },
    164: { verb: 'Open the lessons', piece: 'Bookcase' },
    169: { verb: 'Rest', piece: 'Oak bed' },
    170: { verb: 'Open the wardrobe', piece: 'Armoire' },
    175: { verb: 'See the team at work', piece: 'Media wall' },
    176: { verb: 'Read the hardware', piece: 'Rack' },
  })
  assert.deepEqual(did, [], 'reading the prompt does nothing')
  assert.equal(promptOf(at('travel', 1), noted({ owned: mask(1) }).host).verb, NO_OTHER_HOME)
  // From every home with every set of deeds: the home named is the home gone to, and no blank is left in the words.
  for (let owned = 0; owned < 1 << HOMES.length; owned++) {
    for (const room of [...HOMES, 7, 8]) {
      const h = noted({ owned })
      const { verb } = promptOf(at('travel', room), h.host)
      assert.doesNotMatch(verb, /[{}]/)
      runUse(at('travel', room), h.host)
      assert.equal(h.did.at(-1), `Home: ${verb.replace(/^Go to /, '')}`, `${owned} in ${room}`)
    }
  }
})

test('the words pass every screen the home card\'s words pass: admitted, unarmed, no real place, nothing exclaimed, no hurry', () => {
  const said = new Set<string>([NO_OTHER_HOME, 'Rest', 'Home', ...Object.values(USE_COMMAND)])
  for (const [id, kind] of Object.entries(USE_OF)) {
    for (const owned of [mask(1), mask(...HOMES)]) {
      for (const room of [...HOMES, 7, 8]) {
        const { host, did } = noted({ owned })
        const use = { room, id: Number(id), kind, c: 0, r: 0 }
        const { verb, piece } = promptOf(use, host)
        said.add(`${verb}: ${piece}`)
        runUse(use, host)
        for (const line of did) said.add(line)
      }
    }
  }
  assert.ok(said.size >= 30, `${said.size} sentences`)
  for (const text of said) {
    assert.ok(screen(text).admissible, `refused by the 14A screen: ${text}`)
    assert.equal(forbiddenWordIn(text), null, text)
    assert.doesNotMatch(text, /!/, text)
    // The armed words of homeCard.test.ts, the urgent and the borrowed ones of progress.test.ts, and the shipped source's places.
    assert.doesNotMatch(text, /\b(?:guns?|rifles?|pistols?|weapons?|knife|knives|blades?|swords?|bombs?|grenades?|explosives?|shoot(?:s|ing|ers?)?|shots?|combat|armed|arsenal|rockets?|missiles?|punch(?:es|ing|ed)?|fights?|fighting|attacks?|attacking)\b/i, text)
    assert.doesNotMatch(text, /\b(hurry|expir\w*|lose|losing|lost|streak|daily|come back|countdown|last chance|don'?t miss|status effect)\b/i, text)
    assert.doesNotMatch(text, /matrix|pathfinder|pf2e|paizo|golarion|pavlov|dopamine|addict|condition|jackpot|loot|gacha|slot machine|drop token/i, text)
    assert.doesNotMatch(text, /\b(?:health\w*|heal\w*|memory|productiv\w*|focus\w*|sleep\w*|wellbeing|wellness)\b/i, `claims nothing for the player's body or mind: ${text}`)
    for (const place of REAL_PLACES) assert.ok(!new RegExp(`\\b${place.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(text), `${text}: ${place}`)
  }
})

// ---------------------------------------------------------------- one press, one use

/** A page whose field hears the keys that reach it: what became of each key going down (`press`), and of one coming up. */
function field(uses: number) {
  const page = new EventTarget()
  let heard = 0
  for (let i = 0; i < uses; i++) dropHeldRepeats(page)
  for (const type of ['keydown', 'keyup']) page.addEventListener(type, () => { heard++ })
  const send = (type: string, repeat: boolean): string => {
    const was = heard, e = Object.assign(new Event(type, { cancelable: true }), { repeat })
    page.dispatchEvent(e)
    return `${heard > was ? 'heard' : 'dropped'}, ${e.defaultPrevented ? 'types nothing' : 'types'}`
  }
  return { press: (repeat: boolean) => send('keydown', repeat), up: () => send('keyup', false) }
}

test('dropHeldRepeats: the repeats of a key held after it used a piece reach nothing, up to the first fresh press; then every key is as it was', () => {
  assert.equal(field(0).press(true), 'heard, types', 'with no piece used a held key repeats as anywhere')
  // Once, and three times with no key pressed between them (a pad's uses, or taps): one listener, gone after one press.
  for (const uses of [1, 3]) {
    const f = field(uses)
    for (let i = 0; i < 5; i++) assert.equal(f.press(true), 'dropped, types nothing', 'E still held in the console\'s prompt')
    assert.equal(f.up(), 'heard, types', 'a key that comes up is heard, so the game lets go of it')
    assert.equal(f.press(true), 'dropped, types nothing', 'and it does not end the wait: another key may still be held')
    assert.equal(f.press(false), 'heard, types', 'the first letter typed')
    assert.equal(f.press(true), 'heard, types', 'and it repeats while held')
  }
})

// ---------------------------------------------------------------- the manual

test('MANUAL.md: its table of furniture lines is the catalogue\'s and the floor plan\'s, its table of uses is the prompt\'s, and its counts are the true ones', () => {
  const manual = readFileSync(new URL('../../MANUAL.md', import.meta.url), 'utf8')
  /** The cells of each row of the table that opens with the heading row `head`. */
  const table = (head: string): string[][] => {
    assert.equal(manual.split(`\n${head}\n`).length, 2, `${head}: once`)
    const [, body] = manual.split(`\n${head}\n`)
    return body.slice(0, body.indexOf('\n\n')).split('\n').slice(1).map((row) => row.split('|').slice(1, -1).map((cell) => cell.trim()))
  }
  const count = (n: number) => n.toLocaleString('en-US')
  const furniture = CATALOGUE.filter((i) => i.kind === 'furniture').sort((a, b) => a.level - b.level || a.price - b.price)
  const what: Readonly<Record<UseKind, string>> = {
    rest: 'rests you', console: 'the console', progress: 'your progress', lessons: 'the lessons', team: 'the team at work', hardware: 'the hardware', wardrobe: 'the wardrobe', travel: 'your next home',
  }
  assert.deepEqual(table('| Line | On the plan | Level | Credits | Cells | Against a wall | Most in one room | Its use |'), furniture.map((i) => {
    const { w, d, wall, cap } = SHAPES[i.id], use = lineUse(i.id)
    return [i.name, nameOf(i.id), String(i.level), count(i.price), `${w} × ${d}`, wall ? 'yes' : '', String(cap), use === null ? '' : what[use]]
  }))
  // The uses, one row a kind: the lines that have it, the prompt's own words, and the command a report runs.
  const uses = table('| Look at | The prompt says | What it does |')
  assert.equal(uses.length, USE_KINDS.length)
  for (const kind of USE_KINDS) {
    const says = kind === 'travel' ? USE_WORDS.travel.replace(' {home}', ', and a home\'s name') : USE_WORDS[kind]
    const row = uses.find(([, words]) => words === says)
    assert.ok(row, `no row says ${says}`)
    const lines = Object.keys(USE_OF).filter((id) => USE_OF[Number(id)] === kind).map((id) => itemById(Number(id))!.name.toLowerCase())
    assert.deepEqual(row[0].toLowerCase().split(', ').sort(), lines.sort(), kind)
    if (Object.hasOwn(USE_COMMAND, kind)) assert.ok(row[2].includes(`\`${USE_COMMAND[kind as keyof typeof USE_COMMAND]}\``), kind)
    if (kind === 'travel') assert.ok(row[2].includes(`"${NO_OTHER_HOME}"`))
  }
  // The counts its sentences give, in words.
  const said = manual.replace(/\s+/g, ' ')
  const levels = furniture.map((i) => i.level), prices = furniture.map((i) => i.price)
  assert.equal(furniture.length, 19)
  assert.ok(said.includes(`its nineteen furniture lines (level ${Math.min(...levels)} to ${Math.max(...levels)}, ${count(Math.min(...prices))} to ${count(Math.max(...prices))} credits)`))
  assert.equal(furniture.filter((i) => lineUse(i.id) !== null).length, 9)
  assert.ok(said.includes('In a home you own, nine of the nineteen lines do something.') && said.includes('The other ten lines have no use'))
  assert.equal(furniture.filter((i) => SHAPES[i.id].wall).length, 6)
  assert.ok(said.includes('"Goes against a wall" (as six of the lines do, see the table)'))
})

test('the file stays off the page: no browser global in its code, and nothing imported but the rules, the names and types', () => {
  const src = readFileSync(new URL('./homeUseHost.ts', import.meta.url), 'utf8')
  const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
  assert.doesNotMatch(code, /\b(?:window|document|navigator|localStorage|sessionStorage|performance|Date|setTimeout|globalThis)\b/)
  assert.deepEqual([...code.matchAll(/^import (type )?.* from '([^']+)'/gm)].map((m) => (m[1] ?? '') + m[2]), [
    '../02_Define_The_Rules/homeGrid.ts', 'type ../02_Define_The_Rules/homeUse.ts', './furnishVisit.ts', 'type ./homeView.ts',
  ])
})
