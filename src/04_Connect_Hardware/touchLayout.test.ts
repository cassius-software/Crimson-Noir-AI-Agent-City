// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It proves the touch layout's judge (touchLayout.ts): a layout drawn as the overlay draws
 * it, on foot and at the wheel, at the browser smoke test's phone sizes, is valid; and each rule is caught on its
 * own (off screen, under 44 pt, under 48 dp, off the size ladder, overlapping, under the 8 px gap, in the swipe
 * band at either edge, under the bottom inset, not laid out). It also pins PointerOwner's rule (the first finger
 * owns a held control; a second finger neither presses nor releases it) and the overlay's wiring: every control
 * marked for the judge, its insets from the rule book, the attribute it writes, the hold buttons owned per pointer.
 * What breaks if it is removed? A rule could be dropped or loosened, and the overlay could stop being judged at all.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { layoutAttribute, PointerOwner, SIZE_LADDER, stickBase, stickCentreBounds, TOUCH, validateTouchLayout, viewport, type ControlRect } from './touchLayout.ts'

const rect = (name: string, kind: ControlRect['kind'], x: number, y: number, w: number, h: number): ControlRect => ({ name, kind, x, y, w, h })

/** The overlay as drawn at a viewport: the stick zone, the look zone and the button cluster of each mode. */
function drawn(w: number, h: number, mode: 'foot' | 'car', nearVehicle = true, safe = { left: 0, right: 0, bottom: 0 }): ControlRect[] {
  // Tailwind's max-[376px] / max-[600px] are (width < 376px) / (width < 600px).
  const portrait = h > w, narrow = w < 376, short = h < 500
  const out: ControlRect[] = [
    rect('look', 'look', w / 2, 0, w / 2, h),
    rect('stick', 'stick', safe.left + TOUCH.stickInset, h - safe.bottom - TOUCH.stickInset - 184, 184, 184),
  ]
  // The cluster grows up and to the left from the bottom-right corner (inside the safe-area insets), rows 12 px apart
  // (gap-3); at the wheel in landscape under 600 px across the tap row closes up to 8 px (gap-2).
  const right = w - safe.right - TOUCH.insetX
  let bottom = h - safe.bottom - TOUCH.insetY
  // A column stacks its items top to bottom as flex-col does (the first item on top), or bottom to top for flex-col-reverse.
  const row = (items: [string, ControlRect['kind'], number, number][], column: false | 'col' | 'col-reverse', gap = 12) => {
    let x = right, tallest = 0
    if (column) {
      for (const [name, kind, bw, bh] of column === 'col' ? items.slice().reverse() : items) {
        out.push(rect(name, kind, right - bw, bottom - bh, bw, bh))
        bottom -= bh + gap
      }
      return
    }
    for (const [name, kind, bw, bh] of items.slice().reverse()) {
      out.push(rect(name, kind, x - bw, bottom - bh, bw, bh))
      x -= bw + gap
      tallest = Math.max(tallest, bh)
    }
    bottom -= tallest + 12
  }
  if (mode === 'car') {
    // The Nitrous button stands in one of three places (TouchControls.tsx NITROUS_AT): held upright under 480 px across
    // it is 48 px beside Exit car, or beside Ping under 376 px; anywhere else it leads the brakes' row, 72 px, 64 on a
    // short screen and 48 on a short screen under 640 px across, where the row's gaps are 8 px and, under 600 px, the
    // handbrake is 48 px too.
    const pills = portrait && w < 480
    const brake = short ? 72 : 84, hand = short ? (w < 600 ? 48 : 64) : 72, nitrous = short ? (w < 640 ? 48 : 64) : 72
    const brakes: [string, ControlRect['kind'], number, number][] = [['Handbrake', 'hold', hand, hand], ['Brake', 'hold', brake, brake]]
    row(pills ? brakes : [['Nitrous', 'hold', nitrous, nitrous], ...brakes], portrait && narrow ? 'col' : false, short && w < 640 ? 8 : 12)
    const small: [string, ControlRect['kind'], number, number] = ['Nitrous', 'hold', 48, 48]
    if (portrait && narrow) {
      row([['Reset', 'tap', 88, 48], ['Exit car', 'tap', 88, 48]], false)
      row([['Menu', 'menu', 48, 48], ['Ping', 'tap', 88, 48], small], false, 8)
    } else if (portrait) {
      row(pills ? [['Exit car', 'tap', 88, 48], small] : [['Exit car', 'tap', 88, 48]], false)
      row([['Reset', 'tap', 88, 48]], false)
      row([['Menu', 'menu', 48, 48], ['Ping', 'tap', 88, 48]], false)
    } else row([['Menu', 'menu', 48, 48], ['Ping', 'tap', 88, 48], ['Reset', 'tap', 88, 48], ['Exit car', 'tap', 88, 48]], false, w < 600 ? 8 : 12)
  } else {
    row([['Ping', 'tap', 76, 76], ['Run', 'tap', 76, 76]], portrait && narrow ? 'col' : false)
    row(nearVehicle ? [['Menu', 'menu', 48, 48], ['Enter car', 'tap', 104, 48]] : [['Menu', 'menu', 48, 48]], portrait && narrow ? 'col-reverse' : false)
  }
  return out
}

/** The browser smoke test's views: six phone and tablet sizes both ways up, and two landscape views under browser bars. */
const SIZES = [[874, 402], [667, 375], [956, 440], [568, 320], [640, 360], [1180, 820]]
const VIEWS = [...SIZES.flatMap(([long, short]) => [[long, short], [short, long]]), [667, 325], [752, 280]]
/**
 * Sizes between and beside those, where a breakpoint of the Nitrous button's falls or a browser's bars cut the page:
 * a 360 dp phone lying down under its navigation bar (592) and on either side of 600 and 640 px, upright phones of
 * 384 to 430 px in a browser (the page is shorter than the screen), a 360 px page of 552, and both sides of 480. (From
 * 376 to 383 px across, which no phone measures, the handbrake stood up to 8 px into the stick's zone before this
 * button came, and still does: those widths are not drawn here.)
 */
const MORE_VIEWS = [[592, 360], [599, 340], [600, 340], [639, 350], [620, 350], [700, 330], [390, 664], [393, 659], [412, 700], [430, 740], [384, 640], [375, 640], [360, 552], [479, 800], [480, 800]]
/** The speedometer's chip on a short screen at the wheel: 108 px wide at the foot's centre, 59 px tall, 12 px up (Hud.tsx FOOT_CENTRE; measured in the page). */
const speedometer = (w: number, h: number): ControlRect => rect('speedometer', 'look', w / 2 - 54, h - 12 - 59, 108, 59)
const apart = (a: ControlRect, b: ControlRect) => Math.max(b.x - (a.x + a.w), a.x - (b.x + b.w), b.y - (a.y + a.h), a.y - (b.y + b.h))

test('the overlay as drawn is valid on foot and at the wheel at every phone and tablet size of the smoke test', () => {
  for (const [w, h] of VIEWS) {
    for (const mode of ['foot', 'car'] as const) {
      const v = validateTouchLayout(drawn(w, h, mode), viewport(w, h))
      assert.deepEqual(v.problems, [], `${w}x${h} ${mode}`)
      assert.equal(v.valid, true)
    }
    assert.equal(validateTouchLayout(drawn(w, h, 'foot', false), viewport(w, h)).valid, true, `${w}x${h} away from any car`)
  }
  // With a notch and a home indicator (an iPhone in landscape: 59 px at the sides, 21 at the foot), the insets move everything in.
  const safe = { left: 59, right: 59, bottom: 21 }
  for (const mode of ['foot', 'car'] as const) assert.deepEqual(validateTouchLayout(drawn(874, 402, mode, true, safe), viewport(874, 402, safe)).problems, [], mode)
  // Drawn without them where the browser reports them, the brakes sit in the band and under the home indicator.
  assert.deepEqual(validateTouchLayout(drawn(874, 402, 'car'), viewport(874, 402, safe)).problems.map((p) => p.split(':')[0]).sort(), ['Brake', 'Brake', 'Exit car', 'Handbrake', 'Nitrous', 'stick base'])
})

test('at the wheel the Nitrous button is drawn once at every size, clear of the stick, the brakes and the speedometer, and moves nothing that stood without it', () => {
  for (const [w, h] of [...VIEWS, ...MORE_VIEWS]) {
    const at = `${w}x${h}`
    const car = drawn(w, h, 'car')
    const v = validateTouchLayout(car, viewport(w, h))
    assert.deepEqual(v.problems, [], at)
    assert.equal(car.filter((c) => c.name === 'Nitrous').length, 1, at)
    const nitrous = car.find((c) => c.name === 'Nitrous')!, stick = car.find((c) => c.name === 'stick')!
    assert.ok(apart(nitrous, stick) >= 8, `${at}: ${apart(nitrous, stick)} px from the stick's zone`)
    // A short screen has the speedometer between the thumbs: every button keeps 8 px from it.
    if (h < 500) for (const c of car) if (c.kind !== 'look' && c.kind !== 'stick') assert.ok(apart(c, speedometer(w, h)) >= 8, `${at}: ${c.name} ${apart(c, speedometer(w, h))} px from the speedometer`)
    // Held upright on a phone, the cluster measures what it measured without the button (Sloane's chip stands on its
    // top edge, the HUD's strip above the stick ends at its left edge; TouchControls.tsx publishes both): 168 by 264 px,
    // the brakes' row wide, and under 376 px across 288 px tall and 200 wide, 12 px more than the row of Reset and Exit
    // car, the widest before.
    if (h > w && w < 480) {
      const b = car.filter((c) => c.kind === 'tap' || c.kind === 'hold' || c.kind === 'menu')
      const left = Math.min(...b.map((c) => c.x)), top = Math.min(...b.map((c) => c.y))
      assert.deepEqual({ wide: w - TOUCH.insetX - left, tall: h - TOUCH.insetY - top }, w < 376 ? { wide: 200, tall: 288 } : { wide: 168, tall: 264 }, at)
    }
  }
  // The row of three as first drawn (72, 72 and 84 px, 12 px apart) is what this guards against: over the stick's zone
  // on a phone held upright, and over the speedometer on a 568 px phone lying down.
  const upright = [rect('stick', 'stick', 8, 874 - 192, 184, 184), rect('Nitrous', 'hold', 126, 786, 72, 72), rect('Handbrake', 'hold', 210, 786, 72, 72), rect('Brake', 'hold', 294, 774, 84, 84)]
  assert.deepEqual(validateTouchLayout(upright, viewport(402, 874)).problems, ['stick over Nitrous'])
  assert.ok(apart(rect('Nitrous', 'hold', 320, 240, 64, 64), speedometer(568, 320)) < 0)
})

test('wiring: the Nitrous button is written at its three places with the sizes and breakpoints the drawing above uses', () => {
  const src = readFileSync(new URL('./TouchControls.tsx', import.meta.url), 'utf8')
  assert.equal(src.match(/<HoldButton label="Nitrous"/g)?.length, 3)
  for (const place of ['ping', 'exit', 'row']) assert.match(src, new RegExp(`<HoldButton label="Nitrous" size=\\{NITROUS_AT\\.${place}\\} button="nitrous" input=\\{input\\} />`), place)
  assert.match(src, /row: 'flex size-\[72px\] text-\[11px\] portrait:max-\[480px\]:hidden \[@media\(max-height:499px\)_and_\(min-width:640px\)\]:size-16 \[@media\(max-height:499px\)_and_\(max-width:639\.98px\)\]:size-12 /)
  assert.match(src, /exit: 'hidden size-12 text-\[10px\] portrait:min-\[376px\]:max-\[480px\]:flex',/)
  assert.match(src, /ping: 'hidden size-12 text-\[10px\] portrait:max-\[376px\]:flex',/)
  assert.match(src, /handbrake: 'flex size-\[72px\] text-\[11px\] \[@media\(max-height:499px\)_and_\(min-width:600px\)\]:size-16 \[@media\(max-height:499px\)_and_\(max-width:599\.98px\)\]:size-12 /)
  assert.match(src, /const BRAKE_ROW_TIGHT = '\[@media\(max-height:499px\)_and_\(max-width:639\.98px\)\]:gap-2'/)
  assert.match(src, /<div className="flex items-center gap-3 portrait:max-\[376px\]:gap-2 landscape:max-\[600px\]:gap-2">/, 'beside Ping the row closes up to 8 px')
  // Beside Ping the Menu button stands further left than a sheet is wide (96 to 144 px on a 320 px phone): the sheet
  // opened above it keeps 8 px from the screen's left edge rather than line up with the button's right.
  assert.match(src, /right: unzoom\(Math\.max\(8, Math\.min\(window\.innerWidth - at\.right, window\.innerWidth - 8 - SHEET_W \* zoom\)\)\),/)
  // Every place lets go of the same held button, and a mode change or a lost focus lets it go for all three.
  assert.equal(src.match(/input\.setTouchButton\('nitrous', false\)/g)?.length, 2)
})

test('every rule is caught on its own, in words', () => {
  const vp = viewport(640, 360)
  const ok = drawn(640, 360, 'car')
  assert.equal(validateTouchLayout(ok, vp).valid, true)
  const problems = (over: ControlRect[]) => validateTouchLayout(over, vp).problems
  assert.deepEqual(problems([rect('Ping', 'tap', 600, 100, 88, 48)]), ['Ping: off screen', 'Ping: in the system\'s swipe band at the right edge (-48 px in, 24 needed)'])
  assert.deepEqual(problems([rect('Ping', 'tap', 100, 100, 40, 40)]), ['Ping: 40 px, under the 44 pt a finger needs', 'Ping: 40 px is not a size on the ladder'])
  assert.deepEqual(problems([rect('Ping', 'tap', 100, 100, 46, 46)]), ['Ping: 46 px, under the 48 dp a finger needs', 'Ping: 46 px is not a size on the ladder'])
  assert.deepEqual(problems([rect('Ping', 'tap', 100, 100, 50, 50)]), ['Ping: 50 px is not a size on the ladder'])
  assert.deepEqual(problems([rect('Ping', 'tap', 100, 100, 88, 48), rect('Run', 'tap', 150, 120, 76, 76)]), ['Ping over Run'])
  assert.deepEqual(problems([rect('Ping', 'tap', 100, 100, 88, 48), rect('Run', 'tap', 192, 100, 76, 76)]), ['Ping and Run: 4 px apart, under the 8 px gap'])
  assert.deepEqual(problems([rect('Ping', 'tap', 100, 100, 88, 48), rect('Run', 'tap', 196, 100, 76, 76)]), [], 'exactly the gap')
  assert.deepEqual(problems([rect('Menu', 'menu', 10, 100, 48, 48)]), ['Menu: in the system\'s swipe band at the left edge (10 px in, 24 needed)'])
  assert.deepEqual(problems([rect('Brake', 'hold', 540, 100, 84, 84)]), ['Brake: in the system\'s swipe band at the right edge (16 px in, 24 needed)'])
  assert.deepEqual(problems([rect('Brake', 'hold', 400, 300, 84, 84)]), ['Brake: off screen', 'Brake: under the bottom safe-area inset'])
  assert.deepEqual(validateTouchLayout([rect('Brake', 'hold', 400, 250, 84, 84)], viewport(640, 360, { bottom: 34 })).problems, ['Brake: under the bottom safe-area inset'])
  assert.deepEqual(problems([rect('stick', 'stick', 8, 168, 184, 184)]), [], 'the zone reaches into the band; its base does not')
  assert.deepEqual(problems([rect('stick', 'stick', -20, 168, 184, 184)]), ['stick: off screen', 'stick base: in the system\'s swipe band at the left edge (14 px in, 24 needed)'])
  assert.deepEqual(problems([rect('stick', 'stick', 30, 168, 100, 100)]), ['stick: 100 px, smaller than the stick\'s base', 'stick: 100 px is not a size on the ladder'])
  assert.deepEqual(problems([rect('Ping', 'tap', NaN, 100, 88, 48), rect('Run', 'tap', 300, 100, 76, 76)]), ['Ping: not laid out'])
  assert.deepEqual(problems([rect('look', 'look', 320, 0, 320, 360), rect('Ping', 'tap', 400, 100, 88, 48)]), [], 'the look zone is the ground the buttons stand on')
  assert.deepEqual(problems([rect('Menu', 'menu', 100, 100, 48, 48), rect('Brake', 'hold', 160, 100, 84, 84), rect('stick', 'stick', 260, 100, 184, 184)]), [], 'a gap of 12, and the stick 16 px on')
  assert.deepEqual(problems([rect('Brake', 'hold', 160, 100, 84, 84), rect('stick', 'stick', 240, 100, 184, 184)]), ['Brake over stick'], 'a button over the zone is over the stick')
})

test('the size ladder has eight rungs from the 48 px a finger needs to the stick\'s zone; stickBase is the middle 116', () => {
  assert.deepEqual([...SIZE_LADDER], [48, 64, 72, 76, 84, 88, 116, 184])
  assert.equal(SIZE_LADDER[0], TOUCH.minTarget)
  assert.ok(TOUCH.minTarget >= TOUCH.appleMinTarget)
  assert.deepEqual(stickBase(rect('stick', 'stick', 8, 100, 184, 184)), rect('stick base', 'stick', 42, 134, 116, 116))
  assert.deepEqual(stickBase(rect('stick', 'stick', 8, 100, 100, 100)), rect('stick base', 'stick', 8, 100, 100, 100), 'a zone no larger than the base is its own base')
  assert.equal(TOUCH.insetX, TOUCH.gestureInset, 'the cluster keeps out of the band by its own inset')
})

test('a rung of the ladder in rem, drawn larger by the root font size, is still a rung', () => {
  // Android text scaling at 1.25: the Menu (3 rem) draws at 60 px, a pill (h-12) at 60, the short-screen handbrake (4 rem)
  // at 80, while the px-sized brake (84) and the stick stay as they are.
  const controls = [
    rect('Menu', 'menu', 100, 100, 60, 60), rect('Ping', 'tap', 200, 100, 110, 60), rect('Handbrake', 'hold', 400, 100, 80, 80),
    rect('Brake', 'hold', 600, 100, 84, 84), rect('stick', 'stick', 100, 300, 184, 184),
  ]
  assert.deepEqual(validateTouchLayout(controls, { ...viewport(1180, 820), fontScale: 1.25 }).problems, [])
  const plain = validateTouchLayout(controls, viewport(1180, 820)).problems
  assert.deepEqual(plain, ['Menu: 60 px is not a size on the ladder', 'Ping: 60 px is not a size on the ladder', 'Handbrake: 80 px is not a size on the ladder'], 'without the scale the same layout fails the ladder')
  const odd = validateTouchLayout([rect('Menu', 'menu', 100, 100, 66, 66)], { ...viewport(800, 600), fontScale: 1.25 })
  assert.deepEqual(odd.problems, ['Menu: 66 px is not a size on the ladder'], 'a size on neither ladder (66, or 52.8 unscaled) still fails')
  assert.deepEqual(validateTouchLayout(controls, { ...viewport(1180, 820), fontScale: 0 }).problems, plain, 'a scale of 0 is no scale')
})

test('layoutAttribute: "valid", or "invalid: " and every problem', () => {
  assert.equal(layoutAttribute({ valid: true, problems: [] }), 'valid')
  assert.equal(layoutAttribute({ valid: false, problems: ['a', 'b'] }), 'invalid: a; b')
})

test('wiring: a hold whose capture was never taken is taken over by the next finger; sizes are measured without transforms', () => {
  const src = readFileSync(new URL('./TouchControls.tsx', import.meta.url), 'utf8')
  assert.match(src, /if \(o\.held && !owns\(e, o\.id\)\) \{ o\.clear\(\); set\(false\) \}/)
  assert.match(src, /const w = el\.offsetWidth \|\| r\.width, h = el\.offsetHeight \|\| r\.height/)
  assert.match(src, /fontScale = \(px\(getComputedStyle\(document\.documentElement\)\.fontSize\) \|\| 16\) \/ 16/)
})

test('PointerOwner: the first finger owns the hold; a second neither presses nor releases it', () => {
  const o = new PointerOwner()
  assert.equal(o.held, false)
  assert.equal(o.claim(5), true, 'free: taken')
  assert.equal(o.id, 5)
  assert.equal(o.claim(5), true, 'the owner may press again (a re-entered move)')
  assert.equal(o.claim(9), false, 'a second finger is refused')
  assert.equal(o.release(9), false, 'and its lift lets nothing go')
  assert.equal(o.held, true)
  assert.equal(o.release(5), true, 'the owner\'s lift releases')
  assert.equal(o.release(5), false, 'once')
  assert.equal(o.claim(9), true, 'free again: the next finger may take it')
  o.clear()
  assert.equal(o.held, false)
  assert.equal(o.id, -1)
})

test('wiring: the overlay marks every control for the judge, takes its insets from the rule book, writes the verdict, and owns each hold per pointer', () => {
  const src = readFileSync(new URL('./TouchControls.tsx', import.meta.url), 'utf8')
  assert.match(src, /import \{ layoutAttribute, PointerOwner, stickCentreBounds, TOUCH, validateTouchLayout/)
  for (const kind of ['tap', 'hold', 'menu', 'stick', 'look']) assert.match(src, new RegExp(`data-touch="${kind}"`), kind)
  assert.match(src, /right: `calc\(env\(safe-area-inset-right, 0px\) \+ \$\{TOUCH\.insetX\}px\)`, bottom: `calc\(env\(safe-area-inset-bottom, 0px\) \+ \$\{TOUCH\.insetY\}px\)`/)
  assert.match(src, /left: `calc\(env\(safe-area-inset-left, 0px\) \+ \$\{TOUCH\.stickInset\}px\)`/)
  assert.match(src, /root\.setAttribute\('data-touch-layout', layoutAttribute\(validateTouchLayout\(measureControls\(root\), viewportOf\(root\)\)\)\)/)
  assert.match(src, /\}, \[epoch, driving, nearVehicle\]\)/, 'judged again when the buttons change with the mode')
  const hold = src.slice(src.indexOf('function HoldButton'))
  assert.match(hold, /if \(!o\.claim\(e\.pointerId\)\) return/)
  assert.match(hold, /onPointerUp=\{release\}/)
  assert.match(hold, /onLostPointerCapture=\{release\}/)
  assert.match(hold, /own\(\)\.release\(e\.pointerId\)/)
  assert.doesNotMatch(src, /\bINSET\b/, 'no inset of its own beside the rule book')
  assert.match(src, /const STICK = \{ zone: 184, base: 116,/, 'the stick is drawn at the rule book\'s sizes')
  assert.match(src, /const b = stickCentreBounds\(rect\)/, 'a drag starts where the rule book allows')
})

test('stickCentreBounds: a thumb may put the base anywhere in the zone but never into the swipe band', () => {
  const zone = { left: 8, right: 192, top: 300, bottom: 484 }
  const b = stickCentreBounds(zone)
  assert.deepEqual(b, { minX: 8 + 16 + 58, maxX: 192 - 58, minY: 300 + 58, maxY: 484 - 58 })
  assert.equal(b.minX - 58, TOUCH.gestureInset, 'the base\'s left edge stops at the band')
  const v = validateTouchLayout([rect('stick base', 'stick', b.minX - 58, 300, 116, 116)], viewport(800, 600))
  assert.ok(!v.problems.some((p) => p.includes('band')), v.problems.join('; '))
})

test('a text pill narrower than the ladder\'s 88 is a problem; a round button of the same width is not', () => {
  const v = validateTouchLayout([rect('Ping', 'tap', 100, 100, 80, 48), rect('Run', 'tap', 300, 100, 76, 76)], viewport(800, 600))
  assert.deepEqual(v.problems, ['Ping: 80 px wide, under a text pill\'s 88'])
})
