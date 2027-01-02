// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It pins the city cover's wiring through the page (App.tsx, React over a browser, which no
 * Node test can run), in the style of voiceWiring.test.ts: that the city's meter in a phone loudspeaker's band (the
 * engine's Soundscape.bandLevel()) is read into one CityCover every COVER.pollMs only while the microphone runs
 * without an echo canceller (Microphone.echoOff) and the page is shown, and is stopped on a close, a hide and unmount;
 * that a barge-in is held back only while covered and only then; that the cover reads into nothing else: the shell's
 * ear, which takes the microphone's lines to the recogniser, the street conversation and Sloane, is main's line for line
 * (so a held barge-in leaves her talking, and a line the visitor ends over her is dropped there, as anything said over
 * her is); that the city is told while a microphone hears it, so that it comes back slowly after a voice; and that the
 * manual and the changelog say so. It also checks that the pins of the voice and conversation
 * wiring this sits beside are untouched.
 * What breaks if it is removed? The poll could run with the echo canceller on (on every desktop) or never stop, a
 * refactor could drop the barge guard (on Android a chime would again cut Sloane off), or a guard could creep into the
 * shell's ear and drop the visitor's own lines quietly, with every unit test green.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

const read = (p: string): string => readFileSync(new URL(p, import.meta.url), 'utf8')
const APP = read('../App.tsx')
const count = (re: RegExp): number => (APP.match(new RegExp(re.source, 'g')) ?? []).length

/** The body of the effect that starts with `head` (to its `}, [deps])`). */
function effectAfter(head: RegExp): string {
  const at = APP.search(head)
  assert.ok(at >= 0, `found ${head}`)
  const end = APP.indexOf('\n  }, [', at)
  assert.ok(end > at)
  return APP.slice(at, APP.indexOf('\n', end + 1))
}

test('the import: the cover from cityCover.ts, one per page', () => {
  assert.match(APP, /^import \{ CityCover, COVER \} from '\.\/04_Connect_Hardware\/cityCover\.ts'$/m)
  assert.equal(count(/new CityCover\(/), 1, 'one cover per page')
  assert.match(APP, /const \[cityCover\] = useState\(\(\) => new CityCover\(\)\)\n/)
})

test('the poll: the meter read every COVER.pollMs, only while the microphone runs without an echo canceller and the page is shown; stopped on a close, a hide and unmount', () => {
  const poll = effectAfter(/\n  useEffect\(\(\) => \{\n\s+let poll: number \| null = null\n/)
  assert.match(poll, /if \(!mic\.echoOff \|\| document\.hidden\) \{\n\s+stop\(\)\n\s+return\n\s+\}/, 'no echoOff (the canceller on, the microphone closed or muted) or a hidden page: no poll')
  assert.match(poll, /if \(poll === null\) poll = window\.setInterval\(read, COVER\.pollMs\)/)
  assert.match(poll, /const read = \(\): void => \{\n\s+const a = engineRef\.current\?\.audio\n\s+cityCover\.latencyMs = a \? 1000 \* a\.latency : 0\n\s+cityCover\.feed\(performance\.now\(\), a && !\(a\.speaking && speaker\.speaking\) \? a\.bandLevel\(\) : null\)\n\s+\}/, 'the soundscape\'s own meter in the band a phone\'s loudspeaker plays, through the engine\'s public audio; no engine yet is a null reading, and so is a line the speaker says through the soundscape (a provider voice: the detector allows for it, and her words must not cover a barge-in); the output\'s own latency, read at every reading, lengthens the hold')
  assert.equal(count(/cityCover\.latencyMs = /), 1, 'set nowhere else')
  assert.doesNotMatch(poll, /audio\.level\(\)/, 'not the whole band, which the leveller\'s lows fill')
  assert.match(poll, /const stop = \(\): void => \{\n\s+if \(poll !== null\) window\.clearInterval\(poll\)\n\s+poll = null\n\s+cityCover\.reset\(\)\n\s+\}/, 'a stop forgets the floor, so a reopen starts afresh')
  assert.match(poll, /mic\.addEventListener\('change', check\)/, 'every change of the microphone (open, closed, muted) is checked')
  assert.match(poll, /document\.addEventListener\('visibilitychange', check\)/, 'a hide stops it, a show starts it')
  assert.match(poll, /\n\s+check\(\)\n\s+return \(\) => \{\n\s+mic\.removeEventListener\('change', check\)\n\s+document\.removeEventListener\('visibilitychange', check\)\n\s+stop\(\)\n\s+\}\n\s+\}, \[mic, speaker, cityCover\]\)$/, 'and on unmount')
  assert.equal(count(/window\.setInterval\(read, COVER\.pollMs\)/), 1, 'one poll')
  assert.equal(count(/cityCover\.feed\(/), 1, 'fed nowhere else')
})

test('the barge guard: heard before the barge-in and keeps it from stopping Sloane only while echoOff and covered', () => {
  const barge = effectAfter(/\n  useEffect\(\(\) => \{\n\s+const held = /)
  assert.match(barge, /const held = \(ev: Event\) => \{ if \(mic\.echoOff && cityCover\.covered\(performance\.now\(\)\)\) ev\.stopImmediatePropagation\(\) \}\n\s+mic\.addEventListener\('barge', held\)\n\s+const untell = /, 'added before the listener that stops her, so it is heard first')
  assert.match(barge, /const barge = \(\) => speaker\.stop\(\)\n\s+mic\.addEventListener\('barge', barge\)/, 'the barge-in itself as it was')
  assert.ok(barge.indexOf("mic.addEventListener('barge', held)") < barge.indexOf("mic.addEventListener('barge', barge)"))
  assert.match(barge, /mic\.removeEventListener\('barge', barge\)\n\s+mic\.removeEventListener\('barge', held\)\n\s+\}\n\s+\}, \[mic, speaker, cityCover\]\)$/)
  assert.equal(count(/ev\.stopImmediatePropagation\(\)/), 1)
  assert.equal(count(/mic\.addEventListener\('barge', /), 2, 'the guard and the barge-in, nothing else')
})

test('while the microphone hears the city the city is told so: every player\'s, on every change of the microphone and as the engine comes', () => {
  const told = effectAfter(/\n  useEffect\(\(\) => \{\n\s+if \(!engine\) return\n\s+const tell = \(\) => engine\.setOverheard/)
  assert.match(told, /const tell = \(\) => engine\.setOverheard\(mic\.echoOff\)\n\s+mic\.addEventListener\('change', tell\)\n\s+tell\(\)\n\s+return \(\) => mic\.removeEventListener\('change', tell\)\n\s+\}, \[engine, mic\]\)$/)
  assert.equal(count(/setOverheard\(/), 1, 'told in one place')
  assert.match(read('./engine.ts'), /\n  setOverheard\(on: boolean\): void \{\n\s+for \(const v of this\.views\) v\.audio\.setOverheard\(on\)\n\s+\}\n/, 'one context, one loudspeaker, however many play')
})

test('the cover is read by the barge guard alone, and the shell\'s ear (recogniser, street conversation, Sloane) is as on main', () => {
  assert.equal(count(/cityCover\.covered\(/), 1, 'read by the barge guard alone')
  assert.equal(count(/\bcityCover\b(?!\.ts)/), 7, 'made once, fed, timed and reset by the poll, read by the barge guard, and in the two effects\' deps: nowhere else')
  // The shell's ear, from the microphone's sentence to what either recogniser heard, line for line as on main.
  const EAR = new RegExp([
    /const unquiet = speaker\.onSpeaking\(\(on\) => \{ if \(!on && !mic\.speech\) quietAt = performance\.now\(\) \}\)\n/,
    /(?:\s*\/\/[^\n]*\n)*/,
    /\s+const onUtterance = \(ev: Event\) => \{\n/,
    /\s+const u = \(ev as CustomEvent<MicUtterance>\)\.detail\n/,
    /\s+if \(!heardNow\(speaker\.speaking, performance\.now\(\), quietAt\)\) return\n/,
    /\s+speech\.read\(u\.samples, u\.cut\)\n/,
    /\s+\}\n/,
    /\s+mic\.addEventListener\('utterance', onUtterance\)\n/,
    /\s+let vouched = false\n/,
    /\s+const onHeard = \(ev: Event\) => \{\n/,
    /\s+const t = \(ev as CustomEvent<\{ transcript: string \}>\)\.detail\.transcript\n/,
    /\s+if \(!vouched && !heardNow\(speaker\.speaking, performance\.now\(\), quietAt\)\) return\n/,
    /\s+if \(parseRequest\(t\) === null && !talk\?\.hear\(t\)\) setHeard\(\{ id: \+\+heardId, text: t \}\)\n/,
    /\s+\}\n/,
    /\s+r\.addEventListener\('heard', onHeard\)\n/,
    /(?:\s*\/\/[^\n]*\n)*/,
    /\s+const onSpeechHeard = \(ev: Event\) => \{\n/,
    /\s+const h = \(ev as CustomEvent<Heard>\)\.detail\n/,
    /\s+said\.text = h\.text\n/,
    /\s+said\.at = performance\.now\(\)\n/,
    /\s+said\.n\+\+\n/,
    /\s+vouched = true\n/,
    /\s+try \{ void r\.hear\(h\.text\) \} finally \{ vouched = false \}\n/,
    /\s+\}\n/,
    /\s+speech\.addEventListener\('heard', onSpeechHeard\)\n/,
  ].map((r) => r.source).join(''))
  assert.match(APP, EAR)
  assert.equal(count(/mic\.addEventListener\('utterance', /), 1, 'one listener takes the microphone\'s sentences, and it reads them all')
  assert.equal(count(/speech\.addEventListener\('heard', /), 1)
  assert.equal(count(/r\.addEventListener\('heard', /), 1)
})

/** The manual's paragraph on the city cover and the changelog's bullet for it, white space folded. */
function coverDocs(): { manual: string; changelog: string } {
  const fold = (s: string): string => s.replace(/\s+/g, ' ')
  const manual = read('../../MANUAL.md')
  const at = manual.indexOf('**The city cover**')
  assert.ok(at >= 0, 'the manual has the city cover')
  const changes = read('../../CHANGELOG.md')
  const unreleased = changes.slice(changes.indexOf('## [Unreleased]'), changes.indexOf('\n## [', changes.indexOf('## [Unreleased]') + 1))
  const from = unreleased.indexOf('- **On Android a sharp sound of the city is kept from cutting Sloane off.**')
  assert.ok(from >= 0, 'the changelog has the city cover under Unreleased')
  const to = unreleased.indexOf('\n- **', from + 1)
  return {
    manual: fold(manual.slice(at, manual.indexOf('\n- **', at))),
    changelog: fold(unreleased.slice(from, to < 0 ? undefined : to)),
  }
}

test('the manual and the changelog say that a barge-in the cover holds back leaves her talking, and that what the visitor says over her then is not heard', () => {
  // The shell's ear is main's (above): what ends while she speaks is not read (heardNow), and a held barge-in is what
  // keeps her speaking. Measured on the shipped code: of 86 of the visitor's 2,152 barge-ins held back, 80 had a
  // sentence, and every one of the 80 ended while her line still played (102 and 88 with the hold lengthened by the
  // whole sound path).
  for (const [name, doc] of Object.entries(coverDocs())) {
    assert.doesNotMatch(doc, /every (?:heard )?line (?:it hears )?goes on as (?:it would without the cover|before)/, `${name}: not every heard line goes on`)
    assert.doesNotMatch(doc, /Nothing else (?:is held back|changes)/, `${name}: the words of a held barge-in are held back too`)
    assert.match(doc, /she keeps talking/, name)
    assert.match(doc, /is not heard, as nothing said over her is/, name)
    assert.match(doc, /80 of them/, `${name}: the measured count of lost lines`)
  }
})

test('the manual and the changelog say that while a provider voice plays her line nothing is read, so a sharp city sound can still cut her off', () => {
  // The poll feeds no reading while the soundscape speaks and the speaker says a line (above): a provider voice's line
  // through the city's own sound, the whole of it. A barge-in can only come while she speaks, so with a provider voice
  // the guard does not act; the 62 false barge-ins held back were measured with her voice kept off the city's meter, as
  // the browser's own voice is.
  for (const [name, doc] of Object.entries(coverDocs())) {
    assert.match(doc, /provider voice[^.]*the meter cannot tell her from the city, so nothing is read while such a line plays/, name)
    assert.match(doc, /a sharp (?:sound of the city|city sound) can still cut her off then/, name)
    assert.match(doc, /works with the browser's own voice/, name)
    assert.match(doc, /kept out of the city's meter as the browser's own voice is/, `${name}: how the 62 were measured`)
  }
})

test('the voice and conversation pins this sits beside are as they were', () => {
  assert.equal(count(/talk\?\.hear\(/), 1)
  assert.equal(count(/speech\.read\(/), 1)
  assert.equal(count(/new Microphone\(/), 1)
  assert.match(APP, /const untell = speaker\.onSpeaking\(\(on\) => mic\.setSpeaking\(on\)\)\n\s+const unline = speaker\.onLine\(\(\) => mic\.newLine\(\)\)\n\s+const barge = \(\) => speaker\.stop\(\)\n\s+mic\.addEventListener\('barge', barge\)/)
  assert.match(APP, /untell\(\)\n\s+unline\(\)\n\s+mic\.setSpeaking\(false\)/)
  assert.match(APP, /const u = \(ev as CustomEvent<MicUtterance>\)\.detail\n\s+if \(!heardNow\(speaker\.speaking, performance\.now\(\), quietAt\)\) return\n\s+speech\.read\(u\.samples, u\.cut\)/)
  assert.match(APP, /vouched = true\n\s+try \{ void r\.hear\(h\.text\) \} finally \{ vouched = false \}/)
})
