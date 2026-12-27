// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the wardrobe's card (Track A of the character customizer), in two tabs. "You": the
 * player's own look, slot by slot, out of the crowd's closed business-casual catalogue (03_Spawn_Agents/look.ts).
 * The eight body sliders (height in metres, mass, muscle, shoulders, hips, legs, posture, head) are range inputs
 * over a silhouette, front and side, drawn from the very rings the GPU lofts the body from (humanoid.ts), with the
 * look's own colours; the seven face sliders (brow, jaw, chin, cheekbones, nose, eyes, lips) and the age are range
 * inputs over a face view, front and profile, with the eyes, the makeup, the marks, the hair's second colour and the
 * studs on it (facePreview.ts); every other slot is a row of the options look.ts allows for the body chosen, named
 * options as a segmented control, colours as swatches drawn from the crowd's own palettes with the chosen one's name
 * beside them (lookRows.ts), except the tattoos, one section of a zone, a design family, a design and the ink
 * (tattoo.ts's tables, so sixty-five designs are never one row). The rows stand in look.ts's eight sections, one open
 * at a time, under a preview that shows the head or the body, whichever the open section is seen on, and stays in view
 * while the rows scroll; a section that is not the skin or the build can be shuffled by itself. Above them are the
 * eight presets, a "randomise" that asks lookFromSeed for the look the hash would give some other number, a reset to
 * the look the visitor's own seed gives, undo and redo (lookHistory.ts), and the eight saved looks (savedLooks.ts);
 * below, the short shareable code (formatLookCode / parseLookCode, checksummed) to write down or paste. Every change is
 * worn at once: the host writes it to the player's body (engine.setLook) and keeps it (lookStore.ts). On the player's
 * own look, an option a shop sells is locked until it is bought (lookLock.ts): a padlock and the price on it, the shop
 * named under its row, and what the look wore when the card opened kept on.
 * "Agents": the player's own agents (08_Swarm/roster.ts), one tab each: a name, pronouns, a role in
 * the player's words, a voice (one of the twelve profiles, or a voice the speech provider knows), and the same
 * wardrobe for their look, worn by the pedestrian hired as them the moment it changes; hiring itself is the
 * console's (agent hire <name> <skill>), so the card never reaches the swarm. There is no mirror by design: the
 * first-person eye never sees its own body, so the card previews with its own drawings and swatches alone; the
 * shadow, the body the cull draws and every other viewer see the look. Sloane's chip opens it; Esc, the close button
 * or Done puts it away.
 * What breaks if it is removed? The player can only change their look or their agents by typing at the console, and
 * nothing shows them what the wardrobe holds.
 */
import {
  Fragment, createContext, memo, useCallback, useContext, useEffect, useId, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore,
  type FormEvent, type MouseEvent as PressEvent, type ReactNode, type RefObject,
} from 'react'
import { PIECE, SLOT, type SilhouetteRing } from '../03_Spawn_Agents/humanoid.ts'
import {
  FRAME_FINISH, LAYER, LEGWEAR, LEGWEAR_VEIL, LOOK_BODY_SLIDERS, LOOK_BUILDS, LOOK_FACE_SHAPES, LOOK_FACE_SLIDERS, LOOK_GARMENTS, LOOK_PRESETS, LOOK_SECTIONS, LOOK_SLOTS, bodyShapeOf, buildOf, faceShapeNameOf,
  LOOK_LOWER_GARMENTS, formatLookCode, garmentOf, lookFromSeed, lookOptions, lookSwatch, lowerGarmentFits, lowerGarmentOf, matchingSwatch, parseLookCode, shuffleSection,
  tattooCover, withBuild, withFaceShape, withGarment, withLookSlot,
  type Look, type LookBody, type LookFaceSlider, type LookSection, type LookSlider, type LookSlot,
} from '../03_Spawn_Agents/look.ts'
import { TATTOO_BY_FAMILY, TATTOO_FAMILIES, TATTOO_MOTIFS, TATTOO_ZONES } from '../03_Spawn_Agents/tattoo.ts'
import { seedFromName } from '../05_Observe_Environment/profile.ts'
import { SAVED_LOOK_SLOTS, SAVED_NAME_MAX, type SavedLook, type SavedLooks } from '../05_Observe_Environment/savedLooks.ts'
import { PRONOUNS, ROSTER_MAX, VOICE_PROFILES, voiceProfile, type AgentIdentity, type Roster } from '../08_Swarm/roster.ts'
import { SHOP_INFO } from '../01_Initialize_World/storefronts.ts'
import { padLegend, rowKey, settleRow, standOn, usePadCard } from './cardNav.ts'
import { bodyOf, describeFace, describeProfile, endsBelowHead, frontOf, profileOf, type FaceGradient, type FaceMark, type FaceRing, type FaceView as FaceDrawing } from './facePreview.ts'
import { Histories, asItWent, historyKey, putPlace, reworn, sameLook, sameWorn, type LookHistory, type Worn } from './lookHistory.ts'
import { fitLook, heldBy, heldWords, lockWords, shuffleLocked, wornFromShops, type Owns } from './lookLock.ts'
import { coverWords, optionNames, rowShown, sectionHint, shuffleWords, slotLabel, stepWords, viewOf, wholeLookWords, type PreviewView } from './lookRows.ts'
import { OnePress } from './onePress.ts'
import { credits, type StoreItem } from './storeCatalog.ts'
import type { Shopkeeper } from './shopkeeper.ts'

export interface CustomizerProps {
  /** Show the card (the host passes false while the boot veil covers the page or the terminal is open). */
  visible: boolean
  /** The look worn now, or null while the hash dresses the player (the card then starts from `seed`'s look). */
  look: Look | null
  /** The visitor's own seed (profile.ts): the look it gives is the card's starting point and what Reset returns to. */
  seed: number
  /** Called with every change; the host wears it at once and keeps it. */
  onChange(look: Look): void
  onClose(): void
  /** Optional: once the hour's glass (night or day). The glass is one black now, so it picks nothing; the host may still pass it. */
  dark?: boolean
  /** Optional: the player's own agents, and the roster that keeps them (the host re-renders on its changes). */
  agents?: readonly AgentIdentity[]
  roster?: Roster
  /** Optional: an agent's look changed (null: as the hash dresses them); the host wears it on their pedestrian. */
  onAgentLook?(name: string, look: Look | null): void
  /** Optional: say a line in an agent's voice (a profile or a provider voice), for the Hear button. */
  onHear?(voice: string, line: string): void
  /**
   * Optional: the one shopkeeper. With it, what a shop sells is locked on the player's own look until it is bought
   * (lookLock.ts), and a purchase redraws the card; agents' looks stay free.
   */
  keeper?: Pick<Shopkeeper, 'owns' | 'onChange'>
  /** Optional: the eight places a look is put by in (the console's `look save` writes the same ones). Without it the card has no Saved looks row. */
  saved?: SavedLooks
}

/**
 * What the card remembers for as long as the page lives, closed or open: the section opened last, and what was done to
 * each person's look, so Undo still works after a walk round the block. Never stored.
 */
const MEMORY = { section: 'skin', histories: new Histories() }
const rememberSection = (name: string): void => { MEMORY.section = name }

/** What a pad's west button and shoulders ask of the open tab's editor. */
interface PadHands { undo(): void; section(by: 1 | -1): void }

/** Who the open tab dresses, the saved looks (the same eight places in every tab), and where its editor answers the pad. */
const Dressing = createContext<{ readonly who: string; readonly saved: SavedLooks | null; readonly hands: RefObject<PadHands | null> | null }>({ who: 'you', saved: null, hands: null })

const isBodySlider = (slot: LookSlot): slot is LookSlider => (LOOK_BODY_SLIDERS as readonly string[]).includes(slot)
const isFaceSlider = (slot: LookSlot): slot is LookFaceSlider => (LOOK_FACE_SLIDERS as readonly string[]).includes(slot)
/** The slots shown as a range input: the body sliders, the face sliders and the age. */
const isSlider = (slot: LookSlot): boolean => isBodySlider(slot) || isFaceSlider(slot) || slot === 'age'

/** A number for lookFromSeed that nobody chose: a fresh look out of the same wardrobe on every press. */
const randomSeed = (): number => {
  const out = new Uint32Array(1)
  try { crypto.getRandomValues(out) } catch { out[0] = Math.floor(Math.random() * 0x100000000) }
  return out[0]
}

/** The time of a press, ms. */
const pressedAt = (): number => Date.now()

/**
 * Something the card says once (a live region's words): `n` only grows, so the same words said again are new ones to a
 * screen reader. It is said of the look `of`, and stands while that is worn: a change made elsewhere ends it.
 */
interface Said { readonly at: string; readonly text: string; readonly n: number; readonly of: Worn }

/**
 * Holds work back until the press that is under way has landed. Leaving a field is the start of a press on something
 * else, and a line said or refused at that moment moves the card under the finger, so that the press lands beside what
 * it was meant for. The work is done as the press lands, before what it lands on does anything; with no press under
 * way (Tab, a pad, another window), at once.
 */
function useAfterPress(): (work: () => void) => void {
  const press = useRef<{ down: boolean; held: (() => void)[] }>({ down: false, held: [] })
  useEffect(() => {
    const p = press.current
    const down = () => { p.down = true }
    const landed = () => {
      p.down = false
      for (const work of p.held.splice(0)) work()
    }
    // A press let go off the control it began on clicks nothing: its own end does the work, once a click would have come.
    // So does the end of one that became a drag or opened a menu, which may never be let go as a press.
    const up = () => { window.setTimeout(landed, 0) }
    const ends = ['mouseup', 'dragend', 'contextmenu'] as const
    window.addEventListener('mousedown', down, true)
    for (const end of ends) window.addEventListener(end, up, true)
    window.addEventListener('click', landed, true)
    return () => {
      window.removeEventListener('mousedown', down, true)
      for (const end of ends) window.removeEventListener(end, up, true)
      window.removeEventListener('click', landed, true)
      landed()
    }
  }, [])
  return useCallback((work) => { if (press.current.down) press.current.held.push(work); else work() }, [])
}

const hex6 = (n: number) => `#${n.toString(16).padStart(6, '0')}`

/**
 * What stands on the card's glass (brand/tokens.css), the same at every hour. A pill is a control a finger can press
 * (as tall and as wide as --noir-hit); the chosen one takes its crimson edge and wash from its aria state, so `pillOn`
 * is the same control. A locked option keeps its words at full strength inside a dashed edge. `ring` marks the chosen
 * swatch: white over a gap of ink, since a swatch may itself be red. A refusal is said in the bright crimson, and a
 * refused field wears a crimson edge. Done is the card's one filled button.
 */
interface Theme { muted: string; rule: string; pill: string; pillOn: string; locked: string; ring: string; field: string; refused: string; primary: string }

function themeOf(_dark: boolean): Theme {
  return {
    muted: 'text-noir-titanium-300',
    rule: 'border-noir-divider',
    pill: 'noir-control min-h-[var(--noir-hit)] min-w-[var(--noir-hit)]',
    pillOn: 'noir-control min-h-[var(--noir-hit)] min-w-[var(--noir-hit)]',
    locked: 'border-dashed text-noir-titanium-300 opacity-100 hover:text-noir-titanium-100 active:text-noir-titanium-100',
    ring: 'ring-white ring-offset-noir-ink',
    field: 'noir-field aria-invalid:border-noir-crimson',
    refused: 'text-noir-crimson-bright',
    primary: 'noir-button-primary',
  }
}

/**
 * A row's label stands as tall as the first line of what it names, so the two share a centre line: a pill (as tall as
 * --noir-hit), or a swatch.
 */
const LABEL = 'flex min-h-[var(--noir-hit)] w-20 shrink-0 items-center'
const LABEL_SWATCH = 'flex min-h-7 w-20 shrink-0 flex-col justify-center pointer-coarse:min-h-10'
/** A row with swatches and pills (a colour or none). In both, the chosen colour is named under the label: never known by sight alone. */
const LABEL_NAMED = 'flex min-h-[var(--noir-hit)] w-20 shrink-0 flex-col justify-center'
/** The focus ring of what is pressed but is no pill (a slider, a section's head). */
const FOCUS = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-noir-crimson-tint'

/**
 * A swatch: its own colour in a hairline, 28px under a mouse and 40px under a finger (48px with the gap beside it).
 * It is not a noir-control, which high contrast lifts to white: a swatch's colour is what it says. Its focus ring
 * stands outside the chosen one's white ring, so both show at once.
 */
const SWATCH = 'h-7 w-7 overflow-hidden rounded-full border border-noir-control-edge pointer-coarse:h-10 pointer-coarse:w-10 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-noir-crimson-tint'

/**
 * The plate a preview stands on. The body and the face are drawn in the look's own colours, most of them dark cloth
 * that black glass would swallow, so each stands on mid titanium in a hairline: of the palette's own greys it loses
 * the fewest of the wardrobe's cloths, skins and hairs. The ground line is ink on it.
 */
const STAGE = 'rounded-noir-control border border-noir-control-edge bg-noir-titanium-400 text-noir-ink'

// --- The silhouette ---------------------------------------------------------------------------------------------

/**
 * What paints each slot of the silhouette: the look's own colour where it holds one; where the shader hashes it (the
 * tie's cloth, the bag's leather, the hose as hashed) a quiet neutral, so the card never claims a colour the street may
 * not show. The skirt suit's legs follow the look's legwear: the skin bare, the neutral over it sheer (as crowd.ts veils
 * it), the neutral opaque.
 */
function silhouettePaint(look: Look): string[] {
  const own = (slot: LookSlot, fallback: number) => hex6(lookSwatch(look, slot) ?? fallback)
  const out: string[] = []
  // The top's slot wears the layer's cloth: the shirt's under shirt sleeves, the coat's under a coat (lookSwatch reads the layer).
  out[SLOT.SHIRT] = own('shirt', 0xf2f2ef)
  out[SLOT.TOP] = look.layer === LAYER.shirt ? out[SLOT.SHIRT] : own('top', 0x33363b)
  out[SLOT.SKIN] = own('skin', 0xd29f79)
  out[SLOT.HAIR] = own('hairColour', 0x3b2618)
  out[SLOT.BOTTOM] = own('bottom', 0x33363b)
  out[SLOT.SHOES] = own('shoes', 0x141414)
  out[SLOT.ACCENT] = '#2b2b2e'
  out[SLOT.PROP] = '#2a2a2a'
  const hose = '#2a2626'
  const sheer = (k: number) => `#${[1, 3, 5].map((i) => Math.round(parseInt(out[SLOT.SKIN].slice(i, i + 2), 16) * (1 - k) + parseInt(hose.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('')}`
  out[SLOT.LEGWEAR] = look.body !== 3 ? out[SLOT.BOTTOM] : look.legwear === LEGWEAR.bare ? out[SLOT.SKIN] : look.legwear === LEGWEAR.sheer ? sheer(LEGWEAR_VEIL) : hose
  // The frames in their finish (look.ts FRAME_FINISH, the crowd's own linear values, as the black was): the black, #0d0d0e, as before.
  out[SLOT.FRAME] = hex6(FRAME_FINISH[look.frames].reduce((n, c) => n * 256 + Math.round(255 * c), 0))
  out[SLOT.EYE] = '#e8e2dc'
  out[SLOT.SCARF] = own('scarf', 0x6a1e2a)
  out[SLOT.HEADWEAR] = own('headwearColour', 0x1c1c22)
  out[SLOT.DEVICE] = '#2b2c2e'
  return out
}

/** A shade darker, for the features that stand off the face (the nose, the ears). */
function shaded(hex: string): string {
  const n = parseInt(hex.slice(1), 16)
  const c = (shift: number) => Math.round(((n >> shift) & 0xff) * 0.86)
  return hex6((c(16) << 16) | (c(8) << 8) | c(0))
}

/** The umbrella's canopy, as the crowd paints it (crowd.ts: near black). */
const UMBRELLA_FILL = '#141416'

const m = (v: number): string => (Math.round(v * 1000) / 1000).toString()
/** The head is drawn eight or nine times as large, so its edges are kept to a tenth of a millimetre. */
const mm = (v: number): string => (Math.round(v * 10000) / 10000).toString()

/** One band of a drawing: its corners, its colour, the key of the gradient that paints it instead (a hair's second colour), and its depth. */
interface Band { readonly points: string; readonly fill: string; readonly gradient: string | null; readonly order: number }

/**
 * The rings as four-sided bands between neighbouring rings of one tube, in the lower ring's colour, painted back to
 * front by the upper ring's depth (humanoid.ts Tube.depth: hair behind the skull, the skull and the body, the ears, the
 * hair over the skull, the features).
 */
function bandsOf(rings: readonly (SilhouetteRing | FaceRing)[], paint: readonly string[], shade: boolean): Band[] {
  const bands: Band[] = []
  const n = shade ? mm : m
  for (let i = 1; i < rings.length; i++) {
    const a = rings[i - 1], b = rings[i]
    if (a.tube !== b.tube) continue
    let fill = a.piece === PIECE.CUP ? '#ece9e4' : a.piece >= PIECE.UMBRELLA_FOLDING && a.piece <= PIECE.UMBRELLA_OPEN ? UMBRELLA_FILL : paint[a.slot] ?? '#888'
    if ('fill' in a && a.fill !== null) fill = a.fill
    if (shade && a.piece === PIECE.FACE && a.slot === SLOT.SKIN) fill = shaded(fill)
    bands.push({ points: `${n(a.left)},${n(-a.y)} ${n(a.right)},${n(-a.y)} ${n(b.right)},${n(-b.y)} ${n(b.left)},${n(-b.y)}`, fill, gradient: 'gradient' in a ? a.gradient : null, order: b.depth })
  }
  return bands.sort((p, q) => p.order - q.order)
}

/** The gradients a picture's hair is painted with; `id` is the picture's own, or two on one card would share them. */
const hairGradients = (id: string, gradients: readonly FaceGradient[]): ReactNode => gradients.map((g) => (
  <linearGradient key={g.key} id={`${id}-${g.key}`} gradientUnits="userSpaceOnUse" x1={g.x1} y1={g.y1} x2={g.x2} y2={g.y2}>
    {g.stops.map((stop, i) => <stop key={i} offset={stop.offset} stopColor={stop.colour} />)}
  </linearGradient>
))
/** A picture's own id, for the names of its gradients. */
const usePictureId = (): string => useId().replace(/[^\w-]/g, '')

/**
 * One view of the body: every pair of neighbouring rings of a tube as a four-sided band between their edges, in
 * the lower ring's colour, over a ground line. Metres, y up (the SVG's y is negated), 1.2 m across, 2.2 m tall,
 * widened to the rings' own reach when they pass it (an open umbrella's canopy): the picture keeps its size, so the
 * figure is drawn smaller under one. Seen from the person's left it is drawn mirrored, facing the way the profile does.
 */
function SilhouetteView({ view, paint, title }: { view: FaceDrawing; paint: readonly string[]; title: string }) {
  const id = usePictureId()
  const { rings, gradients, mirrored } = view
  const bands = bandsOf(rings, paint, false)
  const left = rings.reduce((v, r) => Math.min(v, r.left - 0.02), -0.6)
  const right = rings.reduce((v, r) => Math.max(v, r.right + 0.02), 0.6)
  const top = rings.reduce((v, r) => Math.max(v, r.y + 0.02), 2.12)
  return (
    <svg viewBox={`${m(mirrored ? -right : left)} ${m(-top)} ${m(right - left)} ${m(top + 0.08)}`} width="78" height="143" role="img" aria-label={title} data-silhouette={title.toLowerCase()} className={STAGE}>
      {gradients.length > 0 && <defs>{hairGradients(id, gradients)}</defs>}
      <line x1="-0.5" y1="0" x2="0.5" y2="0" stroke="currentColor" strokeOpacity="0.25" strokeWidth="0.008" />
      <g transform={mirrored ? 'scale(-1 1)' : undefined}>
        {bands.map((b, i) => {
          const fill = b.gradient === null ? b.fill : `url(#${id}-${b.gradient})`
          return <polygon key={i} points={b.points} fill={fill} stroke={fill} strokeWidth="0.006" strokeLinejoin="round" />
        })}
      </g>
    </svg>
  )
}

/** The look as the city will draw it, standing: from the front and from its left side, in its own colours. */
function Silhouette({ look, t }: { look: Look; t: Theme }) {
  const paint = silhouettePaint(look)
  const views = useMemo(() => ({ front: bodyOf(look, 'front'), side: bodyOf(look, 'left') }), [look])
  return (
    <div className="flex items-end gap-4" data-row="silhouette">
      <div className="flex flex-col items-center gap-1">
        <SilhouetteView view={views.front} paint={paint} title="Front" />
        <span className={`text-[11px] font-semibold tracking-wider uppercase ${t.muted}`}>Front</span>
      </div>
      <div className="flex flex-col items-center gap-1">
        <SilhouetteView view={views.side} paint={paint} title="Side" />
        <span className={`text-[11px] font-semibold tracking-wider uppercase ${t.muted}`}>Side</span>
      </div>
    </div>
  )
}

/** What the body's picture shows, and what shows only on the street. */
const bodyCaption = (look: Look): string =>
  `${bodyShapeOf(look).height.toFixed(2)} m, standing. The same rings the city draws; the tie, the bag and hose as hashed keep the street's own colours; the weaves, the outer layer's cut, a prosthetic limb, shoe styles and finishes, the tie's and the bag's styles, the watch, the pin, rolled sleeves and tattoos show in the city, not in this outline; the umbrella, the headphones, the heel and the hair's second colour show in both. The side is their left. The eyes, the makeup, the marks and the studs show in the head's picture.`

/** One mark on the face (facePreview.ts), as it is given: in metres, y down. `soft` is the id of its gradient, where it has one. */
function Mark({ mark, soft }: { mark: FaceMark; soft: string }) {
  switch (mark.kind) {
    case 'circle': return <circle cx={mark.cx} cy={mark.cy} r={mark.r} fill={mark.fill} fillOpacity={mark.opacity} />
    case 'line': return <line x1={mark.x1} y1={mark.y1} x2={mark.x2} y2={mark.y2} stroke={mark.fill} strokeOpacity={mark.opacity} strokeWidth={mark.width} strokeLinecap="round" />
    case 'path': return <path d={mark.d} fill={mark.glow ? `url(#${soft})` : mark.fill} fillOpacity={mark.opacity} />
    case 'ellipse':
      return (
        <ellipse cx={mark.cx} cy={mark.cy} rx={mark.rx} ry={mark.ry} transform={`rotate(${mark.turn} ${mark.cx} ${mark.cy})`} fill={mark.stops ? `url(#${soft})` : mark.fill} fillOpacity={mark.opacity} />
      )
  }
}

/**
 * One view of the head, about nine times the silhouette's scale from the front and eight in profile: the skull and its
 * hair, the features and the rims, as bands like the body's, with the marks, the makeup and the studs between them at
 * their own depths, framed on the skull (the first head tube) from its chin to the top of the hair. The profile's rings
 * face right; the person's left side faces the other way, so it is drawn mirrored.
 */
function FaceView({ view, paint, title, label, width }: { view: FaceDrawing; paint: readonly string[]; title: string; label: string; width: number }) {
  const id = usePictureId()
  const { rings, gradients, marks, mirrored } = view
  const bands = bandsOf(rings, paint, true)
  let top = -Infinity, bottom = Infinity, left = Infinity, right = -Infinity
  for (const r of rings) {
    top = Math.max(top, r.y)
    if (r.tube === 0) bottom = Math.min(bottom, r.y)
  }
  // What hangs below the chin is cut off by the frame, so it does not make the face smaller.
  for (const r of rings) {
    if (r.y < bottom) continue
    left = Math.min(left, r.left)
    right = Math.max(right, r.right)
  }
  if (!Number.isFinite(top) || !Number.isFinite(bottom)) return null
  const cx = ((left + right) / 2) * (mirrored ? -1 : 1)
  const w = Math.max(0.25, right - left + 0.02)
  const h = top - bottom + 0.03
  // Each band is edged in its own colour, most of a screen pixel wide, or a small picture shows the seams between them.
  const edge = mm(Math.max(0.0015, (0.7 * w) / width))
  const drawn: ReactNode[] = []
  const over = marks.map((mark, i) => ({ mark, i })).sort((p, q) => p.mark.order - q.mark.order)
  let next = 0
  const marksUnder = (depth: number) => {
    for (; next < over.length && over[next].mark.order <= depth; next++) drawn.push(<Mark key={`mark-${over[next].i}`} mark={over[next].mark} soft={`${id}-soft-${over[next].i}`} />)
  }
  bands.forEach((b, i) => {
    marksUnder(b.order)
    const fill = b.gradient === null ? b.fill : `url(#${id}-${b.gradient})`
    drawn.push(<polygon key={i} points={b.points} fill={fill} stroke={fill} strokeWidth={edge} strokeLinejoin="round" />)
  })
  marksUnder(Infinity)
  return (
    <svg viewBox={`${m(cx - w / 2)} ${m(-top - 0.015)} ${m(w)} ${m(h)}`} width={width} height={Math.round((width * h) / w)} role="img" aria-label={label} data-face={title.toLowerCase()} className={`h-auto max-w-full ${STAGE}`}>
      <defs>
        {hairGradients(id, gradients)}
        {marks.map((mark, i) => (mark.kind === 'ellipse' && mark.stops ? (
          <radialGradient key={i} id={`${id}-soft-${i}`}>
            {mark.stops.map(([at, opacity], k) => <stop key={k} offset={at} stopColor={mark.fill} stopOpacity={opacity} />)}
          </radialGradient>
        ) : mark.kind === 'path' && mark.glow ? (
          <radialGradient key={i} id={`${id}-soft-${i}`} gradientUnits="userSpaceOnUse" cx="0" cy="0" r="1" gradientTransform={`translate(${mark.glow.cx} ${mark.glow.cy}) rotate(${mark.glow.turn}) scale(${mark.glow.rx} ${mark.glow.ry})`}>
            {mark.glow.stops.map(([at, colour], k) => <stop key={k} offset={at} stopColor={colour} />)}
          </radialGradient>
        ) : null))}
      </defs>
      <g transform={mirrored ? 'scale(-1 1)' : undefined}>{drawn}</g>
    </svg>
  )
}

/** The face as the city will draw it: from the front and from the person's left, the face sliders and the hair style applied. */
function Face({ look, t }: { look: Look; t: Theme }) {
  const paint = silhouettePaint(look)
  const views = useMemo(() => ({ front: frontOf(look), side: profileOf(look), words: describeFace(look), sideWords: describeProfile(look) }), [look])
  return (
    <div className="flex items-end gap-3" data-row="face">
      <div className="flex min-w-0 flex-col items-center gap-1">
        <FaceView view={views.front} paint={paint} title="Face" label={`Face, from the front. ${views.words}`} width={148} />
        <span className={`text-[11px] font-semibold tracking-wider uppercase ${t.muted}`}>Face</span>
      </div>
      <div className="flex min-w-0 flex-col items-center gap-1">
        <FaceView view={views.side} paint={paint} title="Profile" label={`Profile, from the left. ${views.sideWords}`} width={148} />
        <span className={`text-[11px] font-semibold tracking-wider uppercase ${t.muted}`}>Profile</span>
      </div>
    </div>
  )
}

/**
 * A row of options, one of them worn. It is one stop for Tab, at the option worn (or the one the keyboard stands on);
 * the arrow keys, Home and End go between its options, and Enter or Space wears the one they stand on (cardNav.ts).
 */
function Options({ label, className, children }: { label: string; className: string; children: ReactNode }) {
  const row = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => { settleRow(row.current) })
  return (
    <div
      ref={row}
      role="radiogroup"
      aria-label={label}
      className={className}
      onFocus={() => settleRow(row.current)}
      onBlur={(e) => { if (!row.current?.contains(e.relatedTarget)) settleRow(row.current, null) }}
      onKeyDown={(e) => { if (rowKey(row.current, e)) { e.preventDefault(); e.stopPropagation() } }}
    >
      {children}
    </div>
  )
}

/** What the head's picture shows, and what shows only on the street. */
const HEAD_CAPTION = 'The head\'s own rings, up close: the hair and its second colour, the eyes, the makeup, the marks and the studs are as the city paints them. The profile is their left, with the studs on that side; the makeup and the marks are on the face alone. Hair below the chin shows on the body. Eyes left as hashed keep the street\'s own colour. What the age and the undertone do to the skin, vitiligo, freckles, the hair\'s texture, a kippah, the lips\' sheen, facial hair short of a long beard and tattoos show on the street alone.'

/** The least room, in the card's own px, the rows' scroller needs before the preview stays in view over them: a window about 640 px tall. */
const STUCK_ROOM = 340
/** The most of that room the preview may take. */
const STUCK_SHARE = 0.6

/**
 * Whether the preview stays in view while the rows scroll: on a tall enough card, never on a short window, where it
 * would leave no room for the rows. While it does, the scroller keeps its height clear at the top (scroll padding), so a
 * control reached by the keyboard is never brought up underneath it. Read from the scroller's own size, so the page's
 * text size counts too.
 */
function useStuck(): [RefObject<HTMLDivElement | null>, boolean] {
  const ref = useRef<HTMLDivElement>(null)
  const [stuck, setStuck] = useState(false)
  const read = useCallback(() => {
    const el = ref.current, scroller = el?.closest<HTMLElement>('[data-scroller]')
    if (!el || !scroller) return
    const on = scroller.clientHeight >= STUCK_ROOM && el.offsetHeight <= scroller.clientHeight * STUCK_SHARE
    scroller.style.scrollPaddingTop = on ? `${el.offsetHeight + 8}px` : ''
    setStuck(on)
  }, [])
  // With every draw, before the card brings a section's head into view: the body's picture is taller than the head's.
  useLayoutEffect(read)
  useEffect(() => {
    const el = ref.current, scroller = el?.closest<HTMLElement>('[data-scroller]')
    if (!el || !scroller) return
    const watch = typeof ResizeObserver === 'function' ? new ResizeObserver(read) : null
    watch?.observe(scroller)
    watch?.observe(el)
    return () => {
      watch?.disconnect()
      scroller.style.scrollPaddingTop = ''
    }
  }, [read])
  return [ref, stuck]
}

/**
 * The preview: the head or the body, whichever the open section is seen on, and two buttons to see the other. Its
 * caption stands beside it on a wide card; on a narrow one it stands under it and scrolls away with the rows.
 */
function Preview({ look, view, onView, t }: { look: Look; view: PreviewView; onView(view: PreviewView): void; t: Theme }) {
  const [ref, stuck] = useStuck()
  const caption = view === 'head' ? HEAD_CAPTION : bodyCaption(look)
  const button = (of: PreviewView, name: string) => (
    <button type="button" aria-pressed={view === of} onClick={() => onView(of)} className={`rounded-full px-2.5 py-0.5 text-[12px] ${view === of ? t.pillOn : t.pill}`} data-view={of}>{name}</button>
  )
  return (
    <>
      <div ref={ref} className={`-mx-5 mt-3 flex flex-col-reverse gap-2 border-y px-5 py-2 @md:flex-row @md:items-start @md:gap-4 ${t.rule} ${stuck ? 'sticky top-0 z-10 bg-noir-ink' : ''}`} data-preview={view} data-stuck={stuck || undefined}>
        <div className="min-w-0 shrink-0">{view === 'head' ? <Face look={look} t={t} /> : <Silhouette look={look} t={t} />}</div>
        <div className="min-w-0 @md:flex-1">
          <div className="flex gap-1.5" role="group" aria-label="Preview">
            {button('head', 'Head')}
            {button('body', 'Body')}
          </div>
          <p className={`mt-2 hidden text-[11px] leading-snug @md:block ${t.muted}`}>{caption}</p>
        </div>
      </div>
      <p className={`mt-2 text-[11px] leading-snug @md:hidden ${t.muted}`}>{caption}</p>
    </>
  )
}

// --- The tattoos -------------------------------------------------------------------------------------------------

/** A padlock, drawn: the mark of an option a shop sells that is not bought yet (lookLock.ts). */
function LockGlyph() {
  return (
    <svg aria-hidden viewBox="0 0 10 12" className="inline-block h-2.5 w-2.5 shrink-0 align-[-1px]" fill="currentColor" data-lock-glyph>
      <path d="M2.5 5V3.5a2.5 2.5 0 0 1 5 0V5h.5a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1H2a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zm1.2 0h2.6V3.5a1.3 1.3 0 0 0-2.6 0z" />
    </svg>
  )
}

/**
 * Under a row with locked options: the shops that sell them and the lowest price, or, once a locked option is pressed,
 * that line in full (lockWords: the shop, where it stands, the price and the level).
 */
function LockLine({ lines, note, t }: { lines: readonly StoreItem[]; note: Said | null; t: Theme }) {
  if (!lines.length && note === null) return null
  const shops = [...new Set(lines.map((i) => SHOP_INFO[i.shop].name))].join(' and ')
  const low = Math.min(...lines.map((i) => i.price))
  return (
    <p className={`mb-2 ms-[92px] text-[11px] leading-snug ${t.muted}`} role="status" data-lock-line>
      <LockGlyph /> {note ? <span key={note.n}>{note.text}</span> : `Sold at ${shops}${lines.length > 1 ? `, from ${credits(low)}` : `, ${credits(low)}`}: buy it there to wear it here.`}
    </p>
  )
}

/** The zones the wardrobe has a slot for (tattoo.ts TATTOO_ZONES, in zone order: the hands, the neck, the nape, the forearms, the left calf and the right ankle). */
const CARD_ZONES = TATTOO_ZONES.filter((z) => (LOOK_SLOTS as readonly string[]).includes(z.slot)).map((z) => ({ ...z, slot: z.slot as LookSlot }))
/** The slots the Tattoos section shows (the zones and the ink), never as rows of their own. */
const isTattooSlot = (slot: LookSlot): boolean => slot === 'tattooInk' || CARD_ZONES.some((z) => z.slot === slot)
/** A design's name by its id (the zone slot's value; 0 is none). */
const designName = (id: number): string => (id > 0 ? TATTOO_MOTIFS[id - 1].name : 'none')

/**
 * The tattoos, as one section where sixty-five designs on each zone would be four rows of sixty-five pills: which zone
 * (a dot on a zone that holds a design, and what covers it in the city: look.ts tattooCover), the design family (none
 * clears the zone; another family wears its first design at once, as every change on the card is worn), the family's
 * eight designs, and the ink row (`ink`, the slot row the card draws for every swatch slot). The zone chosen is the
 * card's own: it starts on the first zone that holds a design, or the left hand. Every control is a button in a
 * radiogroup, which switch scanning and dwell press like any other.
 */
function TattooSection({ worn, set, ink, lockOf, note, t }: {
  worn: Look; set(slot: LookSlot, value: number): void; ink: ReactNode; lockOf(slot: LookSlot, value: number): StoreItem | null; note(slot: LookSlot, lines: readonly StoreItem[]): ReactNode; t: Theme
}) {
  const [zone, setZone] = useState<LookSlot>(() => CARD_ZONES.find((z) => worn[z.slot] > 0)?.slot ?? 'tattooHand')
  const design = worn[zone]
  const family = design > 0 ? TATTOO_MOTIFS[design - 1].family : null
  const label = `${LABEL} text-[11px] font-semibold tracking-wider uppercase ${t.muted}`
  const pill = (on: boolean) => `rounded-full px-2.5 py-0.5 text-[12px] ${on ? t.pillOn : t.pill}`
  // The family's designs a shop still sells (lookLock.ts): a family opens on its first design that is free or bought.
  const designLocks = family === null ? [] : TATTOO_BY_FAMILY[family].map((id) => (id === design ? null : lockOf(zone, id)))
  const firstOpen = (f: number): number => TATTOO_BY_FAMILY[f].find((id) => lockOf(zone, id) === null) ?? TATTOO_BY_FAMILY[f][0]
  return (
    <div role="group" aria-label="Tattoos" data-row="tattoos">
      <div className="mb-2">
        <p className={`text-[11px] leading-snug ${t.muted}`}>Shown on you in the city and in a shop's mirror. Forearms need rolled sleeves; the calf and the ankle bare or sheer legs.</p>
      </div>
      <div className="mb-2 flex items-start gap-3" data-row="tattoo-zone">
        <div className={label}>Zone</div>
        <Options label="Tattoo zone" className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
          {CARD_ZONES.map((z) => {
            const on = z.slot === zone
            const inked = worn[z.slot] > 0
            const cover = tattooCover(worn, z.slot)
            return (
              <button
                key={z.slot}
                type="button"
                role="radio"
                aria-checked={on}
                aria-label={`${z.label}, ${designName(worn[z.slot])}${cover ? `, ${cover}` : ''}`}
                onClick={() => setZone(z.slot)}
                className={pill(on)}
                data-zone={z.slot}
              >
                {inked && <span aria-hidden className="me-1 inline-block h-1.5 w-1.5 rounded-full bg-current align-middle" data-inked />}
                {z.label}
                {cover && <span className="ms-1 text-[11px] opacity-70" data-hint>· {cover}</span>}
              </button>
            )
          })}
        </Options>
      </div>
      <div className="mb-2 flex items-start gap-3" data-row="tattoo-family">
        <div className={label}>Design family</div>
        <Options label="Design family" className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
          <button type="button" role="radio" aria-checked={family === null} onClick={() => set(zone, 0)} className={pill(family === null)}>none</button>
          {TATTOO_FAMILIES.map((name, f) => (
            <button key={name} type="button" role="radio" aria-checked={family === f} onClick={() => { if (family !== f) set(zone, firstOpen(f)) }} className={pill(family === f)}>
              {name}
            </button>
          ))}
        </Options>
      </div>
      {family !== null && (
        <div className="mb-2 flex items-start gap-3" data-row="tattoo-design">
          <div className={label}>Design</div>
          <Options label="Design" className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
            {TATTOO_BY_FAMILY[family].map((id, k) => {
              const line = designLocks[k]
              return (
                <button key={id} type="button" role="radio" aria-checked={id === design} aria-disabled={line ? true : undefined} title={line ? lockWords(line) : undefined} onClick={() => set(zone, id)} className={`${pill(id === design)}${line ? ` ${t.locked}` : ''}`} data-locked={line ? line.id : undefined}>
                  {line && <><LockGlyph />{' '}</>}{designName(id)}{line && <span className="ms-1">· {credits(line.price)}</span>}
                </button>
              )
            })}
          </Options>
        </div>
      )}
      {note(zone, designLocks.filter((l): l is StoreItem => l !== null))}
      {ink}
    </div>
  )
}

// --- The saved looks ----------------------------------------------------------------------------------------------

/** A kept look's face, small: enough to tell it from the other seven. */
const KeptFace = memo(function KeptFace({ look, name }: { look: Look; name: string }) {
  const view = useMemo(() => frontOf(look), [look])
  return <FaceView view={view} paint={silhouettePaint(look)} title="Kept" label={`${name}. ${describeFace(look)}`} width={44} />
})

/**
 * A kept look's name, as a field: Enter or leaving it renames the look (a press elsewhere lands first: useAfterPress),
 * a refusal is said under it and the old name comes back. `rename` returns why the name cannot be kept, or null.
 */
function KeptName({ name, place, rename, t }: { name: string; place: number; rename(name: string): string | null; t: Theme }) {
  const [draft, setDraft] = useState<string | null>(null)
  const [refused, setRefused] = useState<string | null>(null)
  const afterPress = useAfterPress()
  const commit = () => {
    if (draft === null) return
    if (draft.trim() !== name) setRefused(rename(draft))
    setDraft(null)
  }
  return (
    <>
      <input
        value={draft ?? name}
        onChange={(e) => { setDraft(e.target.value); setRefused(null) }}
        onBlur={() => afterPress(commit)}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commit() } }}
        maxLength={SAVED_NAME_MAX}
        aria-label={`Name of the look in place ${place + 1}`}
        spellCheck={false}
        autoComplete="off"
        className={`w-full min-w-0 px-2 py-0.5 text-[12px] ${t.field}`}
      />
      {refused && <p className={`text-[11px] leading-snug ${t.refused}`} role="alert">{refused}</p>}
    </>
  )
}

/**
 * The eight saved looks (savedLooks.ts), folded away under their count: a kept one with its face, its name and three
 * buttons, an empty place with one. Replace asks once, in its own words, before it writes over a look; Delete does not,
 * since Undo brings it back. A double press is one press (onePress.ts): Save here turns into Wear, Replace and Delete
 * under the finger, and Delete into Save here. Every change goes through `history`, so it can be taken back like any other.
 */
function SavedPlaces({ saved, worn, history, wear, done, t }: {
  saved: SavedLooks; worn: Look; history: LookHistory; wear(kept: SavedLook): void; done(said: string): void; t: Theme
}) {
  const places = useSyncExternalStore(useCallback((fn: () => void) => saved.onChange(fn), [saved]), () => saved.slots(), () => saved.slots())
  const id = useId()
  const [open, setOpen] = useState(false)
  /** The place whose Replace was pressed once: the next press does it. */
  const [asking, setAsking] = useState<number | null>(null)
  // A place's buttons change as it fills or empties: the one that takes the pressed one's place takes the keyboard too.
  // Under a finger or a mouse the list stays where it is; only a key or a pad has it brought into view.
  const grid = useRef<HTMLUListElement>(null)
  const focusNext = useRef<{ readonly slot: number; readonly still: boolean } | null>(null)
  useEffect(() => {
    const next = focusNext.current
    if (next === null) return
    focusNext.current = null
    grid.current?.querySelector<HTMLElement>(`[data-place="${next.slot}"] button`)?.focus({ preventScroll: next.still })
  })
  const upper = (words: string) => `${words[0].toUpperCase()}${words.slice(1)}`
  const why = (e: unknown): string => `${upper(e instanceof Error ? e.message : String(e))}.`
  // Each reads the place as it is now, not as it was drawn: a name left by this very press has just changed (useAfterPress).
  const keep = (slot: number, e: PressEvent) => {
    const was = saved.slots()[slot]
    setAsking(null)
    try { saved.save(worn, undefined, slot) } catch (e) { done(why(e)); return }
    const now = saved.slots()[slot]!
    history.placed(`${was ? 'replace' : 'save'} ${now.name}`, slot, was, now, now.look)
    focusNext.current = was ? null : { slot, still: e.detail > 0 }
    done(was ? `${upper(now.name)} is now the look you see.` : `Kept as ${now.name}. You can change its name.`)
  }
  const replace = (slot: number, e: PressEvent) => {
    if (asking === slot) keep(slot, e)
    else setAsking(slot)
  }
  const wearKept = (slot: number) => {
    setAsking(null)
    const now = saved.slots()[slot]
    if (now) wear(now)
  }
  const drop = (slot: number, e: PressEvent) => {
    setAsking(null)
    const was = saved.remove(slot)
    if (!was) return
    history.placed(`delete ${was.name}`, slot, was, null)
    focusNext.current = { slot, still: e.detail > 0 }
    done(`${upper(was.name)} deleted. Undo brings it back.`)
  }
  const rename = (slot: number, name: string): string | null => {
    const was = saved.slots()[slot]
    try { saved.rename(slot, name) } catch (e) { return why(e) }
    const now = saved.slots()[slot]
    if (was && now && was.name !== now.name) {
      history.placed(`rename ${was.name}`, slot, was, now)
      done(`Renamed to ${now.name}.`)
    }
    return null
  }
  const pill = 'rounded-full px-2 py-0.5 text-[12px]'
  return (
    <div className="mt-3" data-row="saved">
      <button type="button" aria-expanded={open} aria-controls={id} onClick={() => { setOpen(!open); setAsking(null) }} className={`rounded-full px-2.5 py-1 text-[12px] ${t.pill}`} data-action="saved-looks" data-once="saved-looks">
        <Chevron open={open} /> Saved looks ({places.filter((p) => p !== null).length} of {SAVED_LOOK_SLOTS})
      </button>
      <ul ref={grid} id={id} hidden={!open} className={open ? 'mt-2 grid gap-2 @md:grid-cols-2' : undefined}>
        {open && places.map((p, slot) => {
          const once = `place-${slot}`
          if (!p) {
            return (
              <li key={slot} className={`flex min-w-0 items-center justify-between gap-2 rounded-noir-control border border-dashed p-2 ${t.rule}`} data-place={slot}>
                <span className={`text-[11px] ${t.muted}`}>Place {slot + 1}, empty</span>
                <button type="button" onClick={(e) => keep(slot, e)} aria-label={`Save here, in place ${slot + 1}`} className={`${pill} ${t.pill}`} data-action="save-here" data-once={once}>Save here</button>
              </li>
            )
          }
          const on = sameLook(p.look, worn)
          const state = on ? 'worn' : history.mark !== null && sameLook(p.look, history.mark) ? 'changed' : null
          return (
            <li key={slot} className={`flex min-w-0 items-center gap-2 rounded-noir-control border p-2 ${t.rule}`} data-place={slot}>
              <div className="flex w-12 shrink-0 flex-col items-center gap-0.5">
                <KeptFace look={p.look} name={p.name} />
                {/* Worn now, or the look has moved on since it was worn or saved here. */}
                <span className={`min-h-4 text-[11px] ${t.muted}`} data-kept-state={state ?? undefined}>{state}</span>
              </div>
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                <KeptName name={p.name} place={slot} rename={(name) => rename(slot, name)} t={t} />
                <div className="flex flex-wrap gap-1">
                  <button type="button" aria-pressed={on} aria-label={`Wear ${p.name}`} onClick={() => wearKept(slot)} className={`${pill} ${on ? t.pillOn : t.pill}`} data-action="wear-kept" data-once={once}>Wear</button>
                  <button
                    type="button"
                    aria-label={asking === slot ? `Replace? Press again to put the look you see in place of ${p.name}` : `Replace ${p.name} with the look you see`}
                    onClick={(e) => replace(slot, e)}
                    onBlur={() => setAsking(null)}
                    onPointerLeave={(e) => { if (e.pointerType === 'mouse') setAsking(null) }}
                    className={`${pill} ${t.pill}`}
                    data-action="replace-kept"
                    data-once={once}
                  >
                    {asking === slot ? 'Replace?' : 'Replace'}
                  </button>
                  <button type="button" aria-label={`Delete ${p.name}`} onClick={(e) => drop(slot, e)} className={`${pill} ${t.pill}`} data-action="delete-kept" data-once={once}>Delete</button>
                </div>
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

/** The mark of something that opens and closes: it points down while open. */
function Chevron({ open }: { open: boolean }) {
  return (
    <svg aria-hidden viewBox="0 0 10 10" className="inline-block h-2.5 w-2.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d={open ? 'M2 3.5 5 6.5 8 3.5' : 'M3.5 2 6.5 5 3.5 8'} />
    </svg>
  )
}

/** Whether what has the keyboard is a field one types in: it has an undo of its own. */
const typesText = (el: Element | null): boolean =>
  el instanceof HTMLElement && (el.isContentEditable || el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && el.type !== 'range'))

/**
 * The wardrobe itself: the presets with undo and redo, the saved looks, the preview, the slot rows in their sections and
 * the code row, over one look; every change goes out through `onChange`, and into the history of who is dressed. With
 * `owns` (the player's own look), an option a shop sells and nobody bought is locked (lookLock.ts heldBy): it shows a
 * padlock and its price, the row says which shop sells it, and pressing it says the line in full instead of wearing it.
 * What the look wore when the card opened (`kept`) stays on, and its option chosen, until it is taken off and the card
 * closed. A preset, Randomise, Reset, a pasted code, a saved look, a shuffle, and a step undone or redone are worn with
 * what the shops still hold put back (fitLook), and the card says what was held. `look` is null for an agent the city
 * dresses: the card then shows what it gives them (`seed`'s), and the first step taken back leaves them to it again.
 */
function LookEditor({ look, seed, onChange, owns = null, t }: { look: Worn; seed: number; onChange(look: Worn): void; owns?: Owns | null; t: Theme }) {
  const bare = useMemo(() => lookFromSeed(seed), [seed])
  const worn = look ?? bare
  const body = worn.body as LookBody
  const { who, saved, hands } = useContext(Dressing)
  const history = MEMORY.histories.of(who)
  const ids = useId()
  // The history is no state of React's: a step that leaves the look as it is (a saved look renamed) redraws the card itself.
  const [, setSteps] = useState(0)
  /** The open section (null once it is folded), and the preview: the section's own until the person asks for the other. */
  const [open, setOpen] = useState<string | null>(MEMORY.section)
  const [view, setView] = useState<PreviewView>(viewOf(MEMORY.section))
  /** What the card last said it did, and where it says it: under the presets ('strip'), or by a section's Shuffle. */
  const [lastSaid, setSaid] = useState<Said | null>(null)
  const sayings = useRef(0)
  const saying = (at: string, text: string, of: Worn = look): Said => ({ at, text, n: ++sayings.current, of })
  /** What was said, while the look it was said of is still worn: "Hair shuffled: ..." ends with that hair. */
  const standing = (s: Said | null): Said | null => (s !== null && sameWorn(s.of, look) ? s : null)
  const said = standing(lastSaid)
  /** A code being typed to wear, and why the last one was refused. */
  const [code, setCode] = useState('')
  const [refused, setRefused] = useState(false)
  /** The code last copied to the clipboard: "Copied" shows while the look is still that one. */
  const [copied, setCopied] = useState('')
  /** The look the card opened on: what it wears stays on although a shop sells it (the card remounts as it opens). */
  const [kept] = useState(worn)
  /** What the card last said about a lock, and under which row ('held' for a bundle, under the presets). */
  const [lastNote, setNote] = useState<Said | null>(null)
  const note = standing(lastNote)
  /** The line that would hold `next` (a shop sells what it adds and nobody bought it), or null; never without `owns`. */
  const lockOf = (next: Look | null): StoreItem | null => (owns && next ? heldBy(next, kept, owns) : null)
  /** One choice (an option, a garment, a build, a face shape): worn, or refused with the lock's words under `row`. */
  const choose = (next: Look | null, row: string) => {
    if (!next) return
    const line = lockOf(next)
    if (line) { setNote(saying(row, `${lockWords(line)}.`)); return }
    setNote(null)
    setSaid(null)
    history.wore(stepWords(row, next), look, next, { bare, slider: (LOOK_SLOTS as readonly string[]).includes(row) && isSlider(row as LookSlot) ? (row as LookSlot) : null, at: pressedAt() })
    onChange(next)
  }
  /** A look worn with what the shops still hold put back, and said; returns what was worn and what was held. */
  const fitted = (next: Worn): { look: Worn; held: readonly StoreItem[] } => {
    const fit: { look: Worn; held: readonly StoreItem[] } = owns && next ? fitLook(next, worn, kept, owns) : { look: next, held: [] }
    setSaid(null)
    setNote(fit.held.length ? saying('held', `Worn without what the shops still hold: ${heldWords(fit.held)}.`, fit.look) : null)
    if (!sameWorn(fit.look, look)) onChange(fit.look)
    return fit
  }
  /** A whole look (a preset, Randomise, Reset, a code, a saved one, a shuffle): fitted, and one step to undo. */
  const wearAll = (next: Look, words = wholeLookWords(next, seed), mark = history.mark) => {
    const fit = fitted(next)
    history.wore(words, look, fit.look, { bare, mark })
    return fit
  }
  /**
   * Takes the last step back, or does it again: a look through the same lock and only where nothing else changed it
   * since (reworn), a saved place only if nothing else was put there since. One that can change nothing says so.
   */
  const go = (way: 'undo' | 'redo') => {
    const back = way === 'undo'
    /** Why nothing could go back, or null; and what is worn then. */
    let not: string | null = null
    let now = look
    const step = history[way]((s) => {
      if (s.kind === 'look') {
        const fit = fitted(reworn(way, s, look, bare))
        now = fit.look
        if (sameWorn(now, look)) not = fit.held.length ? `The shops still hold: ${heldWords(fit.held)}.` : 'The look has changed since.'
        return not === null ? asItWent(way, s, look, now) : null
      }
      if (!saved) not = 'The saved looks are not here.'
      else not = back ? putPlace(saved, s.slot, s.after, s.before) : putPlace(saved, s.slot, s.before, s.after)
      return not === null ? s : null
    })
    if (!step) return
    // What the shops hold is said once, with the step.
    if (not !== null) setNote(null)
    setSaid(saying('strip', not === null ? `${back ? 'Undone' : 'Redone'}: ${step.label}.` : `Not ${back ? 'undone' : 'redone'}: ${step.label}. ${not}`, now))
    setSteps((n) => n + 1)
  }
  // Ctrl+Z and its kin while the card has the keyboard, or nothing has (the control that had it may have gone with the
  // step before); captured, so the game never sees them. A text field keeps its own undo.
  const goRef = useRef(go)
  useEffect(() => { goRef.current = go })
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const way = historyKey(e)
      const at = document.activeElement
      if (way === null || typesText(at) || (at !== null && at !== document.body && !at.closest('[data-customizer]'))) return
      e.preventDefault()
      e.stopPropagation()
      goRef.current(way)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [])
  /** One section drawn again: worn as any whole look is, and what it did said beside the button. */
  const shuffle = (section: LookSection) => {
    const next = owns ? shuffleLocked(worn, section.name, randomSeed(), kept, owns) : shuffleSection(worn, section.name, randomSeed())
    if (!next) return
    const fit = wearAll(next, `shuffle ${section.name}`)
    // Said here, where the person is looking, not under the presets.
    setNote(null)
    const wearing = fit.look ?? bare
    const did = sameLook(wearing, worn) ? `Nothing changed in the ${section.name}.` : shuffleWords(wearing, section.name)
    setSaid(saying(section.name, fit.held.length ? `${did} The shops still hold: ${heldWords(fit.held)}.` : did, fit.look))
  }
  // Opening a section folds the one before it, which may have stood above, and its rows may open past the foot of the
  // card: its head is brought into view, then as much of it as there is room for.
  const opened = useRef<string | null>(null)
  /** The section was opened with a pad's shoulder: its head takes the focus, which may have gone with the rows before. */
  const byPad = useRef(false)
  useLayoutEffect(() => {
    const section = opened.current === null ? null : document.getElementById(`${ids}-${opened.current}-head`)?.closest('section')
    section?.firstElementChild?.scrollIntoView({ block: 'nearest' })
    section?.scrollIntoView({ block: 'nearest' })
    const head = byPad.current ? section?.querySelector<HTMLElement>('[data-section-head]') : null
    if (head) standOn(head)
    opened.current = null
    byPad.current = false
  }, [open, ids])
  const unfold = (name: string) => {
    setSaid(null)
    if (open === name) { setOpen(null); return }
    rememberSection(name)
    opened.current = name
    setOpen(name)
    setView(viewOf(name))
  }
  // What the pad's west button and shoulders do, for as long as this editor is the open tab's.
  useImperativeHandle(hands, () => ({
    undo: () => go('undo'),
    section: (by) => {
      const at = LOOK_SECTIONS.findIndex((s) => s.name === open)
      byPad.current = true
      unfold(LOOK_SECTIONS[at < 0 ? (by > 0 ? 0 : LOOK_SECTIONS.length - 1) : (at + by + LOOK_SECTIONS.length) % LOOK_SECTIONS.length].name)
    },
  }))
  const set = (slot: LookSlot, value: number) => choose(withLookSlot(worn, slot, value), slot)
  /** The lock line under row `row`: the shops of its locked options, or what the card said there last. */
  const lockLine = (row: string, lines: readonly StoreItem[]) => <LockLine lines={lines} note={note?.at === row ? note : null} t={t} />
  const wearCode = (e: FormEvent) => {
    e.preventDefault()
    const parsed = parseLookCode(code)
    if (!parsed) { setRefused(true); return }
    setRefused(false)
    setCode('')
    wearAll(parsed)
  }
  /** A slot's row of options: a colour as a swatch, a named option as a pill; a locked one with its padlock. */
  const optionRow = (slot: LookSlot) => {
    const options = lookOptions(body, slot, worn.layer)
    const names = optionNames(body, slot, worn.layer)
    const current = worn[slot]
    const locks = options.map((_, i) => (i === current ? null : lockOf(withLookSlot(worn, slot, i))))
    const covered = coverWords(worn, slot)
    // Swatches keep 8px between them (they are smaller than a pill); a row of nothing else has a label as tall as one.
    const swatches = options.some((o) => o.hex !== null)
    const swatchesOnly = options.every((o) => o.hex !== null)
    return (
      <Fragment key={slot}>
        <div className="mb-2 flex items-start gap-3" data-slot={slot}>
          <div className={`${swatches ? (swatchesOnly ? LABEL_SWATCH : LABEL_NAMED) : LABEL} text-[11px] font-semibold tracking-wider uppercase ${t.muted}`}>
            {slotLabel(slot, body, worn.layer)}
            {options[current].hex !== null && <span className="font-normal tracking-normal normal-case" data-chosen>{names[current]}</span>}
          </div>
          <Options label={slotLabel(slot, body, worn.layer)} className={`flex min-w-0 flex-1 flex-wrap items-center ${swatches ? 'gap-2' : 'gap-1.5'}`}>
            {options.map((o, i) => {
              const on = i === current
              const line = locks[i]
              // A colour is a swatch; a named option is a pill (the matching trousers' carries the jacket's cloth, the matching trim's the outer layer's).
              const hex = o.hex ?? ((slot === 'bottom' || slot === 'trim') && o.name === 'matching' ? matchingSwatch(worn, slot) : null)
              if (o.hex !== null) {
                return (
                  <button
                    key={i}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    aria-label={line ? `${names[i]}, locked: ${lockWords(line)}` : names[i]}
                    aria-disabled={line ? true : undefined}
                    title={line ? `${names[i]}: ${lockWords(line)}` : names[i]}
                    onClick={() => set(slot, i)}
                    style={{ backgroundColor: hex6(o.hex) }}
                    className={`${SWATCH}${line ? ' border-dashed' : ''}${on ? ` ring-2 ring-offset-2 ${t.ring}` : ''}`}
                    data-locked={line ? line.id : undefined}
                  >
                    {line && <span className="flex h-full w-full items-center justify-center bg-black/45 text-white"><LockGlyph /></span>}
                  </button>
                )
              }
              return (
                <button
                  key={i}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  aria-disabled={line ? true : undefined}
                  title={line ? lockWords(line) : undefined}
                  onClick={() => set(slot, i)}
                  className={`rounded-full px-2.5 py-0.5 text-[12px] capitalize ${on ? t.pillOn : t.pill}${line ? ` ${t.locked}` : ''}`}
                  data-locked={line ? line.id : undefined}
                >
                  {line && <><LockGlyph />{' '}</>}
                  {hex !== null && (
                    <span aria-hidden className="me-1 inline-block h-2.5 w-2.5 rounded-full border border-noir-control-edge align-middle" style={{ backgroundColor: hex6(hex) }} />
                  )}
                  {o.name}
                  {line && <span className="ms-1 normal-case">· {credits(line.price)}</span>}
                </button>
              )
            })}
          </Options>
        </div>
        {lockLine(slot, locks.filter((l): l is StoreItem => l !== null))}
        {covered && <p className={`ms-[92px] mb-2 text-[11px] leading-snug ${t.muted}`} data-hint="covered">{covered}</p>}
        {slot === 'highlight' && view === 'head' && endsBelowHead(worn) && <p className={`ms-[92px] mb-2 text-[11px] leading-snug ${t.muted}`} data-hint="below">These ends hang below the head's picture. Body shows them.</p>}
      </Fragment>
    )
  }
  /** One slot's row, or none where the look would not show it (lookRows.ts rowShown), with the named rows that head it. */
  const slotRow = (slot: LookSlot) => {
    if (!rowShown(worn, slot)) return null
    // The tattoos are one section, headed where the first zone's row would be: the zones and the ink have no rows of their own.
    if (slot === 'tattooHand') return <TattooSection key={slot} worn={worn} set={set} ink={rowShown(worn, 'tattooInk') && optionRow('tattooInk')} lockOf={(zone, id) => lockOf(withLookSlot(worn, zone, id))} note={lockLine} t={t} />
    if (isTattooSlot(slot)) return null
    const options = lookOptions(body, slot, worn.layer)
    const current = worn[slot]
    if (isSlider(slot)) {
      // A body or face slider, or the age: a range over its steps, the height read in metres.
      const shown = slot === 'height' ? options[current].name : `${current + 1}/${options.length}`
      const row = (
        <div className="mb-2 flex items-center gap-3" data-slot={slot}>
          <div className={`w-20 shrink-0 text-[11px] font-semibold tracking-wider uppercase ${t.muted}`}>{slotLabel(slot, body, worn.layer)}</div>
          <input
            type="range"
            min={0}
            max={options.length - 1}
            step={1}
            value={current}
            onChange={(e) => set(slot, Number(e.target.value))}
            aria-label={slotLabel(slot, body, worn.layer)}
            aria-valuetext={options[current].name}
            className={`min-h-[var(--noir-hit)] min-w-0 flex-1 accent-noir-crimson ${FOCUS}`}
          />
          <span className={`w-14 shrink-0 text-end font-noir-mono text-[12px] ${t.muted}`} data-slider-value>{shown}</span>
        </div>
      )
      // The builds head the body sliders (each sets the frame's four; any moved after is the person's own).
      if (slot === 'height') {
        const on = buildOf(worn)
        return (
          <Fragment key={slot}>
            <div className="mb-2 flex items-start gap-3" data-row="build">
              <div className={`${LABEL} text-[11px] font-semibold tracking-wider uppercase ${t.muted}`}>Build</div>
              <Options label="Build" className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                {LOOK_BUILDS.map((b) => (
                  <button
                    key={b.name}
                    type="button"
                    role="radio"
                    aria-checked={on?.name === b.name}
                    onClick={() => choose(withBuild(worn, b.name), 'build')}
                    className={`rounded-full px-2.5 py-0.5 text-[12px] capitalize ${on?.name === b.name ? t.pillOn : t.pill}`}
                  >
                    {b.name}
                  </button>
                ))}
              </Options>
            </div>
            {row}
          </Fragment>
        )
      }
      // The face shapes head the face sliders (each sets the head and the seven sliders).
      if (slot === 'brow') {
        const shape = faceShapeNameOf(worn)
        return (
          <Fragment key={slot}>
            <div className="mb-2 flex items-start gap-3" data-row="face-shape">
              <div className={`${LABEL} text-[11px] font-semibold tracking-wider uppercase ${t.muted}`}>Face shape</div>
              <Options label="Face shape" className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                {LOOK_FACE_SHAPES.map((f) => (
                  <button
                    key={f.name}
                    type="button"
                    role="radio"
                    aria-checked={shape?.name === f.name}
                    onClick={() => choose(withFaceShape(worn, f.name), 'face-shape')}
                    className={`rounded-full px-2.5 py-0.5 text-[12px] capitalize ${shape?.name === f.name ? t.pillOn : t.pill}`}
                  >
                    {f.name}
                  </button>
                ))}
              </Options>
            </div>
            {row}
          </Fragment>
        )
      }
      return <Fragment key={slot}>{row}</Fragment>
    }
    const pills = optionRow(slot)
    // The garments head the outer layer's rows (each sets the layer, its cut and its weave; the colours stay the look's).
    if (slot === 'layer') {
      const wearing = garmentOf(worn)
      // A coat among them is the tailor's until an overcoat in that colour is bought (lookLock.ts).
      const garments = LOOK_GARMENTS.map((g) => {
        const next = withGarment(worn, g.name)
        return { g, next, line: wearing?.name === g.name ? null : lockOf(next) }
      })
      return (
        <Fragment key={slot}>
          <div className="mb-2 flex items-start gap-3" data-row="garment">
            <div className={`${LABEL} text-[11px] font-semibold tracking-wider uppercase ${t.muted}`}>Garment</div>
            <Options label="Garment" className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
              {garments.map(({ g, next, line }) => (
                <button
                  key={g.name}
                  type="button"
                  role="radio"
                  aria-checked={wearing?.name === g.name}
                  aria-disabled={line ? true : undefined}
                  title={line ? lockWords(line) : undefined}
                  onClick={() => choose(next, 'garment')}
                  className={`rounded-full px-2.5 py-0.5 text-[12px] ${wearing?.name === g.name ? t.pillOn : t.pill}${line ? ` ${t.locked}` : ''}`}
                  data-locked={line ? line.id : undefined}
                >
                  {line && <><LockGlyph />{' '}</>}{g.name}{line && <span className="ms-1">· {credits(line.price)}</span>}
                </button>
              ))}
            </Options>
          </div>
          {lockLine('garment', garments.flatMap(({ line }) => (line ? [line] : [])))}
          {pills}
        </Fragment>
      )
    }
    // The lower garments head the lower cut's rows, the ones the body wears (a skirt for the skirt suit, trousers
    // for the rest): each sets the cut and, where it names one, the weave.
    if (slot === 'bottomCut') {
      const wearing = lowerGarmentOf(worn)
      return (
        <Fragment key={slot}>
          <div className="mb-2 flex items-start gap-3" data-row="lowerGarment">
            <div className={`${LABEL} text-[11px] font-semibold tracking-wider uppercase ${t.muted}`}>{worn.body === 3 ? 'Skirts' : 'Trousers'}</div>
            <Options label={worn.body === 3 ? 'Skirts' : 'Trousers'} className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
              {LOOK_LOWER_GARMENTS.filter((g) => lowerGarmentFits(worn, g)).map((g) => (
                <button
                  key={g.name}
                  type="button"
                  role="radio"
                  aria-checked={wearing?.name === g.name}
                  onClick={() => choose(withGarment(worn, g.name), 'lowerGarment')}
                  className={`rounded-full px-2.5 py-0.5 text-[12px] ${wearing?.name === g.name ? t.pillOn : t.pill}`}
                >
                  {g.name}
                </button>
              ))}
            </Options>
          </div>
          {pills}
        </Fragment>
      )
    }
    return pills
  }
  const code6 = formatLookCode(worn)
  /** What the look wears that a shop sells and nobody bought: kept on from before (lookLock.ts wornFromShops). */
  const keptOn = owns ? wornFromShops(worn, owns) : []
  const copy = () => {
    try {
      void navigator.clipboard.writeText(code6).then(() => setCopied(code6), () => setCopied(''))
    } catch {
      setCopied('')
    }
  }
  return (
    <>
      <div className="mt-3 flex flex-wrap gap-1.5" data-row="presets">
        {LOOK_PRESETS.map((p) => (
          <button
            key={p.name}
            type="button"
            onClick={() => wearAll(p.look)}
            aria-pressed={formatLookCode(p.look) === code6}
            className={`rounded-full px-2.5 py-1 text-[12px] capitalize ${formatLookCode(p.look) === code6 ? t.pillOn : t.pill}`}
          >
            {p.name}
          </button>
        ))}
        <button type="button" onClick={() => wearAll(lookFromSeed(randomSeed()))} className={`rounded-full px-2.5 py-1 text-[12px] ${t.pill}`} data-action="randomise">
          Randomise
        </button>
        <button type="button" onClick={() => wearAll(lookFromSeed(seed))} className={`rounded-full px-2.5 py-1 text-[12px] ${t.pill}`} data-action="reset">
          Reset
        </button>
        {/* Off, they stay in the keyboard's path (aria-disabled): the last undo would otherwise drop it. */}
        {(['undo', 'redo'] as const).map((way) => {
          const label = way === 'undo' ? history.undoLabel : history.redoLabel
          const name = way === 'undo' ? 'Undo' : 'Redo'
          const words = label === null ? `${name}: nothing to ${way}` : `${name}: ${label}`
          return (
            <button key={way} type="button" onClick={() => go(way)} aria-disabled={label === null || undefined} aria-label={words} title={words} className={`rounded-full px-2.5 py-1 text-[12px] ${t.pill}`} data-action={way}>
              {name}
            </button>
          )
        })}
      </div>
      {/* A line's room is always kept for it, or what it says would move everything below it under the finger. */}
      <p role="status" className={`mt-2 min-h-4 text-[11px] leading-snug ${t.muted}`} data-said="strip">{said?.at === 'strip' && <span key={said.n}>{said.text}</span>}</p>
      {owns && (note?.at === 'held' || keptOn.length > 0) && (
        <p className={`mt-2 text-[11px] leading-snug ${t.muted}`} role="status" data-lock-line="held">
          <LockGlyph /> {note?.at === 'held' ? <span key={note.n}>{note.text}</span> : `Kept on from before: ${keptOn.join(', ')}. A shop sells ${keptOn.length > 1 ? 'them: take one off' : 'it: take it off'} and close the card, and it waits there until bought.`}
        </p>
      )}

      {saved && (
        <SavedPlaces
          saved={saved}
          worn={worn}
          history={history}
          wear={(p) => { wearAll(p.look, `wear ${p.name}`, p.look) }}
          done={(text) => { setNote(null); setSaid(saying('strip', text)); setSteps((n) => n + 1) }}
          t={t}
        />
      )}

      <Preview look={worn} view={view} onView={setView} t={t} />

      <div className={`mt-2 border-t @md:mt-0 @md:border-t-0 ${t.rule}`} data-row="sections">
        {LOOK_SECTIONS.map((section) => {
          const shown = open === section.name
          const panel = `${ids}-${section.name}`
          return (
            <section key={section.name} className={`border-b ${t.rule}`} data-section={section.name}>
              <div className="flex flex-wrap items-center gap-x-3 py-1">
                <h3 id={`${panel}-head`} className="min-w-0 flex-1 basis-32">
                  <button type="button" aria-expanded={shown} aria-controls={panel} onClick={() => unfold(section.name)} className={`flex min-h-[var(--noir-hit)] w-full items-center gap-2 rounded-noir-control text-start ${FOCUS}`} data-section-head={section.name} data-once={`section-${section.name}`}>
                    <Chevron open={shown} />
                    <span className="shrink-0 text-[13px] font-semibold capitalize">{section.name}</span>
                    {!shown && <span className={`min-w-0 flex-1 text-[11px] leading-snug ${t.muted}`} data-section-hint>{sectionHint(worn, section.name)}</span>}
                  </button>
                </h3>
                {shown && section.shuffle && (
                  <button type="button" onClick={() => shuffle(section)} className={`rounded-full px-2.5 py-0.5 text-[12px] ${t.pill}`} data-action="shuffle" data-once={`shuffle-${section.name}`}>Shuffle {section.name}</button>
                )}
              </div>
              <div id={panel} hidden={!shown}>
                {shown && (
                  <div className="pt-1 pb-2">
                    {section.shuffle
                      ? <p role="status" className={`text-[11px] leading-snug ${said?.at === section.name ? 'mb-2' : ''} ${t.muted}`} data-said={section.name}>{said?.at === section.name && <span key={said.n}>{said.text}</span>}</p>
                      : <p className={`mb-2 text-[11px] leading-snug ${t.muted}`} data-hint="own">The {section.name} is yours to choose, so nothing here is shuffled.</p>}
                    {section.slots.map(slotRow)}
                  </div>
                )}
              </div>
            </section>
          )
        })}
      </div>

      <div className={`mt-2 border-t pt-3 ${t.rule}`} data-row="code">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`text-[11px] font-semibold tracking-wider uppercase ${t.muted}`}>Code</span>
          <code className="break-all rounded-noir-control border border-noir-control-edge bg-noir-control px-2 py-0.5 font-noir-mono text-[12px]" data-look-code>{code6}</code>
          <button type="button" onClick={copy} className={`rounded-full px-2.5 py-0.5 text-[12px] ${t.pill}`}>{copied === code6 ? 'Copied' : 'Copy'}</button>
          <form onSubmit={wearCode} className="flex max-w-full min-w-0 items-center gap-1.5">
            <input
              value={code}
              onChange={(e) => { setCode(e.target.value); setRefused(false) }}
              placeholder="Paste a code"
              aria-label="A look code to wear"
              aria-invalid={refused || undefined}
              spellCheck={false}
              autoComplete="off"
              className={`w-56 min-w-0 px-2 py-0.5 font-noir-mono text-[12px] ${t.field}`}
            />
            <button type="submit" className={`rounded-full px-2.5 py-0.5 text-[12px] ${t.pill}`}>Wear</button>
          </form>
        </div>
        {refused && <p className={`mt-1 text-[11px] ${t.refused}`} role="alert">That is not a look code from this wardrobe.</p>}
      </div>
    </>
  )
}

/** One agent's tab: who they are, how they sound, and their look over the same wardrobe. */
function AgentEditor({ id, roster, onAgentLook, onHear, onForget, t }: { id: AgentIdentity; roster: Roster; onAgentLook?(name: string, look: Look | null): void; onHear?(voice: string, line: string): void; onForget(): void; t: Theme }) {
  const [role, setRole] = useState(id.role)
  const [voiceText, setVoiceText] = useState(voiceProfile(id.voice) ? '' : id.voice)
  const [refused, setRefused] = useState<string | null>(null)
  const seed = id.agent ?? seedFromName(id.name)
  const afterPress = useAfterPress()
  const change = (field: 'pronouns' | 'role' | 'voice', value: string) => {
    try { roster.set(id.name, field, value); setRefused(null) } catch (e) { setRefused(e instanceof Error ? e.message : String(e)) }
  }
  const wear = (look: Look | null) => {
    try {
      if (onAgentLook) onAgentLook(id.name, look)
      else roster.set(id.name, 'look', look)
      setRefused(null)
    } catch (e) { setRefused(e instanceof Error ? e.message : String(e)) }
  }
  const label = `text-[11px] font-semibold tracking-wider uppercase ${t.muted}`
  return (
    <div data-agent={id.name}>
      <p className={`mt-2 text-[12px] ${t.muted}`} data-agent-hired={id.agent ?? ''}>
        {id.agent === null
          ? <>Not hired yet. In the console (~): <code className="font-noir-mono">agent hire {id.name} &lt;skill&gt;</code> asks someone nearby over as {id.name}.</>
          : <>Hired as pedestrian {id.agent}: they answer <code className="font-noir-mono">ask</code> and <code className="font-noir-mono">say</code> as {id.name}.</>}
      </p>
      <div className="mt-3 flex items-start gap-3">
        <div className={`${LABEL} ${label}`}>Pronouns</div>
        <Options label="Pronouns" className="flex min-w-0 flex-1 flex-wrap gap-1.5">
          {PRONOUNS.map((p) => (
            <button key={p} type="button" role="radio" aria-checked={id.pronouns === p} onClick={() => change('pronouns', p)} className={`rounded-full px-2.5 py-0.5 text-[12px] ${id.pronouns === p ? t.pillOn : t.pill}`}>{p}</button>
          ))}
        </Options>
      </div>
      <div className="mt-2 flex items-start gap-3">
        <div className={`${LABEL} ${label}`}>Role</div>
        <input
          value={role}
          onChange={(e) => setRole(e.target.value)}
          onBlur={() => afterPress(() => { if (role.trim() !== id.role) change('role', role) })}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); change('role', role) } }}
          maxLength={48}
          placeholder="What they are for, in your words"
          aria-label="Role"
          autoComplete="off"
          className={`min-w-0 flex-1 px-2 py-0.5 text-[12px] ${t.field}`}
        />
      </div>
      <div className="mt-2 flex items-start gap-3">
        <div className={`${LABEL} ${label}`}>Voice</div>
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <Options label="Voice profile" className="flex flex-wrap gap-1.5">
            {VOICE_PROFILES.map((p) => (
              <button key={p.name} type="button" role="radio" aria-checked={id.voice === p.name} title={p.blurb} onClick={() => change('voice', p.name)} className={`rounded-full px-2.5 py-0.5 text-[12px] capitalize ${id.voice === p.name ? t.pillOn : t.pill}`}>{p.name}</button>
            ))}
          </Options>
          <form onSubmit={(e) => { e.preventDefault(); if (voiceText.trim()) change('voice', voiceText) }} className="flex items-center gap-1.5">
            <input
              value={voiceText}
              onChange={(e) => setVoiceText(e.target.value)}
              placeholder="Or a voice your speech provider lists"
              aria-label="A provider voice"
              spellCheck={false}
              autoComplete="off"
              className={`w-56 max-w-full px-2 py-0.5 text-[12px] ${t.field}`}
            />
            <button type="submit" className={`rounded-full px-2.5 py-0.5 text-[12px] ${t.pill}`}>Use</button>
            {onHear && (
              <button type="button" onClick={() => onHear(id.voice, `Hi, I’m ${id.name}.${id.role ? ` ${id.role[0].toUpperCase()}${id.role.slice(1)}, at your service.` : ''}`)} className={`rounded-full px-2.5 py-0.5 text-[12px] ${t.pill}`} data-action="agent-hear" title="Hear this voice (the city's sound must be on)">Hear</button>
            )}
          </form>
        </div>
      </div>
      {refused && <p className={`mt-2 text-[11px] ${t.refused}`} role="alert">{refused}</p>}
      <div className={`mt-3 flex flex-wrap items-center gap-2 border-t pt-3 ${t.rule}`}>
        <span className={label}>Look</span>
        <button type="button" onClick={() => { MEMORY.histories.of(Histories.agent(id.name)).wore('as the city dresses them', id.look, null, { bare: lookFromSeed(seed) }); wear(null) }} aria-pressed={id.look === null} className={`rounded-full px-2.5 py-0.5 text-[12px] ${id.look === null ? t.pillOn : t.pill}`} data-action="agent-hash">As the city dresses them</button>
        <button type="button" onClick={onForget} className={`ms-auto rounded-full px-2.5 py-0.5 text-[12px] ${t.pill}`} data-action="agent-forget" data-once="agent-forget">Forget {id.name}</button>
      </div>
      <LookEditor look={id.look} seed={seed} onChange={wear} t={t} />
    </div>
  )
}

export function Customizer({ visible, look, seed, onChange, onClose, dark = false, agents = [], roster, onAgentLook, onHear, keeper, saved }: CustomizerProps) {
  const cardRef = useRef<HTMLElement>(null)
  // The shopkeeper's every change (a purchase) redraws the card, so a line just bought opens at once.
  const [, setBought] = useState(0)
  useEffect(() => keeper?.onChange(() => setBought((v) => v + 1)), [keeper])
  /** Whether the player owns a catalogue line, or null without a shopkeeper (then nothing is locked). */
  const owns = useMemo<Owns | null>(() => (keeper ? (line: StoreItem) => keeper.owns(line.id) : null), [keeper])
  /** Which tab: the player ('you'), or an agent by name. */
  const [tab, setTab] = useState<string>('you')
  const who = tab !== 'you' && roster && agents.some((a) => a.name === tab) ? Histories.agent(tab) : 'you'
  // The agents' steps go by their names, which the console changes and forgets too.
  useEffect(() => { if (roster) MEMORY.histories.follow(roster) }, [roster])
  const hands = useRef<PadHands | null>(null)
  const dressing = useMemo(() => ({ who, saved: saved ?? null, hands }), [who, saved])
  // The second half of a double press on a button that changes what stands under it is heard by nothing (onePress.ts).
  const [press] = useState(() => new OnePress())
  const unheard = (e: PressEvent) => { e.preventDefault(); e.stopPropagation() }
  const onPress = (e: PressEvent) => { if (!press.down(pressedAt(), e)) unheard(e) }
  const onClick = (e: PressEvent) => {
    const once = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-once]')?.dataset.once ?? null : null
    if (!press.click(pressedAt(), once, e.detail === 0 ? null : e)) unheard(e)
  }
  // The button that opens the card is one of them: on a phone the card comes up over it, under the finger.
  useEffect(() => {
    if (visible) return
    const onAway = (e: MouseEvent) => { if (e.detail > 0) press.click(pressedAt(), 'open', e) }
    window.addEventListener('click', onAway, true)
    return () => window.removeEventListener('click', onAway, true)
  }, [visible, press])
  const pad = usePadCard(cardRef, visible, { close: onClose, undo: () => hands.current?.undo(), section: (by) => hands.current?.section(by) })
  const [newName, setNewName] = useState('')
  const [newRefused, setNewRefused] = useState<string | null>(null)

  // Esc puts the card away (captured, so the game's own key handling never sees it while the card has the keyboard).
  useEffect(() => {
    if (!visible) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose() }
      // Enter held down presses a button once: its repeats would save, delete and undo as fast as the keyboard does.
      if (e.key === 'Enter' && e.repeat && e.target instanceof HTMLButtonElement && cardRef.current?.contains(e.target)) e.preventDefault()
    }
    window.addEventListener('keydown', onKey, true)
    cardRef.current?.focus()
    return () => window.removeEventListener('keydown', onKey, true)
  }, [visible, onClose])

  if (!visible) return null
  const worn = look ?? lookFromSeed(seed)
  const body = worn.body as LookBody
  const t = themeOf(dark)
  const current = tab === 'you' ? null : agents.find((a) => a.name === tab) ?? null
  const showing = current ? 'agent' : 'you'
  const addAgent = (e: FormEvent) => {
    e.preventDefault()
    if (!roster) return
    try {
      const id = roster.add(newName)
      setNewName('')
      setNewRefused(null)
      setTab(id.name)
    } catch (err) {
      setNewRefused(err instanceof Error ? err.message : String(err))
    }
  }
  const forget = (name: string) => {
    if (!roster) return
    try {
      // A hired agent's pedestrian goes back to the look the city gives them before the record goes.
      if (roster.get(name)?.agent != null) onAgentLook?.(name, null)
      roster.remove(name)
    } catch { /* already gone */ }
    setTab('you')
  }

  return (
    <div className="ui-zoom pointer-events-none absolute inset-0 z-30 flex items-center justify-center p-4 font-noir-text text-[13px] antialiased">
      <aside
        ref={cardRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="false"
        aria-label={current ? `${current.name}'s look` : 'Your look'}
        onMouseDownCapture={onPress}
        onClickCapture={onClick}
        data-customizer={body}
        data-customizer-tab={showing}
        className="pointer-events-auto flex max-h-full w-[min(36rem,100%)] flex-col rounded-noir-panel noir-glass-card outline-none"
      >
        <div className="flex items-start gap-3 px-5 pt-4">
          <div className="min-w-0 flex-1">
            <div className="text-base font-semibold leading-tight">{current ? current.name : 'Your look'}</div>
            <p className={`mt-1 text-[12px] leading-snug ${t.muted}`}>
              {current
                ? 'One of your own agents, dressed from the city\'s own wardrobe. Their look is worn the moment they are hired.'
                : 'All of it is from the city\'s own wardrobe, and each change is worn at once: your eye never sees itself, but your shadow and everyone else do.'}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className={`shrink-0 rounded-full px-2.5 py-1 text-[12px] ${t.pill}`}>×</button>
        </div>

        {roster && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5 px-5 pb-1.5" role="tablist" aria-label="Who to dress" data-row="tabs">
            <button type="button" role="tab" aria-selected={tab === 'you'} onClick={() => setTab('you')} className={`rounded-full px-2.5 py-0.5 text-[12px] ${tab === 'you' ? t.pillOn : t.pill}`}>You</button>
            {agents.map((a) => (
              <button key={a.name} type="button" role="tab" aria-selected={tab === a.name} onClick={() => setTab(a.name)} className={`rounded-full px-2.5 py-0.5 text-[12px] ${tab === a.name ? t.pillOn : t.pill}`} data-agent-tab={a.name}>
                {a.name}
              </button>
            ))}
            {agents.length < ROSTER_MAX && (
              <form onSubmit={addAgent} className="flex items-center gap-1.5">
                <input
                  value={newName}
                  onChange={(e) => { setNewName(e.target.value); setNewRefused(null) }}
                  maxLength={24}
                  placeholder="New agent’s name"
                  aria-label="A new agent’s name"
                  aria-invalid={newRefused !== null || undefined}
                  autoComplete="off"
                  className={`w-36 px-2 py-0.5 text-[12px] ${t.field}`}
                />
                <button type="submit" className={`rounded-full px-2.5 py-0.5 text-[12px] ${t.pill}`} data-action="agent-new" data-once="agent-new">Add</button>
              </form>
            )}
          </div>
        )}
        {newRefused && <p className={`mt-1 px-5 text-[11px] ${t.refused}`} role="alert">{newRefused}</p>}

        <div className="@container min-h-0 flex-1 overflow-y-auto px-5 pb-2" data-scroller>
          <Dressing.Provider value={dressing}>
            {current && roster
              ? <AgentEditor key={current.name} id={current} roster={roster} onAgentLook={onAgentLook} onHear={onHear} onForget={() => forget(current.name)} t={t} />
              : <LookEditor look={worn} seed={seed} onChange={(next) => { if (next) onChange(next) }} owns={owns} t={t} />}
          </Dressing.Provider>
        </div>

        <div className={`flex items-center justify-end gap-3 border-t px-5 py-3 ${t.rule}`}>
          {pad && (
            <p className={`flex min-w-0 flex-1 flex-wrap gap-x-3 gap-y-0.5 text-[11px] leading-snug ${t.muted}`} data-pad-legend>
              {padLegend(pad).map((l) => <span key={l.word}><b className="font-semibold text-noir-titanium-100">{l.buttons}</b> {l.word}</span>)}
            </p>
          )}
          <button type="button" onClick={onClose} className={t.primary} data-action="done">Done</button>
        </div>
      </aside>
    </div>
  )
}
