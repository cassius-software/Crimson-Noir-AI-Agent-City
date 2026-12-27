// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is what a person may look like: a body, its figure (the eight body sliders of
 * humanoid.ts: stature, mass, muscle, shoulders, hips, legs, posture, head), its face (the seven face sliders: brow,
 * jaw, chin, cheek, nose, eyes, lips; an age; a skin undertone; a hair style), an outfit and its colours chosen from
 * the city's own business-casual wardrobe (its outer layer a jacket, shirt sleeves or a coat; a trim on the lapels,
 * the collar and the cuffs; a scarf), packed into the four words the crowd shader reads (the look word, the figure
 * word, the face word and the wardrobe word). The wardrobe is closed by construction: every slot is an index into the
 * four bodies crowd.ts draws, the optional pieces it carries (a tie, a bag, a cup, the hair in its styles, glasses,
 * the face itself, a coat, a scarf), the colour palettes it already paints people with and the steps of each slider, so no stored value, no
 * typed command and no shared code can dress anyone in anything outside this catalogue. Those four words are
 * the first of a look genome of sixteen (LOOK_WORDS): the words after them hold what the catalogue has grown since
 * (word 4, the skin word: the ten tones of the Monk Skin Tone Scale beside the eight older ones, vitiligo, freckles;
 * word 5, the cloth word: the weaves, the cuts and the hair's highlights; word 6, the accessory word: the shoe's style,
 * the frames' finish, a watch, a lapel pin; words 7 and 8, the tattoo words: a design on each hand, the neck and the
 * nape, and their ink, then the forearms, a calf and an ankle, from the tables of tattoo.ts; word 9, the makeup word:
 * the eyes' colours, the lips, the eye makeup and the blush; word 10, the marks word: a mole, a scar, a birthmark and
 * the studs), and every field of them is 0 for "as before", so a look of the older layouts is the same look with those words
 * zero, its code is the same code, and the crowd draws it the same. The same module
 * reproduces the choice the shader's hash makes for an agent (lookFromSeed), so a returning visitor's look and an
 * agent's hashed look are the same kind of record; a short code with a checksum lets a look be written down and
 * shared; describeLook is the console's view of it. A look kept before the layers existed (twenty-nine slots, a
 * twenty-one-symbol code), before the face (twenty slots, a fifteen-symbol code) or before the figure (fourteen
 * slots, an eight-symbol code) is upgraded on the way in: the wardrobe to the jacket, a matching trim and no scarf,
 * the face to the base face, a height and build to a stature and a mass. Pure: no DOM, no GPU, no clock, no randomness.
 * What breaks if it is removed? The customizer would have no catalogue, nothing could be saved or shared, and the
 * crowd's per-agent attributes would have no agreed bit layout to carry.
 */
import { HEIGHT_BASE, SKIRT_CUT, TROUSER_CUT, heelPose, shapeFactors, type BodyShape, type FaceShape } from './humanoid.ts'
import { TATTOO_INK, TATTOO_INKS, TATTOO_MOTIFS, TATTOO_STREET_SETS, TATTOO_STUDIO_LINES, TATTOO_ZONES } from './tattoo.ts'

/** The four bodies crowd.ts draws, in draw-list order (an agent's hashed body is its index modulo four). */
export const LOOK_BODIES = ['suit', 'smart casual', 'pantsuit', 'skirt suit'] as const
export type LookBody = 0 | 1 | 2 | 3

/**
 * The bit each optional piece has in the crowd's per-person mask (humanoid.ts PIECE); bit 0 is "no option". The hair
 * is pieces (the cap, long hair, a bob, a bun) chosen by the hair style; `face` is the features, which the eye pass
 * draws and the shadow pass leaves out.
 */
export const LOOK_PIECE_BIT = Object.freeze({
  tie: 1, bag: 2, cup: 3, longHair: 4, glasses: 5, hairCap: 6, bob: 7, bun: 8, face: 9, coat: 10, scarf: 11,
  volume: 12, topBun: 13, ponytail: 14, wrap: 15, turban: 16, hat: 17, brim: 18,
  beard: 19, aidL: 20, aidR: 21, coilL: 22, coilR: 23,
})

/**
 * The crowd's colour palettes, verbatim (crowd.ts `PALETTE`, pinned by look.test.ts against the source). Every
 * cloth is a business-casual one: suits, blazers, chinos, shirts, blouses, skirts, office shoes, a bag's leather.
 * `skin` is the eight tones the crowd wore first; `monk` the ten of the Monk Skin Tone Scale (Dr. Ellis Monk, published
 * by Google under CC BY 4.0: NOTICE.md), lightest to deepest, which the hashed crowd is drawn from and which carry
 * the skin slot past the older tones (options 8 to 17).
 */
export const LOOK_PALETTE = Object.freeze({
  skin: Object.freeze([0xf3d2b8, 0xe8b894, 0xd29f79, 0xb97f5a, 0x9a6444, 0x7a4a31, 0x5c3522, 0xe5c0a0]),
  monk: Object.freeze([0xf6ede4, 0xf3e7db, 0xf7ead0, 0xeadaba, 0xd7bd96, 0xa07e56, 0x825c43, 0x604134, 0x3a312a, 0x292420]),
  hair: Object.freeze([0x1b1512, 0x2a1d14, 0x3b2618, 0x5e3c24, 0x7a3a1f, 0xb8935a, 0x8a6a48, 0x9c9a96]),
  iris: Object.freeze([0x3b2314, 0x5a3a22, 0x2a1a12, 0x4a6a4a, 0x5a7a9a, 0x7a5a3a]),
  suits: Object.freeze([0x1f2a44, 0x33363b, 0x5b6068, 0x1a1a1c, 0x4a3b2e, 0x2d4a73, 0x3d4550]),
  blazers: Object.freeze([0x9c7a54, 0x243352, 0x6e7278, 0x5a5e3f, 0x5e2530, 0xd8cfbf, 0x44464a]),
  chinos: Object.freeze([0xb09a74, 0x6a6d70, 0x2a3448, 0x222222, 0xcfc6b2, 0x6b5a45]),
  shirts: Object.freeze([0xf2f2ef, 0xc8d8ec, 0xecd4d8, 0xd6d0e6, 0xdadcde, 0xe9ecf2]),
  casualShirts: Object.freeze([0xf2f2ef, 0x9fb7d6, 0xd9c7a8, 0x2e3a4a, 0xb9c4b0, 0xe0e0e0]),
  ties: Object.freeze([0x1c2c4c, 0x6a1e2a, 0x234a36, 0x55585c, 0x3a5f9a, 0x2b2b2e]),
  womenBlazers: Object.freeze([0x1f2a44, 0x2a2a2d, 0x8a2f3a, 0xe8e2d6, 0x6b7a8f, 0xb58b63, 0x3f5e5a]),
  womenTops: Object.freeze([0xe8e2d6, 0x1f2a44, 0x7d4e57, 0x5f6f82, 0xc8a27a, 0x2a2a2d]),
  darkTrousers: Object.freeze([0x1c1c1e, 0x2a3040, 0x3a3c40]),
  blouses: Object.freeze([0xf5f2ea, 0xefe6d2, 0xd2e6dc, 0xe8a894, 0xc9d6ea, 0xe7c9d3]),
  skirts: Object.freeze([0x1f2a44, 0x33363b, 0x1a1a1c, 0x5e2530, 0x9c7a54, 0x6e7278]),
  menShoes: Object.freeze([0x141414, 0x3a2618, 0x2a1a12]),
  casualShoes: Object.freeze([0x3a2618, 0x7a5230, 0x5a4636, 0x1c1c1c]),
  womenShoes: Object.freeze([0x141414, 0x3e1a1c, 0x7a5230, 0x2a2a3a]),
  bags: Object.freeze([0x1c1712, 0x4a2e1c, 0x2a2a2a, 0x6a4a30]),
  coats: Object.freeze([0x2b2b2e, 0x1f2a44, 0x4a3b2e, 0xb59a72, 0x5a5e5c, 0x3a2a24, 0x8a6a48]),
  trims: Object.freeze([0x141414, 0xe8e2d6, 0x5e2530, 0x1c2c4c, 0xb59a72, 0x6e7278, 0x3f5e5a]),
  scarves: Object.freeze([0x6a1e2a, 0x1c2c4c, 0xd9c7a8, 0x2a2a2d, 0x8a6a48, 0x3a5f9a, 0x9c9a96]),
  headwear: Object.freeze([0x1c1c22, 0xe9e4da, 0x1f2a44, 0x6a1e2a, 0x3f5e5a, 0xb59a72, 0x5a5e66, 0xc77d4a]),
  eyes: Object.freeze([0x1b110e, 0x391d01, 0x59442f, 0x104d74, 0x816234, 0x587560, 0x4a82a8, 0x7d8188, 0x938a64, 0xb9882c, 0x87a192, 0x75b1cb]),
  dyes: Object.freeze([0xf1e7d2, 0xc5601a, 0x5f0d37, 0xdf9ec5, 0x573d7c, 0x4285c7, 0x257d71]),
  lips: Object.freeze([0xe0909f, 0xe89c7c, 0xea6a50, 0x9c6a8e, 0xd61c7c, 0xbe1230, 0xcc6680, 0xb04a2c, 0x7a3020, 0x8c1c54, 0x5e1226, 0x52224e]),
  shades: Object.freeze([0x1c1a1d, 0x4a2f25, 0xc06a32, 0x6b3358, 0x27407a, 0x3f5f3a, 0xb59ad6]),
  blushes: Object.freeze([0xe88fa0, 0xf0946c, 0xd0506e, 0xe8553a, 0xa8244e]),
  metals: Object.freeze([0xffdf97, 0xfdd7bf, 0xfcfaf6, 0xc2bcb3, 0x555559]),
})
export type PaletteName = keyof typeof LOOK_PALETTE

/**
 * The names of the palettes a person picks a colour from by name (the eyes, the dyes, the lip colours, the eye shades,
 * the blushes, the studs' metals), in each palette's order: a colour word and a shade, never a maker's shade name. The
 * eyes run dark to light, twelve colours kept apart by lightness first, so they still differ at a few pixels and for
 * a viewer who does not tell red from green or blue from yellow (docs/research/character-options.md).
 */
export const LOOK_COLOUR_NAMES = Object.freeze({
  eyes: Object.freeze(['black brown', 'dark brown', 'brown', 'deep blue', 'light brown', 'green', 'blue', 'grey', 'hazel', 'amber', 'grey green', 'light blue']),
  dyes: Object.freeze(['platinum', 'copper', 'burgundy', 'rose', 'violet', 'blue', 'teal']),
  lips: Object.freeze(['soft pink', 'peach', 'coral', 'mauve', 'bright pink', 'true red', 'rose', 'terracotta', 'chestnut', 'berry', 'wine', 'plum']),
  shades: Object.freeze(['black', 'dark brown', 'copper', 'plum', 'deep blue', 'forest green', 'lilac']),
  blushes: Object.freeze(['soft pink', 'peach', 'rose', 'coral', 'berry']),
  metals: Object.freeze(['yellow gold', 'rose gold', 'silver', 'titanium', 'black steel']),
}) satisfies Partial<Record<PaletteName, readonly string[]>>
export type NamedPalette = keyof typeof LOOK_COLOUR_NAMES

/** The grey the shader mixes hair to for one person in ten and with age, the ninth hair colour: crowd.ts's `vec3(0.6, 0.6, 0.58)`, which is linear light, as the swatch it comes out as. */
export const GREY_HAIR = 0xcbcbc8

/** The figure's slots: the body sliders, in the order the card shows them (humanoid.ts BodyShape's fields). */
export const LOOK_BODY_SLIDERS = ['height', 'mass', 'muscle', 'shoulders', 'hips', 'legs', 'posture', 'head'] as const
export type LookSlider = (typeof LOOK_BODY_SLIDERS)[number]

/** The face's slots: the face sliders, in the order the card shows them (humanoid.ts FaceShape's fields). */
export const LOOK_FACE_SLIDERS = ['brow', 'jaw', 'chin', 'cheek', 'nose', 'eyes', 'lips'] as const
export type LookFaceSlider = (typeof LOOK_FACE_SLIDERS)[number]

/**
 * The slots of a look, in the order the console lists them. Every slot is an index into a list of options; the
 * list may depend on the body (an outfit's cloths differ per body) and is given by lookOptions().
 */
export const LOOK_SLOTS = [
  'body', ...LOOK_BODY_SLIDERS, ...LOOK_FACE_SLIDERS,
  'skin', 'age', 'undertone', 'vitiligo', 'freckles', 'mole', 'scar', 'scarTone', 'birthmark', 'birthmarkTone',
  'iris', 'irisLeft', 'eyeMakeup', 'eyeShade', 'lipColour', 'lipFinish', 'blush', 'blushPlace',
  'hairStyle', 'curl', 'hairColour', 'highlight', 'highlightColour', 'headwear', 'headwearColour',
  'facialHair', 'hearing', 'earStuds', 'noseStud', 'studMetal', 'prosthetic', 'prostheticFinish',
  'layer', 'cut', 'top', 'topWeave', 'trim', 'bottomCut', 'bottom', 'bottomWeave', 'shirt', 'footwear', 'shoes', 'shoeFinish', 'heel', 'tie', 'tieStyle', 'scarf', 'lapelPin',
  'eyewear', 'frames', 'headphones', 'watch', 'bag', 'bagStyle', 'cup', 'umbrella',
  'tattooHand', 'tattooHandR', 'tattooNeck', 'tattooNape', 'tattooInk', 'sleeves', 'tattooForearm', 'tattooForearmR',
  'legwear', 'tattooCalf', 'tattooAnkleR',
] as const
export type LookSlot = (typeof LOOK_SLOTS)[number]
export type Look = Readonly<Record<LookSlot, number>>

/**
 * The slots of the genome's later words (LOOK_FIELD's words 4 and up), each one's option 0 the look as it was before
 * the slot existed (no vitiligo, no freckles). A record may leave any of them out: it reads as 0, so a look kept
 * before they existed is accepted as it is, and every later slot added here must keep 0 meaning "as before".
 */
export const LOOK_GENOME_SLOTS = [
  'vitiligo', 'freckles', 'curl', 'headwear', 'headwearColour', 'facialHair', 'hearing', 'prosthetic', 'prostheticFinish',
  'topWeave', 'bottomWeave', 'cut', 'bottomCut', 'footwear', 'frames', 'watch', 'lapelPin',
  'tattooHand', 'tattooHandR', 'tattooNeck', 'tattooNape', 'tattooInk', 'sleeves', 'tattooForearm', 'tattooForearmR',
  'legwear', 'tattooCalf', 'tattooAnkleR', 'shoeFinish', 'tieStyle', 'bagStyle', 'umbrella', 'headphones', 'heel',
  'highlight', 'highlightColour', 'iris', 'irisLeft', 'lipColour', 'lipFinish', 'eyeMakeup', 'eyeShade', 'blush', 'blushPlace',
  'mole', 'scar', 'scarTone', 'birthmark', 'birthmarkTone', 'earStuds', 'noseStud', 'studMetal',
] as const satisfies readonly LookSlot[]

/** The slots a look had before the genome's later words (the thirty-two of the four words): every one is required. */
export const LOOK_V4_SLOTS = LOOK_SLOTS.filter((s) => !(LOOK_GENOME_SLOTS as readonly string[]).includes(s))

/** The slots a look had before the wardrobe's layers (one layer, the jacket; no trim; no scarf). */
export const LOOK_V3_SLOTS = [
  'body', ...LOOK_BODY_SLIDERS, ...LOOK_FACE_SLIDERS,
  'skin', 'age', 'undertone', 'hairStyle', 'hairColour', 'top', 'bottom', 'shirt', 'shoes', 'tie', 'eyewear', 'bag', 'cup',
] as const

/** The slots a look had before the face (the body sliders, two hair styles, no age or undertone). */
export const LOOK_V2_SLOTS = [
  'body', ...LOOK_BODY_SLIDERS, 'skin', 'hairStyle', 'hairColour', 'top', 'bottom', 'shirt', 'shoes', 'tie', 'eyewear', 'bag', 'cup',
] as const
type V2Slot = (typeof LOOK_V2_SLOTS)[number]

/** The slots a look had before the figure (height and build were three bits each in the look word). */
export const LEGACY_LOOK_SLOTS = [
  'body', 'height', 'build', 'skin', 'hairStyle', 'hairColour', 'top', 'bottom', 'shirt', 'shoes', 'tie', 'eyewear', 'bag', 'cup',
] as const
type LegacySlot = (typeof LEGACY_LOOK_SLOTS)[number]

/** One option of a slot: a name for the console and the card, and the swatch when the option is a colour. */
export interface LookOption {
  readonly name: string
  readonly hex: number | null
}

/** The palettes one body's outfit draws from; `matching` adds a first "matching the top" trouser option. */
export interface Outfit {
  readonly top: PaletteName
  readonly bottom: PaletteName
  readonly matching: boolean
  readonly shirt: PaletteName
  readonly shoes: PaletteName
}

/** Vitiligo's patterns (WARDROBE.vitiligo), as crowd.ts draws them: 0 is none, as before the skin word. */
export const VITILIGO = Object.freeze({ none: 0, hands: 1, face: 2, handsAndFace: 3, scattered: 4, widespread: 5, oneSide: 6 })

/** The hair styles' indices (WARDROBE.hairStyle): the two the look had before the face keep their numbers, the five before the genome theirs. */
export const HAIR = Object.freeze({ short: 0, long: 1, bob: 2, bun: 3, bald: 4, afro: 8 })

/**
 * How a style's hair is painted over its pieces (crowd.ts, the hair's slot): as it grows, cropped close to the scalp,
 * faded to the skin at the sides and back, cornrows, braids, locs, twists, a side part, an undercut (the sides
 * shaved), a strip down the middle (the sides shaved), or waves round the crown. Every name is the cut's own, never
 * a people's.
 */
export const HAIR_TEXTURE = Object.freeze({ plain: 0, close: 1, fade: 2, rows: 3, braids: 4, locs: 5, twists: 6, part: 7, undercut: 8, strip: 9, waves: 10 })
type HairPiece = 'hairCap' | 'longHair' | 'bob' | 'bun' | 'volume' | 'topBun' | 'ponytail'
/** The hair pieces a style may wear (humanoid.ts PIECE), each one's bit in the mask. */
export const HAIR_PIECES: readonly HairPiece[] = Object.freeze(['hairCap', 'longHair', 'bob', 'bun', 'volume', 'topBun', 'ponytail'])

/**
 * The thirty-two hair styles: each a name, the hair pieces it wears and how its hair is painted. The first five are
 * the styles every look had before the genome (their numbers kept); the rest reach the hair's later shapes (a full
 * rounded shell, a puff on the crown, a tail) and its paints. Whatever the style, the curl pattern (WARDROBE.curl)
 * says how the hair's own texture reads.
 */
export const HAIR_STYLES: readonly { readonly name: string; readonly pieces: readonly HairPiece[]; readonly texture: number }[] = Object.freeze(([
  ['short', ['hairCap'], 'plain'],
  ['long', ['hairCap', 'longHair'], 'plain'],
  ['bob', ['hairCap', 'bob'], 'plain'],
  ['bun', ['hairCap', 'bun'], 'plain'],
  ['bald', [], 'plain'],
  ['buzz cut', ['hairCap'], 'close'],
  ['fade', ['hairCap'], 'fade'],
  ['side part', ['hairCap'], 'part'],
  ['afro', ['hairCap', 'volume'], 'plain'],
  ['tapered afro', ['hairCap', 'volume'], 'fade'],
  ['afro puff', ['hairCap', 'topBun'], 'plain'],
  ['top knot', ['hairCap', 'topBun'], 'fade'],
  ['ponytail', ['hairCap', 'ponytail'], 'plain'],
  ['braided ponytail', ['hairCap', 'ponytail'], 'braids'],
  ['cornrows', ['hairCap'], 'rows'],
  ['cornrow ponytail', ['hairCap', 'ponytail'], 'rows'],
  ['box braids', ['hairCap', 'longHair'], 'braids'],
  ['braided bun', ['hairCap', 'bun'], 'braids'],
  ['braided updo', ['hairCap', 'topBun'], 'braids'],
  ['locs', ['hairCap', 'longHair'], 'locs'],
  ['short locs', ['hairCap', 'bob'], 'locs'],
  ['locs updo', ['hairCap', 'topBun'], 'locs'],
  ['twists', ['hairCap'], 'twists'],
  ['long twists', ['hairCap', 'longHair'], 'twists'],
  ['twist-out', ['hairCap', 'volume'], 'twists'],
  ['layered', ['hairCap', 'bob', 'longHair'], 'plain'],
  ['half up', ['hairCap', 'longHair', 'bun'], 'plain'],
  ['undercut', ['hairCap'], 'undercut'],
  ['centre strip', ['hairCap'], 'strip'],
  ['waves', ['hairCap'], 'waves'],
  ['bun with fade', ['hairCap', 'bun'], 'fade'],
  ['side part bun', ['hairCap', 'bun'], 'part'],
] as const).map(([name, pieces, texture]) => Object.freeze({ name, pieces: Object.freeze([...pieces]), texture: HAIR_TEXTURE[texture] })))

/**
 * For each hair piece, a 32-bit set of the styles that wear it (bit s for style s): the crowd's vertex stage tests
 * `(set >> style) & 1` for each piece, so one style's pieces cost seven shifts, not a table. The paint likewise, a
 * set per bit of the texture's number.
 */
export const HAIR_PIECE_STYLES: Readonly<Record<HairPiece, number>> = Object.freeze(Object.fromEntries(HAIR_PIECES.map((piece) =>
  [piece, HAIR_STYLES.reduce((set, style, i) => (style.pieces.includes(piece) ? set | (1 << i) : set), 0) >>> 0])) as Record<HairPiece, number>)
export const HAIR_TEXTURE_BITS = 4
export const HAIR_TEXTURE_STYLES: readonly number[] = Object.freeze(Array.from({ length: HAIR_TEXTURE_BITS }, (_, bit) =>
  HAIR_STYLES.reduce((set, style, i) => (((style.texture >>> bit) & 1) === 1 ? set | (1 << i) : set), 0) >>> 0))

/**
 * The headwear (WARDROBE.headwear), each worn over the hair in a headwear cloth (LOOK_PALETTE.headwear): a hijab (the
 * WRAP piece: the head, the ears and the neck covered, the face open), a turban and a head wrap (the TURBAN piece,
 * in two fabrics), a kippah (painted on the crown), a durag, a beanie and a flat cap (the HAT piece; the cap adds
 * the BRIM). Worn as clothing, with no symbol printed on any of them.
 */
export const HEADWEAR = Object.freeze({ none: 0, hijab: 1, turban: 2, headWrap: 3, kippah: 4, durag: 5, beanie: 6, flatCap: 7 })
/** What each headwear covers: all the hair (a hijab, a turban, a head wrap), the crown's hair (a durag, a beanie, a flat cap: the length below shows), or none (a kippah). */
export const headwearCovers = (headwear: number): 'all' | 'crown' | 'none' =>
  headwear === HEADWEAR.hijab || headwear === HEADWEAR.turban || headwear === HEADWEAR.headWrap ? 'all'
    : headwear === HEADWEAR.durag || headwear === HEADWEAR.beanie || headwear === HEADWEAR.flatCap ? 'crown' : 'none'
/** The headwear's own pieces (humanoid.ts PIECE): the wrap, the turban, the hat, the flat cap's peak. */
export const headwearPieces = (headwear: number): readonly string[] =>
  headwear === HEADWEAR.hijab ? ['wrap'] : headwear === HEADWEAR.turban || headwear === HEADWEAR.headWrap ? ['turban']
    : headwear === HEADWEAR.flatCap ? ['hat', 'brim'] : headwear === HEADWEAR.durag || headwear === HEADWEAR.beanie ? ['hat'] : []
/**
 * Facial hair (WARDROBE.facialHair): painted on the face in the hair's colour (crowd.ts), the long beard a piece
 * (humanoid.ts BEARD) below the painted full beard.
 */
export const FACIAL_HAIR = Object.freeze({ none: 0, stubble: 1, moustache: 2, goatee: 3, shortBeard: 4, fullBeard: 5, longBeard: 6 })
/**
 * Hearing devices (WARDROBE.hearing), as worn: hearing aids behind both ears (AID_L, AID_R), a cochlear implant on
 * the right (its processor behind the ear and its coil on the side of the head: COIL_R), implants on both sides,
 * or an implant on the right with a hearing aid on the left (bimodal).
 */
export const HEARING = Object.freeze({ none: 0, aids: 1, implant: 2, implants: 3, implantAndAid: 4 })
/** The hearing devices' pieces (humanoid.ts PIECE). */
export const hearingPieces = (hearing: number): readonly ('aidL' | 'aidR' | 'coilL' | 'coilR')[] =>
  hearing === HEARING.aids ? ['aidL', 'aidR'] : hearing === HEARING.implant ? ['coilR'] : hearing === HEARING.implants ? ['coilL', 'coilR']
    : hearing === HEARING.implantAndAid ? ['aidL', 'coilR'] : []
/**
 * Prosthetic limbs (WARDROBE.prosthetic) and their finish (WARDROBE.prostheticFinish): the hand and wrist below the
 * sleeve for an arm, the shin and the ankle below the knee for a leg (shown where the leg is bare: under a skirt),
 * painted by crowd.ts in matte grey, carbon weave, chrome, or a skin-matched cover, with the socket's line.
 */
export const PROSTHETIC = Object.freeze({ none: 0, leftArm: 1, rightArm: 2, leftLeg: 3, rightLeg: 4, bothArms: 5, bothLegs: 6 })
/**
 * The cloth's weave (WARDROBE.weave), painted by crowd.ts from the rest position over the top's cloth (the jacket's,
 * or the coat's under a coat) and the trousers' or the skirt's: plain as before, then the suitings (twill,
 * herringbone, pinstripe, chalk stripe, houndstooth, glen check, windowpane, a generic tartan check), the textured
 * cloths (tweed, linen, silk, cashmere, merino: silk, linen, cashmere, tweed and merino have their own sheen), a batik
 * of plain dots and rings (no classical pattern of the craft's) and a strip weave of bars and blocks (no named
 * pattern of any people's). Each fades to its own mean colour where its threads are finer than a pixel. The bottom's
 * option 0 is `matching`: the top's weave when the trousers are the jacket's cloth (a matching outfit's bottom 0),
 * plain otherwise, so a stored look (neither set) is plain as it always was.
 */
export const WEAVE = Object.freeze({
  plain: 0, twill: 1, herringbone: 2, pinstripe: 3, chalkStripe: 4, houndstooth: 5, glenCheck: 6, windowpane: 7,
  tartan: 8, tweed: 9, linen: 10, silk: 11, cashmere: 12, merino: 13, batik: 14, stripWeave: 15,
})
/**
 * The weaves the hashed crowd wears on its tops (above LOOK_ODDS.weave, one of eight per body, LOOK_HASHED_COLOUR
 * weavePick): suitings for the suit and the pantsuit, tweeds and checks for the smart-casual blazer, the softer cloths
 * and the prints for the skirt suit's top. Packed four bits each for crowd.ts (WEAVE_STREET_PACKED).
 */
export const WEAVE_STREET: readonly (readonly number[])[] = Object.freeze([
  Object.freeze([WEAVE.twill, WEAVE.herringbone, WEAVE.pinstripe, WEAVE.chalkStripe, WEAVE.glenCheck, WEAVE.windowpane, WEAVE.houndstooth, WEAVE.merino]),
  Object.freeze([WEAVE.tweed, WEAVE.herringbone, WEAVE.houndstooth, WEAVE.linen, WEAVE.glenCheck, WEAVE.windowpane, WEAVE.twill, WEAVE.cashmere]),
  Object.freeze([WEAVE.pinstripe, WEAVE.twill, WEAVE.houndstooth, WEAVE.glenCheck, WEAVE.merino, WEAVE.linen, WEAVE.cashmere, WEAVE.chalkStripe]),
  Object.freeze([WEAVE.silk, WEAVE.cashmere, WEAVE.linen, WEAVE.merino, WEAVE.houndstooth, WEAVE.tweed, WEAVE.batik, WEAVE.stripWeave]),
])
export const WEAVE_STREET_PACKED: readonly number[] = Object.freeze(WEAVE_STREET.map((list) => list.reduce((w, k, i) => (w | (k << (4 * i))) >>> 0, 0)))
/**
 * The outer layer's cut (WARDROBE.cut), painted by crowd.ts over the jacket's or the coat's cloth from the rest
 * position: the notch lapel every jacket wore before (0, so a stored look is cut as it was); the peak lapel, widening
 * to the shoulder; the shawl collar, one rounded lapel faced in satin; double-breasted, closing higher over two rows
 * of buttons; a band collar, closed to the neck without lapels; a turtleneck under the open jacket, up the neck; a
 * waistcoat, the sleeves the shirt's; a cardigan's knit, ribbed and buttoned; the front open to the hem; belted at the
 * waist; cropped at the waist, the shirt below; a wrap front, closing on a slant; a zip front; a side closure, from
 * the collar to the side; quilted in diamonds; and patch pockets. Each is named for the cut, never for a people's
 * dress. Under shirt sleeves the jacket is off, and the cut is not seen.
 */
export const CUT = Object.freeze({
  notch: 0, peak: 1, shawl: 2, doubleBreasted: 3, band: 4, turtleneck: 5, waistcoat: 6, cardigan: 7,
  open: 8, belted: 9, cropped: 10, wrap: 11, zip: 12, side: 13, quilted: 14, pockets: 15,
})
/**
 * The cuts the hashed crowd wears (above LOOK_ODDS.cut, one of eight per body, LOOK_HASHED_COLOUR cutPick): the
 * tailor's cuts for the suit, the softer ones for the smart-casual blazer, the pantsuit's cropped and belted jackets,
 * the skirt suit's wrap fronts and knits. Packed four bits each for crowd.ts (CUT_STREET_PACKED).
 */
export const CUT_STREET: readonly (readonly number[])[] = Object.freeze([
  Object.freeze([CUT.peak, CUT.doubleBreasted, CUT.waistcoat, CUT.turtleneck, CUT.pockets, CUT.band, CUT.open, CUT.shawl]),
  Object.freeze([CUT.pockets, CUT.open, CUT.cardigan, CUT.turtleneck, CUT.quilted, CUT.zip, CUT.waistcoat, CUT.band]),
  Object.freeze([CUT.cropped, CUT.belted, CUT.open, CUT.band, CUT.peak, CUT.doubleBreasted, CUT.wrap, CUT.turtleneck]),
  Object.freeze([CUT.wrap, CUT.cropped, CUT.cardigan, CUT.belted, CUT.side, CUT.band, CUT.turtleneck, CUT.open]),
])
/** The cuts a tie is not worn with on the outer layer (the mask drops it): a turtleneck, and the jackets closed to the neck. */
export const TIELESS_CUTS: readonly number[] = Object.freeze([CUT.band, CUT.turtleneck, CUT.zip, CUT.side, CUT.quilted])
export const CUT_STREET_PACKED: readonly number[] = Object.freeze(CUT_STREET.map((list) => list.reduce((w, k, i) => (w | (k << (4 * i))) >>> 0, 0)))
/**
 * The lower garment's cut (WARDROBE.trouserCut on the three trouser bodies, WARDROBE.skirtCut on the skirt suit's;
 * humanoid.ts TROUSER_CUT, SKIRT_CUT number them): the straight leg or the straight skirt every body wore before (0,
 * so a stored look is cut as it was). The trousers' cuts: a pressed crease; pleats; turn-ups; a satin side stripe;
 * wide-leg, tapered and flared legs; cropped above the ankle; culottes to the calf; a high waist and a belt, seen in
 * shirt sleeves; a piped seam; a slim leg; pleats with turn-ups; palazzo legs. The skirt's: pencil, A-line, pleated,
 * box-pleated, wrap, midi (and midi pencil, midi A-line), a back vent, a button front, tulip, panelled, high-waisted,
 * belted and flared. The shapes are the vertex stage's (crowdBody.ts bodyGarment), the lines the fragment stage's.
 * Each is named for the cut, never for a people's dress.
 */
export { SKIRT_CUT, TROUSER_CUT }
/**
 * The lower cuts the hashed crowd wears (above LOOK_ODDS.bottomCut, one of eight per body, LOOK_HASHED_COLOUR
 * bottomCutPick): the suit's tailored trousers, the chinos' casual cuts, the pantsuit's wide and cropped legs, the
 * skirt suit's skirts. Packed four bits each for crowd.ts (BOTTOM_CUT_STREET_PACKED).
 */
export const BOTTOM_CUT_STREET: readonly (readonly number[])[] = Object.freeze([
  Object.freeze([TROUSER_CUT.crease, TROUSER_CUT.pleated, TROUSER_CUT.turnUps, TROUSER_CUT.slim, TROUSER_CUT.pleatedTurnUps, TROUSER_CUT.tapered, TROUSER_CUT.wideLeg, TROUSER_CUT.highWaisted]),
  Object.freeze([TROUSER_CUT.crease, TROUSER_CUT.pleated, TROUSER_CUT.tapered, TROUSER_CUT.slim, TROUSER_CUT.cropped, TROUSER_CUT.turnUps, TROUSER_CUT.belted, TROUSER_CUT.piped]),
  Object.freeze([TROUSER_CUT.wideLeg, TROUSER_CUT.palazzo, TROUSER_CUT.crease, TROUSER_CUT.cropped, TROUSER_CUT.culottes, TROUSER_CUT.flared, TROUSER_CUT.tapered, TROUSER_CUT.highWaisted]),
  Object.freeze([SKIRT_CUT.pencil, SKIRT_CUT.aLine, SKIRT_CUT.pleated, SKIRT_CUT.wrap, SKIRT_CUT.midi, SKIRT_CUT.midiPencil, SKIRT_CUT.buttonFront, SKIRT_CUT.belted]),
])
export const BOTTOM_CUT_STREET_PACKED: readonly number[] = Object.freeze(BOTTOM_CUT_STREET.map((list) => list.reduce((w, k, i) => (w | (k << (4 * i))) >>> 0, 0)))
/**
 * The shoe's style (WARDROBE.footwear), painted by crowd.ts on the shoe the body already has, from the rest position:
 * the plain shoe every body wore before (0, so a stored look is shod as it was); a lace-up; a cap toe, a seam across
 * the toe; a wingtip, its seam a W round the toe with a row of small holes behind it; a loafer, a saddle across the
 * instep and an apron seam round the toe; a buckle strap; a two-tone, cream between a toe cap and a heel of the
 * shoe's own colour; a sneaker, a white sole and toe bumper with no mark of any maker; a flat, the foot showing over
 * its low sides; and three boots, ankle, lace-up and to the knee, whose shafts are painted up the bare leg (under a
 * skirt, cropped trousers or culottes; full-length trousers cover them). The colour is still the `shoes` slot's: the
 * style is a separate axis, so every style comes in every shoe colour. No style is named for a place or a people.
 */
export const FOOTWEAR = Object.freeze({
  plain: 0, laceUp: 1, capToe: 2, wingtip: 3, loafer: 4, buckleStrap: 5, twoTone: 6, sneaker: 7, flat: 8, ankleBoot: 9, laceUpBoot: 10, kneeBoot: 11,
})
/** A 32-bit set of styles (bit s for style s), as the crowd's fragment stage tests it: `(set >> style) & 1`. */
const styleSet = (...styles: number[]): number => styles.reduce((set, s) => set | (1 << s), 0) >>> 0
/**
 * What each shoe style is painted with, as a set of the styles that carry it: one test per feature in the shader, so
 * a feature shared by several styles (the laces of five, the cap seam of two, the shaft of three boots) is drawn by
 * one expression and no twelve-way chain.
 */
export const FOOTWEAR_FEATURES = Object.freeze({
  laces: styleSet(FOOTWEAR.laceUp, FOOTWEAR.capToe, FOOTWEAR.wingtip, FOOTWEAR.sneaker, FOOTWEAR.laceUpBoot),
  cap: styleSet(FOOTWEAR.capToe, FOOTWEAR.twoTone),
  wing: styleSet(FOOTWEAR.wingtip),
  loafer: styleSet(FOOTWEAR.loafer),
  strap: styleSet(FOOTWEAR.buckleStrap),
  twoTone: styleSet(FOOTWEAR.twoTone),
  sneaker: styleSet(FOOTWEAR.sneaker),
  flat: styleSet(FOOTWEAR.flat),
  shaft: styleSet(FOOTWEAR.ankleBoot, FOOTWEAR.laceUpBoot, FOOTWEAR.kneeBoot),
  kneeShaft: styleSet(FOOTWEAR.kneeBoot),
})
/**
 * The shoe styles the hashed crowd wears (above LOOK_ODDS.footwear, one of eight entries per body, LOOK_HASHED_COLOUR
 * footwearPick): the suit's lace-ups, cap toes and wingtips, the smart-casual body's loafers, sneakers and boots, the
 * pantsuit's loafers and flats, the skirt suit's flats and knee boots. An entry may repeat, which makes it twice as
 * common. Packed four bits each for crowd.ts (FOOTWEAR_STREET_PACKED).
 */
export const FOOTWEAR_STREET: readonly (readonly number[])[] = Object.freeze([
  Object.freeze([FOOTWEAR.capToe, FOOTWEAR.capToe, FOOTWEAR.laceUp, FOOTWEAR.laceUp, FOOTWEAR.wingtip, FOOTWEAR.loafer, FOOTWEAR.buckleStrap, FOOTWEAR.twoTone]),
  Object.freeze([FOOTWEAR.loafer, FOOTWEAR.loafer, FOOTWEAR.sneaker, FOOTWEAR.sneaker, FOOTWEAR.wingtip, FOOTWEAR.buckleStrap, FOOTWEAR.ankleBoot, FOOTWEAR.laceUpBoot]),
  Object.freeze([FOOTWEAR.loafer, FOOTWEAR.loafer, FOOTWEAR.flat, FOOTWEAR.flat, FOOTWEAR.capToe, FOOTWEAR.sneaker, FOOTWEAR.ankleBoot, FOOTWEAR.laceUp]),
  Object.freeze([FOOTWEAR.flat, FOOTWEAR.flat, FOOTWEAR.kneeBoot, FOOTWEAR.kneeBoot, FOOTWEAR.ankleBoot, FOOTWEAR.loafer, FOOTWEAR.twoTone, FOOTWEAR.capToe]),
])
export const FOOTWEAR_STREET_PACKED: readonly number[] = Object.freeze(FOOTWEAR_STREET.map((list) => list.reduce((w, k, i) => (w | (k << (4 * i))) >>> 0, 0)))
/**
 * The glasses' frame finish (WARDROBE.frames): black as every frame was (0, so a stored look's glasses are as they
 * were), tortoiseshell, steel, gold tone, navy, burgundy, clear, and a browline (the upper rim black, the lower
 * steel). It is a finish of the frame the glasses already have, so it shows only where glasses are worn.
 */
export const FRAMES = Object.freeze({ black: 0, tortoiseshell: 1, steel: 2, goldTone: 3, navy: 4, burgundy: 5, clear: 6, browline: 7 })
/**
 * Each frame finish's colour, linear RGB, as crowd.ts paints the rims and the card's outline shows them: black is the
 * crowd's own `vec3(0.05, 0.05, 0.055)`; a browline's entry is its upper rim (its lower rim is the steel's).
 */
export const FRAME_FINISH: readonly (readonly [number, number, number])[] = Object.freeze(([
  [0.05, 0.05, 0.055], [0.17, 0.08, 0.03], [0.55, 0.56, 0.58], [0.6, 0.47, 0.22],
  [0.05, 0.07, 0.17], [0.26, 0.04, 0.06], [0.72, 0.74, 0.75], [0.05, 0.05, 0.055],
] as [number, number, number][]).map((c) => Object.freeze(c)))
/** The light mottle a tortoiseshell frame is flecked with over its dark base (FRAME_FINISH's tortoiseshell), linear RGB. */
export const TORTOISE_LIGHT: readonly [number, number, number] = Object.freeze([0.42, 0.22, 0.07] as [number, number, number])
/**
 * The watch (WARDROBE.watch), painted by crowd.ts round the person's own left wrist: none (0, as before), a steel
 * three-hand watch on a steel bracelet, a tourbillon chronograph (gold tone, a navy dial with the movement showing
 * through), a watch on a leather strap, and a smartwatch, its face dark glass. Painted over a prosthetic hand too.
 */
export const WATCH = Object.freeze({ none: 0, steel: 1, tourbillon: 2, leather: 3, smartwatch: 4 })
/**
 * The lapel pin (WARDROBE.lapelPin), painted by crowd.ts on the wearer's left lapel (a cut without lapels wears it at
 * the breast): none (0, as before), a rank pin (a plain gold disc), a silver bar, a buttonhole flower. Each is plain,
 * with no emblem. Under shirt sleeves the jacket is off and the pin is not seen.
 */
export const LAPEL_PIN = Object.freeze({ none: 0, rank: 1, bar: 2, flower: 3 })
/**
 * The shoe's finish (WARDROBE.shoeFinish), on the shoe and on a boot's shaft: leather, as every shoe was (0, its sheen
 * as before); polished, a brighter shine; patent, a near mirror a shade deeper; suede, no shine at all and its nap a
 * shade lighter. It is the leather's, not a colour or a style: every finish comes in every shoe colour and style.
 */
export const SHOE_FINISH = Object.freeze({ leather: 0, polished: 1, patent: 2, suede: 3 })
/**
 * Each finish's roughness and its shade on the shoe's colour, as crowd.ts paints them: the leather's are the shoe's
 * slot's own (0.35, and 1), as before; a boot's shaft in leather keeps the legwear slot's 0.6, as before, and in any
 * other finish takes the finish's.
 */
export const SHOE_FINISH_ROUGHNESS: readonly number[] = Object.freeze([0.35, 0.18, 0.06, 0.92])
export const SHOE_FINISH_SHADE: readonly number[] = Object.freeze([1, 1.05, 0.85, 1.18])
/**
 * The shoe finishes the hashed crowd wears (above LOOK_ODDS.shoeFinish, one of four entries per body): the suit's
 * polish, the smart-casual body's suede, the pantsuit's and the skirt suit's polish and patent. Packed four bits each
 * for crowd.ts (SHOE_FINISH_STREET_PACKED).
 */
export const SHOE_FINISH_STREET: readonly (readonly number[])[] = Object.freeze([
  Object.freeze([SHOE_FINISH.polished, SHOE_FINISH.polished, SHOE_FINISH.polished, SHOE_FINISH.patent]),
  Object.freeze([SHOE_FINISH.suede, SHOE_FINISH.suede, SHOE_FINISH.polished, SHOE_FINISH.suede]),
  Object.freeze([SHOE_FINISH.polished, SHOE_FINISH.patent, SHOE_FINISH.suede, SHOE_FINISH.polished]),
  Object.freeze([SHOE_FINISH.patent, SHOE_FINISH.patent, SHOE_FINISH.polished, SHOE_FINISH.suede]),
])
export const SHOE_FINISH_STREET_PACKED: readonly number[] = Object.freeze(SHOE_FINISH_STREET.map((list) => list.reduce((w, k, i) => (w | (k << (4 * i))) >>> 0, 0)))
/**
 * The tie's style (WARDROBE.tieStyle), painted by crowd.ts on the tie the suit already has, in the tie's own cloth: plain,
 * as every tie was (0); a repp stripe, bars rising to the wearer's left; a pin dot; a foulard, small diamonds; a knit,
 * fine ribs across and no shine; satin, a sheen; a check; and a tie bar, a steel clip across the plain tie. A pattern's
 * second colour is a light shade of the tie's own, so no tie is anyone's colours.
 */
export const TIE_STYLE = Object.freeze({ plain: 0, repp: 1, pinDot: 2, foulard: 3, knit: 4, satin: 5, check: 6, tieBar: 7 })
/**
 * The bag's style (WARDROBE.bagStyle), painted by crowd.ts on the bag the body already carries: the briefcase every bag
 * was (0, in the street's leather as before); brass clasps under a flap's seam; carbon twill, a dark woven weave with a
 * sheen; a brushed aluminium case, ribbed, its handle black; canvas with leather trim; quilted, stitched in diamonds;
 * pebble grain; and saddle stitched, a cream stitch round its edges. Carbon twill and aluminium are the leather-goods
 * shop's: the street never carries them (BAG_STREET).
 */
export const BAG_STYLE = Object.freeze({ briefcase: 0, clasps: 1, carbon: 2, aluminium: 3, canvas: 4, quilted: 5, pebble: 6, saddle: 7 })
/** Each bag style's roughness, as crowd.ts gives the bag: the briefcase's is the prop slot's own 0.45, as before. */
export const BAG_STYLE_ROUGHNESS: readonly number[] = Object.freeze([0.45, 0.45, 0.3, 0.32, 0.9, 0.55, 0.7, 0.45])
/**
 * The bag styles the hashed crowd carries (above LOOK_ODDS.bagStyle, one of the eight entries, the same for every
 * body): clasps, canvas, quilting, pebble grain and saddle stitching, never carbon twill or aluminium. Packed four bits
 * each for crowd.ts (BAG_STREET_PACKED).
 */
export const BAG_STREET: readonly number[] = Object.freeze([BAG_STYLE.clasps, BAG_STYLE.clasps, BAG_STYLE.canvas, BAG_STYLE.canvas, BAG_STYLE.quilted, BAG_STYLE.pebble, BAG_STYLE.pebble, BAG_STYLE.saddle])
export const BAG_STREET_PACKED: number = BAG_STREET.reduce((w, k, i) => (w | (k << (4 * i))) >>> 0, 0)
/**
 * The umbrella (WARDROBE.umbrella), a piece carried in the person's own right hand (humanoid.ts: the cup's hand, -x):
 * none (0, as before); a folding umbrella, furled and short; a walking umbrella, furled to below the knee; an open
 * umbrella, its canopy over the head and its shaft held at the chest. A hand that carries an umbrella carries no cup
 * (lookMask, crowd.ts). The street carries the two furled ones now and then, never an open one.
 */
export const UMBRELLA = Object.freeze({ none: 0, folding: 1, walking: 2, open: 3 })
/**
 * The headphones (WARDROBE.headphones), a piece on the near body's head: none (0, as before); over-ear, a band over
 * the crown and a cup round each ear; on-ear, a slimmer band and smaller cups on the ears; earbuds, a bud with a short
 * stem in each ear. The street wears them on a few heads with no headwear and no hearing device.
 */
export const HEADPHONES = Object.freeze({ none: 0, overEar: 1, onEar: 2, earbuds: 3 })
/**
 * The heel (WARDROBE.heel), under any shoe on the near body: none (0, flat on the ground as before); a block heel, 4 cm;
 * a mid heel, 6 cm, tapered; a high heel, 8 cm, tapered to a point (humanoid.ts HEEL_SHAPES). The toes keep the ground,
 * so the foot pitches and the person stands higher by about two thirds of the heel. The street puts a heel under some of the
 * pantsuit's and the skirt suit's shoes. A flat on a heel is a court shoe.
 */
export const HEEL = Object.freeze({ none: 0, block: 1, mid: 2, high: 3 })
/**
 * The pieces the umbrella, the headphones and the heel draw (humanoid.ts PIECE, from 24): a slot's option k is the
 * piece LOOK_CODED_PIECE[slot] + k - 1. They are past the crowd's mask (a float holds its bits 1 to 24 exactly), so the
 * vertex stage tests them against a code it carries beside it (crowd.ts: umbrella | headphones << 2 | heel << 4)
 * rather than a bit.
 */
export const LOOK_CODED_PIECE = Object.freeze({ umbrella: 24, headphones: 27, heel: 30 })
/** The hair pieces a crown cover leaves showing below it: the length, the bob's sides, a tail. */
const BELOW_CROWN: ReadonlySet<string> = new Set(['longHair', 'bob', 'ponytail'])

/**
 * The outer layer's indices (WARDROBE.layer): the jacket every body wore before the layers (0, so an old record is
 * one), shirt sleeves (the same cloth in the shirt's colour: the jacket taken off) and a coat (the COAT piece over
 * everything, in a coat's cloth). The layer owns the `top` dye: a jacket draws from the body's palette, a coat from
 * the coats; under shirt sleeves it is not seen.
 */
export const LAYER = Object.freeze({ jacket: 0, shirt: 1, coat: 2 })

/**
 * The sleeves (the cloth word's [5, 16, 2]): full, as before, or rolled to the elbow, which bares the forearm below
 * the 1.10 m ring (humanoid.ts's elbow) so a forearm's tattoo shows. A coat keeps its sleeves down whatever this says:
 * the coat's own piece covers the arm.
 */
export const SLEEVES = Object.freeze({ full: 0, rolled: 1 })

/**
 * The legs (the cloth word's [5, 18, 2]): what covers a leg wherever it shows below the hem (the skirt suit's, or the
 * ankle below cropped trousers and culottes). As hashed (0, as before: about one person in two of the skirt suit's
 * in dark hose and the rest bare-legged, the same link for a sock), bare, sheer (the skin under a light dark veil, a
 * calf's or an ankle's tattoo seen through it) or opaque (dark, as the hash's dark hose is, hiding them).
 */
export const LEGWEAR = Object.freeze({ hashed: 0, bare: 1, sheer: 2, opaque: 3 })
/** How far sheer legs veil the skin toward the hose's dark (crowd.ts): bare is none of it, opaque (and the hash's dark hose) all. */
export const LEGWEAR_VEIL = 0.35

/**
 * A second colour in the hair (the cloth word's [5, 20, 3], its colour at [5, 23, 4]: any of the sixteen hair
 * colours): none (0, as before), thin streaks or wide ones round the head, the two pieces that frame the face, one
 * half of the head (the person's own left), the crown, or the ends of hair that has length (HAIR_LENGTH_PIECES; a
 * crop has none to dip, and the card says so). Salon conventions, painted from the rest position (crowdFace.ts faceHair).
 */
export const HIGHLIGHT = Object.freeze({ none: 0, streaks: 1, wideStreaks: 2, frontPieces: 3, split: 4, crown: 5, ends: 6 })
/** The hair pieces that hang or are gathered: what dipped ends colour. */
export const HAIR_LENGTH_PIECES: readonly HairPiece[] = Object.freeze(['longHair', 'bob', 'bun', 'topBun', 'ponytail'])
/** The pieces a highlight is painted on where it is not on all of them (crowdFace.ts faceHair): the front pieces go round to the jaw, the crown stays on the head. */
const HIGHLIGHT_PIECES: Readonly<Record<number, readonly HairPiece[]>> = Object.freeze({
  [HIGHLIGHT.frontPieces]: ['hairCap', 'volume', 'bob', 'longHair'], [HIGHLIGHT.crown]: ['hairCap', 'volume'], [HIGHLIGHT.ends]: HAIR_LENGTH_PIECES,
})
/** The hair colours past the eight natural ones and grey: the dyes' first option (the look word's hair colour is four bits: sixteen). */
export const DYE_FROM = 9
/** The natural colour a dyed head's brows and beard are drawn in (LOOK_PALETTE.hair's index): a dye is on the head's hair alone. */
export const DYED_BROW = 1

/**
 * The lips' finish (the makeup word's [9, 12, 2]): satin (0: the lip's own sheen, as before), matte or gloss, on a
 * lip colour or on the bare lip. The roughness each gives the lip's slot and how far a lip colour covers the lip
 * under it (a gloss is the sheerest) are judgement: no published figures were found (docs/research/character-options.md).
 */
export const LIP_FINISH = Object.freeze({ satin: 0, matte: 1, gloss: 2 })
export const LIP_FINISH_ROUGHNESS: readonly number[] = Object.freeze([0.5, 0.8, 0.22])
export const LIP_FINISH_COVER: readonly number[] = Object.freeze([0.9, 0.95, 0.8])

/**
 * Eye makeup (the makeup word's [9, 14, 3], its shade at [9, 17, 3]): none (0, as before), a soft wash over the lid,
 * a line along the upper lashes, that line drawn out to a wing, or a smoky surround. One shade for all four.
 */
export const EYE_MAKEUP = Object.freeze({ none: 0, wash: 1, line: 2, wing: 3, smoky: 4 })
/** Where blush sits (the makeup word's [9, 23, 2]): on the apple of the cheek, swept along the cheekbone, or across the nose and both cheeks. */
export const BLUSH_PLACE = Object.freeze({ apple: 0, cheekbone: 1, across: 2 })
/** A healed scar's tone (the marks word's [10, 8, 2]): by the skin (0: darker on light skin, paler on deep skin, where each shows), or chosen: scars heal both ways on every skin. Never red: a healed mark. */
export const SCAR_TONE = Object.freeze({ bySkin: 0, lighter: 1, darker: 2 })
/** A birthmark's tone (the marks word's [10, 20, 2]): a brown patch (0), a wine one, a grey one or a dark one, each a tint of the wearer's own skin (crowd.ts), so each shows on every tone. */
export const BIRTHMARK_TONE = Object.freeze({ brown: 0, wine: 1, grey: 2, dark: 3 })
/** Ear studs (the marks word's [10, 13, 2]) and a nose stud ([10, 15, 2]), each side the person's own. */
export const EAR_STUDS = Object.freeze({ none: 0, left: 1, right: 2, both: 3 })
export const NOSE_STUD = Object.freeze({ none: 0, left: 1, right: 2 })
/** A stud's sheen by its metal (LOOK_PALETTE.metals: yellow gold, rose gold, silver, titanium, black steel): a polished metal's roughness. */
export const STUD_ROUGHNESS: readonly number[] = Object.freeze([0.25, 0.25, 0.25, 0.35, 0.4])

/**
 * The catalogue: what each slot may hold. `stature` is the height slider (32 steps, 1.50 m to 2.05 m: five bits);
 * `sliderSteps` the other body sliders' and the face sliders' (four bits each) but the head's (`headSteps`, three
 * bits); `ageSteps` the age's (three bits); `undertone` the skin's cast; `vitiligo` where the skin's paler patches
 * are (crowd.ts draws them from the rest position: the hands and wrists, round the eyes and the mouth, both, a few
 * patches anywhere, most of the skin, or one side of the body); `freckles` how many; `outfits` is per body, mirroring crowd.ts's
 * four fragment branches: the suit's trousers match the jacket (the hashed crowd) or take another suit cloth; the
 * pantsuit's match the blazer or are dark trousers; the skirt suit's skirt and the smart-casual chinos have palettes
 * of their own. `tattoo` is what a tattoo zone may hold (none, then tattoo.ts TATTOO_MOTIFS by id, so a zone's value
 * is the design's id) and `tattooInk` the inks one look's designs are all inked in (TATTOO_INKS, black first).
 */
export const WARDROBE = Object.freeze({
  bodies: LOOK_BODIES,
  stature: Object.freeze({ steps: 32, min: 1.5, max: 2.05 }),
  sliderSteps: 16,
  headSteps: 8,
  ageSteps: 8,
  undertone: Object.freeze(['neutral', 'warm', 'cool', 'olive']),
  vitiligo: Object.freeze(['none', 'hands', 'face', 'hands and face', 'scattered', 'widespread', 'one side']),
  freckles: Object.freeze(['none', 'light', 'medium', 'dense']),
  hairStyle: Object.freeze(HAIR_STYLES.map((s) => s.name)),
  curl: Object.freeze(['as styled', '1A', '1B', '1C', '2A', '2B', '2C', '3A', '3B', '3C', '4A', '4B', '4C']),
  headwear: Object.freeze(['none', 'hijab', 'turban', 'head wrap', 'kippah', 'durag', 'beanie', 'flat cap']),
  facialHair: Object.freeze(['none', 'stubble', 'moustache', 'goatee', 'short beard', 'full beard', 'long beard']),
  hearing: Object.freeze(['none', 'hearing aids', 'cochlear implant', 'cochlear implants', 'implant and aid']),
  prosthetic: Object.freeze(['none', 'left arm', 'right arm', 'left leg', 'right leg', 'both arms', 'both legs']),
  prostheticFinish: Object.freeze(['matte', 'carbon', 'chrome', 'skin-matched']),
  weave: Object.freeze([
    'plain', 'twill', 'herringbone', 'pinstripe', 'chalk stripe', 'houndstooth', 'glen check', 'windowpane',
    'tartan', 'tweed', 'linen', 'silk', 'cashmere', 'merino', 'batik', 'strip weave',
  ]),
  layer: Object.freeze(['jacket', 'shirt sleeves', 'coat']),
  cut: Object.freeze([
    'notch lapel', 'peak lapel', 'shawl collar', 'double-breasted', 'band collar', 'turtleneck', 'waistcoat', 'cardigan',
    'open front', 'belted', 'cropped', 'wrap front', 'zip front', 'side closure', 'quilted', 'patch pockets',
  ]),
  trouserCut: Object.freeze([
    'straight', 'pressed crease', 'pleated', 'turn-ups', 'side stripe', 'wide-leg', 'tapered', 'flared',
    'cropped', 'culottes', 'high-waisted', 'belted', 'piped seam', 'slim', 'pleated turn-ups', 'palazzo',
  ]),
  skirtCut: Object.freeze([
    'straight', 'pencil', 'A-line', 'pleated', 'box pleat', 'wrap', 'midi', 'midi pencil',
    'midi A-line', 'back vent', 'button front', 'tulip', 'panelled', 'high-waisted', 'belted', 'flared',
  ]),
  tie: Object.freeze(['none', 'tie']),
  eyewear: Object.freeze(['none', 'glasses']),
  bag: Object.freeze(['none', 'bag']),
  cup: Object.freeze(['none', 'cup']),
  footwear: Object.freeze([
    'plain', 'lace-up', 'cap toe', 'wingtip', 'loafer', 'buckle strap', 'two-tone', 'sneaker', 'flat', 'ankle boot', 'lace-up boot', 'knee boot',
  ]),
  frames: Object.freeze(['black', 'tortoiseshell', 'steel', 'gold tone', 'navy', 'burgundy', 'clear', 'browline']),
  watch: Object.freeze(['none', 'steel three-hand', 'tourbillon chronograph', 'leather strap', 'smartwatch']),
  lapelPin: Object.freeze(['none', 'rank pin', 'silver bar', 'buttonhole flower']),
  shoeFinish: Object.freeze(['leather', 'polished', 'patent', 'suede']),
  tieStyle: Object.freeze(['plain', 'repp stripe', 'pin dot', 'foulard', 'knit', 'satin', 'check', 'tie bar']),
  bagStyle: Object.freeze(['briefcase', 'brass clasps', 'carbon twill', 'aluminium', 'canvas', 'quilted', 'pebble grain', 'saddle stitched']),
  umbrella: Object.freeze(['none', 'folding', 'walking', 'open']),
  headphones: Object.freeze(['none', 'over-ear', 'on-ear', 'earbuds']),
  heel: Object.freeze(['none', 'block', 'mid', 'high']),
  tattoo: Object.freeze(['none', ...TATTOO_MOTIFS.map((m) => m.name)]),
  tattooInk: Object.freeze(TATTOO_INKS.map((i) => i.name)),
  sleeves: Object.freeze(['full', 'rolled']),
  legwear: Object.freeze(['as hashed', 'bare', 'sheer', 'opaque']),
  highlight: Object.freeze(['none', 'streaks', 'wide streaks', 'front pieces', 'split', 'crown', 'dipped ends']),
  lipFinish: Object.freeze(['satin', 'matte', 'gloss']),
  eyeMakeup: Object.freeze(['none', 'soft wash', 'upper line', 'winged line', 'smoky']),
  blushPlace: Object.freeze(['cheek apple', 'cheekbone', 'nose and cheeks']),
  mole: Object.freeze(['none', 'left upper lip', 'right upper lip', 'left cheek', 'right cheek', 'left cheekbone', 'right cheekbone', 'chin']),
  scar: Object.freeze(['none', 'left brow', 'right brow', 'right forehead', 'nose bridge', 'left cheek', 'right cheek', 'upper lip', 'chin']),
  scarTone: Object.freeze(['by skin', 'lighter', 'darker']),
  birthmark: Object.freeze(['none', 'left cheek', 'right cheek', 'left jaw', 'right forehead', 'left brow']),
  birthmarkTone: Object.freeze(['brown', 'wine', 'grey', 'dark']),
  earStuds: Object.freeze(['none', 'left', 'right', 'both']),
  noseStud: Object.freeze(['none', 'left', 'right']),
  outfits: Object.freeze([
    Object.freeze({ top: 'suits', bottom: 'suits', matching: true, shirt: 'shirts', shoes: 'menShoes' }),
    Object.freeze({ top: 'blazers', bottom: 'chinos', matching: false, shirt: 'casualShirts', shoes: 'casualShoes' }),
    Object.freeze({ top: 'womenBlazers', bottom: 'darkTrousers', matching: true, shirt: 'blouses', shoes: 'womenShoes' }),
    Object.freeze({ top: 'womenTops', bottom: 'skirts', matching: false, shirt: 'blouses', shoes: 'womenShoes' }),
  ] as readonly Outfit[]),
})

/**
 * The middle step of a slider: the base person of humanoid.ts (near enough for the body sliders: 8 of 0..15, 4 of
 * 0..7; exactly for the face sliders, whose step 8 is the base face), and the age an upgraded look is given.
 */
export const LOOK_SLIDER_MIDDLE = Object.freeze({ slider: 8, head: 4, age: 3 })

/** The look word's bit that says the hair is long (the LONG_HAIR piece): derived from the hair style, never a slot of its own. */
export const LONG_HAIR_BIT = 2 + LOOK_PIECE_BIT.longHair

/**
 * Where each slot lives: [word, first bit, width]. Word 0 is the look word: bit 0 says it is a look at all (LOOK_NONE
 * is "as hashed"); the tie, bag, cup and glasses sit at bit 2 + their crowd bit, so `(word >> 2) & 46` is their part
 * of the mask the crowd's vertex stage tests with `(mask >> opt) & 1` (bit 6, LONG_HAIR_BIT, is written from the
 * hair style and read back for agreement only); the colours follow; the age and the undertone take bits 26 to 30,
 * where the legacy height and build lived; bit 31 is spare. Word 1 is the figure word: the eight body sliders,
 * 5 + 6 × 4 + 3 = 32 bits. Word 2 is the face word: the seven face sliders at four bits each and the hair style at
 * three; bit 31 is spare. Word 3 is the wardrobe word: the layer at two bits, the trim and the scarf at three each
 * (0 is matching, or none); bits 8 to 31 are spare. Word 4 is the skin word: the skin's high bits (LOOK_FIELD_HIGH:
 * a Monk tone is option 8 and up, past the look word's three bits), vitiligo at three bits and freckles at two, the hair
 * style's high bits, the curl, the headwear and its cloth, the facial hair, the hearing devices, a prosthetic limb and
 * its finish; bits 30 and 31 are spare. Word 5 is the cloth word: the top's weave and the bottom's at four bits each,
 * then the outer layer's cut at four, then the lower garment's cut at four, then the sleeves at two (0 full, as
 * before; 1 rolled to the elbow), then the legs at two (0 as hashed, as before; bare, sheer, opaque), then the hair's
 * highlight at three (0 none, as before) and its colour at four; bits 27 to 31 are spare. Word 6 is the
 * accessory word, paint on the meshes the body already has: the shoe's style at five bits (twelve of thirty-two, room
 * to grow), the glasses' frame finish at four, the watch at three, the lapel pin at three; then, from bit 21, the
 * shoe's finish at two, the tie's style at three and the bag's at three; and three pieces, not paint, at bits 15, 17
 * and 19: the umbrella at two, the headphones at two and the heel at two; bits 29 to 31 are spare. Word 7 is the tattoo word: the design on the left hand, the right hand, the neck and the nape
 * at seven bits each (0 is none, 1 to 64 a design's id: tattoo.ts TATTOO_MOTIFS), then the ink at three (0 is black,
 * as before); bits 0 to 30 are its fields. Its bit 31 is never a field's: the crowd's fragment stage reads a person
 * in no chosen look as word 7 with that bit alone set, the street flag that draws their tattoos from their seed, so
 * no worn look may set it and unpackGenome refuses one that does (LOOK_STREET_FLAG). Word 8 is the second tattoo
 * word: the left forearm's design and the right's at seven bits each, shown below sleeves rolled to the elbow, then
 * the left calf's and the right ankle's, shown on bare or sheer legs; bits 28 to 31 are spare. Word 9 is the makeup
 * word: the eye colour at four bits (0 as hashed, as before; 1 to 12 LOOK_PALETTE.eyes) and the person's left eye's at
 * four (0 matching), the lip colour at four (0 none) and its finish at two, the eye makeup at three and its shade at
 * three, the blush at three and its place at two; bits 25 to 31 are spare. Word 10 is the marks word: a mole's place
 * at four bits, a scar's at four and its tone at two, a birthmark at three, the ear studs at two, the nose stud at two
 * and the studs' metal at three (0 is none for the places and the studs; for the scar's tone it is by the skin, for the
 * metal yellow gold), then the birthmark's tone at two; bits 22 to 31 are spare. Words 11 to 15 (LOOK_WORDS) are spare, and unpackGenome requires every spare bit of the words from 4 on to be zero, so
 * a reader older than a field refuses a look that sets it rather than drop it. Every width is pinned to hold its
 * slot's largest option count (with its high bits, for a slot that has them).
 */
export const LOOK_FIELD: Readonly<Record<LookSlot, readonly [word: number, shift: number, width: number]>> = Object.freeze({
  body: [0, 1, 2],
  tie: [0, 2 + LOOK_PIECE_BIT.tie, 1],
  bag: [0, 2 + LOOK_PIECE_BIT.bag, 1],
  cup: [0, 2 + LOOK_PIECE_BIT.cup, 1],
  eyewear: [0, 2 + LOOK_PIECE_BIT.glasses, 1],
  skin: [0, 8, 3],
  hairColour: [0, 11, 4],
  top: [0, 15, 3],
  bottom: [0, 18, 3],
  shirt: [0, 21, 3],
  shoes: [0, 24, 2],
  age: [0, 26, 3],
  undertone: [0, 29, 2],
  height: [1, 0, 5],
  mass: [1, 5, 4],
  muscle: [1, 9, 4],
  shoulders: [1, 13, 4],
  hips: [1, 17, 4],
  legs: [1, 21, 4],
  posture: [1, 25, 4],
  head: [1, 29, 3],
  brow: [2, 0, 4],
  jaw: [2, 4, 4],
  chin: [2, 8, 4],
  cheek: [2, 12, 4],
  nose: [2, 16, 4],
  eyes: [2, 20, 4],
  lips: [2, 24, 4],
  hairStyle: [2, 28, 3],
  layer: [3, 0, 2],
  trim: [3, 2, 3],
  scarf: [3, 5, 3],
  vitiligo: [4, 2, 3],
  freckles: [4, 5, 2],
  curl: [4, 9, 4],
  headwear: [4, 13, 3],
  headwearColour: [4, 16, 3],
  facialHair: [4, 19, 3],
  hearing: [4, 22, 3],
  prosthetic: [4, 25, 3],
  prostheticFinish: [4, 28, 2],
  topWeave: [5, 0, 4],
  bottomWeave: [5, 4, 4],
  cut: [5, 8, 4],
  bottomCut: [5, 12, 4],
  sleeves: [5, 16, 2],
  legwear: [5, 18, 2],
  footwear: [6, 0, 5],
  frames: [6, 5, 4],
  watch: [6, 9, 3],
  lapelPin: [6, 12, 3],
  umbrella: [6, 15, 2],
  headphones: [6, 17, 2],
  heel: [6, 19, 2],
  shoeFinish: [6, 21, 2],
  tieStyle: [6, 23, 3],
  bagStyle: [6, 26, 3],
  tattooHand: [7, 0, 7],
  tattooHandR: [7, 7, 7],
  tattooNeck: [7, 14, 7],
  tattooNape: [7, 21, 7],
  tattooInk: [7, 28, 3],
  tattooForearm: [8, 0, 7],
  tattooForearmR: [8, 7, 7],
  tattooCalf: [8, 14, 7],
  tattooAnkleR: [8, 21, 7],
  highlight: [5, 20, 3],
  highlightColour: [5, 23, 4],
  iris: [9, 0, 4],
  irisLeft: [9, 4, 4],
  lipColour: [9, 8, 4],
  lipFinish: [9, 12, 2],
  eyeMakeup: [9, 14, 3],
  eyeShade: [9, 17, 3],
  blush: [9, 20, 3],
  blushPlace: [9, 23, 2],
  mole: [10, 0, 4],
  scar: [10, 4, 4],
  scarTone: [10, 8, 2],
  birthmark: [10, 10, 3],
  earStuds: [10, 13, 2],
  noseStud: [10, 15, 2],
  studMetal: [10, 17, 3],
  birthmarkTone: [10, 20, 2],
})

/**
 * The bit of the genome no look may set: word 7's top bit, which the crowd's fragment stage reads as "this person
 * wears no chosen look: draw their tattoos from their seed". GENOME_BITS never holds it.
 */
export const LOOK_STREET_FLAG = Object.freeze({ word: 7, bit: 31 })

/**
 * The slots that outgrew their first field: the value's bits past that field's width go here, [word, shift, width].
 * An older look's value fits its first field, so these bits are zero for it and its four words are what they were.
 */
export const LOOK_FIELD_HIGH: Readonly<Partial<Record<LookSlot, readonly [word: number, shift: number, width: number]>>> = Object.freeze({
  skin: [4, 0, 2],
  hairStyle: [4, 7, 2],
})

/** The genome's length in u32 words: the look, figure, face and wardrobe words, the skin word, the cloth word, the accessory word, the two tattoo words, the makeup word, the marks word, and five spare. */
export const LOOK_WORDS = 16

/** The legacy look word's height and build fields (three bits each), read by the upgrade alone. */
export const LEGACY_LOOK_FIELD = Object.freeze({ height: [26, 3] as const, build: [29, 3] as const, steps: 8 })

/** The word that means "dressed as the hash dresses everyone": bit 0 clear. */
export const LOOK_NONE = 0

/**
 * The legacy proportions: scale = base + step / 7 × range of the base height (a woman's body spanned a narrower
 * range), and the width the same. The upgrade maps them onto the stature and the mass.
 */
const LEGACY_SCALE = Object.freeze({
  heightMan: Object.freeze({ base: 0.94, range: 0.14 }),
  heightWoman: Object.freeze({ base: 0.92, range: 0.1 }),
  build: Object.freeze({ base: 0.94, range: 0.14 }),
})

/**
 * The hashed crowd's stature, in steps of the height slider per body (crowd.ts: `from + round(h(6) × span)`): men
 * 1.64 m to 2.00 m, women 1.55 m to 1.87 m. The other sliders are hashed over their whole range from the vertex
 * chain's later links (LOOK_HASHED_SLIDER, LOOK_HASHED_FACE).
 */
export const LOOK_STATURE = Object.freeze({
  man: Object.freeze({ from: 8, span: 20 }),
  woman: Object.freeze({ from: 3, span: 18 }),
})
/** The link of the vertex hash chain (LOOK_HASH.pieces) each hashed body slider is rounded from (the height's is 6). */
export const LOOK_HASHED_SLIDER: Readonly<Record<Exclude<LookSlider, 'height'>, number>> = Object.freeze({
  mass: 7, muscle: 9, shoulders: 10, hips: 11, legs: 12, posture: 13, head: 14,
})
/** The link of the vertex chain each hashed face slider is rounded from. */
export const LOOK_HASHED_FACE: Readonly<Record<LookFaceSlider, number>> = Object.freeze({
  brow: 15, jaw: 16, chin: 17, cheek: 18, nose: 19, eyes: 20, lips: 21,
})
/** The link of the vertex chain that splits the hair that is not short into long, a bob or a bun (women), or bald (a few men). */
export const LOOK_HASHED_HAIR_SPLIT = 22
/** The link of the vertex chain the outer layer is drawn from (under LOOK_ODDS.shirtSleeves shirt sleeves, from LOOK_ODDS.coat a coat, else the jacket) and the one a scarf is worn above LOOK_ODDS.scarf on. */
export const LOOK_HASHED_LAYER = 23
export const LOOK_HASHED_SCARF = 24
/** The link of the vertex chain the headwear is drawn from (LOOK_ODDS: a hijab or a head wrap for a few women, a turban, a kippah or a flat cap for a few men). */
export const LOOK_HASHED_HEADWEAR = 25
/** The link of the vertex chain hearing devices are drawn from (LOOK_ODDS: hearing aids for a few, an implant for fewer). */
export const LOOK_HASHED_HEARING = 26
/**
 * The links of the vertex chain the street's umbrella is drawn from (LOOK_ODDS: a folding or a walking umbrella, in a
 * hand with no cup) and its headphones (on-ear, over-ear or earbuds, on a head with no headwear and no hearing
 * device).
 */
export const LOOK_HASHED_UMBRELLA = 27
export const LOOK_HASHED_HEADPHONES = 28
/** The link of the vertex chain the street's heel is drawn from (LOOK_ODDS: a block, a mid or a high heel, under the pantsuit's and the skirt suit's shoes). */
export const LOOK_HASHED_HEEL = 29
/** The bodies (LOOK_BODIES) whose shoes the street sets on a heel: the pantsuit and the skirt suit (crowd.ts the same). */
export const STREET_HEEL_BODIES: ReadonlySet<number> = new Set([2, 3])
/**
 * The links of the fragment chain (LOOK_HASH.colours) the age, the undertone and the iris colour are drawn from; the
 * trim's contrast (above LOOK_ODDS.trim it is a trim cloth, else matching) and that cloth; the scarf's cloth; whether
 * the skin has vitiligo (above LOOK_ODDS.vitiligo) and its pattern, freckles (above LOOK_ODDS.freckles) and how many;
 * `marks` and the two links after it, where on a person the patches and freckles fall (crowd.ts, not a slot); the
 * headwear's cloth, the curl pattern, facial hair and its style, a prosthetic limb, which and its finish; whether the
 * top is woven with a pattern (above LOOK_ODDS.weave) and which of the body's WEAVE_STREET; whether the outer layer
 * has a cut of its own (above LOOK_ODDS.cut) and which of the body's CUT_STREET; whether the trousers or the skirt
 * have one (above LOOK_ODDS.bottomCut) and which of the body's BOTTOM_CUT_STREET; whether the shoes have a style
 * (above LOOK_ODDS.footwear) and which of the body's FOOTWEAR_STREET; whether glasses have a finish of their own
 * (above LOOK_ODDS.frames) and which; the watch; the lapel pin; then the tattoos (streetTattoos): whether a person
 * carries ink (above LOOK_ODDS.tattoo), which zone set (tattoo.ts TATTOO_STREET_SETS), the design on the set's first
 * zone and on its second, and the ink; then the shoe's finish, the tie's style and the bag's, each whether (above
 * LOOK_ODDS.shoeFinish, tieStyle, bagStyle) and which. The accessory word's links and the tattoos' are the colours'
 * chain's alone (38 to 55; 54 is skipped, as it truncates to the pieces' 32), so no pieces link is spent and no draw
 * before them moves.
 */
export const LOOK_HASHED_COLOUR = Object.freeze({ age: 7, undertone: 8, iris: 13, trim: 14, scarfCloth: 15, trimCloth: 16, vitiligo: 17, vitiligoPattern: 18, freckles: 19, frecklesDensity: 20, marks: 21, headwearCloth: 24, curl: 25, facialHair: 26, facialHairStyle: 31, prosthetic: 28, prostheticLimb: 29, prostheticFinish: 30, weave: 32, weavePick: 33, cut: 34, cutPick: 35, bottomCut: 36, bottomCutPick: 37, footwear: 38, footwearPick: 39, frames: 40, framesPick: 41, watch: 42, lapelPin: 43, tattoo: 44, tattooZones: 45, tattooFirst: 46, tattooSecond: 47, tattooInk: 48, shoeFinish: 49, shoeFinishPick: 50, tieStyle: 51, tieStylePick: 52, bagStyle: 53, bagStylePick: 55 })

const isBody = (v: unknown): v is LookBody => v === 0 || v === 1 || v === 2 || v === 3
const womanBody = (body: LookBody): boolean => body >= 2
const hex6 = (n: number) => `#${n.toString(16).padStart(6, '0')}`
const swatches = (list: readonly number[]): LookOption[] => list.map((hex) => ({ name: hex6(hex), hex }))
const named = (names: readonly string[]): LookOption[] => names.map((name) => ({ name, hex: null }))
/** A named palette's options: each colour under its name (LOOK_COLOUR_NAMES), its swatch beside it. */
const tones = (palette: NamedPalette): LookOption[] => LOOK_PALETTE[palette].map((hex, i) => ({ name: LOOK_COLOUR_NAMES[palette][i], hex }))
const steps = (n: number): LookOption[] => Array.from({ length: n }, (_, i) => ({ name: `${i + 1}`, hex: null }))
const isSlider = (slot: string): slot is LookSlider => (LOOK_BODY_SLIDERS as readonly string[]).includes(slot)
const isFaceSlider = (slot: string): slot is LookFaceSlider => (LOOK_FACE_SLIDERS as readonly string[]).includes(slot)
/** A tattoo zone's slot: its sixty-five options are too many to list in a refusal, so the console names the range and the completion instead. */
const isTattooZone = (slot: string): boolean => TATTOO_ZONES.some((z) => z.slot === slot)

/** The stature a height step names, m (step 0 is 1.50 m, step 31 is 2.05 m). */
export function statureOf(step: number): number {
  const s = WARDROBE.stature
  const i = Number.isFinite(step) ? Math.min(s.steps - 1, Math.max(0, Math.round(step))) : 0
  return s.min + (i * (s.max - s.min)) / (s.steps - 1)
}
/** The height step nearest a stature in metres (clamped to the slider). */
export function statureStep(metres: number): number {
  const s = WARDROBE.stature
  if (!Number.isFinite(metres)) return LOOK_SLIDER_MIDDLE.slider
  return Math.min(s.steps - 1, Math.max(0, Math.round(((metres - s.min) / (s.max - s.min)) * (s.steps - 1))))
}
/** A Monk tone's name, as the scale numbers them: "mst-01" (lightest) to "mst-10" (deepest). */
const monkName = (i: number): string => `mst-${String(i + 1).padStart(2, '0')}`
/** The skin option of Monk tone `i` (0 is MST-01): the tones follow the eight older ones. */
export const monkSkin = (i: number): number => LOOK_PALETTE.skin.length + i
const stature = (): LookOption[] => Array.from({ length: WARDROBE.stature.steps }, (_, i) => ({ name: `${statureOf(i).toFixed(2)} m`, hex: null }))

/** The options a slot may hold for a body, in index order. */
export function lookOptions(body: LookBody, slot: LookSlot, layer: number = LAYER.jacket): readonly LookOption[] {
  const outfit = WARDROBE.outfits[body]
  switch (slot) {
    case 'body': return named(LOOK_BODIES)
    case 'height': return stature()
    case 'mass': case 'muscle': case 'shoulders': case 'hips': case 'legs': case 'posture': return steps(WARDROBE.sliderSteps)
    case 'head': return steps(WARDROBE.headSteps)
    case 'brow': case 'jaw': case 'chin': case 'cheek': case 'nose': case 'eyes': case 'lips': return steps(WARDROBE.sliderSteps)
    case 'skin': return [...swatches(LOOK_PALETTE.skin), ...LOOK_PALETTE.monk.map((hex, i) => ({ name: monkName(i), hex }))]
    case 'age': return steps(WARDROBE.ageSteps)
    case 'undertone': return named(WARDROBE.undertone)
    case 'vitiligo': return named(WARDROBE.vitiligo)
    case 'freckles': return named(WARDROBE.freckles)
    case 'hairStyle': return named(WARDROBE.hairStyle)
    case 'curl': return named(WARDROBE.curl)
    case 'headwear': return named(WARDROBE.headwear)
    case 'headwearColour': return swatches(LOOK_PALETTE.headwear)
    case 'facialHair': return named(WARDROBE.facialHair)
    case 'hearing': return named(WARDROBE.hearing)
    case 'prosthetic': return named(WARDROBE.prosthetic)
    case 'prostheticFinish': return named(WARDROBE.prostheticFinish)
    case 'topWeave': return named(WARDROBE.weave)
    // Option 0 follows the top where the trousers are its cloth (a matching outfit's), and is plain on the rest.
    case 'bottomWeave': return [{ name: outfit.matching ? 'matching' : 'plain', hex: null }, ...named(WARDROBE.weave.slice(1))]
    // The eight natural colours and grey keep their numbers; the dyes follow (DYE_FROM), and a highlight is any of them.
    case 'hairColour': case 'highlightColour': return [...swatches(LOOK_PALETTE.hair), { name: 'grey', hex: GREY_HAIR }, ...tones('dyes')]
    case 'highlight': return named(WARDROBE.highlight)
    // The makeup word's slots and the marks word's: one list for every body, each 0 the face as it was before them.
    case 'iris': return [{ name: 'as hashed', hex: null }, ...tones('eyes')]
    case 'irisLeft': return [{ name: 'matching', hex: null }, ...tones('eyes')]
    case 'lipColour': return [{ name: 'none', hex: null }, ...tones('lips')]
    case 'lipFinish': return named(WARDROBE.lipFinish)
    case 'eyeMakeup': return named(WARDROBE.eyeMakeup)
    case 'eyeShade': return tones('shades')
    case 'blush': return [{ name: 'none', hex: null }, ...tones('blushes')]
    case 'blushPlace': return named(WARDROBE.blushPlace)
    case 'mole': return named(WARDROBE.mole)
    case 'scar': return named(WARDROBE.scar)
    case 'scarTone': return named(WARDROBE.scarTone)
    case 'birthmark': return named(WARDROBE.birthmark)
    case 'birthmarkTone': return named(WARDROBE.birthmarkTone)
    case 'earStuds': return named(WARDROBE.earStuds)
    case 'noseStud': return named(WARDROBE.noseStud)
    case 'studMetal': return tones('metals')
    case 'layer': return named(WARDROBE.layer)
    case 'cut': return named(WARDROBE.cut)
    case 'bottomCut': return named(body === 3 ? WARDROBE.skirtCut : WARDROBE.trouserCut)
    // The layer owns the top's dye: a coat draws from the coats, as many as the body's own jacket palette holds (the slot's width is the jacket's).
    case 'top': return layer === LAYER.coat ? swatches(LOOK_PALETTE.coats).slice(0, LOOK_PALETTE[outfit.top].length) : swatches(LOOK_PALETTE[outfit.top])
    case 'trim': return [{ name: 'matching', hex: null }, ...swatches(LOOK_PALETTE.trims)]
    case 'scarf': return [{ name: 'none', hex: null }, ...swatches(LOOK_PALETTE.scarves)]
    case 'bottom': return [...(outfit.matching ? [{ name: 'matching', hex: null }] : []), ...swatches(LOOK_PALETTE[outfit.bottom])]
    case 'shirt': return swatches(LOOK_PALETTE[outfit.shirt])
    case 'shoes': return swatches(LOOK_PALETTE[outfit.shoes])
    case 'tie': return named(WARDROBE.tie)
    case 'eyewear': return named(WARDROBE.eyewear)
    case 'bag': return named(WARDROBE.bag)
    case 'cup': return named(WARDROBE.cup)
    // The accessory word's slots: one list for every body, so a body change keeps them as they are.
    case 'footwear': return named(WARDROBE.footwear)
    case 'frames': return named(WARDROBE.frames)
    case 'watch': return named(WARDROBE.watch)
    case 'lapelPin': return named(WARDROBE.lapelPin)
    case 'shoeFinish': return named(WARDROBE.shoeFinish)
    case 'tieStyle': return named(WARDROBE.tieStyle)
    case 'bagStyle': return named(WARDROBE.bagStyle)
    case 'umbrella': return named(WARDROBE.umbrella)
    case 'headphones': return named(WARDROBE.headphones)
    case 'heel': return named(WARDROBE.heel)
    // The tattoo word's slots: every zone offers every design, and the ink is a swatch (its sRGB, for the card).
    case 'tattooHand': case 'tattooHandR': case 'tattooNeck': case 'tattooNape': return named(WARDROBE.tattoo)
    case 'tattooInk': return TATTOO_INKS.map((i) => ({ name: i.name, hex: i.hex }))
    // The forearms (word 8): the same designs, shown below sleeves rolled to the elbow (the cloth word's sleeves).
    case 'tattooForearm': case 'tattooForearmR': return named(WARDROBE.tattoo)
    case 'sleeves': return named(WARDROBE.sleeves)
    // The left calf and the right ankle (word 8): the same designs again, shown where the legs are bare or sheer (the
    // cloth word's legwear).
    case 'tattooCalf': case 'tattooAnkleR': return named(WARDROBE.tattoo)
    case 'legwear': return named(WARDROBE.legwear)
  }
}

/** Each body's sizes, counted as they are first asked for: the lists never change. */
const SIZES: readonly Map<LookSlot, number>[] = LOOK_BODIES.map(() => new Map())
/** How many options a slot has for a body. (A look is checked slot by slot, so the lists are not built again for it.) */
export function lookSize(body: LookBody, slot: LookSlot): number {
  const have = SIZES[body].get(slot)
  if (have !== undefined) return have
  const size = lookOptions(body, slot).length
  SIZES[body].set(slot, size)
  return size
}

/**
 * The cloth a matching option wears: matching trousers the jacket's, whatever layer is over it (the shader reads the
 * jacket's palette for them, a coat hides the jacket, not the trousers); a matching trim the outer layer's (the top's
 * swatch: the coat's under a coat). Null for a body whose trousers never match.
 */
export function matchingSwatch(look: Look, slot: 'bottom' | 'trim'): number | null {
  const body = look.body as LookBody
  if (slot === 'trim') return lookSwatch(look, 'top')
  return WARDROBE.outfits[body].matching ? lookOptions(body, 'top', LAYER.jacket)[look.top]?.hex ?? null : null
}

/**
 * The swatch a colour slot shows (the top's: the coat's cloth under a coat; matching trousers and a matching trim as
 * matchingSwatch gives them), or null for a slot without one (a scarf not worn).
 */
export function lookSwatch(look: Look, slot: LookSlot): number | null {
  const body = look.body as LookBody
  const hex = lookOptions(body, slot, look.layer)[look[slot]]?.hex ?? null
  if (hex === null && ((slot === 'bottom' && look.bottom === 0) || (slot === 'trim' && look.trim === 0))) return matchingSwatch(look, slot)
  return hex
}

/** A body slider's step as the 0..1 the shader and humanoid.ts take (the height's is its stature, m). */
export function sliderValue(slot: LookSlider, step: number): number {
  if (slot === 'height') return statureOf(step)
  const n = slot === 'head' ? WARDROBE.headSteps : WARDROBE.sliderSteps
  return Math.min(n - 1, Math.max(0, step)) / (n - 1)
}

/** A face slider's step as the −1..1 the shader and humanoid.ts take: (step − 8) / 8, so step 8 is exactly the base face. */
export function faceValue(step: number): number {
  const mid = LOOK_SLIDER_MIDDLE.slider
  return (Math.min(WARDROBE.sliderSteps - 1, Math.max(0, step)) - mid) / mid
}

/** The body shape a look's figure describes (humanoid.ts: the card's silhouette and the eye height are drawn from it). */
export function bodyShapeOf(look: Look): BodyShape {
  return Object.freeze({
    height: statureOf(look.height),
    mass: sliderValue('mass', look.mass),
    muscle: sliderValue('muscle', look.muscle),
    shoulders: sliderValue('shoulders', look.shoulders),
    hips: sliderValue('hips', look.hips),
    legs: sliderValue('legs', look.legs),
    posture: sliderValue('posture', look.posture),
    head: sliderValue('head', look.head),
  })
}

/** The face shape a look's face sliders describe (humanoid.ts: the card's face view is drawn from it). */
export function faceShapeOf(look: Look): FaceShape {
  return Object.freeze({
    brow: faceValue(look.brow), jaw: faceValue(look.jaw), chin: faceValue(look.chin), cheek: faceValue(look.cheek),
    nose: faceValue(look.nose), eyes: faceValue(look.eyes), lips: faceValue(look.lips),
  })
}

/** The factor the crowd shader scales the base body by for a look: its stature over the base height (humanoid.ts). */
export function heightScale(look: Look): number {
  return statureOf(look.height) / HEIGHT_BASE
}

/**
 * How much higher a look stands on its heel, m (humanoid.ts heelPose at the look's legs, by its stature's scale): the
 * player's first-person eye rises by it (engine.ts setLook). 0 with no heel.
 */
export function heelRiseOf(look: Look): number {
  const heel = look.heel ?? HEEL.none
  return heel === HEEL.none ? 0 : heelPose(heel, shapeFactors(bodyShapeOf(look)).legs).rise * heightScale(look)
}

const hasOwn = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k)

/** A v2 slot's option count: the hair had two styles then; the rest as today. */
const v2Size = (body: LookBody, slot: V2Slot): number => (slot === 'hairStyle' ? 2 : lookSize(body, slot))
/** The hair styles a look kept before the genome could hold (the face's five: HAIR_STYLES' first). */
const OLDER_HAIR_STYLES = 5
/** A v3 slot's option count: the five hair styles then; the rest as today. */
const v3Size = (body: LookBody, slot: LookSlot): number => (slot === 'hairStyle' ? OLDER_HAIR_STYLES : lookSize(body, slot))

/**
 * A look kept before the wardrobe's layers (exactly the twenty-nine v3 slots, each within its options), upgraded: the
 * jacket layer, a matching trim, no scarf. Null for anything else. Pure, so two browsers upgrade one old look to one
 * new look.
 */
export function upgradeFaceLook(raw: unknown): Look | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null
  const r = raw as Record<string, unknown>
  if (Object.keys(r).length !== LOOK_V3_SLOTS.length || !isBody(r.body)) return null
  const body = r.body
  const out: Record<string, number> = {}
  for (const slot of LOOK_V3_SLOTS) {
    if (!hasOwn(r, slot)) return null
    const v = r[slot]
    if (typeof v !== 'number' || !Number.isInteger(v) || v < 0 || v >= v3Size(body, slot)) return null
    out[slot] = v + 0
  }
  out.layer = LAYER.jacket
  out.trim = 0
  out.scarf = 0
  return validateLook(out)
}
const legacySize = (body: LookBody, slot: LegacySlot): number => (slot === 'height' || slot === 'build' ? LEGACY_LOOK_FIELD.steps : v2Size(body, slot))

/**
 * A look kept before the face existed (exactly the twenty v2 slots, each within its options then), upgraded: the
 * face sliders to the middle step (the base face), the age to LOOK_SLIDER_MIDDLE.age, the undertone neutral, the
 * hair style carried (short or long keep their numbers). Null for anything else. Pure, so two browsers upgrade one
 * old look to one new look.
 */
export function upgradeFigureLook(raw: unknown): Look | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null
  const r = raw as Record<string, unknown>
  if (Object.keys(r).length !== LOOK_V2_SLOTS.length || !isBody(r.body)) return null
  const body = r.body
  const out: Record<string, number> = {}
  for (const slot of LOOK_V2_SLOTS) {
    if (!hasOwn(r, slot)) return null
    const v = r[slot]
    if (typeof v !== 'number' || !Number.isInteger(v) || v < 0 || v >= v2Size(body, slot)) return null
    out[slot] = v + 0
  }
  for (const slot of LOOK_FACE_SLIDERS) out[slot] = LOOK_SLIDER_MIDDLE.slider
  out.age = LOOK_SLIDER_MIDDLE.age
  out.undertone = 0
  return upgradeFaceLook(out)
}

/**
 * A look kept before the figure existed (exactly the fourteen legacy slots, each within its options), upgraded: the
 * height step becomes the stature it drew (the legacy scale of the base height, to the nearest step), the build step
 * the mass, the rest of the figure the middle step, then the face as upgradeFigureLook gives it. Null for anything
 * else.
 */
export function upgradeLegacyLook(raw: unknown): Look | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null
  const r = raw as Record<string, unknown>
  if (Object.keys(r).length !== LEGACY_LOOK_SLOTS.length || !isBody(r.body)) return null
  const body = r.body
  const old: Record<string, number> = {}
  for (const slot of LEGACY_LOOK_SLOTS) {
    if (!hasOwn(r, slot)) return null
    const v = r[slot]
    if (typeof v !== 'number' || !Number.isInteger(v) || v < 0 || v >= legacySize(body, slot)) return null
    old[slot] = v + 0
  }
  const scale = womanBody(body) ? LEGACY_SCALE.heightWoman : LEGACY_SCALE.heightMan
  const metres = (scale.base + (old.height / (LEGACY_LOOK_FIELD.steps - 1)) * scale.range) * HEIGHT_BASE
  const out: Record<string, number> = { ...old }
  delete out.build
  out.height = statureStep(metres)
  out.mass = Math.round((old.build / (LEGACY_LOOK_FIELD.steps - 1)) * (WARDROBE.sliderSteps - 1))
  for (const slot of LOOK_BODY_SLIDERS) if (slot !== 'height' && slot !== 'mass') out[slot] = slot === 'head' ? LOOK_SLIDER_MIDDLE.head : LOOK_SLIDER_MIDDLE.slider
  return upgradeFigureLook(out)
}

const SLOT_NAMES: ReadonlySet<string> = new Set(LOOK_SLOTS)
const GENOME_SLOT_NAMES: ReadonlySet<string> = new Set(LOOK_GENOME_SLOTS)

/**
 * The look a value is, or null: an object with every slot of the four words (LOOK_V4_SLOTS) and any of the genome's
 * later slots (LOOK_GENOME_SLOTS: one left out is 0, as before it existed), every one an integer within its options
 * for the body named, and no other key; or a twenty-nine-slot look from before the layers (upgradeFaceLook), a
 * twenty-slot look from before the face (upgradeFigureLook), or a legacy fourteen-slot look (upgradeLegacyLook).
 * Nothing else is accepted (not a string, an array, a float, a negative, an unknown key), so a stored or typed
 * record can only ever name what the crowd wears.
 */
export function validateLook(raw: unknown): Look | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null
  const r = raw as Record<string, unknown>
  const names = Object.keys(r)
  const keys = names.length
  if (keys === LEGACY_LOOK_SLOTS.length && hasOwn(r, 'build')) return upgradeLegacyLook(r)
  if (keys === LOOK_V2_SLOTS.length && !hasOwn(r, 'brow')) return upgradeFigureLook(r)
  if (keys === LOOK_V3_SLOTS.length && !hasOwn(r, 'layer')) return upgradeFaceLook(r)
  if (keys < LOOK_V4_SLOTS.length || keys > LOOK_SLOTS.length || !names.every((k) => SLOT_NAMES.has(k))) return null
  if (!isBody(r.body)) return null
  const body = r.body
  const out: Record<string, number> = {}
  for (const slot of LOOK_SLOTS) {
    if (!hasOwn(r, slot)) {
      if (!GENOME_SLOT_NAMES.has(slot)) return null
      out[slot] = 0
      continue
    }
    const v = r[slot]
    if (typeof v !== 'number' || !Number.isInteger(v) || v < 0 || v >= lookSize(body, slot)) return null
    out[slot] = v + 0
  }
  return Object.freeze(out) as Look
}

/** What a highlight is put on in where its own colour would be lost in the hair's: blonde, or on hair that hides that (blonde, or all of it grey with age) copper. */
const FIRST_HIGHLIGHT: readonly number[] = Object.freeze([5, DYE_FROM + 1])
/**
 * A look with one slot changed, or null if the slot or the value is not in the catalogue. Changing the body keeps
 * every other slot where it still exists for the new body and moves the rest to that slot's last option; between
 * the skirt suit and a trouser body the lower cut goes back to straight (its options are the other garment's). A
 * highlight put on hair that had none shows at once: a second colour nobody would see (the hair's own, as it is until
 * one is chosen on black hair) goes to the first that does.
 */
export function withLookSlot(look: Look, slot: LookSlot, value: number): Look | null {
  if (!Number.isInteger(value) || value < 0) return null
  if (slot === 'body') {
    if (!isBody(value)) return null
    const out: Record<string, number> = {}
    for (const s of LOOK_SLOTS) out[s] = s === 'body' ? value : Math.min(look[s], lookSize(value, s) - 1)
    // A trouser cut is no skirt's: between the skirt suit and a trouser body the lower cut starts straight again.
    if ((look.body === 3) !== (value === 3)) out.bottomCut = 0
    return validateLook(out)
  }
  const out = validateLook({ ...look, [slot]: value })
  if (out === null || slot !== 'highlight' || value === HIGHLIGHT.none || look.highlight !== HIGHLIGHT.none) return out
  const shows = [out.highlightColour, ...FIRST_HIGHLIGHT].find((colour) => lookCover({ ...out, highlightColour: colour }, 'highlightColour') === null)
  return validateLook({ ...out, highlightColour: shows ?? out.highlightColour })
}

/** A valid look's words, all of them, in one pass over its slots. */
function packWords(look: Look): number[] {
  const out = new Array<number>(LOOK_WORDS).fill(0)
  out[0] = 1
  for (const slot of LOOK_SLOTS) {
    const [word, shift, width] = LOOK_FIELD[slot]
    out[word] |= (look[slot] & ((1 << width) - 1)) << shift
    const high = LOOK_FIELD_HIGH[slot]
    if (high) out[high[0]] |= (look[slot] >>> width) << high[1]
  }
  // The long-hair piece's bit, from the style (the shader and lookMask build the hair bits from the style itself).
  if (look.hairStyle === HAIR.long) out[0] |= 1 << LONG_HAIR_BIT
  return out.map((w) => w >>> 0)
}
const packWord = (look: Look, word: number): number => packWords(look)[word]

/** The look word (crowd.look): bit 0 set, the body, the pieces, the colours, the age and the undertone. Only a valid look packs (else LOOK_NONE). */
export function packLook(look: Look): number {
  const valid = validateLook(look)
  return valid === null ? LOOK_NONE : packWord(valid, 0)
}

/** The figure word (crowd.figure's first): the eight body sliders' steps. 0 for a look outside the wardrobe (with LOOK_NONE beside it, it is nothing). */
export function packFigure(look: Look): number {
  const valid = validateLook(look)
  return valid === null ? 0 : packWord(valid, 1)
}

/** The face word (crowd.figure's second): the seven face sliders' steps and the hair style. 0 for a look outside the wardrobe. */
export function packFace(look: Look): number {
  const valid = validateLook(look)
  return valid === null ? 0 : packWord(valid, 2)
}

/** The wardrobe word (crowd.figure's third): the layer, the trim and the scarf. 0 for a look outside the wardrobe. */
export function packWardrobe(look: Look): number {
  const valid = validateLook(look)
  return valid === null ? 0 : packWord(valid, 3)
}

/**
 * The whole genome, LOOK_WORDS words: the look, figure, face and wardrobe words, the later words from the skin word to
 * the marks word, then the spare ones (zero). An older look's words 4 and up are all zero. LOOK_NONE and zeros for a
 * look outside the wardrobe.
 */
export function packGenome(look: Look): number[] {
  const valid = validateLook(look)
  return valid === null ? new Array<number>(LOOK_WORDS).fill(0) : packWords(valid)
}

const isWord = (word: number): boolean => Number.isInteger(word) && word >= 0 && word <= 0xffffffff

/** Each genome word's bits that some field holds (words 4 and up: a bit outside them must be zero). */
const GENOME_BITS: readonly number[] = (() => {
  const bits = new Array<number>(LOOK_WORDS).fill(0)
  bits[0] = 1 | (1 << LONG_HAIR_BIT)
  for (const slot of LOOK_SLOTS) {
    const [w, shift, width] = LOOK_FIELD[slot]
    bits[w] |= ((1 << width) - 1) << shift
    const high = LOOK_FIELD_HIGH[slot]
    if (high) bits[high[0]] |= ((1 << high[2]) - 1) << high[1]
  }
  // The street flag is the shader's, never a field's: a field that took it would let a worn look pass for the street.
  if (((bits[LOOK_STREET_FLAG.word] >>> LOOK_STREET_FLAG.bit) & 1) === 1) throw new Error('a look field holds the street flag (LOOK_STREET_FLAG)')
  return bits.map((b) => b >>> 0)
})()

/**
 * The look a genome carries (four to LOOK_WORDS words; the words not given are zero), or null for LOOK_NONE, for any
 * set whose fields are outside the catalogue, for a bit set in words 4 and up that no field holds (a later layout's,
 * or a forgery), and for a look word whose long-hair bit disagrees with the face word's style (a forged pair: the
 * shader would draw one and the console report the other).
 */
export function unpackGenome(genome: ArrayLike<number>): Look | null {
  if (genome.length < 4 || genome.length > LOOK_WORDS) return null
  const words: number[] = []
  for (let w = 0; w < LOOK_WORDS; w++) {
    const v = w < genome.length ? genome[w] : 0
    if (!isWord(v)) return null
    if (w >= 4 && (v & ~GENOME_BITS[w]) !== 0) return null
    words.push(v)
  }
  const word = words[0]
  if ((word & 1) === 0) return null
  const out: Record<string, number> = {}
  for (const slot of LOOK_SLOTS) {
    const [w, shift, width] = LOOK_FIELD[slot]
    const high = LOOK_FIELD_HIGH[slot]
    out[slot] = ((words[w] >>> shift) & ((1 << width) - 1)) | (high ? ((words[high[0]] >>> high[1]) & ((1 << high[2]) - 1)) << width : 0)
  }
  const look = validateLook(out)
  if (look === null) return null
  if (((word >>> LONG_HAIR_BIT) & 1) !== (look.hairStyle === HAIR.long ? 1 : 0)) return null
  return look
}

/** The look the four words carry with the genome's later words zero (unpackGenome): what crowd.look and the figure's first three words name alone. */
export function unpackLook(word: number, figure: number, face: number, wardrobe: number): Look | null {
  return unpackGenome([word, figure, face, wardrobe])
}

/** The look a three-word record from before the layers carried (a twenty-one-symbol code), upgraded; null for anything else. */
export function unpackFaceLook(word: number, figure: number, face: number): Look | null {
  if (!isWord(word) || !isWord(figure) || !isWord(face) || (word & 1) === 0) return null
  const words = [word, figure, face] as const
  const out: Record<string, number> = {}
  for (const slot of LOOK_V3_SLOTS) {
    const [w, shift, width] = LOOK_FIELD[slot]
    out[slot] = (words[w as 0 | 1 | 2] >>> shift) & ((1 << width) - 1)
  }
  const look = upgradeFaceLook(out)
  if (look === null) return null
  if (((word >>> LONG_HAIR_BIT) & 1) !== (look.hairStyle === HAIR.long ? 1 : 0)) return null
  return look
}

/** A look-word slot of the layouts before the face: the hair style was bit 6 of the look word then; the rest as today. */
const wordField = (slot: V2Slot | LegacySlot): readonly [number, number] =>
  slot === 'hairStyle' ? [LONG_HAIR_BIT, 1] : slot === 'height' || slot === 'build' ? LEGACY_LOOK_FIELD[slot] : [LOOK_FIELD[slot][1], LOOK_FIELD[slot][2]]

/** The look a two-word record from before the face carried (a fifteen-symbol code), upgraded; null for anything else. */
export function unpackFigureLook(word: number, figure: number): Look | null {
  if (!isWord(word) || !isWord(figure) || (word & 1) === 0) return null
  const out: Record<string, number> = {}
  for (const slot of LOOK_V2_SLOTS) {
    const [w, shift, width] = LOOK_FIELD[slot]
    const [s, n] = w === 1 ? [shift, width] : wordField(slot)
    out[slot] = ((w === 1 ? figure : word) >>> s) & ((1 << n) - 1)
  }
  return upgradeFigureLook(out)
}

/** The look a legacy one-word record carried (height and build in its top bits), upgraded; null for anything else. */
export function unpackLegacyLook(word: number): Look | null {
  if (!isWord(word) || (word & 1) === 0) return null
  const out: Record<string, number> = {}
  for (const slot of LEGACY_LOOK_SLOTS) {
    const [shift, width] = wordField(slot)
    out[slot] = (word >>> shift) & ((1 << width) - 1)
  }
  return upgradeLegacyLook(out)
}

/**
 * The hair pieces a style wears under a headwear, as mask bits (HAIR_STYLES: the cap 64 for every style but bald, long
 * hair 16, a bob 128, a bun 256, the full shell, the crown's puff, a tail), with the headwear's own pieces: a hijab,
 * a turban or a head wrap covers all the hair; a durag, a beanie or a flat cap the crown's (the length below shows).
 * `near` false is the far body's mask: it has no headwear pieces, so under any cover it keeps the hair's cap (crowd.ts
 * paints it in the headwear's cloth) and nothing else the cover hides.
 */
export const hairBits = (style: number, headwear: number = HEADWEAR.none, near = true): number => {
  const covers = headwearCovers(headwear)
  let out = 0
  for (const piece of HAIR_STYLES[style]?.pieces ?? []) {
    if (covers === 'all' || (covers === 'crown' && !BELOW_CROWN.has(piece))) continue
    out |= 1 << LOOK_PIECE_BIT[piece]
  }
  if (covers !== 'none') {
    if (near) for (const piece of headwearPieces(headwear)) out |= 1 << LOOK_PIECE_BIT[piece as keyof typeof LOOK_PIECE_BIT]
    else out |= 1 << LOOK_PIECE_BIT.hairCap
  }
  return out >>> 0
}

/** The wardrobe's pieces, as mask bits: the coat 1024 when the layer is a coat, the scarf 2048 when one is worn. */
export const wardrobeBits = (wardrobe: number): number =>
  ((((wardrobe >>> LOOK_FIELD.layer[1]) & 3) === LAYER.coat ? 1 << LOOK_PIECE_BIT.coat : 0) | (((wardrobe >>> LOOK_FIELD.scarf[1]) & 7) !== 0 ? 1 << LOOK_PIECE_BIT.scarf : 0)) >>> 0

/**
 * The crowd's per-person piece mask for a packed look word, face word and wardrobe word, as the eye pass tests it
 * (tie at bit 1 … glasses at bit 5 from the look word; the hair bits from the face word's style; the coat and the
 * scarf from the wardrobe word; the face bit 9 always), 0 for LOOK_NONE. The shadow pass's mask is this without bit 9.
 * The skin word adds its pieces (genomeBits), and the cloth word's cut drops the tie where it is not worn (TIELESS_CUTS,
 * on a jacket or a coat). An umbrella in the accessory word takes the cup's hand, so the cup is not drawn under one.
 */
export const lookMask = (word: number, face: number, wardrobe: number, skinWord = 0, near = true, clothWord = 0, accessoryWord = 0): number => {
  if ((word & 1) === 0) return 0
  const style = ((face >>> LOOK_FIELD.hairStyle[1]) & 7) | (((skinWord >>> LOOK_FIELD_HIGH.hairStyle![1]) & 3) << 3)
  const headwear = (skinWord >>> LOOK_FIELD.headwear[1]) & 7
  const cut = (clothWord >>> LOOK_FIELD.cut[1]) & 15
  const tieless = ((wardrobe >>> LOOK_FIELD.layer[1]) & 3) !== LAYER.shirt && TIELESS_CUTS.includes(cut)
  const umbrella = ((accessoryWord >>> LOOK_FIELD.umbrella[1]) & 3) !== UMBRELLA.none
  const pieces = ((word >>> 2) & 46) & ~(tieless ? 1 << LOOK_PIECE_BIT.tie : 0) & ~(umbrella ? 1 << LOOK_PIECE_BIT.cup : 0)
  return (pieces | hairBits(style, headwear, near) | wardrobeBits(wardrobe) | (1 << LOOK_PIECE_BIT.face) | genomeBits(skinWord, near)) >>> 0
}

/**
 * The skin word's own pieces: the long beard (both bodies) and the hearing devices (the near body alone), as mask bits.
 */
export const genomeBits = (skinWord: number, near = true): number => {
  let out = ((skinWord >>> LOOK_FIELD.facialHair[1]) & 7) === FACIAL_HAIR.longBeard ? 1 << LOOK_PIECE_BIT.beard : 0
  if (near) for (const piece of hearingPieces((skinWord >>> LOOK_FIELD.hearing[1]) & 7)) out |= 1 << LOOK_PIECE_BIT[piece]
  return out >>> 0
}

/**
 * Whether a look wears a piece (humanoid.ts PIECE) on the near body: the card's picture and the crowd's mask agree on
 * it. The umbrella's, the headphones' and the heel's pieces (LOOK_CODED_PIECE) are worn by their slot's option, as the
 * vertex stage tests them.
 */
export function lookWears(look: Look, piece: number): boolean {
  if (piece >= LOOK_CODED_PIECE.umbrella) {
    const slot = piece >= LOOK_CODED_PIECE.heel ? 'heel' : piece >= LOOK_CODED_PIECE.headphones ? 'headphones' : 'umbrella'
    return look[slot] === piece - LOOK_CODED_PIECE[slot] + 1
  }
  const g = packGenome(look)
  return piece === 0 || ((lookMask(g[0], g[2], g[3], g[4], true, g[5], g[6]) >>> piece) & 1) === 1
}

// --- The hash path, reproduced ---------------------------------------------------------------------------------

const f32 = Math.fround
const u32 = (f: number): number => (f <= 0 ? 0 : f >= 4294967295 ? 4294967295 : Math.trunc(f))

/** three's TSL `hash` (pcg), bit for bit, on the f32 the shader would hold: u32(seed) → [0, 1) as f32. */
export function shaderHash(seed: number): number {
  const state = (Math.imul(u32(f32(seed)), 747796405) + 2891336453) >>> 0
  const word = Math.imul(((state >>> ((state >>> 28) + 4)) ^ state) >>> 0, 277803737) >>> 0
  const result = ((word >>> 22) ^ word) >>> 0
  return f32(f32(result) * f32(1 / 2 ** 32))
}

/** The crowd's two hash chains for an agent: the vertex stage's (pieces, figure, face) and the fragment's (colours, age, undertone). */
export const LOOK_HASH = Object.freeze({ pieces: 13.37, colours: 7.919 })
/**
 * The thresholds a piece is drawn above (crowd.ts `step(edge, h(k))`); a woman's bag is commoner than a man's. The
 * hair: below `longHair` on link 4 is short; otherwise a woman's split link (LOOK_HASHED_HAIR_SPLIT) under `bob` is
 * long, under `bun` a bob, else a bun; a man's split link at or above `bald` is bald, else long. Two people in a
 * hundred have vitiligo (`vitiligo`), about one in six freckles (`freckles`), whatever their tone. Three outer layers
 * in ten wear a cut (`cut`), about one pair of trousers or skirt in three (`bottomCut`). A little over half the
 * street's shoes have a style (`footwear`), half of its glasses a frame finish (`frames`); on the watch's link a steel
 * three-hand watch from `watchSteel`, a leather strap from `watchLeather`, a smartwatch from `watchSmart`; on the pin's
 * link a silver bar from `pinBar` and a buttonhole flower from `pinFlower`. The street never wears the tourbillon or
 * the rank pin: those are the watch shop's lines, earned there. One person in five carries a tattoo (`tattoo`), inked
 * black below `inkGrey`, in grey wash from there, indigo from `inkIndigo`, brick red from `inkRed`, forest green from
 * `inkGreen` and white from `inkWhite`; the street never wears the ink studio's designs or its gold leaf and
 * luminescent inks either.
 */
export const LOOK_ODDS = Object.freeze({ tie: 0.3, bagMan: 0.7, bagWoman: 0.62, cup: 0.82, longHair: 0.35, glasses: 0.78, grey: 0.9, darkTrousers: 0.6, bob: 0.34, bun: 0.67, bald: 0.96, shirtSleeves: 0.2, coat: 0.85, scarf: 0.88, trim: 0.8, vitiligo: 0.98, freckles: 0.84, hijab: 0.95, headWrap: 0.93, turban: 0.975, kippah: 0.965, flatCap: 0.95, facialHair: 0.55, aids: 0.975, implant: 0.993, prosthetic: 0.99, weave: 0.6, cut: 0.7, bottomCut: 0.65, footwear: 0.45, frames: 0.5, watchSteel: 0.72, watchLeather: 0.84, watchSmart: 0.93, pinBar: 0.96, pinFlower: 0.98, tattoo: 0.8, inkGrey: 0.7, inkIndigo: 0.84, inkRed: 0.91, inkGreen: 0.95, inkWhite: 0.98, shoeFinish: 0.5, tieStyle: 0.5, bagStyle: 0.55, umbrellaFolding: 0.9, umbrellaWalking: 0.95, headphonesOnEar: 0.93, headphonesOver: 0.96, earbuds: 0.985, heelBlock: 0.72, heelMid: 0.84, heelHigh: 0.93 })

const pickIndex = (h: number, length: number): number => Math.min(u32(f32(h * f32(length - 0.001))), length - 1)
const above = (h: number, edge: number): number => (h >= f32(edge) ? 1 : 0)
/** A hashed step: round(h × n), as the shader does it (floor(h × n + 0.5)). */
const stepOf = (h: number, n: number): number => Math.min(n, Math.round(h * n))

/** What the street draws for one person: the design on each of the eight zones (tattoo.ts TATTOO_ZONES order, 0 for none) and the ink. */
export interface StreetTattoos {
  readonly motifs: readonly number[]
  readonly ink: number
}
const NO_TATTOOS: StreetTattoos = Object.freeze({ motifs: Object.freeze(TATTOO_ZONES.map(() => 0)), ink: TATTOO_INK.black })

/**
 * The street's tattoos for a person, from their colours' chain `hc` (k to the hash of link k, as lookFromSeed takes
 * it): exactly what the crowd's fragment stage draws (crowdTattoo.ts tatStreet). Four people in five carry none. A
 * carrier wears one of TATTOO_STREET_SETS (one hand, the other, the neck, the nape, a forearm, the other, both
 * forearms, or the calf with the ankle), a design after the studio's twelve on each zone of it (the set's first zone
 * from one link, its second from another) and one ink, never the studio's gold leaf or luminescent. Every zone is
 * drawn whether or not the wardrobe has its slot yet, so a later slot shows what the street already wore.
 */
export function streetTattoos(hc: (k: number) => number): StreetTattoos {
  if (!above(hc(LOOK_HASHED_COLOUR.tattoo), LOOK_ODDS.tattoo)) return NO_TATTOOS
  const set = TATTOO_STREET_SETS[pickIndex(hc(LOOK_HASHED_COLOUR.tattooZones), TATTOO_STREET_SETS.length)]
  const hi = hc(LOOK_HASHED_COLOUR.tattooInk)
  const ink = above(hi, LOOK_ODDS.inkWhite) ? TATTOO_INK.white : above(hi, LOOK_ODDS.inkGreen) ? TATTOO_INK.forestGreen
    : above(hi, LOOK_ODDS.inkRed) ? TATTOO_INK.brickRed : above(hi, LOOK_ODDS.inkIndigo) ? TATTOO_INK.indigo
      : above(hi, LOOK_ODDS.inkGrey) ? TATTOO_INK.greyWash : TATTOO_INK.black
  const designs = TATTOO_MOTIFS.length - TATTOO_STUDIO_LINES
  let first = true
  const motifs = TATTOO_ZONES.map((_, z) => {
    if (((set >>> z) & 1) === 0) return 0
    const link = first ? LOOK_HASHED_COLOUR.tattooFirst : LOOK_HASHED_COLOUR.tattooSecond
    first = false
    return TATTOO_STUDIO_LINES + 1 + pickIndex(hc(link), designs)
  })
  return Object.freeze({ motifs: Object.freeze(motifs), ink })
}

/**
 * Why a tattoo zone's design would not be seen on `look`, in the card's words, or null when nothing covers it. A
 * prosthetic arm on that side covers its hand (crowd.ts armHere paints the limb before the skin: the left arm is the
 * left hand's, on bone HAND_R), the cup is held over the right hand's back, and a turtleneck under a jacket or a coat
 * knits up the neck to the chin ring (crowd.ts turtleNeck). The turtleneck reaches only the lower half of the nape's
 * square, so the nape says nothing; a scarf, a hijab, long hair or a full beard worn over a zone are pieces the person
 * chose to wear there, so they say nothing either. A forearm shows only below sleeves rolled to the elbow, never under
 * a coat (whose own piece covers the arm), and a prosthetic arm on that side covers it as it covers the hand. A calf
 * and an ankle show only where the leg is: under the skirt suit's skirt, or for the trousers the ankle below a cropped
 * pair or culottes (whose hem's inside band covers the calf but its lowest few centimetres); a prosthetic leg on that
 * side covers them, a boot's shaft the ankle (a knee boot's the calf too), and opaque legs both. Legs left as hashed
 * may be in dark hose or a dark sock, so the card says how to be sure.
 */
export function tattooCover(look: Look, slot: LookSlot): string | null {
  const arms = look.prosthetic === PROSTHETIC.bothArms
  switch (slot) {
    case 'tattooHand': return arms || look.prosthetic === PROSTHETIC.leftArm ? 'covered by the limb' : null
    case 'tattooHandR': return arms || look.prosthetic === PROSTHETIC.rightArm ? 'covered by the limb' : look.cup === 1 ? 'the cup covers it' : null
    case 'tattooNeck': return look.cut === CUT.turtleneck && look.layer !== LAYER.shirt ? 'the turtleneck covers it' : null
    case 'tattooForearm': case 'tattooForearmR': {
      const side = slot === 'tattooForearm' ? PROSTHETIC.leftArm : PROSTHETIC.rightArm
      if (arms || look.prosthetic === side) return 'covered by the limb'
      if (look.layer === LAYER.coat) return 'a coat keeps its sleeves down'
      return look.sleeves === SLEEVES.rolled ? null : 'roll the sleeves to show it'
    }
    case 'tattooCalf': case 'tattooAnkleR': {
      const calf = slot === 'tattooCalf'
      if (look.prosthetic === PROSTHETIC.bothLegs || look.prosthetic === (calf ? PROSTHETIC.leftLeg : PROSTHETIC.rightLeg)) return 'covered by the limb'
      if (look.body !== 3) {
        if (look.bottomCut === TROUSER_CUT.culottes) { if (calf) return 'the culottes cover most of it' }
        else if (!(look.bottomCut === TROUSER_CUT.cropped && !calf)) return 'the trousers cover it'
      }
      const shafts = calf ? FOOTWEAR_FEATURES.kneeShaft : FOOTWEAR_FEATURES.shaft
      if (((shafts >>> look.footwear) & 1) === 1) return 'the boots cover it'
      if (look.legwear === LEGWEAR.opaque) return 'opaque legs cover it'
      return look.legwear === LEGWEAR.hashed ? 'pick bare or sheer legs to show it' : null
    }
    default: return null
  }
}

/**
 * The seeds the hash chains tell apart exactly: a link is `hash(float32(seed) + k × step)`, and past 2^24 a float32
 * no longer holds every integer, so the links of a large seed (a profile's is any 32-bit number, a Randomise draw
 * too) ran together: most such looks had one value on every face slider and took every cloth from the same place in
 * its palette.
 */
export const LOOK_SEED_EXACT = 2 ** 24
/**
 * A seed the chains can tell apart, for any 32-bit seed: one under LOOK_SEED_EXACT is itself (an agent's index draws
 * what the street draws for it, as before); a larger one is mixed (a 32-bit finalizer, every bit of the seed moving
 * the result) into twenty bits above its own two low bits, so its body is still `seed mod 4`.
 */
export function foldSeed(seed: number): number {
  const s = seed >>> 0
  if (s < LOOK_SEED_EXACT) return s
  let x = s
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b) >>> 0
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35) >>> 0
  x = (x ^ (x >>> 16)) >>> 0
  return ((x >>> 12) << 2 | (s & 3)) >>> 0
}

/**
 * The look the crowd's hash gives an agent of this index (any non-negative integer; a profile seed does as well):
 * body = index mod 4, pieces, the figure and the face from the vertex chain, colours, the age, the undertone, the
 * Monk tone, vitiligo and freckles from the fragment chain, exactly as crowd.ts chooses them, each slider rounded to its
 * step. What the words cannot carry (the tie's cloth, the bag's leather, and the hose or sock of legs left as hashed)
 * stays hashed in the shader, so it is not here; nor is the iris, which the makeup word could carry but the street
 * leaves to its hash (0, as hashed). The street wears no dye, highlights, makeup, marks or studs: those are all 0.
 * The tattoos are the street's draw (streetTattoos) on the zones the wardrobe has, with the drawn ink only when one of
 * them is inked (else black, as before). A person whose draw inks a forearm rolls their sleeves, unless they wear a
 * coat (crowd.ts's street sleeve rule), and one of the skirt suit's whose draw inks the calf and the ankle goes
 * bare-legged (its leg rule); everyone else's legs stay the hash's (LEGWEAR.hashed).
 */
export function lookFromSeed(seed: number): Look {
  const s = foldSeed(Number.isFinite(seed) ? Math.abs(Math.trunc(seed)) % 4294967296 : 0)
  const body = (s % 4) as LookBody
  const woman = womanBody(body)
  const hp = (k: number) => shaderHash(f32(f32(s) + f32(k * LOOK_HASH.pieces)))
  const hc = (k: number) => shaderHash(f32(f32(s) + f32(k * LOOK_HASH.colours)))
  const outfit = WARDROBE.outfits[body]
  const grey = above(hc(9), LOOK_ODDS.grey)
  let bottom: number
  if (body === 0) bottom = 0
  else if (body === 2) bottom = above(hc(10), LOOK_ODDS.darkTrousers) ? 1 + pickIndex(hc(4), LOOK_PALETTE.darkTrousers.length) : 0
  else bottom = pickIndex(hc(4), LOOK_PALETTE[outfit.bottom].length)
  const statureSteps = woman ? LOOK_STATURE.woman : LOOK_STATURE.man
  const slider = (slot: Exclude<LookSlider, 'height'>) => stepOf(hp(LOOK_HASHED_SLIDER[slot]), (slot === 'head' ? WARDROBE.headSteps : WARDROBE.sliderSteps) - 1)
  const face = (slot: LookFaceSlider) => stepOf(hp(LOOK_HASHED_FACE[slot]), WARDROBE.sliderSteps - 1)
  const notShort = above(hp(4), LOOK_ODDS.longHair) === 1
  const split = hp(LOOK_HASHED_HAIR_SPLIT)
  let hairStyle: number
  if (woman) hairStyle = !notShort ? HAIR.short : split < f32(LOOK_ODDS.bob) ? HAIR.long : split < f32(LOOK_ODDS.bun) ? HAIR.bob : HAIR.bun
  else hairStyle = above(split, LOOK_ODDS.bald) ? HAIR.bald : notShort ? HAIR.long : HAIR.short
  const wear = hp(LOOK_HASHED_HEADWEAR)
  const headwear = woman
    ? (above(wear, LOOK_ODDS.hijab) ? HEADWEAR.hijab : above(wear, LOOK_ODDS.headWrap) ? HEADWEAR.headWrap : HEADWEAR.none)
    : (above(wear, LOOK_ODDS.turban) ? HEADWEAR.turban : above(wear, LOOK_ODDS.kippah) ? HEADWEAR.kippah : above(wear, LOOK_ODDS.flatCap) ? HEADWEAR.flatCap : HEADWEAR.none)
  const layerLink = hp(LOOK_HASHED_LAYER)
  const layer = layerLink < f32(LOOK_ODDS.shirtSleeves) ? LAYER.shirt : above(layerLink, LOOK_ODDS.coat) ? LAYER.coat : LAYER.jacket
  // Glasses first: a frame finish is drawn only for a face that wears them.
  const eyewear = above(hp(5), LOOK_ODDS.glasses)
  const watchLink = hc(LOOK_HASHED_COLOUR.watch)
  const pinLink = hc(LOOK_HASHED_COLOUR.lapelPin)
  const tie = above(hp(1), LOOK_ODDS.tie)
  const bag = above(hp(2), woman ? LOOK_ODDS.bagWoman : LOOK_ODDS.bagMan)
  const cup = above(hp(3), LOOK_ODDS.cup)
  const hearing = above(hp(LOOK_HASHED_HEARING), LOOK_ODDS.implant) ? HEARING.implant : above(hp(LOOK_HASHED_HEARING), LOOK_ODDS.aids) ? HEARING.aids : HEARING.none
  const umbrellaLink = hp(LOOK_HASHED_UMBRELLA)
  const headphonesLink = hp(LOOK_HASHED_HEADPHONES)
  const heelLink = hp(LOOK_HASHED_HEEL)
  // The top's dye is one link whichever palette the layer reads it from (both hold as many as the body's jacket palette, or more).
  const topSize = LOOK_PALETTE[outfit.top].length
  const street = streetTattoos(hc)
  const [tattooHand, tattooHandR, tattooNeck, tattooNape, tattooForearm, tattooForearmR, tattooCalf, tattooAnkleR] = street.motifs
  const look: Record<LookSlot, number> = {
    body,
    height: statureSteps.from + stepOf(hp(6), statureSteps.span),
    mass: slider('mass'),
    muscle: slider('muscle'),
    shoulders: slider('shoulders'),
    hips: slider('hips'),
    legs: slider('legs'),
    posture: slider('posture'),
    head: slider('head'),
    brow: face('brow'),
    jaw: face('jaw'),
    chin: face('chin'),
    cheek: face('cheek'),
    nose: face('nose'),
    eyes: face('eyes'),
    lips: face('lips'),
    // The hashed crowd wears the Monk scale's ten tones, evenly (the eight older tones are a chosen look's alone).
    skin: monkSkin(pickIndex(hc(1), LOOK_PALETTE.monk.length)),
    age: stepOf(hc(LOOK_HASHED_COLOUR.age), WARDROBE.ageSteps - 1),
    undertone: pickIndex(hc(LOOK_HASHED_COLOUR.undertone), WARDROBE.undertone.length),
    vitiligo: above(hc(LOOK_HASHED_COLOUR.vitiligo), LOOK_ODDS.vitiligo) ? 1 + pickIndex(hc(LOOK_HASHED_COLOUR.vitiligoPattern), WARDROBE.vitiligo.length - 1) : 0,
    freckles: above(hc(LOOK_HASHED_COLOUR.freckles), LOOK_ODDS.freckles) ? 1 + pickIndex(hc(LOOK_HASHED_COLOUR.frecklesDensity), WARDROBE.freckles.length - 1) : 0,
    hairStyle,
    // Every hashed head of hair has a curl pattern, 1A to 4C evenly (0, "as styled", is a chosen look's alone).
    curl: 1 + pickIndex(hc(LOOK_HASHED_COLOUR.curl), WARDROBE.curl.length - 1),
    headwear,
    headwearColour: headwear === HEADWEAR.none ? 0 : pickIndex(hc(LOOK_HASHED_COLOUR.headwearCloth), LOOK_PALETTE.headwear.length),
    // A man's facial hair (stubble to a full beard: the long beard is a chosen look's alone), on the colours' chain.
    facialHair: !woman && above(hc(LOOK_HASHED_COLOUR.facialHair), LOOK_ODDS.facialHair) ? 1 + pickIndex(hc(LOOK_HASHED_COLOUR.facialHairStyle), FACIAL_HAIR.fullBeard) : 0,
    hearing,
    prosthetic: above(hc(LOOK_HASHED_COLOUR.prosthetic), LOOK_ODDS.prosthetic) ? 1 + pickIndex(hc(LOOK_HASHED_COLOUR.prostheticLimb), 4) : 0,
    prostheticFinish: above(hc(LOOK_HASHED_COLOUR.prosthetic), LOOK_ODDS.prosthetic) ? pickIndex(hc(LOOK_HASHED_COLOUR.prostheticFinish), WARDROBE.prostheticFinish.length) : 0,
    // Four tops in ten are woven with a pattern or a texture, one of the body's eight (WEAVE_STREET); the trousers stay
    // `matching` (the top's weave on a matching suit's, plain on the rest).
    topWeave: above(hc(LOOK_HASHED_COLOUR.weave), LOOK_ODDS.weave) ? WEAVE_STREET[body][pickIndex(hc(LOOK_HASHED_COLOUR.weavePick), WEAVE_STREET[body].length)] : 0,
    bottomWeave: 0,
    // Three outer layers in ten are cut otherwise than the notch lapel, one of the body's eight (CUT_STREET).
    cut: above(hc(LOOK_HASHED_COLOUR.cut), LOOK_ODDS.cut) ? CUT_STREET[body][pickIndex(hc(LOOK_HASHED_COLOUR.cutPick), CUT_STREET[body].length)] : 0,
    bottomCut: above(hc(LOOK_HASHED_COLOUR.bottomCut), LOOK_ODDS.bottomCut) ? BOTTOM_CUT_STREET[body][pickIndex(hc(LOOK_HASHED_COLOUR.bottomCutPick), BOTTOM_CUT_STREET[body].length)] : 0,
    // The accessory word: a little over half the shoes styled, one of the body's eight entries (FOOTWEAR_STREET); half
    // the glasses in a finish other than black; a watch on about one wrist in four (never the tourbillon); a pin on a
    // few lapels (never the rank pin), and none in shirt sleeves, where the jacket is off.
    footwear: above(hc(LOOK_HASHED_COLOUR.footwear), LOOK_ODDS.footwear) ? FOOTWEAR_STREET[body][pickIndex(hc(LOOK_HASHED_COLOUR.footwearPick), FOOTWEAR_STREET[body].length)] : 0,
    frames: eyewear && above(hc(LOOK_HASHED_COLOUR.frames), LOOK_ODDS.frames) ? 1 + pickIndex(hc(LOOK_HASHED_COLOUR.framesPick), WARDROBE.frames.length - 1) : 0,
    watch: above(watchLink, LOOK_ODDS.watchSmart) ? WATCH.smartwatch : above(watchLink, LOOK_ODDS.watchLeather) ? WATCH.leather : above(watchLink, LOOK_ODDS.watchSteel) ? WATCH.steel : WATCH.none,
    lapelPin: layer === LAYER.shirt ? LAPEL_PIN.none : above(pinLink, LOOK_ODDS.pinFlower) ? LAPEL_PIN.flower : above(pinLink, LOOK_ODDS.pinBar) ? LAPEL_PIN.bar : LAPEL_PIN.none,
    // Half the shoes in a finish of the body's (SHOE_FINISH_STREET); half the ties in a style, any of the seven; a
    // little under half the bags in one of BAG_STREET's (never carbon twill or aluminium). A style is drawn only where
    // there is a tie or a bag to wear it.
    shoeFinish: above(hc(LOOK_HASHED_COLOUR.shoeFinish), LOOK_ODDS.shoeFinish) ? SHOE_FINISH_STREET[body][pickIndex(hc(LOOK_HASHED_COLOUR.shoeFinishPick), SHOE_FINISH_STREET[body].length)] : 0,
    tieStyle: tie && above(hc(LOOK_HASHED_COLOUR.tieStyle), LOOK_ODDS.tieStyle) ? 1 + pickIndex(hc(LOOK_HASHED_COLOUR.tieStylePick), WARDROBE.tieStyle.length - 1) : 0,
    bagStyle: bag && above(hc(LOOK_HASHED_COLOUR.bagStyle), LOOK_ODDS.bagStyle) ? BAG_STREET[pickIndex(hc(LOOK_HASHED_COLOUR.bagStylePick), BAG_STREET.length)] : 0,
    // One person in ten without a cup carries a furled umbrella (a folding one or a walking one; never open); a few heads
    // with no headwear and no hearing device wear headphones.
    umbrella: cup ? UMBRELLA.none : above(umbrellaLink, LOOK_ODDS.umbrellaWalking) ? UMBRELLA.walking : above(umbrellaLink, LOOK_ODDS.umbrellaFolding) ? UMBRELLA.folding : UMBRELLA.none,
    headphones: headwear !== HEADWEAR.none || hearing !== HEARING.none ? HEADPHONES.none
      : above(headphonesLink, LOOK_ODDS.earbuds) ? HEADPHONES.earbuds : above(headphonesLink, LOOK_ODDS.headphonesOver) ? HEADPHONES.overEar : above(headphonesLink, LOOK_ODDS.headphonesOnEar) ? HEADPHONES.onEar : HEADPHONES.none,
    // About a quarter of the pantsuit's and the skirt suit's shoes stand on a heel: a block, a mid or a high one.
    heel: !STREET_HEEL_BODIES.has(body) ? HEEL.none
      : above(heelLink, LOOK_ODDS.heelHigh) ? HEEL.high : above(heelLink, LOOK_ODDS.heelMid) ? HEEL.mid : above(heelLink, LOOK_ODDS.heelBlock) ? HEEL.block : HEEL.none,
    hairColour: grey ? LOOK_PALETTE.hair.length : pickIndex(hc(2), LOOK_PALETTE.hair.length),
    layer,
    top: pickIndex(hc(3), topSize),
    trim: above(hc(LOOK_HASHED_COLOUR.trim), LOOK_ODDS.trim) ? 1 + pickIndex(hc(LOOK_HASHED_COLOUR.trimCloth), LOOK_PALETTE.trims.length) : 0,
    bottom,
    // The suit's shirt is on link 4 (its trousers are the jacket's cloth, so the link is free, and its tie is on 5).
    shirt: pickIndex(hc(body === 0 ? 4 : 5), LOOK_PALETTE[outfit.shirt].length),
    shoes: pickIndex(hc(6), LOOK_PALETTE[outfit.shoes].length),
    tie,
    scarf: above(hp(LOOK_HASHED_SCARF), LOOK_ODDS.scarf) ? 1 + pickIndex(hc(LOOK_HASHED_COLOUR.scarfCloth), LOOK_PALETTE.scarves.length) : 0,
    eyewear,
    bag,
    cup,
    // The tattoo word: the street's designs on the hands, the neck and the nape, and its ink where one of them is inked.
    tattooHand,
    tattooHandR,
    tattooNeck,
    tattooNape,
    tattooInk: street.motifs.some((m) => m > 0) ? street.ink : TATTOO_INK.black,
    // The forearms, below sleeves the street rolls for them (never a coat's).
    sleeves: tattooForearm + tattooForearmR > 0 && layer !== LAYER.coat ? SLEEVES.rolled : SLEEVES.full,
    tattooForearm,
    tattooForearmR,
    // The left calf and the right ankle, on bare legs for the skirt suit's carriers (the other bodies' trousers keep
    // the hash's: a cropped pair's ankle shows bare or in a sock as before).
    legwear: body === 3 && tattooCalf + tattooAnkleR > 0 ? LEGWEAR.bare : LEGWEAR.hashed,
    tattooCalf,
    tattooAnkleR,
    // The street wears no second hair colour, no makeup, no chosen eye colour (the iris stays the hash's), no mole,
    // scar or birthmark and no studs: those are a person's own choices, each 0 here as before they existed.
    highlight: HIGHLIGHT.none, highlightColour: 0,
    iris: 0, irisLeft: 0, lipColour: 0, lipFinish: LIP_FINISH.satin, eyeMakeup: EYE_MAKEUP.none, eyeShade: 0, blush: 0, blushPlace: BLUSH_PLACE.apple,
    mole: 0, scar: 0, scarTone: SCAR_TONE.bySkin, birthmark: 0, birthmarkTone: BIRTHMARK_TONE.brown, earStuds: EAR_STUDS.none, noseStud: NOSE_STUD.none, studMetal: 0,
  }
  return Object.freeze(look)
}

// --- Presets ----------------------------------------------------------------------------------------------------

export interface LookPreset {
  readonly name: string
  readonly look: Look
}

/** A look as written by hand: every slot of the four words, the genome's later slots optional (0 when left out). */
export type LookInput = Omit<Record<LookSlot, number>, LookGenomeSlot> & Partial<Record<LookGenomeSlot, number>>
export type LookGenomeSlot = (typeof LOOK_GENOME_SLOTS)[number]

const preset = (name: string, look: LookInput): LookPreset => {
  const valid = validateLook(look)
  if (valid === null) throw new Error(`look preset "${name}" is outside the wardrobe`)
  return Object.freeze({ name, look: valid })
}

/** A handful of named outfits per body for the picker; every one validates, and every cloth is the crowd's. */
export const LOOK_PRESETS: readonly LookPreset[] = Object.freeze([
  preset('navy suit', { body: 0, height: 16, mass: 7, muscle: 8, shoulders: 8, hips: 7, legs: 8, posture: 9, head: 4, brow: 8, jaw: 9, chin: 8, cheek: 7, nose: 8, eyes: 8, lips: 7, skin: 1, age: 3, undertone: 1, hairStyle: 0, hairColour: 1, layer: 0, top: 0, trim: 0, bottom: 0, shirt: 0, shoes: 0, tie: 1, scarf: 0, eyewear: 0, bag: 0, cup: 0 }),
  preset('charcoal suit', { body: 0, height: 20, mass: 9, muscle: 7, shoulders: 10, hips: 7, legs: 7, posture: 7, head: 4, brow: 9, jaw: 11, chin: 10, cheek: 8, nose: 9, eyes: 7, lips: 6, skin: 4, age: 5, undertone: 0, hairStyle: 0, hairColour: 0, layer: 2, top: 1, trim: 0, bottom: 0, shirt: 1, shoes: 1, tie: 1, scarf: 2, eyewear: 1, bag: 1, cup: 0 }),
  preset('camel blazer', { body: 1, height: 13, mass: 7, muscle: 6, shoulders: 7, hips: 8, legs: 9, posture: 8, head: 4, brow: 7, jaw: 7, chin: 7, cheek: 9, nose: 7, eyes: 9, lips: 9, skin: 2, age: 2, undertone: 3, hairStyle: 0, hairColour: 3, layer: 0, top: 0, trim: 2, bottom: 2, shirt: 0, shoes: 1, tie: 0, scarf: 3, eyewear: 0, bag: 0, cup: 1 }),
  preset('navy blazer', { body: 1, height: 17, mass: 11, muscle: 10, shoulders: 9, hips: 9, legs: 8, posture: 10, head: 3, brow: 8, jaw: 10, chin: 9, cheek: 8, nose: 10, eyes: 8, lips: 8, skin: 6, age: 4, undertone: 1, hairStyle: 4, hairColour: 0, layer: 0, top: 1, trim: 0, bottom: 0, shirt: 2, shoes: 0, tie: 0, scarf: 0, eyewear: 1, bag: 0, cup: 0 }),
  preset('burgundy pantsuit', { body: 2, height: 11, mass: 7, muscle: 7, shoulders: 6, hips: 9, legs: 8, posture: 9, head: 4, brow: 7, jaw: 6, chin: 7, cheek: 10, nose: 7, eyes: 9, lips: 10, skin: 3, age: 2, undertone: 2, hairStyle: 1, hairColour: 2, layer: 0, top: 2, trim: 2, bottom: 0, shirt: 0, shoes: 0, tie: 0, scarf: 0, eyewear: 0, bag: 1, cup: 0 }),
  preset('cream pantsuit', { body: 2, height: 16, mass: 5, muscle: 8, shoulders: 7, hips: 7, legs: 10, posture: 11, head: 4, brow: 8, jaw: 7, chin: 8, cheek: 9, nose: 8, eyes: 8, lips: 9, skin: 5, age: 6, undertone: 0, hairStyle: 3, hairColour: 8, layer: 0, top: 3, trim: 0, bottom: 1, shirt: 2, shoes: 2, tie: 0, scarf: 4, eyewear: 1, bag: 0, cup: 1 }),
  preset('navy skirt suit', { body: 3, height: 13, mass: 7, muscle: 6, shoulders: 6, hips: 10, legs: 8, posture: 8, head: 4, brow: 6, jaw: 7, chin: 6, cheek: 8, nose: 6, eyes: 10, lips: 9, skin: 0, age: 3, undertone: 2, hairStyle: 2, hairColour: 5, layer: 0, top: 1, trim: 0, bottom: 0, shirt: 0, shoes: 0, tie: 0, scarf: 1, eyewear: 1, bag: 1, cup: 0 }),
  preset('camel skirt suit', { body: 3, height: 9, mass: 9, muscle: 5, shoulders: 7, hips: 11, legs: 7, posture: 6, head: 5, brow: 9, jaw: 8, chin: 9, cheek: 11, nose: 9, eyes: 7, lips: 11, skin: 7, age: 4, undertone: 3, hairStyle: 1, hairColour: 6, layer: 0, top: 4, trim: 7, bottom: 2, shirt: 1, shoes: 1, tie: 0, scarf: 0, eyewear: 0, bag: 0, cup: 0 }),
])

/** The preset of that name (case and surrounding space ignored), or null. */
export function lookPreset(name: string): LookPreset | null {
  const key = name.trim().toLowerCase()
  return LOOK_PRESETS.find((p) => p.name === key) ?? null
}

// --- Builds -----------------------------------------------------------------------------------------------------

/** The body sliders a build sets: the frame's mass, muscle, shoulders and hips (the height, legs, posture and head stay the look's). */
export const LOOK_BUILD_SLIDERS = ['mass', 'muscle', 'shoulders', 'hips'] as const satisfies readonly LookSlider[]
export type LookBuildSlider = (typeof LOOK_BUILD_SLIDERS)[number]

export interface LookBuild {
  readonly name: string
  readonly steps: Readonly<Record<LookBuildSlider, number>>
}

/**
 * Eight builds over the body sliders, the somatotypes' span in plain words: from the slight and the lean (the
 * ectomorph's end), through the athletic, the muscular and the broad (the mesomorph's), to the stocky, the soft and the
 * full (the endomorph's). A build is a starting point, not a slot: it sets the four sliders it names to its steps, and
 * any of them moved after is the person's own; the height is never a build's (1.50 m to 2.05 m in every build).
 */
export const LOOK_BUILDS: readonly LookBuild[] = Object.freeze(([
  ['slight', [2, 4, 5, 6]],
  ['lean', [5, 7, 7, 7]],
  ['athletic', [7, 11, 10, 7]],
  ['muscular', [10, 15, 13, 8]],
  ['broad', [11, 10, 15, 9]],
  ['stocky', [12, 9, 11, 11]],
  ['soft', [12, 4, 8, 12]],
  ['full', [15, 6, 10, 15]],
] as const).map(([name, [mass, muscle, shoulders, hips]]) => Object.freeze({ name, steps: Object.freeze({ mass, muscle, shoulders, hips }) })))

/** The build of that name (case and surrounding space ignored), or null. */
export function lookBuild(name: string): LookBuild | null {
  const key = name.trim().toLowerCase()
  return LOOK_BUILDS.find((b) => b.name === key) ?? null
}

/** The look with a build's sliders set (everything else as it was), or null for no such build or a look outside the wardrobe. */
export function withBuild(look: Look, name: string): Look | null {
  const build = lookBuild(name)
  if (build === null || validateLook(look) === null) return null
  return validateLook({ ...look, ...build.steps })
}

/** The build a look's four sliders are exactly at, or null when they have been moved off every build. */
export function buildOf(look: Look): LookBuild | null {
  return LOOK_BUILDS.find((b) => LOOK_BUILD_SLIDERS.every((s) => look[s] === b.steps[s])) ?? null
}

/** The sliders a face shape sets: the head's size and the seven face sliders (every other slot is left as it was). */
export const LOOK_FACE_SHAPE_SLIDERS = ['head', ...LOOK_FACE_SLIDERS] as const
export interface LookFaceShape {
  readonly name: string
  readonly steps: Readonly<Record<(typeof LOOK_FACE_SHAPE_SLIDERS)[number], number>>
}

/**
 * Twenty-four face shapes over the head and face sliders, named by the shape alone (oval, round, square, heart, long,
 * diamond, triangle, rectangle and their softer, broader or more defined kin, then four that move one feature from
 * the base face), so a face is a starting point and every slider stays the person's own after it. Steps:
 * [head 0-7, brow, jaw, chin, cheek, nose, eyes, lips 0-15]; 8 (4 for the head) is the base face.
 */
export const LOOK_FACE_SHAPES: readonly LookFaceShape[] = Object.freeze(([
  ['oval', [4, 8, 8, 8, 8, 8, 8, 8]],
  ['soft oval', [4, 7, 7, 7, 9, 7, 9, 9]],
  ['defined oval', [4, 10, 10, 9, 7, 9, 7, 7]],
  ['round', [5, 7, 6, 6, 12, 7, 9, 9]],
  ['soft round', [5, 6, 5, 5, 13, 6, 10, 10]],
  ['full round', [6, 7, 7, 6, 14, 8, 8, 11]],
  ['square', [4, 10, 13, 10, 8, 8, 8, 7]],
  ['broad square', [5, 11, 15, 11, 9, 9, 7, 8]],
  ['soft square', [4, 9, 12, 9, 10, 8, 8, 9]],
  ['heart', [4, 9, 5, 6, 10, 7, 9, 9]],
  ['narrow heart', [3, 8, 4, 5, 9, 6, 10, 8]],
  ['full heart', [4, 9, 6, 7, 12, 7, 9, 11]],
  ['long', [3, 8, 8, 11, 6, 9, 8, 7]],
  ['narrow long', [2, 7, 7, 12, 5, 9, 7, 7]],
  ['defined long', [3, 10, 10, 12, 6, 10, 7, 6]],
  ['diamond', [4, 7, 7, 9, 13, 8, 8, 8]],
  ['narrow diamond', [3, 6, 6, 10, 12, 7, 8, 7]],
  ['triangle', [4, 6, 13, 9, 7, 8, 8, 8]],
  ['broad triangle', [5, 7, 15, 10, 8, 9, 7, 9]],
  ['rectangle', [4, 10, 12, 11, 7, 9, 8, 7]],
  ['broad nose', [4, 8, 8, 8, 9, 14, 8, 10]],
  ['narrow nose', [4, 8, 8, 8, 8, 2, 8, 7]],
  ['full lips', [4, 8, 8, 8, 9, 9, 8, 14]],
  ['wide eyes', [4, 8, 8, 8, 8, 8, 14, 9]],
] as const).map(([name, steps]) => Object.freeze({
  name,
  steps: Object.freeze(Object.fromEntries(LOOK_FACE_SHAPE_SLIDERS.map((s, i) => [s, steps[i]]))) as LookFaceShape['steps'],
})))

/** The face shape of that name (case and surrounding space ignored), or null. */
export function lookFaceShape(name: string): LookFaceShape | null {
  const key = name.trim().toLowerCase()
  return LOOK_FACE_SHAPES.find((f) => f.name === key) ?? null
}

/** The look with a face shape's sliders set (everything else as it was), or null for no such shape or a look outside the wardrobe. */
export function withFaceShape(look: Look, name: string): Look | null {
  const shape = lookFaceShape(name)
  if (shape === null || validateLook(look) === null) return null
  return validateLook({ ...look, ...shape.steps })
}

/** The face shape a look's head and face sliders are exactly at, or null when they have been moved off every shape. */
export function faceShapeNameOf(look: Look): LookFaceShape | null {
  return LOOK_FACE_SHAPES.find((f) => LOOK_FACE_SHAPE_SLIDERS.every((s) => look[s] === f.steps[s])) ?? null
}

// --- The look code ----------------------------------------------------------------------------------------------

/** 32 symbols without I, L, O and U, so a code read aloud or copied by hand is not mistaken. */
const CODE_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'
/** 140 bits: four zero bits, the look word, the figure word, the face word, the wardrobe word, then an 8-bit check over the four. */
const CODE_CHARS = 28
/** The code before the layers: 105 bits, one zero bit, the look, figure and face words, the check over the three. */
const V3_CODE_CHARS = 21
/** The code before the face: 75 bits, three zero bits, the look and figure words, the check over both. */
const V2_CODE_CHARS = 15
/** The legacy code: 40 bits, the one word then its check. */
const LEGACY_CODE_CHARS = 8

/** CRC-8 (polynomial 0x07) over the words' bytes, high word first: any single mistyped symbol (a burst of five bits) is caught. */
function crc8(words: readonly number[]): number {
  let crc = 0
  for (const word of words) {
    for (let i = 3; i >= 0; i--) {
      crc ^= (word >>> (i * 8)) & 0xff
      for (let b = 0; b < 8; b++) crc = crc & 0x80 ? ((crc << 1) ^ 0x07) & 0xff : (crc << 1) & 0xff
    }
  }
  return crc
}

const symbols = (bits: bigint, count: number): string => {
  let out = ''
  for (let i = 0; i < count; i++) {
    out = CODE_ALPHABET[Number(bits & 31n)] + out
    bits >>= 5n
  }
  return out
}

/**
 * The symbols of a code's tail carrying `k` of the genome's later words (words 4 to 3 + k, the last of them not zero)
 * and an 8-bit check over those words: 32k + 8 bits, rounded up to whole symbols with zero bits in front. Every k
 * from 1 to 12 gives a different length, none of them a length a code without a tail has. With a tail, the head's own
 * check is taken over every word of the code instead of its four, so the head cut off alone is refused (but for one
 * chance in 256) rather than read as the look with an older tone.
 */
const tailChars = (k: number): number => Math.ceil((32 * k + 8) / 5)
const TAIL_WORDS = LOOK_WORDS - 4

/** Symbols in groups of `size`, the last group what is left. */
const grouped = (text: string, size = 7): string => text.match(new RegExp(`.{1,${size}}`, 'g'))!.join('-')

/**
 * The look as a short code that parseLookCode reads back exactly; '' for a look outside the wardrobe. The four words'
 * twenty-eight symbols, "XXXXXXX-XXXXXXX-XXXXXXX-XXXXXXX", are the whole code of a look whose genome's later words are
 * zero (every look of the older layouts: its code is the code it always had); otherwise a tail follows with those
 * words up to the last that is not zero and a check over all of them, in groups of eight (one word's tail is one
 * group: "-XXXXXXXX").
 */
export function formatLookCode(look: Look): string {
  const genome = packGenome(look)
  const [word, figure, face, wardrobe] = genome
  if (word === LOOK_NONE) return ''
  let k = TAIL_WORDS
  while (k > 0 && genome[3 + k] === 0) k--
  const bits = (BigInt(word) << 104n) | (BigInt(figure) << 72n) | (BigInt(face) << 40n) | (BigInt(wardrobe) << 8n) | BigInt(crc8(genome.slice(0, 4 + k)))
  const head = symbols(bits, CODE_CHARS)
  if (k === 0) return grouped(head)
  let tail = 0n
  for (let i = 0; i < k; i++) tail = (tail << 32n) | BigInt(genome[4 + i])
  tail = (tail << 8n) | BigInt(crc8(genome.slice(4, 4 + k)))
  return `${grouped(head)}-${grouped(symbols(tail, tailChars(k)), 8)}`
}

/** A run of the alphabet's symbols as bits, or null for a symbol outside it. */
const bitsOf = (text: string): bigint | null => {
  let bits = 0n
  for (const ch of text) {
    const v = CODE_ALPHABET.indexOf(ch)
    if (v < 0) return null
    bits = (bits << 5n) | BigInt(v)
  }
  return bits
}

/**
 * The look a code names, or null: twenty-eight symbols of the alphabet (case and dashes or spaces between them
 * ignored), four leading zero bits, a check that matches, and four words that unpack to a look within the wardrobe;
 * or those twenty-eight followed by a tail (formatLookCode) of the genome's later words, its leading bits zero, its
 * last word not zero, its own check over its words and the head's over every word matching; or a twenty-one-symbol code from before the
 * layers, a fifteen-symbol one from before the face, or a legacy eight-symbol one, each checked the same way and
 * upgraded. Anything else is refused.
 */
export function parseLookCode(text: string): Look | null {
  if (typeof text !== 'string') return null
  const clean = text.toUpperCase().replace(/[\s-]/g, '')
  if (clean.length > CODE_CHARS) {
    const k = Array.from({ length: TAIL_WORDS }, (_, i) => i + 1).find((n) => tailChars(n) === clean.length - CODE_CHARS)
    if (k === undefined) return null
    const head = bitsOf(clean.slice(0, CODE_CHARS))
    const tail = bitsOf(clean.slice(CODE_CHARS))
    if (head === null || tail === null || head >> 136n !== 0n || tail >> BigInt(32 * k + 8) !== 0n) return null
    const words = [Number((head >> 104n) & 0xffffffffn), Number((head >> 72n) & 0xffffffffn), Number((head >> 40n) & 0xffffffffn), Number((head >> 8n) & 0xffffffffn)]
    for (let i = k - 1; i >= 0; i--) words.push(Number((tail >> BigInt(8 + 32 * i)) & 0xffffffffn))
    if (words[3 + k] === 0 || crc8(words.slice(4)) !== Number(tail & 0xffn) || crc8(words) !== Number(head & 0xffn)) return null
    return unpackGenome(words)
  }
  if (clean.length !== CODE_CHARS && clean.length !== V3_CODE_CHARS && clean.length !== V2_CODE_CHARS && clean.length !== LEGACY_CODE_CHARS) return null
  const read = bitsOf(clean)
  if (read === null) return null
  const bits = read
  const check = Number(bits & 0xffn)
  if (clean.length === LEGACY_CODE_CHARS) {
    const word = Number(bits >> 8n)
    if (crc8([word]) !== check) return null
    return unpackLegacyLook(word)
  }
  if (clean.length === V2_CODE_CHARS) {
    if (bits >> 72n !== 0n) return null
    const word = Number((bits >> 40n) & 0xffffffffn)
    const figure = Number((bits >> 8n) & 0xffffffffn)
    if (crc8([word, figure]) !== check) return null
    return unpackFigureLook(word, figure)
  }
  if (clean.length === V3_CODE_CHARS) {
    if (bits >> 104n !== 0n) return null
    const word = Number((bits >> 72n) & 0xffffffffn)
    const figure = Number((bits >> 40n) & 0xffffffffn)
    const face = Number((bits >> 8n) & 0xffffffffn)
    if (crc8([word, figure, face]) !== check) return null
    return unpackFaceLook(word, figure, face)
  }
  if (bits >> 136n !== 0n) return null
  const word = Number((bits >> 104n) & 0xffffffffn)
  const figure = Number((bits >> 72n) & 0xffffffffn)
  const face = Number((bits >> 40n) & 0xffffffffn)
  const wardrobe = Number((bits >> 8n) & 0xffffffffn)
  if (crc8([word, figure, face, wardrobe]) !== check) return null
  return unpackLook(word, figure, face, wardrobe)
}

// --- The console's view -----------------------------------------------------------------------------------------

/** What a garment sets: the outer layer, its cut and its weave, and for the evening jackets the trim of their facings. */
export interface LookGarment {
  readonly name: string
  readonly layer: number
  readonly cut: number
  readonly topWeave: number
  /** The trim option the garment sets, or null to keep the look's. */
  readonly trim: number | null
}

/**
 * The catalogue's tops: forty-four garments of the outer layer (suit jackets, blazers, evening jackets, band-collar
 * and side-closure jackets, waistcoats, cardigans, cropped, belted, wrap, quilted and zip-front jackets, and coats),
 * each a layer, a cut (CUT) and a weave (WEAVE), named by what it is, never by a people's dress. A garment keeps the
 * look's colours (the `top` slot dyes it, from the coats under a coat), so each comes in every colour the body's
 * palette holds; its sleeves, trousers and everything else stay the look's. Like a build, a garment is a starting
 * point, not a slot: a cut or a weave changed after it is the person's own. The shawl-collar jackets' facings are
 * the darkest trim.
 */
export const LOOK_GARMENTS: readonly LookGarment[] = Object.freeze(([
  ['pinstripe suit jacket', LAYER.jacket, CUT.notch, WEAVE.pinstripe],
  ['chalk stripe suit jacket', LAYER.jacket, CUT.notch, WEAVE.chalkStripe],
  ['peak-lapel suit jacket', LAYER.jacket, CUT.peak, WEAVE.twill],
  ['peak-lapel pinstripe jacket', LAYER.jacket, CUT.peak, WEAVE.pinstripe],
  ['double-breasted suit jacket', LAYER.jacket, CUT.doubleBreasted, WEAVE.plain],
  ['double-breasted chalk stripe jacket', LAYER.jacket, CUT.doubleBreasted, WEAVE.chalkStripe],
  ['double-breasted glen check jacket', LAYER.jacket, CUT.doubleBreasted, WEAVE.glenCheck],
  ['shawl-collar dinner jacket', LAYER.jacket, CUT.shawl, WEAVE.merino, 1],
  ['silk evening jacket', LAYER.jacket, CUT.shawl, WEAVE.silk, 1],
  ['herringbone blazer', LAYER.jacket, CUT.notch, WEAVE.herringbone],
  ['houndstooth blazer', LAYER.jacket, CUT.notch, WEAVE.houndstooth],
  ['windowpane blazer', LAYER.jacket, CUT.notch, WEAVE.windowpane],
  ['cashmere blazer', LAYER.jacket, CUT.notch, WEAVE.cashmere],
  ['strip-weave blazer', LAYER.jacket, CUT.notch, WEAVE.stripWeave],
  ['tweed blazer', LAYER.jacket, CUT.pockets, WEAVE.tweed],
  ['linen blazer', LAYER.jacket, CUT.pockets, WEAVE.linen],
  ['unbuttoned blazer', LAYER.jacket, CUT.open, WEAVE.plain],
  ['unbuttoned linen blazer', LAYER.jacket, CUT.open, WEAVE.linen],
  ['band-collar jacket', LAYER.jacket, CUT.band, WEAVE.plain],
  ['band-collar silk jacket', LAYER.jacket, CUT.band, WEAVE.silk],
  ['band-collar batik jacket', LAYER.jacket, CUT.band, WEAVE.batik],
  ['side-closure jacket', LAYER.jacket, CUT.side, WEAVE.plain],
  ['side-closure silk jacket', LAYER.jacket, CUT.side, WEAVE.silk],
  ['turtleneck and blazer', LAYER.jacket, CUT.turtleneck, WEAVE.plain],
  ['turtleneck and tweed jacket', LAYER.jacket, CUT.turtleneck, WEAVE.tweed],
  ['waistcoat', LAYER.jacket, CUT.waistcoat, WEAVE.plain],
  ['pinstripe waistcoat', LAYER.jacket, CUT.waistcoat, WEAVE.pinstripe],
  ['tweed waistcoat', LAYER.jacket, CUT.waistcoat, WEAVE.tweed],
  ['cashmere cardigan', LAYER.jacket, CUT.cardigan, WEAVE.cashmere],
  ['merino cardigan', LAYER.jacket, CUT.cardigan, WEAVE.merino],
  ['cropped jacket', LAYER.jacket, CUT.cropped, WEAVE.plain],
  ['cropped houndstooth jacket', LAYER.jacket, CUT.cropped, WEAVE.houndstooth],
  ['belted jacket', LAYER.jacket, CUT.belted, WEAVE.twill],
  ['wrap jacket', LAYER.jacket, CUT.wrap, WEAVE.plain],
  ['silk wrap jacket', LAYER.jacket, CUT.wrap, WEAVE.silk],
  ['quilted jacket', LAYER.jacket, CUT.quilted, WEAVE.plain],
  ['zip-front jacket', LAYER.jacket, CUT.zip, WEAVE.twill],
  ['belted trench coat', LAYER.coat, CUT.belted, WEAVE.twill],
  ['double-breasted overcoat', LAYER.coat, CUT.doubleBreasted, WEAVE.plain],
  ['herringbone overcoat', LAYER.coat, CUT.notch, WEAVE.herringbone],
  ['check overcoat', LAYER.coat, CUT.notch, WEAVE.tartan],
  ['band-collar long coat', LAYER.coat, CUT.band, WEAVE.plain],
  ['wrap coat', LAYER.coat, CUT.wrap, WEAVE.cashmere],
  ['quilted coat', LAYER.coat, CUT.quilted, WEAVE.plain],
] as const).map(([name, layer, cut, topWeave, trim]: readonly [string, number, number, number, number?]) =>
  Object.freeze({ name, layer, cut, topWeave, trim: trim ?? null })))

/** What a lower garment sets: the trousers' or the skirt's cut and weave. A skirt goes on the skirt suit's body alone, trousers on the other three. */
export interface LookLowerGarment {
  readonly name: string
  readonly skirt: boolean
  readonly bottomCut: number
  /** The bottom's weave; 0 is as the outfit wears it (matching the top where the trousers are its cloth, else plain). */
  readonly bottomWeave: number
}

/**
 * The catalogue's lower garments: twelve pairs of trousers and eight skirts, each a lower cut (TROUSER_CUT,
 * SKIRT_CUT) and a weave, named by what it is, never by a people's dress. Like the tops they keep the look's colours
 * (the `bottom` slot dyes them). With the forty-four tops, the wardrobe names sixty-four garments.
 */
export const LOOK_LOWER_GARMENTS: readonly LookLowerGarment[] = Object.freeze(([
  ['pinstripe suit trousers', false, TROUSER_CUT.crease, WEAVE.pinstripe],
  ['glen check trousers', false, TROUSER_CUT.crease, WEAVE.glenCheck],
  ['pleated chinos', false, TROUSER_CUT.pleated, WEAVE.twill],
  ['pleated tweed trousers', false, TROUSER_CUT.pleatedTurnUps, WEAVE.tweed],
  ['turn-up wool trousers', false, TROUSER_CUT.turnUps, WEAVE.merino],
  ['dinner trousers', false, TROUSER_CUT.sideStripe, 0],
  ['wide-leg trousers', false, TROUSER_CUT.wideLeg, 0],
  ['palazzo trousers', false, TROUSER_CUT.palazzo, WEAVE.silk],
  ['tapered chinos', false, TROUSER_CUT.tapered, WEAVE.twill],
  ['flared trousers', false, TROUSER_CUT.flared, 0],
  ['cropped linen trousers', false, TROUSER_CUT.cropped, WEAVE.linen],
  ['twill culottes', false, TROUSER_CUT.culottes, WEAVE.twill],
  ['pencil skirt', true, SKIRT_CUT.pencil, 0],
  ['midi pencil skirt', true, SKIRT_CUT.midiPencil, WEAVE.merino],
  ['A-line skirt', true, SKIRT_CUT.aLine, WEAVE.twill],
  ['midi A-line skirt', true, SKIRT_CUT.midiALine, WEAVE.cashmere],
  ['pleated skirt', true, SKIRT_CUT.pleated, 0],
  ['box-pleat check skirt', true, SKIRT_CUT.boxPleat, WEAVE.tartan],
  ['wrap skirt', true, SKIRT_CUT.wrap, WEAVE.linen],
  ['button-front skirt', true, SKIRT_CUT.buttonFront, WEAVE.twill],
] as const).map(([name, skirt, bottomCut, bottomWeave]: readonly [string, boolean, number, number]) => Object.freeze({ name, skirt, bottomCut, bottomWeave })))

/** The garment of that name, a top (LOOK_GARMENTS), case and surrounding space ignored, or null. */
export function lookGarment(name: string): LookGarment | null {
  const key = name.trim().toLowerCase()
  return LOOK_GARMENTS.find((g) => g.name.toLowerCase() === key) ?? null
}

/** The lower garment of that name (LOOK_LOWER_GARMENTS), case and surrounding space ignored, or null. */
export function lookLowerGarment(name: string): LookLowerGarment | null {
  const key = name.trim().toLowerCase()
  return LOOK_LOWER_GARMENTS.find((g) => g.name.toLowerCase() === key) ?? null
}

/** Whether a lower garment goes on a look's body: a skirt on the skirt suit's, trousers on the other three. */
export const lowerGarmentFits = (look: Look, g: LookLowerGarment): boolean => g.skirt === (look.body === 3)

/**
 * The look in a garment, or null for no such garment, a lower garment this body does not wear (lowerGarmentFits) or
 * a look outside the wardrobe. A top sets the layer, the cut, the weave and any trim; a lower garment the lower cut
 * and the bottom's weave; everything else stays as it was.
 */
export function withGarment(look: Look, name: string): Look | null {
  if (validateLook(look) === null) return null
  const g = lookGarment(name)
  if (g !== null) return validateLook({ ...look, layer: g.layer, cut: g.cut, topWeave: g.topWeave, ...(g.trim === null ? {} : { trim: g.trim }) })
  const lower = lookLowerGarment(name)
  if (lower === null || !lowerGarmentFits(look, lower)) return null
  return validateLook({ ...look, bottomCut: lower.bottomCut, bottomWeave: lower.bottomWeave })
}

/** The garment a look wears exactly (its layer, cut, weave and any trim it sets), or null when it wears none of them. */
export function garmentOf(look: Look): LookGarment | null {
  return LOOK_GARMENTS.find((g) => look.layer === g.layer && look.cut === g.cut && look.topWeave === g.topWeave && (g.trim === null || look.trim === g.trim)) ?? null
}

/** The lower garment a look wears exactly (one its body wears, with its lower cut and weave), or null. */
export function lowerGarmentOf(look: Look): LookLowerGarment | null {
  return LOOK_LOWER_GARMENTS.find((g) => lowerGarmentFits(look, g) && look.bottomCut === g.bottomCut && look.bottomWeave === g.bottomWeave) ?? null
}

/** The column the console's view of a look starts its values at: one past the longest slot name. */
const SHOW_WIDTH = Math.max(...LOOK_SLOTS.map((slot) => slot.length)) + 1

/** One ASCII line per slot ("top              #1f2a44  [1/8]"), then the code; a look outside the wardrobe is one line. */
export function describeLook(look: Look): string[] {
  if (validateLook(look) === null) return ['look: outside the wardrobe']
  const body = look.body as LookBody
  const lines: string[] = []
  for (const slot of LOOK_SLOTS) {
    const options = lookOptions(body, slot, look.layer)
    const i = look[slot]
    let name = options[i].name
    if ((slot === 'bottom' && i === 0 && WARDROBE.outfits[body].matching) || (slot === 'trim' && i === 0)) name = `matching (${hex6(matchingSwatch(look, slot) ?? 0)})`
    lines.push(`${slot.padEnd(SHOW_WIDTH)}${name}  [${i + 1}/${options.length}]`)
  }
  lines.push(`${'code'.padEnd(SHOW_WIDTH)}${formatLookCode(look)}`)
  return lines
}

// --- Sections ---------------------------------------------------------------------------------------------------

/**
 * The card's sections: every slot in exactly one, in the order the card shows them, the skin first. Hearing devices
 * and a prosthetic limb sit among the ordinary rows, not in a section of their own. `shuffle` says whether the section
 * may be shuffled (shuffleSection): the skin and the build never are, since a random draw of a person's skin or body is
 * not a choice of theirs.
 */
export interface LookSection {
  readonly name: string
  readonly slots: readonly LookSlot[]
  readonly shuffle: boolean
}
export const LOOK_SECTIONS: readonly LookSection[] = Object.freeze(([
  { name: 'skin', shuffle: false, slots: ['skin', 'undertone', 'age', 'vitiligo', 'freckles', 'mole', 'scar', 'scarTone', 'birthmark', 'birthmarkTone'] },
  { name: 'hair', shuffle: true, slots: ['hairStyle', 'curl', 'hairColour', 'highlight', 'highlightColour', 'facialHair', 'headwear', 'headwearColour'] },
  { name: 'face', shuffle: true, slots: [...LOOK_FACE_SLIDERS, 'iris', 'irisLeft'] },
  { name: 'makeup', shuffle: true, slots: ['lipColour', 'lipFinish', 'eyeMakeup', 'eyeShade', 'blush', 'blushPlace'] },
  { name: 'build', shuffle: false, slots: ['body', ...LOOK_BODY_SLIDERS, 'prosthetic', 'prostheticFinish'] },
  { name: 'clothes', shuffle: true, slots: ['layer', 'cut', 'top', 'topWeave', 'trim', 'bottomCut', 'bottom', 'bottomWeave', 'shirt', 'sleeves', 'legwear', 'footwear', 'shoes', 'shoeFinish', 'heel', 'tie', 'tieStyle', 'scarf', 'lapelPin'] },
  { name: 'accessories', shuffle: true, slots: ['eyewear', 'frames', 'hearing', 'headphones', 'earStuds', 'noseStud', 'studMetal', 'watch', 'bag', 'bagStyle', 'cup', 'umbrella'] },
  { name: 'tattoos', shuffle: true, slots: ['tattooHand', 'tattooHandR', 'tattooNeck', 'tattooNape', 'tattooForearm', 'tattooForearmR', 'tattooCalf', 'tattooAnkleR', 'tattooInk'] },
] as LookSection[]).map((x) => Object.freeze({ ...x, slots: Object.freeze([...x.slots]) })))

/** A section by its name, case ignored (null if there is none). */
export function lookSection(name: string): LookSection | null {
  const n = name.toLowerCase()
  return LOOK_SECTIONS.find((x) => x.name === n) ?? null
}

/**
 * The rows a shuffle never moves, whatever section they are in: the body and its sliders, the skin and everything on
 * it, a limb, hearing devices, facial hair, and headwear with its cloth (a hijab, a turban or a kippah is the wearer's
 * own, and so is its colour).
 */
export const LOOK_SHUFFLE_KEEPS: ReadonlySet<LookSlot> = new Set<LookSlot>([
  ...LOOK_SECTIONS.filter((x) => !x.shuffle).flatMap((x) => x.slots), 'headwear', 'headwearColour', 'facialHair', 'hearing',
])
/**
 * The rows that only say how another row is worn, and the rows they follow: each is on the card only while one of its
 * parents is on (a shade with no eye makeup, a metal with no stud, a cloth with no headwear, an ink with no design,
 * would be a row that changes nothing).
 */
export const LOOK_SLOT_PARENTS: Readonly<Partial<Record<LookSlot, readonly LookSlot[]>>> = Object.freeze({
  highlightColour: ['highlight'], headwearColour: ['headwear'], eyeShade: ['eyeMakeup'], blushPlace: ['blush'], scarTone: ['scar'], birthmarkTone: ['birthmark'],
  prostheticFinish: ['prosthetic'], tieStyle: ['tie'], frames: ['eyewear'], studMetal: ['earStuds', 'noseStud'], bagStyle: ['bag'],
  tattooInk: ['tattooHand', 'tattooHandR', 'tattooNeck', 'tattooNape', 'tattooForearm', 'tattooForearmR', 'tattooCalf', 'tattooAnkleR'],
})
/** The pieces of the head's own hair seen on `look`: its style's, less what the headwear covers. */
const hairPiecesSeen = (look: Look): readonly HairPiece[] => {
  const covers = headwearCovers(look.headwear)
  return covers === 'all' ? [] : HAIR_STYLES[look.hairStyle].pieces.filter((piece) => covers === 'none' || BELOW_CROWN.has(piece))
}
/** Whether the ears are out on `look`: a hijab and a full rounded style cover them. */
export const earsSeen = (look: Look): boolean => look.headwear !== HEADWEAR.hijab && !hairPiecesSeen(look).includes('volume')
/** Whether a stud in the lobe is out: the ears are, and no headphones' cups are over them (earbuds leave the lobe bare). */
export const studsSeen = (look: Look): boolean => earsSeen(look) && look.headphones !== HEADPHONES.overEar && look.headphones !== HEADPHONES.onEar
/** The skirt suit's legs, and the ankle below cropped trousers and culottes, are seen; full-length trousers hide them. */
const legsSeen = (look: Look): boolean => look.body === 3 || look.bottomCut === TROUSER_CUT.cropped || look.bottomCut === TROUSER_CUT.culottes
/** A turtleneck, or a jacket or a coat closed to the neck, leaves no tie to see (TIELESS_CUTS). */
const tieless = (look: Look): boolean => look.layer !== LAYER.shirt && TIELESS_CUTS.includes(look.cut)
/**
 * Whether a row has anything to act on in `look`: false where the thing it sets is not there at all (a jacket's cloth
 * under shirt sleeves, a tie on a body that wears none, highlights on a bald head), and for a follower
 * (LOOK_SLOT_PARENTS) whose parents are all off. The card shows no such row (lookRows.ts rowShown). A thing that is
 * there and only covered keeps its row, which says so (lookCover).
 */
export function lookSlotActive(look: Look, slot: LookSlot): boolean {
  switch (slot) {
    // Under shirt sleeves the jacket is off, and its cut, cloth, weave, trim and lapel pin with it.
    case 'cut': case 'top': case 'topWeave': case 'trim': case 'lapelPin': return look.layer !== LAYER.shirt
    // A coat keeps its sleeves down: its own piece covers the arm.
    case 'sleeves': return look.layer !== LAYER.coat
    case 'legwear': return legsSeen(look)
    // Only the suit wears a tie.
    case 'tie': return look.body === 0
    case 'tieStyle': return look.body === 0 && look.tie !== 0 && !tieless(look)
    // An umbrella takes the cup's hand (lookMask).
    case 'cup': return look.umbrella === UMBRELLA.none
    // The curl pattern is painted on the hair and on a long beard, not on hair cropped close or laid in waves (crowd.ts hairPaint).
    case 'curl': {
      const { texture } = HAIR_STYLES[look.hairStyle]
      return texture !== HAIR_TEXTURE.close && texture !== HAIR_TEXTURE.waves && (hairPiecesSeen(look).length > 0 || look.facialHair === FACIAL_HAIR.longBeard)
    }
    case 'highlight': return hairPiecesSeen(look).length > 0
    case 'highlightColour': return hairPiecesSeen(look).length > 0 && look.highlight !== HIGHLIGHT.none
    case 'studMetal': return look.noseStud !== NOSE_STUD.none || (look.earStuds !== EAR_STUDS.none && studsSeen(look))
    case 'prostheticFinish': return look.prosthetic === PROSTHETIC.leftLeg || look.prosthetic === PROSTHETIC.rightLeg || look.prosthetic === PROSTHETIC.bothLegs ? legsSeen(look) : look.prosthetic !== PROSTHETIC.none
  }
  const parents = LOOK_SLOT_PARENTS[slot]
  return parents === undefined || parents.some((p) => look[p] !== 0)
}
/** How far an age has greyed natural hair, 0 to 1 (crowd.ts: from the slider's middle, wholly at its last step). A dye stays as it is. */
export const greyedBy = (age: number): number => {
  const t = Math.min(1, Math.max(0, (age / (WARDROBE.ageSteps - 1) - 0.5) / 0.5))
  return t * t * (3 - 2 * t)
}
/** Whether a hair colour is lost to the age: every natural one is the same grey by then. */
const lostToAge = (look: Look, slot: 'hairColour' | 'highlightColour'): boolean => greyedBy(look.age) === 1 && look[slot] < DYE_FROM
const ALL_GREY = 'at this age natural hair is grey, and only a dye shows'
/**
 * What keeps a row's choice from being seen on `look`, in the card's words, or null: the row stays, because hair under a
 * hijab and studs behind a pair of headphones are still the person's to choose, and says why nothing shows. A tattoo
 * zone's is tattooCover's.
 */
export function lookCover(look: Look, slot: LookSlot): string | null {
  switch (slot) {
    case 'hairStyle': return headwearCovers(look.headwear) === 'all' ? `the ${WARDROBE.headwear[look.headwear]} covers it` : null
    case 'highlight': {
      const on = HIGHLIGHT_PIECES[look.highlight]
      if (on === undefined || hairPiecesSeen(look).some((piece) => on.includes(piece))) return null
      // Hair always has a front and a crown: only something over them hides those.
      return look.highlight === HIGHLIGHT.ends ? 'dipped ends show on longer hair' : `the ${WARDROBE.headwear[look.headwear]} covers the ${look.highlight === HIGHLIGHT.crown ? 'crown' : 'front pieces'}`
    }
    // The brows and a beard keep the hair's natural colour, so a dye is on the head's hair alone (crowd.ts).
    case 'hairColour':
      if (look.hairColour < DYE_FROM) return lostToAge(look, 'hairColour') ? ALL_GREY : null
      if (hairPiecesSeen(look).length > 0) return null
      return HAIR_STYLES[look.hairStyle].pieces.length === 0 ? 'a dye shows on the head\'s hair alone' : `the ${WARDROBE.headwear[look.headwear]} covers it`
    case 'highlightColour':
      if (look.highlight === HIGHLIGHT.none) return null
      if (look.highlightColour === look.hairColour) return 'the hair is this colour already'
      return lostToAge(look, 'hairColour') && lostToAge(look, 'highlightColour') ? ALL_GREY : null
    case 'earStuds': case 'hearing':
      if (!earsSeen(look)) return look.headwear === HEADWEAR.hijab ? 'the hijab covers the ears' : 'this hair covers the ears'
      return slot === 'earStuds' && !studsSeen(look) ? 'the headphones cover the ears' : null
    case 'tie': return tieless(look) ? 'this cut closes to the neck, so no tie shows' : null
    default: return isTattooZone(slot) ? tattooCover(look, slot) : null
  }
}
/** Whether the hair's second colour can be seen on `look`: there is hair for it, its places are out, and it is a colour of its own. */
export const highlightSeen = (look: Look): boolean =>
  lookSlotActive(look, 'highlightColour') && lookCover(look, 'highlight') === null && lookCover(look, 'highlightColour') === null
/** What shows of a row's choice on `look`, as a number to tell two looks apart by, or null where none of it does: it has nothing to act on, or something covers it. */
function lookSlotShows(look: Look, slot: LookSlot): number | null {
  switch (slot) {
    // An ink, where a design of it is.
    case 'tattooInk': return LOOK_SLOT_PARENTS.tattooInk!.some((zone) => look[zone] !== 0 && tattooCover(look, zone) === null) ? look[slot] : null
    case 'highlight': case 'highlightColour': return highlightSeen(look) ? look[slot] : null
    // The brows' colour, and the head's where any of its hair is out.
    case 'hairColour': {
      const aged = (i: number): number => (i < DYE_FROM && greyedBy(look.age) === 1 ? DYE_FROM - 1 : i)
      return aged(look.hairColour < DYE_FROM ? look.hairColour : DYED_BROW) + 64 * (hairPiecesSeen(look).length > 0 ? 1 + aged(look.hairColour) : 0)
    }
    default: return lookSlotActive(look, slot) && lookCover(look, slot) === null ? look[slot] : null
  }
}
/** Whether a person could see the difference between two looks: a row differs, and so does what shows of it. */
export const looksDiffer = (a: Look, b: Look): boolean => LOOK_SLOTS.some((slot) => a[slot] !== b[slot] && lookSlotShows(a, slot) !== lookSlotShows(b, slot))

/** How often a shuffle leaves an optional row empty: half the time, a tattoo zone three times in four (eight zones). */
const SHUFFLE_NONE = Object.freeze({ row: 0.5, tattoo: 0.75 })
/** One shuffle in fifty gives the left eye a colour of its own. */
const SHUFFLE_ODD_EYE = 0.02
/** The rows whose first option is "nothing worn here": a shuffle leaves them empty SHUFFLE_NONE of the time. */
const SHUFFLE_OPTIONAL: ReadonlySet<LookSlot> = new Set<LookSlot>([
  'highlight', 'lipColour', 'eyeMakeup', 'blush', 'scarf', 'lapelPin', 'heel', 'headphones', 'earStuds', 'noseStud', 'watch', 'umbrella',
])

/** A small generator (mulberry32) for the shuffles: the same seed gives the same draws on every machine. */
const draws = (seed: number): (() => number) => {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * `look` with one section's rows drawn again from `seed` (pure: the same look, section and seed give the same look),
 * or null for a section that is not shuffled or a look outside the wardrobe. Every other section stays as it is, and
 * so do the kept rows (LOOK_SHUFFLE_KEEPS). An optional row is left empty half the time; the eye colour is always one
 * of the twelve and the left eye matches it but one time in fifty. Highlights are drawn so that they show: never in the
 * hair's own colour, nor in another the age has greyed with it, nor as dipped ends on hair with no length to dip, nor at a
 * crown that is under a hat. The result differs from `look` in something a person could see (looksDiffer; the draw is
 * repeated from the next seed until it does): a shade drawn for no eye makeup is no change, so pressing the button is
 * never a press that did nothing. Only where nothing of the section can show at all (hair under a head scarf, at the age
 * that has greyed the brows too) does the last draw stand as it is.
 */
export function shuffleSection(look: Look, section: string, seed: number): Look | null {
  const sec = lookSection(section)
  if (sec === null || !sec.shuffle || validateLook(look) === null || !Number.isFinite(seed)) return null
  const body = look.body as LookBody
  let last: Look | null = null
  for (let attempt = 0; attempt < 16; attempt++) {
    const next = draws((Math.trunc(seed) + attempt) >>> 0)
    const out: Record<LookSlot, number> = { ...look }
    for (const slot of sec.slots) {
      if (LOOK_SHUFFLE_KEEPS.has(slot)) continue
      const n = lookOptions(body, slot, out.layer).length
      const r = next()
      const pick = next()
      if (slot === 'iris') out[slot] = 1 + Math.min(n - 2, Math.floor(pick * (n - 1)))
      else if (slot === 'irisLeft') out[slot] = r < SHUFFLE_ODD_EYE ? 1 + Math.min(n - 2, Math.floor(pick * (n - 1))) : 0
      else if (isTattooZone(slot) || SHUFFLE_OPTIONAL.has(slot)) out[slot] = r < (isTattooZone(slot) ? SHUFFLE_NONE.tattoo : SHUFFLE_NONE.row) ? 0 : 1 + Math.min(n - 2, Math.floor(pick * (n - 1)))
      else out[slot] = Math.min(n - 1, Math.floor(pick * n))
    }
    // A left eye drawn the colour of the right is matching, said the one way (in the eyes' own section alone).
    if (sec.slots.includes('irisLeft') && out.irisLeft === out.iris) out.irisLeft = 0
    if (sec.slots.includes('highlight') && out.highlight !== HIGHLIGHT.none) {
      // What a hat leaves of the hair is its length, and a crop has a crown: one of the two always shows. Hair that is
      // under a hat whole is drawn as it is without one.
      const seen = hairPiecesSeen(out).length > 0 ? out : { ...out, headwear: HEADWEAR.none }
      if (lookCover(seen, 'highlight') !== null) out.highlight = out.highlight === HIGHLIGHT.ends ? HIGHLIGHT.crown : HIGHLIGHT.ends
      const colours = lookOptions(body, 'highlightColour', out.layer).length
      if (out.highlightColour === out.hairColour) out.highlightColour = (out.highlightColour + 1) % colours
      if (lostToAge(out, 'hairColour') && lostToAge(out, 'highlightColour')) out.highlightColour = DYE_FROM + out.highlightColour % (colours - DYE_FROM)
    }
    const valid = validateLook(out)
    if (valid !== null && looksDiffer(valid, look)) return valid
    last = valid
  }
  return last
}

// --- The console's changes --------------------------------------------------------------------------------------

/**
 * One change to a look, as the console's `look` command asks it (terminal/bridge.ts LookBridge): a slot set to an
 * option (its 1-based number as describeLook prints it, or its name), a preset by name, a build by name (LOOK_BUILDS:
 * its four body sliders), a face shape by name (LOOK_FACE_SHAPES), a garment by name (LOOK_GARMENTS: the outer layer,
 * its cut and its weave; LOOK_LOWER_GARMENTS: the lower cut and the bottom's weave), a look code, a look drawn from a
 * seed, one section drawn again from a seed (shuffleSection), or the seed's own look again.
 */
export type LookChange =
  | { readonly kind: 'slot'; readonly slot: string; readonly value: string }
  | { readonly kind: 'preset'; readonly name: string }
  | { readonly kind: 'build'; readonly name: string }
  | { readonly kind: 'face'; readonly name: string }
  | { readonly kind: 'garment'; readonly name: string }
  | { readonly kind: 'code'; readonly code: string }
  | { readonly kind: 'random'; readonly seed: number }
  | { readonly kind: 'shuffle'; readonly section: string; readonly seed: number }
  | { readonly kind: 'reset' }

/** What a change gives: the look after it, or why it was refused (never a look outside the wardrobe). */
export type LookChangeResult = { readonly look: Look; readonly error: null } | { readonly look: null; readonly error: string }

const refused = (error: string): LookChangeResult => ({ look: null, error })
const changed = (look: Look | null, error: string): LookChangeResult => (look === null ? refused(error) : { look, error: null })

/**
 * The look after `change`, or the reason it was refused. `seed` is the look `reset` returns to (lookFromSeed: the
 * visitor's own seed, or an agent's index). A slot's value is its 1-based number or an option's name, case
 * ignored (a height may also be metres, "1.80" or "1.80 m"); a body change keeps what still fits (withLookSlot).
 * Pure and deterministic: `random` takes its seed.
 */
export function changeLook(look: Look, change: LookChange, seed: number): LookChangeResult {
  if (validateLook(look) === null) return refused('the look worn now is outside the wardrobe')
  switch (change.kind) {
    case 'reset': return changed(lookFromSeed(seed), 'no look for that seed')
    case 'random': return Number.isFinite(change.seed) ? changed(lookFromSeed(change.seed), 'no look for that seed') : refused('the seed must be a number')
    case 'shuffle': {
      const sec = lookSection(change.section)
      const able = LOOK_SECTIONS.filter((x) => x.shuffle).map((x) => x.name).join(', ')
      if (sec === null) return refused(`no section named '${change.section}': ${able}`)
      if (!sec.shuffle) return refused(`the ${sec.name} is never shuffled: it is yours to choose (${able})`)
      return changed(shuffleSection(look, sec.name, change.seed), 'the seed must be a number')
    }
    case 'code': return changed(parseLookCode(change.code), `not a look code: '${change.code}' (twenty-eight symbols, XXXXXXX-XXXXXXX-XXXXXXX-XXXXXXX, and a tail when the look has one)`)
    case 'build': {
      const next = withBuild(look, change.name)
      return next ? { look: next, error: null } : refused(`no build named '${change.name}': ${LOOK_BUILDS.map((b) => b.name).join(', ')}`)
    }
    case 'face': {
      const next = withFaceShape(look, change.name)
      return next ? { look: next, error: null } : refused(`no face shape named '${change.name}': ${LOOK_FACE_SHAPES.map((f) => f.name).join(', ')}`)
    }
    case 'garment': {
      const next = withGarment(look, change.name)
      if (next) return { look: next, error: null }
      const lower = lookLowerGarment(change.name)
      if (lower !== null && validateLook(look) !== null) {
        return refused(lower.skirt ? `the ${lower.name} goes with the skirt suit: this body wears trousers` : `the ${lower.name} are trousers: the skirt suit wears a skirt`)
      }
      return refused(`no garment named '${change.name}': ${[...LOOK_GARMENTS, ...LOOK_LOWER_GARMENTS].map((g) => g.name).join(', ')}`)
    }
    case 'preset': {
      const p = lookPreset(change.name)
      return p ? { look: p.look, error: null } : refused(`no preset named '${change.name}': ${LOOK_PRESETS.map((x) => x.name).join(', ')}`)
    }
    case 'slot': {
      const want = change.slot.toLowerCase()
      const slot = LOOK_SLOTS.find((s) => s.toLowerCase() === want)
      if (!slot) return refused(`no slot named '${change.slot}': ${LOOK_SLOTS.join(', ')}`)
      const options = lookOptions(look.body as LookBody, slot, look.layer)
      const text = change.value.trim()
      let index: number
      if (/^\d{1,3}$/.test(text)) {
        index = Number(text) - 1
        if (index < 0 || index >= options.length) return refused(`${slot} has ${options.length} options (1-${options.length})`)
      } else if (slot === 'height' && /^\d\.\d{1,2}\s*m?$/i.test(text)) {
        index = statureStep(Number(text.replace(/\s*m$/i, '')))
      } else {
        index = options.findIndex((o) => o.name.toLowerCase() === text.toLowerCase())
        if (index < 0) return refused(`no ${slot} named '${text}': ${isSlider(slot) || isFaceSlider(slot) || slot === 'age' ? `1-${options.length}` : isTattooZone(slot) ? `1-${options.length} or a design's name (Tab completes them)` : options.map((o) => o.name).join(', ')}`)
      }
      return changed(withLookSlot(look, slot, index), `${slot} ${index + 1} is outside the wardrobe`)
    }
  }
}
