// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It pins the HUD's words (Hud.tsx through ../lang/en/hud.ts and hudWords.ts): every English
 * line word for word as the HUD wrote it before its words moved into the catalogs (the browser smoke reads several of
 * them: the For sale chip, the Talk chip's name, the microphone's reader line), the microphone's words held to the
 * letter to microphone.ts (pillWord, pillLabel), whose English the console shows, in every state the pill can be in,
 * the eight bearing words of captions.ts each with its own branch, and the same lines in another language with that
 * language's words and digits.
 * What breaks if it is removed? A reworded HUD line, or a pill that says one state while the console says another,
 * would pass unseen.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { isOpen, phaseWord, pillLabel, pillWord, type MicPhase } from '../04_Connect_Hardware/microphone.ts'
import type { CameraStats, HudPing, SipocSnapshot } from '../05_Observe_Environment/telemetry.ts'
import { englishLines, type MsgKey } from '../lang/catalog.ts'
import { EN } from '../lang/en/index.ts'
import { setLang, stateFor, tr } from '../lang/store.ts'
import { bearingKey, cameraLine, micLabel, micTold, micWord, micWordKey, pingLine, skyWord } from './hudWords.ts'

const read = (p: string): string => readFileSync(new URL(p, import.meta.url), 'utf8')
const english = (): void => setLang(stateFor('en', 'default'))
const NBSP = String.fromCodePoint(0xa0)
const PHASES: readonly MicPhase[] = ['off', 'opening', 'listening', 'speech', 'muted', 'blocked', 'unavailable', 'error']
type Voice = NonNullable<SipocSnapshot['supplier']['voice']>
const voice = (phase: MicPhase, more: Partial<Voice> = {}): Voice => ({ phase, detail: '', speaking: false, path: 'page', words: false, ...more })

/** The reader's line as Hud.tsx wrote it before its words moved into the catalogs. */
function toldBefore(v: Voice): string {
  const state = `Microphone ${phaseWord(v.phase === 'speech' ? 'listening' : v.phase).replace(/^Mic /, '').toLowerCase()}`
  if (!isOpen(v.phase)) return state
  if (v.words) return `${state}, words on-device`
  const note = (v.note ?? '').replace(/(\d+)%/, (_, n: string) => `${Math.floor(Number(n) / 10) * 10}%`)
  return note ? `${state}, ${note}` : state
}

test('the microphone\'s words are microphone.ts\'s to the letter, in every state the pill can be in', () => {
  english()
  for (const phase of PHASES) {
    for (const speaking of [false, true]) {
      for (const silent of [false, true]) {
        for (const hushed of [false, true]) {
          const at = `${phase} speaking=${speaking} silent=${silent} hushed=${hushed}`
          assert.equal(micWord(phase, speaking, silent, hushed), pillWord(phase, speaking, silent, hushed), at)
          for (const detail of ['', 'no sound is arriving']) {
            for (const key of ['V', 'R3']) assert.equal(micLabel(phase, speaking, detail, key, silent, hushed), pillLabel(phase, speaking, detail, key, silent, hushed), `${at} ${detail} ${key}`)
          }
        }
      }
    }
  }
  assert.equal(micWordKey('speech', true), 'speaking', 'Sloane speaking over an open device')
  assert.equal(micWordKey('muted', true), 'muted', 'never over a shut one')
})

test('the screen reader\'s line for the microphone is the HUD\'s as it was, in every state', () => {
  english()
  for (const phase of PHASES) {
    for (const words of [false, true]) {
      for (const note of [undefined, '', 'no words', 'words 47%']) {
        const v = voice(phase, { words, note })
        assert.equal(micTold(v), toldBefore(v), `${phase} words=${words} note=${note}`)
      }
    }
  }
  assert.equal(micTold(voice('listening', { note: 'words 47%' })), 'Microphone listening, words 40%', 'a download is told in tens')
  assert.equal(micTold(voice('speech')), 'Microphone listening', 'not every onset of speech')
})

test('every English line of the HUD, word for word as it was drawn before', () => {
  english()
  const ping = (kind: HudPing['kind'], pick: HudPing['pick'], index: number, distance: number): HudPing => ({ id: 1, kind, pick, index, x: 0, z: 0, age: 0, left: 4, distance, sx: 0.5, sy: 0.5 } as HudPing)
  const cam = (fps: number, shutterS: number, ndStops: number): CameraStats => ({ fps, shutterS, ndStops } as CameraStats)
  const want: [MsgKey, Record<string, string | number>, string][] = [
    ['hud.enterVehicle', {}, 'Enter vehicle'],
    ['hud.garage', {}, 'Garage'],
    ['hud.browse', { shop: 'Corner Books' }, 'Browse Corner Books'],
    ['hud.furnish', { home: 'Harbour Loft' }, 'Furnish Harbour Loft'],
    ['hud.forSale', { home: 'Harbour Loft' }, 'For sale: Harbour Loft'],
    ['hud.forSaleDeed', { home: 'Harbour Loft', level: 3, free: 'no', price: 12500 }, 'For sale: Harbour Loft · Level 3 · 12,500 cr'],
    ['hud.forSaleDeed', { home: 'Harbour Loft', level: 1, free: 'yes', price: 0 }, 'For sale: Harbour Loft · Level 1 · Free'],
    ['hud.captureMouse', {}, 'Click to capture the mouse, or drag to look'],
    ['hud.talkTo', { name: 'Pedestrian 1234 (Rust)' }, 'Talk to Pedestrian 1234 (Rust)'],
    ['hud.talkToWhere', { name: 'Pedestrian 1234 (Rust)', metres: 2, direction: 'ahead-right' }, 'Talk to Pedestrian 1234 (Rust), 2 m ahead right'],
    ['hud.metres', { metres: 2 }, '2 m'],
    ['hud.rec', { clock: '01:05', frames: 1560, source: 'camera' }, 'REC 01:05 · 1,560 frames · camera'],
    ['hud.rec', { clock: '00:00', frames: 1, source: 'camera' }, 'REC 00:00 · 1 frame · camera'],
    ['hud.micOnDevice', {}, 'MIC · on-device'],
    ['hud.ping', { kind: 'go', pick: 'point', index: '-1', distance: 12.4 }, 'go there · a spot · 12 m'],
    ['hud.beacon', { label: 'the nearest parked car', distance: 31.6 }, 'the nearest parked car · 32 m'],
    ['hud.ghostView', { key: 'G' }, 'GHOST VIEW · physics shapes · G to hide'],
    ['hud.renderOff', { command: 'render on' }, 'RENDER OFF · console only · render on'],
    ['hud.heard', { text: 'where is the station' }, 'Heard: where is the station'],
    ['hud.said', { text: 'hello' }, `${String.fromCodePoint(0x201c)}hello${String.fromCodePoint(0x201d)}`],
    ['hud.sky', { sky: 'clear' }, 'Clear'],
    ['hud.population', {}, 'Population'],
    ['hud.vehicles', {}, 'Vehicles'],
    ['hud.waiting', {}, 'Waiting at lights'],
    ['hud.crossing', {}, 'On crosswalks'],
    ['hud.working', {}, 'At work indoors'],
    ['hud.eastWest', {}, 'E–W'],
    ['hud.northSouth', {}, 'N–S'],
    ['hud.light', { light: 'green' }, 'green'],
    ['hud.light', { light: 'amber' }, 'amber'],
    ['hud.light', { light: 'red' }, 'red'],
    ['hud.seconds', { n: 11.6 }, '12s'],
    ['hud.quality', {}, 'Quality'],
    ['hud.auto', {}, 'Auto'],
    ['hud.firstLaw', {}, 'First Law'],
    ['hud.holds', { n: 1234 }, 'holds'],
    ['hud.holds', { n: 1 }, 'hold'],
    ['hud.sensorFlips', {}, 'Sensor flips'],
    ['hud.engine', { camera: 'no', fps: 59.7, ms: 16.74, drawn: 12345, nudges: 3 }, '60 fps · 16.7 ms · 12,345 drawn · 3 safety nudges'],
    ['hud.engine', { camera: 'yes', fps: 120, ms: 8.3, drawn: 0, nudges: 1 }, 'Input 120 Hz · 8.3 ms · 0 drawn · 1 safety nudge'],
    ['hud.camera', { fps: 24, nd: 0.9 }, 'Camera 24 fps · ND 0.90'],
    ['hud.cameraShutter', { fps: 24, shutter: '48', nd: 0.602 }, 'Camera 24 fps · 1/48 s shutter · ND 0.60'],
    ['hud.hal', { detail: 'pad paired' }, 'HAL · pad paired'],
    ['hud.headset', { detail: 'in a session' }, 'Headset · in a session'],
    ['hud.robots', { detail: '2 paired' }, 'Robots · 2 paired'],
    ['hud.kmh', { gear: 'D2' }, 'km/h · D2'],
    ['hud.onFoot', {}, 'On foot'],
    ['hud.travelled', { walked: 0.03, driven: 2.5 }, '0.03 km walked · 2.50 km driven'],
    ['hud.fps', { fps: 29.6 }, '30 fps'],
    ['hud.rate', { camera: 'no', cameraFps: 0, fps: 60, quality: 'Medium', auto: 'yes' }, '60 fps · Medium · auto'],
    ['hud.rate', { camera: 'yes', cameraFps: 24, fps: 60, quality: 'Peak', auto: 'no' }, '24 fps · 60 Hz · Peak'],
    ['hud.lawFlips', { law: 1234, flips: 5 }, 'First Law 1,234 · 5 flips'],
    ['hud.topics', { n: 42 }, 'namespace 42 topics'],
    ['hud.limit', {}, 'MAXIMUM'],
    ['hud.micWord', { word: 'listening' }, 'Listening'],
    ['hud.micState', { word: 'unavailable' }, 'no mic'],
    ['hud.micLabel', { state: 'listening', does: 'mute', key: 'V' }, 'Microphone: listening. Press to mute. Key V.'],
    ['hud.micLabelDetail', { state: 'blocked', detail: 'the browser refused', does: 'open', key: 'V' }, 'Microphone: blocked (the browser refused). Press to listen. Key V.'],
    ['hud.micTold', { state: 'muted' }, 'Microphone muted'],
    ['hud.micToldWords', { state: 'listening' }, 'Microphone listening, words on-device'],
    ['hud.micToldNote', { state: 'listening', note: 'no words' }, 'Microphone listening, no words'],
    ['hud.wordsOnDevice', {}, 'words on-device'],
  ]
  for (const [key, args, line] of want) assert.equal(tr(key, args), line, key)
  const hudLines = englishLines(EN).filter(([k]) => k.startsWith('hud.'))
  assert.deepEqual(hudLines.map(([k]) => k).filter((k) => !want.some(([w]) => w === k)), [], 'every HUD line is pinned here')
  // The lines hudWords.ts builds, as the HUD drew them.
  assert.equal(pingLine(ping('gather', 'person', 1234, 8)), 'gather there · person 1234 · 8 m', 'a person\'s number is a name: never grouped')
  assert.equal(pingLine(ping('look', 'car', 3, 104.5)), 'look there · car 3 · 105 m')
  assert.equal(pingLine(ping('wait', 'pole', 7, 2)), 'wait there · pole 7 · 2 m')
  assert.equal(skyWord(0.8), 'Clear')
  assert.equal(skyWord(0.2), 'Twilight')
  assert.equal(skyWord(0), 'Night')
  assert.equal(cameraLine(cam(24, 1 / 48, 3)), `Camera 24 fps · 1/48 s shutter · ND ${(3 * Math.log10(2)).toFixed(2)}`)
  assert.equal(cameraLine(cam(24, 0, 0)), 'Camera 24 fps · ND 0.00')
})

test('the talk chip\'s eight bearings: each word of captions.ts has its own branch, in English as it was', () => {
  english()
  const src = read('./captions.ts')
  const words = [...(/const WORDS: readonly BearingWord\[\] = Object\.freeze\(\[([^\]]*)\]\)/.exec(src)?.[1] ?? '').matchAll(/'([^']+)'/g)].map((m) => m[1])
  assert.equal(words.length, 8)
  for (const w of words) {
    assert.match(EN.hud.talkToWhere, new RegExp(`[{ ]${bearingKey(w)} \\{${w}\\}`), `${w} has its own branch, not the fallback`)
    assert.equal(tr('hud.talkToWhere', { name: 'Ada', metres: 3, direction: bearingKey(w) }), `Talk to Ada, 3 m ${w}`)
  }
})

test('in another language: its words, its digits, its separators, the names left as they are', () => {
  try {
    setLang(stateFor('fr', 'url'))
    assert.equal(micWord('listening', false), 'À l’écoute')
    assert.equal(micLabel('listening', false, '', 'V'), `Microphone${NBSP}: à l’écoute. Appuyez pour couper. Touche V.`)
    assert.equal(tr('hud.travelled', { walked: 1.5, driven: 1234.567 }), `1,50${NBSP}km à pied · 1${String.fromCodePoint(0x202f)}234,57${NBSP}km en voiture`)
    assert.equal(tr('hud.forSaleDeed', { home: 'Harbour Loft', level: 3, free: 'yes', price: 0 }), `À vendre${NBSP}: Harbour Loft · Niveau 3 · Gratuit`)
    setLang(stateFor('de', 'url'))
    assert.equal(tr('hud.browse', { shop: 'Corner Books' }), 'Corner Books ansehen', 'the name where German puts it')
    assert.equal(tr('hud.engine', { camera: 'no', fps: 60, ms: 16.74, drawn: 12345, nudges: 1 }), '60 fps · 16,7 ms · 12.345 gezeichnet · 1 Sicherheitseingriff')
    assert.equal(pingLine({ kind: 'gather', pick: 'person', index: 1234, distance: 8 } as HudPing), 'dort sammeln · Person 1234 · 8 m')
  } finally {
    english()
  }
})
