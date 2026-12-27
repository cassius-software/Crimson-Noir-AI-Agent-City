// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the words and the rules of the wardrobe card's rows (Customizer.tsx), kept apart from
 * the card so that they can be tested without a page: what each row is called, which rows a look hides (a row that would
 * change nothing on this look is not shown), whether a section is seen on the head or on the body, what the options of a
 * colour row are called where the catalogue has only their codes, what a closed section says is chosen in it, and what a
 * shuffle says it did. Pure: the catalogue (03_Spawn_Agents/look.ts), the shops' words for what they sell
 * (storeCatalog.ts) and nothing else of the page.
 * What breaks if it is removed? The card has rows with no names, offers a scar's tone to a face without a scar, and asks
 * a person who cannot tell two swatches apart to pick between them by eye.
 */
import {
  DYE_FROM, EAR_STUDS, HAIR_STYLES, HEADWEAR, HIGHLIGHT, LAYER, LIP_FINISH, LOOK_FACE_SLIDERS, LOOK_PALETTE, LOOK_SHUFFLE_KEEPS, NOSE_STUD, TIE_STYLE, TROUSER_CUT,
  faceShapeNameOf, garmentOf, lookFromSeed, lookCover, lookOptions, lookSection, lookSlotActive, lowerGarmentOf, LOOK_PRESETS,
  type Look, type LookBody, type LookSlot,
} from '../03_Spawn_Agents/look.ts'
import { TATTOO_ZONES } from '../03_Spawn_Agents/tattoo.ts'
import { NATURAL_HAIR_NAMES } from './facePreview.ts'
import { sameLook } from './lookHistory.ts'
import { SHOP_COLOURS } from './storeCatalog.ts'

// --- What a row is called, and when it is there --------------------------------------------------------------------

/** What each slot is called on the card, by body where the cloth differs (and the top by its layer: a coat's dye is the coat). */
export function slotLabel(slot: LookSlot, body: LookBody, layer: number = LAYER.jacket): string {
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
    // The hair's second colour, the eyes, the makeup, the skin's marks and the studs (each side the person's own).
    case 'highlight': return 'Highlights'
    case 'highlightColour': return 'Highlight colour'
    case 'iris': return 'Eye colour'
    case 'irisLeft': return 'Left eye'
    case 'lipColour': return 'Lip colour'
    case 'lipFinish': return 'Lip finish'
    case 'eyeMakeup': return 'Eye makeup'
    case 'eyeShade': return 'Eye shade'
    case 'blush': return 'Blush'
    case 'blushPlace': return 'Blush placement'
    case 'mole': return 'Mole'
    case 'scar': return 'Scar'
    case 'scarTone': return 'Scar tone'
    case 'birthmark': return 'Birthmark'
    case 'birthmarkTone': return 'Birthmark tone'
    case 'earStuds': return 'Ear studs'
    case 'noseStud': return 'Nose stud'
    case 'studMetal': return 'Stud metal'
  }
}

/**
 * Whether a row is on the card for `worn`: only one with something to act on (look.ts lookSlotActive). Under shirt
 * sleeves there is no jacket to trim, without glasses no frames to finish, under a turban no hair to streak, and a scar's
 * tone waits for a scar. (Tattoo zones are the Tattoos section's.)
 */
export const rowShown = (worn: Look, slot: LookSlot): boolean => lookSlotActive(worn, slot)

/** What a row says under it where its choice cannot be seen (look.ts lookCover), as a sentence, or null: "The hijab covers it." */
export function coverWords(worn: Look, slot: LookSlot): string | null {
  const why = lookCover(worn, slot)
  return why === null ? null : `${why[0].toUpperCase()}${why.slice(1)}.`
}

/** Where a section's rows are seen: the head up close, or the whole body. */
export type PreviewView = 'head' | 'body'
const ON_THE_BODY: ReadonlySet<string> = new Set(['build', 'clothes', 'tattoos'])
export const viewOf = (section: string): PreviewView => (ON_THE_BODY.has(section) ? 'body' : 'head')

// --- What an option is called ----------------------------------------------------------------------------------------

/**
 * A colour in one or two plain words, for a swatch the catalogue knows only by its code: a cloth's "navy", "dark grey"
 * or "tan", from its hue, its strength and its lightness. Never asked of a skin.
 */
export function colourWords(hex: number): string {
  const [r, g, b] = [16, 8, 0].map((shift) => ((hex >> shift) & 0xff) / 255)
  const max = Math.max(r, g, b), min = Math.min(r, g, b)
  const strength = max - min, light = (max + min) / 2
  if (light < 0.13) return 'black'
  if (strength < 0.05) return light > 0.93 ? 'white' : light > 0.72 ? 'light grey' : light > 0.4 ? 'grey' : 'dark grey'
  const hue = 60 * (max === r ? ((g - b) / strength + 6) % 6 : max === g ? (b - r) / strength + 2 : (r - g) / strength + 4)
  const earthy = hue >= 14 && hue < 52
  // A cool grey keeps more of its blue than the others do before it reads as a blue.
  const cool = hue >= 180 && hue < 270
  if (light < 0.6 && !(earthy && light < 0.5) && strength < (cool ? (light > 0.3 ? 0.15 : 0.12) : 0.1)) return `${light > 0.4 ? '' : 'dark '}${cool ? 'blue ' : ''}grey`
  if (earthy) {
    if (strength > 0.45 && light > 0.4) return 'orange'
    if (hue < 30 && light > 0.65) return 'peach'
    return light > 0.8 ? 'cream' : light > 0.68 ? 'beige' : light > 0.5 ? 'tan' : light > 0.36 ? 'light brown' : light > 0.2 ? 'brown' : 'dark brown'
  }
  if (hue < 14 || hue >= 335) return light > 0.7 ? 'pink' : light < 0.42 ? 'burgundy' : 'red'
  if (hue >= 195 && hue < 255 && light < 0.25) return 'navy'
  const name = hue < 90 ? 'olive' : hue < 165 ? 'green' : hue < 195 ? 'teal' : hue < 255 ? 'blue' : 'purple'
  return `${light > 0.7 ? 'light ' : light < 0.3 ? 'dark ' : ''}${name}`
}

/** What the tailor calls an option it sells by its colour (a coat's cloth, a trim, a scarf), or null: "camel", "tan". */
function shopWord(slot: LookSlot, i: number, layer: number): string | null {
  switch (slot) {
    case 'top': return layer === LAYER.coat ? SHOP_COLOURS.coats[i] ?? null : null
    // The first trim is "matching" and the first scarf none: no shop's.
    case 'trim': return SHOP_COLOURS.trims[i - 1] ?? null
    case 'scarf': return SHOP_COLOURS.scarves[i - 1] ?? null
    default: return null
  }
}

/**
 * What each option of a row is called on the card, in index order: the catalogue's own name, or words where it has only
 * a colour's code (a skin is its number, a natural hair colour its word, a cloth the tailor sells the tailor's word for
 * it, any other cloth colourWords). No two in a row are called the same: a second dark grey is "dark grey 2".
 */
export function optionNames(body: LookBody, slot: LookSlot, layer: number = LAYER.jacket): readonly string[] {
  const seen = new Map<string, number>()
  return lookOptions(body, slot, layer).map((o, i) => {
    const name = slot === 'skin' ? (i < LOOK_PALETTE.skin.length ? `tone ${i + 1}` : o.name.toUpperCase())
      : (slot === 'hairColour' || slot === 'highlightColour') && i < DYE_FROM ? NATURAL_HAIR_NAMES[i]
        : o.hex !== null && o.name.startsWith('#') ? shopWord(slot, i, layer) ?? colourWords(o.hex) : o.name
    const n = (seen.get(name) ?? 0) + 1
    seen.set(name, n)
    return n === 1 ? name : `${name} ${n}`
  })
}

// --- What was chosen, in words -----------------------------------------------------------------------------------------

/** One thing a section's rows say of a look, and the row that says it. */
type Phrase = readonly [slot: LookSlot, words: string]

const lowerFirst = (s: string): string => `${s[0].toLowerCase()}${s.slice(1)}`
const zoneOf = (slot: string) => TATTOO_ZONES.find((z) => z.slot === slot)

/**
 * What `section`'s rows say of `look`, the most telling first and only what is worn: "long", "copper hair", "wide streaks
 * in teal". What something else covers (look.ts lookCover: hair under a hijab) is left out, unless `covered` asks for it.
 */
function phrases(look: Look, section: string, covered = false): Phrase[] {
  const body = look.body as LookBody
  // In a sentence a second dark grey is a dark grey: the number is for telling two swatches of a row apart.
  const say = (slot: LookSlot): string => {
    const name = optionNames(body, slot, look.layer)[look[slot]]
    return slot === 'skin' ? name : name.replace(/ \d+$/, '')
  }
  const out: Phrase[] = []
  const add = (slot: LookSlot, words: string) => { out.push([slot, words]) }
  switch (section) {
    case 'skin':
      add('skin', say('skin'))
      add('undertone', `${say('undertone')} undertone`)
      break
    case 'hair': {
      if (look.headwear !== HEADWEAR.none) add('headwear', `${say('headwearColour')} ${say('headwear')}`)
      if (!covered && lookCover(look, 'hairStyle') !== null) break
      add('hairStyle', say('hairStyle'))
      if (HAIR_STYLES[look.hairStyle].pieces.length > 0) {
        add('hairColour', say('hairColour'))
        if (look.highlight !== HIGHLIGHT.none) add('highlight', `${say('highlight')} in ${say('highlightColour')}`)
        if (look.curl !== 0) add('curl', `curl ${say('curl')}`)
      }
      break
    }
    case 'face': {
      const shape = faceShapeNameOf(look)
      add('brow', shape ? `${shape.name} shape` : 'your own shape')
      if (look.iris === 0 && look.irisLeft === 0) add('iris', 'eyes as hashed')
      else if (look.irisLeft === 0 || look.irisLeft === look.iris) add('iris', `${say('iris')} eyes`)
      else {
        add('iris', `right eye ${say('iris')}`)
        add('irisLeft', `left eye ${say('irisLeft')}`)
      }
      break
    }
    case 'makeup': {
      const finish = look.lipFinish === LIP_FINISH.satin ? '' : look.lipFinish === LIP_FINISH.gloss ? 'glossy ' : `${say('lipFinish')} `
      if (look.lipColour !== 0 || finish) add('lipColour', `${finish}${look.lipColour === 0 ? '' : `${say('lipColour')} `}lips`)
      if (look.eyeMakeup !== 0) add('eyeMakeup', `${say('eyeMakeup')} in ${say('eyeShade')}`)
      if (look.blush !== 0) add('blush', `${say('blush')} blush`)
      break
    }
    case 'build':
      add('body', say('body'))
      add('height', say('height'))
      break
    case 'clothes': {
      if (look.layer === LAYER.shirt) add('shirt', `${say('shirt')} shirt sleeves`)
      // The smart casual body's jacket is a blazer, as its row is called.
      else add('top', `${say('top')} ${garmentOf(look)?.name ?? (body === 1 && look.layer === LAYER.jacket ? 'blazer' : say('layer'))}`)
      const lower = lowerGarmentOf(look)?.name ?? (look.body === 3 ? `${say('bottomCut')} skirt` : look.bottomCut === TROUSER_CUT.culottes ? 'culottes' : `${say('bottomCut')} trousers`)
      add('bottomCut', lower)
      const shoe = say('footwear')
      add('footwear', /(boot|sneaker|loafer|flat|wingtip)$/.test(shoe) ? `${shoe}s` : `${shoe} shoes`)
      if (look.body === 0 && look.tie !== 0) add('tie', look.tieStyle === TIE_STYLE.plain ? 'tie' : look.tieStyle === TIE_STYLE.tieBar ? 'tie with a tie bar' : `${say('tieStyle')} tie`)
      if (look.scarf !== 0) add('scarf', `${say('scarf')} scarf`)
      break
    }
    case 'accessories': {
      if (look.eyewear !== 0) add('eyewear', `${say('frames')} glasses`)
      if (look.hearing !== 0) add('hearing', say('hearing'))
      if (look.earStuds !== EAR_STUDS.none) add('earStuds', look.earStuds === EAR_STUDS.both ? `${say('studMetal')} ear studs` : `${say('studMetal')} stud in the ${say('earStuds')} ear`)
      if (look.noseStud !== NOSE_STUD.none) add('noseStud', `${say('studMetal')} nose stud`)
      if (look.headphones !== 0) add('headphones', /buds$/.test(say('headphones')) ? say('headphones') : `${say('headphones')} headphones`)
      if (look.watch !== 0) add('watch', /watch$/.test(say('watch')) ? say('watch') : `${say('watch')} watch`)
      if (look.bag !== 0) add('bag', look.bagStyle === 0 ? 'briefcase' : 'bag')
      if (look.umbrella !== 0) add('umbrella', `${say('umbrella')} umbrella`)
      else if (look.cup !== 0) add('cup', 'cup')
      break
    }
    case 'tattoos':
      for (const slot of lookSection('tattoos')?.slots ?? []) {
        const zone = zoneOf(slot)
        if (zone && look[slot] !== 0) add(slot, `${say(slot)} on the ${lowerFirst(zone.label)}`)
      }
      break
  }
  return out
}

/** What is chosen in a closed section, in a few words: the first two things its rows say, or "none". */
export const sectionHint = (look: Look, section: string): string => phrases(look, section).slice(0, 2).map(([, words]) => words).join(', ') || 'none'

/** How many things a shuffle's line names before it only counts them. */
const NAMED = 4
/**
 * What a shuffle did, said beside its button: "Hair shuffled: long, copper, wide streaks in teal." Only the rows a
 * shuffle moves are named (never the headwear or the hearing devices it left alone), and hair drawn under a hijab, a
 * turban or a head wrap says that it is.
 */
export function shuffleWords(look: Look, section: string): string {
  const over = section === 'hair' ? coverWords(look, 'hairStyle') : null
  const moved = phrases(look, section, true).filter(([slot]) => !LOOK_SHUFFLE_KEEPS.has(slot))
    .map(([slot, words]) => ((LOOK_FACE_SLIDERS as readonly string[]).includes(slot) ? 'new features' : words))
  const more = moved.length - NAMED
  const words = moved.length === 0 ? 'none this time' : more > 0 ? `${moved.slice(0, NAMED).join(', ')} and ${more} more` : moved.join(', ')
  return `${section[0].toUpperCase()}${section.slice(1)} shuffled: ${words}.${over === null ? '' : ` ${over}`}`
}

// --- What a step is called ------------------------------------------------------------------------------------------------

/** What one choice under `row` is called after "Undo: ": the row's own name, or the named row's ("build", "face shape"). */
export function stepWords(row: string, look: Look): string {
  switch (row) {
    case 'build': case 'garment': return row
    case 'face-shape': return 'face shape'
    case 'lowerGarment': return look.body === 3 ? 'skirt' : 'trousers'
    case 'tattooInk': return 'tattoo ink'
  }
  const label = lowerFirst(slotLabel(row as LookSlot, look.body as LookBody, look.layer))
  return zoneOf(row) ? `${label} tattoo` : label
}

/** What wearing a whole look is called after "Undo: ": a preset by its name, the seed's own look the reset, anything else a whole look. */
export function wholeLookWords(next: Look, seed: number): string {
  const preset = LOOK_PRESETS.find((p) => sameLook(p.look, next))
  return preset ? `${preset.name} preset` : sameLook(next, lookFromSeed(seed)) ? 'reset' : 'whole look'
}
