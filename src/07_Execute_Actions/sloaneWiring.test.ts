// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? How Sloane is set (08_Swarm/sloaneSelf.ts) reaches the player through React no Node test
 * can run: their tab on the wardrobe card (SloaneEditor.tsx), the concierge card (Concierge.tsx), and App, which holds
 * the one record and hands it to the voice, the conversation, the watch over a first visitor and both consoles. These
 * are pins on that wiring, read as text: one record and nothing that copies it; every press sets one field of it;
 * every line of Sloane's on the card is in the manners set; a line about someone in trouble waits for nothing; words
 * that stand apart are kept by no conversation; no line of the product calls Sloane she or he, whose pronouns are the
 * player's to set; and wherever somebody of the city speaks, a plain word says that they are software. What a browser
 * must show is the smoke test's (tools/browser/smoke.mjs), whose selectors are pinned too.
 * What breaks if it is removed? The tab could set a copy nobody reads, a card could lose the word "software", or Send
 * could hold back a call for help until a reply has finished, with every other test green.
 */
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import ts from 'typescript'

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8')
/** A source's code: block comments and whole-line comments taken out, so a word in a comment is not taken for code. */
const code = (text: string) => text.replace(/\{?\/\*[\s\S]*?\*\/\}?/g, '').replace(/^\s*\/\/.*$/gm, '')
const count = (text: string, part: string) => text.split(part).length - 1

const APP = code(read('../App.tsx'))
const CARD = code(read('./Concierge.tsx'))
const WARDROBE = code(read('./Customizer.tsx'))
const TAB = code(read('./SloaneEditor.tsx'))
const SMOKE = read('../../tools/browser/smoke.mjs')

test('the page holds one record of Sloane, made before anyone speaks, and hands it to the voice, the talk, the cards and the console', () => {
  assert.equal(count(APP, 'new SloaneStore('), 2, 'the city\'s, and the console alone\'s')
  assert.match(APP, /const \[sloaneIs\] = useState\(\(\) => new SloaneStore\(\)\)/)
  assert.match(APP, /new ConciergeSpeaker\(\{[^\n]*profile: \(\) => sloaneIs\.now\(\)\.voice \}\)/, 'read at every line, not once')
  assert.match(APP, /sloaneChat\(mind, \(\) => local\.settings\(\)\.provider !== 'scripted', 'city', \{ self: sloaneIs \}\)/)
  assert.match(APP, /sloaneVoice\(mind, SLOANE_REWORD_MS, [^\n]*, sloaneIs\.now\)/)
  assert.equal(count(APP, 'sloane: selfBridge(sloaneIs)'), 2, 'both consoles')
  assert.match(APP, /const self = useSyncExternalStore\(sloaneIs\.onChange, sloaneIs\.now, sloaneIs\.now\)/, 'the cards are drawn again at every change')
  // The console alone has them too, and no city's.
  const tty = APP.slice(APP.indexOf('function ttyBridge('), APP.indexOf('\n}\n', APP.indexOf('function ttyBridge(')))
  assert.match(tty, /self: sloaneIs,\n\s+sloane: selfBridge\(sloaneIs\),/)
})

test('set to speak only when asked, Sloane neither watches a first visitor nor shows a tip that was on its way', () => {
  assert.match(APP, /useMentor\(\{ active: mentored && veilDone && !walking && !talking && self\.first === 'yes', /)
  assert.match(APP, /nudge=\{self\.first === 'yes' \? nudge : null\}/)
  assert.match(CARD, /\} else if \(view === 'nudge' && !nudge\) settle\(\)/, 'one already on the card is put away')
})

test('the wardrobe card has a tab for Sloane, which their own card opens each time it is asked to', () => {
  assert.match(APP, /const openSelf = useCallback\(\(\) => \{ setSelfAsks\(\(n\) => n \+ 1\); openLook\(\) \}, \[openLook\]\)/)
  assert.match(APP, /self=\{self\}\n\s+onSelf=\{openSelf\}/)
  assert.match(APP, /sloane=\{sloaneIs\}\n\s+onHearSloane=\{onHearSloane\}\n\s+sloaneAsks=\{selfAsks\}/)
  assert.match(APP, /const onHearSloane = useCallback\(\(line: string\) => \{ void speaker\.speak\(line, undefined, true\) \}, \[speaker\]\)/, 'asked to be heard, so the switch does not apply')
  assert.match(WARDROBE, /const SLOANE_TAB = ' sloane'/, 'a name no agent can have: names are kept trimmed')
  assert.match(WARDROBE, /<button type="button" role="tab" aria-selected=\{theirs\} aria-label=\{`\$\{CONCIERGE_NAME\}, the concierge`\} onClick=\{\(\) => setTab\(SLOANE_TAB\)\}[^\n]* data-sloane-tab>/)
  assert.equal(count(WARDROBE, '<SloaneEditor'), 1)
  assert.match(CARD, /\{onSelf && \(\n\s+<button type="button" onClick=\{onSelf\} className=\{link\} data-action="self">\n\s+Change how \{SLOANE\.name\} talks\n/)
})

test('every press on the tab hands the record one field, or puts it all back; the tab keeps only which question it shows', () => {
  const handed = [...TAB.matchAll(/on(?:Click|Change)=\{\((?:next)?\) => ([^}]*)\}/g)].map((m) => m[1])
  assert.deepEqual(handed, ['onHear(line)', 'setTurn(turn + 1)', 'store.set(dial, stop)', "store.set('voice', p.name)", "store.set('pronouns', p)", "store.set('nature', next)", 'store.reset()'])
  assert.deepEqual(TAB.match(/use(?:State|Effect|Ref|Memo|LayoutEffect|Reducer|Context|SyncExternalStore)\(/g), ['useSyncExternalStore(', 'useState('])
  assert.doesNotMatch(TAB, /localStorage|sessionStorage|fetch\(|Date\b|Math\.random/)
  // The sample is the very line the conversation would give, and it is that line the button says.
  assert.match(TAB, /const line = selfAnswer\(ask, self\)/)
  assert.match(TAB, /<div aria-live="polite">\n\s+<p [^\n]*>“\{asked\}”<\/p>\n\s+<p [^\n]* data-sloane-says>\{typeset\(line\)\}<\/p>\n\s+<\/div>/, 'a new question is told with its answer')
  // What the tab promises about the dials.
  assert.match(TAB, /Nothing here changes that \{CONCIERGE_NAME\} is software and says so, or what someone who needs help is told\. All of it is kept on this device; a language model you set up to write for \{CONCIERGE_NAME\} is told what you chose\./)
})

test('every control on the tab is a button in a labelled group that says what is chosen', () => {
  assert.doesNotMatch(TAB, /<(?:select|option|input|textarea|a|svg|img)\b/)
  const buttons = TAB.match(/<button\b[^\n]*/g) ?? []
  assert.equal(buttons.length, 6)
  for (const b of buttons) assert.match(b, /^<button (?:key=\{[\w.]+\} )?type="button" /, b.slice(0, 80))
  assert.equal(buttons.filter((b) => /role="radio" aria-checked=\{/.test(b)).length, 3)
  const groups = TAB.match(/<div\b[^\n]*role="radiogroup"[^\n]*/g) ?? []
  assert.equal(groups.length, 3)
  for (const g of groups) assert.match(g, / aria-label=(?:"[^"]+"|\{name\})/)
  assert.match(TAB, /<div className="@container" /, 'the card\'s own width decides, so a larger text size does too')
})

test('on the concierge card every line of Sloane\'s is in the manners set, and the player\'s own words are left alone', () => {
  assert.match(CARD, /const say = \(words: string\): string => inManners\(words, self\)/)
  assert.match(CARD, /const spoken = say\(words\)\n\s+const spokenKey = [^\n]* : words\n/, 'what is said aloud too, and other manners do not say it again')
  // The lines the card is drawn with: all through `say`, but for the two with no contraction in them.
  const line = CARD.slice(CARD.indexOf('const line: ReactNode ='), CARD.indexOf("const wide = layout === 'wide'", CARD.indexOf('const line: ReactNode =')))
  for (const row of line.split('\n').filter((l) => /['’](?:m|s|ll|re|ve|t|d)\b/.test(l.replace(/'(?:ask|goal|help|nudge|new|renamed|back)'/g, '')))) assert.match(row, /say\(|^\s+: '/, row.trim())
  assert.match(CARD, /\{say\('or tell me what you’d like the city to do'\)\}/)
  assert.doesNotMatch(CARD, /say\((?:draft|text|said)\)/)
})

test('a line about someone in trouble waits for no reply, and one the screen stops is kept by no conversation', () => {
  assert.equal(count(CARD, 'replying && !asksCare('), 4, 'typed, heard, heard from the chip, and the Send button')
  assert.doesNotMatch(CARD, /disabled=\{replying\}|chat && replying\)/, 'no way left where it would wait')
  assert.match(CARD, /<button type="submit" disabled=\{replying && !asksCare\(draft\)\}/, 'a disabled Send would stop Enter too')
  assert.match(CARD, /turnsRef\.current = r\.apart \? turnsRef\.current\.slice\(0, -1\) : \[/)
})

test('with a question of the city\'s open, a line about Sloane is answered over it and the question waits; someone in trouble has the card alone', () => {
  const reply = CARD.slice(CARD.indexOf('const reply = (text: string) => {'), CARD.indexOf('const submitGoal = '))
  const at = (part: string): number => { const i = reply.indexOf(part); assert.ok(i > 0, part); return i }
  const alone = at('if (!whys || !step || asksCare(text)) {')
  const over = at('if (sloaneAsk(text, true) !== null || (changedLast.current && takesBack(text))) {')
  assert.ok(alone < over && over < at('whys.answer(text)'), 'trouble first, then what is Sloane\'s, and only then an answer')
  assert.match(reply, /const own = chat\?\.own\?\.\(turns\) \?\? null\n\s+if \(own === null\) \{\n\s+startGoal\(text\)\n\s+return/, 'where the page has no answer of its own it is talk')
  assert.match(reply, /setDialogue\(\{ \.\.\.dialogue, aside: own\.kind === 'said' \? own\.text : REFUSED_ASIDE \}\)/, 'the question, its chips and its field stand')
  assert.match(reply, /turnsRef\.current = \[\.\.\.turns, \{ who: 'sloane' as const, text: own\.text \}\]\.slice\(-TALK_KEPT\)/, 'and it is part of the conversation')
  // Every other way on sets a dialogue with no aside in it.
  assert.equal(count(CARD, 'aside:'), 1)
  assert.match(CARD, /setDialogue\(\{ whys, step, brief, applied: done \}\)/)
  // Shown above the question, and said before it.
  assert.match(CARD, /view === 'goal' && step && dialogue\.aside \? <>\{say\(dialogue\.aside\)\} <span className="[^"]*\bblock\b[^"]*" data-waiting-question>\{say\(step\.question\)\}<\/span><\/>/)
  assert.match(CARD, /dialogue\.aside \? `\$\{dialogue\.aside\} \$\{dialogue\.step\.question\}` : dialogue\.step\.question/)
})

test('"undo that" is Sloane\'s only as the next thing said after a change to how they talk, whatever the card shows by then', () => {
  assert.equal(count(CARD, 'changedLast.current = '), 3)
  assert.match(CARD, /changedLast\.current = justChanged\(turnsRef\.current\)\n\s+askTurns\(turnsRef\.current\)/, 'every turn of the conversation says whether it was one')
  assert.match(CARD, /changedLast\.current = justChanged\(turns\)\n/, 'and so does one over a question')
  assert.match(CARD, /\} else \{\n\s+changedLast\.current = false\n/, 'a goal is the last thing said, so the words are about that')
})

test('wherever somebody of the city speaks, a plain word beside their name says they are software', () => {
  assert.match(CARD, /data-concierge-is><span>Software concierge<\/span> <span className="relative whitespace-nowrap"><span className="absolute [^"]*">·<\/span> \{self\.pronouns === 'any' \? 'any pronouns' : self\.pronouns\}<\/span><\/span>/)
  const head = CARD.slice(CARD.lastIndexOf('<div', CARD.indexOf('data-concierge-is')), CARD.indexOf('data-concierge-is'))
  assert.match(head, /^<div className="[^"]*\bflex-wrap\b/, 'the words take the lines under the name where there is no room beside it')
  assert.doesNotMatch(head, /truncate|line-clamp|overflow-hidden/, 'and are never cut short')
  const street = code(read('./TalkLayer.tsx'))
  assert.match(street, /<span data-talk="software">software character<\/span>/)
  const before = street.slice(0, street.indexOf('data-talk="software"'))
  assert.doesNotMatch(before.slice(before.lastIndexOf('<span className={`block')), /truncate/, 'and the line it ends is never cut short')
  assert.match(code(read('./onboarding/Onboarding.tsx')), /your guide · software character/)
  const walk = code(read('./onboarding/FirstWalk.tsx'))
  assert.match(walk, /const SPEAKER = `\$\{CONCIERGE_NAME\} \(software\)`/)
  assert.equal(count(walk, '{SPEAKER}: '), 2, 'on the first walk\'s card, and to a screen reader beside its strip')
  assert.match(WARDROBE, /and software like everyone in it/)
})

test('no line of the product gives Sloane a pronoun of its own: theirs are the player\'s to set', () => {
  const files = (dir: string): string[] => readdirSync(new URL(dir, import.meta.url), { withFileTypes: true })
    .flatMap((d) => d.isDirectory() ? files(`${dir}${d.name}/`) : /(?<!\.test)\.tsx?$/.test(d.name) ? [`${dir}${d.name}`] : [])
  const GIVEN = /\b(?:she|her|hers|herself|he|him|his|himself)\b/i
  const found: string[] = []
  let seen = 0
  for (const file of files('../')) {
    const text = read(file)
    if (!text.includes('Sloane') || !GIVEN.test(code(text))) continue
    seen++
    const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS)
    const walk = (n: ts.Node): void => {
      const said = ts.isStringLiteralLike(n) || ts.isJsxText(n) ? n.text : ts.isTemplateExpression(n) ? [n.head, ...n.templateSpans.map((t) => t.literal)].map((t) => t.text).join('…') : ''
      // A pattern's alternatives and a lone word ('she/her', a stop word) are not something the page says.
      if (said.trim().includes(' ') && !/\||\(\?/.test(said) && GIVEN.test(said)) found.push(said)
      ts.forEachChild(n, walk)
    }
    walk(sf)
  }
  assert.ok(seen >= 4, 'the page\'s sources were read')
  assert.deepEqual(found, ['Steady as she goes.'], 'a sailor\'s phrase of the street\'s (natureTalk.ts), about nobody')
})

test('the browser check presses what the tab draws: every selector it reads is an attribute here', () => {
  const asked = new Set([...SMOKE.matchAll(/\[(data-sloane(?:-[a-z]+)*)[\]=]/g)].map((m) => m[1]))
  assert.ok(asked.size >= 6, `the browser check reads ${asked.size} of them`)
  for (const attr of asked) assert.match(TAB + WARDROBE, new RegExp(` ${attr}(?:=|>| )`), attr)
  for (const action of ['sloane-ask', 'sloane-reset']) {
    assert.ok(TAB.includes(`data-action="${action}"`), action)
    assert.ok(SMOKE.includes(`[data-action="${action}"]`), action)
  }
})
