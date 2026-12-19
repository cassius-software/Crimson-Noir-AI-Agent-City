// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It holds the design system to its word. brand/tokens.json is the one source of the
 * tokens and src/brand/tokens.css is what the page reads, so every colour and every glass number must be the same in
 * both, and the same again in the names Tailwind is handed. And the glass makes a promise the eye cannot check: with
 * anything at all behind it, pure white included, every text colour it carries holds 4.5:1 (WCAG 2 AA for text) and
 * crimson as a dot, an edge or a focus ring holds 3:1 (AA for what is not text), on the blurred glass, on the solid
 * glass of the fallbacks, on a control lying on either and on the filled crimson button. The test composites the
 * layers the way the browser does (the backdrop dimmed, the ink over it, the crimson light over that at its
 * strongest, a control's fill over that) and measures. It also pins that the fallbacks exist: no backdrop-filter,
 * reduced transparency (unless data-glass="clear"), data-glass="solid", forced colours and reduced motion.
 * What breaks if it is removed? A token could drift between the two files, a new text colour could go onto the glass
 * too dim to read against a bright sky, or a fallback could be dropped, and nothing would say so until a player could
 * not read a card at noon.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readdirSync, readFileSync } from 'node:fs'

const CSS = readFileSync(new URL('./tokens.css', import.meta.url), 'utf8')
const TOKENS = JSON.parse(readFileSync(new URL('../../brand/tokens.json', import.meta.url), 'utf8')) as {
  color: Record<string, { value: string; role: string }>
  glass: {
    tint: { value: string }
    panel: { alpha: number; solid: number; blur: number }
    card: { alpha: number; solid: number; blur: number }
    backdrop: { saturate: number; dim: number }
    edge: { value: string; alpha: number; width: number; hover: number }
    rim: { value: string; alpha: number }
    sheen: { value: string; alpha: number }
    light: { value: string; alpha: number; reach: number; max: number }
    shadow: { value: string; alpha: number; y: number; blur: number }
    control: { value: string; rest: number; hover: number; press: number; edge: number }
    selected: { value: string; alpha: number; edge: string; width: number }
    primary: { rest: string; hover: string; press: string; text: string }
    divider: { value: string; alpha: number }
    focus: { value: string; width: number; offset: number; inside: number }
    text: Record<string, string>
    hit: { fine: number; coarse: number }
  }
}

type Rgb = readonly [number, number, number]

/** `#rrggbb` as three channels, 0 to 255. */
function rgb(hex: string): Rgb {
  assert.match(hex, /^#[0-9a-f]{6}$/, `${hex} is a six-digit lower-case colour`)
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as unknown as Rgb
}
/** `top` at `alpha` over `under`, in sRGB bytes, as a browser composites. */
function over(top: Rgb, alpha: number, under: Rgb): Rgb {
  return top.map((v, i) => v * alpha + under[i]! * (1 - alpha)) as unknown as Rgb
}
/** WCAG 2 relative luminance. */
function luminance(c: Rgb): number {
  const [r, g, b] = c.map((v) => {
    const s = v / 255
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
}
/** WCAG 2 contrast ratio. */
function contrast(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi! + 0.05) / (lo! + 0.05)
}

/** The value of a custom property in the first `:root` block that declares it. */
function prop(name: string): string {
  const m = new RegExp(`^\\s*${name}:\\s*([^;]+);`, 'm').exec(CSS)
  assert.ok(m, `${name} is declared in tokens.css`)
  return m[1]!.trim()
}

const G = TOKENS.glass
const WHITE: Rgb = [255, 255, 255]
const BLACK: Rgb = [0, 0, 0]
const INK = rgb(G.tint.value)

/**
 * The glass at its worst for light text: pure white behind it. Blurred, the white is dimmed first (saturation leaves a
 * grey alone) and the ink laid over it; solid, the ink is laid over the white as it is. `light` adds the crimson light
 * at its strongest, as at the very top edge.
 */
function glass(kind: 'panel' | 'card', solid: boolean, light: boolean, behind: Rgb = WHITE): Rgb {
  const seen = solid ? behind : (behind.map((v) => v * G.backdrop.dim) as unknown as Rgb)
  const fill = over(INK, solid ? G[kind].solid : G[kind].alpha, seen)
  return light ? over(rgb(G.light.value), G.light.alpha, fill) : fill
}
const EVERY_GLASS = (['panel', 'card'] as const).flatMap((kind) => [false, true].flatMap((solid) => [false, true].map((light) => ({ kind, solid, light, name: `${solid ? 'solid ' : ''}${kind}${light ? ' under the light' : ''}` }))))

test('every colour of tokens.json is the same custom property and the same Tailwind colour in tokens.css', () => {
  const names = Object.keys(TOKENS.color)
  assert.ok(names.length >= 20, 'the palette, with the four the glass added')
  for (const name of names) {
    const { value, role } = TOKENS.color[name]!
    rgb(value)
    assert.ok(role.length > 0, `${name} has a role`)
    assert.equal(prop(`--noir-${name}`), value, `--noir-${name}`)
    // White is the page's own; Tailwind already has it.
    if (name !== 'white') assert.equal(prop(`--color-noir-${name}`), value, `--color-noir-${name}`)
  }
  // And nothing in the stylesheet's palette that the token file does not name.
  for (const m of CSS.matchAll(/^\s*--(?:color-)?noir-([a-z0-9-]+):\s*(#[0-9a-fA-F]{6});/gm)) {
    if (m[1] === 'focus') continue
    assert.equal(TOKENS.color[m[1]!]?.value, m[2], `--noir-${m[1]} is a colour of tokens.json`)
  }
})

test('the glass numbers of tokens.json are the ones tokens.css carries', () => {
  assert.equal(Number(prop('--noir-glass-panel-alpha')), G.panel.alpha)
  assert.equal(Number(prop('--noir-glass-card-alpha')), G.card.alpha)
  assert.equal(Number(prop('--noir-glass-panel-solid')), G.panel.solid)
  assert.equal(Number(prop('--noir-glass-card-solid')), G.card.solid)
  assert.equal(prop('--noir-glass-panel-blur'), `${G.panel.blur}px`)
  assert.equal(prop('--noir-glass-card-blur'), `${G.card.blur}px`)
  assert.equal(Number(prop('--noir-glass-saturate')), G.backdrop.saturate)
  assert.equal(Number(prop('--noir-glass-dim')), G.backdrop.dim)
  const [r, g, b] = INK
  assert.equal(prop('--noir-glass-panel'), `rgb(${r} ${g} ${b} / var(--noir-glass-panel-alpha))`)
  assert.equal(prop('--noir-glass-card'), `rgb(${r} ${g} ${b} / var(--noir-glass-card-alpha))`)
  assert.equal(prop('--noir-glass-panel-filter'), 'blur(var(--noir-glass-panel-blur)) saturate(var(--noir-glass-saturate)) brightness(var(--noir-glass-dim))')
  assert.equal(prop('--noir-glass-card-filter'), 'blur(var(--noir-glass-card-blur)) saturate(var(--noir-glass-saturate)) brightness(var(--noir-glass-dim))')
  const css = (hex: string, alpha: number): string => `rgb(${rgb(hex).join(' ')} / ${alpha})`
  assert.equal(prop('--noir-glass-edge'), css(G.edge.value, G.edge.alpha))
  assert.equal(prop('--noir-glass-edge-hover'), css(G.edge.value, G.edge.hover))
  assert.equal(prop('--noir-glass-rim'), css(G.rim.value, G.rim.alpha))
  assert.equal(prop('--noir-glass-sheen'), css(G.sheen.value, G.sheen.alpha))
  assert.equal(prop('--noir-glass-light'), css(G.light.value, G.light.alpha))
  assert.equal(prop('--noir-glass-shadow'), `0 ${G.shadow.y}px ${G.shadow.blur}px ${css(G.shadow.value, G.shadow.alpha)}`)
  assert.equal(prop('--noir-control'), css(G.control.value, G.control.rest))
  assert.equal(prop('--noir-control-hover'), css(G.control.value, G.control.hover))
  assert.equal(prop('--noir-control-press'), css(G.control.value, G.control.press))
  assert.equal(prop('--noir-control-edge'), css(G.control.value, G.control.edge))
  assert.equal(prop('--noir-selected'), css(G.selected.value, G.selected.alpha))
  assert.equal(prop('--noir-divider'), css(G.divider.value, G.divider.alpha))
  // The same washes as Tailwind colours, so `border-noir-divider` and `bg-noir-control` exist as utilities.
  for (const name of ['divider', 'control', 'control-hover', 'control-press', 'control-edge', 'selected']) assert.equal(prop(`--color-noir-${name}`), prop(`--noir-${name}`), `--color-noir-${name}`)
  assert.equal(prop('--noir-focus'), G.focus.value)
  assert.equal(prop('--noir-line-focus'), `${G.focus.width}px`)
  assert.equal(prop('--noir-hit'), `${G.hit.fine}px`)
  assert.match(CSS, new RegExp(`@media \\(pointer: coarse\\) \\{\\s*:root \\{\\s*--noir-hit: ${G.hit.coarse}px;`), 'a finger gets the larger target')
  // The finger's size is the touch layer's own rule (touchLayout.ts), which the page checks on a real phone screen.
  const touch = readFileSync(new URL('../04_Connect_Hardware/touchLayout.ts', import.meta.url), 'utf8')
  assert.equal(G.hit.coarse, Number(/minTarget: (\d+),/.exec(touch)![1]), 'one least size under a finger, everywhere')
  assert.ok(CSS.includes(`linear-gradient(to bottom, var(--noir-glass-light), transparent min(${G.light.reach * 100}%, ${G.light.max}px))`), 'the light falls as the tokens say')
  // The glass is made of the palette: its named colours are tokens, not strays.
  const palette = new Set(Object.values(TOKENS.color).map((c) => c.value))
  for (const hex of [G.tint.value, G.edge.value, G.rim.value, G.sheen.value, G.light.value, G.shadow.value, G.control.value, G.selected.value, G.selected.edge, G.divider.value, G.focus.value, ...Object.values(G.text)]) {
    assert.ok(palette.has(hex), `${hex} is a colour of the palette`)
  }
})

test('text on the glass holds 4.5:1 with pure white behind it, on every glass and under the crimson light', () => {
  // Each role is one colour of the palette, so a renderer that knows the palette knows the roles: an error and a
  // link are the same bright crimson (an error is told from a link by its words and its place, not by a second red).
  const ROLE: Record<string, string> = { primary: 'titanium-100', body: 'titanium-200', secondary: 'titanium-300', accent: 'crimson-bright', error: 'crimson-bright', caution: 'amber', go: 'go' }
  assert.deepEqual(Object.keys(G.text), Object.keys(ROLE))
  for (const [role, name] of Object.entries(ROLE)) assert.equal(G.text[role], TOKENS.color[name]!.value, `${role} is ${name}`)
  for (const g of EVERY_GLASS) {
    const bg = glass(g.kind, g.solid, g.light)
    for (const [role, hex] of Object.entries(G.text)) {
      const c = contrast(rgb(hex), bg)
      assert.ok(c >= 4.5, `${role} ${hex} on the ${g.name}: ${c.toFixed(2)}:1`)
    }
    // Pure white text (an echoed command, a chosen control's word) can only do better than the primary.
    assert.ok(contrast(WHITE, bg) >= contrast(rgb(G.text.primary!), bg))
  }
})

test('text holds on the glass over black too, where the glass is at its darkest', () => {
  for (const g of EVERY_GLASS) {
    const bg = glass(g.kind, g.solid, g.light, BLACK)
    for (const [role, hex] of Object.entries(G.text)) assert.ok(contrast(rgb(hex), bg) >= 4.5, `${role} on the ${g.name} over black`)
  }
})

test('crimson as a dot, an edge or a rule holds 3:1 on every glass, and the dimmest palette text does not belong there', () => {
  const crimson = rgb(TOKENS.color['crimson']!.value)
  for (const g of EVERY_GLASS) {
    const c = contrast(crimson, glass(g.kind, g.solid, g.light))
    assert.ok(c >= 3, `crimson on the ${g.name}: ${c.toFixed(2)}:1`)
  }
  // Why titanium-300 exists: titanium-400, the secondary text of solid ink, falls under 4.5:1 on the glass at noon.
  const dim = contrast(rgb(TOKENS.color['titanium-400']!.value), glass('panel', false, true))
  assert.ok(dim < 4.5, `titanium-400 on the panel under the light is ${dim.toFixed(2)}:1: never text on glass`)
  assert.ok(!Object.values(G.text).includes(TOKENS.color['titanium-400']!.value))
  // And crimson itself is not a text colour on glass: crimson-bright is.
  assert.ok(contrast(crimson, glass('panel', false, true)) < 4.5)
  assert.equal(G.text['accent'], TOKENS.color['crimson-bright']!.value)
})

test('a control on the glass: its word at rest, lit and pressed, a field\'s placeholder, a chosen one, and the focus ring', () => {
  const word = rgb(G.text['primary']!)
  const placeholder = rgb(G.text['secondary']!)
  const focus = rgb(G.focus.value)
  for (const g of EVERY_GLASS) {
    const bg = glass(g.kind, g.solid, g.light)
    for (const [state, alpha] of [['rest', G.control.rest], ['hover', G.control.hover], ['press', G.control.press]] as const) {
      const fill = over(rgb(G.control.value), alpha, bg)
      assert.ok(contrast(word, fill) >= 4.5, `a control's word, ${state}, on the ${g.name}: ${contrast(word, fill).toFixed(2)}:1`)
    }
    // A field is a control at rest; its placeholder is the secondary text.
    const well = over(rgb(G.control.value), G.control.rest, bg)
    assert.ok(contrast(placeholder, well) >= 4.5, `a placeholder on the ${g.name}: ${contrast(placeholder, well).toFixed(2)}:1`)
    // The chosen one: white on the crimson wash, inside a crimson edge that stands off the glass beside it.
    const wash = over(rgb(G.selected.value), G.selected.alpha, bg)
    assert.ok(contrast(WHITE, wash) >= 4.5, `a chosen control's word on the ${g.name}`)
    assert.ok(contrast(rgb(G.selected.edge), bg) >= 3, `a chosen control's edge on the ${g.name}`)
    assert.ok(contrast(focus, bg) >= 3, `the focus ring on the ${g.name}`)
  }
  // And by shape: the chosen edge is twice as wide as a control's (its border, and as much again inside it), so the
  // choice never rests on hue alone; a person who cannot tell crimson from grey still sees the thicker edge.
  assert.equal(G.selected.width, 2 * G.edge.width)
  assert.equal(prop('--noir-line'), `${G.edge.width}px`)
  assert.match(CSS, /\[aria-current='true'\], \.is-active\) \{\s*color: var\(--noir-white\);\s*background-color: var\(--noir-selected\);\s*border-color: var\(--noir-crimson\);\s*box-shadow: inset 0 0 0 var\(--noir-line\) var\(--noir-crimson\);/, 'the chosen edge: the border and a line inside it')
  // Around a control the ring lies on the glass. A glass surface that is itself pressed (a HUD chip, a thumb
  // control) has the world outside it, a white sky included, where the pale ring would be lost: it wears the ring
  // inside its own edge, by a rule outside every layer so that no utility can move it back out. Only what is
  // pressed: a card that takes the focus by script (tabindex -1) must not light up whole.
  assert.ok(contrast(focus, WHITE) < 3, 'which is why the ring may not lie outside the glass')
  const inside = /\n:is\(button, a, summary, \[role='button'\]\):is\(\.noir-glass, \.noir-glass-card\):focus-visible \{\s*outline: var\(--noir-line-focus\) solid var\(--noir-focus\);\s*outline-offset: (-?\d+)px;\s*\}/.exec(CSS)
  assert.ok(inside, 'the rule is there, at the top level of the sheet')
  assert.equal(Number(inside![1]), G.focus.inside)
  assert.ok(G.focus.inside <= -(G.focus.width + G.edge.width), 'the whole ring, and the hairline outside it, are over the glass')
  assert.match(CSS, /:is\(\.noir-button, \.noir-button-primary, \.noir-control, \.noir-field\):focus-visible \{\s*outline: var\(--noir-line-focus\) solid var\(--noir-focus\);\s*outline-offset: 2px;/)
  assert.equal(G.focus.offset, 2)
})

test('the primary button: white on crimson-strong at rest, lit and pressed, and a focus ring that shows beside it', () => {
  assert.equal(G.primary.rest, TOKENS.color['crimson-strong']!.value)
  assert.equal(G.primary.text, TOKENS.color['white']!.value)
  for (const [state, fill] of [['rest', G.primary.rest], ['hover', G.primary.hover], ['press', G.primary.press]] as const) {
    assert.ok(contrast(rgb(G.primary.text), rgb(fill)) >= 4.5, `white on the ${state} fill ${fill}: ${contrast(WHITE, rgb(fill)).toFixed(2)}:1`)
    assert.ok(contrast(rgb(G.focus.value), rgb(fill)) >= 3, `the focus ring beside the ${state} fill`)
  }
  // The brand's crimson itself is a hair short under white text, which is why the filled button has its own colour.
  assert.ok(contrast(WHITE, rgb(TOKENS.color['crimson']!.value)) < 4.5)
  assert.match(CSS, /\.noir-button-primary \{\s*color: var\(--noir-white\);\s*background-color: var\(--noir-crimson-strong\);/)
  assert.match(CSS, new RegExp(`\\.noir-button-primary:hover \\{\\s*background-color: ${G.primary.hover};`), 'the lit fill is the token')
  assert.match(CSS, new RegExp(`\\.noir-button-primary:active \\{\\s*background-color: ${G.primary.press};`), 'the pressed fill is the token')
})

test('the solid glass is never lighter than the blurred glass, so a fallback cannot lose contrast', () => {
  for (const kind of ['panel', 'card'] as const) {
    assert.ok(G[kind].solid > G[kind].alpha && G[kind].solid < 1, `${kind}: solid is more ink, and still not a wall`)
    assert.ok(luminance(glass(kind, true, false)) <= luminance(glass(kind, false, false)), `${kind}: the solid fill is as dark at noon`)
  }
  assert.ok(G.card.alpha > G.panel.alpha && G.card.blur > G.panel.blur, 'a card is read at length: more ink, more blur')
})

test('the fallbacks: no backdrop-filter, reduced transparency, the page\'s own switch, forced colours, reduced motion', () => {
  const swap = '--noir-glass-panel-alpha: var\\(--noir-glass-panel-solid\\);\\s*--noir-glass-card-alpha: var\\(--noir-glass-card-solid\\);\\s*--noir-glass-panel-filter: none;\\s*--noir-glass-card-filter: none;'
  assert.match(CSS, new RegExp(`@supports not \\(\\(backdrop-filter: blur\\(1px\\)\\) or \\(-webkit-backdrop-filter: blur\\(1px\\)\\)\\) \\{\\s*:root \\{\\s*${swap}`), 'a browser that cannot blur what is behind')
  assert.match(CSS, new RegExp(`@media \\(prefers-reduced-transparency: reduce\\) \\{\\s*:root:not\\(\\[data-glass='clear'\\]\\) \\{\\s*${swap}`), 'a person who asked for less transparency, unless the player asked for the glass (access glass on)')
  // The player's glass on beats the system's switch, never a browser that cannot blur: no rule but that one names it.
  assert.equal(CSS.match(/data-glass='clear'/g)?.length, 1, 'clear is named once, in the reduced-transparency rule')
  assert.match(CSS, new RegExp(`html\\[data-glass='solid'\\] \\{\\s*${swap}`), 'the lite profile, and the page until a city runs')
  assert.match(CSS, /@media \(forced-colors: active\) \{\s*\.noir-glass,\s*\.noir-glass-card,\s*\.noir-panel \{[^}]*backdrop-filter: none;[^}]*border-color: CanvasText;/)
  assert.match(CSS, /@media \(forced-colors: active\) \{\s*\.noir-glass,\s*\.noir-glass-card,\s*\.noir-panel \{\s*background-color: Canvas;/, 'forced colours: an opaque fill, not the glass\'s alpha over a city no longer blurred')
  assert.match(CSS, /@media \(prefers-reduced-motion: reduce\) \{\s*\.noir-button,\s*\.noir-button-primary,\s*\.noir-control \{\s*transition: none;/)
  // Both spellings of the filter, the prefixed one first, wherever the glass is made.
  const made = [...CSS.matchAll(/-webkit-backdrop-filter: (var\(--noir-glass-(?:panel|card)-filter\));\s*backdrop-filter: (var\(--noir-glass-(?:panel|card)-filter\));/g)]
  assert.equal(made.length, 2, 'the panel and the card')
  for (const m of made) assert.equal(m[1], m[2])
  // The glass is read only through the swapped properties: no class states its own alpha or blur.
  const classes = CSS.slice(CSS.indexOf('/* Structural classes'))
  assert.doesNotMatch(classes.replace(/blur\(1px\)/g, ''), /blur\(\d|rgb\(5 5 7/, 'the classes read the tokens')
  // The classes sit in the components layer, so a utility beside one wins; the swaps stay outside it, beside the tokens they swap.
  assert.equal(CSS.match(/^@layer components \{$/gm)?.length, 2)
  assert.match(CSS, /^:root \{\n  \/\*[^\n]*\*\/\n  color-scheme: dark;/m, 'the browser\'s own parts are dark too')
})

/** Every source file of the page that can carry a class name or a style: components and the modules beside them. */
function sources(dir: URL, out: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const at = new URL(entry.name + (entry.isDirectory() ? '/' : ''), dir)
    if (entry.isDirectory()) sources(at, out)
    else if (/\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) && !entry.name.endsWith('.d.ts')) out.push(at.pathname)
  }
  return out
}

test('no component paints with a stock palette colour or blurs on its own: the glass classes are the only glass', () => {
  // A utility that names one of the framework's own colour scales (the palette's own amber, crimson and go are
  // noir-amber, noir-crimson, noir-go and carry no scale number).
  const STOCK = /\b(?:bg|text|border|ring|outline|from|via|to|fill|stroke|shadow|divide|decoration|accent|caret|placeholder)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-(?:50|[1-9]00|950)\b/g
  // A blur a component asks for itself has none of the fallbacks (no solid glass on the lite profile, none under
  // reduced transparency) and is not flattened by high contrast.
  // A style sheet a component carries as text (the console's) may wear the glass through the tokens, never its own.
  const BLUR = /\bbackdrop-(?:blur|saturate|brightness|contrast)\b|\bbackdropFilter\b|\bWebkitBackdropFilter\b|backdrop-filter:(?! (?:var\(--noir-glass-(?:panel|card)-filter\)|none))/g
  const files = sources(new URL('../', import.meta.url))
  assert.ok(files.length > 200, 'the walk found the page\'s sources')
  const found: string[] = []
  for (const file of files) {
    const text = readFileSync(file, 'utf8')
    for (const re of [STOCK, BLUR]) for (const m of text.matchAll(re)) found.push(`${file.slice(file.indexOf('/src/') + 1)}: ${m[0]}`)
  }
  assert.deepEqual(found, [], 'a colour is a token (text-noir-*, bg-noir-*, border-noir-*), glass is .noir-glass or .noir-glass-card')
})

