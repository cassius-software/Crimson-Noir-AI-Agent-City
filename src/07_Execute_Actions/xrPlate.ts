// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It decides which words a wearer is shown in the experimental headset mode, how large they
 * are and where they stand. The page's own words (the HUD, its captions, toasts and cards) are drawn by the browser over
 * a flat canvas and never reach a headset: without these a wearer presses a button that does nothing and is never told
 * why. The plate is a panel in the city that holds what a wearer only reads, and is hidden whenever it has no rows. Here
 * are its rows and their order (plateRows), a sound's caption as the page words it (captionText), the speed for the dash
 * (dashText), the sizes as angles (PLATE_DMM), a row broken into lines (plateLines), and where the plate stands on foot
 * (PlateFollow) and at the wheel (wheelPose). The lists a wearer picks from are xrMenu.ts's.
 * Pure: it imports nothing, reads no browser global, draws nothing, and is handed every text, pose and time.
 *
 * Yaw is three's, as head.ts applies it (rotation.y = yaw): at yaw 0 the head looks down -z, a positive yaw turns to the
 * left, and the flat forward is (-sin yaw, -cos yaw). A plane turned by that same yaw faces the other way, back at the
 * head, so a plate and the head it faces carry the same yaw.
 *
 * UNCONFIRMED on real hardware: nobody has read this plate in a physical headset. Where a comment names a study, the
 * number is that study's as the research brief for this mode recorded it; where it says "proposal", nobody measured it.
 * Privacy: a head's pose goes in and the plate's place comes out; neither is stored or sent from here.
 * What breaks if it is removed? A wearer sees no prompt, caption, notice, question or warning, cannot tell that the
 * microphone is live, and has no speed to read at the wheel.
 */

// ---------------------------------------------------------------------------------------------------------------------
// The rows

/** What a row is. It gives the row its place in the order, and the drawer its size (PLATE_DMM: `caption`, or `text`). */
export type PlateKind = 'safety' | 'ask' | 'notice' | 'prompt' | 'caption' | 'status'

/** One row: text with no line break or tab in it, and never empty. `strong`: a title, or a line of a warning. */
export interface PlateRow { kind: PlateKind; text: string; strong: boolean }

/** Everything the city has to say to a wearer now, as plain data. */
export interface PlateInput {
  /** The short safety form (headsetNotice.ts) while it shows, else null. */
  safety: readonly string[] | null
  /** A question waiting for an answer; the menu carries the answers (xrMenu.ts askMenu). */
  ask: { title: string; body: string } | null
  /** The notices still standing, newest last. */
  notices: readonly { title: string; body: string }[]
  /** What the hand's press would do now ('Enter vehicle'), else null. */
  prompt: string | null
  /** Caption lines as captionText words them, the most important first. */
  captions: readonly string[]
  /** 'off' when no microphone is in use. */
  mic: 'live' | 'muted' | 'off'
  /** For the dash readout (dashText): never a row, so a changing speed does not redraw the plate. */
  driving: { kmh: number; gear: string; limitKmh: number } | null
  /** The city's clock, for whatever is drawn beside the speed: never a row, or the plate would never be hidden. */
  clock: string | null
  /** The break reminder is showing (xrComfort.ts breakDue, for as long as the caller keeps it up). */
  breakDue: boolean
}

/**
 * How much the plate may say. Lengths are in characters as `text.length` counts them. All proposals, and few on purpose:
 * the plate covers part of the street, and 5 of the 11 deaf and hard-of-hearing people Jain et al. 2021 asked worried
 * that many sound captions would clutter.
 */
export const PLATE: Readonly<{
  rows: number
  captions: number
  lineChars: number
  noticeChars: number
  captionChars: number
  wholeChars: number
  widthDmm: number
}> = Object.freeze({
  /** Rows at most, of every kind together. */
  rows: 8,
  /** Captions among them at most: as many as the page's own strip shows (captions.ts CAPTIONS.maxLines). */
  captions: 3,
  /** A title, a prompt: one line of the plate at the normal size. The short safety form is written to it too. */
  lineChars: 48,
  /** A notice's body: two such lines. */
  noticeChars: 96,
  /** A caption, with where it came from: about three lines of its larger letters, so more than the drawer shows (two:
   *  xrView.ts). It measures with its own font and cuts the words again, never the place. */
  captionChars: 100,
  /** A warning's line or a question's words: longer than any the city has, since neither may be cut for looks. */
  wholeChars: 192,
  /**
   * How wide the plate is meant to grow, as an angle (dmm, see PLATE_DMM): 48 characters at the normal text size and a
   * margin, taking a character for half its size in width (English measures 0.42 to 0.50 in four sans serif faces). That
   * is 18 degrees to each side, well inside the 30 the head may turn before the plate follows (PLATE_PLACE.reaimRad), so
   * reading to the end of a line never sets it moving.
   */
  widthDmm: 640,
})

/** Longer raw text is cut here before it is cleaned, so that no text can hold a frame up. The cut is said (oneLine). */
const RAW_MAX = 2000
/** Line breaks, tabs and spaces of every width, in runs: one plain space. */
const GAPS = /[\t-\r \u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]+/gu
/**
 * What draws nothing, or turns round the order of what stands beside it (a name could otherwise reverse the distance
 * after it): controls, halves of a surrogate pair, codes that are no character, the blank braille cell, the anchors of
 * notes and pictures, and everything Unicode itself lists as not to be drawn (direction marks and overrides, soft
 * hyphens, fillers, tags). Of that list the two joiners and the variation selectors stay: emoji and several scripts are
 * written with them.
 */
const HIDDEN =
  /[\p{Cc}\p{Cs}\p{Noncharacter_Code_Point}\u2800\ufff9-\ufffc]|(?![\p{Join_Control}\p{Variation_Selector}])\p{Default_Ignorable_Code_Point}/gu
/** Two of those in a row are writing (a heart made an emoji, then joined to a flame). More only use up the room of the
 *  words after them, unseen. */
const JOINERS = /([\p{Join_Control}\p{Variation_Selector}]{2})[\p{Join_Control}\p{Variation_Selector}]+/gu
/** More than four marks on one letter is not writing, and would run into the rows above and below. */
const MARKS = /(\p{M}{4})\p{M}+/gu
/** A row must show something: a letter, a digit, a symbol or a punctuation mark. */
const VISIBLE = /[\p{L}\p{N}\p{S}\p{P}]/u
/** What must not stand before the ellipsis of a cut: "word,..." reads as a slip. */
const LOOSE_END = ' .,:;([\u00b7-'
const ELLIPSIS = '\u2026'

/**
 * What is left of a text with an ellipsis for the rest, and no punctuation hanging before it. It counts back from the
 * end: a pattern tied to the end would begin anew at every mark of a long row of dots, and hold the frame up.
 */
function ended(kept: string): string {
  let n = kept.length
  while (n > 0 && LOOSE_END.includes(kept[n - 1])) n--
  return kept.slice(0, n) + ELLIPSIS
}

/**
 * Any text as one line: no breaks, no tabs, no doubled or outer spaces, nothing hidden; '' when nothing would show. What
 * stands past RAW_MAX is not read, and the ellipsis says so: a question padded with two thousand blanks must not look as
 * if it ended where they begin.
 */
function oneLine(raw: string): string {
  const shown = raw.slice(0, RAW_MAX).replace(GAPS, ' ').replace(HIDDEN, '').replace(JOINERS, '$1').replace(MARKS, '$1')
  const read = shown.replace(/ {2,}/g, ' ').trim()
  const line = raw.trimEnd().length > RAW_MAX ? ended(read) : read
  return VISIBLE.test(line) ? line : ''
}

let segmenter: Intl.Segmenter | null | undefined
/** A text's characters as a reader counts them (a joined emoji is one), or its code points in a runtime that cannot. */
function characters(text: string): string[] {
  if (segmenter === undefined) {
    try { segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' }) } catch { segmenter = null }
  }
  return segmenter ? Array.from(segmenter.segment(text), (s) => s.segment) : [...text]
}

/**
 * `text` in at most `most` characters, an ellipsis standing for what is missing. The cut falls between two words; it
 * falls inside one only when that word alone is longer than `most` (a long address, or a script written without
 * spaces) or is the first and leaves the ellipsis no room. Then it falls between two whole characters, so no surrogate
 * pair, accent or emoji is split.
 */
function cut(text: string, most: number): string {
  if (text.length <= most) return text
  const room = most - ELLIPSIS.length
  const at = text.lastIndexOf(' ', room)
  const next = text.indexOf(' ', at + 1)
  const word = (next < 0 ? text.length : next) - at - 1
  let head = ''
  if (at > 0 && word <= most) head = text.slice(0, at)
  else for (const c of characters(text)) { if (head.length + c.length > room) break; head += c }
  return ended(head)
}

/**
 * The rows to show, at most PLATE.rows, the first the most pressing. The order:
 *
 * 1. `safety`, with nothing beside it while it shows but the microphone's row (6): it stands through a session's first
 *    seconds, when nobody has yet had a chance to see whether they are being heard.
 * 2. `ask`: its title (strong), then its words, whole. The city waits for the answer.
 * 3. the newest notice that says anything: title (strong), then the body cut at PLATE.noticeChars.
 * 4. `prompt`.
 * 5. up to PLATE.captions captions, in the order handed in.
 * 6. the status rows: the microphone's, then the break's.
 *
 * The microphone's row is the city's privacy signal, so while one is in use there is always a row, live or muted: a
 * wearer who has just muted it needs to see that it took, and has no other sign of it. With 'off' there is none, since
 * nothing listens, and a row that never leaves would keep the plate up and teach the wearer to look past it.
 * For the same reason the status rows are never the ones to go when there is too much to say: the last captions are.
 *
 * Every text is made one line first (whatever breaks, tabs or hidden characters it holds), and one with nothing to show
 * makes no row, so an empty list means exactly that there is nothing to say and the plate is hidden.
 */
export function plateRows(input: PlateInput): PlateRow[] {
  const rows: PlateRow[] = []
  const add = (kind: PlateKind, raw: string, most: number, strong = false): void => {
    const text = cut(oneLine(raw), most)
    if (text !== '') rows.push({ kind, text, strong })
  }
  const last: PlateRow[] = []
  if (input.mic !== 'off') last.push({ kind: 'status', text: input.mic === 'live' ? 'Microphone live' : 'Microphone muted', strong: false })
  if (input.safety !== null) {
    for (const line of input.safety) add('safety', line, PLATE.wholeChars, true)
    if (rows.length > 0) return [...rows.slice(0, PLATE.rows - last.length), ...last]
  }
  if (input.ask !== null) {
    add('ask', input.ask.title, PLATE.lineChars, true)
    add('ask', input.ask.body, PLATE.wholeChars)
  }
  for (let i = input.notices.length - 1, had = rows.length; i >= 0 && rows.length === had; i--) {
    add('notice', input.notices[i].title, PLATE.lineChars, true)
    add('notice', input.notices[i].body, PLATE.noticeChars)
  }
  if (input.prompt !== null) add('prompt', input.prompt, PLATE.lineChars)
  const before = rows.length
  for (const line of input.captions) {
    if (rows.length - before >= PLATE.captions) break
    add('caption', line, PLATE.captionChars)
  }
  if (input.breakDue) last.push({ kind: 'status', text: 'Time for a break', strong: false })
  return [...rows.slice(0, PLATE.rows - last.length), ...last]
}

/**
 * The rows as one string that is another whenever what they draw is: redraw and upload the plate's texture when it
 * changes, never otherwise. (Two kinds that look alike have two keys: a redraw too many, never one too few.) The size
 * (PlateSize) and the contrast are the drawer's own: it adds them.
 */
export function plateKey(rows: readonly PlateRow[]): string {
  return JSON.stringify(rows.map((r) => [r.kind, r.strong, r.text]))
}

/**
 * The speed as the dash shows it: '48 km/h  D  limit 50'. Whole km/h, without a sign (the gear says reverse). A speed
 * that is not a number reads '-', never 0: a dial that fails must not say that the car stands. A limit that is not a
 * positive number is left out.
 */
export function dashText(d: { kmh: number; gear: string; limitKmh: number }): string {
  const parts = [Number.isFinite(d.kmh) ? `${Math.round(Math.abs(d.kmh))} km/h` : '- km/h', oneLine(d.gear)]
  const limit = Math.round(d.limitKmh)
  if (limit > 0 && limit < Infinity) parts.push(`limit ${limit}`)
  return parts.filter((s) => s !== '').join('  ')
}

/** What is read of a caption (captions.ts CaptionLine has it all): its words, and where the sound lies from the head. */
export interface CaptionLineLike {
  readonly text: string
  /** One of captions.ts ARROWS, or '' for a sound with no place (the cabin, the chime). */
  readonly arrow: string
  /** 'left', 'ahead right', ... or ''. */
  readonly word: string
  /** Rounded metres, or NaN. */
  readonly metres: number
}

/**
 * One caption as the page's own strip shows it (captions.ts captionText, drawn by Hud.tsx), so a player who knows that
 * strip reads the same here: an arrow, who or what and the words, then where it came from. A sound with no place is its
 * words alone. The difference: this one is at most PLATE.captionChars long, and where it is too long the words are cut
 * and never the place, since a wearer who cannot hear the sound has nothing else to turn towards. The drawer finds the
 * place after the last middle dot (xrView.ts), so keep that mark between the two.
 */
export function captionText(line: CaptionLineLike): string {
  const words = oneLine(line.text)
  if (words === '') return ''
  if (line.arrow === '' || !Number.isFinite(line.metres)) return cut(words, PLATE.captionChars)
  const before = `${line.arrow} `, after = ` \u00b7 ${line.word}, ${line.metres} m`
  return before + cut(words, PLATE.captionChars - before.length - after.length) + after
}

// ---------------------------------------------------------------------------------------------------------------------
// The sizes

/** The page's own caption size setting (access.ts CaptionSize), which the plate follows. */
export type PlateSize = 'normal' | 'large' | 'huge'

/**
 * Letter heights (the font's em) as angles, never pixels: a pixel has no size in a headset. 1 dmm is 1 mm seen from 1 m
 * away, about 0.057 degrees. `caption` is for caption rows, `text` for every other row and for the menu.
 *
 * Why these: fluent reading needs an x-height of about 0.2 to 2 degrees (Legge and Bigelow 2011); taking the x-height as
 * half the em, 24 dmm is about 0.7 and 60 dmm about 1.7. Wearers who set their own size chose 16 to 18 dmm for sentences
 * and 27 to 32 for two-word labels (Kojic et al. 2020, n = 22), so the normal text sits between the two and the normal
 * caption at the label's end. The two larger steps are derived, not measured. The same wearers chose a contrast of at
 * least 7 to 1, which is the drawer's to keep: light letters on a backing that is all but opaque.
 */
export const PLATE_DMM: Readonly<Record<PlateSize, Readonly<{ caption: number; text: number }>>> = Object.freeze({
  normal: Object.freeze({ caption: 32, text: 24 }),
  large: Object.freeze({ caption: 44, text: 32 }),
  huge: Object.freeze({ caption: 60, text: 40 }),
})

/** The height in metres that looks `dmm` tall from `distance` metres away. */
export function dmmToMetres(dmm: number, distance: number): number {
  return (dmm * distance) / 1000
}

/**
 * A row's text broken into the lines it takes on the plate: as many words on each as `fits` says yes to (the drawer
 * measures with its own font), a word wider than a whole line broken between characters, and at most `most` lines, the
 * last ending in an ellipsis when there was more. Always at least one character to a line, so a plate too narrow for
 * anything still ends.
 */
export function plateLines(text: string, fits: (line: string) => boolean, most: number): string[] {
  const lines: string[] = []
  let line = ''
  for (const word of text.split(' ')) {
    const longer = line === '' ? word : `${line} ${word}`
    if (fits(longer)) { line = longer; continue }
    if (line !== '') lines.push(line)
    line = ''
    if (fits(word)) { line = word; continue }
    for (const c of characters(word)) {
      if (line !== '' && !fits(line + c)) { lines.push(line); line = '' }
      line += c
    }
  }
  if (line !== '') lines.push(line)
  if (lines.length <= most) return lines
  if (most < 1) return []
  // Room for the ellipsis: whole words go first, then characters of the one that is left.
  let kept = lines[most - 1]
  while (!fits(ended(kept)) && kept.includes(' ')) kept = kept.slice(0, kept.lastIndexOf(' '))
  const left = characters(kept)
  while (!fits(ended(left.join(''))) && left.length > 1) left.pop()
  return [...lines.slice(0, most - 1), ended(left.join(''))]
}

// ---------------------------------------------------------------------------------------------------------------------
// The place

const DEG = Math.PI / 180

/**
 * Where the plate stands and when it comes round again. Metres, radians, seconds.
 *
 * Fixed to the head is the worst place for a paragraph: the most errors, the highest workload and the lowest preference
 * of six (Rzayev et al. 2021, n = 18, no significance tests), and the platform holder's guidance is that a display
 * locked rigidly to the head is likely to cause discomfort. Yet of four ways to show subtitles in 360 degree video the
 * one that went with the head did best, and what counted was that they were easy to find (Brown et al. 2018, a
 * broadcaster's study). So the plate stands still while it can be read where it is, and comes round when it no longer
 * can.
 *
 * - `distance` 1.6 from the eye to its middle and `dropRad` 17 degrees below eye level: the guidance keeps what is read
 *   a metre away or more, and gives 10 to 20 degrees below the horizon as where the eyes rest.
 * - `reaimRad`, `reaimMetres`, `easeS`: how far the head may turn away from the plate, or move, before it follows, and
 *   the time constant of its glide. Proposals.
 * - `reaimRise`: the same for up and down alone, and less. A wearer who sits down lowers their eye by 0.4 to 0.5 m (the
 *   research brief's own estimate), which is short of `reaimMetres`: the plate would be left level with their eye, over
 *   the street, and one who stands up would be left looking for it twice as far down. At 0.3 its middle stays between 6
 *   and 27 degrees below the eye of a wearer who only sits or stands. A proposal.
 * - `wheel`: at the wheel, so far ahead of the driver's eye and so far below it: a metre from the eye, 15 degrees down.
 *   In the sedan that is under the opening of the windscreen (7 degrees below the horizon, measured from the car's own
 *   shape) and short of the foot of the glass, 1.2 m ahead. A plate taller than about a quarter of a metre reaches up
 *   into the view of the road.
 */
export const PLATE_PLACE: Readonly<{
  distance: number
  dropRad: number
  reaimRad: number
  reaimMetres: number
  reaimRise: number
  easeS: number
  wheel: Readonly<{ ahead: number; down: number }>
}> = Object.freeze({
  distance: 1.6,
  dropRad: 17 * DEG,
  reaimRad: 30 * DEG,
  reaimMetres: 0.6,
  reaimRise: 0.3,
  easeS: 0.35,
  wheel: Object.freeze({ ahead: 0.97, down: 0.26 }),
})

/** A place: metres, and the yaw to give the plate's plane (rotation.y) so that it faces the head. */
export interface PlatePose { x: number; y: number; z: number; yaw: number }

/** The head as the plate needs it: the eye's place, metres, and its yaw. */
type PlateHead = Readonly<PlatePose>

/** The plate's place seen from the eye: so far ahead on the level, so far down. */
const AHEAD = PLATE_PLACE.distance * Math.cos(PLATE_PLACE.dropRad)
const DROP = PLATE_PLACE.distance * Math.sin(PLATE_PLACE.dropRad)
const REACH = PLATE_PLACE.reaimMetres
const RISE = PLATE_PLACE.reaimRise
/** A hair over the limit: a snap turn of exactly 30 degrees must not hang on how the last digit was rounded. */
const TURNED = PLATE_PLACE.reaimRad + 1e-6
/** Closer than this to its place, the plate no longer chases the head: it finishes where it was going. */
const LANDED_RAD = 2 * DEG
const LANDED_M = 0.04
/** Closer than this nobody could see the difference: the plate is put exactly on its place and stands still. */
const SAME = 1e-4
/** Calm mode's jumps are at least this far apart, s: two in any second, where the flash rule allows three. */
const CALM_GAP_S = 0.5

const TAU = Math.PI * 2
/** An angle wrapped into [-pi, pi). */
const wrap = (a: number): number => a - TAU * Math.floor((a + Math.PI) / TAU)
const within = (v: number, reach: number): number => (v < -reach ? -reach : v > reach ? reach : v)
const finite = (h: PlateHead): boolean =>
  Number.isFinite(h.x) && Number.isFinite(h.y) && Number.isFinite(h.z) && Number.isFinite(h.yaw)

/**
 * The plate on foot. It stands until the head has turned more than PLATE_PLACE.reaimRad away from it, or has moved more
 * than PLATE_PLACE.reaimMetres (reaimRise up or down) since it was put there; then it glides back in front of the head
 * and stands again.
 *
 * It works in whatever space the head is given in. The headset's own space (the wearer's room) is the one to use: a
 * stick's walk, a snap turn and a moving car are then not the head's movement, the plate goes with the wearer, and only
 * their own turn or step leaves it behind. In the city's space it works too, but a wearer who runs by the stick drags it
 * along, `reaimMetres` nearer than it should stand.
 *
 * How it glides, and why:
 * - The glide is measured from the head, as a bearing, a distance and a height, each eased to its place. So the plate
 *   goes round the wearer, facing them, where a straight line to its new place after a turn about would go through their
 *   face.
 * - After dt seconds exp(-dt / easeS) of each part is left. So it cannot overshoot, whatever dt is, and takes the same
 *   path at any frame rate. No time (0, negative or not a number) moves nothing.
 * - Near the end it finishes the glide to where the head was, and stops. A head is never quite still, and a plate that
 *   chased every sway would be fixed to the head after all.
 * - However fast the head goes, a gliding plate is never more than `reaimMetres` out in distance or in height: it is
 *   never closer than 0.9 m, and nobody walks through it.
 * - Calm mode (reduced motion) has no glide: the plate stands, then is at its new place. Two such jumps are at least
 *   half a second apart, so that looking about quickly does not flicker it, and each is told (`jumped`), because it is a
 *   change of the picture like new words on the plate and is counted with them (xrWearer.ts, the flash rule).
 *
 * A pose that is not finite is ignored: the plate stays. No object is made in a frame: `pose` is the same one always.
 */
export class PlateFollow {
  /** Where the plate stands now. Read it; only this class writes it. */
  readonly pose: PlatePose = { x: 0, y: 0, z: 0, yaw: 0 }
  /** The head the plate stands in front of, or is on its way to. */
  private readonly aim: PlatePose = { x: 0, y: 0, z: 0, yaw: 0 }
  /** A pose has been seen. */
  private placed = false
  /** The plate is out of place and follows the head as it is now, not as it was. */
  private chasing = false
  /** The plate stands exactly on its place. */
  private still = true
  /** Seconds since calm mode's last jump. */
  private quiet = Number.POSITIVE_INFINITY
  /** Calm mode has jumped in the last update. */
  jumped = false

  /**
   * One frame: the head now, the seconds since the last call, whether the wearer asked for reduced motion, and whether
   * calm mode may jump in this one (it waits where not). The first pose ever seen places the plate at once. Returns `pose`.
   */
  update(head: PlateHead, dtS: number, calm: boolean, may = true): PlatePose {
    this.jumped = false
    if (!finite(head)) return this.pose
    if (!this.placed) return this.snap(head)
    const p = this.pose, a = this.aim, dt = dtS > 0 ? dtS : 0
    this.quiet += dt
    // How far the head has moved, and the yaw at which it would look straight at the plate against the yaw it has.
    const mx = head.x - a.x, my = head.y - a.y, mz = head.z - a.z
    const away = wrap(Math.atan2(head.x - p.x, head.z - p.z) - head.yaw)
    if (mx * mx + my * my + mz * mz > REACH * REACH || Math.abs(my) > RISE || Math.abs(away) > TURNED) {
      this.chasing = true
      this.still = false
    }
    if (calm) {
      if (!this.still && may && this.quiet >= CALM_GAP_S) { this.stand(head); this.quiet = 0; this.jumped = true }
      return p
    }
    if (this.chasing) { a.x = head.x; a.y = head.y; a.z = head.z; a.yaw = head.yaw }
    if (this.still || dt === 0) return p

    // What is left of each part after this frame. (Math.sqrt: Math.hypot allocates in some engines.)
    const dx = a.x - p.x, dz = a.z - p.z, bearing = Math.atan2(dx, dz)
    const keep = Math.exp(-dt / PLATE_PLACE.easeS)
    const turn = wrap(bearing - a.yaw) * keep
    const skew = wrap(p.yaw - bearing) * keep
    const far = within(Math.sqrt(dx * dx + dz * dz) - AHEAD, REACH) * keep
    const high = within(p.y - a.y + DROP, REACH) * keep
    const rad = Math.abs(turn) + Math.abs(skew), metres = Math.max(Math.abs(far), Math.abs(high))
    if (rad < LANDED_RAD && metres < LANDED_M) this.chasing = false
    if (rad < SAME && metres < SAME) { this.settle(); return p }
    const yaw = a.yaw + turn
    p.x = a.x - Math.sin(yaw) * (AHEAD + far)
    p.y = a.y - DROP + high
    p.z = a.z - Math.cos(yaw) * (AHEAD + far)
    p.yaw = wrap(yaw + skew)
    return p
  }

  /**
   * Puts the plate in front of this head at once: at the start of a session, under a dip to black, and on every frame it
   * is hidden, so that the next words come up where the wearer is looking. Returns `pose`.
   */
  snap(head: PlateHead): PlatePose {
    this.jumped = false
    if (!finite(head)) return this.pose
    this.placed = true
    this.quiet = Number.POSITIVE_INFINITY
    this.stand(head)
    return this.pose
  }

  private stand(head: PlateHead): void {
    const a = this.aim
    a.x = head.x; a.y = head.y; a.z = head.z; a.yaw = head.yaw
    this.settle()
  }

  /** Exactly in front of the head it was meant for, and still. */
  private settle(): void {
    const p = this.pose, a = this.aim
    p.x = a.x - Math.sin(a.yaw) * AHEAD
    p.y = a.y - DROP
    p.z = a.z - Math.cos(a.yaw) * AHEAD
    p.yaw = wrap(a.yaw)
    this.chasing = false
    this.still = true
  }
}

/**
 * The plate at the wheel: PLATE_PLACE.wheel ahead of the driver's eye and below it, turned with the car, like an
 * instrument. What a driver needs belongs on the car and not in the air in front of them. `eye` is the seat's eye point
 * (head.ts DRIVER_EYE carried by the car) and not the wearer's head: the plate rides the car, and a wearer who leans
 * sees it from another side. `carYaw` is the yaw of a head that looks straight over the bonnet, head.ts
 * yawFacing(heading), and not the car's heading itself. Written into `out` and returned; a number that is not finite
 * leaves `out` as it was.
 */
export function wheelPose(eye: { x: number; y: number; z: number }, carYaw: number, out: PlatePose): PlatePose {
  const { ahead, down } = PLATE_PLACE.wheel
  const x = eye.x - Math.sin(carYaw) * ahead, y = eye.y - down, z = eye.z - Math.cos(carYaw) * ahead
  if (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z)) {
    out.x = x; out.y = y; out.z = z; out.yaw = wrap(carYaw)
  }
  return out
}
