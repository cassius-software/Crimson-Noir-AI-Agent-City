// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is a car's build as plain numbers: what the workshop can change on a car of the fleet
 * (car.ts VEHICLE_KINDS), slot by slot, out of one closed catalogue of this product's own making. Paint (forty-seven
 * colours, eight finishes, a second colour, six two-tone splits), trim, glass, the cabin; the wheels (fifteen rims,
 * six sizes, eight finishes, a lip, the tyre's sidewall, the brake calipers, the centre cap) and the stance (ride
 * height, camber, track); the body kit (front and rear bumpers, skirts, bonnet, spoiler, roof, arches, exhaust tips
 * and what they are finished in); the lamps, the running lights, the underglow and the cabin's light; and two layers
 * of vinyl. A build is a record of small indices (0 is always "as the car came", so the record of a car nobody has
 * touched is all zeros, STOCK), packed into BUILD_WORDS 32-bit words whose spare bits are zero, written down as a
 * short checksummed code and read back exactly. Which options a body takes is `fits`: a courier robot has no bonnet
 * to vent and an electric pod has no exhaust, so `fitBuild` drops what a kind cannot wear instead of drawing it
 * nowhere. Nothing here names a maker, a model or a product of anyone else's: every option is called by what it is.
 * Pure: no DOM, no storage, no three.js; the page draws a build (builtCar.ts over carKit.ts's shapes), the garage
 * keeps it (05_Observe_Environment/garageStore.ts), the workshop prices it (carShop.ts) and the console sets it.
 * Paint, light and bodywork change nothing a car does. The last group does: the Performance slots (intake, exhaust
 * system, engine build, forced induction, power map, final drive, tyre compound, brakes, suspension, weight) are read
 * by carPerf.ts, which turns them into what the physics gives the car at the operator's wheel; the chassis class and
 * the stopping envelope every other car is held to stay car.ts's.
 * What breaks if it is removed? Every car is the one the fleet painted, and the garage has nothing to keep.
 */
import { VEHICLE_KINDS, type VehicleKind } from './car.ts'

/** The words of one packed build (the last two are spare and must be zero). */
export const BUILD_WORDS = 8

/** A colour of the paint booth: what it is called and its sRGB hex. */
export interface Paint { readonly name: string; readonly hex: number }
const paint = (name: string, hex: number): Paint => Object.freeze({ name, hex })

/**
 * The booth's forty-seven colours, in the order a paint index names them (index i is PAINTS[i - 1]; 0 is the colour
 * the fleet painted the car). Plain colour words: none is a maker's paint name. Indices keep their colour for ever.
 */
export const PAINTS: readonly Paint[] = Object.freeze([
  paint('crimson', 0xa4161a), paint('oxblood', 0x5a0f14), paint('signal red', 0xd62828), paint('cherry', 0xb80f2e), paint('garnet', 0x7b1e2b),
  paint('ember', 0xe85d04), paint('copper', 0xb5651d), paint('saffron', 0xf4b400), paint('sunflower', 0xffd23f), paint('sand', 0xc2b280),
  paint('lime', 0xa7c957), paint('emerald', 0x1b7f5a), paint('forest', 0x1e4d2b), paint('olive', 0x5b6236), paint('mint', 0x9ad1b9), paint('teal', 0x0f6e73),
  paint('cobalt', 0x1f4e9e), paint('royal blue', 0x2b3fa8), paint('midnight blue', 0x101b3b), paint('sky', 0x6cb4ee), paint('ice blue', 0xbfe3f0),
  paint('steel blue', 0x4a6a8a), paint('petrol', 0x16435a),
  paint('violet', 0x5e2b97), paint('plum', 0x4b1d4f), paint('lilac', 0xb79ad8), paint('magenta', 0xc2187a), paint('rose', 0xe39aae),
  paint('jet black', 0x0b0b0d), paint('graphite', 0x2e3136), paint('gunmetal', 0x4a4e54), paint('slate', 0x6b7280), paint('silver', 0xb8bcc2),
  paint('pearl white', 0xf2f1ec), paint('ivory', 0xe9e2cf), paint('chalk', 0xd9d9d6), paint('titanium', 0x8a8d8f),
  paint('espresso', 0x3b2a20), paint('walnut', 0x5c4033), paint('bronze', 0x8c6a3f), paint('champagne', 0xcdb891), paint('gold', 0xc9a227),
  paint('turquoise', 0x1fb5ad), paint('electric blue', 0x0a6cff), paint('acid green', 0x7fd614), paint('hot pink', 0xff3e8a), paint('tangerine', 0xff8a1f),
])

/** The underglow's fifteen colours (glow index i is GLOWS[i - 1]; 0 is no underglow). */
export const GLOWS: readonly Paint[] = Object.freeze([
  paint('crimson', 0xff1a2e), paint('ember', 0xff5a14), paint('amber', 0xffa81f), paint('gold', 0xffd447), paint('lime', 0xa6ff3d),
  paint('emerald', 0x1fff8f), paint('teal', 0x19e6d0), paint('cyan', 0x33d6ff), paint('ice', 0xbfeaff), paint('cobalt', 0x2f6bff),
  paint('violet', 0x8a4dff), paint('magenta', 0xff3dd0), paint('pink', 0xff6fa8), paint('white', 0xf4f6ff), paint('warm white', 0xffe2b8),
])

/** The cabin light's seven colours (cabinGlow index i is CABIN_GLOWS[i - 1]; 0 is none). */
export const CABIN_GLOWS: readonly Paint[] = Object.freeze([
  paint('crimson', 0xff2a3a), paint('amber', 0xffa030), paint('ice', 0xbfe6ff), paint('cobalt', 0x3a70ff), paint('violet', 0x9a5cff),
  paint('emerald', 0x2aff98), paint('white', 0xfff4e6),
])

const names = (list: readonly Paint[]): string[] => list.map((p) => p.name)

/** The sections a card lists the slots under, in the order it shows them. */
export const BUILD_GROUPS = Object.freeze(['Paint', 'Wheels', 'Stance', 'Body', 'Lights', 'Vinyl', 'Performance'] as const)
export type BuildGroup = (typeof BUILD_GROUPS)[number]

interface SlotSpec {
  /** Which word of the packed build, the first bit and how many bits. */
  readonly at: readonly [word: number, shift: number, bits: number]
  readonly group: BuildGroup
  /** What the slot is called on a card and at the console. */
  readonly label: string
  /** Its options by index: option 0 is the car as it came. */
  readonly options: readonly string[]
  /** A colour slot: its options are swatches of this palette (index i is palette[i - 1]). */
  readonly palette?: readonly Paint[]
}

const slot = (word: number, shift: number, bits: number, group: BuildGroup, label: string, options: readonly string[], palette?: readonly Paint[]): SlotSpec => {
  if (options.length > 1 << bits) throw new Error(`${label}: ${options.length} options do not fit ${bits} bits`)
  return Object.freeze({ at: Object.freeze([word, shift, bits] as const), group, label, options: Object.freeze([...options]), ...(palette && { palette }) })
}

/**
 * Every slot of a build: where its bits are, the section it is listed under, its name and its options. A slot's
 * place and an option's index never change once shipped (a saved build and a written code remember them); a new
 * option joins at the end of its slot, a new slot takes spare bits.
 */
export const BUILD_SLOTS = Object.freeze({
  // Word 0: the paint, the trim, the glass and the cabin.
  paint: slot(0, 0, 6, 'Paint', 'Colour', ['factory', ...names(PAINTS)], PAINTS),
  finish: slot(0, 6, 3, 'Paint', 'Finish', ['gloss', 'metallic', 'pearl', 'candy', 'satin', 'matte', 'chrome', 'colour shift']),
  accent: slot(0, 9, 6, 'Paint', 'Second colour', ['matched', ...names(PAINTS)], PAINTS),
  twoTone: slot(0, 15, 3, 'Paint', 'Two-tone', ['none', 'roof', 'lower body', 'bonnet and boot', 'nose fade', 'tail fade', 'upper half']),
  trim: slot(0, 18, 2, 'Paint', 'Trim', ['black', 'body colour', 'chrome', 'carbon weave']),
  glass: slot(0, 20, 3, 'Paint', 'Glass', ['factory', 'graphite', 'bronze', 'cobalt mirror', 'crimson mirror', 'gold mirror', 'emerald mirror', 'chrome mirror']),
  cabin: slot(0, 23, 3, 'Paint', 'Cabin', ['graphite', 'oxblood', 'saddle', 'ivory', 'cobalt', 'forest', 'plum', 'carbon weave']),
  // Word 1: the wheels and the stance.
  rim: slot(1, 0, 5, 'Wheels', 'Rim', ['factory disc', 'five spoke', 'split five spoke', 'six spoke', 'seven spoke twist', 'ten spoke', 'mesh', 'turbine', 'tri blade', 'deep dish', 'wire', 'monoblock', 'star', 'directional blade', 'steel', 'aero disc']),
  rimSize: slot(1, 5, 3, 'Wheels', 'Rim size', ['factory', '18 inch', '19 inch', '20 inch', '22 inch', '24 inch', '26 inch']),
  rimFinish: slot(1, 8, 3, 'Wheels', 'Rim finish', ['silver', 'gloss black', 'gunmetal', 'chrome', 'gold', 'bronze', 'white', 'body colour']),
  rimLip: slot(1, 11, 2, 'Wheels', 'Rim lip', ['none', 'polished', 'crimson', 'gold']),
  tyre: slot(1, 13, 2, 'Wheels', 'Tyre wall', ['plain', 'whitewall', 'white stripe', 'red stripe']),
  caliper: slot(1, 15, 3, 'Wheels', 'Calipers', ['factory', 'red', 'yellow', 'blue', 'green', 'orange', 'silver', 'black']),
  cap: slot(1, 18, 2, 'Wheels', 'Centre cap', ['fixed', 'spinner', 'floating', 'three-ear hub']),
  ride: slot(1, 20, 3, 'Stance', 'Ride height', ['factory', 'lowered', 'low', 'slammed', 'raised', 'lifted']),
  camber: slot(1, 23, 2, 'Stance', 'Camber', ['none', 'mild', 'deep', 'extreme']),
  track: slot(1, 25, 2, 'Stance', 'Track', ['factory', 'flush', 'wide', 'extra wide']),
  // Word 2: the body kit.
  frontBumper: slot(2, 0, 3, 'Body', 'Front bumper', ['factory', 'lip', 'splitter', 'air dam', 'canards', 'bull bar', 'skid plate']),
  rearBumper: slot(2, 3, 3, 'Body', 'Rear bumper', ['factory', 'valance', 'diffuser', 'finned diffuser', 'step bar']),
  skirts: slot(2, 6, 2, 'Body', 'Side skirts', ['none', 'sill', 'deep skirt', 'running board']),
  bonnet: slot(2, 8, 3, 'Body', 'Bonnet', ['factory', 'power bulge', 'scoop', 'twin vents', 'cowl', 'louvres']),
  spoiler: slot(2, 11, 4, 'Body', 'Spoiler', ['none', 'lip', 'ducktail', 'low wing', 'pedestal wing', 'high wing', 'twin-plane wing', 'swan-neck wing', 'roof spoiler', 'roof wing', 'whale tail']),
  roof: slot(2, 15, 3, 'Body', 'Roof', ['none', 'scoop', 'rails', 'cargo box', 'light bar', 'fin']),
  flares: slot(2, 18, 2, 'Body', 'Arches', ['factory', 'arch trims', 'bolt-on flares', 'wide body']),
  exhaust: slot(2, 20, 3, 'Body', 'Exhaust tips', ['hidden', 'single', 'twin', 'quad', 'centre twin', 'side exit', 'stacks']),
  partFinish: slot(2, 23, 2, 'Body', 'Kit finish', ['body colour', 'gloss black', 'carbon weave', 'second colour']),
  // Word 3: the lights.
  headlamp: slot(3, 0, 3, 'Lights', 'Head lamps', ['factory', 'cool white', 'ice blue', 'selective yellow', 'amber', 'lilac', 'mint']),
  tailLamp: slot(3, 3, 2, 'Lights', 'Tail lamps', ['factory', 'smoked', 'clear lens', 'light bar']),
  running: slot(3, 5, 2, 'Lights', 'Running lights', ['none', 'white brow', 'amber brow', 'glow brow']),
  glow: slot(3, 7, 4, 'Lights', 'Underglow', ['none', ...names(GLOWS)], GLOWS),
  glowMode: slot(3, 11, 2, 'Lights', 'Underglow mode', ['steady', 'breathing', 'pulse', 'chase']),
  cabinGlow: slot(3, 13, 3, 'Lights', 'Cabin light', ['none', ...names(CABIN_GLOWS)], CABIN_GLOWS),
  // Word 4: two layers of vinyl, the second over the first.
  vinyl: slot(4, 0, 5, 'Vinyl', 'Vinyl', ['none', 'twin stripes', 'centre stripe', 'offset stripe', 'side stripe', 'rocker stripe', 'side sweep', 'slash', 'checker band', 'flame lick', 'nose fade', 'hex fade', 'pinstripe', 'circuit trace', 'harlequin', 'chevrons', 'roundel', 'wing hashes', 'scallops', 'rain']),
  vinylColour: slot(4, 5, 6, 'Vinyl', 'Vinyl colour', ['contrast', ...names(PAINTS)], PAINTS),
  vinylFinish: slot(4, 11, 2, 'Vinyl', 'Vinyl finish', ['gloss', 'matte', 'metallic', 'reflective']),
  vinyl2: slot(4, 13, 5, 'Vinyl', 'Second vinyl', ['none', 'twin stripes', 'centre stripe', 'offset stripe', 'side stripe', 'rocker stripe', 'side sweep', 'slash', 'checker band', 'flame lick', 'nose fade', 'hex fade', 'pinstripe', 'circuit trace', 'harlequin', 'chevrons', 'roundel', 'wing hashes', 'scallops', 'rain']),
  vinyl2Colour: slot(4, 18, 6, 'Vinyl', 'Second vinyl colour', ['contrast', ...names(PAINTS)], PAINTS),
  vinyl2Finish: slot(4, 24, 2, 'Vinyl', 'Second vinyl finish', ['gloss', 'matte', 'metallic', 'reflective']),
  // Word 5: what the car does (carPerf.ts turns these into its power, its grip, its brakes, its mass and its springs).
  // The only slots that change how a car drives and sounds; everything above is paint, light and bodywork.
  intake: slot(5, 0, 2, 'Performance', 'Intake', ['factory', 'panel filter', 'cold air intake', 'individual throttle bodies']),
  exhaustSystem: slot(5, 2, 2, 'Performance', 'Exhaust system', ['factory', 'sport exhaust', 'straight-through exhaust', 'race exhaust']),
  engine: slot(5, 4, 2, 'Performance', 'Engine build', ['factory', 'ported head and cams', 'forged internals', 'stroker build']),
  boost: slot(5, 6, 2, 'Performance', 'Forced induction', ['factory', 'turbocharger kit', 'twin turbocharger kit', 'supercharger kit']),
  map: slot(5, 8, 2, 'Performance', 'Power map', ['factory', 'street map', 'sport map', 'race map']),
  finalDrive: slot(5, 10, 2, 'Performance', 'Final drive', ['factory', 'short ratio', 'long ratio']),
  compound: slot(5, 12, 2, 'Performance', 'Tyre compound', ['touring', 'sport', 'semi-slick', 'slick']),
  brakes: slot(5, 14, 2, 'Performance', 'Brakes', ['factory', 'sport pads', 'big brake kit', 'race brakes']),
  springs: slot(5, 16, 2, 'Performance', 'Suspension', ['factory', 'sport springs', 'coilovers', 'race coilovers']),
  weight: slot(5, 18, 2, 'Performance', 'Weight', ['factory', 'stripped cabin', 'light panels', 'race shell']),
} as const satisfies Record<string, SlotSpec>)

export type BuildSlot = keyof typeof BUILD_SLOTS
/** A build: one index per slot, each within its slot's options. */
export type Build = { readonly [S in BuildSlot]: number }

/** The slots in the order the catalogue lists them. */
export const BUILD_SLOT_NAMES: readonly BuildSlot[] = Object.freeze(Object.keys(BUILD_SLOTS) as BuildSlot[])

const spec = (s: BuildSlot): SlotSpec => BUILD_SLOTS[s]

/** The car as it came: every slot 0. */
export const STOCK: Build = Object.freeze(Object.fromEntries(BUILD_SLOT_NAMES.map((s) => [s, 0])) as Record<BuildSlot, number>)

/** Whether `b` is the car as it came. */
export const isStock = (b: Build): boolean => BUILD_SLOT_NAMES.every((s) => b[s] === 0)

/** Whether two builds wear the same thing in every slot. */
export const sameBuild = (a: Build, b: Build): boolean => a === b || BUILD_SLOT_NAMES.every((s) => a[s] === b[s])

/** How many options slot `s` has (its indices are 0 … count − 1). */
export const optionCount = (s: BuildSlot): number => spec(s).options.length

/** What option `value` of slot `s` is called, or '' for an index the slot does not have. */
export const optionName = (s: BuildSlot, value: number): string => spec(s).options[value] ?? ''

// ---------------------------------------------------------------- which body takes what

/**
 * The five families the eleven kinds fall into, by what their bodies can carry: a saloon has a boot lid for a wing, a
 * wagon a roof edge for a spoiler, a hauler a cab and a bed, a shuttle only its skirts and a lip, and a robot nothing
 * to bolt to at all. Paint, glass, wheels, lights and vinyl fit every body.
 */
export type BodyFamily = 'saloon' | 'wagon' | 'hauler' | 'shuttle' | 'robot'
export const BODY_FAMILY: Readonly<Record<VehicleKind['id'], BodyFamily>> = Object.freeze({
  sedan: 'saloon', coupe: 'saloon', suv: 'wagon', van: 'wagon', utility: 'hauler', truck: 'hauler', pod: 'shuttle', coach: 'shuttle',
  courier: 'robot', agv: 'robot', forklift: 'robot',
})

/** The slots a body family may not take every option of, and the options (other than 0) it takes. A slot not named takes all of its options. */
type FitTable = Readonly<Partial<Record<BuildSlot, readonly number[]>>>
const NONE: readonly number[] = Object.freeze([])
const KIT_SLOTS = ['frontBumper', 'rearBumper', 'skirts', 'bonnet', 'spoiler', 'roof', 'flares', 'exhaust'] as const
const noKit = (): Record<(typeof KIT_SLOTS)[number], readonly number[]> => Object.fromEntries(KIT_SLOTS.map((s) => [s, NONE])) as Record<(typeof KIT_SLOTS)[number], readonly number[]>

const FAMILY_FITS: Readonly<Record<BodyFamily, FitTable>> = Object.freeze({
  saloon: { frontBumper: [1, 2, 3, 4], rearBumper: [1, 2, 3], skirts: [1, 2], spoiler: [1, 2, 3, 4, 5, 6, 7, 10], roof: [1, 2, 3, 5], exhaust: [1, 2, 3, 4, 5] },
  wagon: { frontBumper: [1, 3, 5, 6], rearBumper: [1, 2, 4], bonnet: [1, 2, 3], spoiler: [8, 9], roof: [2, 3, 4, 5], exhaust: [1, 2, 5] },
  hauler: { frontBumper: [5, 6], rearBumper: [4], skirts: [3], bonnet: NONE, spoiler: NONE, roof: [4], flares: [1, 2], exhaust: [1, 5, 6] },
  // Electric and low to the kerb: a lip, a valance and a sill, and nothing that burns or lifts.
  shuttle: { ...noKit(), frontBumper: [1], rearBumper: [1], skirts: [1], partFinish: NONE, ride: [1, 2], camber: [1], track: [1] },
  // Paint, light and wheels only: there is no bonnet, boot or sill to bolt to, and its wheels stay where they turn.
  robot: { ...noKit(), partFinish: NONE, ride: NONE, camber: NONE, track: NONE },
})
/** The performance slots an engine that burns fuel takes and an electric motor does not: there is nothing to breathe through. */
const BURNS = Object.freeze({ intake: NONE, exhaustSystem: NONE, engine: NONE, boost: NONE })
/**
 * What one kind takes besides its family's table: the coach's flat roof edge carries a spoiler, and the four electric
 * kinds (carSound.ts KIND_POWERTRAIN: the pod and the three robots) take no intake, exhaust system, engine build or
 * forced induction. Their power map, final drive, tyres, brakes, springs and weight are every car's.
 */
const KIND_FITS: Readonly<Partial<Record<VehicleKind['id'], FitTable>>> = Object.freeze({
  coach: { spoiler: [8] },
  pod: BURNS, courier: BURNS, agv: BURNS, forklift: BURNS,
})

const KIND_IDS: ReadonlySet<string> = new Set(VEHICLE_KINDS.map((k) => k.id))

/**
 * Whether a car of `kind` takes option `value` of slot `s`. Option 0 (as the car came) fits every body; an index the
 * slot does not have fits none; an unknown kind is read as the sedan.
 */
export function fits(kind: VehicleKind['id'], s: BuildSlot, value: number): boolean {
  if (!Object.hasOwn(BUILD_SLOTS, s) || !Number.isInteger(value) || value < 0 || value >= optionCount(s)) return false
  if (value === 0) return true
  const id = KIND_IDS.has(kind) ? kind : 'sedan'
  const allowed = KIND_FITS[id]?.[s] ?? FAMILY_FITS[BODY_FAMILY[id]][s]
  return allowed === undefined || allowed.includes(value)
}

/** The options of slot `s` a car of `kind` takes, 0 first. */
export function optionsFor(kind: VehicleKind['id'], s: BuildSlot): number[] {
  const out: number[] = []
  for (let v = 0; v < optionCount(s); v++) if (fits(kind, s, v)) out.push(v)
  return out
}

/** `b` as a car of `kind` wears it: every option that body cannot take put back to 0. The same object when all fit. */
export function fitBuild(b: Build, kind: VehicleKind['id']): Build {
  let out: Record<BuildSlot, number> | null = null
  for (const s of BUILD_SLOT_NAMES) {
    if (fits(kind, s, b[s])) continue
    out ??= { ...b }
    out[s] = 0
  }
  return out ? Object.freeze(out) : b
}

// ---------------------------------------------------------------- reading and writing a build

/** A value as a build, or null: a record with every slot an index its slot has (a missing slot is 0; an unknown key is refused). */
export function validateBuild(value: unknown): Build | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const rec = value as Record<string, unknown>
  for (const key of Object.keys(rec)) if (!Object.hasOwn(BUILD_SLOTS, key)) return null
  const out = {} as Record<BuildSlot, number>
  for (const s of BUILD_SLOT_NAMES) {
    const v = rec[s] ?? 0
    if (typeof v !== 'number' || !Number.isInteger(v) || v < 0 || v >= optionCount(s)) return null
    out[s] = v
  }
  return Object.freeze(out)
}

/**
 * `b` with slot `s` at `value`, or null when the slot has no such option or, with a `kind`, that body cannot take it.
 * The same object when nothing changes.
 */
export function withBuildSlot(b: Build, s: BuildSlot, value: number, kind?: VehicleKind['id']): Build | null {
  if (!Object.hasOwn(BUILD_SLOTS, s) || !Number.isInteger(value) || value < 0 || value >= optionCount(s)) return null
  if (kind !== undefined && !fits(kind, s, value)) return null
  return b[s] === value ? b : Object.freeze({ ...b, [s]: value })
}

/** The build's BUILD_WORDS words (unsigned 32-bit), spare bits zero. */
export function packBuild(b: Build): number[] {
  const words = new Array<number>(BUILD_WORDS).fill(0)
  for (const s of BUILD_SLOT_NAMES) {
    const [w, shift] = spec(s).at
    words[w] = (words[w] | (b[s] << shift)) >>> 0
  }
  return words
}

/** The bits of each word some slot owns. */
const USED: readonly number[] = (() => {
  const used = new Array<number>(BUILD_WORDS).fill(0)
  for (const s of BUILD_SLOT_NAMES) {
    const [w, shift, bits] = spec(s).at
    const mask = (((1 << bits) - 1) << shift) >>> 0
    if ((used[w] & mask) !== 0) throw new Error(`build slot ${s} overlaps another in word ${w}`)
    used[w] = (used[w] | mask) >>> 0
  }
  return Object.freeze(used)
})()

/** The build `words` pack, or null: not BUILD_WORDS unsigned words, a spare bit set, or an index its slot does not have. */
export function unpackBuild(words: ArrayLike<number> | null | undefined): Build | null {
  if (!words || words.length !== BUILD_WORDS) return null
  const out = {} as Record<BuildSlot, number>
  for (let w = 0; w < BUILD_WORDS; w++) {
    const v = words[w]
    if (!Number.isInteger(v) || v < 0 || v > 0xffffffff || ((v & ~USED[w]) >>> 0) !== 0) return null
  }
  for (const s of BUILD_SLOT_NAMES) {
    const [w, shift, bits] = spec(s).at
    const v = (words[w] >>> shift) & ((1 << bits) - 1)
    if (v >= optionCount(s)) return null
    out[s] = v
  }
  return Object.freeze(out)
}

// ---------------------------------------------------------------- the code

/** Crockford's base 32 without I, L, O and U, as the wardrobe's code uses: nothing in it reads as another symbol. */
const CODE_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'
/** Every build code begins with this, so nobody pastes a look's code into the garage or a build's into the wardrobe. */
export const BUILD_CODE_PREFIX = 'CN'

/** CRC-8 (polynomial 0x07) over the words' bytes, high byte first. */
function crc8(words: readonly number[]): number {
  let crc = 0
  for (const word of words) {
    for (let shift = 24; shift >= 0; shift -= 8) {
      crc ^= (word >>> shift) & 0xff
      for (let i = 0; i < 8; i++) crc = crc & 0x80 ? ((crc << 1) ^ 0x07) & 0xff : (crc << 1) & 0xff
    }
  }
  return crc
}

/** Symbols for `k` words and their check: 32 k + 8 bits, five to a symbol. */
const codeChars = (k: number): number => Math.ceil((32 * k + 8) / 5)

/**
 * The build as a short code parseBuildCode reads back exactly: "CN" and then the words up to the last that is not
 * zero with a check over them, in groups of five symbols ("CN-0" is the car as it came).
 */
export function formatBuildCode(b: Build): string {
  const words = packBuild(b)
  let k = BUILD_WORDS
  while (k > 0 && words[k - 1] === 0) k--
  if (k === 0) return `${BUILD_CODE_PREFIX}-0`
  let bits = 0n
  for (let i = 0; i < k; i++) bits = (bits << 32n) | BigInt(words[i])
  bits = (bits << 8n) | BigInt(crc8(words.slice(0, k)))
  let text = ''
  for (let i = 0; i < codeChars(k); i++) {
    text = CODE_ALPHABET[Number(bits & 31n)] + text
    bits >>= 5n
  }
  return `${BUILD_CODE_PREFIX}-${text.match(/.{1,5}/g)!.join('-')}`
}

/**
 * The build a code names, or null: "CN" (case, dashes and spaces ignored), then either a lone 0 or the symbols of one
 * to BUILD_WORDS words whose last is not zero, leading bits zero, the check matching, and words that unpack to a build.
 */
export function parseBuildCode(text: string): Build | null {
  if (typeof text !== 'string' || text.length > 96) return null
  const clean = text.toUpperCase().replace(/[\s-]/g, '')
  if (!clean.startsWith(BUILD_CODE_PREFIX)) return null
  const body = clean.slice(BUILD_CODE_PREFIX.length)
  if (body === '0') return STOCK
  let k = 0
  for (let n = 1; n <= BUILD_WORDS; n++) if (codeChars(n) === body.length) k = n
  if (k === 0) return null
  let bits = 0n
  for (const ch of body) {
    const v = CODE_ALPHABET.indexOf(ch)
    if (v < 0) return null
    bits = (bits << 5n) | BigInt(v)
  }
  if (bits >> BigInt(32 * k + 8) !== 0n) return null
  const words = new Array<number>(BUILD_WORDS).fill(0)
  for (let i = 0; i < k; i++) words[i] = Number((bits >> BigInt(8 + 32 * (k - 1 - i))) & 0xffffffffn)
  if (words[k - 1] === 0 || crc8(words.slice(0, k)) !== Number(bits & 0xffn)) return null
  return unpackBuild(words)
}

// ---------------------------------------------------------------- presets and a seeded build

/** Named builds: a starting point for a body, fitted to it (fitBuild) when it is taken. */
export interface BuildPreset { readonly id: string; readonly name: string; readonly build: Build }

const preset = (id: string, name: string, over: Partial<Record<BuildSlot, number>>): BuildPreset => {
  const build = validateBuild({ ...STOCK, ...over })
  if (!build) throw new Error(`preset ${id} is not a build`)
  return Object.freeze({ id, name, build })
}
const P = (name: string): number => PAINTS.findIndex((p) => p.name === name) + 1
const G = (name: string): number => GLOWS.findIndex((p) => p.name === name) + 1

/** The eight presets, in the order the card shows them. */
export const BUILD_PRESETS: readonly BuildPreset[] = Object.freeze([
  preset('stock', 'Factory', {}),
  preset('executive', 'Executive', { paint: P('jet black'), finish: 1, trim: 2, glass: 1, cabin: 2, rim: 5, rimSize: 2, rimFinish: 3, ride: 1, exhaust: 2, headlamp: 1, running: 1 }),
  preset('crimson-noir', 'Crimson noir', { paint: P('jet black'), finish: 0, accent: P('crimson'), twoTone: 1, trim: 0, glass: 4, cabin: 1, rim: 2, rimSize: 3, rimFinish: 1, rimLip: 2, caliper: 1, ride: 2, track: 1, frontBumper: 1, skirts: 1, rearBumper: 1, spoiler: 1, exhaust: 2, partFinish: 1, glow: G('crimson'), glowMode: 1, cabinGlow: 1, running: 3, vinyl: 12, vinylColour: P('crimson') }),
  preset('track', 'Track day', { paint: P('pearl white'), accent: P('signal red'), rim: 6, rimSize: 2, rimFinish: 5, caliper: 1, ride: 2, camber: 1, track: 2, frontBumper: 4, rearBumper: 3, skirts: 2, bonnet: 3, spoiler: 7, flares: 2, exhaust: 4, partFinish: 2, headlamp: 3, vinyl: 1, vinylColour: P('signal red'), vinyl2: 17, vinyl2Colour: P('jet black') }),
  preset('show', 'Show night', { paint: P('violet'), finish: 3, accent: P('magenta'), glass: 7, cabin: 3, rim: 9, rimSize: 5, rimFinish: 3, rimLip: 1, tyre: 1, cap: 1, ride: 3, camber: 2, track: 3, frontBumper: 1, skirts: 2, rearBumper: 1, flares: 3, exhaust: 3, glow: G('violet'), glowMode: 3, cabinGlow: 5, tailLamp: 2, running: 3, vinyl: 9, vinylColour: P('gold'), vinylFinish: 2 }),
  preset('chameleon', 'Colour shift', { paint: P('teal'), finish: 7, accent: P('violet'), trim: 1, glass: 3, rim: 13, rimSize: 3, rimFinish: 2, ride: 1, spoiler: 2, exhaust: 2, headlamp: 2, glow: G('teal') }),
  preset('overland', 'Overland', { paint: P('olive'), finish: 5, trim: 0, rim: 14, rimSize: 1, rimFinish: 1, tyre: 2, ride: 5, track: 2, frontBumper: 5, rearBumper: 4, skirts: 3, roof: 4, flares: 2, exhaust: 5, headlamp: 3, vinyl: 5, vinylColour: P('sand'), vinylFinish: 1 }),
  preset('heritage', 'Heritage', { paint: P('emerald'), finish: 1, accent: P('ivory'), twoTone: 1, trim: 2, cabin: 2, rim: 10, rimSize: 1, rimFinish: 3, tyre: 1, cap: 3, exhaust: 2, headlamp: 3, vinyl: 12, vinylColour: P('gold'), vinylFinish: 2 }),
])

/** The preset of that id, or null. */
export const presetById = (id: string): BuildPreset | null => BUILD_PRESETS.find((p) => p.id === id) ?? null

/** A 32-bit mix (the finaliser of a well-known public-domain hash): the same number in, the same number out. */
function mix(x: number): number {
  let h = x >>> 0
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b)
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35)
  return (h ^ (h >>> 16)) >>> 0
}

/**
 * The build seed `seed` gives a car of `kind`: every slot drawn from the options that body takes, with the kit and
 * the vinyls each fitted about half the time, so a drawn build looks like somebody chose it. The same seed and kind
 * always give the same build.
 */
export function buildFromSeed(seed: number, kind: VehicleKind['id']): Build {
  const out = {} as Record<BuildSlot, number>
  let n = mix((Number.isFinite(seed) ? Math.floor(seed) : 0) ^ 0x9e3779b9)
  const draw = (count: number): number => { n = mix(n + 0x6d2b79f5); return n % count }
  const OFTEN_STOCK: ReadonlySet<BuildSlot> = new Set<BuildSlot>(['twoTone', 'vinyl', 'vinyl2', 'roof', 'bonnet', 'flares', 'cap', 'camber', 'rimLip', 'tyre', 'cabinGlow', 'running', 'glow', 'glowMode'])
  for (const s of BUILD_SLOT_NAMES) {
    const options = optionsFor(kind, s)
    const stock = OFTEN_STOCK.has(s) && draw(2) === 0
    out[s] = stock ? 0 : options[draw(options.length)]
  }
  return Object.freeze(out)
}

// ---------------------------------------------------------------- words

/** The slot a word names: its key in any case, or its label ("rim size", "Rim size"), or null. */
export function slotByName(word: string): BuildSlot | null {
  const w = word.trim().toLowerCase().replace(/[\s_-]+/g, '')
  for (const s of BUILD_SLOT_NAMES) if (s.toLowerCase() === w || spec(s).label.toLowerCase().replace(/[\s_-]+/g, '') === w) return s
  return null
}

/** The option of slot `s` a word names: its index, or its name in any case with or without its spaces; −1 for neither. */
export function optionByName(s: BuildSlot, word: string): number {
  const w = word.trim().toLowerCase()
  if (/^\d{1,3}$/.test(w)) { const v = Number(w); return v < optionCount(s) ? v : -1 }
  const flat = w.replace(/[\s_-]+/g, '')
  return spec(s).options.findIndex((o) => o.replace(/[\s_-]+/g, '') === flat)
}

/** The build in words, a line a section: only what differs from the car as it came ("factory" alone when nothing does). */
export function describeBuild(b: Build): string[] {
  const lines: string[] = []
  for (const group of BUILD_GROUPS) {
    const parts = BUILD_SLOT_NAMES.filter((s) => spec(s).group === group && b[s] !== 0).map((s) => `${spec(s).label.toLowerCase()} ${optionName(s, b[s])}`)
    if (parts.length) lines.push(`${group}: ${parts.join(', ')}`)
  }
  return lines.length ? lines : ['factory: nothing changed']
}

// ---------------------------------------------------------------- colours

/** A paint index's sRGB hex: the booth's colour, or `factory` (the fleet's own paint for that car) for index 0. */
export const paintHex = (index: number, factory: number): number => (index > 0 ? PAINTS[index - 1]?.hex ?? factory : factory)

/** Relative luminance of an sRGB hex, 0 black … 1 white. */
export function luminance(hex: number): number {
  const lin = (c: number): number => { const v = c / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }
  return 0.2126 * lin((hex >> 16) & 255) + 0.7152 * lin((hex >> 8) & 255) + 0.0722 * lin(hex & 255)
}

/**
 * The second colour a build paints with: its accent, or, matched (0), one made from the paint: lighter for a dark
 * paint and darker for a light one, so a two-tone or a pearl always shows.
 */
export function accentHex(b: Build, factory: number): number {
  if (b.accent > 0) return PAINTS[b.accent - 1].hex
  const base = paintHex(b.paint, factory)
  const lift = luminance(base) < 0.2
  const ch = (c: number): number => Math.round(lift ? c + (255 - c) * 0.45 : c * 0.4)
  return (ch((base >> 16) & 255) << 16) | (ch((base >> 8) & 255) << 8) | ch(base & 255)
}

/** A vinyl layer's colour: its own, or, contrast (0), near-white on a dark paint and near-black on a light one. */
export function vinylHex(index: number, base: number): number {
  if (index > 0) return PAINTS[index - 1]?.hex ?? 0xf2f1ec
  return luminance(base) < 0.25 ? 0xf2f1ec : 0x0b0b0d
}
