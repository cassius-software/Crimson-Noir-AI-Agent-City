// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the evidence for the conversation panel's field and place (TalkLayer.tsx over
 * talkField.ts), which Node cannot render. The field's rules run here for real: a line sent with Enter leaves the
 * controller an empty, unfocused field even though the blur that lets go of the keyboard fires inside the send; a
 * focus request moves the keyboard off a focused button but never out of another text field; Esc from anywhere but a
 * text field finishes (a draft cleared first, heard with the field's real focus, so the idle close still comes); the
 * repeats of a key held as the field took the keyboard type nothing.
 * The panel is then pinned at its source: it uses those rules (the blur and focus read the kept text, Esc listens on
 * the page, the focus request asks mayFocus, the field's keys pass the gate), names the pad hand's talk button, stands
 * in places of its own clear of Sloane's chip (under it upright, left of it on a wide screen, her chip tucked away
 * where no band holds a conversation, and back when it closes), above the HUD's captions, with every window length
 * divided by the text size's zoom, and as a column whose head and field never give way; her chip is never wider than
 * the frame. On a wide screen at a large text size: her card is such a column too (its licence notice in the Controls
 * list where the window is short at the zoom), her chip never passes the frame's top, the captions keep their place
 * with the panel above them (or step aside), and the microphone's pill has a stand-in in the panel's head wherever the
 * panel lies over it, asked again as the pill grows and held there until the panel goes or moves; her chip's band is
 * measured before a conversation opens. Three of these run for real in a fake page: the captions' latch letting go as
 * the window, the text size or the caption size changes; the stand-in, held only from an overlap still there once the
 * panel has come to rest, never from a box read before its place was drawn, asked afresh as the text size changes, and
 * moved before the paint where a ResizeObserver asks; and the line reader read twice in idle moments, once a page.
 * What breaks if it is removed? A conversation that never closes for being idle after a typed line, T that leaves the
 * keyboard on a button so the letters fire the city's keys, an Esc keycap that does nothing after a sent line, a field
 * filling with t's, a left-handed player told to press a dead button, the panel back over Sloane's chip or the
 * captions, or her chip off the edge of a phone at a large text size, all with every other test green; on a desktop at
 * 200 % text her goal field below her card's foot or her lines a sliver over it, her chip off the top, captions lifted
 * off the frame's top and under the panel, the microphone's switch under the panel or hopping in and out of its head
 * with every sentence heard, or kept in the head of a panel clear of the minimap after a conversation at another text
 * size, a phone turned or the Menu's Text size changed mid-conversation, a widened pill under the panel for a frame, a
 * first sent line waiting on the line reader's patterns, and a conversation placed for another window or caption size,
 * dropping as its first caption comes.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { Script, createContext } from 'node:vm'
import ts from 'typescript'
import { intentOf } from '../08_Swarm/talkLines.ts'
import { nextFootPeak } from './footPeak.ts'
import { escapeAction, FieldDraft, mayFocus, RepeatGate } from './talkField.ts'

const read = (rel: string): string => readFileSync(new URL(rel, import.meta.url), 'utf8')
const LAYER = read('./TalkLayer.tsx')
const CONCIERGE = read('./Concierge.tsx')
const HUD = read('./Hud.tsx')
const SLOT = read('./talkMicSlot.ts')
const CSS = read('../index.css')
const between = (src: string, from: string, to: string): string => {
  const a = src.indexOf(from), b = src.indexOf(to, a + from.length)
  assert.ok(a >= 0 && b > a, `missing ${from} … ${to}`)
  return src.slice(a, b)
}

/** A controller's view of the field (talk.ts setDraft): idle only with an empty, unfocused field. */
function sink() {
  const calls: [string, boolean][] = []
  return {
    calls,
    setDraft(text: string, focused: boolean) { calls.push([text, focused]) },
    get last() { return calls[calls.length - 1] },
    get idle() { const l = calls[calls.length - 1]; return !l || (l[0] === '' && !l[1]) },
  }
}

test('a line sent with Enter on a keyboard leaves the controller an empty, unfocused field, though the field blurs inside the send', () => {
  const s = sink()
  const keep = new FieldDraft(s)
  keep.focus()
  keep.type('what do you do all day?')
  assert.deepEqual(s.last, ['what do you do all day?', true])
  // The browser fires the blur at once, inside the handler that sends, before React has drawn the empty field.
  let focused = true
  keep.sent(() => { focused = false; keep.blur() }, () => focused)
  assert.equal(keep.text, '')
  assert.ok(s.calls.slice(-2).every(([text]) => text === ''), `the line just sent never comes back as a draft: ${JSON.stringify(s.calls)}`)
  assert.deepEqual(s.last, ['', false])
  assert.ok(s.idle, 'idle again: the minute without anything going on and the 6 m walk-away both count')
})

test('a line sent by touch (the field keeps the keyboard) leaves an empty, focused field; typing and Esc are heard as they happen', () => {
  const s = sink()
  const keep = new FieldDraft(s)
  keep.type('hi')
  keep.sent(() => {}, () => true)
  assert.deepEqual(s.last, ['', true])
  keep.type('and you?')
  keep.blur()
  assert.deepEqual(s.last, ['and you?', false], 'a blur with a draft keeps it: not idle while something is typed')
  keep.focus()
  assert.deepEqual(s.last, ['and you?', true])
  // The field's own Esc (it holds the keyboard): heard as typed into, focused.
  keep.type('')
  assert.deepEqual(s.last, ['', true])
})

test('Esc on the page with a draft but the field let go (Tab to Send, a click on the city) clears it unfocused: the idle close still comes', () => {
  const s = sink()
  const keep = new FieldDraft(s)
  keep.focus()
  keep.type('hel')
  keep.blur()
  assert.deepEqual(s.last, ['hel', false], 'not idle while a draft stands')
  // escapeAction says 'clear' (the Esc came from the Send button), and the panel clears with the field's real focus.
  keep.clear(false)
  assert.equal(keep.text, '')
  assert.deepEqual(s.last, ['', false])
  assert.ok(s.idle, 'an empty field nobody is in: the minute without anything going on and the 6 m walk-away both count')
  // From a page Esc while the field still holds the keyboard (none reaches the page then, but the report stays true).
  keep.type('again')
  keep.clear(true)
  assert.deepEqual(s.last, ['', true])
})

test('a focus request takes the keyboard from the page, the canvas, a focused button or the panel, never from another text field', () => {
  const el = (tagName: string, more: object = {}) => ({ tagName, ...more }) as unknown as Element
  const outside = () => false
  assert.equal(mayFocus(null, outside), true)
  assert.equal(mayFocus(el('BODY'), outside), true)
  assert.equal(mayFocus(el('CANVAS'), outside), true)
  assert.equal(mayFocus(el('BUTTON'), outside), true, 'a clicked microphone pill keeps focus in most browsers: it gives way')
  assert.equal(mayFocus(el('A'), outside), true)
  assert.equal(mayFocus(el('INPUT'), outside), false, 'the console\'s prompt or another field keeps the keyboard')
  assert.equal(mayFocus(el('TEXTAREA'), outside), false)
  assert.equal(mayFocus(el('SELECT'), outside), false)
  assert.equal(mayFocus(el('DIV', { isContentEditable: true }), outside), false)
  assert.equal(mayFocus(el('INPUT'), () => true), true, 'the panel\'s own field or buttons')
})

test('Esc from anywhere but a text field finishes the conversation, a draft cleared first; a field\'s, an input method\'s or a handled Esc is left', () => {
  const key = (p: Partial<{ key: string; defaultPrevented: boolean; isComposing: boolean; target: unknown }>) =>
    ({ key: 'Escape', defaultPrevented: false, isComposing: false, target: { tagName: 'BODY' }, ...p }) as Parameters<typeof escapeAction>[0]
  assert.equal(escapeAction(key({}), ''), 'end', 'after a sent line the field has let go: Esc on the page ends')
  assert.equal(escapeAction(key({ target: { tagName: 'CANVAS' } }), ''), 'end')
  assert.equal(escapeAction(key({ target: { tagName: 'BUTTON' } }), ''), 'end', 'with the Talk chip or Done focused')
  assert.equal(escapeAction(key({ target: null }), ''), 'end')
  assert.equal(escapeAction(key({}), 'half a line'), 'clear', 'as in the field: a draft goes first')
  assert.equal(escapeAction(key({ target: { tagName: 'INPUT' } }), ''), null, 'the field handles its own Esc, and another field keeps its')
  assert.equal(escapeAction(key({ defaultPrevented: true }), ''), null)
  assert.equal(escapeAction(key({ isComposing: true }), ''), null)
  assert.equal(escapeAction(key({ key: 'Enter' }), ''), null)
})

test('the repeats of a key held as the field took the keyboard type nothing; a fresh press lets repeats through again', () => {
  const gate = new RepeatGate()
  assert.equal(gate.pass(true), true, 'a key held in a field the player clicked into still repeats')
  gate.focused()
  for (let i = 0; i < 5; i++) assert.equal(gate.pass(true), false, 'T held past the repeat delay: no t\'s')
  assert.equal(gate.pass(false), true, 'a new key typed')
  assert.equal(gate.pass(true), true, 'and held: it repeats')
  gate.focused()
  assert.equal(gate.pass(true), false, 'a later focus request holds them again')
})

test('the panel keeps its field by those rules: the kept text on focus, blur and send, Esc on the page, mayFocus and the gate', () => {
  const conv = between(LAYER, 'function Conversation(', '\n  return (\n')
  assert.match(LAYER, /onFocus=\{\(\) => keep\.focus\(\)\}/)
  assert.match(LAYER, /onBlur=\{\(\) => keep\.blur\(\)\}/, 'the blur reads the kept text, never a render\'s')
  assert.doesNotMatch(LAYER, /talk\.setDraft\(/, 'every report goes through FieldDraft')
  assert.match(conv, /keep\.sent\(\(\) => \{ if \(family === 'keyboard'\) field\.current\?\.blur\(\) \}, \(\) => document\.activeElement === field\.current\)/, 'emptied before the field lets go')
  assert.match(conv, /document\.addEventListener\('keydown', esc\)/, 'Esc on the page')
  assert.match(conv, /return \(\) => document\.removeEventListener\('keydown', esc\)/, 'let go with the panel')
  assert.match(conv, /const act = escapeAction\(e, keep\.text\)/)
  // The page's Esc clears with the field's real focus, never as if typed into (which reads as focused for good).
  const pageEsc = between(conv, 'const esc = (e: KeyboardEvent) => {', "document.addEventListener('keydown', esc)")
  assert.match(pageEsc, /setDraft\(''\)\n\s+keep\.clear\(document\.activeElement === field\.current\)/)
  assert.doesNotMatch(pageEsc, /keep\.type\(/)
  assert.match(conv, /if \(!mayFocus\(document\.activeElement, \(el\) => panel\.current\?\.contains\(el\) === true\)\) return\n\s+gate\.focused\(\)\n\s+field\.current\?\.focus\(\{ preventScroll: true \}\)/)
  assert.doesNotMatch(conv, /instanceof HTMLCanvasElement/, 'no list of what may hold the focus: only a text field keeps it')
  const onKey = between(conv, 'const onKey = ', '\n  }\n')
  assert.match(onKey, /^const onKey = \(e: ReactKeyboardEvent<HTMLInputElement>\) => \{\n\s+if \(!gate\.pass\(e\.repeat\)\) \{\n\s+e\.preventDefault\(\)\n\s+return\n\s+\}/, 'the gate first, before anything is typed')
  // The field's own Esc is handled and stopped, so the page's listener never sees it twice.
  assert.match(onKey, /e\.preventDefault\(\)\n\s+e\.stopPropagation\(\)\n\s+if \(keep\.text\) type\(''\)\n\s+else talk\.end\('done'\)/)
})

test('the pad hand\'s talk button is what the label, the HUD\'s chip and Done name', () => {
  assert.match(LAYER, /import \{ pageHand \} from '\.\/padNav\.ts'/)
  assert.equal(LAYER.match(/const hand = pageHand\(\)/g)?.length, 2, 'the label and the panel')
  assert.match(LAYER, /glyph\('talk', family, hand\) : ''\n\s+const kind = key && family \? glyphKind\('talk', family, hand\) : 'key'/)
  assert.match(LAYER, /family === 'keyboard' \? 'Esc' : glyph\('talk', family, hand\)/)
  assert.match(LAYER, /glyphKind\('talk', family, hand\)\} \/>\}\n\s+<\/button>/)
  assert.doesNotMatch(LAYER, /glyph(?:Kind)?\('talk', family\)/, 'never the hand-blind glyph')
  assert.match(HUD, /const hand = pageHand\(\)\n\s+const talkGlyph = touch \|\| family === 'touch' \? '' : glyph\('talk', family, hand\)/)
  assert.match(HUD, /kind=\{glyphKind\('talk', family, hand\)\}/)
})

test('the panel stands in places of its own, clear of Sloane\'s chip: under it upright, left of it wide, her chip tucked where no band holds it', () => {
  assert.match(LAYER, /import \{ besideRoom, roomAcross, SHORT, SMALL, WIDE_COLUMN \} from '\.\/Concierge\.tsx'/, 'not her card\'s places: her card replaces her chip, the panel stands beside it')
  assert.doesNotMatch(LAYER, /CARD_AT\./)
  // Her column only where a wide window has no room right of her chip, and then her chip is tucked.
  assert.match(LAYER, /const column = !clear \? WIDE_COLUMN : beside && roomy \? PANEL_AT\.wideBeside : PANEL_AT\.wide\n/)
  assert.match(LAYER, /\{card && \(wide \? <div className=\{column\}>\{card\}/)
  assert.match(LAYER, /const across = roomAcross\(WIDE_CLEAR_REM, zoom\)/)
  assert.match(LAYER, /const WIDE_CLEAR_REM = 43\n/, '18.5 rem and the frame\'s 1.25 rem to her chip\'s right, a 22 rem column and the frame\'s 1.25 rem')
  const at = between(LAYER, 'const PANEL_AT = {', '} as const')
  const place = (name: string): string => new RegExp(`\\n  ${name}: '([^']*)'`).exec(at)?.[1] ?? ''
  // Upright under the minimap, which the HUD's frame moves below the web copy's line asking for Sloane's model while
  // it shows (--under-map, index.css), and no place starts above that line's foot (--ask-floor).
  const under = 'max(var(--under-map),calc(var(--chip-bottom,0px)_+_0.5rem))'
  for (const name of ['tall', 'tallTouch']) {
    assert.ok(place(name).startsWith(`top-[${under}]`), `${name}: under her chip (the first walk's compact rule)`)
    assert.ok(place(name).includes(`_-_${under}_-_`), `${name}: its height under the same top`)
  }
  for (const name of ['tallTucked', 'tallTouchTucked']) assert.ok(place(name).startsWith('top-[max(max(0.75rem,env(safe-area-inset-top)),var(--ask-floor))]'), `${name}: the whole height, her chip tucked`)
  assert.match(place('shortRaised'), /max\(max\(max\(0\.75rem,env\(safe-area-inset-top\)\),var\(--ask-floor\)\),calc\(var\(--chip-bottom,0px\)_\+_0\.5rem\)\)\)\]/, 'a short window: under her chip')
  // Above the HUD's chips at the foot (the captions among them) in every compact place.
  for (const name of ['tall', 'tallTouch', 'tallTucked', 'tallTouchTucked', 'short', 'shortRaised', 'shortRaisedTucked']) {
    assert.ok(place(name).includes('calc(var(--hud-foot,0px)_/_var(--ui-zoom,1))'), `${name}: above the HUD's foot`)
    assert.ok(place(name).includes('overflow-y-auto'), `${name}: scrolls only as a last resort`)
  }
  // Wide: left of the column clear of her chip, which stands 1.25 rem in and up to 18 rem wide above the minimap.
  const chipWide = /\n  wide: '([^']*)'/.exec(between(CONCIERGE, 'const CHIP_AT = {', '} as const'))?.[1] ?? ''
  assert.match(chipWide, /left-\[max\(1\.25rem,env\(safe-area-inset-left\)\)\] max-w-\[18rem\]/)
  for (const name of ['wide', 'wideBeside']) assert.ok(place(name).includes('left-[calc(max(1.25rem,env(safe-area-inset-left))_+_18.5rem)]'), `${name}: 0.5 rem right of her widest chip`)
  // Every window length divided by the text size's zoom first (Concierge.tsx's rule for her places).
  const all = at + between(LAYER, 'const PROBE_AT = {', '} as const')
  for (const v of ['touch-top', 'touch-left', 'hud-foot']) {
    const uses = all.match(new RegExp(`var\\(--${v},[^)]*\\)`, 'g')) ?? []
    assert.ok(uses.length > 0, `--${v} is used`)
    assert.equal(all.match(new RegExp(`calc\\(var\\(--${v},[^)]*\\)_/_var\\(--ui-zoom,1\\)\\)`, 'g'))?.length, uses.length, `every --${v} is divided by the zoom`)
  }
  const dvh = all.match(/100dvh/g)?.length ?? 0
  assert.ok(dvh > 0)
  assert.equal(all.split('calc(calc(100dvh_-_var(--keys-height,0px))_/_var(--ui-zoom,1))').length - 1, dvh, 'the viewport less the on-screen keys, divided by the zoom')
  assert.ok(!all.includes('var(--hud-foot-peak'), 'the probe reads the screen alone, so captions coming and going never tuck her chip')
})

test('her chip is tucked (hidden, never unmounted) only while the panel needs it so, and back when it closes', () => {
  const panel = between(LAYER, 'export function TalkPanel(', '\n  return (\n')
  assert.match(panel, /const tucked = open && \(wide \? !clear : \(layout === 'short' && overlay\) \|\| cramped\)/, 'sideways with the touch buttons, a band too short, or a wide window with no room right of her chip')
  assert.match(panel, /useLayoutEffect\(\(\) => \{\n\s+if \(!tucked\) return\n\s+const root = document\.documentElement\n\s+root\.setAttribute\('data-chip-tucked', ''\)\n\s+return \(\) => root\.removeAttribute\('data-chip-tucked'\)\n\s+\}, \[tucked\]\)/, 'before paint, and let go on close or unmount')
  assert.match(panel, /const read = \(\) => setCramped\(el\.offsetHeight < 1\)/)
  assert.match(CSS, /html\[data-chip-tucked\] \[data-concierge-pill\] \{\n\s+visibility: hidden;\n\}/, 'hidden, not display: none or unmounted')
  const chip = between(CONCIERGE, "if (view === 'chip') {", '\n  }\n')
  assert.equal(chip.match(/ref=\{chipRef\}[^>]*data-concierge-pill>/g)?.length, 2, 'both of her pills (asking a name, and her buttons)')
})

test('the panel is a column whose head and field never give way; on a wide screen the HUD\'s captions keep their place and it stands above them', () => {
  const conv = LAYER.slice(LAYER.indexOf('function Conversation('))
  assert.match(conv, /className=\{`noir-glass-card pointer-events-auto \$\{at\} flex flex-col /)
  assert.match(conv, /<div className="flex shrink-0 items-start gap-2 leading-tight">/, 'the name and Done')
  assert.match(conv, /<form onSubmit=\{submit\} className="mt-2 flex shrink-0 items-center gap-2">/, 'the field and Send')
  assert.match(conv, /min-h-0 shrink flex-col gap-1 overflow-y-auto overscroll-contain text-\[13px\] leading-snug`\} data-talk="transcript"/, 'the transcript gives way')
  for (const what of ['status', 'mic']) assert.match(conv, new RegExp(`min-h-0 shrink-\\[\\d\\] overflow-hidden [^\`]*\`\\} data-talk="${what}"`), `the ${what} line gives way`)
  // The wide strip is no longer lifted over the panel's head: lifted, it ran off the frame's top, under the panel and over
  // the HUD's own panels at 150 % and 200 % text. It keeps its place, and the panel stands above it (the last tests).
  assert.ok(!LAYER.includes('--talk-top') && !HUD.includes('--talk-top'), 'no head published, no strip lifted to it')
  assert.match(HUD, /const talking = talk !== undefined && talk\.state !== 'near'/)
  assert.match(HUD, /\{captionStrip && <div ref=\{talking \? publishCaptions : undefined\} className=\{`absolute \$\{wideRow > 2 \? 'bottom-56' : wideRow > 1 \? 'bottom-44' : 'bottom-32'\} left-1\/2 /, 'the same place with a conversation open as without')
})

test('the microphone\'s badge is never under the panel: upright her chip tucked, the panel stands under the minimap, and where it must lie over it the badge stands in its head', () => {
  const at = between(LAYER, 'const PANEL_AT = {', '} as const')
  const place = (name: string): string => new RegExp(`\\n  ${name}: '([^']*)'`).exec(at)?.[1] ?? ''
  const probes = between(LAYER, 'const PROBE_AT = {', '} as const')
  const probe = (name: string): string => new RegExp(`\\n  ${name}: '([^']*)'`).exec(probes)?.[1] ?? ''
  // Under the minimap's column (the frame's top and its 7.5 rem, never above the line asking for Sloane's model:
  // --under-map, index.css), measured by a probe of its own.
  const map = 'var(--under-map)'
  for (const name of ['tallMap', 'tallTouchMap']) {
    assert.ok(place(name).startsWith(`top-[${map}]`), `${name}: under the minimap`)
    assert.ok(place(name).includes(`_-_${map}_-_`), `${name}: its height under the same top`)
    assert.ok(probe(name).startsWith(`h-[max(0px,calc(calc(calc(100dvh_-_var(--keys-height,0px))_/_var(--ui-zoom,1))_-_${map}_-_`) && probe(name).endsWith('_-_11rem))]'), `${name}: the band under the minimap less 11 rem`)
  }
  const panel = between(LAYER, 'export function TalkPanel(', '\n  return (\n')
  assert.match(panel, /const mapAt = layout === 'tall' \? \(overlay \? PROBE_AT\.tallTouchMap : PROBE_AT\.tallMap\) : null/)
  assert.match(panel, /const read = \(\) => setCrampedMap\(el\.offsetHeight < 1\)/)
  assert.match(panel, /\? \(!tucked \? PANEL_AT\.tallTouch : crampedMap \? PANEL_AT\.tallTouchTucked : PANEL_AT\.tallTouchMap\)\n\s+: \(!tucked \? PANEL_AT\.tall : crampedMap \? PANEL_AT\.tallTucked : PANEL_AT\.tallMap\)\)/, 'under her chip, else under the minimap, else the whole height')
  assert.match(LAYER, /\{mapAt && <div ref=\{mapProbe\} aria-hidden className=\{`invisible absolute top-0 left-0 w-px \$\{mapAt\}`\} data-talk="probe-map" \/>\}/)
  // The whole height: left of the minimap's column (its 7 rem, the frame's 0.75 rem and 0.5 rem apart) where 18 rem is left.
  for (const name of ['tallTucked', 'tallTouchTucked']) assert.ok(place(name).includes('right-[calc(max(0.75rem,env(safe-area-inset-right))_+_clamp(0px,calc(calc(100%_-_max(0.75rem,env(safe-area-inset-left))_-_calc(max(0.75rem,env(safe-area-inset-right))_+_7.5rem)_-_18rem)_*_10000),7.5rem))] left-[max(0.75rem,env(safe-area-inset-left))] mx-auto'), `${name}: clear of the minimap where the window is wide enough`)
  // Where it lies over the minimap all the same, the badge goes into the head's slot (the same button), and comes back.
  const conv = LAYER.slice(LAYER.indexOf('function Conversation('))
  assert.match(conv, /const mics = document\.querySelectorAll\('\[data-hud="minimap"\], \[data-mic-pill\]'\)\n[^]*?const over = Array\.from\(mics, \(e\) => e\.getBoundingClientRect\(\)\)\.some\(\(m\) => meets\(a, m\)\)\n[^]*?root\.toggleAttribute\('data-talk-mic', held \|\| over\)\n/)
  assert.match(conv, /return \(\) => \{\n\s+ask\.current = null\n[^]*?root\.removeAttribute\('data-talk-mic'\)\n\s+root\.removeAttribute\('data-talk-captions'\)\n\s+\}\n\s+\}, \[spot\]\)/, 'let go as the panel goes')
  assert.match(conv, /<div className="flex shrink-0 items-start gap-2 leading-tight">[^]*?<span ref=\{talkMicSlotRef\} className="contents" data-talk="mic-slot" \/>\n\s+<button type="button" onClick=\{\(\) => talk\.end\('done'\)\}/, 'in the head, beside Done')
  assert.match(LAYER, /\nimport \{ GlyphKey \} from '\.\/Hud\.tsx'\nimport \{ talkMicSlotRef \} from '\.\/talkMicSlot\.ts'\n/)
  assert.match(HUD, /\nimport \{ noTalkMicSlot, talkMicSlot, talkMicSubscribe \} from '\.\/talkMicSlot\.ts'\n/)
  assert.match(HUD, /import \{ createPortal \} from 'react-dom'/)
  // The corner's badge, and while a conversation is open a second one in its head: <html>'s attribute alone shows the
  // one and hides the other, so the swap needs no render (TalkLayer.tsx writes it wherever it asks, an observer among them).
  const badge = between(HUD, 'function MicBadge(', '\n}\n') + '\n}'
  assert.match(badge, /const slot = useSyncExternalStore\(talkMicSubscribe, talkMicSlot, noTalkMicSlot\)/)
  assert.match(badge, /const badge = \(head: boolean\) => \(\n\s+<button\n/)
  assert.match(badge, /className=\{`pointer-events-auto relative flex h-7 w-7 \$\{head \? 'shrink-0 \[html:not\(\[data-talk-mic\]\)_&\]:hidden' : '\[html\[data-talk-mic\]_&\]:invisible'\} /, 'out of the head\'s layout until the panel lies over it; the corner\'s hidden, keeping its place, meanwhile')
  assert.match(badge, /return <>\{!slotOnly && badge\(false\)\}\{slot && createPortal\(badge\(true\), slot\)\}<\/>\n\}/, 'the corner\'s, and one in the slot while there is one')
  // The slot comes from the head's ref, as a panel comes or goes (inside React's commit): never from the attribute.
  const store = between(SLOT, '\nlet talkMicHead', '\nexport function noTalkMicSlot(')
  assert.match(store, /\nexport function talkMicSlotRef\(el: HTMLElement \| null\): void \{\n\s+talkMicHead = el\n\s+for \(const fn of talkMicHeard\) fn\(\)\n\}\n/)
  assert.match(store, /\nexport function talkMicSlot\(\): HTMLElement \| null \{\n\s+return talkMicHead\n\}$/)
  assert.match(SLOT, /\nexport function noTalkMicSlot\(\): HTMLElement \| null \{\n\s+return null\n\}\n$/)
  assert.doesNotMatch(store, /MutationObserver|hasAttribute|querySelector/)
  assert.match(CSS, /html\[data-talk-mic\] \[data-mic-chip\],\nhtml\[data-talk-mic\] \[data-mic-pill\] \{\n\s+visibility: hidden;\n\}/, 'no words beside an empty corner')
})

test('the panel\'s head and field stay in view at any text size: 11 rem above the captions, or over them with the captions stepped aside', () => {
  const at = between(LAYER, 'const PANEL_AT = {', '} as const')
  const place = (name: string): string => new RegExp(`\\n  ${name}: '([^']*)'`).exec(at)?.[1] ?? ''
  const H = 'calc(calc(100dvh_-_var(--keys-height,0px))_/_var(--ui-zoom,1))'
  const lift = 'calc(calc(var(--hud-foot,0px)_/_var(--ui-zoom,1))_+_0.5rem)'
  // Where the captions stand at the frame's foot: above them while 11 rem is left, else at the foot at once.
  const step = (top: string, hard: string, up: string) => `max(${hard},calc(${up}_-_clamp(0px,calc(calc(${up}_+_11rem_+_${top}_-_${H})_*_10000),100vh)))`
  const under = 'max(var(--under-map),calc(var(--chip-bottom,0px)_+_0.5rem))'
  const map = 'var(--under-map)'
  const top = 'max(max(0.75rem,env(safe-area-inset-top)),var(--ask-floor))'
  const foot = 'max(0.75rem,env(safe-area-inset-bottom))'
  for (const [name, t] of [['tall', under], ['tallMap', map], ['tallTucked', top]] as const) {
    assert.ok(place(name).includes(`max-h-[calc(${H}_-_${t}_-_${step(t, foot, lift)})]`), `${name}: down to the captions while 11 rem is left, else the foot`)
  }
  const shortFoot = step(top, foot, lift)
  assert.ok(place('short').includes(`bottom-[${shortFoot}]`) && place('short').includes(`max-h-[calc(${H}_-_${shortFoot}_-_${top})]`), 'short: the same')
  const raise = `max(calc(${foot}_+_4.5rem),${lift})`
  const chipTop = `max(${top},calc(var(--chip-bottom,0px)_+_0.5rem))`
  for (const [name, t] of [['shortRaised', chipTop], ['shortRaisedTucked', top]] as const) {
    const b = step(t, foot, raise)
    assert.ok(place(name).includes(`bottom-[${b}]`) && place(name).includes(`max-h-[calc(${H}_-_${b}_-_${t})]`), `${name}: over the prompts and captions while 11 rem is left, else the foot`)
  }
  // Above a phone's stick, beside the buttons: down only as far as 11 rem needs, never into the buttons or the stick.
  const hard = 'calc(max(calc(var(--touch-top,0.75rem)_/_var(--ui-zoom,1)),calc(var(--touch-stick-top,0px)_/_var(--ui-zoom,1)))_+_0.5rem)'
  for (const [name, t] of [['tallTouch', under], ['tallTouchMap', map], ['tallTouchTucked', top]] as const) {
    assert.ok(place(name).includes(`max-h-[calc(${H}_-_${t}_-_max(${hard},min(${lift},calc(${H}_-_${t}_-_11rem))))]`), `${name}: 11 rem kept above the buttons and the stick`)
  }
  for (const name of ['tallMap', 'tallTouchMap']) {
    assert.ok(place(name).includes('calc(var(--hud-foot,0px)_/_var(--ui-zoom,1))') && place(name).includes('overflow-y-auto'), `${name}: like every compact place`)
  }
  // The captions it stands over step aside (hidden, so the strip keeps its size and the panel its place).
  const conv = LAYER.slice(LAYER.indexOf('function Conversation('))
  assert.match(conv, /root\.toggleAttribute\('data-talk-captions', Array\.from\(document\.querySelectorAll\('\[data-hud="foot"\] \[data-hint="captions"\] > \*, \[data-hud="captions"\] \[data-hint="captions"\] > \*'\), \(line\) => line\.getBoundingClientRect\(\)\)\.some\(\(line\) => meets\(a, line\)\)\)/, 'line by line, not the strip\'s padding')
  assert.match(conv, /const root = document\.documentElement\n[^]*?restyled\?\.observe\(root, \{ attributes: true, attributeFilter: \['style'\] \}\)/, 'asked again as the HUD publishes its foot')
  assert.match(CSS, /html\[data-talk-captions\] :is\(\[data-hud='foot'\], \[data-hud='captions'\]\) \[data-hint='captions'\] \{\n\s+visibility: hidden;\n\}/)
})

test('the panel keeps off the stick\'s zone and the minimap where 10 rem is left, and her column never runs off a narrow frame', () => {
  const at = between(LAYER, 'const PANEL_AT = {', '} as const')
  const place = (name: string): string => new RegExp(`\\n  ${name}: '([^']*)'`).exec(at)?.[1] ?? ''
  const probes = between(LAYER, 'const PROBE_AT = {', '} as const')
  const stick = 'calc(var(--touch-stick-top,0px)_/_var(--ui-zoom,1))'
  // Upright with the touch buttons: above the stick's zone as well as the buttons, and the probe reads the same band.
  for (const name of ['tallTouch', 'tallTouchMap', 'tallTouchTucked']) assert.ok(place(name).includes(`max(calc(var(--touch-top,0.75rem)_/_var(--ui-zoom,1)),${stick})`), `${name}: above the stick`)
  for (const name of ['tallTouch', 'tallTouchMap']) assert.ok(new RegExp(`\\n  ${name}: '[^']*max\\(calc\\(var\\(--touch-top,0\\.75rem\\)_/_var\\(--ui-zoom,1\\)\\),calc\\(var\\(--touch-stick-top,0px\\)_/_var\\(--ui-zoom,1\\)\\)\\)_-_0\\.5rem_-_11rem\\)\\)\\]'`).test(probes), `${name}'s probe: the same band`)
  // Sideways: right of the stick's 12.5 rem (the touch layer is not zoomed) down to 10 rem across, left of the minimap's
  // column where that still leaves 10 rem, else left of the buttons alone.
  const short = place('short')
  const left = 'calc(env(safe-area-inset-left,0px)_+_calc(12.5rem_/_var(--ui-zoom,1)))'
  const column = 'calc(max(0.75rem,env(safe-area-inset-right))_+_7.5rem)'
  const buttons = 'calc(var(--touch-left,12rem)_/_var(--ui-zoom,1))'
  assert.ok(short.startsWith(`[--talk-r:calc(${buttons}_+_0.5rem_+_clamp(0px,calc(calc(100%_-_${left}_-_${column}_-_10rem)_*_10000),calc(${column}_-_${buttons}_-_0.5rem)))]`), 'short: its right edge')
  assert.ok(short.includes(`left-[max(calc(env(safe-area-inset-left,0px)_+_0.75rem),min(${left},calc(100%_-_var(--talk-r)_-_10rem)))] right-(--talk-r)`), 'short: its left edge gives up the stick\'s inner edge only below 10 rem')
  for (const name of ['shortRaised', 'shortRaisedTucked']) assert.ok(place(name).includes(`min-w-[max(10rem,min(18rem,calc(100%_-_2_*_${column})))]`), `${name}: narrowing to 10 rem, clear of the minimap's column`)
  // Her column (Concierge.tsx, the panel's own where a wide window has no room right of her chip): 22 rem where it can,
  // never wider than the frame less its insets.
  const col = /export const WIDE_COLUMN = '([^']*)'/.exec(CONCIERGE)?.[1] ?? ''
  assert.ok(col.includes('w-[min(38rem,max(22rem,calc(100%_-_30.5rem)),calc(100%_-_2_*_max(max(1.25rem,env(safe-area-inset-left)),max(1.25rem,env(safe-area-inset-right)))))]'), 'at 200 % text a window 640 to 703 px across has no 24.5 rem')
  assert.ok(col.includes('left-1/2') && col.includes('-translate-x-1/2'), 'centred, so the cap keeps both sides in')
})

test('in a wide column her card and the panel never run past the screen\'s top: past the frame and the spacer\'s least height, what lies between their head and field gives way', () => {
  const H = 'calc(calc(100dvh_-_var(--keys-height,0px))_/_var(--ui-zoom,1))'
  // Never above the foot of the web copy's line asking for Sloane's model while it shows (--ask-floor, index.css).
  const frame = 'max(max(1.25rem,env(safe-area-inset-top)),var(--ask-floor))_-_max(1.25rem,env(safe-area-inset-bottom))'
  const cap = `max-h-[calc(${H}_-_${frame}_-_3.25rem)] overflow-y-auto overscroll-contain [@media(min-width:1100px)_and_(min-height:600px)]:max-h-[calc(${H}_-_${frame}_-_5rem)]`
  // The spacer under the card: 3.25 rem at least, 5 rem in a window of at least 1,100 x 600.
  assert.match(CONCIERGE, /export const WIDE_SPACER = 'h-\[8\.5rem\] min-h-\[3\.25rem\] shrink \[@media\(min-width:1100px\)_and_\(min-height:600px\)\]:min-h-\[5rem\]'/)
  assert.equal(/\nconst WIDE_CARD_AT = '([^']*)'/.exec(CONCIERGE)?.[1], `relative flex shrink-0 flex-col ${cap}`, 'her card (a column: the last tests)')
  assert.match(CONCIERGE, /const at = wide \? WIDE_CARD_AT : `absolute /)
  // The panel's least spacer is its own: 3.25 rem (5 rem), or the clearance over the HUD's captions where 11 rem is left.
  const step = /\nconst WIDE_SPACER_TALK = 'h-\[max\(8\.5rem,[^\]]*\)\] min-h-\[max\(3\.25rem,(.*)\)\] shrink /.exec(LAYER)?.[1] ?? ''
  assert.ok(step.length > 0)
  // Its 11 rem are counted from the line's foot while the line asking for Sloane's model shows, as the card's top is.
  assert.ok(step.includes('_+_11rem_+_max(max(1.25rem,env(safe-area-inset-top)),var(--ask-floor))_+_'), 'the step counts from the line')
  assert.ok(!step.includes('_+_11rem_+_max(1.25rem,'), 'never from the top inset alone')
  assert.equal(/\nconst WIDE_CARD = '([^']*)'/.exec(LAYER)?.[1], `shrink-0 ${cap.replace('_-_3.25rem)]', `_-_max(3.25rem,${step}))]`).replace('_-_5rem)]', `_-_max(5rem,${step}))]`)}`, 'the panel')
  assert.match(LAYER, /const at = wide \? `relative \$\{WIDE_CARD\}` : `absolute \$\{place\}`/)
})

test('her chip never runs off a narrow frame: at most the frame less its insets, her goal\'s words giving way first', () => {
  // Under the minimap at 150 % text on a 390 px phone, or 200 % on a 430 px one, 18 rem is wider than the frame: anchored
  // at the right, her chip ran 38 and 143 px off the left edge, her goal button with it.
  const compact = /\n  compact: '([^']*)'/.exec(between(CONCIERGE, 'const CHIP_AT = {', '} as const'))?.[1] ?? ''
  assert.ok(compact.startsWith('right-[max(0.75rem,env(safe-area-inset-right))] '), 'anchored at the right, 0.75 rem in')
  assert.ok(compact.includes(' max-w-[min(18rem,calc(100%_-_max(0.75rem,env(safe-area-inset-left))_-_max(0.75rem,env(safe-area-inset-right))))]'), 'never wider than the frame less its insets on both sides')
  assert.ok(!compact.includes('max-w-[18rem]'), 'no bare 18 rem')
  // Held sideways her chip keeps 10.5 rem between the HUD's column and the minimap's, but never past the frame's left
  // inset: at 200 % text on a 568 x 320 screen its floor ran it 32 px off the left edge.
  const sideways = /\n  shortTouch: '([^']*)'/.exec(between(CONCIERGE, 'const CHIP_AT = {', '} as const'))?.[1] ?? ''
  assert.ok(sideways.endsWith(' right-(--chip-right) max-w-[min(max(10.5rem,min(18rem,calc(100%_-_var(--chip-right)_-_var(--chip-left)))),calc(100%_-_var(--chip-right)_-_max(0.75rem,env(safe-area-inset-left))))]'), 'sideways: on screen at any text size')
  // Narrowed, the goal button gives way first (all but alone), down to its padding and her 24 px mark, and the words of
  // Controls and Look only after, into their padding first, clipped rather than over a neighbour.
  const chip = between(CONCIERGE, "if (view === 'chip') {", '\n  }\n')
  assert.match(chip, /className=\{`\$\{part\} flex min-w-\[1\.875rem\] shrink-\[1000\] items-center gap-2 rounded-l-full py-1 pr-2\.5 pl-1`\} data-concierge="chip">\n\s+<SloaneMark size=\{24\} \/>\n\s+<span className="truncate font-semibold">/)
  for (const which of ['controls', 'look']) {
    const button = new RegExp(`className=\\{\`([^\`]*)\`\\} data-concierge="chip-${which}"`).exec(chip)?.[1] ?? ''
    assert.ok(button.startsWith('${part} min-w-0 overflow-hidden border-l py-1.5 pr-3.5 pl-2.5 '), `${which}: narrows, clipped`)
    assert.ok(!button.includes('shrink-0'), `${which}: no longer holds the chip wider than the frame`)
  }
  // Her chip's parts are the glass's bare control (brand/tokens.css .noir-control), which sets no height of its own.
  assert.match(chip, /const part = 'noir-control border-0 bg-transparent [^']*'/)
  // The panel and the first walk's card read her chip's foot alone (--chip-bottom, from its height), which its width
  // never moves.
  assert.match(CONCIERGE, /root\.setProperty\('--chip-bottom', `calc\(\$\{footOf\} \+ \$\{Math\.round\(el\.offsetHeight\)\}px\)`\)/)
})

test('her wide card is a column: Close above and her field with its buttons below never scroll away, only what lies between them', () => {
  // At 1280 x 720 and 200 % text her goal field (focused without a scroll) stood at 532 to 610 px under a card ending at
  // 520, with Continue and Cancel, and typing scrolled Close off its top: the card scrolled as one block.
  const card = between(CONCIERGE, '  const card = (\n    <aside', '\n  return (\n')
  assert.match(card, /<div className=\{wide \? 'flex min-h-0 gap-3' : 'flex gap-3'\}>\n\s+<SloaneMark size=\{tight \? 28 : 32\} speaking \/>\n\s+<div className=\{wide \? 'flex min-w-0 flex-1 flex-col' : 'min-w-0 flex-1'\}>\n\s+<div className="flex shrink-0 items-center gap-2 leading-tight">/, 'her mark beside a column whose head keeps its size')
  // The lines between scroll in a box of their own, which is also the containing block of their positioned words (a
  // keycap's spoken name), or those would make the whole card scroll; on a phone the wrapper is no box at all.
  assert.match(card, /<div ref=\{bodyRef\} className=\{wide \? 'relative -mx-1 -mb-1 min-h-0 overflow-y-auto overscroll-contain px-1 pb-1' : 'contents'\} data-card-body>/)
  const body = between(card, 'data-card-body>', '\n          </div>\n\n          {view === \'ask\' && (')
  for (const inside of ['<p aria-live="polite"', 'data-chips=', 'data-chat=', 'data-brief', '{tips.length > 0 && (', "{view === 'help' && ("]) assert.ok(body.includes(inside), `${inside} gives way`)
  assert.ok(!body.includes('<form'), 'no field in the part that scrolls')
  // Every field and its buttons after it, never giving way.
  const forms = card.slice(card.indexOf("\n          </div>\n\n          {view === 'ask' && ("))
  assert.equal(forms.match(/<form onSubmit=\{submit(?:Goal)?\} className=[^>]*\bshrink-0\b/g)?.length, 3, 'the name, the goal and the conversation\'s')
  assert.match(forms, /className=\{`\$\{chatTop \? 'mt-2' : gap\} flex shrink-0 items-center gap-2`\}/, 'the usual gap under her line where nothing stands over the conversation\'s field')
  assert.match(card, /<div className=\{chatTop \? gap : undefined\} data-chat=\{talk\?\.state \?\? 'none'\}>/, 'the conversation\'s state stays on the card for the smoke run, with no margin of its own when empty')
  assert.match(CONCIERGE, /const chatTop = replying \|\| talk\?\.state === 'none' \|\| talk\?\.state === 'slow' \|\| talk\?\.state === 'failed' \|\| talk\?\.state === 'held' \|\| talk\?\.state === 'stopped' \|\| formerRow\n/)
  // The fine print shrinks to two lines that scroll before the card itself would; the site's strip keeps its size.
  assert.match(card, /\$\{wide \? 'min-h-\[calc\(2\.75em_\+_11px\)\] shrink-\[1000\] overflow-y-auto overscroll-contain' : ''\} border-t text-\[11px\] leading-snug \$\{rule\} \$\{muted\}`\} data-notice="orc">/)
  assert.match(card, /flex shrink-0 items-center gap-3 border-t \$\{rule\}`\} data-site-strip=/)
  // Each view and question starts with her line in view.
  assert.match(CONCIERGE, /useLayoutEffect\(\(\) => \{\n\s+bodyRef\.current\?\.scrollTo\(\{ top: 0 \}\)\n\s+\}, \[view, dialogue\.step, dialogue\.brief\]\)/)
  // Three tips across only where each has 10 rem: at 700 x 500 and 200 % each keycap ran over its neighbour's words.
  assert.match(CONCIERGE, /const list = layout === 'wide' \? 'grid grid-cols-\[repeat\(auto-fill,minmax\(10rem,1fr\)\)\] gap-x-4 gap-y-2' :/)
})

test('her chip never slides in from the left as her wide card closes: the column is never reused for it', () => {
  // The column and the chip's pill are both a div in the same place: reused, the pill kept the column's translate (half
  // its width to the left) and its transition slid it back, starting 175 px off the left edge at 700 x 500 and 150 %.
  const ret = CONCIERGE.slice(CONCIERGE.indexOf('    <div className="ui-zoom pointer-events-none absolute inset-0 z-30 font-noir-text text-[13px] antialiased">'))
  assert.match(ret, /\{wide \? <div key="column" className=\{beside && roomy \? WIDE_BESIDE : WIDE_COLUMN\}>\{card\}<div aria-hidden className=\{WIDE_SPACER\} \/><\/div> : card\}/)
  assert.ok(/-translate-x-1\/2/.test(/export const WIDE_COLUMN = '([^']*)'/.exec(CONCIERGE)?.[1] ?? ''), 'the column is the one with a translate')
  const chip = between(CONCIERGE, "if (view === 'chip') {", '\n  }\n')
  assert.match(chip, /const pill = `noir-glass pointer-events-auto absolute \$\{at\} [^`]*\$\{enter\}`/, 'and the pill is the one with a transition on it')
  assert.match(CONCIERGE, /const enter = 'transition-\[opacity,translate\] /)
})

test('her wide chip never runs past the frame\'s top: above the minimap where there is room, else under the frame\'s top inset', () => {
  // At 200 % text it ran 48 px off the top of a 700 x 500 window (Controls out of reach), 28 px off 640 x 520, 8 px off
  // 960 x 540 and 1 px off 1280 x 547.
  const wide = /\n  wide: '([^']*)'/.exec(between(CONCIERGE, 'const CHIP_AT = {', '} as const'))?.[1] ?? ''
  assert.ok(wide.startsWith('bottom-[min(calc(max(1.25rem,env(safe-area-inset-bottom))_+_13.75rem),calc(100%_-_max(1.25rem,env(safe-area-inset-top))_-_2.125rem))] '), wide)
  assert.ok(wide.endsWith(' left-[max(1.25rem,env(safe-area-inset-left))] max-w-[18rem]'), 'at the left, up to 18 rem: the panel\'s column right of it still clears it')
  // 2.125 rem is the pill's height: her 24 px mark with 4 px over and under it (py-1) and its border (the glass's hairline).
  const chip = between(CONCIERGE, "if (view === 'chip') {", '\n  }\n')
  assert.match(chip, /className=\{`\$\{part\} flex min-w-\[1\.875rem\] shrink-\[1000\] items-center gap-2 rounded-l-full py-1 pr-2\.5 pl-1`\} data-concierge="chip">\n\s+<SloaneMark size=\{24\} \/>/)
  assert.match(chip, /className=\{`\$\{pill\} \$\{ring\} gap-2 py-1 pr-3\.5 pl-1`\}/, 'the pill that asks a name: the same height')
  assert.match(chip, /const pill = `noir-glass pointer-events-auto absolute \$\{at\} flex items-center rounded-full text-\[12px\] /)
})

test('on a wide screen a conversation never moves the HUD\'s captions: the panel stands above them where 11 rem is left, else over them with the strip stepped aside', () => {
  // Lifted over the panel's head they ran off the frame's top and under the panel (1100 x 600 at 150 % with eight lines
  // said and three captions: -36 to 90 px; 1280 x 720 at 200 %: from -49 px) and over the HUD's header and readout
  // (1366 x 768 at 150 %), and at 200 % in a 900 px window they had no width at all. What holds now: the strip keeps the
  // place it has with no conversation, and a strip in view is never under the panel. That place is not capped at the
  // frame's top: at 200 % text in a window under about 540 px tall with large captions or a chip row under them it can
  // still pass it, conversation or not (the browser runs measured it on screen with three normal lines and no chip row,
  // in every wide window from 640 x 520 to 1920 x 1080 at 150 % and 200 %).
  assert.match(HUD, /left-1\/2 w-max max-w-\[max\(calc\(100%_-_34rem\),min\(100%,16rem\)\)\] -translate-x-1\/2`\} data-hud="captions">\{captionStrip\}<\/div>\}/, 'clear of the corners, but 16 rem across at least (or the frame)')
  // The strip's top over the frame's foot is published while a conversation is open, latched at its highest for the
  // window's size and the text size (the panel would jump with every sound otherwise), asked again as it grows, moves or
  // the window changes size, and let go (the live value) as the conversation ends.
  const pub = between(HUD, 'function publishCaptions(', '\n/** The capture chip')
  assert.match(pub, /const top = Math\.round\(frame\.bottom - el\.getBoundingClientRect\(\)\.top\)\n\s+root\.setProperty\('--hud-captions', `\$\{top\}px`\)/)
  assert.match(HUD, /\nfunction captionsKey\(root: CSSStyleDeclaration\): string \{ return `\$\{sizeOf\(\)\} \$\{root\.getPropertyValue\('--ui-zoom'\) \|\| '1'\} \$\{captionsPx\}` \}\n/, 'the window\'s size, the text size\'s zoom and the captions\' size')
  assert.match(HUD, /useLayoutEffect\(\(\) => captionsSize\(captionPx\), \[captionPx\]\)/, 'the Hud tells the latch each caption size, before the strip is measured at it')
  assert.match(pub, /const next = nextFootPeak\(captionsPeak, captionsKey\(root\), top\)\n\s+if \(next !== captionsPeak\) root\.setProperty\('--hud-captions-peak', `\$\{next\.peak\}px`\)/)
  assert.match(pub, /new ResizeObserver\(publish\)/)
  assert.match(pub, /moved\?\.observe\(el, \{ attributes: true, attributeFilter: \['class'\] \}\)/, 'a chip in the row under it moves it without a resize')
  assert.match(pub, /return \(\) => \{[^}]*root\.removeProperty\('--hud-captions'\)\n\s+\}/)
  // The latch outlives the conversation, as the compact foot's does, and is taken away in one place only: as the window
  // changes size, the text size its zoom or the captions their size (the key's three parts), conversation or not (the
  // next test runs it).
  assert.equal(HUD.split("removeProperty('--hud-captions-peak')").length - 1, 1, 'removed in one place only')
  assert.ok(!between(pub, 'return () => {', '\n  }\n}').includes('--hud-captions-peak'), 'not as the conversation ends')
  assert.match(HUD, /\nfunction captionsLetGo\(\): void \{\n\s+const root = document\.documentElement\.style\n\s+if \(captionsPeak === null \|\| captionsPeak\.size === captionsKey\(root\)\) return\n\s+captionsPeak = null\n\s+root\.removeProperty\('--hud-captions-peak'\)\n\}\n/, 'only when its key no longer holds')
  assert.match(pub, /window\.addEventListener\('resize', captionsLetGo\)\n[^\n]*\n\s+if \(typeof MutationObserver === 'function'\) new MutationObserver\(captionsLetGo\)\.observe\(document\.documentElement, \{ attributes: true, attributeFilter: \['style'\] \}\)\n/)
  assert.match(HUD, /\nfunction captionsSize\(px: number\): void \{\n\s+captionsPx = px\n\s+captionsLetGo\(\)\n\}\n/)
  // The panel's spacer stands 0.5 rem above that peak while 11 rem is left over it (else its usual least), and its card
  // stops at the same spacer, so it never runs past the frame's top either way (nor, while the web copy's line asking
  // for Sloane's model shows, past that line's foot: --ask-floor, index.css).
  const H = 'calc(calc(100dvh_-_var(--keys-height,0px))_/_var(--ui-zoom,1))'
  const clear = 'calc(calc(var(--hud-captions-peak,0px)_/_var(--ui-zoom,1))_+_0.5rem)'
  const step = `calc(${clear}_-_clamp(0px,calc(calc(${clear}_+_11rem_+_max(max(1.25rem,env(safe-area-inset-top)),var(--ask-floor))_+_max(1.25rem,env(safe-area-inset-bottom))_-_${H})_*_10000),100vh))`
  assert.equal(/\nconst WIDE_SPACER_TALK = '([^']*)'/.exec(LAYER)?.[1], `h-[max(8.5rem,${clear})] min-h-[max(3.25rem,${step})] shrink [@media(min-width:1100px)_and_(min-height:600px)]:min-h-[max(5rem,${step})]`)
  assert.match(LAYER, /\{card\}<div aria-hidden className=\{WIDE_SPACER_TALK\} \/><\/div> : card\)\}/)
  const card = /\nconst WIDE_CARD = '([^']*)'/.exec(LAYER)?.[1] ?? ''
  assert.ok(card.includes(`_-_max(3.25rem,${step}))]`) && card.includes(`_-_max(5rem,${step}))]`), 'the card ends at the same least spacer')
  // Where it stands over them all the same, a line it meets steps the strip aside; the panel asks on every layout.
  const conv = LAYER.slice(LAYER.indexOf('function Conversation('))
  assert.match(conv, /useLayoutEffect\(\(\) => \{\n\s+const el = panel\.current\n\s+if \(!el\) return\n\s+const meets = /, 'not on a compact screen alone')
  assert.ok(conv.includes(`'[data-hud="foot"] [data-hint="captions"] > *, [data-hud="captions"] [data-hint="captions"] > *'`))
  assert.match(CSS, /html\[data-talk-captions\] :is\(\[data-hud='foot'\], \[data-hud='captions'\]\) \[data-hint='captions'\] \{\n\s+visibility: hidden;\n\}/)
})

/** TypeScript of the HUD or the panel, its types taken off, to run in a fake page (Node renders no React). */
const plain = (src: string): string => ts.transpileModule(src, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText
const tick = (): Promise<void> => new Promise((done) => setImmediate(done))

/**
 * Hud.tsx's captions latch (sizeOf, the latch and publishCaptions as they stand in the source) in a fake page: the
 * window's size and its resize listeners, <html>'s inline style (each change told to its observers after the task, as a
 * browser does), and the strip's top over the frame's foot (`top`); `grow` is the strip's ResizeObserver firing, and
 * `captions` the Hud's layout effect on a new caption size (captionsSize, a no-op where the source has none).
 */
function captionsPage() {
  const resized: (() => void)[] = []
  const watching: { target: object; fn: () => void }[] = []
  const sized: (() => void)[] = []
  const props = new Map<string, string>()
  const html = { style: {
    setProperty(k: string, v: string) { props.set(k, v); restyled() },
    removeProperty(k: string) { props.delete(k); restyled() },
    getPropertyValue(k: string) { return props.get(k) ?? '' },
  } }
  const restyled = () => queueMicrotask(() => { for (const w of watching) if (w.target === html) w.fn() })
  const win = {
    innerWidth: 1920, innerHeight: 1080,
    addEventListener(type: string, fn: () => void) { if (type === 'resize') resized.push(fn) },
    removeEventListener(type: string, fn: () => void) { const i = resized.indexOf(fn); if (type === 'resize' && i >= 0) resized.splice(i, 1) },
  }
  class Mutations { fn: () => void; constructor(fn: () => void) { this.fn = fn } observe(target: object) { watching.push({ target, fn: this.fn }) } disconnect() { for (let i = watching.length - 1; i >= 0; i--) if (watching[i].fn === this.fn) watching.splice(i, 1) } }
  class Sizes { fn: () => void; constructor(fn: () => void) { this.fn = fn } observe() { sized.push(this.fn) } disconnect() { const i = sized.indexOf(this.fn); if (i >= 0) sized.splice(i, 1) } }
  const page = { top: 0 }
  const strip = { offsetParent: { getBoundingClientRect: () => ({ bottom: 1000 }) }, getBoundingClientRect: () => ({ top: 1000 - page.top }) }
  const src = `${/\nfunction sizeOf\(\): string \{[^\n]*\}\n/.exec(HUD)?.[0] ?? ''}\n${between(HUD, 'let captionsPeak: FootPeak | null = null', '\n/** The capture chip')}
;({ publish: publishCaptions, size: typeof captionsSize === 'function' ? captionsSize : () => {} })`
  const ctx = createContext({ window: win, document: { documentElement: html }, ResizeObserver: Sizes, MutationObserver: Mutations, nextFootPeak })
  const hud = new Script(plain(src)).runInContext(ctx) as { publish: (el: object) => () => void; size: (px: number) => void }
  return Object.assign(page, {
    open: () => hud.publish(strip),
    captions: (px: number) => hud.size(px),
    grow: () => { for (const fn of [...sized]) fn() },
    resize: (w: number, h: number) => { win.innerWidth = w; win.innerHeight = h; for (const fn of [...resized]) fn() },
    set: (k: string, v: string) => html.style.setProperty(k, v),
    peak: () => props.get('--hud-captions-peak') ?? '',
  })
}

test('the wide captions\' latch lets go as the window changes size, the text size its zoom or the captions their size, so the next conversation stands for its own', async () => {
  // At 1920 x 1080 and 150 % three caption lines latched 318 px; the window then went to 1366 x 768 with no conversation
  // open, and the next one stood at 138..408 px over empty space instead of 348..618, dropping to 209..479 as its first
  // caption came. After `access text 100` it stood 190 px too high the same way (the browser probe, round 3).
  const page = captionsPage()
  page.set('--ui-zoom', '1.5')
  page.top = 318
  let shut = page.open()
  assert.equal(page.peak(), '318px')
  shut()
  await tick()
  assert.equal(page.peak(), '318px', 'it outlives the conversation at the same size and zoom')
  page.resize(1920, 1080)
  page.set('--hud-foot', '40px')
  await tick()
  assert.equal(page.peak(), '318px', 'a resize that changes nothing, or another edge published, keeps it')
  page.resize(1366, 768)
  assert.equal(page.peak(), '', 'let go as the window changes size, with no conversation open')
  // The next conversation's first caption latches afresh, and the latch still keeps its highest.
  page.top = 247
  shut = page.open()
  assert.equal(page.peak(), '247px')
  page.top = 300
  page.grow()
  page.top = 200
  page.grow()
  assert.equal(page.peak(), '300px', 'a caption going does not lower it')
  // Resized with the strip open: let go, and taken again at the new size from the strip as it stands.
  page.top = 166
  page.resize(1920, 1080)
  assert.equal(page.peak(), '166px')
  shut()
  await tick()
  assert.equal(page.peak(), '166px')
  page.set('--ui-zoom', '1')
  await tick()
  assert.equal(page.peak(), '', 'let go as the text size changes, which no resize tells')
  // Huge captions latched 392 px at 1920 x 1080 and 150 %, and after `access captions normal` the next conversation
  // still stood above that peak, about 200 px too high (the browser probe): the caption size is the key's third part.
  page.set('--ui-zoom', '1.5')
  await tick()
  page.captions(24)
  page.top = 392
  shut = page.open()
  assert.equal(page.peak(), '392px')
  shut()
  await tick()
  page.captions(24)
  assert.equal(page.peak(), '392px', 'the same caption size told again keeps it')
  page.captions(13)
  assert.equal(page.peak(), '', 'let go as the captions change size, with no conversation open')
  page.top = 192
  shut = page.open()
  assert.equal(page.peak(), '192px', 'the next conversation stands for the captions it has')
  // With a conversation open: let go, and taken again from the strip measured at its new size.
  page.captions(18)
  assert.equal(page.peak(), '')
  page.top = 260
  page.grow()
  assert.equal(page.peak(), '260px')
  shut()
})

test('on a wide screen the microphone\'s pill is never under the panel: where the panel lies over it, the badge stands in for it in the panel\'s head', () => {
  // At 200 % text in a window too narrow for the panel beside her chip (900 x 600, 853 x 533, 800 x 600, 700 x 500, and
  // its right part at 960 x 540 and 1024 x 640) the centred column lay over the pill, its switch out of reach.
  assert.match(HUD, /data-hint="voice"\n\s+data-mic=\{voice\.phase\}\n\s+data-mic-pill\n\s+>/, 'the pill is marked as itself (the badge shares data-hint)')
  assert.match(HUD, /const micStandIn = micShown && !\(visible && compact\) && <MicBadge voice=\{voice\} onMic=\{onMic\} panel=\{panel\} slotOnly \/>/, 'wherever the pill is what shows')
  assert.match(HUD, /data-mic-heard>[^\n]*<\/span>\n\s+\{micStandIn\}\n/)
  const badge = between(HUD, 'function MicBadge(', '\n}\n') + '\n}'
  assert.match(badge, /slotOnly = false \}: \{/)
  assert.match(badge, /return <>\{!slotOnly && badge\(false\)\}\{slot && createPortal\(badge\(true\), slot\)\}<\/>\n\}/, 'none in the corner: only the one in the head, out of its layout while the panel is not over the pill')
  // The panel asks of the pill as of the minimap, on every layout, and the pill is hidden (its place kept) meanwhile.
  const conv = LAYER.slice(LAYER.indexOf('function Conversation('))
  assert.ok(conv.includes(`document.querySelectorAll('[data-hud="minimap"], [data-mic-pill]')`))
  assert.match(CSS, /html\[data-talk-mic\] \[data-mic-chip\],\nhtml\[data-talk-mic\] \[data-mic-pill\] \{\n\s+visibility: hidden;\n\}/)
})

test('the panel asks again whether it lies over the microphone\'s switch as the pill changes size, not only as it moves itself', () => {
  // The pill widens with its words (a sentence heard, as one talks to the person): asked only as the panel moved, a pill
  // that grew under the panel's edge stayed there, its switch half covered, with no stand-in in the head.
  const conv = LAYER.slice(LAYER.indexOf('function Conversation('))
  const effect = between(conv, '  const ask = useRef<(() => void) | null>(null)\n', '\n  }, [spot])')
  assert.match(effect, /const sized = typeof ResizeObserver === 'function' \? new ResizeObserver\(\(\) => check\(\)\) : null\n\s+let held = false\n[^]*?const check = \(rested = false\) => \{/)
  assert.match(effect, /const mics = document\.querySelectorAll\('\[data-hud="minimap"\], \[data-mic-pill\]'\)\n[^\n]*\n\s+for \(const m of mics\) sized\?\.observe\(m\)\n/, 'each box it reads is watched for a change of size')
  assert.match(effect, /return \(\) => \{\n\s+ask\.current = null\n\s+sized\?\.disconnect\(\)/, 'all let go together as the panel goes')
})

test('the microphone\'s switch is asked afresh wherever the panel stands anew, and her chip\'s band is measured before a conversation opens', () => {
  // On an iPhone page upright (375 x 812, touch) a conversation at 200 % text took the whole height over the minimap;
  // after the Menu's Text size went to 100 %, the next one stood at 12..363 x 132..329, clear of the minimap at
  // 251..363 x 12..124, yet with the switch in its head for the whole conversation (the browser probe): the probes were
  // mounted only while a conversation was open, so its first render stood in the last one's place, and that read held.
  const panel = between(LAYER, 'export function TalkPanel(', '\n  return (\n')
  assert.match(LAYER, /\n\s+\{probeAt && <div ref=\{probe\} aria-hidden className=\{`invisible absolute top-0 left-0 w-px \$\{probeAt\}`\} data-talk="probe" \/>\}\n/, 'the band under her chip, measured with no conversation open too')
  assert.doesNotMatch(LAYER, /open && (?:probeAt|mapAt) &&/)
  // A new place (the wide column, or a compact place: another text size or window, a phone turned) asks afresh.
  assert.match(panel, /<Conversation talk=\{talk\} ui=\{ui\} family=\{family\} at=\{at\} spot=\{wide \? column : place\} /)
  const conv = LAYER.slice(LAYER.indexOf('function Conversation('))
  assert.match(conv, /\n {2}\}, \[spot\]\)\n {2}\/\/ After each render, before its paint\./, 'the question\'s effect runs again for each place, its hold let go')
})

/**
 * TalkLayer.tsx's question whether the panel lies over the microphone's switch (the Conversation's layout effect as it
 * stands in the source, and the one it runs after each render) in a fake page: the panel's box, the HUD's minimap and pill
 * (left, top, right, bottom in window pixels; no pill where `pill` is null), the ResizeObserver it asks again on (`ask`),
 * the window's resize (`resize`), <html>'s inline style (`restyle`), a render of the panel (`render`), animation frames
 * (`frame`) and the panel's entrance still running (`moving`). `said` is each answer it wrote onto <html>
 * (data-talk-mic), in order, and `observed` each box its ResizeObserver was ever asked to watch.
 */
function micPage(panel: number[], pill: number[] | null, map: number[] = [30, 378, 342, 690]) {
  const box = ([left, top, right, bottom]: number[]) => ({ left, top, right, bottom, width: right - left, height: bottom - top })
  const sized: (() => void)[] = []
  const resized: (() => void)[] = []
  const restyled: (() => void)[] = []
  const frames = new Map<number, () => void>()
  let frameId = 0
  const said: boolean[] = []
  const observed = new Set<object>()
  const page = { panel, pill, map, said, observed, moving: false }
  const el = { getBoundingClientRect: () => box(page.panel), getAnimations: () => (page.moving ? [{}] : []), addEventListener() {}, removeEventListener() {} }
  const mapEl = { getBoundingClientRect: () => box(page.map) }
  const pillEl = { getBoundingClientRect: () => box(page.pill ?? [0, 0, 0, 0]) }
  class Sizes { fn: () => void; constructor(fn: () => void) { this.fn = fn } observe(target: object) { observed.add(target); if (!sized.includes(this.fn)) sized.push(this.fn) } disconnect() { const i = sized.indexOf(this.fn); if (i >= 0) sized.splice(i, 1) } }
  class Mutations { fn: () => void; constructor(fn: () => void) { this.fn = fn } observe() { restyled.push(this.fn) } disconnect() { const i = restyled.indexOf(this.fn); if (i >= 0) restyled.splice(i, 1) } }
  const props = new Map<string, string>()
  const root = {
    style: { getPropertyValue: (k: string) => props.get(k) ?? '' },
    toggleAttribute: (name: string, on: boolean) => { if (name === 'data-talk-mic') said.push(on); return on },
    removeAttribute: (name: string) => { if (name === 'data-talk-mic') said.push(false) },
  }
  const document = { documentElement: root, querySelectorAll: (sel: string) => sel.includes('[data-mic-pill]') ? (page.pill ? [mapEl, pillEl] : [mapEl]) : [] }
  const window = {
    addEventListener(type: string, fn: () => void) { if (type === 'resize') resized.push(fn) },
    removeEventListener(type: string, fn: () => void) { const i = resized.indexOf(fn); if (type === 'resize' && i >= 0) resized.splice(i, 1) },
  }
  const requestAnimationFrame = (fn: () => void): number => { frames.set(++frameId, fn); return frameId }
  const cancelAnimationFrame = (id: number) => { frames.delete(id) }
  const conv = LAYER.slice(LAYER.indexOf('function Conversation('))
  const head = '  const ask = useRef<(() => void) | null>(null)\n  useLayoutEffect('
  const effect = between(conv, head, '\n  }, [').slice(head.length) + '\n  }'
  const after = '  // After each render, before its paint.\n  useLayoutEffect('
  const each = between(conv, after, '\n  })').slice(after.length) + '\n  }'
  const ask = { current: null }
  const ctx = createContext({ panel: { current: el }, ask, document, window, ResizeObserver: Sizes, MutationObserver: Mutations, requestAnimationFrame, cancelAnimationFrame })
  const run = new Script(plain(`(${effect})`)).runInContext(ctx) as () => () => void
  const rendered = new Script(plain(`(${each})`)).runInContext(ctx) as () => void
  return Object.assign(page, {
    el, mapEl, pillEl,
    run,
    ask: () => { for (const fn of [...sized]) fn() },
    resize: () => { for (const fn of [...resized]) fn() },
    /** <html>'s inline style gets `value` for `name` (access.ts writes --ui-zoom there), its observers told. */
    restyle: (name: string, value: string) => { props.set(name, value); for (const fn of [...restyled]) fn() },
    /** The panel rendered again (React's commit), its layout effects run. */
    render: () => rendered(),
    /** `n` animation frames: each runs the callbacks asked for before it began. */
    frame: (n = 1) => { for (let i = 0; i < n; i++) { const now = [...frames]; frames.clear(); for (const [, fn] of now) fn() } },
  })
}

test('the microphone\'s switch never hops between the pill and the panel\'s head with each sentence heard: once there, it stays until the panel goes', () => {
  // At 1280 x 720 and 150 % the panel stands at 474..1002 x 150..570 and the pill at 30..148 x 147..192; a sentence heard
  // widens it to 549 px, under the panel's top left, for the 6 s its words show, and narrows it again (the browser probe,
  // three sentences in a row: the switch went into the head and back out each time).
  const page = micPage([474, 150, 1002, 570], [30, 147, 148, 192])
  let shut = page.run()
  assert.deepEqual([...page.said], [false], 'clear of the pill as it opens')
  for (let i = 0; i < 3; i++) {
    page.pill = [30, 147, 549, 192]
    page.ask()
    assert.equal(page.said.at(-1), true, `sentence ${i + 1}: the widened pill lies under the panel, the badge stands in its head`)
    page.frame(3)
    page.pill = [30, 147, 148, 192]
    page.ask()
    assert.equal(page.said.at(-1), true, `sentence ${i + 1}: its words gone, the switch stays in the head`)
  }
  shut()
  assert.equal(page.said.at(-1), false, 'back to its corner as the panel goes')
  // The next conversation asks afresh, and a panel that never lies over the pill never takes the switch.
  shut = page.run()
  assert.equal(page.said.at(-1), false)
  shut()
  const tall = micPage([474, 198, 1002, 618], [30, 147, 148, 192])
  shut = tall.run()
  tall.pill = [30, 147, 549, 192]
  tall.ask()
  tall.frame(3)
  tall.pill = [30, 147, 148, 192]
  tall.ask()
  assert.ok(tall.said.every((v) => !v), 'at 1366 x 768 the panel stands below the widened pill: the pill keeps its switch')
  shut()
})

test('a box read before the panel rests in its place never holds the switch in its head: only an overlap still there once it has come to rest', () => {
  // On an iPhone page upright (375 x 812) at 100 % text after a conversation at 200 %: drawn once in the whole height
  // (here 12..363 x 12..329), over the minimap at 251..363 x 12..124, then in its own place under it (12..363 x
  // 132..329) before any frame (the browser probe: the switch stayed in the head of a panel clear of the minimap).
  const first = micPage([12, 12, 363, 329], null, [251, 12, 363, 124])
  let shut = first.run()
  first.panel = [12, 132, 363, 329]
  first.ask()
  first.frame(4)
  assert.equal(first.said.at(-1), false, 'clear of the minimap where it rests: the badge back in its corner')
  shut()
  // A tablet's page held sideways (1024 x 768, touch) at 200 % turned upright: the panel clear of the minimap at
  // 776..1000 x 24..248 before; read at the resize, its old place in the new window (24..744 x 24..380) lay over the
  // minimap's new place (520..744 x 24..248), and once React drew the place it has there (24..744 x 264..620) the switch
  // stayed in its head (the browser probe). Asked once the window's new place is drawn, it never goes there.
  const turned = micPage([24, 24, 760, 419], null, [776, 24, 1000, 248])
  shut = turned.run()
  assert.deepEqual([...turned.said], [false])
  turned.panel = [24, 24, 744, 380]
  turned.map = [520, 24, 744, 248]
  turned.resize()
  turned.panel = [24, 264, 744, 620]
  turned.frame(4)
  assert.ok(turned.said.every((v) => !v), `never in the head: ${JSON.stringify(turned.said)}`)
  shut()
  // Where the panel rests over the minimap (the whole height at 200 %: 24..351 x 24..556 over 127..351 x 24..248), the
  // switch goes into its head at once and stays there, through its entrance and as its status line comes and goes.
  const whole = micPage([24, 32, 351, 564], null, [127, 24, 351, 248])
  whole.moving = true
  shut = whole.run()
  assert.equal(whole.said.at(-1), true, 'over the minimap from its first frame')
  whole.frame(4)
  whole.moving = false
  whole.panel = [24, 24, 351, 556]
  whole.ask()
  whole.frame(2)
  whole.panel = [24, 24, 351, 260]
  whole.ask()
  assert.equal(whole.said.at(-1), true, 'held once at rest, though its box changes')
  // A window that changes size asks afresh: the place it has there, clear of the minimap, takes the switch back out.
  whole.panel = [200, 24, 548, 351]
  whole.map = [564, 24, 788, 248]
  whole.resize()
  whole.frame()
  assert.equal(whole.said.at(-1), false, 'turned sideways, clear of the minimap')
  shut()
  // An overlap seen only while its entrance still runs is not held: two frames on with the entrance over, it is.
  const entering = micPage([474, 150, 1002, 570], [30, 147, 549, 192])
  entering.moving = true
  shut = entering.run()
  entering.frame(2)
  entering.pill = [30, 147, 148, 192]
  entering.ask()
  assert.equal(entering.said.at(-1), false, 'the pill narrowed again before the panel came to rest: nothing held')
  entering.pill = [30, 147, 549, 192]
  entering.ask()
  entering.moving = false
  entering.frame(3)
  entering.pill = [30, 147, 148, 192]
  entering.ask()
  assert.equal(entering.said.at(-1), true, 'at rest over the widened pill: held')
  shut()
})

test('a text size changed during a conversation asks afresh where the microphone\'s switch belongs, as a window that changes size does', () => {
  // On an iPhone page held sideways (667 x 375, touch) at 200 % text the panel rests at 143..463 x 24..351 over the
  // minimap at 419..643 x 24..248, the switch in its head; the Menu's Text size at 100 % moved it to 200..471 x
  // 167..363, clear of the minimap now at 543..655 x 12..124, yet the switch stayed in its head until Done (the browser
  // probe; the same from 200 % to 125 % and to 150 %, and at 568 x 320). Held sideways the panel's place keeps its name
  // at any text size, so nothing asked afresh.
  const page = micPage([143, 24, 463, 351], null, [419, 24, 643, 248])
  page.restyle('--ui-zoom', '2')
  const shut = page.run()
  page.frame(4)
  assert.equal(page.said.at(-1), true, 'at rest over the minimap at 200 %: the switch in its head')
  // Another of <html>'s properties (the HUD's foot published), or the same zoom written again (access.ts writes it on any
  // change of the settings), asks again with the hold kept, as the panel's own box changing does.
  page.panel = [143, 24, 463, 300]
  page.restyle('--hud-foot', '40px')
  page.restyle('--ui-zoom', '2')
  page.ask()
  page.frame(3)
  assert.equal(page.said.at(-1), true, 'held while the text size stays')
  // The Menu's Text size to 100 %: the zoom written onto <html>, then the panel's box at its new size (its observer).
  page.panel = [200, 167, 471, 363]
  page.map = [543, 12, 655, 124]
  page.restyle('--ui-zoom', '1')
  page.ask()
  assert.equal(page.said.at(-1), false, 'clear of the minimap at 100 %: back in its corner')
  page.frame(4)
  assert.equal(page.said.at(-1), false, 'and it stays there')
  // Back to 200 %: over the minimap again, followed at once and held once at rest.
  page.panel = [143, 24, 463, 351]
  page.map = [419, 24, 643, 248]
  page.restyle('--ui-zoom', '2')
  page.ask()
  assert.equal(page.said.at(-1), true)
  page.frame(4)
  // To 150 % with no box changing size (no observer asks): the next frame asks afresh all the same.
  page.panel = [200, 18, 467, 357]
  page.map = [481, 18, 649, 186]
  page.restyle('--ui-zoom', '1.5')
  page.frame()
  assert.equal(page.said.at(-1), false, 'clear of the minimap at 150 %: back in its corner on the next frame')
  page.frame(4)
  assert.equal(page.said.at(-1), false)
  shut()
})

test('the switch moves in the paint that shows what put the panel over it, and no ResizeObserver callback draws React: the answer goes onto <html>', () => {
  // On an iPhone page upright (375 x 812, touch) at 200 % text every conversation's opening reported a ResizeObserver loop
  // (notifications left undelivered, a window error event; the browser probe): drawn from the observer's callback
  // (flushSync), the answer drew every update then waiting, the HUD's newest snapshot among them, which took the Talk chip
  // off the HUD's foot; the panel grew as the foot went, inside the observers' turn, and its new size went undelivered.
  // With the panel itself observed, a caption coming or going at that phone's foot during a conversation did the same
  // from the HUD's own observer (the foot it publishes sets the panel's height, and the panel is the shallower box). At
  // 1100 x 600 and 150 % a sentence heard widened the pill under the panel's edge, and that frame must not show it there.
  assert.doesNotMatch(LAYER, /flushSync/)
  const conv = LAYER.slice(LAYER.indexOf('function Conversation('))
  assert.doesNotMatch(conv, /setOverMap|setOverCaptions|\[overMap\]|\[overCaptions\]/, 'no React state for the answer')
  assert.match(conv, /\n {2}\/\/ After each render, before its paint\.\n {2}useLayoutEffect\(\(\) => \{\n {4}ask\.current\?\.\(\)\n {2}\}\)\n/, 'asked after every render too')
  // A sentence in the HUD's snapshot: the pill drawn wider in the same commit as the panel, whose render asks.
  const heard = micPage([474, 150, 1002, 570], [30, 147, 148, 192])
  let shut = heard.run()
  assert.deepEqual([...heard.said], [false], 'clear of the pill as it opens')
  assert.ok(heard.observed.has(heard.mapEl) && heard.observed.has(heard.pillEl), 'the minimap and the pill are watched')
  assert.ok(!heard.observed.has(heard.el), 'never the panel itself')
  heard.pill = [30, 147, 549, 192]
  heard.render()
  assert.equal(heard.said.at(-1), true, 'written in the commit that widened it')
  shut()
  assert.equal(heard.said.at(-1), false, 'let go as the panel goes')
  // The pill wider with no render (its observer): written in the observer's own callback.
  const grown = micPage([474, 150, 1002, 570], [30, 147, 148, 192])
  shut = grown.run()
  grown.pill = [30, 147, 549, 192]
  const before = grown.said.length
  grown.ask()
  assert.deepEqual(grown.said.slice(before), [true])
  shut()
  // The panel moved by a length on <html> (a wide strip's captions published from the HUD's own observer, here over the
  // pill): <html>'s style asks, with no observer on the panel.
  const moved = micPage([474, 220, 1002, 570], [30, 147, 549, 192])
  shut = moved.run()
  assert.equal(moved.said.at(-1), false)
  moved.panel = [474, 160, 1002, 570]
  moved.restyle('--hud-captions-peak', '120px')
  assert.equal(moved.said.at(-1), true, 'written as the length changes')
  assert.ok(!moved.observed.has(moved.el))
  shut()
})

/**
 * TalkLayer.tsx's warmLines and what it reads, as they stand in the source, in a fake page: idle callbacks (or timers
 * only, where `idle` is false), each kept in `pending` until `step` runs them, and the line reader replaced by one that
 * notes each line it is given in `read`.
 */
function warmPage(idle = true) {
  const src = between(LAYER, '/** Lines read through the line reader while the page is idle', '\n/** The focus requests')
  const pending = new Map<number, { fn: () => void; how: string; wait: number }>()
  let id = 0
  const read: string[] = []
  const later = (how: string) => (fn: () => void, wait: number | { timeout: number }) => {
    pending.set(++id, { fn, how, wait: typeof wait === 'number' ? wait : wait.timeout })
    return id
  }
  const forget = (n: number) => { pending.delete(n) }
  const ctx = createContext({
    intentOf: (line: string) => { read.push(line); return 'greet' },
    setTimeout: later('timer'), clearTimeout: forget,
    ...(idle ? { requestIdleCallback: later('idle'), cancelIdleCallback: forget } : {}),
  })
  const got = new Script(plain(`${src}\n;({ warmLines, WARM_LINES })`)).runInContext(ctx) as { warmLines: () => () => void; WARM_LINES: readonly string[] }
  return {
    ...got, read, pending,
    /** Runs what is pending (an idle moment, or the timer's time). */
    step: () => { const now = [...pending.values()]; pending.clear(); for (const p of now) p.fn() },
  }
}

test('the line reader is read twice while the page is idle, once a page, so the first line a player sends never waits on its patterns', () => {
  // The first read of the line reader (talkLines.ts intentOf) compiles the goodbye rule's large patterns, tens of
  // milliseconds on a desktop and more on a phone, and the second tiers them up: both landed on the first line the
  // player sent, as they sent it.
  assert.match(between(LAYER, 'export function TalkPanel(', '\n  return (\n'), /\n {2}useEffect\(\(\) => warmLines\(\), \[\]\)\n/, 'from the talk layer\'s mount')
  assert.match(LAYER, /\nimport \{ intentOf \} from '\.\.\/08_Swarm\/talkLines\.ts'\n/)
  const page = warmPage()
  assert.equal(page.WARM_LINES.length, 2)
  page.warmLines()
  assert.deepEqual(page.read, [], 'nothing read as the layer mounts')
  assert.deepEqual([...page.pending.values()].map((p) => p.how), ['idle'], 'one idle moment asked for')
  assert.ok([...page.pending.values()].every((p) => p.wait > 0 && p.wait <= 10_000), 'with a longest wait, for a page never idle')
  page.step()
  assert.deepEqual(page.read, [page.WARM_LINES[0]], 'one line per idle moment')
  assert.equal(page.pending.size, 1)
  page.step()
  assert.deepEqual(page.read, [...page.WARM_LINES])
  assert.equal(page.pending.size, 0, 'and no more')
  page.warmLines()
  assert.equal(page.pending.size, 0, 'once a page: a layer mounted again reads nothing more')
  // A layer unmounted before its idle moment cancels it, and the next mount reads what is left (React's strict mode
  // mounts it twice).
  const again = warmPage()
  again.warmLines()()
  assert.equal(again.pending.size, 0)
  const stop = again.warmLines()
  again.step()
  stop()
  assert.deepEqual([again.read, again.pending.size], [[again.WARM_LINES[0]], 0])
  again.warmLines()
  again.step()
  assert.deepEqual(again.read, [...again.WARM_LINES], 'each line read once')
  // A browser without idle callbacks (Safari): a timer instead.
  const safari = warmPage(false)
  safari.warmLines()
  assert.deepEqual([...safari.pending.values()].map((p) => p.how), ['timer'])
  assert.ok([...safari.pending.values()].every((p) => p.wait > 0))
  safari.step()
  safari.step()
  assert.deepEqual(safari.read, [...safari.WARM_LINES])
  // What it reads reaches the goodbye rule (no question mark ends it early) and passes the 14A screen (not refused).
  for (const line of page.WARM_LINES) {
    assert.ok(line.length <= 40 && !line.includes('?'), line)
    assert.notEqual(intentOf(line), 'refused', line)
  }
})

test('in a wide window short at the text size her lines keep their room: the ORC Notice closes the Controls list instead of standing under every view', () => {
  // Under every view at 200 % text the notice's two lines and its rule left her lines 9 of their 205 px (the zoom's own)
  // at 700 x 500, her goals and her answers all but hidden above the field, and 91 at 1280 x 720. As a phone held
  // sideways does, a window under 30 rem tall at the zoom (960 px at 200 %, 720 px at 150 %) keeps it for the full list,
  // where it scrolls with the lines.
  assert.match(CONCIERGE, /\nconst NOTICE_ROOM_REM = 30\nfunction roomTall\(rem: number, zoom: number\): ReturnType<typeof mediaStore> \{\n\s+return roomStore\(`\(min-height: \$\{Math\.round\(rem \* 16 \* Math\.max\(1, zoom\)\)\}px\)`\)\n\}/)
  assert.match(CONCIERGE, /const tall = roomTall\(NOTICE_ROOM_REM, zoom\)\n\s+const noticeRoom = useSyncExternalStore\(tall\.subscribe, tall\.matches, tall\.server\)/)
  assert.match(CONCIERGE, /const noticeInList = wide && !noticeRoom\n\s+const notice = \(!tight && !noticeInList\) \|\| view === 'help'\n/)
  // In the list: inside the box that scrolls, last; under the card otherwise, as before.
  const card = between(CONCIERGE, '  const card = (\n    <aside', '\n  return (\n')
  const body = between(card, 'data-card-body>', "\n          </div>\n\n          {view === 'ask' && (")
  assert.match(body, /\{view === 'help' && \([^]*?\)\}\n\n\s+\{notice && noticeInList && \(\n\s+<p className=\{`mt-3\.5 border-t pt-2\.5 text-\[11px\] leading-snug \$\{rule\} \$\{muted\}`\} data-notice="orc">\n\s+\{orc\}\n\s+<\/p>\n\s+\)\}$/)
  assert.match(card, /\{notice && !noticeInList && \(\n\s+<p className=\{`\$\{tight \? 'mt-2 pt-2' : 'mt-3\.5 pt-2\.5'\} /)
  assert.equal(card.match(/data-notice="orc"/g)?.length, 2, 'one notice, in one place or the other')
})
