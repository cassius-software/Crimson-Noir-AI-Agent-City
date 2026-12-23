// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It holds everything the product shows outside its own page to the same tokens as the
 * page (brand/STYLE.md, "Outside the page"): the OS's terminal and self-test film draw with brand/tokens.json's values
 * and with no colour of their own beside them (but the film's 3D room's fog and marker, and its one listed colour of
 * its own), the film's panes are the page's solid glass, the installers' art and the home-screen icons are exactly
 * what tools/brand/art.mjs draws from the tokens (so a changed colour cannot leave an old picture behind), the
 * maskable icon keeps the mark inside the circle every launcher keeps, the desktop window asks for the dark theme and
 * its installers' paths reach the art, the title bar's forced-colours rule is there, and the repository's badges are
 * black and red.
 * What breaks if it is removed? A token could change on the page and not in the OS or the pictures, a stray grey
 * could come back into the film, and the installers or the home-screen icon could drift back to a stock look, with
 * nothing to say so.
 */
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { test } from 'node:test'

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8')

type Entry = { value?: string; rust?: string | string[]; from?: string; keep?: number; tint?: string; rim?: number; tick?: number }
const TOKENS = JSON.parse(read('brand/tokens.json')) as {
  color: Record<string, { value: string }>
  glass: { tint: { value: string }; panel: { alpha: number; solid: number }; rim: { value: string; alpha: number } }
  terminal: Record<string, Entry>
  tutorial: Record<string, Entry | string>
}

// tools/ is plain JavaScript with no types; a computed specifier keeps the page's typecheck off it.
const ART_TOOL: string = '../../tools/brand/art.mjs'
const PWA: string = '../../tools/web/pwa.mjs'
type Art = { file: string; w: number; h: number }
const art = (await import(ART_TOOL)) as {
  ART: readonly Art[]
  MASKABLE_SCALE: number
  check(): string[]
  render(a: Art): Uint8Array
  bmpPixels(buf: Buffer): { w: number; h: number; bits: number }
  pngPixels(buf: Buffer): { w: number; h: number }
  rgbOf(hex: string): [number, number, number]
  skylineRects(): [number, number, number, number][]
  street(): [number, number, number, number]
}
const web = (await import(PWA)) as {
  ICONS: readonly { name: string; from: string; size: number; purpose: string }[]
  manifest(): { background_color: string; theme_color: string; icons: { src: string; purpose: string }[] }
}

const hex = (rgb: string) => `0x${rgb.slice(1).toLowerCase()}`

/** `const NAME: u32 = 0x......;` in a Rust file, by name. */
function rustColours(src: string): Map<string, string> {
  return new Map([...src.matchAll(/^const ([A-Z_]+): u32 = (0x[0-9a-f]{6});/gm)].map((m) => [m[1]!, m[2]!]))
}

/** A Rust file without its test module (the colours a test passes as seeds are not colours). */
const shipped = (src: string) => src.split('#[cfg(test)]')[0]!

test('the Crimson Terminal draws with the terminal tokens, value for value', () => {
  const term = shipped(read('crimson_noir_os/crates/noir_core/src/term.rs'))
  const named = rustColours(term)
  for (const [key, entry] of Object.entries(TOKENS.terminal)) {
    if (typeof entry.value !== 'string' || !entry.value.startsWith('#')) continue
    if (typeof entry.rust === 'string' && /^[A-Z_]+$/.test(entry.rust)) assert.equal(named.get(entry.rust), hex(entry.value), `terminal.${key} is term.rs's ${entry.rust}`)
    else assert.ok(term.includes(hex(entry.value)), `terminal.${key} (${entry.value}) is a colour term.rs draws with`)
  }
  // And the other way: every colour term.rs draws with is one of the terminal tokens.
  const values = new Set(Object.values(TOKENS.terminal).flatMap((e) => (typeof e.value === 'string' && e.value.startsWith('#') ? [hex(e.value)] : [])))
  const stray = [...term.matchAll(/\b0x[0-9a-f]{6}\b/gi)].map((m) => m[0].toLowerCase()).filter((c) => !values.has(c))
  assert.deepEqual([...new Set(stray)], [], "no colour of term.rs's own")
})

test('the OS self-test film draws with the tutorial tokens, each a colour of the page but its own spent step, and with nothing else', () => {
  const src = shipped(read('crimson_noir_os/crates/noir_core/src/tutorial.rs'))
  const named = rustColours(src)
  const T = TOKENS.tutorial
  for (const [key, entry] of Object.entries(T)) {
    if (typeof entry === 'string' || typeof entry.value !== 'string') continue
    assert.equal(named.get(entry.rust as string), hex(entry.value), `tutorial.${key} is tutorial.rs's ${String(entry.rust)}`)
    if (entry.from === 'glass.rim') assert.equal(entry.value, TOKENS.glass.rim.value, `tutorial.${key} is the glass's lit edge`)
    else if (entry.from) assert.equal(entry.value, TOKENS.color[entry.from]?.value, `tutorial.${key} is ${entry.from}`)
  }
  // The text roles are the glass's: no text colour of the film's own.
  assert.equal((T['text'] as Entry).from, 'titanium-100')
  assert.equal((T['dim'] as Entry).from, 'titanium-300')
  assert.equal((T['ok'] as Entry).from, 'go')
  assert.equal((T['spent'] as Entry).from, undefined, 'the one colour of the film\'s own, and said so')
  // Every colour constant is a token's, by name and value: a named colour of the film's own fails here.
  const rustNames = new Set(Object.values(T).flatMap((e) => (typeof e === 'string' || typeof e.rust !== 'string' ? [] : [e.rust])))
  for (const [name, value] of named) {
    if (name === 'GLASS_TINT') assert.equal(value, hex((T['pane'] as Entry).tint!), 'the pane\'s tint')
    else assert.ok(rustNames.has(name), `tutorial.rs's ${name} (${value}) is no tutorial token`)
  }
  // Every other colour literal is the 3D room's, each once in its own place: its fog and the marker over the looping
  // agent.
  const tokens = new Set([...Object.values(T).flatMap((e) => (typeof e === 'string' || typeof e.value !== 'string' ? [] : [hex(e.value)])), hex((T['pane'] as Entry).tint!)])
  const stray = [...src.matchAll(/\b0x[0-9a-f]{6}\b/gi)].map((m) => m[0].toLowerCase()).filter((c) => !tokens.has(c))
  assert.deepEqual(stray.sort(), ['0x07080c', '0xffffff'])
  assert.match(src, /^const FOG: Fog = Fog \{ rgb: 0x07080c, /m)
  assert.match(src, /scene::push_marker\(&mut mesh, m, pr\.looper as usize, 0xffffff\);/)
})

test("the film's panes are the page's solid glass, what it draws wherever it cannot blur: the tokens' numbers in 256ths", () => {
  const src = read('crimson_noir_os/crates/noir_core/src/tutorial.rs')
  const G = TOKENS.glass
  const pane = TOKENS.tutorial['pane'] as Entry
  assert.equal(pane.keep, Math.round(256 * (1 - G.panel.solid)), 'what is behind, seen through the solid ink undimmed (tokens.css drops the filter there)')
  const tint = art.rgbOf(G.tint.value).map((c) => Math.round(c * G.panel.solid))
  assert.equal(pane.tint, `#${tint.map((c) => c.toString(16).padStart(2, '0')).join('')}`, 'the ink over it at the solid alpha')
  assert.equal(pane.rim, Math.round(256 * G.rim.alpha), 'the frame: the lit edge at its alpha')
  assert.match(src, new RegExp(`^const GLASS_KEEP: u32 = ${pane.keep};$`, 'm'))
  assert.match(src, new RegExp(`^const GLASS_TINT: u32 = ${hex(pane.tint!)};$`, 'm'))
  assert.match(src, new RegExp(`^const RIM_ALPHA: u32 = ${pane.rim};$`, 'm'))
  assert.match(src, new RegExp(`^const TICK: i32 = ${pane.tick};$`, 'm'))
  // The pane is drawn from those and nothing else: what is behind, kept, plus the tint, the frame over it, the ticks.
  assert.match(src, /let glass = render::add\(render::scale\(\*p, GLASS_KEEP\), GLASS_TINT\);\n\s+\*p = if edge \{ over\(glass, RIM, RIM_ALPHA\) \} else \{ glass \};/)
  assert.match(src, /text::fill\(tg, cx, cy \+ sy, TICK, 2, RED\);\n\s+text::fill\(tg, cx \+ sx, cy, 2, TICK, RED\);/)
})

test('the pictures outside the page are exactly what tools/brand/art.mjs draws from the tokens, at the sizes the installer makers take', () => {
  assert.deepEqual(art.check(), [], 'draw them again: node tools/brand/art.mjs --write')
  const sizes = Object.fromEntries(art.ART.map((a) => [a.file, `${a.w}x${a.h}`]))
  assert.deepEqual(sizes, {
    'brand/art/installer-sidebar.bmp': '164x314',
    'brand/art/installer-header.bmp': '150x57',
    'brand/art/msi-dialog.bmp': '493x312',
    'brand/art/msi-banner.bmp': '493x58',
    'brand/art/icon-maskable-512.png': '512x512',
    'brand/art/icon-touch-512.png': '512x512',
  })
  for (const a of art.ART.filter((x) => x.file.endsWith('.bmp'))) {
    const got = art.bmpPixels(readFileSync(new URL(`../../${a.file}`, import.meta.url)))
    assert.equal(got.bits, 24, `${a.file}: 24 bits, as both installer makers read`)
  }
})

test('the art panel is ink lit crimson from the top, framed, with the skyline; where Windows writes, the art is white', () => {
  const ink = art.rgbOf(TOKENS.color['ink']!.value)
  const white = art.rgbOf(TOKENS.color['white']!.value)
  const crimson = art.rgbOf(TOKENS.color['crimson']!.value)
  const sky = art.rgbOf(TOKENS.color['titanium-200']!.value)
  const at = (a: Art, x: number, y: number) => [...art.render(a).subarray((y * a.w + x) * 3, (y * a.w + x) * 3 + 3)]
  const find = (file: string) => art.ART.find((a) => a.file === file)!
  const side = find('brand/art/installer-sidebar.bmp')
  assert.deepEqual(at(side, 82, side.h - 40), ink, 'ink below the light')
  assert.ok(at(side, 82, 2)[0]! > ink[0]! + 10, 'crimson light at the top')
  assert.deepEqual(at(side, 10, 10), crimson, 'a crimson tick at the frame\'s corner')
  assert.deepEqual(at(side, 82, 96 + 30), crimson, 'the street line under the skyline (88 to 92 of the mark\'s 120, its centre at 60)')
  assert.deepEqual(at(side, 82, 96), sky, 'the tallest tower')
  const dialog = find('brand/art/msi-dialog.bmp')
  assert.deepEqual(at(dialog, 300, 150), white, "white where the .msi sets its text")
  assert.deepEqual(at(dialog, 82, 96), sky, 'the same panel at its left')
  for (const file of ['brand/art/installer-header.bmp', 'brand/art/msi-banner.bmp']) {
    const a = find(file)
    assert.deepEqual(at(a, 0, 0), white, `${file}: white under the system's title`)
  }
  assert.deepEqual(at(find('brand/art/msi-banner.bmp'), 463, 29), sky, "the mark at the banner's right")
})

test('the maskable icon is ink to every edge and keeps the whole skyline inside the circle any launcher keeps', () => {
  const a = art.ART.find((x) => x.file === 'brand/art/icon-maskable-512.png')!
  const px = art.render(a)
  const ink = art.rgbOf(TOKENS.color['ink']!.value)
  let inside = 0
  for (let y = 0; y < a.h; y++) {
    for (let x = 0; x < a.w; x++) {
      const i = (y * a.w + x) * 3
      const isInk = px[i] === ink[0] && px[i + 1] === ink[1] && px[i + 2] === ink[2]
      // Any pixel touching the 40% circle's outside must be ink: the W3C safe zone.
      const far = Math.hypot(Math.max(Math.abs(x - 256), Math.abs(x + 1 - 256)), Math.max(Math.abs(y - 256), Math.abs(y + 1 - 256)))
      if (far > 0.4 * a.w) {
        if (!isInk) assert.fail(`pixel ${x},${y} outside the safe circle is not ink`)
      } else if (!isInk) inside++
    }
  }
  assert.ok(inside > 0.05 * a.w * a.h, 'the skyline is there')
  // The mark at its own size would reach past the circle: the scale is what keeps it in.
  const reach = Math.max(...[...art.skylineRects(), art.street()].flatMap(([x0, y0, x1, y1]) => [[x0, y0], [x1, y0], [x0, y1], [x1, y1]].map(([x, y]) => Math.hypot(x! - 60, y! - 60) / 120)))
  assert.ok(reach > 0.4 && reach * art.MASKABLE_SCALE < 0.4, `the mark reaches ${reach.toFixed(3)} of its size; scaled, ${(reach * art.MASKABLE_SCALE).toFixed(3)}`)
})

test("the web app's icons: the maskable one for launchers that cut a shape, the full-bleed mark for an iPhone, black bars", () => {
  const m = web.manifest()
  const black = TOKENS.color['black']!.value
  assert.equal(m.theme_color, black)
  assert.equal(m.background_color, black)
  assert.match(read('index.html'), new RegExp(`<meta name="theme-color" content="${black}" />`))
  const maskable = web.ICONS.find((i) => i.purpose === 'maskable')
  assert.equal(maskable?.from, 'brand/art/icon-maskable-512.png')
  assert.ok(m.icons.some((i) => i.src === maskable!.name && i.purpose === 'maskable'), 'the manifest offers it as maskable')
  assert.ok(m.icons.some((i) => i.purpose === 'any'), 'and the mark with its own corners for everything else')
  const touch = web.ICONS.find((i) => i.name === 'apple-touch-icon.png')
  assert.equal(touch?.from, 'brand/art/icon-touch-512.png')
  assert.ok(!m.icons.some((i) => i.src === 'apple-touch-icon.png'), 'the iPhone reads it from the page head, not the manifest')
})

test('the desktop app asks for the dark theme and both Windows installers wear the art', () => {
  const conf = JSON.parse(read('src-tauri/tauri.conf.json')) as {
    app: { windows: { label: string; theme?: string }[] }
    bundle: { windows: { nsis: Record<string, string>; wix: Record<string, string> } }
  }
  assert.equal(conf.app.windows.find((w) => w.label === 'main')?.theme, 'Dark')
  const { nsis, wix } = conf.bundle.windows
  // Tauri's bundler reads these from src-tauri/, as it does the installer's icon beside them.
  const paths = { sidebarImage: nsis['sidebarImage'], headerImage: nsis['headerImage'], dialogImagePath: wix['dialogImagePath'], bannerPath: wix['bannerPath'] }
  assert.deepEqual(paths, {
    sidebarImage: '../brand/art/installer-sidebar.bmp',
    headerImage: '../brand/art/installer-header.bmp',
    dialogImagePath: '../brand/art/msi-dialog.bmp',
    bannerPath: '../brand/art/msi-banner.bmp',
  })
  for (const [key, path] of Object.entries(paths)) assert.ok(existsSync(new URL(`../../src-tauri/${path}`, import.meta.url)), `${key}: ${path} from src-tauri/ is a committed picture`)
  assert.ok(existsSync(new URL(`../../src-tauri/${nsis['installerIcon']}`, import.meta.url)), 'the icon beside them resolves the same way')
})

test("the desktop title bar is the system's opaque surface under its forced colours, a control lit in its highlight", () => {
  const css = read('src/index.css')
  const block = /@media \(forced-colors: active\) \{\n  \.noir-titlebar \{([^}]*)\}\n  \.noir-titlebar button:is\(:hover, :focus-visible\) \{([^}]*)\}\n\}/.exec(css)
  assert.ok(block, 'the forced-colours block of the title bar')
  assert.match(block[1]!, /background-color: Canvas;/)
  assert.match(block[1]!, /backdrop-filter: none;/)
  assert.match(block[1]!, /border-bottom-color: CanvasText;/)
  assert.match(block[2]!, /forced-color-adjust: none;\s+background-color: Highlight;\s+color: HighlightText;/)
  // After the bar's own rule, so it wins where both apply.
  assert.ok(css.indexOf(block[0]) > css.indexOf('.noir-titlebar {'))
})

test("the repository's badges are black and red: labels on ink, one crimson primary, the rest crimson-deep", () => {
  const readme = read('README.md')
  const badges = [...readme.matchAll(/https:\/\/img\.shields\.io\/badge\/[^)\s]+/g)].map((m) => m[0])
  assert.ok(badges.length >= 5, 'the badges under the title')
  const palette = new Set(Object.values(TOKENS.color).map((c) => c.value.slice(1).toLowerCase()))
  const fills: string[] = []
  for (const b of badges) {
    const m = /-([0-9a-f]{6})\?style=for-the-badge&labelColor=([0-9a-f]{6})$/i.exec(b)
    assert.ok(m, `${b}: a value colour and a label colour, both given`)
    assert.ok(palette.has(m[1]!.toLowerCase()) && palette.has(m[2]!.toLowerCase()), `${b}: colours of tokens.json`)
    assert.equal(m[2]!.toLowerCase(), TOKENS.color['ink-2']!.value.slice(1))
    fills.push(m[1]!.toLowerCase())
  }
  assert.ok(badges[0]!.includes('Live_build'))
  assert.deepEqual(fills, [TOKENS.color['crimson-strong']!.value.slice(1), ...fills.slice(1).map(() => TOKENS.color['crimson-deep']!.value.slice(1))], 'the live build the one primary, the rest crimson-deep')
})
