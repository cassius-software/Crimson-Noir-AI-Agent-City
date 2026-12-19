#!/usr/bin/env node
// Copyright (c) 2026 Julian Cassius Subban
// SPDX-License-Identifier: MIT
// Auxiliary tooling of Crimson Noir OS / Agent City, open source under the MIT License (LICENSES/MIT.txt).
/**
 * Why does this file exist? It draws the pictures the product shows outside its own page, in the page's black and
 * red: the art of the two Windows installers (the NSIS installer's Welcome and Finish sidebar and its page header, the
 * .msi's dialog and banner) and the home-screen icons that fill a launcher's whole shape (the maskable icon an Android
 * launcher cuts to its own outline, and the iPhone's). Everything is drawn from brand/tokens.json (the colours, the
 * glass's crimson light and lit edge) and from the mark's own shapes (src/brand.ts MARK_SKYLINE, whose path is
 * straight lines only; the street line and the corner radius as MONOLITH_SVG has them), with the exact area at every
 * straight edge and 16 x 16 samples a pixel at the mark's rounded corners, in fixed arithmetic, so the same commit
 * always draws the same pixels and a test can draw them again and compare (src/brand/shells.test.ts). The pictures are committed in brand/art/; this file is
 * how they were made and how they are checked.
 *
 * The dark panels wear a frame: a hairline in the glass's lit-edge colour with short crimson ticks at its corners and
 * the glass's crimson light falling from the top. Where Windows sets its own black text on the art (the header of the
 * NSIS pages, the .msi's banner, the right of its dialog), the art is white, as the system's page is, and carries only
 * the mark.
 *
 *   node tools/brand/art.mjs            check: every picture in brand/art/ is what this draws (exit 1 if not)
 *   node tools/brand/art.mjs --write    draw them again into brand/art/
 *
 * What breaks if it is removed? The installers fall back to the installer makers' stock pictures, the home-screen
 * icon sits shrunk on a white disc on Android, and nothing ties the pictures to the tokens.
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { deflateSync, inflateSync } from 'node:zlib'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')

/** brand/tokens.json, read once. */
export function tokens() {
  return JSON.parse(readFileSync(join(ROOT, 'brand/tokens.json'), 'utf8'))
}

/** '#rrggbb' as [r, g, b]. */
export function rgbOf(hex) {
  const m = /^#([0-9a-f]{6})$/i.exec(hex)
  if (!m) throw new Error(`not a #rrggbb colour: ${hex}`)
  const n = parseInt(m[1], 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/**
 * The mark's shapes as src/brand.ts has them (the copy the page draws): the skyline's path (MARK_SKYLINE), the street
 * line under it and the corner radius of the ink square (MONOLITH_SVG's crimson rect and its first rect's rx), in the
 * mark's 120-unit square.
 */
export function markShapes() {
  const src = readFileSync(join(ROOT, 'src/brand.ts'), 'utf8')
  const sky = /export const MARK_SKYLINE = '([^']+)'/.exec(src)
  const svg = /export const MONOLITH_SVG =([\s\S]*?)<\/svg>/.exec(src)?.[1] ?? ''
  const street = /<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)" fill="#e8203a"\/>/.exec(svg)
  const square = /<rect width="120" height="120" rx="([\d.]+)"/.exec(svg)
  if (!sky || !street || !square) throw new Error('src/brand.ts: MARK_SKYLINE or MONOLITH_SVG is not as this reads it')
  const [x, y, w, h] = street.slice(1).map(Number)
  return { skyline: sky[1], street: [x, y, x + w, y + h], radius: Number(square[1]) }
}

/** The skyline's path. */
export function skylinePath() {
  return markShapes().skyline
}

/**
 * The skyline as rectangles [x0, y0, x1, y1] in the mark's 120-unit square. The path is made of closed figures drawn
 * with M, H, V and Z only; each is cut into horizontal bands between its corners' heights, and inside a band the even
 * and odd crossings of its upright edges bound the filled spans.
 */
export function skylineRects(path = skylinePath()) {
  const rects = []
  // Absolute M, H, V and Z and plain numbers only: a relative command (lower case), a curve, a line drawn on a slant,
  // or a number written as .5 stops the drawing rather than being read as something else.
  const odd = /[^MHVZ0-9.\s,-]/.exec(path)
  if (odd) throw new Error(`the mark's path has a command this cannot draw: ${odd[0]} (absolute M, H, V and Z only)`)
  if (/(^|[^0-9])\.|\.\d*\./.test(path)) throw new Error("the mark's path has a number this does not read (write 0.5, not .5)")
  for (const figure of path.split('Z').map((s) => s.trim()).filter(Boolean)) {
    const tokens = figure.match(/[MHV]|-?\d+(?:\.\d+)?/g) ?? []
    const pts = []
    let x = 0
    let y = 0
    for (let i = 0; i < tokens.length; ) {
      const cmd = tokens[i++]
      if (cmd === 'M') { x = Number(tokens[i++]); y = Number(tokens[i++]) }
      else if (cmd === 'H') x = Number(tokens[i++])
      else if (cmd === 'V') y = Number(tokens[i++])
      else throw new Error(`the mark's path has a number where a command belongs: ${cmd}`)
      pts.push([x, y])
    }
    for (let i = 0; i < pts.length; i++) {
      const [p, q] = [pts[i], pts[(i + 1) % pts.length]]
      if (p[0] !== q[0] && p[1] !== q[1]) throw new Error(`the mark's path runs on a slant from ${p} to ${q} (its closing Z included)`)
    }
    const ys = [...new Set(pts.map((p) => p[1]))].sort((a, b) => a - b)
    for (let k = 0; k + 1 < ys.length; k++) {
      const [ya, yb] = [ys[k], ys[k + 1]]
      const xs = []
      for (let i = 0; i < pts.length; i++) {
        const [p, q] = [pts[i], pts[(i + 1) % pts.length]]
        if (p[0] === q[0] && Math.min(p[1], q[1]) <= ya && Math.max(p[1], q[1]) >= yb) xs.push(p[0])
      }
      xs.sort((a, b) => a - b)
      if (xs.length % 2) throw new Error(`the mark's path does not close between heights ${ya} and ${yb}`)
      for (let j = 0; j + 1 < xs.length; j += 2) rects.push([xs[j], ya, xs[j + 1], yb])
    }
  }
  return rects
}

/** The street line under the skyline, [x0, y0, x1, y1] in the same square. */
export function street() {
  return markShapes().street
}

/** A picture being drawn: sRGB values 0..255 as floats, one shape's coverage at a time, blended once per shape. */
class Canvas {
  constructor(w, h) {
    this.w = w
    this.h = h
    this.px = new Float64Array(w * h * 3)
    this.cover = new Float64Array(w * h)
  }

  fill(rgb) {
    for (let i = 0; i < this.w * this.h; i++) this.px.set(rgb, i * 3)
  }

  /** Adds a rectangle's exact area to each pixel's coverage. */
  area(x0, y0, x1, y1) {
    const [cx0, cy0] = [Math.max(0, Math.floor(x0)), Math.max(0, Math.floor(y0))]
    const [cx1, cy1] = [Math.min(this.w, Math.ceil(x1)), Math.min(this.h, Math.ceil(y1))]
    for (let y = cy0; y < cy1; y++) {
      const dy = Math.min(y + 1, y1) - Math.max(y, y0)
      if (dy <= 0) continue
      for (let x = cx0; x < cx1; x++) {
        const dx = Math.min(x + 1, x1) - Math.max(x, x0)
        if (dx > 0) this.cover[y * this.w + x] += dx * dy
      }
    }
  }

  /** Adds a rounded rectangle's area: exact where a pixel misses the corners, 16 x 16 samples where it meets one. */
  roundArea(x0, y0, x1, y1, r) {
    const inside = (px, py) => {
      const cx = Math.min(Math.max(px, x0 + r), x1 - r)
      const cy = Math.min(Math.max(py, y0 + r), y1 - r)
      return px >= x0 && px <= x1 && py >= y0 && py <= y1 && (px - cx) ** 2 + (py - cy) ** 2 <= r * r
    }
    const corner = (x, y) => (x < x0 + r || x + 1 > x1 - r) && (y < y0 + r || y + 1 > y1 - r)
    for (let y = Math.max(0, Math.floor(y0)); y < Math.min(this.h, Math.ceil(y1)); y++) {
      for (let x = Math.max(0, Math.floor(x0)); x < Math.min(this.w, Math.ceil(x1)); x++) {
        if (!corner(x, y)) {
          const dx = Math.min(x + 1, x1) - Math.max(x, x0)
          const dy = Math.min(y + 1, y1) - Math.max(y, y0)
          this.cover[y * this.w + x] += Math.max(0, dx) * Math.max(0, dy)
          continue
        }
        let n = 0
        for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) if (inside(x + (i + 0.5) / 16, y + (j + 0.5) / 16)) n++
        this.cover[y * this.w + x] += n / 256
      }
    }
  }

  /** Lays `rgb` at `alpha` over the picture where the shape covers it, then forgets the shape. */
  paint(rgb, alpha = 1) {
    for (let i = 0; i < this.w * this.h; i++) {
      const a = Math.min(1, this.cover[i]) * alpha
      if (a > 0) for (let c = 0; c < 3; c++) this.px[i * 3 + c] += (rgb[c] - this.px[i * 3 + c]) * a
      this.cover[i] = 0
    }
  }

  rect(x0, y0, x1, y1, rgb, alpha = 1) {
    this.area(x0, y0, x1, y1)
    this.paint(rgb, alpha)
  }

  /** The glass's crimson light: `alpha` at row y0, falling evenly to nothing `reach` px below it. */
  light(x0, y0, x1, rgb, alpha, reach) {
    for (let y = y0; y < Math.min(this.h, y0 + Math.ceil(reach)); y++) {
      const a = alpha * Math.max(0, 1 - (y + 0.5 - y0) / reach)
      for (let x = x0; x < x1; x++) for (let c = 0; c < 3; c++) this.px[(y * this.w + x) * 3 + c] += (rgb[c] - this.px[(y * this.w + x) * 3 + c]) * a
    }
  }

  /** The 8-bit picture, rounded. */
  bytes() {
    const out = new Uint8Array(this.w * this.h * 3)
    for (let i = 0; i < out.length; i++) out[i] = Math.min(255, Math.max(0, Math.round(this.px[i])))
    return out
  }
}

/** The palette the art draws with, every colour from tokens.json. */
export function palette(t = tokens()) {
  const c = (name) => rgbOf(t.color[name].value)
  return {
    ink: c('ink'),
    white: c('white'),
    skyline: c('titanium-200'),
    street: c('crimson'),
    tick: c('crimson'),
    edge: rgbOf(t.glass.rim.value),
    edgeAlpha: t.glass.rim.alpha,
    light: rgbOf(t.glass.light.value),
    lightAlpha: t.glass.light.alpha,
    lightReach: t.glass.light.reach,
    lightMax: t.glass.light.max,
  }
}

/** The mark's skyline and street line, the mark's 120-unit square scaled by `unit` px with its centre at (cx, cy). */
function skyline(cv, cx, cy, unit, p) {
  const at = ([x0, y0, x1, y1]) => [cx + (x0 - 60) * unit, cy + (y0 - 60) * unit, cx + (x1 - 60) * unit, cy + (y1 - 60) * unit]
  for (const r of skylineRects()) cv.area(...at(r))
  cv.paint(p.skyline)
  cv.rect(...at(street()), p.street)
}

/** The whole mark: the ink rounded square (MONOLITH_SVG's radius, 28 of 120) and its skyline, `size` px square at (x, y). */
function mark(cv, x, y, size, p) {
  cv.roundArea(x, y, x + size, y + size, (markShapes().radius / 120) * size)
  cv.paint(p.ink)
  skyline(cv, x + size / 2, y + size / 2, size / 120, p)
}

/** A frame: a hairline in the glass's lit-edge colour `inset` px inside the box, a crimson tick at each corner. */
function frame(cv, x0, y0, x1, y1, inset, tick, p) {
  const [a, b, c, d] = [x0 + inset, y0 + inset, x1 - inset, y1 - inset]
  cv.area(a, b, c, b + 1)
  cv.area(a, d - 1, c, d)
  cv.area(a, b + 1, a + 1, d - 1)
  cv.area(c - 1, b + 1, c, d - 1)
  cv.paint(p.edge, p.edgeAlpha)
  for (const [x, y, sx, sy] of [[a, b, 1, 1], [c, b, -1, 1], [a, d, 1, -1], [c, d, -1, -1]]) {
    const [hx0, hx1] = sx > 0 ? [x, x + tick] : [x - tick, x]
    const [vy0, vy1] = sy > 0 ? [y, y + tick] : [y - tick, y]
    cv.area(hx0, sy > 0 ? y : y - 2, hx1, sy > 0 ? y + 2 : y)
    cv.area(sx > 0 ? x : x - 2, sy > 0 ? y + 2 : vy0, sx > 0 ? x + 2 : x, sy > 0 ? vy1 : y - 2)
  }
  cv.paint(p.tick)
}

/** The dark art panel `w` x `h` at the left of a picture: ink, the crimson light, the frame, the mark's skyline. */
function panel(cv, w, h, p) {
  cv.rect(0, 0, w, h, p.ink)
  cv.light(0, 0, w, p.light, p.lightAlpha, Math.min(p.lightReach * h, p.lightMax))
  frame(cv, 0, 0, w, h, 10, 10, p)
  skyline(cv, w / 2, 96, 1, p)
}

/** The pictures, where they live, their sizes (the installer makers' own) and what draws each. */
export const ART = Object.freeze([
  {
    file: 'brand/art/installer-sidebar.bmp',
    w: 164,
    h: 314,
    use: "the NSIS installer's Welcome and Finish pages (src-tauri/tauri.conf.json bundle.windows.nsis.sidebarImage)",
    draw: (cv, p) => panel(cv, cv.w, cv.h, p),
  },
  {
    file: 'brand/art/installer-header.bmp',
    w: 150,
    h: 57,
    use: "the header of the NSIS installer's other pages, on the system's white (nsis.headerImage)",
    draw: (cv, p) => {
      cv.fill(p.white)
      mark(cv, 53, 7, 44, p)
    },
  },
  {
    file: 'brand/art/msi-dialog.bmp',
    w: 493,
    h: 312,
    use: "the .msi's Welcome and Finish dialogs: the art panel at the left, white where Windows sets its text (wix.dialogImagePath)",
    draw: (cv, p) => {
      cv.fill(p.white)
      panel(cv, 164, cv.h, p)
    },
  },
  {
    file: 'brand/art/msi-banner.bmp',
    w: 493,
    h: 58,
    use: "the banner over the .msi's other dialogs: white under Windows' title, the mark at the right (wix.bannerPath)",
    draw: (cv, p) => {
      cv.fill(p.white)
      mark(cv, 441, 7, 44, p)
    },
  },
  {
    file: 'brand/art/icon-maskable-512.png',
    w: 512,
    h: 512,
    use: 'the web app\'s maskable icon: ink to every edge, the skyline inside the middle 80% circle a launcher keeps whatever its shape',
    draw: (cv, p) => {
      cv.fill(p.ink)
      skyline(cv, 256, 256, (512 / 120) * MASKABLE_SCALE, p)
    },
  },
  {
    file: 'brand/art/icon-touch-512.png',
    w: 512,
    h: 512,
    use: "the iPhone's home-screen icon: the mark at its own proportions, ink to every edge (iOS rounds the corners itself)",
    draw: (cv, p) => {
      cv.fill(p.ink)
      skyline(cv, 256, 256, 512 / 120, p)
    },
  },
])

/**
 * How much smaller than the mark's own the maskable icon's skyline is drawn. The W3C safe zone is the circle of 40% of
 * the icon's size around its centre; at the mark's own size the street line's ends reach 40.1%, at nine tenths 36.1%.
 */
export const MASKABLE_SCALE = 0.9

/** The picture an ART entry draws, as 8-bit RGB rows from the top. */
export function render(art, p = palette()) {
  const cv = new Canvas(art.w, art.h)
  cv.fill(p.ink)
  art.draw(cv, p)
  return cv.bytes()
}

/** A 24-bit uncompressed BMP (BITMAPINFOHEADER, rows bottom-up, each padded to four bytes), as both makers read it. */
export function bmp(w, h, rgb) {
  const row = Math.ceil((w * 3) / 4) * 4
  const out = Buffer.alloc(54 + row * h)
  out.write('BM', 0, 'latin1')
  out.writeUInt32LE(out.length, 2)
  out.writeUInt32LE(54, 10)
  out.writeUInt32LE(40, 14)
  out.writeInt32LE(w, 18)
  out.writeInt32LE(h, 22)
  out.writeUInt16LE(1, 26)
  out.writeUInt16LE(24, 28)
  out.writeUInt32LE(0, 30)
  out.writeUInt32LE(row * h, 34)
  out.writeInt32LE(2835, 38)
  out.writeInt32LE(2835, 42)
  for (let y = 0; y < h; y++) {
    const at = 54 + (h - 1 - y) * row
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 3
      out[at + x * 3] = rgb[i + 2]
      out[at + x * 3 + 1] = rgb[i + 1]
      out[at + x * 3 + 2] = rgb[i]
    }
  }
  return out
}

/** A BMP's width, height, bits per pixel and RGB rows from the top (24-bit, uncompressed, bottom-up only). */
export function bmpPixels(buf) {
  if (buf.toString('latin1', 0, 2) !== 'BM') throw new Error('not a BMP')
  const [w, h, bits, comp] = [buf.readInt32LE(18), buf.readInt32LE(22), buf.readUInt16LE(28), buf.readUInt32LE(30)]
  if (bits !== 24 || comp !== 0 || h <= 0) throw new Error(`a BMP this does not read: ${bits} bits, compression ${comp}, height ${h}`)
  const row = Math.ceil((w * 3) / 4) * 4
  const off = buf.readUInt32LE(10)
  const rgb = new Uint8Array(w * h * 3)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const at = off + (h - 1 - y) * row + x * 3
      rgb.set([buf[at + 2], buf[at + 1], buf[at]], (y * w + x) * 3)
    }
  }
  return { w, h, bits, rgb }
}

const CRC = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c >>> 0
  }
  return t
})()

function crc32(buf) {
  let c = 0xffffffff
  for (const b of buf) c = CRC[(c ^ b) & 255] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function chunk(type, data) {
  const out = Buffer.alloc(12 + data.length)
  out.writeUInt32BE(data.length, 0)
  out.write(type, 4, 'latin1')
  data.copy(out, 8)
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length)
  return out
}

/** An 8-bit RGB PNG, no filter on any row (flat art squeezes well enough without one). */
export function png(w, h, rgb) {
  const raw = Buffer.alloc(h * (1 + w * 3))
  for (let y = 0; y < h; y++) Buffer.from(rgb.buffer, rgb.byteOffset + y * w * 3, w * 3).copy(raw, y * (1 + w * 3) + 1)
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(w, 0)
  ihdr.writeUInt32BE(h, 4)
  ihdr.set([8, 2, 0, 0, 0], 8)
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))])
}

/**
 * A PNG's width, height and RGB rows from the top: 8-bit RGB or RGBA (alpha dropped), not interlaced, any row filter.
 * Compared by pixels, not bytes: another zlib may squeeze the same rows differently.
 */
export function pngPixels(buf) {
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error('not a PNG')
  let at = 8
  let w = 0
  let h = 0
  let type = 0
  const idat = []
  while (at < buf.length) {
    const len = buf.readUInt32BE(at)
    const kind = buf.toString('latin1', at + 4, at + 8)
    const data = buf.subarray(at + 8, at + 8 + len)
    if (kind === 'IHDR') {
      ;[w, h, type] = [data.readUInt32BE(0), data.readUInt32BE(4), data[9]]
      if (data[8] !== 8 || (type !== 2 && type !== 6) || data[12] !== 0) throw new Error(`a PNG this does not read: depth ${data[8]}, type ${type}, interlace ${data[12]}`)
    }
    if (kind === 'IDAT') idat.push(data)
    at += 12 + len
  }
  const bpp = type === 6 ? 4 : 3
  const raw = inflateSync(Buffer.concat(idat))
  const stride = w * bpp
  const cur = new Uint8Array(h * stride)
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)]
    for (let x = 0; x < stride; x++) {
      const v = raw[y * (stride + 1) + 1 + x]
      const a = x >= bpp ? cur[y * stride + x - bpp] : 0
      const b = y > 0 ? cur[(y - 1) * stride + x] : 0
      const c = x >= bpp && y > 0 ? cur[(y - 1) * stride + x - bpp] : 0
      const pa = Math.abs(b - c)
      const pb = Math.abs(a - c)
      const pc = Math.abs(a + b - 2 * c)
      const pred = [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][f]
      if (pred === undefined) throw new Error(`a PNG row filter this does not know: ${f}`)
      cur[y * stride + x] = (v + pred) & 255
    }
  }
  const rgb = new Uint8Array(w * h * 3)
  for (let i = 0; i < w * h; i++) rgb.set(cur.subarray(i * bpp, i * bpp + 3), i * 3)
  return { w, h, rgb }
}

/** The file's bytes for an ART entry. */
export function encode(art, rgb = render(art)) {
  return art.file.endsWith('.bmp') ? bmp(art.w, art.h, rgb) : png(art.w, art.h, rgb)
}

/** What is wrong with the committed pictures: a list of lines, empty when each is what this draws. */
export function check() {
  const wrong = []
  for (const art of ART) {
    let buf
    try {
      buf = readFileSync(join(ROOT, art.file))
    } catch {
      wrong.push(`${art.file} is missing`)
      continue
    }
    const want = render(art)
    const got = art.file.endsWith('.bmp') ? bmpPixels(buf) : pngPixels(buf)
    if (got.w !== art.w || got.h !== art.h) wrong.push(`${art.file} is ${got.w}x${got.h}, not ${art.w}x${art.h}`)
    else if (Buffer.compare(Buffer.from(got.rgb), Buffer.from(want)) !== 0) wrong.push(`${art.file} is not what tools/brand/art.mjs draws from the tokens`)
  }
  return wrong
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  if (process.argv.includes('--write')) {
    for (const art of ART) {
      mkdirSync(join(ROOT, dirname(art.file)), { recursive: true })
      writeFileSync(join(ROOT, art.file), encode(art))
      console.log(`art: ${art.file} (${art.w}x${art.h})`)
    }
  } else {
    const wrong = check()
    for (const line of wrong) console.error(`art: ${line}`)
    if (wrong.length) {
      console.error('art: draw them again with `node tools/brand/art.mjs --write` and commit brand/art/')
      process.exit(1)
    }
    console.log(`art: all ${ART.length} pictures in brand/art/ are what the tokens draw`)
  }
}
