// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It holds the page to how it comes to know that headphones are on (listening.ts): the names
 * browsers and systems give them, in the page's languages and others, and the names that only sound like it; whose word
 * wins, the address, the visitor or the devices; what is kept for the next visit and what is not. And it pins the wires
 * of the Sound card, which no test here can draw: the Menu's item and the HUD's pill that open it, the volume that is
 * kept whoever sets it, the headphones that reach every player's sound, and the flight that ends with the card.
 * What breaks if it is removed? Headphones that go unnoticed, or a phone's own speaker taken for them, and a card that
 * opens on nothing, where a visitor would only say that the city sounds wrong.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import {
  LEAST_KEPT, SOUND_KEY, devicesKey, keepSound, keptSound, listeningThrough, namesHeadphones, type NamedDevice, type SoundStore,
} from './listening.ts'

const read = (rel: string): string => readFileSync(new URL(rel, import.meta.url), 'utf8')
const out = (label: string, deviceId = 'a1'): NamedDevice => ({ kind: 'audiooutput', deviceId, label })
const mic = (label: string): NamedDevice => ({ kind: 'audioinput', deviceId: 'b2', label })

test('headphones are known by what browsers and systems call them, in the languages a page meets', () => {
  for (const name of [
    'Headphones', 'Wired headphones', 'Wired headset', 'Bluetooth headset', 'USB headset', 'Head Phones', 'head-set', 'Earphones', 'Earbuds', 'ear buds',
    'Headphones (High Definition Audio Device)', 'External Headphones', "Somebody's Headphones",
    'Kopfhörer', 'Kabelgebundene Kopfhörer', 'Kopfhoerer', 'Bluetooth-Headset',
    'Casque filaire', 'Écouteurs', 'casque Bluetooth',
    'Auriculares con cable', 'Audífonos', 'Cascos',
    'Fones de ouvido com fio', 'Fone de ouvido', 'Auscultadores',
    'Cuffie con cavo', 'Hoofdtelefoon', 'Hörlurar', 'Słuchawki', 'Наушники', 'Навушники', 'ヘッドフォン', 'ヘッドホン', '有線ヘッドセット', 'イヤホン', 'イヤフォン', '耳机', '有線耳機', '유선 헤드폰', '이어폰',
  ]) {
    assert.equal(namesHeadphones([out(name)]), true, name)
    assert.equal(namesHeadphones([mic(name)]), true, `${name}, as the microphone in it`)
  }
  for (const name of [
    'Speakerphone', 'Speakers', 'Speakers (High Definition Audio Device)', 'Headset earpiece', 'Earpiece', 'Ear piece', 'Phone', 'Lautsprecher', 'Haut-parleur', 'Altavoz', 'Alto-falante',
    'Microphone Array', 'Digital Output (S/PDIF)', 'HDMI', 'Line Out', 'Bluetooth speaker', 'Monitor', 'Rear', 'Cascade monitor', 'Head unit', 'スピーカー', '扬声器', '스피커',
  ]) assert.equal(namesHeadphones([out(name)]), false, name)
})

test('no names, no answer; a computer counts only the output in use, a phone any that is there', () => {
  assert.equal(namesHeadphones([]), null)
  assert.equal(namesHeadphones([out(''), mic(' ')]), null, 'before the microphone is allowed a browser names none')
  assert.equal(namesHeadphones([{ kind: 'videoinput', label: 'Headset camera' }]), null, 'a camera is no ear')
  // A computer with headphones plugged in and the loudspeakers chosen, then the other way round.
  const both = [out('Speakers (Built-in)'), out('Headphones (USB)', 'a2'), mic('Headset Microphone (USB)')]
  assert.equal(namesHeadphones([out('Default - Speakers (Built-in)', 'default'), ...both]), false)
  assert.equal(namesHeadphones([out('Default - Headphones (USB)', 'default'), ...both]), true)
  // A phone: its default says nothing of what it is, and headphones that are there are what it plays through.
  assert.equal(namesHeadphones([out('Default', 'default'), mic('Speakerphone'), mic('Wired headset')]), true)
  assert.equal(namesHeadphones([out('Default', 'default'), mic('Speakerphone'), mic('Headset earpiece')]), false)
})

test("the address has the first word, then the visitor's own, then the devices' names, and a speaker where nobody says", () => {
  const phones = [mic('Speakerphone'), mic('Wired headset')], none = [mic('Speakerphone')], nameless = [out(''), mic('')]
  assert.deepEqual(listeningThrough('full', { through: 'speaker' }, none), { through: 'headphones', why: 'address' })
  assert.deepEqual(listeningThrough('small', { through: 'headphones' }, phones), { through: 'speaker', why: 'address' })
  assert.deepEqual(listeningThrough(null, { through: 'headphones' }, none), { through: 'headphones', why: 'visitor' })
  assert.deepEqual(listeningThrough(undefined, { through: 'speaker' }, phones), { through: 'speaker', why: 'visitor' })
  assert.deepEqual(listeningThrough(null, undefined, phones), { through: 'headphones', why: 'devices' })
  assert.deepEqual(listeningThrough(null, undefined, none), { through: 'speaker', why: 'devices' })
  assert.deepEqual(listeningThrough('loud', undefined, nameless), { through: 'speaker', why: 'nobody' }, 'a word that is none says nothing')
})

test('what the visitor said holds for the devices it was said of: headphones of an unknown name are said once, and gone they are gone', () => {
  const alone = [out('Default', 'default'), mic('Speakerphone')], named = [...alone, mic('ZX-9 wireless')]
  assert.equal(namesHeadphones(named), false, 'nothing in the name says so')
  const said = { through: 'headphones', of: devicesKey(named) } as const
  assert.match(said.of ?? '', /^[0-9a-z]{1,7}$/, 'no name in it')
  assert.deepEqual(listeningThrough(null, said, named), { through: 'headphones', why: 'visitor' })
  assert.deepEqual(listeningThrough(null, said, [...named].reverse()), { through: 'headphones', why: 'visitor' }, 'in whatever order they are listed')
  assert.deepEqual(listeningThrough(null, said, alone), { through: 'speaker', why: 'devices' }, 'put away')
  assert.deepEqual(listeningThrough(null, said, named), { through: 'headphones', why: 'visitor' }, 'and on again')
  // Before the browser names anything on the next visit, and where it never did, the word stands.
  assert.deepEqual(listeningThrough(null, said, []), { through: 'headphones', why: 'visitor' })
  assert.equal(devicesKey([]), undefined); assert.equal(devicesKey([out(''), { kind: 'videoinput', label: 'Camera' }]), undefined)
  assert.deepEqual(listeningThrough(null, { through: 'headphones' }, alone), { through: 'headphones', why: 'visitor' })
  // A computer whose output is changed has the same devices and another default.
  const both = [out('Speakers'), out('Monitor', 'a2')]
  assert.notEqual(devicesKey([out('Default - Speakers', 'default'), ...both]), devicesKey([out('Default - Monitor', 'default'), ...both]))
})

test('the volume and the choice are kept side by side; what is no volume and what is no choice are not', () => {
  const kept = new Map<string, string>()
  const store: SoundStore = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => { kept.set(k, v) } }
  assert.deepEqual(keptSound(store), {})
  assert.equal(keepSound({ volume: 45.4 }, store), true)
  assert.equal(keepSound({ said: { through: 'headphones', of: 'k1' } }, store), true)
  assert.deepEqual(keptSound(store), { volume: 45, said: { through: 'headphones', of: 'k1' } })
  assert.equal(keepSound({ said: { through: 'speaker', of: undefined } }, store), true)
  assert.deepEqual(keptSound(store), { volume: 45, said: { through: 'speaker' } }, 'said again, of devices without names')
  assert.deepEqual([...kept.keys()], [SOUND_KEY], 'one key')
  // Turned right down: for now, and not for the next visit.
  for (const volume of [0, LEAST_KEPT - 1, 101, Number.NaN, -3]) assert.equal(keepSound({ volume }, store), true)
  assert.equal(keptSound(store).volume, 45)
  keepSound({ volume: LEAST_KEPT }, store)
  assert.equal(keptSound(store).volume, LEAST_KEPT)
  for (const bad of ['', '{', 'null', '7', '[]', '"loud"', '{"volume":"80","said":{"through":"both"}}', '{"volume":4,"said":null}', '{"volume":1e9,"said":7}', '{"volume":null,"said":"headphones"}']) {
    kept.set(SOUND_KEY, bad)
    assert.deepEqual(keptSound(store), {}, bad)
  }
  // No store, or one a browser has shut: nothing is kept, and nothing breaks.
  assert.deepEqual(keptSound(null), {}); assert.equal(keepSound({ volume: 50 }, null), false)
  const shut: SoundStore = { getItem: () => { throw new Error('denied') }, setItem: () => { throw new Error('denied') } }
  assert.deepEqual(keptSound(shut), {}); assert.equal(keepSound({ volume: 50 }, shut), false)
})

test('the Sound card: opened by the Menu and by the pill, never over a card that must be answered, and the flight ends with it', () => {
  const app = read('../App.tsx'), hud = read('./Hud.tsx'), card = read('./SoundCard.tsx'), menu = read('../04_Connect_Hardware/menuItems.ts')
  assert.match(menu, /\.\.\.\(host\.onSound \? \[\{ id: 'sound', label: tr\('menu\.sound'\), run: host\.onSound \}\] : \[\]\)/)
  assert.match(app, /onSound: openSound,\n/)
  assert.match(app, /<Hud s=\{hud\}[^\n]* onSound=\{openSound\}/)
  assert.match(app, /\{soundOpen && !blocked && !soundCheck && <SoundCard host=\{soundCard\} onClose=\{closeSound\} \/>\}/)
  assert.match(app, /city: \(\) => engineRef\.current\?\.audio \?\? null,\n\s*set: \(arg\) => engineRef\.current\?\.setAudio\(arg\),/, 'every player\'s sound, not one')
  assert.match(app, /check: \(\) => \{ setSoundOpen\(false\); openSoundCheck\(\) \},/)
  assert.ok(hud.includes('<div className="flex max-w-full items-start gap-2">{micPill}{soundPill}</div>'), "in the microphone pill's row, so it takes none of the column's height")
  assert.equal(hud.split('{soundPill}').length, 2, 'the wide layout only: a phone has it in the Menu')
  assert.match(hud, /const soundPill = onSound && sound && \(\n\s*<button type="button" onClick=\{onSound\}/)
  assert.match(card, /return \(\) => \{\n\s*asked\.current = -1\n\s*city\?\.land\(\)/)
  // A press starts it, waits for its sound, and says so where none came; a second press calls it off, waiting or flying.
  assert.match(card, /const press = asked\.current = [^\n]+\n\s*if \(flight !== 'none'\) \{ city\.land\(\); setFlight\('none'\); return \}/)
  assert.match(card, /city\.unlock\(\)\n/)
  assert.match(card, /if \(city\.fly\(\)\) \{ setFlight\('up'\); return \}\n\s*await wait\(WAKE\.every\)\n\s*if \(asked\.current !== press\) return\n/)
  assert.match(card, /setFlight\('none'\)\n\s*setFailed\(true\)/)
})

test('headphones and the volume, from the page to every sound and to the next visit', () => {
  const app = read('../App.tsx'), engine = read('./engine.ts')
  // From the start, before the first sound is made: what the address or the visitor said.
  assert.match(app, /volume: keptSounds\.volume,\n\s*headphones: listeningThrough\(q\.get\('speaker'\), keptSounds\.said, \[\]\)\.through === 'headphones',/)
  assert.match(engine, /if \(p\.options\.volume !== undefined\) sound\.setVolume\(p\.options\.volume \/ 100\)\n\s*if \(p\.options\.headphones === true\) sound\.setHeadphones\(true\)\n\s*return sound/)
  // Then as the devices get their names: the city's start, the microphone's, and each one plugged in or taken away.
  assert.match(app, /if \(now && !open\) ask\(\); open = now \}\n\s*mic\.addEventListener\('change', opened\)\n\s*const letGo = onDevices\(ask\)/, 'as it opens, not with every word said to it')
  assert.match(app, /devicesRef\.current = await deviceNames\(\)\n\s*const word = saidRef\.current \? null : new URLSearchParams\(window\.location\.search\)\.get\('speaker'\)\n\s*listeningRef\.current = listeningThrough\(word, saidRef\.current \?\? keptSound\(\)\.said, devicesRef\.current\)\n\s*engineRef\.current\?\.setHeadphones\(listeningRef\.current\.through === 'headphones'\)/)
  // What is said on the card is kept with the devices it is said of, and heard at once.
  assert.match(app, /saidRef\.current = \{ through, of: devicesKey\(devicesRef\.current\) \}\n\s*keepSound\(\{ said: saidRef\.current \}\)\n\s*listeningRef\.current = \{ through, why: 'visitor' \}\n\s*engineRef\.current\?\.setHeadphones\(through === 'headphones'\)/)
  assert.match(engine, /setHeadphones\(on: boolean\): void \{\n\s*for \(const v of this\.views\) v\.audio\.setHeadphones\(on\)/)
  // The volume is kept whoever sets it: the console, Sloane or the card all pass here.
  assert.match(engine, /if \(typeof arg === 'number'\) this\.onVolume\?\.\(Math\.round\(this\.audio\.status\(\)\.volume \* 100\)\)/)
  assert.match(app, /engine\.onVolume = \(volume\) => \{ keepSound\(\{ volume \}\) \}/)
  assert.match(app, /engine\.onVolume = null/)
})
