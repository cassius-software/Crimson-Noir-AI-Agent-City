// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It pins the city cover's wiring through the page (App.tsx, React over a browser, which no
 * Node test can run), in the style of voiceWiring.test.ts: that the city's meter in a phone loudspeaker's band (the
 * engine's Soundscape.bandLevel()) is read into one CityCover every COVER.pollMs only while the microphone runs
 * without an echo canceller (Microphone.echoOff) and the page is shown, and is stopped on a close, a hide and unmount;
 * that the cover is taken at each start of speech; that a barge-in is held back only while covered and only then;
 * that a sentence that started covered is marked for the page's recogniser before it is read; and that what comes
 * back marked, or what the browser's recogniser hears after a covered start, goes on only if it names Sloane, and then
 * as on main (an open street conversation sees it and ends itself; it never becomes that conversation's turn). It also
 * checks that the pins of the voice and conversation wiring this sits beside are untouched.
 * What breaks if it is removed? The poll could run with the echo canceller on (on every desktop) or never stop, or a
 * refactor could drop the barge guard or the sentence guard, and on Android a chime would again cut Sloane off and
 * become a line to the person in the street, with every unit test green.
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

test('the imports: the cover and its sentence starts from cityCover.ts, the address reading from heard.ts', () => {
  assert.match(APP, /^import \{ CityCover, COVER, CoverStarts \} from '\.\/04_Connect_Hardware\/cityCover\.ts'$/m)
  assert.match(APP, /^import \{ addressesSloane, heardNow \} from '\.\/07_Execute_Actions\/onboarding\/heard\.ts'$/m)
  assert.equal(count(/new CityCover\(/), 1, 'one cover per page')
  assert.equal(count(/new CoverStarts\(/), 1)
  assert.match(APP, /const \[coverStarts\] = useState\(\(\) => new CoverStarts\(\)\)\n(?:\s*\/\/[^\n]*\n)*\s+const coverStartsRef = useRef\(coverStarts\)\n/, 'the shell\'s ear reads the same one through a ref (its deps are pinned by accessWiring.test.ts)')
})

test('the poll: the meter read every COVER.pollMs, only while the microphone runs without an echo canceller and the page is shown; stopped on a close, a hide and unmount', () => {
  const poll = effectAfter(/\n  useEffect\(\(\) => \{\n\s+let poll: number \| null = null\n/)
  assert.match(poll, /if \(!mic\.echoOff \|\| document\.hidden\) \{\n\s+stop\(\)\n\s+if \(!mic\.echoOff\) coverStarts\.reset\(\)\n\s+return\n\s+\}/, 'no echoOff (the canceller on, the microphone closed or muted) or a hidden page: no poll')
  assert.match(poll, /if \(poll === null\) poll = window\.setInterval\(read, COVER\.pollMs\)/)
  assert.match(poll, /const read = \(\): void => \{\n\s+const a = engineRef\.current\?\.audio\n\s+cityCover\.latencyMs = a \? 1000 \* a\.latency : 0\n\s+cityCover\.feed\(performance\.now\(\), a && !\(a\.speaking && speaker\.speaking\) \? a\.bandLevel\(\) : null\)\n\s+\}/, 'the soundscape\'s own meter in the band a phone\'s loudspeaker plays, through the engine\'s public audio; no engine yet is a null reading, and so is a line the speaker says through the soundscape (a provider voice: the detector allows for it, and her words must not cover a barge-in); the output\'s own latency, read at every reading, lengthens the hold')
  assert.equal(count(/cityCover\.latencyMs = /), 1, 'set nowhere else')
  assert.doesNotMatch(poll, /audio\.level\(\)/, 'not the whole band, which the leveller\'s lows fill')
  assert.match(poll, /const stop = \(\): void => \{\n\s+if \(poll !== null\) window\.clearInterval\(poll\)\n\s+poll = null\n\s+cityCover\.reset\(\)\n\s+\}/, 'a stop forgets the floor, so a reopen starts afresh')
  assert.match(poll, /mic\.addEventListener\('change', check\)/, 'every change of the microphone (open, closed, muted) is checked')
  assert.match(poll, /document\.addEventListener\('visibilitychange', check\)/, 'a hide stops it, a show starts it')
  assert.match(poll, /\n\s+check\(\)\n\s+return \(\) => \{\n\s+mic\.removeEventListener\('change', check\)\n\s+mic\.removeEventListener\('speech', onCitySpeech\)\n\s+document\.removeEventListener\('visibilitychange', check\)\n\s+stop\(\)\n\s+coverStarts\.reset\(\)\n\s+\}\n\s+\}, \[mic, speaker, cityCover, coverStarts\]\)$/, 'and on unmount')
  assert.equal(count(/window\.setInterval\(read, COVER\.pollMs\)/), 1, 'one poll')
  assert.equal(count(/cityCover\.feed\(/), 1, 'fed nowhere else')
})

test('the start of speech takes the cover as it stands then, only while echoOff', () => {
  const poll = effectAfter(/\n  useEffect\(\(\) => \{\n\s+let poll: number \| null = null\n/)
  assert.match(poll, /const onCitySpeech = \(ev: Event\) => \{\n\s+const on = \(ev as CustomEvent<boolean>\)\.detail === true\n\s+const now = performance\.now\(\)\n\s+coverStarts\.speech\(now, on, on && mic\.echoOff && cityCover\.covered\(now\)\)\n\s+\}/)
  assert.match(poll, /mic\.addEventListener\('speech', onCitySpeech\)/)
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

test('the sentence guard: a sentence started covered is marked before it is read; marked, it goes on only if it names Sloane, then as on main, and is never a street conversation\'s turn', () => {
  assert.match(APP, /const onCityUtterance = \(ev: Event\) => \{\n\s+const u = \(ev as CustomEvent<MicUtterance>\)\.detail\n\s+if \(coverStartsRef\.current\.utterance\(u\.cut\) && mic\.echoOff\) speech\.cover\(u\.samples\)\n\s+\}\n\s+mic\.addEventListener\('utterance', onCityUtterance\)\n/, 'every sentence passes CoverStarts (it keeps its count), marked only while echoOff')
  assert.ok(APP.indexOf("mic.addEventListener('utterance', onCityUtterance)") < APP.indexOf("mic.addEventListener('utterance', onUtterance)"), 'marked before it is read')
  assert.match(APP, /mic\.removeEventListener\('utterance', onUtterance\)\n\s+mic\.removeEventListener\('utterance', onCityUtterance\)\n/, 'let go with the city')
  // What the page's recogniser read: dropped quietly unless it names Sloane first, before the pill shows it or the recruiter reads it.
  assert.match(APP, /const h = \(ev as CustomEvent<Heard>\)\.detail\n(?:\s*\/\/[^\n]*\n)*\s+if \(h\.covered === true && !addressesSloane\(h\.text\)\) return\n\s+cityRead = h\.covered === true\n\s+said\.text = h\.text\n/)
  // In onHeard, before the echo guard and the conversation: a covered line that does not name Sloane goes nowhere; one
  // that names her goes on as on main, so an open street conversation sees it and ends itself (talk.ts hear never takes
  // a line to her: it ends the conversation and answers false, and greets() refuses one), and she has it.
  assert.match(APP, /const t = \(ev as CustomEvent<\{ transcript: string \}>\)\.detail\.transcript\n(?:\s*\/\/[^\n]*\n)*\s+if \(\(vouched \? cityRead : mic\.echoOff && coverStartsRef\.current\.last\) && !addressesSloane\(t\)\) return\n\s+if \(!vouched && !heardNow\(speaker\.speaking, performance\.now\(\), quietAt\)\) return\n\s+if \(parseRequest\(t\) === null && !talk\?\.hear\(t\)\) setHeard\(\{ id: \+\+heardId, text: t \}\)\n/)
  const guard = APP.slice(APP.indexOf('if ((vouched ? cityRead : mic.echoOff && coverStartsRef.current.last)'), APP.indexOf('if (parseRequest(t) === null && !talk?.hear(t))'))
  assert.ok(guard.length > 0 && guard.indexOf('!addressesSloane(t)) return') > 0, 'a covered line reaches the conversation only past addressesSloane(t)')
  assert.doesNotMatch(guard, /setHeard|talk/, 'no second way to Sloane or to the conversation in the covered guard')
  assert.equal(count(/let cityRead = false/), 1)
  assert.equal(count(/cityRead = /), 2, 'declared, then set only from the recogniser\'s mark')
})

test('the voice and conversation pins this sits beside are as they were', () => {
  assert.equal(count(/talk\?\.hear\(/), 1)
  assert.equal(count(/speech\.read\(/), 1)
  assert.equal(count(/speech\.cover\(/), 1)
  assert.equal(count(/new Microphone\(/), 1)
  assert.match(APP, /const untell = speaker\.onSpeaking\(\(on\) => mic\.setSpeaking\(on\)\)\n\s+const unline = speaker\.onLine\(\(\) => mic\.newLine\(\)\)\n\s+const barge = \(\) => speaker\.stop\(\)\n\s+mic\.addEventListener\('barge', barge\)/)
  assert.match(APP, /untell\(\)\n\s+unline\(\)\n\s+mic\.setSpeaking\(false\)/)
  assert.match(APP, /const u = \(ev as CustomEvent<MicUtterance>\)\.detail\n\s+if \(!heardNow\(speaker\.speaking, performance\.now\(\), quietAt\)\) return\n\s+speech\.read\(u\.samples, u\.cut\)/)
  assert.match(APP, /vouched = true\n\s+try \{ void r\.hear\(h\.text\) \} finally \{ vouched = false \}/)
})
