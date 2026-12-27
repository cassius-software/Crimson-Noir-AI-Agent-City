// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the wardrobe's card (Track A of the character customizer), in three kinds of tab. "You": the
 * player's own look, slot by slot, out of the crowd's closed business-casual catalogue (03_Spawn_Agents/look.ts).
 * The eight body sliders (height in metres, mass, muscle, shoulders, hips, legs, posture, head) are range inputs
 * over a silhouette, front and side, drawn from the very rings the GPU lofts the body from (humanoid.ts), with the
 * look's own colours; the seven face sliders (brow, jaw, chin, cheekbones, nose, eyes, lips) and the age are range
 * inputs over a face view, front and profile, drawn from the head's rings the same way with the face sliders
 * applied; every other slot is a row of the options look.ts allows for the body chosen — named options
 * as a segmented control, colours as swatches drawn from the crowd's own palettes — except the tattoos, one section
 * of a zone, a design family, a design and the ink (tattoo.ts's tables, so sixty-five designs are never one row) —
 * with the eight presets, a
 * "randomise" that asks lookFromSeed for the look the hash would give some other number, a reset to the look the
 * visitor's own seed gives, and the short shareable code (formatLookCode / parseLookCode, checksummed) to write down
 * or paste. Every change is worn at once: the host writes it to the player's body (engine.setLook) and keeps it
 * (lookStore.ts). On the player's own look, an option a shop sells is locked until it is bought (lookLock.ts): a
 * padlock and the price on it, the shop named under its row, and what the look wore when the card opened kept on.
 * "Agents": the player's own agents (08_Swarm/roster.ts), one tab each: a name, pronouns, a role in
 * the player's words, a voice (one of the twelve profiles, or a voice the speech provider knows), their nature
 * (NatureEditor.tsx: the leanings, the mind, the drives and the birth year of 08_Swarm/nature.ts), and the same
 * wardrobe for their look, worn by the pedestrian hired as them the moment it changes; hiring itself is the
 * console's (agent hire <name> <skill>), so the card never reaches the swarm. "Sloane": how the concierge talks, sounds
 * and leans (SloaneEditor.tsx), where the host hands their record in (`sloane`). There is no mirror by design: the
 * first-person eye never sees its own body, so the card previews with the silhouette and swatches alone; the
 * shadow, the body the cull draws and every other viewer see the look. Sloane's chip opens it; Esc, the close button
 * or Done puts it away.
 * What breaks if it is removed? The player can only change their look or their agents by typing at the console, and
 * nothing shows them what the wardrobe holds.
 */
import { Fragment, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { PIECE, SLOT, faceRings, silhouetteRings, type SilhouetteRing } from '../03_Spawn_Agents/humanoid.ts'
import {
  FRAME_FINISH, LAYER, LEGWEAR, LEGWEAR_VEIL, LOOK_BODY_SLIDERS, TROUSER_CUT, LOOK_BUILDS, LOOK_FACE_SHAPES, LOOK_FACE_SLIDERS, LOOK_GARMENTS, LOOK_PRESETS, LOOK_SLOTS, bodyShapeOf, buildOf, faceShapeNameOf, faceShapeOf,
  LOOK_LOWER_GARMENTS, formatLookCode, garmentOf, lookFromSeed, lookOptions, lookSwatch, lookWears, lowerGarmentFits, lowerGarmentOf, matchingSwatch, parseLookCode,
  tattooCover, withBuild, withFaceShape, withGarment, withLookSlot,
  type Look, type LookBody, type LookFaceSlider, type LookSlider, type LookSlot,
} from '../03_Spawn_Agents/look.ts'
import { TATTOO_BY_FAMILY, TATTOO_FAMILIES, TATTOO_MOTIFS, TATTOO_ZONES } from '../03_Spawn_Agents/tattoo.ts'
import { seedFromName } from '../05_Observe_Environment/profile.ts'
import type { Nature } from '../08_Swarm/nature.ts'
import type { SloaneStore } from '../08_Swarm/sloaneStore.ts'
import { natureOfIdentity, PRONOUNS, ROSTER_MAX, VOICE_PROFILES, voiceProfile, type AgentIdentity, type Roster } from '../08_Swarm/roster.ts'
import { SHOP_INFO } from '../01_Initialize_World/storefronts.ts'
import { fitLook, heldBy, heldWords, lockWords, wornFromShops, type Owns } from './lookLock.ts'
import { NatureEditor } from './NatureEditor.tsx'
import { CONCIERGE_NAME } from './onboarding/script.ts'
import { SloaneEditor } from './SloaneEditor.tsx'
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
  /** Optional: how Sloane is set (08_Swarm/sloaneStore.ts): with it the card has their tab. */
  sloane?: SloaneStore
  /** Optional: say a line as Sloane is set now, for the Hear button on their tab. */
  onHearSloane?(line: string): void
  /** Optional: how often Sloane's own card has asked for their tab: each new count stands the card there. */
  sloaneAsks?: number
  /**
   * Optional: the one shopkeeper. With it, what a shop sells is locked on the player's own look until it is bought
   * (lookLock.ts), and a purchase redraws the card; agents' looks stay free.
   */
  keeper?: Pick<Shopkeeper, 'owns' | 'onChange'>
}

/** What each slot is called on the card, by body where the cloth differs (and the top by its layer: a coat's dye is the coat). */
function slotLabel(slot: LookSlot, body: LookBody, layer: number = LAYER.jacket): string {
  switch (slot) {
    case 'body': return 'Body'
    case 'height': return 'Height'
    case 'mass': return 'Mass'
    case 'muscle': return 'Muscle'
    case 'shoulders': return 'Shoulders'
    case 'hips': return 'Hips'
    case 'legs': return 'Legs'
    case 'posture': return 'Posture'
    case 'head': return 'Head'
    case 'brow': return 'Brow'
    case 'jaw': return 'Jaw'
    case 'chin': return 'Chin'
    case 'cheek': return 'Cheekbones'
    case 'nose': return 'Nose'
    case 'eyes': return 'Eyes'
    case 'lips': return 'Lips'
    case 'skin': return 'Skin'
    case 'age': return 'Age'
    case 'undertone': return 'Undertone'
    case 'vitiligo': return 'Vitiligo'
    case 'freckles': return 'Freckles'
    case 'hairStyle': return 'Hair'
    case 'curl': return 'Curl pattern'
    case 'hairColour': return 'Hair colour'
    case 'headwear': return 'Headwear'
    case 'headwearColour': return 'Headwear colour'
    case 'facialHair': return 'Facial hair'
    case 'hearing': return 'Hearing devices'
    case 'prosthetic': return 'Prosthetic'
    case 'prostheticFinish': return 'Prosthetic finish'
    case 'layer': return 'Layer'
    case 'cut': return layer === LAYER.coat ? 'Coat\'s cut' : 'Cut'
    case 'top': return layer === LAYER.coat ? 'Coat' : body === 1 ? 'Blazer' : body === 3 ? 'Top' : 'Jacket'
    case 'topWeave': return layer === LAYER.coat ? 'Coat\'s weave' : 'Weave'
    case 'trim': return 'Trim'
    case 'bottomCut': return body === 3 ? 'Skirt\'s cut' : body === 1 ? 'Chinos\' cut' : 'Trousers\' cut'
    case 'bottom': return body === 3 ? 'Skirt' : body === 1 ? 'Chinos' : 'Trousers'
    case 'bottomWeave': return body === 3 ? 'Skirt\'s weave' : 'Trousers\' weave'
    case 'shirt': return body >= 2 ? 'Blouse' : 'Shirt'
    case 'footwear': return 'Shoe style'
    case 'shoes': return 'Shoe colour'
    case 'shoeFinish': return 'Shoe finish'
    case 'heel': return 'Heel'
    case 'tie': return 'Tie'
    case 'tieStyle': return 'Tie style'
    case 'scarf': return 'Scarf'
    case 'lapelPin': return 'Lapel pin'
    case 'eyewear': return 'Glasses'
    case 'frames': return 'Frames'
    case 'watch': return 'Watch'
    case 'bag': return 'Bag'
    case 'bagStyle': return 'Bag style'
    case 'cup': return 'Cup'
    case 'umbrella': return 'Umbrella'
    case 'headphones': return 'Headphones'
    // The tattoo zones by the person's own side (tattoo.ts TATTOO_ZONES' labels), and the one ink of them all.
    case 'tattooHand': return 'Left hand'
    case 'tattooHandR': return 'Right hand'
    case 'tattooNeck': return 'Neck'
    case 'tattooNape': return 'Nape'
    case 'tattooInk': return 'Ink'
    case 'tattooForearm': return 'Left forearm'
    case 'tattooForearmR': return 'Right forearm'
    case 'sleeves': return 'Sleeves'
    case 'legwear': return 'Legs'
    case 'tattooCalf': return 'Left calf'
    case 'tattooAnkleR': return 'Right ankle'
  }
}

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
const LABEL_SWATCH = 'flex min-h-7 w-20 shrink-0 items-center pointer-coarse:min-h-10'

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
  out[SLOT.IRIS] = '#4a3a2a'
  out[SLOT.LIP] = lipOf(lookSwatch(look, 'skin') ?? 0xd29f79)
  out[SLOT.SCARF] = own('scarf', 0x6a1e2a)
  out[SLOT.HEADWEAR] = own('headwearColour', 0x1c1c22)
  out[SLOT.DEVICE] = '#2b2c2e'
  return out
}

/** The lips as the shader paints them: the skin by (0.82, 0.55, 0.55). */
function lipOf(skin: number): string {
  const c = (shift: number, k: number) => Math.round(((skin >> shift) & 0xff) * k)
  return hex6((c(16, 0.82) << 16) | (c(8, 0.55) << 8) | c(0, 0.55))
}

/** A shade darker, for the features that stand off the face (the nose, the ears). */
function shaded(hex: string): string {
  const n = parseInt(hex.slice(1), 16)
  const c = (shift: number) => Math.round(((n >> shift) & 0xff) * 0.86)
  return hex6((c(16) << 16) | (c(8) << 8) | c(0))
}

/** The umbrella's canopy, as the crowd paints it (crowd.ts: near black). */
const UMBRELLA_FILL = '#141416'

/** Whether the look wears an optional piece of the body (the always-drawn ones have piece 0): the crowd's own mask (look.ts lookWears). */
const wears = (look: Look, piece: number): boolean => lookWears(look, piece)

const m = (v: number): string => (Math.round(v * 1000) / 1000).toString()

/**
 * The rings as four-sided bands between neighbouring rings of one tube, in the lower ring's colour, painted back to
 * front by the upper ring's depth (humanoid.ts Tube.depth: hair behind the skull, the skull and the body, the ears, the
 * hair over the skull, the features).
 */
function bandsOf(rings: readonly SilhouetteRing[], paint: readonly string[], shade: boolean): { points: string; fill: string }[] {
  const bands: { points: string; fill: string; order: number }[] = []
  for (let i = 1; i < rings.length; i++) {
    const a = rings[i - 1], b = rings[i]
    if (a.tube !== b.tube) continue
    let fill = a.piece === PIECE.CUP ? '#ece9e4' : a.piece >= PIECE.UMBRELLA_FOLDING && a.piece <= PIECE.UMBRELLA_OPEN ? UMBRELLA_FILL : paint[a.slot] ?? '#888'
    if (shade && a.piece === PIECE.FACE && a.slot === SLOT.SKIN) fill = shaded(fill)
    bands.push({ points: `${m(a.left)},${m(-a.y)} ${m(a.right)},${m(-a.y)} ${m(b.right)},${m(-b.y)} ${m(b.left)},${m(-b.y)}`, fill, order: b.depth })
  }
  return bands.sort((p, q) => p.order - q.order)
}

/**
 * One view of the body: every pair of neighbouring rings of a tube as a four-sided band between their edges, in
 * the lower ring's colour, over a ground line. Metres, y up (the SVG's y is negated), 1.2 m across, 2.2 m tall,
 * widened to the rings' own reach when they pass it (an open umbrella's canopy): the picture keeps its size, so the
 * figure is drawn smaller under one.
 */
function SilhouetteView({ rings, paint, title }: { rings: readonly SilhouetteRing[]; paint: readonly string[]; title: string }) {
  const bands = bandsOf(rings, paint, false)
  const left = rings.reduce((v, r) => Math.min(v, r.left - 0.02), -0.6)
  const right = rings.reduce((v, r) => Math.max(v, r.right + 0.02), 0.6)
  const top = rings.reduce((v, r) => Math.max(v, r.y + 0.02), 2.12)
  return (
    <svg viewBox={`${m(left)} ${m(-top)} ${m(right - left)} ${m(top + 0.08)}`} width="78" height="143" role="img" aria-label={title} data-silhouette={title.toLowerCase()} className={STAGE}>
      <line x1="-0.5" y1="0" x2="0.5" y2="0" stroke="currentColor" strokeOpacity="0.25" strokeWidth="0.008" />
      {bands.map((b, i) => <polygon key={i} points={b.points} fill={b.fill} stroke={b.fill} strokeWidth="0.006" strokeLinejoin="round" />)}
    </svg>
  )
}

/** The look as the city will draw it, standing: from the front and from its left side, in its own colours. */
function Silhouette({ look, t }: { look: Look; t: Theme }) {
  const shape = bodyShapeOf(look)
  const body = look.body as LookBody
  const paint = silhouettePaint(look)
  const views = useMemo(() => {
    // The features are the face view's: at this scale they would only clutter the head.
    const keep = (r: SilhouetteRing) => r.piece !== PIECE.FACE && wears(look, r.piece)
    // The lower cut's shape (a wide leg, a midi hem) is the vertex stage's, through the same garmentPoint; so is the
    // stance on a heel (the feet pitched, the body raised: humanoid.ts heelPose).
    const coat = look.layer === LAYER.coat
    return {
      front: silhouetteRings(body, shape, false, look.bottomCut, coat, look.heel).filter(keep),
      side: silhouetteRings(body, shape, true, look.bottomCut, coat, look.heel).filter(keep),
    }
  }, [look, body, shape])
  return (
    <div className="flex items-end gap-4" data-row="silhouette">
      <div className="flex flex-col items-center gap-1">
        <SilhouetteView rings={views.front} paint={paint} title="Front" />
        <span className={`text-[11px] font-semibold tracking-wider uppercase ${t.muted}`}>Front</span>
      </div>
      <div className="flex flex-col items-center gap-1">
        <SilhouetteView rings={views.side} paint={paint} title="Side" />
        <span className={`text-[11px] font-semibold tracking-wider uppercase ${t.muted}`}>Side</span>
      </div>
      <p className={`max-w-[14rem] pb-4 text-[11px] leading-snug ${t.muted}`}>
        {`${shape.height.toFixed(2)} m, standing. The same rings the city draws; the tie, the bag and hose as hashed keep the street's own colours; shoe styles and finishes, the tie's and the bag's styles, the watch, the pin, rolled sleeves and tattoos show in the city, not in this outline; the umbrella, the headphones and the heel show in both.`}
      </p>
    </div>
  )
}

/**
 * One view of the head, six times the silhouette's scale: the skull and its hair, the features and the rims, as
 * bands like the body's, framed on the skull (the first head tube) from its chin to the top of the hair.
 */
function FaceView({ rings, paint, title }: { rings: readonly SilhouetteRing[]; paint: readonly string[]; title: string }) {
  const bands = bandsOf(rings, paint, true)
  let top = -Infinity, bottom = Infinity, left = Infinity, right = -Infinity
  for (const r of rings) {
    top = Math.max(top, r.y)
    if (r.tube === 0) bottom = Math.min(bottom, r.y)
    left = Math.min(left, r.left)
    right = Math.max(right, r.right)
  }
  if (!Number.isFinite(top) || !Number.isFinite(bottom)) return null
  const cx = (left + right) / 2
  const w = Math.max(0.3, right - left + 0.04)
  const h = top - bottom + 0.04
  return (
    <svg viewBox={`${m(cx - w / 2)} ${m(-top - 0.02)} ${m(w)} ${m(h)}`} width="96" height={Math.round((96 * h) / w)} role="img" aria-label={title} data-face={title.toLowerCase()} className={STAGE}>
      {bands.map((b, i) => <polygon key={i} points={b.points} fill={b.fill} stroke={b.fill} strokeWidth="0.0015" strokeLinejoin="round" />)}
    </svg>
  )
}

/** The face as the city will draw it: from the front and in profile, the face sliders and the hair style applied. */
function Face({ look, t }: { look: Look; t: Theme }) {
  const shape = bodyShapeOf(look)
  const face = faceShapeOf(look)
  const body = look.body as LookBody
  const paint = silhouettePaint(look)
  const views = useMemo(() => {
    const keep = (r: SilhouetteRing) => wears(look, r.piece)
    return { front: faceRings(body, shape, face, false).filter(keep), side: faceRings(body, shape, face, true).filter(keep) }
  }, [look, body, shape, face])
  return (
    <div className="flex items-end gap-4" data-row="face">
      <div className="flex flex-col items-center gap-1">
        <FaceView rings={views.front} paint={paint} title="Face" />
        <span className={`text-[11px] font-semibold tracking-wider uppercase ${t.muted}`}>Face</span>
      </div>
      <div className="flex flex-col items-center gap-1">
        <FaceView rings={views.side} paint={paint} title="Profile" />
        <span className={`text-[11px] font-semibold tracking-wider uppercase ${t.muted}`}>Profile</span>
      </div>
      <p className={`max-w-[14rem] pb-4 text-[11px] leading-snug ${t.muted}`}>
        The head's own rings, up close. The eyes keep the colour the street gives them; the age, the undertone, facial hair short of a long beard and a prosthetic show on the street alone.
      </p>
    </div>
  )
}

// --- The tattoos -------------------------------------------------------------------------------------------------

/** The zones the wardrobe has a slot for (tattoo.ts TATTOO_ZONES, in zone order: the hands, the neck, the nape, the forearms, the left calf and the right ankle). */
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
function LockLine({ lines, note, t }: { lines: readonly StoreItem[]; note: string | null; t: Theme }) {
  if (!lines.length && note === null) return null
  const shops = [...new Set(lines.map((i) => SHOP_INFO[i.shop].name))].join(' and ')
  const low = Math.min(...lines.map((i) => i.price))
  return (
    <p className={`mb-2 ml-[92px] text-[11px] leading-snug ${t.muted}`} role="status" data-lock-line>
      <LockGlyph /> {note ?? `Sold at ${shops}${lines.length > 1 ? `, from ${credits(low)}` : `, ${credits(low)}`}: buy it there to wear it here.`}
    </p>
  )
}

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
    <div className={`mb-2 mt-3 border-t pt-3 ${t.rule}`} role="group" aria-label="Tattoos" data-row="tattoos">
      <div className="mb-2 flex items-baseline gap-3">
        <div className={`w-20 shrink-0 text-[11px] font-semibold tracking-wider uppercase ${t.muted}`}>Tattoos</div>
        <p className={`min-w-0 flex-1 text-[11px] leading-snug ${t.muted}`}>Shown on you in the city and in a shop's mirror. Forearms need rolled sleeves; the calf and the ankle bare or sheer legs.</p>
      </div>
      <div className="mb-2 flex items-start gap-3" data-row="tattoo-zone">
        <div className={label}>Zone</div>
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5" role="radiogroup" aria-label="Tattoo zone">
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
                {inked && <span aria-hidden className="mr-1 inline-block h-1.5 w-1.5 rounded-full bg-current align-middle" data-inked />}
                {z.label}
                {cover && <span className="ml-1 text-[11px] opacity-70" data-hint>· {cover}</span>}
              </button>
            )
          })}
        </div>
      </div>
      <div className="mb-2 flex items-start gap-3" data-row="tattoo-family">
        <div className={label}>Design family</div>
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5" role="radiogroup" aria-label="Design family">
          <button type="button" role="radio" aria-checked={family === null} onClick={() => set(zone, 0)} className={pill(family === null)}>none</button>
          {TATTOO_FAMILIES.map((name, f) => (
            <button key={name} type="button" role="radio" aria-checked={family === f} onClick={() => { if (family !== f) set(zone, firstOpen(f)) }} className={pill(family === f)}>
              {name}
            </button>
          ))}
        </div>
      </div>
      {family !== null && (
        <div className="mb-2 flex items-start gap-3" data-row="tattoo-design">
          <div className={label}>Design</div>
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5" role="radiogroup" aria-label="Design">
            {TATTOO_BY_FAMILY[family].map((id, k) => {
              const line = designLocks[k]
              return (
                <button key={id} type="button" role="radio" aria-checked={id === design} aria-disabled={line ? true : undefined} title={line ? lockWords(line) : undefined} onClick={() => set(zone, id)} className={`${pill(id === design)}${line ? ` ${t.locked}` : ''}`} data-locked={line ? line.id : undefined}>
                  {line && <><LockGlyph />{' '}</>}{designName(id)}{line && <span className="ml-1">· {credits(line.price)}</span>}
                </button>
              )
            })}
          </div>
        </div>
      )}
      {note(zone, designLocks.filter((l): l is StoreItem => l !== null))}
      {ink}
    </div>
  )
}

/**
 * The wardrobe itself: the silhouette, presets, the slot rows and the code row, over one look; every change goes out
 * through `onChange`. With `owns` (the player's own look), an option a shop sells and nobody bought is locked
 * (lookLock.ts heldBy): it shows a padlock and its price, the row says which shop sells it, and pressing it says the
 * line in full instead of wearing it. What the look wore when the card opened (`kept`) stays on, and its option
 * chosen, until it is taken off and the card closed. A preset, Randomise, Reset or a pasted code is worn with what
 * the shops still hold put back (fitLook), and the card says what was held.
 */
function LookEditor({ worn, seed, onChange, owns = null, t }: { worn: Look; seed: number; onChange(look: Look): void; owns?: Owns | null; t: Theme }) {
  const body = worn.body as LookBody
  /** A code being typed to wear, and why the last one was refused. */
  const [code, setCode] = useState('')
  const [refused, setRefused] = useState(false)
  /** The code last copied to the clipboard: "Copied" shows while the look is still that one. */
  const [copied, setCopied] = useState('')
  /** The look the card opened on: what it wears stays on although a shop sells it (the card remounts as it opens). */
  const [kept] = useState(worn)
  /** What the card last said about a lock, and under which row ('held' for a bundle, under the presets). */
  const [note, setNote] = useState<{ row: string; text: string } | null>(null)
  /** The line that would hold `next` (a shop sells what it adds and nobody bought it), or null; never without `owns`. */
  const lockOf = (next: Look | null): StoreItem | null => (owns && next ? heldBy(next, kept, owns) : null)
  /** One choice (an option, a garment, a build, a face shape): worn, or refused with the lock's words under `row`. */
  const choose = (next: Look | null, row: string) => {
    if (!next) return
    const line = lockOf(next)
    if (line) { setNote({ row, text: `${lockWords(line)}.` }); return }
    setNote(null)
    onChange(next)
  }
  /** A whole look (a preset, Randomise, Reset, a code): worn with what the shops still hold put back, and said. */
  const wearAll = (next: Look) => {
    if (!owns) { onChange(next); return }
    const fit = fitLook(next, worn, kept, owns)
    setNote(fit.held.length ? { row: 'held', text: `Worn without what the shops still hold: ${heldWords(fit.held)}.` } : null)
    onChange(fit.look)
  }
  const set = (slot: LookSlot, value: number) => choose(withLookSlot(worn, slot, value), slot)
  /** The lock line under row `row`: the shops of its locked options, or what the card said there last. */
  const lockLine = (row: string, lines: readonly StoreItem[]) => <LockLine lines={lines} note={note?.row === row ? note.text : null} t={t} />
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
    const current = worn[slot]
    const locks = options.map((_, i) => (i === current ? null : lockOf(withLookSlot(worn, slot, i))))
    // Swatches keep 8px between them (they are smaller than a pill); a row of nothing else has a label as tall as one.
    const swatches = options.some((o) => o.hex !== null)
    const swatchesOnly = options.every((o) => o.hex !== null)
    return (
      <Fragment key={slot}>
        <div className="mb-2 flex items-start gap-3" data-slot={slot}>
          <div className={`${swatchesOnly ? LABEL_SWATCH : LABEL} text-[11px] font-semibold tracking-wider uppercase ${t.muted}`}>{slotLabel(slot, body, worn.layer)}</div>
          <div className={`flex min-w-0 flex-1 flex-wrap items-center ${swatches ? 'gap-2' : 'gap-1.5'}`} role="radiogroup" aria-label={slotLabel(slot, body, worn.layer)}>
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
                    aria-label={line ? `${o.name}, locked: ${lockWords(line)}` : o.name}
                    aria-disabled={line ? true : undefined}
                    title={line ? `${o.name}: ${lockWords(line)}` : o.name}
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
                    <span aria-hidden className="mr-1 inline-block h-2.5 w-2.5 rounded-full border border-noir-control-edge align-middle" style={{ backgroundColor: hex6(hex) }} />
                  )}
                  {o.name}
                  {line && <span className="ml-1 normal-case">· {credits(line.price)}</span>}
                </button>
              )
            })}
          </div>
        </div>
        {lockLine(slot, locks.filter((l): l is StoreItem => l !== null))}
      </Fragment>
    )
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
      <div className={`mt-3 flex flex-wrap gap-1.5`} data-row="presets">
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
      </div>
      {owns && (note?.row === 'held' || keptOn.length > 0) && (
        <p className={`mt-2 text-[11px] leading-snug ${t.muted}`} role="status" data-lock-line="held">
          <LockGlyph /> {note?.row === 'held' ? note.text : `Kept on from before: ${keptOn.join(', ')}. A shop sells ${keptOn.length > 1 ? 'them: take one off' : 'it: take it off'} and close the card, and it waits there until bought.`}
        </p>
      )}

      <div className={`mt-3 border-t pt-3 ${t.rule}`}>
        <Silhouette look={worn} t={t} />
      </div>

      <div className={`mt-3 border-t pt-3 ${t.rule}`}>
        {LOOK_SLOTS.map((slot) => {
          // Under shirt sleeves the jacket is off: its cut, its cloth, its weave, its trim and the pin on its lapel are not seen, so their rows are not shown.
          if (worn.layer === LAYER.shirt && (slot === 'cut' || slot === 'top' || slot === 'topWeave' || slot === 'trim' || slot === 'lapelPin')) return null
          // The frames are the glasses' finish: without glasses there is nothing to finish.
          if (slot === 'frames' && worn.eyewear === 0) return null
          // A style is the tie's or the bag's: without one there is nothing to style, and only the suit wears a tie.
          if (slot === 'tieStyle' && (worn.tie === 0 || worn.body !== 0)) return null
          if (slot === 'bagStyle' && worn.bag === 0) return null
          // An umbrella takes the cup's hand (look.ts lookMask): the cup's row comes back when the umbrella is put away.
          if (slot === 'cup' && worn.umbrella !== 0) return null
          // A coat keeps its sleeves down (its own piece covers the arm), so under a coat there are no sleeves to roll.
          if (slot === 'sleeves' && worn.layer === LAYER.coat) return null
          // The legs show on the skirt suit and below cropped trousers and culottes; full-length trousers hide them.
          if (slot === 'legwear' && worn.body !== 3 && worn.bottomCut !== TROUSER_CUT.cropped && worn.bottomCut !== TROUSER_CUT.culottes) return null
          // The tattoos are one section, headed where the first zone's row would be: the zones and the ink have no rows of their own.
          if (slot === 'tattooHand') return <TattooSection key={slot} worn={worn} set={set} ink={optionRow('tattooInk')} lockOf={(zone, id) => lockOf(withLookSlot(worn, zone, id))} note={lockLine} t={t} />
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
                  className="min-h-[var(--noir-hit)] min-w-0 flex-1 accent-noir-crimson focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-noir-crimson-tint"
                />
                <span className={`w-14 shrink-0 text-right font-noir-mono text-[12px] ${t.muted}`} data-slider-value>{shown}</span>
              </div>
            )
            // The builds head the body sliders (each sets the frame's four; any moved after is the person's own).
            if (slot === 'height') {
              const on = buildOf(worn)
              return (
                <Fragment key={slot}>
                  <div className="mb-2 flex items-start gap-3" data-row="build">
                    <div className={`${LABEL} text-[11px] font-semibold tracking-wider uppercase ${t.muted}`}>Build</div>
                    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5" role="radiogroup" aria-label="Build">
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
                    </div>
                  </div>
                  {row}
                </Fragment>
              )
            }
            // The face view heads the face sliders, then the face shapes (each sets the head and the seven sliders).
            if (slot === 'brow') {
              const shape = faceShapeNameOf(worn)
              return (
                <Fragment key={slot}>
                  <div className={`mb-3 mt-3 border-t pt-3 ${t.rule}`}><Face look={worn} t={t} /></div>
                  <div className="mb-2 flex items-start gap-3" data-row="face-shape">
                    <div className={`${LABEL} text-[11px] font-semibold tracking-wider uppercase ${t.muted}`}>Face shape</div>
                    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5" role="radiogroup" aria-label="Face shape">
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
                    </div>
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
                  <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5" role="radiogroup" aria-label="Garment">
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
                        {line && <><LockGlyph />{' '}</>}{g.name}{line && <span className="ml-1">· {credits(line.price)}</span>}
                      </button>
                    ))}
                  </div>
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
                  <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5" role="radiogroup" aria-label={worn.body === 3 ? 'Skirts' : 'Trousers'}>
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
                  </div>
                </div>
                {pills}
              </Fragment>
            )
          }
          return pills
        })}
      </div>

      <div className={`mt-2 border-t pt-3 ${t.rule}`} data-row="code">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`text-[11px] font-semibold tracking-wider uppercase ${t.muted}`}>Code</span>
          <code className="break-all rounded-noir-control border border-noir-control-edge bg-noir-control px-2 py-0.5 font-noir-mono text-[12px]" data-look-code>{code6}</code>
          <button type="button" onClick={copy} className={`rounded-full px-2.5 py-0.5 text-[12px] ${t.pill}`}>{copied === code6 ? 'Copied' : 'Copy'}</button>
          <form onSubmit={wearCode} className="flex min-w-0 items-center gap-1.5">
            <input
              value={code}
              onChange={(e) => { setCode(e.target.value); setRefused(false) }}
              placeholder="Paste a code"
              aria-label="A look code to wear"
              aria-invalid={refused || undefined}
              spellCheck={false}
              autoComplete="off"
              className={`w-56 max-w-full px-2 py-0.5 font-noir-mono text-[12px] ${t.field}`}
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
  const worn = id.look ?? lookFromSeed(seed)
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
  const lean = (nature: Nature | null) => {
    try { roster.set(id.name, 'nature', nature); setRefused(null) } catch (e) { setRefused(e instanceof Error ? e.message : String(e)) }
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
        <div className="flex min-w-0 flex-1 flex-wrap gap-1.5" role="radiogroup" aria-label="Pronouns">
          {PRONOUNS.map((p) => (
            <button key={p} type="button" role="radio" aria-checked={id.pronouns === p} onClick={() => change('pronouns', p)} className={`rounded-full px-2.5 py-0.5 text-[12px] ${id.pronouns === p ? t.pillOn : t.pill}`}>{p}</button>
          ))}
        </div>
      </div>
      <div className="mt-2 flex items-start gap-3">
        <div className={`${LABEL} ${label}`}>Role</div>
        <input
          value={role}
          onChange={(e) => setRole(e.target.value)}
          onBlur={() => { if (role.trim() !== id.role) change('role', role) }}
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
          <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Voice profile">
            {VOICE_PROFILES.map((p) => (
              <button key={p.name} type="button" role="radio" aria-checked={id.voice === p.name} title={p.blurb} onClick={() => change('voice', p.name)} className={`rounded-full px-2.5 py-0.5 text-[12px] capitalize ${id.voice === p.name ? t.pillOn : t.pill}`}>{p.name}</button>
            ))}
          </div>
          <form onSubmit={(e) => { e.preventDefault(); if (voiceText.trim()) change('voice', voiceText) }} className="flex flex-wrap items-center gap-1.5">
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
      <NatureEditor name={id.name} nature={natureOfIdentity(id)} own={id.nature !== null} onChange={lean} pill={t.pill} muted={t.muted} rule={t.rule} label={`${LABEL} ${label}`} />
      {refused && <p className={`mt-2 text-[11px] ${t.refused}`} role="alert">{refused}</p>}
      <div className={`mt-3 flex flex-wrap items-center gap-2 border-t pt-3 ${t.rule}`}>
        <span className={label}>Look</span>
        <button type="button" onClick={() => wear(null)} aria-pressed={id.look === null} className={`rounded-full px-2.5 py-0.5 text-[12px] ${id.look === null ? t.pillOn : t.pill}`} data-action="agent-hash">As the city dresses them</button>
        <button type="button" onClick={onForget} className={`ml-auto rounded-full px-2.5 py-0.5 text-[12px] ${t.pill}`} data-action="agent-forget">Forget {id.name}</button>
      </div>
      <LookEditor worn={worn} seed={seed} onChange={wear} t={t} />
    </div>
  )
}

/** Sloane's tab: no agent can have this name (a kept name is trimmed), one called Sloane included. */
const SLOANE_TAB = ' sloane'

export function Customizer({ visible, look, seed, onChange, onClose, dark = false, agents = [], roster, onAgentLook, onHear, sloane, onHearSloane, sloaneAsks = 0, keeper }: CustomizerProps) {
  const cardRef = useRef<HTMLElement>(null)
  // The shopkeeper's every change (a purchase) redraws the card, so a line just bought opens at once.
  const [, setBought] = useState(0)
  useEffect(() => keeper?.onChange(() => setBought((v) => v + 1)), [keeper])
  /** Whether the player owns a catalogue line, or null without a shopkeeper (then nothing is locked). */
  const owns = useMemo<Owns | null>(() => (keeper ? (line: StoreItem) => keeper.owns(line.id) : null), [keeper])
  /** Which tab: the player ('you'), Sloane (SLOANE_TAB), or an agent by name. */
  const [tab, setTab] = useState<string>('you')
  // Adjusted while rendering: their own card's link to their tab stands the card there, each time it is pressed.
  const [seenAsks, setSeenAsks] = useState(0)
  if (sloaneAsks !== seenAsks) {
    setSeenAsks(sloaneAsks)
    setTab(SLOANE_TAB)
  }
  const [newName, setNewName] = useState('')
  const [newRefused, setNewRefused] = useState<string | null>(null)

  // Esc puts the card away (captured, so the game's own key handling never sees it while the card has the keyboard).
  useEffect(() => {
    if (!visible) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose() }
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
  const theirs = tab === SLOANE_TAB && sloane !== undefined
  const showing = theirs ? 'sloane' : current ? 'agent' : 'you'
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
        aria-label={theirs ? `How ${CONCIERGE_NAME} talks` : current ? `${current.name}'s look` : 'Your look'}
        data-customizer={body}
        data-customizer-tab={showing}
        className="pointer-events-auto flex max-h-full w-[min(36rem,100%)] flex-col rounded-noir-panel noir-glass-card outline-none"
      >
        <div className="flex items-start gap-3 px-5 pt-4">
          <div className="min-w-0 flex-1">
            <div className="text-base font-semibold leading-tight">{theirs ? CONCIERGE_NAME : current ? current.name : 'Your look'}</div>
            <p className={`mt-1 text-[12px] leading-snug ${t.muted}`}>
              {theirs
                ? `The concierge of your city, and software like everyone in it. This changes how ${CONCIERGE_NAME} talks, never what ${CONCIERGE_NAME} can do.`
                : current
                ? 'One of your own agents. Everything here is what the city already wears; their look is worn the moment they are hired.'
                : 'Everything here is what the city already wears. Each change is worn at once: your eye never sees itself, but your shadow and everyone else do.'}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className={`shrink-0 rounded-full px-2.5 py-1 text-[12px] ${t.pill}`}>×</button>
        </div>

        {(roster || sloane) && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5 px-5" role="tablist" aria-label="Who to change" data-row="tabs">
            <button type="button" role="tab" aria-selected={tab === 'you'} onClick={() => setTab('you')} className={`rounded-full px-2.5 py-0.5 text-[12px] ${tab === 'you' ? t.pillOn : t.pill}`}>You</button>
            {sloane && (
              <button type="button" role="tab" aria-selected={theirs} aria-label={`${CONCIERGE_NAME}, the concierge`} onClick={() => setTab(SLOANE_TAB)} className={`rounded-full px-2.5 py-0.5 text-[12px] ${theirs ? t.pillOn : t.pill}`} data-sloane-tab>{CONCIERGE_NAME}</button>
            )}
            {agents.map((a) => (
              <button key={a.name} type="button" role="tab" aria-selected={tab === a.name} onClick={() => setTab(a.name)} className={`rounded-full px-2.5 py-0.5 text-[12px] ${tab === a.name ? t.pillOn : t.pill}`} data-agent-tab={a.name}>
                {a.name}
              </button>
            ))}
            {roster && agents.length < ROSTER_MAX && (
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
                <button type="submit" className={`rounded-full px-2.5 py-0.5 text-[12px] ${t.pill}`} data-action="agent-new">Add</button>
              </form>
            )}
          </div>
        )}
        {newRefused && <p className={`mt-1 px-5 text-[11px] ${t.refused}`} role="alert">{newRefused}</p>}

        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-2">
          {theirs
            ? <SloaneEditor store={sloane} onHear={onHearSloane} pill={t.pill} muted={t.muted} rule={t.rule} label={`${LABEL} text-[11px] font-semibold tracking-wider uppercase ${t.muted}`} />
            : current && roster
            ? <AgentEditor key={current.name} id={current} roster={roster} onAgentLook={onAgentLook} onHear={onHear} onForget={() => forget(current.name)} t={t} />
            : <LookEditor worn={worn} seed={seed} onChange={onChange} owns={owns} t={t} />}
        </div>

        <div className={`flex justify-end border-t px-5 py-3 ${t.rule}`}>
          <button type="button" onClick={onClose} className={t.primary} data-action="done">Done</button>
        </div>
      </aside>
    </div>
  )
}
