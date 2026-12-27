// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It pins the character customizer's wiring (Phase 9.1): the crowd carries three words per
 * agent in page-only storage attributes (crowd.look: the body, the pieces, the colour slots, the age and the undertone;
 * crowd.figure, a pair: the eight body sliders, then the seven face sliders and the hair style) that every body
 * material reads in both passes, whose bits stand in for the hashed pieces, figure, face and colours, and whose body
 * bits the page's cull reads for the mesh to draw; the engine writes the words the way it writes the dissolve amounts
 * and reads them back (setLook, lookOf); the
 * host keeps the player's look under a key of its own, validated on the way in, and wears it on the player's body from
 * the start; the card is reachable from Sloane's chip and touches nothing but the wardrobe model; and nothing of it
 * crosses to the physics realm.
 * What breaks if it is removed? A later edit could bind the word in a simulation pass, write it past the agent's slot,
 * drop the shadow pass's varyings (a shadow dressed differently), or keep a look the wardrobe refuses.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import type { InstancedMesh, MeshStandardNodeMaterial } from 'three/webgpu'
import { HAIR_TEXTURE_BITS, LAYER, LEGACY_LOOK_SLOTS, LEGWEAR, LEGWEAR_VEIL, LOOK_FIELD, LOOK_NONE, LOOK_PRESETS, LOOK_V2_SLOTS, LOOK_V3_SLOTS, LOOK_V4_SLOTS, LOOK_WORDS, TROUSER_CUT, WARDROBE, lookFromSeed, lookSlotActive, packFace, packFigure, packLook, upgradeFaceLook, upgradeFigureLook, upgradeLegacyLook, validateLook, withLookSlot, type Look, type LookSlot } from '../03_Spawn_Agents/look.ts'
import { faceHair, faceScar, faceSkin } from '../03_Spawn_Agents/crowdFace.ts'
import { tattoo, tattooZones } from '../03_Spawn_Agents/crowdTattoo.ts'
import { TATTOO_BY_FAMILY, TATTOO_FAMILIES, TATTOO_FRAMES, TATTOO_LEG_ZONES, TATTOO_SLEEVE, TATTOO_ZONES } from '../03_Spawn_Agents/tattoo.ts'
import { LOOK_KEY, clearLook, loadLook, saveLook } from '../05_Observe_Environment/lookStore.ts'
import { PROFILE_KEY, type ProfileStore } from '../05_Observe_Environment/profile.ts'

// Vite's `?raw` import, for Node (crowdCompute.test.ts's hook): crowd.ts imports the crowd's WGSL that way.
registerHooks({
  load(url, context, nextLoad) {
    if (!url.endsWith('.wgsl?raw')) return nextLoad(url, context)
    const text = readFileSync(fileURLToPath(url.slice(0, -'?raw'.length)), 'utf8')
    return { format: 'module', source: `export default ${JSON.stringify(text)}`, shortCircuit: true }
  },
})
const { CrowdView, FIGURE_QUADS } = await import('../03_Spawn_Agents/crowd.ts')
const { PASS_BINDINGS, SIM_PASSES } = await import('../03_Spawn_Agents/crowdCompute.ts')

const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), 'utf8')
const between = (src: string, from: string, to: string): string => {
  const a = src.indexOf(from)
  assert.ok(a >= 0, `missing ${from}`)
  const b = src.indexOf(to, a)
  assert.ok(b > a, `missing ${to} after ${from}`)
  return src.slice(a, b)
}
const before = (s: string, first: string, second: string, why: string) => {
  const a = s.indexOf(first), b = s.indexOf(second)
  assert.ok(a >= 0, `missing ${first}`)
  assert.ok(b >= 0, `missing ${second}`)
  assert.ok(a < b, why)
}

type N = { getChildren?: () => Iterable<unknown>; name?: unknown; varying?: unknown }
const materialOf = (mesh: InstancedMesh): MeshStandardNodeMaterial => mesh.material as MeshStandardNodeMaterial
/** Every node `root` reads from, itself included (ghost.test.ts's walk). */
const reach = (root: unknown): Set<N> => {
  const seen = new Set<N>()
  const visit = (n: unknown) => {
    if (!n || typeof n !== 'object' || seen.has(n as N)) return
    seen.add(n as N)
    for (const c of (n as N).getChildren?.() ?? []) visit(c)
  }
  visit(root)
  return seen
}

/** A Map-backed Web Storage, like profile.test.ts's. */
const mapStore = (): ProfileStore & { map: Map<string, string> } => {
  const map = new Map<string, string>()
  return { map, getItem: (k) => map.get(k) ?? null, setItem: (k, v) => { map.set(k, v) }, removeItem: (k) => { map.delete(k) } }
}

test('the crowd: a look word and four quads (the figure word, the face word, the wardrobe word, the rig slot word, then the genome\'s words 4 to 15) per agent in storage attributes named crowd.look and crowd.figure, zero (as hashed) at boot, read by every body material in both passes', () => {
  const view = new CrowdView(64)
  assert.equal(view.look.name, 'crowd.look')
  assert.equal(view.look.count, 64)
  assert.equal(view.look.itemSize, 1)
  assert.ok(view.look.array instanceof Uint32Array)
  assert.ok([...(view.look.array as Uint32Array)].every((w) => w === LOOK_NONE), 'everyone dressed by the hash at boot')
  assert.equal(view.figure.name, 'crowd.figure')
  assert.equal(FIGURE_QUADS, 4, 'sixty-four bytes a person')
  assert.equal(FIGURE_QUADS * 4, LOOK_WORDS, 'the genome\'s sixteen words but the look word, with the rig slot word in its place')
  assert.equal(view.figure.count, 64 * FIGURE_QUADS)
  assert.equal(view.figure.itemSize, 4, 'the figure, face and wardrobe words, the rig slot word and the genome\'s later words, one buffer (the vertex stage binds seven of WebGPU\'s eight)')
  assert.ok(view.figure.array instanceof Uint32Array)
  assert.equal(view.figure.array.length, 1024)
  assert.ok([...(view.figure.array as Uint32Array)].every((w) => w === 0), 'every figure, face and wardrobe the hash\'s until a look is worn')
  assert.equal(view.meshes.length, 8)
  for (const mesh of view.meshes) {
    const m = materialOf(mesh)
    // The pose is a Fn, built at compile time (the storage read inside it is pinned below by text); the colour graph is
    // built now and reads the word through the two varyings the pose writes, in both passes.
    assert.ok(m.positionNode && m.castShadowPositionNode, `${mesh.name}: posed for the eye and the shadow`)
    const varyings = [...reach(m.colorNode)].filter((n) => n.varying === true).map((n) => n.name)
    assert.ok(varyings.includes('vAgentLookLo') && varyings.includes('vAgentLookHi'), `${mesh.name}: the colour reads the word's halves (${varyings.join(', ')})`)
    assert.ok(varyings.includes('vAgentWardrobe'), `${mesh.name}: and the wardrobe word the pose resolved`)
    const genomeVarying = [...reach(m.colorNode)].find((n) => (n as { isVaryingNode?: boolean }).isVaryingNode === true && n.name === 'vAgentGenome') as { interpolationType?: string } | undefined
    assert.ok(genomeVarying, `${mesh.name}: the genome's words 4 to 7 ride a varying of their own`)
    assert.equal(genomeVarying!.interpolationType, 'flat', `${mesh.name}: flat (plain @interpolate(flat), not three's "either" sampling)`)
    const slotVarying = [...reach(m.colorNode)].find((n) => (n as { isVaryingNode?: boolean }).isVaryingNode === true && n.name === 'vAgentSlot') as { interpolationType?: string } | undefined
    assert.ok(slotVarying, `${mesh.name}: the slot rides its own varying`)
    assert.equal(slotVarying!.interpolationType, 'flat', `${mesh.name}: flat, so a band between two rings is one slot`)
  }
})

test('crowd.ts: the words override the hashed mask, figure, face and wardrobe in posed(), the look word rides two varyings and the wardrobe word a third to the fragment, which picks each colour slot, the age, the undertone and the garments\' dyes from them', () => {
  const crowd = read('../03_Spawn_Agents/crowd.ts')
  assert.match(crowd, /look: storage\(view\.look, 'uint', agentCount\)\.toReadOnly\(\)/)
  assert.match(crowd, /figure: storage\(view\.figure, 'uvec4', agentCount \* FIGURE_QUADS\)\.toReadOnly\(\)/)
  const posed = between(crowd, 'const posed = (eye: boolean) =>', 'm.positionNode = posed(true)')
  assert.match(posed, /const word = b\.look\.element\(agentIndex\)/)
  assert.match(posed, /const quad = b\.figure\.element\(agentIndex\.mul\(uint\(FIGURE_QUADS\)\)\)\n\s*const figure = quad\.x\n\s*const faceWord = quad\.y\n\s*const wardrobeWord = quad\.z/, 'the person\'s first quad')
  assert.match(posed, /const custom = word\.bitAnd\(uint\(1\)\)\.equal\(uint\(1\)\)/)
  assert.match(posed, /const mask = select\(custom, float\(word\.shiftRight\(uint\(2\)\)\.bitAnd\(uint\(46\)\)\)\.add\(ownGrooms\), hashedMask\.add\(hashedHead\)\)\.add\(features\)\.add\(wardrobePieces\)/, 'the pieces where bodyVertex tests them: the look word\'s four, the hair from the style, the face for the eye, the coat and the scarf from the wardrobe word')
  assert.match(posed, /const wardrobe = select\(custom, wardrobeWord, hashedWardrobe\)/, 'the wardrobe word worn: the look\'s or the hash\'s')
  assert.match(posed, /vWardrobe\.assign\(float\(wardrobe\.bitAnd\(uint\(0xff\)\)\.bitOr\(select\(custom, texture, uint\(0\)\)\.shiftLeft\(uint\(8\)\)\)\.bitOr\(headwear\.shiftLeft\(uint\(8 \+ HAIR_TEXTURE_BITS\)\)\)\n\s*\.bitOr\(select\(custom\.and\(wears\('bob'\)\)\.and\(wears\('longHair'\)\), uint\(1 << LAYERED_BIT\), uint\(0\)\)\)\)\)/, 'to the fragment stage, its low byte, the hair\'s paint, the headwear and whether a bob lies over long hair')
  assert.match(crowd, /^const LAYERED_BIT = 8 \+ HAIR_TEXTURE_BITS \+ 3$/m, 'over the headwear\'s three bits')
  assert.ok(8 + HAIR_TEXTURE_BITS + 3 < 24 && WARDROBE.headwear.length <= 8, 'whole numbers a float holds')
  // The style's five bits and the headwear: the skin word (the person's second quad) holds the high bits and the headwear.
  assert.match(posed, /const genomeQuad = b\.figure\.element\(agentIndex\.mul\(uint\(FIGURE_QUADS\)\)\.add\(uint\(1\)\)\)\n\s*const skinWord = genomeQuad\.x/)
  // The cut (word 5, the genome quad's second lane) drops the tie under a tieless outer layer, as lookMask does.
  assert.match(posed, /const cutNow = select\(custom, genomeQuad\.y\.shiftRight\(uint\(LOOK_FIELD\.cut\[1\]\)\)/)
  assert.match(posed, /\.bitOr\(skinWord\.shiftRight\(uint\(LOOK_FIELD_HIGH\.hairStyle!\[1\]\)\)\.bitAnd\(uint\(3\)\)\.shiftLeft\(uint\(3\)\)\)/)
  assert.match(posed, /const headwear = select\(custom, skinWord\.shiftRight\(uint\(LOOK_FIELD\.headwear\[1\]\)\)\.bitAnd\(uint\(7\)\), hashedHeadwear\)/)
  assert.match(posed, /const wears = \(piece: keyof typeof HAIR_PIECE_STYLES\) => uint\(HAIR_PIECE_STYLES\[piece\]\)\.shiftRight\(style\)\.bitAnd\(uint\(1\)\)\.equal\(uint\(1\)\)/, 'each piece from its set of styles')
  assert.match(posed, /const features = eye \? 1 << LOOK_PIECE_BIT\.face : 0/, 'the shadow map does without the features')
  assert.match(posed, /const style = faceWord\.shiftRight\(uint\(LOOK_FIELD\.hairStyle\[1\]\)\)\.bitAnd\(uint\(7\)\)/)
  assert.match(posed, /return float\(\(w === 0 \? word : w === 1 \? figure : faceWord\)\.shiftRight\(uint\(shift\)\)\.bitAnd\(uint\(\(1 << width\) - 1\)\)\)/, 'each slot from the word look.ts names')
  assert.match(posed, /const height = select\(custom, stepOf\('height'\), hashedHeight\)\.mul\(STATURE_STEP\)\.add\(WARDROBE\.stature\.min\)\.div\(HEIGHT_BASE\)/)
  assert.match(posed, /const stance = vec4\(height, mask, h\(8\), float\(quad\.w\)\)/, 'the fourth figure word is the rig slot word, in stance.w')
  assert.match(posed, /const rigBase = select\(quad\.w\.greaterThan\(uint\(0\)\), quad\.w\.sub\(uint\(1\)\), uint\(0\)\)\.mul\(uint\(RIG_WEAR\.shapes \* 2\)\)/, 'slot + 1 to the slot\'s first pose')
  assert.match(posed, /const rigA = rigAt\(rig\.x\), rigB = rigAt\(skin\.x\)/, 'each bone\'s shape')
  // A worn body writes no motion of its own: its previous position is its position, not the twin's walk.
  assert.match(posed, /positionPrevious\.assign\(select\(quad\.w\.greaterThan\(uint\(0\)\), placed, placed\.sub\(vec3\(motion\.x, 0, motion\.y\)\.mul\(this\.frameSeconds\)\)\)\)/, 'a rig wearer is sharp')
  assert.match(posed, /const morphA = vec4\(slider\('mass'\), slider\('muscle'\), slider\('shoulders'\), slider\('hips'\)\)/)
  assert.match(posed, /const morphB = vec4\(slider\('legs'\), slider\('posture'\), slider\('head'\), lowerCode\)/, 'morphB.w: the lower cut, 16 more under a coat (crowdBody.ts bodyGarment)')
  assert.match(posed, /faceA\.assign\(vec4\(faceStep\('brow'\), faceStep\('jaw'\), faceStep\('chin'\), faceStep\('cheek'\)\)\)/)
  assert.match(posed, /faceB\.assign\(vec4\(faceStep\('nose'\), faceStep\('eyes'\), faceStep\('lips'\), carried\)\)/, 'faceB.w: what the person carries and stands on, the umbrella, the headphones and the heel (crowdBody.ts bodyVertex)')
  assert.match(posed, /const faceB = vec4\(0, 0, 0, carried\)\.toVar\(\)/, 'off the head too: the umbrella is skinned to the hand and the chest')
  assert.match(posed, /const carried = near\n/, 'the far body carries neither')
  before(posed, "vLookLo.assign(float(word.bitAnd(uint(0xffff))))", 'if (!eye) return body', 'the shadow pass writes the low half too')
  before(posed, "vLookHi.assign(float(word.shiftRight(uint(16))))", 'if (!eye) return body', 'and the high half')
  const fragment = between(crowd, 'm.castShadowPositionNode = posed(false)', 'applyCodeDissolve(m, vDissolve, feet, PEOPLE_DISSOLVE_INK)')
  assert.match(fragment, /const word = uint\(vLookHi\.add\(0\.5\)\)\.shiftLeft\(uint\(16\)\)\.bitOr\(uint\(vLookLo\.add\(0\.5\)\)\)/, 'the word whole again')
  assert.match(fragment, /const field = \(s: LookSlot\): U1 => word\.shiftRight\(uint\(LOOK_FIELD\[s\]\[1\]\)\)\.bitAnd\(uint\(\(1 << LOOK_FIELD\[s\]\[2\]\) - 1\)\)/, 'each slot from look.ts\'s layout (its shift and width; every colour slot is in the look word)')
  for (const slot of ['skin', 'hairColour', 'top', 'bottom', 'shirt', 'shoes', 'age', 'undertone']) assert.ok(fragment.includes(`field('${slot}')`), `${slot} is read`)
  for (const line of [
    'const pickedSkin = select(custom, ownSkin, skin)', 'const pickedHair = select(custom, ownHair, hair)',
    'const toned = pickedSkin.mul(tint)', 'const greyed = mix(pickedHair, grey, smoothstep(0.5, 1, age)).toVar()',
    'const wornHair = hairPaint(headHair, wornSkin, hairTexture, curl, rig, slot, near).toVar()',
    'const skin = pick(PALETTE.monk, h(1))', 'const ownSkin = colour(PALETTE.skin, select(skinAt.lessThan(lastSkin), skinAt, lastSkin))',
    'const skinAt = field(\'skin\').bitOr(gene(LOOK_FIELD_HIGH.skin!).shiftLeft(uint(LOOK_FIELD.skin[2])))',
    'top = select(custom, ownTop, top)', 'bottom = select(custom, ownBottom, bottom)',
    'shirt = select(custom, ownShirt, shirt)', 'shoes = select(custom, ownShoes, shoes)',
  ]) assert.ok(fragment.includes(line), line)
  assert.match(fragment, /const wornSkin = mix\(marked, vec3\(dot\(marked, vec3\(0\.2126, 0\.7152, 0\.0722\)\)\), age\.mul\(0\.25\)\)/, 'the age fades the marked skin a quarter of the way to its grey')
  // The genome's second quad reaches the fragment as one flat varying, read only under a worn look; the skin word's
  // vitiligo and freckles mark the toned skin (the hash's for everyone else).
  assert.match(fragment, /const genome = varying\(b\.figure\.element\(b\.lists\.element\(instanceIndex\.add\(uint\(listBase\)\)\)\.mul\(uint\(FIGURE_QUADS\)\)\.add\(uint\(1\)\)\), 'vAgentGenome'\)\.setInterpolation\('flat'\)/)
  assert.match(fragment, /const vitiligo = select\(custom, gene\(LOOK_FIELD\.vitiligo\), /)
  assert.match(fragment, /const freckles = select\(custom, gene\(LOOK_FIELD\.freckles\), /)
  assert.match(fragment, /const marked = skinMarks\(toned, vitiligo, freckles, rig, /)
  assert.match(crowd, /monk: hex\(\[[^\]]+\]\),\n/, 'the Monk tones follow the older ones in the table (PALETTE order)')
  assert.ok(crowd.indexOf('  monk: hex(') === crowd.indexOf('  skin: hex(') + crowd.slice(crowd.indexOf('  skin: hex(')).indexOf('\n') + 1, 'monk is the very next palette after skin')
  assert.match(fragment, /const outfit = WARDROBE\.outfits\[variant\]/, 'this body\'s cloths, from the same catalogue')
  // The tie, the bag and the hose stay hashed (the words have no room for them); the iris is the hash's until the look names one (word 9, below).
  assert.match(fragment, /const tieCloth = variant === 0 \? pick\(PALETTE\.ties, h\(5\)\) : shirt/)
  assert.match(fragment, /let accent: V3 = tieCloth\n/, 'the tie in its hashed cloth, its style painted over it')
  assert.match(fragment, /pick\(PALETTE\.bags, h\(12\)\)/)
  assert.ok(fragment.includes('const hose = mix(inked ? inked.xyz : wornSkin, vec3(0.08, 0.07, 0.07), veil)'), 'the hose, the sock and a flat\'s glimpse of either: the skin (inked where it shows) under one veil')
  assert.ok(fragment.includes('const veil = select(legCover.equal(uint(LEGWEAR.hashed)), step(0.55, h(11)), '), 'legs as hashed: one link, as before')
  assert.match(fragment, /const legwear = variant === 3 \? hose : bottom/)
  assert.match(fragment, /const hashedIris = pick\(PALETTE\.iris, h\(LOOK_HASHED_COLOUR\.iris\)\)/)
  assert.match(fragment, /const slots: V3\[\] = \[worn, shirt, select\(turtleNeck, knitShirt, select\(watchHere, watchColour, select\(armHere, limbColour, skinShown\)\)\), hairShown, bottomShown, shoes, accent, prop, select\(booted, bootColour, select\(legHere, limbColour, legwear\)\), frame, white, iris, lip, scarf, fabric, device\]/, 'every slot, the bottom in its weave and its cut\'s lines, a watch over the wrist, a prosthetic over the hand or the bare shin and a boot over both, the headwear\'s cloth and the devices last')
  // The accessory word (word 6, the genome quad's third lane): posed() reads three of its fields alone, the umbrella,
  // the headphones and the heel, the meshes it shows; the fragment decodes the rest as lookFromSeed draws it, from the
  // colours' chain.
  assert.equal(posed.match(/genomeQuad\.z/g)?.length, 1, 'the vertex stage reads the accessory word once')
  assert.deepEqual(posed.match(/accessoryWord\.shiftRight\(uint\(LOOK_FIELD\.\w+\[1\]\)\)/g), ['accessoryWord.shiftRight(uint(LOOK_FIELD.umbrella[1]))', 'accessoryWord.shiftRight(uint(LOOK_FIELD.headphones[1]))', 'accessoryWord.shiftRight(uint(LOOK_FIELD.heel[1]))'], 'and only the umbrella, the headphones and the heel from it')
  // Each decode whole, thresholds and pick included: a wrong odds name, a pick over the wrong length or a street that
  // wears the shop's own lines would draw a crowd lookFromSeed does not.
  for (const decode of [
    'const footwear = select(custom, gene(LOOK_FIELD.footwear), select(h(LOOK_HASHED_COLOUR.footwear).greaterThanEqual(LOOK_ODDS.footwear), streetFootwear, uint(0))).toVar()',
    'const frames = near ? select(custom, gene(LOOK_FIELD.frames), select(h(LOOK_HASHED_COLOUR.frames).greaterThanEqual(LOOK_ODDS.frames), uint(h(LOOK_HASHED_COLOUR.framesPick).mul(WARDROBE.frames.length - 1 - 0.001)).add(uint(1)), uint(0))).toVar()',
    'const watchLink = near ? h(LOOK_HASHED_COLOUR.watch) : float(0)',
    'const watch = near ? select(custom, gene(LOOK_FIELD.watch), select(watchLink.greaterThanEqual(LOOK_ODDS.watchSmart), uint(WATCH.smartwatch),\n      select(watchLink.greaterThanEqual(LOOK_ODDS.watchLeather), uint(WATCH.leather), select(watchLink.greaterThanEqual(LOOK_ODDS.watchSteel), uint(WATCH.steel), uint(WATCH.none))))).toVar()',
    'const pinLink = near ? h(LOOK_HASHED_COLOUR.lapelPin) : float(0)',
    'const lapelPin = near ? select(custom, gene(LOOK_FIELD.lapelPin), select(pinLink.greaterThanEqual(LOOK_ODDS.pinFlower), uint(LAPEL_PIN.flower),\n      select(pinLink.greaterThanEqual(LOOK_ODDS.pinBar), uint(LAPEL_PIN.bar), uint(LAPEL_PIN.none)))).toVar()',
    'const shoeFinish = near ? select(custom, gene(LOOK_FIELD.shoeFinish), select(h(LOOK_HASHED_COLOUR.shoeFinish).greaterThanEqual(LOOK_ODDS.shoeFinish),\n      uint(SHOE_FINISH_STREET_PACKED[variant]).shiftRight(uint(h(LOOK_HASHED_COLOUR.shoeFinishPick).mul(4 - 0.001)).mul(uint(4))).bitAnd(uint(15)), uint(0))).toVar()',
    'const tieStyle = near && variant === 0 ? select(custom, gene(LOOK_FIELD.tieStyle), select(h(LOOK_HASHED_COLOUR.tieStyle).greaterThanEqual(LOOK_ODDS.tieStyle),\n      uint(h(LOOK_HASHED_COLOUR.tieStylePick).mul(WARDROBE.tieStyle.length - 1 - 0.001)).add(uint(1)), uint(0))).toVar()',
    'const bagStyle = near ? select(custom, gene(LOOK_FIELD.bagStyle), select(h(LOOK_HASHED_COLOUR.bagStyle).greaterThanEqual(LOOK_ODDS.bagStyle),\n      uint(BAG_STREET_PACKED).shiftRight(uint(h(LOOK_HASHED_COLOUR.bagStylePick).mul(8 - 0.001)).mul(uint(4))).bitAnd(uint(15)), uint(0))).toVar()',
  ]) assert.ok(fragment.includes(decode), decode)
  // Only the suit has a tie (humanoid.ts tieTube): the other bodies read no style and pay for no tie paint.
  assert.ok(fragment.includes('if (near && variant === 0) {\n      const tieIs = '), 'the tie\'s paint is the near suit\'s alone')
  const decodes = between(fragment, 'const watchLink = ', '// A boot\'s shaft')
  assert.ok(!decodes.includes('WATCH.tourbillon') && !decodes.includes('LAPEL_PIN.rank'), 'the street never draws the tourbillon or the rank pin: the shop sells them')
  assert.match(fragment, /const streetFootwear = uint\(FOOTWEAR_STREET_PACKED\[variant\]\)\.shiftRight\(uint\(h\(LOOK_HASHED_COLOUR\.footwearPick\)\.mul\(8 - 0\.001\)\)\.mul\(uint\(4\)\)\)\.bitAnd\(uint\(15\)\)/, 'one of the body\'s eight street styles')
  // The shoe's style is painted over its colour, the shaft of a boot over the bare leg, the pin over the jacket's cloth
  // (one of the cut's marks, so the weave keeps off it), the watch over the left hand; frame 0 is the old black.
  assert.match(fragment, /shoes = footwearPaint\(finishedShoe, footwear, hose, footprint, near\)/, 'the shoe\'s style over its colour in its finish')
  assert.ok(fragment.includes('const finishedShoe = near ? shoeCloth.mul(byShoeFinish(SHOE_FINISH_SHADE)).toVar() as unknown as V3 : shoeCloth'), 'the far body\'s shoe as before')
  assert.ok(fragment.includes('const prop = select(rig.z.greaterThan(PIECE.CUP - 0.5), vec3(0.93, 0.92, 0.9), bag)'), 'a cup keeps its white; the bag takes its style')
  assert.ok(fragment.includes("roughOf[SLOT.PROP] = select(rig.z.greaterThan(PIECE.CUP - 0.5), float(rough[SLOT.PROP]), bagRough)"), 'the bag\'s sheen, the cup\'s as before')
  assert.match(fragment, /select\(pinHere, pinColour, stitched\)\)\)\)\)\)\)/, 'the pin innermost in the jacket')
  assert.match(fragment, /const cutMarks = [^\n]*\.or\(pinHere\)/, 'the pin is one of the cut\'s marks')
  assert.match(fragment, /watchHere = watch\.notEqual\(uint\(WATCH\.none\)\)\.and\(slotIs\(SLOT\.SKIN\)\)\.and\(boneIs\(BONE\.HAND_R\)\)/, 'the watch on the person\'s own left wrist')
  assert.ok(fragment.includes('watchColour = select(face, select(dial, dialColour, caseColour), strap)'), 'the watch in its own colours, not the skin\'s')
  assert.ok(fragment.includes('const limbShown = near ? limbHere.and(watchHere.not()) : limbHere'), 'a watch over a prosthetic hand keeps the skin slot\'s sheen')
  assert.ok(fragment.includes('const chrome = limbShown.and(fin(2))') && fragment.includes('select(limbShown.and(fin(1)), float(0.4), '), 'the finish where the limb shows')
  assert.ok(fragment.includes('pinHere = front.and(inV.not()).and(rest.x.sub(centre).greaterThan(0)).and(shape)'), 'the pin on the wearer\'s left, off the V, in its shape alone')
  assert.ok(fragment.includes('const pinAt = select(lapelWidth.greaterThan(0.02), vec2(side.sub(half.max(0).add(half).add(lapelWidth).mul(0.5)), rest.y.sub(1.42)), vec2(rest.x.sub(0.075), rest.y.sub(1.42)))'), 'halfway across the lapel, from the centre line where the V closes above the pin')
  // Option 0 is as before. The plain shoe sets no feature bit, so only a boot style's shaft paints the leg and a boot
  // alone takes a prosthetic shin out of its finish; black and the browline's brow fall through to the old black, and
  // only the browline steels its lower rim; the far body keeps the one black.
  assert.ok(fragment.includes('const footwearHas = (set: number) => uint(set).shiftRight(footwear).bitAnd(uint(1)).equal(uint(1))'), 'a feature is the style\'s bit in its set')
  assert.ok(fragment.includes('const booted = footwearHas(FOOTWEAR_FEATURES.shaft).and(onLegBone).and(positionGeometry.y.lessThan(bootTop)).and(slotIs(SLOT.LEGWEAR).or(ankle))'), 'only a boot style paints the leg, and only where it is bare')
  assert.ok(fragment.includes('limb(PROSTHETIC.rightLeg, PROSTHETIC.bothLegs)))).and(booted.not())'), 'a boot\'s shaft over a prosthetic shin')
  assert.ok(fragment.includes('[FRAMES.tortoiseshell, FRAMES.steel, FRAMES.goldTone, FRAMES.navy, FRAMES.burgundy, FRAMES.clear].reduceRight('), 'black and the browline\'s brow fall through')
  assert.ok(fragment.includes('others), vec3(0.05, 0.05, 0.055) as V3)'), 'frame 0 is the old black')
  assert.ok(fragment.includes('const frame = near ? select(frames.equal(uint(FRAMES.browline)).and(rest.y.lessThan(1.681)), finishOf(FRAMES.steel), byFinish) : vec3(0.05, 0.05, 0.055)'), 'only the browline steels the lower rim')
  // The shoe's paint (a module function, outside the stage's slice): the plain shoe skips it, each feature is one test of
  // the style's bit, the apron's seam goes round the whole toe box, and what it paints is what it returns.
  const shoePaint = between(crowd, 'function footwearPaint(', 'function agentBuffers(')
  assert.ok(shoePaint.includes('If(style.notEqual(uint(FOOTWEAR.plain)), () => {'), 'the plain shoe comes back as it went in')
  assert.ok(shoePaint.includes('const has = (set: number) => uint(set).shiftRight(style).bitAnd(uint(1)).equal(uint(1))'), 'the same bit test as the boot\'s')
  for (const k of ['twoTone', 'sneaker', 'loafer', 'strap', 'cap', 'wing', 'laces', 'flat']) assert.ok(shoePaint.includes(`has(F.${k})`), `the ${k} feature is drawn`)
  assert.ok(shoePaint.includes('select(has(F.loafer), thin(apron.sub(1).abs().mul(0.026), 0.003), float(0))'), 'the apron round the toe as well as the instep, on the upper alone')
  assert.ok(shoePaint.includes('  return paint(clothIn, styleIn, hoseIn, footprintIn)\n}'), 'the painted shoe is what comes back')
  assert.match(fragment, /select\(booted, bootColour, select\(inside, |select\(inside, woven\.mul\(0\.3\), select\(booted, bootColour, select\(legHere, limbColour, ankleCloth\)\)\)/, 'a boot below the shorter trousers')
  assert.match(fragment, /const faced = select\(lapel\.or\(collar\)\.or\(cuff\), select\(trimAt\.equal\(uint\(0\)\), woven, trimCloth\), woven\)/, 'the jacket or the coat in its weave, a matching trim too')
  assert.match(fragment, /const tailoredJacket = select\(inV\.or\(shirtCollar\), neckline, faced\)/, 'the shirt in the V and above the collar')
  assert.match(fragment, /const jacket = select\(vestArm\.or\(cropped\), shirt, select\(lining, /, 'the cut\'s marks over the jacket')
  // The garments: the layer owns the top's dye, the trim is matching or a cloth, the jacket's lines are cut from the rest position.
  assert.match(fragment, /const wardrobe = uint\(vWardrobe\.add\(0\.5\)\)/)
  assert.match(fragment, /const coat = at\(PALETTE\.coats, select\(custom, field\('top'\), uint\(h\(3\)\.mul\(cloth\(outfit\.top\)\.length - 0\.001\)\)\)\)/, 'the coat\'s cloth from the top\'s index, or the top\'s link over the jacket palette\'s length')
  assert.match(fragment, /const topCloth = select\(layer\.equal\(uint\(LAYER\.coat\)\), coat, top\)/)
  assert.match(fragment, /const trimCloth = select\(trimAt\.equal\(uint\(0\)\), topCloth, at\(PALETTE\.trims, trimAt\.sub\(uint\(1\)\)\)\)/)
  assert.match(fragment, /const scarf = at\(PALETTE\.scarves, select\(scarfAt\.equal\(uint\(0\)\), uint\(0\), scarfAt\.sub\(uint\(1\)\)\)\)/)
  assert.match(fragment, /const rest = positionGeometry/, 'the garment lines are cut from the rest position')
  assert.match(fragment, /const worn = select\(raisedWaist, waistBand, select\(layer\.equal\(uint\(LAYER\.shirt\)\), shirt, jacket\)\)/, 'under shirt sleeves the whole slot is the shirt\'s, but where high-waisted trousers rise over it')
})

test('crowd.ts: the near body inks its skin (crowdTattoo.ts) from genome words 7 and 8, or the street\'s draw under its flag, before the facial hair, declared once with the shared values; the studio\'s inks are lit where the ink shows; a genome word the varying does not carry is refused', () => {
  const crowd = read('../03_Spawn_Agents/crowd.ts')
  const fragment = between(crowd, 'm.castShadowPositionNode = posed(false)', 'applyCodeDissolve(m, vDissolve, feet, PEOPLE_DISSOLVE_INK)')
  const inked = 'const inked = near ? (tattoo(wornSkin, positionGeometry, rig.x, inkSlot, select(custom, genome.w, uint(0x80000000)), word8, vSeed, footprint) as unknown as V4).toVar() as unknown as V4 : null'
  assert.ok(fragment.includes(inked), 'the near body\'s alone: the skin as worn, the rest point, the bone, the slot (the skin\'s under a rolled sleeve and on a bare or sheer leg), word 7 or the street flag, word 8, the seed, the pixel\'s width')
  // Word 8 is past the flat varying: a chosen look's is read from crowd.figure, the person's third quad's first word
  // (look.ts packGenome: quad 0 the old words, quad 1 words 4 to 7, quad 2 words 8 to 11); the street's is zero.
  assert.ok(fragment.includes('const word8 = select(custom, b.figure.element(uint(vSeed.add(0.5)).mul(uint(FIGURE_QUADS)).add(uint(2))).x, uint(0))'))
  assert.equal(FIGURE_QUADS, 4)
  assert.ok(fragment.includes('facialPaint(madeUp ? madeUp.xyz : wornSkin, greyed, facialHair, rig, slot, near)'), 'the beard paints over the ink and the makeup')
  before(fragment, inked, 'const madeUp = inked && plain ? (select(painted, faceSkin(inked.xyz, ', 'inked before the face is made up, over the ink')
  before(fragment, 'const madeUp = inked && plain ? (select(painted, faceSkin(inked.xyz, ', 'const skinShown = select(kippah, headCloth, facialPaint(madeUp ? madeUp.xyz : wornSkin', 'and made up before the skin is shown')
  assert.ok(fragment.includes('wornSkin, ...(plain ? [plain] : []), ...(inked && inkShown ? [inked, inkShown] : []), greyed, dye, highlight, headHair, wornHair, ...(near ? [word9, word10, faceWord] : []), ...(browCut ? [browCut] : []), ...(madeUp ? [madeUp] : []), skinShown,'), 'declared once with the shared values, or every branch calls it again (and where it shows, which both lit inks read)')
  // Where a chosen look's ink shows: on the skin, where nothing covers it, declared before the shared list.
  assert.ok(fragment.includes('const beardOver = facialHair.greaterThanEqual(uint(FACIAL_HAIR.fullBeard)).and(rest.y.greaterThan(1.548)).and(rest.z.greaterThan(-0.03))'), 'facialPaint\'s full beard\'s cover')
  assert.ok(fragment.includes('const inkShown = inked ? (select(custom.and(skinSlot.greaterThan(SLOT.SKIN - 0.5)).and(skinSlot.lessThan(SLOT.SKIN + 0.5)).and(turtleNeck.or(watchHere).or(armHere).or(beardOver).not()), inked.w,\n      select(custom.and(bareLeg), inked.w.mul(float(1).sub(veil)), float(0))) as unknown as F1).toVar() as unknown as F1 : null'), 'a chosen look\'s ink, on the skin (a bared forearm\'s too), where nothing covers it, and on a bare leg as far as the veil lets it')
  before(fragment, 'const inkShown = inked ?', 'const shared = [', 'declared with the colour')
  assert.match(crowd, /^type V4 = Node<'vec4'>$/m)
  // wornSkin itself stays bare: the lips and the skin-matched prosthetic read it, not the ink; the hose veils the ink.
  assert.ok(fragment.includes('const hose = mix(inked ? inked.xyz : wornSkin, ') && fragment.includes('const bareLip = wornSkin.mul(vec3(...LIP_BARE))') && fragment.includes('wornSkin.mul(0.96)'))
  // Words 4 to 7 alone ride the varying; a field of a later word cannot be read as word 7.
  assert.ok(fragment.includes('if (w < 4 || w > 7) throw new Error(`genome word ${w} is not in the fragment\'s flat varying (words 4 to 7)`)'))
  // The lit inks: after the sheen is set, before the wraps that dim and add to the emissive.
  const lit = between(fragment, 'if (inkShown) {', '\n    }\n')
  assert.ok(lit.includes('const inkNo = gene(LOOK_FIELD.tattooInk)'))
  assert.ok(!lit.includes('select(custom.and(slotIs(SLOT.SKIN))'), 'the inks read the declared cover, never a gate of their own')
  assert.ok(lit.includes('const gold = select(inkNo.equal(uint(TATTOO_INK.goldLeaf)), inkShown, float(0))'))
  assert.ok(lit.includes('m.roughnessNode = mix(m.roughnessNode as F1, float(0.32), gold)') && lit.includes('m.metalnessNode = mix(m.metalnessNode as F1, float(0.7), gold)'), 'gold leaf\'s sheen')
  assert.ok(lit.includes('m.emissiveNode = vec3(0.33, 0.57, 0.48).mul(select(inkNo.equal(uint(TATTOO_INK.luminescent)), inkShown, float(0))).mul(float(1).sub(vDissolve))'), 'luminescent\'s glow, gone with the body')
  before(fragment, 'm.metalnessNode = select(chrome, float(0.85), near ? select(onCase, float(0.8), float(0)) : float(0))', 'if (inkShown) {', 'after the sheen')
  before(fragment, 'if (inkShown) {', 'applyMatrixMode(m, ', 'before the rain mode dims the emissive')
  // Built: the near bodies' colour reaches the tattoo function, the far bodies' never does.
  const code = (tattoo as unknown as { code: string }).code
  const view = new CrowdView(16)
  for (const mesh of view.meshes) {
    const m = materialOf(mesh)
    const inks = (root: unknown) => [...reach(root)].some((n) => (n as { code?: unknown }).code === code)
    assert.equal(inks(m.colorNode), mesh.name.endsWith('lod0'), `${mesh.name}: the colour ${mesh.name.endsWith('lod0') ? 'inks' : 'has no ink'}`)
    // The dissolve gives every body an emissive; only the near one's carries the ink's glow.
    assert.equal(inks(m.emissiveNode), mesh.name.endsWith('lod0'), `${mesh.name}: the luminescent glow on the near body alone`)
  }
})

test('crowd.ts: the near body\'s face wears the look\'s marks, makeup and studs (crowdFace.ts) from genome words 9 and 10, over the ink and under the beard; its irises and its lips are the look\'s where it names them; both bodies\' hair takes the dye and the second colour, never the brows or the beard; a stud has its metal\'s sheen', () => {
  const crowd = read('../03_Spawn_Agents/crowd.ts')
  const fragment = between(crowd, 'm.castShadowPositionNode = posed(false)', 'applyCodeDissolve(m, vDissolve, feet, PEOPLE_DISSOLVE_INK)')
  // Words 9 and 10 are past the flat varying: the person's third quad's second and third words (quad 2 holds words 8 to
  // 11), the near body's alone, zero for anyone who wears no chosen look.
  assert.ok(fragment.includes('const faceWords = b.figure.element(uint(vSeed.add(0.5)).mul(uint(FIGURE_QUADS)).add(uint(2)))'))
  assert.ok(fragment.includes('const word9 = near ? select(custom, faceWords.y, uint(0)).toVar() as unknown as U1 : uint(0)'), 'the makeup word')
  assert.ok(fragment.includes('const word10 = near ? select(custom, faceWords.z, uint(0)).toVar() as unknown as U1 : uint(0)'), 'the marks word')
  for (const slot of ['iris', 'irisLeft', 'lipColour', 'lipFinish', 'eyeMakeup', 'eyeShade', 'blush', 'blushPlace'] as const) assert.equal(LOOK_FIELD[slot][0], 9, `${slot} is the makeup word's`)
  for (const slot of ['mole', 'scar', 'scarTone', 'birthmark', 'birthmarkTone', 'earStuds', 'noseStud', 'studMetal'] as const) assert.equal(LOOK_FIELD[slot][0], 10, `${slot} is the marks word's`)
  for (const slot of ['highlight', 'highlightColour'] as const) assert.equal(LOOK_FIELD[slot][0], 5, `${slot} rides the varying, so the far body reads it too`)
  // The face: the inked skin in, the pigments from the palette by the look's index, the eyes' slider from the face word
  // (the person's first quad's second word), so the paint round the eyes moves with them (humanoid.ts FACE.eyes). All of
  // it inside one test of the two words: a passer-by, who wears no paint, reads no pigment and no face word.
  assert.ok(fragment.includes('const painted = word9.bitOr(word10).notEqual(uint(0))'))
  assert.ok(fragment.includes('const faceWord = near ? select(painted, b.figure.element(uint(vSeed.add(0.5)).mul(uint(FIGURE_QUADS))).y, uint(0)).toVar() as unknown as U1 : uint(0)'))
  assert.deepEqual([LOOK_FIELD.eyes[0], LOOK_FIELD.brow[0]], [2, 2], 'both sliders are in the face word')
  assert.ok(fragment.includes('const moved = (slot: \'brow\' | \'eyes\', most: number): F1 => float(made(faceWord, LOOK_FIELD[slot])).sub(LOOK_SLIDER_MIDDLE.slider).mul(most / LOOK_SLIDER_MIDDLE.slider)'))
  assert.ok(fragment.includes('const madeUp = inked && plain ? (select(painted, faceSkin(inked.xyz, positionGeometry, rig.x, slot, word9, word10, moved(\'eyes\', FACE.eyes.spread), at(PALETTE.blushes, made(word9, LOOK_FIELD.blush).sub(uint(1))),\n      at(PALETTE.shades, made(word9, LOOK_FIELD.eyeShade)), at(PALETTE.metals, made(word10, LOOK_FIELD.studMetal)), footprint, plain), vec4(inked.xyz, 0)) as unknown as V4).toVar() as unknown as V4 : null'))
  // A scar's tone goes by the person's own skin, before a freckle, a patch or a birthmark is on it.
  assert.ok(fragment.includes('const plain = near ? dot(toned, vec3(...LUMA)).toVar() as unknown as F1 : null'))
  before(fragment, 'const plain = near ?', 'const marked = skinMarks(', 'unmarked')
  // A scar through a brow parts its hair, the face's piece alone, where the brow's slider has brought it.
  assert.ok(fragment.includes('const browScar = SCAR_BROWS.map((k) => made(word10, LOOK_FIELD.scar).equal(uint(k))).reduce((on, one) => on.or(one))'))
  assert.ok(fragment.includes('const browCut = plain ? (select(pieceIs(PIECE.FACE).and(browScar), faceScar(wornSkin, positionGeometry.add(vec3(0, moved(\'brow\', FACE.brow.lift), 0)), word10, footprint, plain), vec4(wornSkin, 0)) as unknown as V4).toVar() as unknown as V4 : null'))
  assert.ok(fragment.includes('const hairOrCut = browCut ? mix(wornHair, browCut.xyz, browCut.w) : wornHair'))
  // The dye and the second colour: the head's hair alone; the brows and the beard keep the natural colour, greyed.
  assert.ok(fragment.includes('const dyed = custom.and(hairAt.greaterThanEqual(uint(DYE_FROM)))'))
  assert.ok(fragment.includes('const ownHair = select(dyed, at(PALETTE.hair, uint(DYED_BROW)), natural(hairAt))'))
  assert.ok(fragment.includes('const pieceIs = (p: number) => rig.z.greaterThan(p - 0.5).and(rig.z.lessThan(p + 0.5))\n    const ownFace = pieceIs(PIECE.FACE).or(pieceIs(PIECE.BEARD))'))
  assert.ok(fragment.includes('const dye = select(dyed, at(PALETTE.dyes, hairAt.sub(uint(DYE_FROM))), greyed).toVar() as unknown as V3'))
  // Dipped ends are the long hair's where a bob lies over it (a layered cut): the bob above them is not dipped too.
  assert.ok(fragment.includes('const layered = wardrobe.shiftRight(uint(LAYERED_BIT)).bitAnd(uint(1)).equal(uint(1))'))
  assert.ok(fragment.includes('const highlight = select(ownFace.or(layered.and(pieceIs(PIECE.BOB)).and(chosenHighlight.equal(uint(HIGHLIGHT.ends)))), uint(0), chosenHighlight).toVar() as unknown as U1'))
  assert.ok(fragment.includes('const chosenHighlight = select(custom, gene(LOOK_FIELD.highlight), uint(0))'))
  assert.ok(fragment.includes('const headHair = select(highlight.equal(uint(0)), select(ownFace, greyed, dye), faceHair(dye, hairTone(gene(LOOK_FIELD.highlightColour)), positionGeometry, rig.z, highlight, footprint) as unknown as V3).toVar() as unknown as V3'), 'and no second colour is read where there is none')
  // The eyes: the person's own left is +x (humanoid.ts); a left eye of its own only where the look gives one.
  assert.ok(fragment.includes('const irisAt = select(rest.x.greaterThan(0).and(irisLeft.notEqual(uint(0))), irisLeft, made(word9, LOOK_FIELD.iris))'))
  assert.ok(fragment.includes('const iris = near ? select(irisAt.equal(uint(0)), hashedIris, at(PALETTE.eyes, irisAt.sub(uint(1)))) : hashedIris'))
  assert.ok(fragment.includes('const lip = near ? mix(bareLip, at(PALETTE.lips, lipAt.sub(uint(1))), select(lipAt.equal(uint(0)), float(0), byLipFinish(LIP_FINISH_COVER))) : bareLip'))
  assert.ok(fragment.includes('roughOf[SLOT.LIP] = byLipFinish(LIP_FINISH_ROUGHNESS)'), 'the finish is the lips\' sheen')
  // A stud's metal, after the slots' sheen and before the wraps.
  const stud = between(fragment, 'if (madeUp) {', '\n    }\n')
  assert.ok(stud.includes('m.metalnessNode = mix(m.metalnessNode as F1, float(STUD_METALNESS), stud)') && stud.includes('m.roughnessNode = mix(m.roughnessNode as F1, STUD_ROUGHNESS.reduceRight('))
  before(fragment, 'm.metalnessNode = select(chrome, ', 'if (madeUp) {', 'after the sheen')
  before(fragment, 'if (madeUp) {', 'applyMatrixMode(m, ', 'before the rain mode')
  // Built: the near bodies' colour reaches the face's paint and the brow's cut, the far bodies' neither; both reach the hair's.
  const text = (f: unknown) => (f as { code: string }).code
  const view = new CrowdView(16)
  for (const mesh of view.meshes) {
    const m = materialOf(mesh)
    const near = mesh.name.endsWith('lod0')
    const calls = (root: unknown, f: unknown) => [...reach(root)].some((n) => (n as { code?: unknown }).code === text(f))
    assert.equal(calls(m.colorNode, faceSkin), near, `${mesh.name}: the face's paint on the near body alone`)
    assert.equal(calls(m.colorNode, faceScar), near, `${mesh.name}: the brow's cut on the near body alone`)
    assert.equal(calls(m.metalnessNode, faceSkin), near, `${mesh.name}: the studs' sheen on the near body alone`)
    assert.ok(calls(m.colorNode, faceHair), `${mesh.name}: the hair's second colour on both`)
  }
})

test('crowd.ts: rolled sleeves (the look\'s, or a passer-by\'s whose designs reach a forearm; never under a coat) bare the forearm below the roll as skin on both bodies: its slot, marks, tattoos, a prosthetic\'s finish and roughness; a turned band of the cloth above it', () => {
  const crowd = read('../03_Spawn_Agents/crowd.ts')
  const fragment = between(crowd, 'm.castShadowPositionNode = posed(false)', 'applyCodeDissolve(m, vDissolve, feet, PEOPLE_DISSOLVE_INK)')
  // The look's sleeves, or the street's rule (look.ts lookFromSeed rolls them for a forearm's design: tattoo.test.ts
  // holds the two equal), and a coat keeps them down; the layer is read ahead of the skin for it.
  const rolled = 'const rolledUp = select(custom, gene(LOOK_FIELD.sleeves).equal(uint(SLEEVES.rolled)), tattooZones(vSeed).bitAnd(uint(TATTOO_SLEEVE.zones)).notEqual(uint(0)))\n      .and(layer.notEqual(uint(LAYER.coat)))'
  assert.ok(fragment.includes(rolled))
  before(fragment, 'const layer = wfield(\'layer\')', rolled, 'the layer first')
  assert.ok(fragment.includes('const sleeveUp = rolledUp.and(onArm).and(slot.lessThan(SLOT.TOP + 0.5))'), 'the top\'s slot on an arm')
  assert.ok(fragment.includes('const bareArm = sleeveUp.and(positionGeometry.y.lessThan(TATTOO_SLEEVE.roll))'))
  assert.ok(fragment.includes('const skinSlot = select(bareArm, float(SLOT.SKIN), slot).toVar() as unknown as F1'))
  before(fragment, 'const skinSlot = ', 'const marked = skinMarks(', 'before the skin is marked')
  // Every paint of the skin reads the skin's slot there: the marks, the ink, the colour and the roughness picked by slot.
  assert.match(fragment, /const marked = skinMarks\(toned, vitiligo, freckles, rig, vec3\([^\n]*\), skinSlot, near\)/)
  assert.ok(fragment.includes('color = select(skinSlot.lessThan(s + 0.5), slots[s], color)') && fragment.includes('roughness = select(skinSlot.lessThan(s + 0.5), roughOf[s], roughness)'))
  assert.ok(!/select\(slot\.lessThan\(s \+ 0\.5\)/.test(fragment), 'no pick by the bare slot is left')
  assert.ok(fragment.includes('const outer = slotIs(SLOT.TOP).and(layer.notEqual(uint(LAYER.shirt))).and(bareArm.not())'), 'no cloth\'s sheen on the bared skin')
  assert.ok(fragment.includes(': []), skinSlot, veil, wornSkin, '), 'declared with the shared values, before the skin and any branch read it (the legs\' veil too)')
  // A prosthetic arm takes the bared forearm on its own side (the person's left is +x), and its socket goes under the roll.
  assert.ok(fragment.includes('const armSide = (hand: number, side: typeof bareArm) => slotIs(SLOT.SKIN).and(boneIs(hand)).or(bareArm.and(side))'))
  assert.ok(fragment.includes('const armHere = armSide(BONE.HAND_R, positionGeometry.x.greaterThan(0)).and(limb(PROSTHETIC.leftArm, PROSTHETIC.bothArms))\n      .or(armSide(BONE.HAND_L, positionGeometry.x.lessThan(0)).and(limb(PROSTHETIC.rightArm, PROSTHETIC.bothArms)))'))
  assert.ok(fragment.includes('const socketY = select(armHere, select(rolledUp, float(TATTOO_SLEEVE.roll - 0.01), float(0.905)), float(0.446))'))
  // The turned band: a factor on the top's colour, so the cloth is written out once.
  assert.ok(fragment.includes('const rollShade = select(sleeveUp.and(rest.y.lessThan(foldTop)), mix(float(1.12), float(0.5), thin(rest.y.sub(foldTop).abs(), 0.004)), float(1))'))
  assert.match(fragment, /const worn = select\(raisedWaist, waistBand, select\(layer\.equal\(uint\(LAYER\.shirt\)\), shirt, jacket\)\)\.mul\(rollShade\)/)
  // The roll sits on the forearm's top ring, above the forearms' squares, with its band under 1.12 m.
  assert.deepEqual({ ...TATTOO_SLEEVE }, { roll: 1.1, fold: 0.02, zones: 0b110000 })
  for (const z of [4, 5]) assert.ok(TATTOO_FRAMES[z].centreY + TATTOO_FRAMES[z].half < TATTOO_SLEEVE.roll, TATTOO_ZONES[z].slot)
  // Built: both bodies' colour reaches the street's zones (the far body too, so the arms do not change as a person comes close).
  const code = (tattooZones as unknown as { code: string }).code
  const view = new CrowdView(16)
  for (const mesh of view.meshes) assert.ok([...reach(materialOf(mesh).colorNode)].some((n) => (n as { code?: unknown }).code === code), `${mesh.name}: the street's sleeves`)
})

test('crowd.ts: the legs (the look\'s legwear, or bare for a skirt-suit passer-by whose designs reach the calf or the ankle; as hashed otherwise) veil the skin under the hose or the sock; the calf and the ankle ink where a leg shows bare or sheer, never on a prosthetic shin or under a boot', () => {
  const crowd = read('../03_Spawn_Agents/crowd.ts')
  const fragment = between(crowd, 'm.castShadowPositionNode = posed(false)', 'applyCodeDissolve(m, vDissolve, feet, PEOPLE_DISSOLVE_INK)')
  // The look's word, or the street's rule for the skirt suit (look.ts lookFromSeed: tattoo.test.ts holds the two equal).
  assert.ok(fragment.includes('const legCover = select(custom, gene(LOOK_FIELD.legwear), variant === 3 ? select(tattooZones(vSeed).bitAnd(uint(TATTOO_LEG_ZONES)).notEqual(uint(0)), uint(LEGWEAR.bare), uint(LEGWEAR.hashed)) : uint(LEGWEAR.hashed))'))
  assert.equal(TATTOO_LEG_ZONES, 0b11000000, 'the left calf and the right ankle')
  // As hashed is the old link (one in two dark), bare none of it, sheer a little over a third, opaque all.
  assert.ok(fragment.includes('const veil = select(legCover.equal(uint(LEGWEAR.hashed)), step(0.55, h(11)), select(legCover.equal(uint(LEGWEAR.bare)), float(0), select(legCover.equal(uint(LEGWEAR.sheer)), float(LEGWEAR_VEIL), float(1)))).toVar() as unknown as F1'))
  assert.deepEqual({ ...LEGWEAR }, { hashed: 0, bare: 1, sheer: 2, opaque: 3 })
  assert.ok(LEGWEAR_VEIL > 0 && LEGWEAR_VEIL < 0.99, 'sheer shows the ink')
  // Where the skin shows: the skirt suit's legs, the ankle below cropped trousers and culottes (not the culottes'
  // shadowed inside band); a prosthetic shin and a boot's shaft are their own paint, and opaque legs hide it.
  assert.ok(fragment.includes('const legShows = slotIs(SLOT.LEGWEAR).or(ankle.and(lowIs(TROUSER_CUT.culottes).and(positionGeometry.y.greaterThan(LOWER_PAINT.culottesInside)).not()))'))
  assert.ok(fragment.includes('const bareLeg = legShows.and(legHere.or(booted).not()).and(veil.lessThan(0.99))'))
  before(fragment, 'const legHere = ', 'const bareLeg = ', 'the limb first')
  before(fragment, 'const booted = ', 'const bareLeg = ', 'the boot first')
  // The ink reads the skin's slot there; the colour keeps the leg's (the hose), which mixes the inked skin under its veil.
  assert.ok(fragment.includes('const inkSlot = select(bareLeg, float(SLOT.SKIN), skinSlot)'))
  before(fragment, 'const inkSlot = ', 'const inked = near ? (tattoo(', 'before the ink')
  const code = fragment.split('\n').filter((line) => !line.trim().startsWith('//')).join('\n')
  assert.equal(code.match(/\binkSlot\b/g)?.length, 2, 'the ink alone reads it')
  assert.ok(fragment.includes('const hose = mix(inked ? inked.xyz : wornSkin, vec3(0.08, 0.07, 0.07), veil)'))
  // The lit inks dim under sheer hose as the colour does.
  assert.ok(fragment.includes('select(custom.and(bareLeg), inked.w.mul(float(1).sub(veil)), float(0))'))
})

test('the cull reads the body out of the word (binding 13, the page\'s pass alone); no simulation pass binds it', () => {
  const wgsl = read('../03_Spawn_Agents/crowd.wgsl')
  assert.match(wgsl, /@group\(0\) @binding\(13\) var<storage, read> look: array<u32>;/)
  const cull = between(wgsl, 'fn cull(', '\n}')
  before(cull, 'let lod = select(1u, 0u, d < lodCut(P.lodDistance, rand(i, LOD_SALT)));', 'let w = look[i];', 'after the lod')
  assert.ok(cull.includes('let variant = select(i % VARIANTS, (w >> 1u) & 3u, (w & 1u) == 1u);'), 'the hashed body unless bit 0 is set')
  before(cull, 'let variant = select(', 'let draw = lod * VARIANTS + variant;', 'before the draw list')
  assert.equal(wgsl.match(/\blook\[/g)?.length, 1, 'read once, in the cull')
  assert.deepEqual([...PASS_BINDINGS.cull], [0, 1, 10, 11, 13])
  for (const pass of SIM_PASSES) assert.ok(!PASS_BINDINGS[pass].includes(13), `${pass} never binds the look`)
  assert.match(read('../03_Spawn_Agents/crowdCull.ts'), /13: shared\.look/)
  assert.match(read('../03_Spawn_Agents/crowdCompute.ts'), /look: GPUBuffer/)
  // The air gap: the worker's crowd, the protocol, the core and the worker name none of it.
  assert.doesNotMatch(read('../03_Spawn_Agents/crowdSim.ts'), /shared\.look|\.look\b|13:/)
  for (const file of ['./simProtocol.ts', './simCore.ts', './physics.worker.ts']) {
    assert.doesNotMatch(read(file), /look\.ts|packLook|unpackLook|setLook|lookOf|crowd\.look|LOOK_/, file)
  }
  // The figure and face words are the page's alone too: no pass binds them, the cull never reads them, the worker
  // never hears of them (crowd.wgsl says "face" of a pedestrian's facing, so the face word's own spellings are tested).
  assert.doesNotMatch(wgsl, /\bfigure\b|faceWord|packFace/)
  assert.doesNotMatch(read('../03_Spawn_Agents/crowdCompute.ts'), /\bfigure\b|faceWord|packFace/)
  assert.doesNotMatch(read('../03_Spawn_Agents/crowdCull.ts'), /shared\.figure|\.figure\b|figure:|crowd\.figure|faceWord|packFace/, 'the cull is never handed it (its comments may say "figure" of a hidden pedestrian)')
  assert.doesNotMatch(read('../03_Spawn_Agents/crowdSim.ts'), /shared\.figure|\.figure\b|faceWord|packFace/)
  for (const file of ['./simProtocol.ts', './simCore.ts', './physics.worker.ts']) assert.doesNotMatch(read(file), /packFigure|packFace|crowd\.figure|figureWords|faceWord/, file)
})

test('engine: the look buffer is the attribute\'s (gpuBufferOf), shared with the cull, the figure buffer (a quad per agent) beside it; setLook writes the words at the agent\'s slot; lookOf reads the copies', () => {
  const src = read('./engine.ts')
  assert.match(src, /const crowdLook = gpuBufferOf\(gpu\.renderer, view0\.look\)/)
  assert.match(src, /const crowdFigure = gpuBufferOf\(gpu\.renderer, view0\.figure\)/)
  const create = between(src, 'const crowd = await CrowdCull.create(gpu.device, {', '}, view0.drawTemplate, options.agents, live.cull)')
  assert.match(create, /look: crowdLook,/)
  assert.match(src, /crowdDissolve: gpuBufferOf\(gpu\.renderer, view0\.dissolve\),\n\s*crowdLook,\n\s*crowdFigure,\n/)
  assert.match(src, /private readonly crowdLook: GPUBuffer/)
  assert.match(src, /private readonly crowdFigure: GPUBuffer/)
  assert.match(src, /this\.lookWords = new Uint32Array\(p\.options\.agents\)/)
  assert.match(src, /this\.figureWords = new Uint32Array\(p\.options\.agents \* FIGURE_STRIDE\)/, 'the figure, face and wardrobe words, the rig slot word and the genome\'s later words per agent')
  assert.match(src, /const FIGURE_STRIDE = FIGURE_QUADS \* 4\nconst RIG_SLOT_WORD = 3\n/)
  assert.doesNotMatch(src, /figure: crowdFigure/, 'the cull is never handed the figure')
  const set = between(src, '  setLook(agent: number, look: Look | null): boolean {', '  lookOf(agent: number): Look | null {')
  assert.match(set, /if \(this\.halted \|\| this\.disposed\) return false/)
  assert.match(set, /if \(!Number\.isInteger\(agent\) \|\| agent < 0 \|\| agent >= this\.lookWords\.length\) return false/)
  assert.match(set, /const word = look === null \? LOOK_NONE : validateLook\(look\) === null \? -1 : packLook\(look\)/, 'null is the hash, an invalid look is refused')
  assert.match(set, /const genome = look === null \? null : packGenome\(look\)/, 'the hash\'s for null')
  assert.match(set, /for \(let w = 1; w < LOOK_WORDS; w\+\+\) this\.figureWords\[at \+ \(w < 4 \? w - 1 : w\)\] = genome === null \? 0 : genome\[w\]/, 'words 1 to 3 first, the rig slot word skipped, then 4 on')
  assert.match(set, /this\.gpu\.device\.queue\.writeBuffer\(this\.crowdLook, agent \* 4, this\.lookWords, agent, 1\)/, 'four bytes at the slot, the dissolve\'s path')
  assert.match(set, /this\.gpu\.device\.queue\.writeBuffer\(this\.crowdFigure, at \* 4, this\.figureWords, at, FIGURE_STRIDE\)/, 'and the record\'s sixty-four')
  assert.match(src, /const at = agent \* FIGURE_STRIDE \+ RIG_SLOT_WORD\n\s*if \(this\.figureWords\[at\] === word\) return/, 'the rig slot word at its place in the record')
  assert.match(src, /lookOf\(agent: number\): Look \| null \{\n\s*if \(!Number\.isInteger\(agent\) \|\| agent < 0 \|\| agent >= this\.lookWords\.length\) return null\n\s*const at = agent \* FIGURE_STRIDE, f = this\.figureWords\n\s*return unpackGenome\(\[this\.lookWords\[agent\], f\[at\], f\[at \+ 1\], f\[at \+ 2\], \.\.\.f\.subarray\(at \+ 4, at \+ FIGURE_STRIDE\)\]\)/)
  assert.doesNotMatch(src, /sim\.send\(\{ c: 'look/, 'nothing of it is a command to the realm')
})

test('app: the player\'s look is kept under its own key, worn on agent 0 from the start, and the card is Sloane\'s to open', () => {
  const app = read('../App.tsx')
  assert.match(app, /const \[look, setLook\] = useState<Look \| null>\(loadLook\)/)
  assert.match(app, /const worn = useMemo\(\(\) => look \?\? \(profile \? lookFromSeed\(profile\.seed\) : null\), \[look, profile\]\)/, 'the seed\'s look by default, one object per look')
  // A line tried on in a shop is worn over the look until it is bought or the shop's card closes (storeWiring.test.ts).
  assert.match(app, /useEffect\(\(\) => \{ engine\?\.setLook\(PLAYER_INDEX, trying\?\.look \?\? worn\) \}, \[engine, worn, trying\]\)/)
  assert.match(app, /const wearLook = useCallback\(\(next: Look\) => \{ setLook\(next\); saveLook\(next\) \}, \[\]\)/)
  assert.match(app, /onLook=\{openLook\}/)
  assert.match(app, /<Customizer\n\s*visible=\{lookOpen && veilDone && !termOpen && locked === null\}/)
  assert.match(app, /engineRef\.current\?\.input\.suspend\(lookOpen \|\| storeOpen !== null \|\| homeOpen !== null \|\| termOpenRef\.current\)/, 'game input rests while the card has the pointer')
  assert.match(app, /visible=\{veilDone && hudVisible && !termOpen && !lookOpen && storeOpen === null && homeOpen === null && locked === null\}/, 'Sloane steps aside for the card')
  const concierge = read('./Concierge.tsx')
  assert.match(concierge, /onLook\?\(\): void/)
  assert.match(concierge, /data-concierge="chip-look"/)
  assert.match(concierge, /data-action="look"/)
  const card = read('./Customizer.tsx')
  assert.match(card, /^(?:\/\/[^\n]*\n)*\/\*\*\n \* Why does this file exist\?[\s\S]*What breaks if it is removed\?/, 'the header (after the licence lines)')
  assert.match(card, /from '\.\.\/03_Spawn_Agents\/look\.ts'/)
  assert.doesNotMatch(card, /engine\.ts|three\/|simProtocol|bridge\.ts/, 'the card knows only the wardrobe model')
  for (const name of ['LOOK_PRESETS', 'lookOptions', 'lookFromSeed', 'formatLookCode', 'parseLookCode', 'withLookSlot', 'LOOK_BODY_SLIDERS', 'LOOK_FACE_SLIDERS', 'bodyShapeOf', 'bodyOf', 'frontOf', 'profileOf', 'describeFace']) assert.ok(card.includes(name), name)
  assert.match(card, /from '\.\.\/03_Spawn_Agents\/humanoid\.ts'/, 'the silhouette is the body\'s own rings')
  // The face view's rings and the face sliders on them come through facePreview.ts, which is held to the same.
  const preview = read('./facePreview.ts')
  for (const name of ['faceShapeOf', 'faceRings', 'silhouetteRings']) assert.ok(preview.includes(name), name)
  assert.match(preview, /from '\.\.\/03_Spawn_Agents\/humanoid\.ts'/, 'and the face view')
  assert.match(card, /type="range"/, 'the sliders are sliders')
  assert.match(card, /data-row="silhouette"/)
  assert.match(card, /data-row="face"/)
  assert.match(card, /role="dialog"/)
  // The pieces (the hair's by the style, the headwear's) in the pictures are the shader's own mask (look.ts lookWears, hairBits).
  assert.ok(preview.includes('on = lookWears(look, piece)'))
  assert.match(card, /data-row="face-shape"/, 'the face shapes head the face sliders')
  assert.match(card, /data-row="build"/)
  // The accessory word's rows: the pin goes with the jacket under shirt sleeves, the frames with the glasses; the
  // silhouette's rims wear the frames' finish, the black as before.
  // (The rules of which rows show are look.ts's lookSlotActive, through lookRows.ts's rowShown, asked before any row is
  // drawn; lookRows.test.ts and look.test.ts run them.)
  const rows = read('./lookRows.ts')
  assert.match(card, /const slotRow = \(slot: LookSlot\) => \{\n\s*if \(!rowShown\(worn, slot\)\) return null/)
  assert.ok(rows.includes('export const rowShown = (worn: Look, slot: LookSlot): boolean => lookSlotActive(worn, slot)'), 'one rule, the catalogue\'s')
  const shirtSleeves = withLookSlot(LOOK_PRESETS[0].look, 'layer', LAYER.shirt)!
  assert.equal(lookSlotActive(shirtSleeves, 'lapelPin'), false, 'no pin row under shirt sleeves')
  assert.equal(lookSlotActive(withLookSlot(LOOK_PRESETS[0].look, 'eyewear', 0)!, 'frames'), false, 'no frames row without glasses')
  // What covers a choice is said under its row, in one place for every row.
  assert.ok(card.includes('const covered = coverWords(worn, slot)'))
  assert.match(card, /\{covered && <p className=\{`[^`]*`\} data-hint="covered">\{covered\}<\/p>\}/)
  assert.ok(card.includes('out[SLOT.FRAME] = hex6(FRAME_FINISH[look.frames].reduce((n, c) => n * 256 + Math.round(255 * c), 0))'), 'the finish rounded to the nearest byte: the black is #0d0d0e (look.test.ts)')
  // What the card prints (its string literals and JSX text) keeps the house's words.
  for (const src of [card, rows, read('./lookHistory.ts')]) {
    const printed = (src.match(/'[^'\n]*'|"[^"\n]*"|>[^<{]*</g) ?? []).join('\n')
    assert.doesNotMatch(printed, /\btarget\b|ragdoll|matrix/i)
  }
})

test('the card\'s sections: look.ts\'s eight, one open at a time, each head a button in a heading that names its panel; the preview in view over them, never over what has the keyboard', () => {
  const card = read('./Customizer.tsx')
  assert.ok(card.includes('{LOOK_SECTIONS.map((section) => {'))
  assert.ok(card.includes('{section.slots.map(slotRow)}'), 'the rows in the section\'s own order, every one through slotRow')
  assert.ok(card.includes("const MEMORY = { section: 'skin', histories: new Histories() }"), 'the skin first; kept while the page lives, never stored')
  assert.ok(card.includes('const shown = open === section.name'), 'one open at a time')
  assert.match(card, /<h3 id=\{`\$\{panel\}-head`\}[^>]*>\n\s*<button type="button" aria-expanded=\{shown\} aria-controls=\{panel\}/)
  assert.ok(card.includes('<div id={panel} hidden={!shown}>'), 'the panel a head names is always there')
  // The named rows still head the rows they set.
  for (const [slot, row] of [['height', 'build'], ['brow', 'face-shape'], ['layer', 'garment'], ['bottomCut', 'lowerGarment']]) {
    before(card, `if (slot === '${slot}') {`, `data-row="${row}"`, `${row} is drawn with ${slot}`)
  }
  // The skin and the build have no Shuffle, and say why.
  assert.ok(card.includes('{shown && section.shuffle && ('))
  assert.ok(card.includes('The {section.name} is yours to choose, so nothing here is shuffled.'))
  // The preview follows the section and sticks only where there is room; the scroller then keeps its height clear, so
  // a control the keyboard reaches is never brought up under it.
  assert.ok(card.includes('setView(viewOf(name))'))
  assert.ok(card.includes("${stuck ? 'sticky top-0 z-10 bg-noir-ink' : ''}"))
  assert.ok(card.includes('const on = scroller.clientHeight >= STUCK_ROOM && el.offsetHeight <= scroller.clientHeight * STUCK_SHARE'))
  assert.ok(card.includes("scroller.style.scrollPaddingTop = on ? `${el.offsetHeight + 8}px` : ''"))
  assert.ok(card.includes('className="@container min-h-0 flex-1 overflow-y-auto px-5 pb-2" data-scroller'), 'the card\'s own width, not the window\'s, says how many columns')
  // Two pictures on one card never share a gradient, and the person's left faces left.
  assert.ok(card.includes("const usePictureId = (): string => useId().replace(/[^\\w-]/g, '')"))
  assert.equal(card.match(/const id = usePictureId\(\)/g)?.length, 2, 'the body\'s pictures and the head\'s')
  assert.ok(card.includes("<g transform={mirrored ? 'scale(-1 1)' : undefined}>"))
  assert.ok(card.includes('label={`Face, from the front. ${views.words}`}'), 'the picture in words')
  // A chosen colour is named in print, not only by its swatch.
  assert.ok(card.includes('data-chosen>{names[current]}</span>'))
})

test('the card\'s undo and saved looks: every change of the look is a step, taken back through the shops\' lock; a text field keeps its own undo; the store is App\'s one', () => {
  const card = read('./Customizer.tsx')
  const editor = between(card, 'function LookEditor(', 'function AgentEditor(')
  // onChange is called in two places: a choice, and a look fitted; each choice and each whole look is recorded.
  assert.match(editor, /history\.wore\(stepWords\(row, next\), look, next, [^\n]*\n\s*onChange\(next\)/)
  assert.match(editor, /const fit = fitted\(next\)\n\s*history\.wore\(words, look, fit\.look, \{ bare, mark \}\)/, 'what was worn, not what was asked')
  assert.ok(editor.includes('const fit = fitted(reworn(way, s, look, bare))\n        now = fit.look'), 'a step back passes the lock too')
  // One that can change nothing says why, and is no step to do again.
  assert.ok(editor.includes("if (sameWorn(now, look)) not = fit.held.length ? `The shops still hold: ${heldWords(fit.held)}.` : 'The look has changed since.'"))
  assert.ok(editor.includes('return not === null ? asItWent(way, s, look, now) : null'), 'and one that did is kept as it went')
  assert.ok(editor.includes('return not === null ? s : null'))
  // Each step knows the look the city gave them then: a first change goes back to it, hired since or not.
  assert.equal(card.match(/\.wore\([^\n]*\bbare\b/g)?.length, 3, 'a choice, a whole look, and "As the city dresses them"')
  // What the card said of a look ends with that look, whoever changed it.
  assert.ok(editor.includes('(s !== null && sameWorn(s.of, look) ? s : null)'))
  for (const line of ['const said = standing(lastSaid)', 'const note = standing(lastNote)']) assert.ok(editor.includes(line), line)
  assert.ok(editor.includes('const fit = wearAll(next, `shuffle ${section.name}`)'))
  before(editor, 'typesText(at)', 'e.preventDefault()', 'a key typed in a field is the field\'s')
  assert.ok(editor.includes("window.addEventListener('keydown', onKey, true)"), 'before the game sees it')
  assert.ok(editor.includes('aria-disabled={label === null || undefined}'), 'off, but still in the keyboard\'s path')
  // The saved looks: none without the store, the same store in every tab, Replace asked once.
  assert.ok(editor.includes('{saved && ('))
  assert.ok(card.includes('const dressing = useMemo(() => ({ who, saved: saved ?? null, hands }), [who, saved])'))
  assert.ok(card.includes('if (asking === slot) keep(slot, e)\n    else setAsking(slot)'))
  // A place's own buttons change under a double press, which is one (onePress.test.ts), and so is Enter held down; the
  // button that comes takes the keyboard, and the list moves for it only where no finger or mouse is on it.
  for (const act of ['keep(slot, e)', 'replace(slot, e)', 'drop(slot, e)']) assert.ok(card.includes(`onClick={(e) => ${act}}`), act)
  assert.equal(card.match(/focusNext\.current = (?:was \? null : )?\{ slot, still: e\.detail > 0 \}/g)?.length, 2)
  assert.ok(card.includes('?.focus({ preventScroll: next.still })'))
  assert.ok(card.includes("if (e.key === 'Enter' && e.repeat && e.target instanceof HTMLButtonElement && cardRef.current?.contains(e.target)) e.preventDefault()"))
  // A press that leaves a field lands before the field's own work can move the card under it; what the strip says has its room kept.
  assert.equal(card.match(/onBlur=\{\(\) => afterPress\(/g)?.length, 2, 'a kept look\'s name and an agent\'s role')
  assert.ok(card.includes("const ends = ['mouseup', 'dragend', 'contextmenu'] as const"), 'a press that became a drag, or opened a menu, has ended too')
  assert.match(card, /className=\{`mt-2 min-h-4 [^`]*`\} data-said="strip"/)
  // The same words said again are new ones to a screen reader; an agent's steps go by the roster.
  assert.equal(card.match(/<span key=\{(?:said|note)\.n\}>/g)?.length, 4)
  assert.ok(card.includes('useEffect(() => { if (roster) MEMORY.histories.follow(roster) }, [roster])'))
  assert.ok(card.includes("MEMORY.histories.of(Histories.agent(id.name)).wore('as the city dresses them', id.look, null, { bare: lookFromSeed(seed) }); wear(null)"))
  const app = read('../App.tsx')
  assert.match(app, /<Customizer\n(?:\s+\w+=\{[^\n]*\}\n)*\s+saved=\{savedLooks\}\n/)
  assert.match(app, /if \(e\.key === SAVED_LOOKS_KEY \|\| e\.key === null\) savedLooks\.refresh\(\) \}\n\s+window\.addEventListener\('storage', onStorage\)/, 'what another tab keeps is read')
  assert.equal(app.match(/new SavedLooks\(/g)?.length, 1, 'one store: the console\'s and the card\'s')
})

test('the card\'s Tattoos section: headed where the left hand\'s row was, the zones\' and the ink\'s plain rows gone; zone, design family, design and ink, every one a button radiogroup; tattoo.ts\'s tables only, never the shader\'s module', () => {
  const card = read('./Customizer.tsx')
  // The tables, not the shader: crowdTattoo.ts loads three, which the card never does.
  assert.ok(card.includes("import { TATTOO_BY_FAMILY, TATTOO_FAMILIES, TATTOO_MOTIFS, TATTOO_ZONES } from '../03_Spawn_Agents/tattoo.ts'"))
  assert.doesNotMatch(card, /crowdTattoo/)
  // The zones the wardrobe has slots for, the section at the first, no row for any zone or the ink.
  assert.ok(card.includes('const CARD_ZONES = TATTOO_ZONES.filter((z) => (LOOK_SLOTS as readonly string[]).includes(z.slot))'))
  assert.ok(card.includes("const isTattooSlot = (slot: LookSlot): boolean => slot === 'tattooInk' || CARD_ZONES.some((z) => z.slot === slot)"))
  before(card, "if (slot === 'tattooHand') return <TattooSection key={slot} worn={worn} set={set} ink={rowShown(worn, 'tattooInk') && optionRow('tattooInk')} lockOf={(zone, id) => lockOf(withLookSlot(worn, zone, id))} note={lockLine} t={t} />", 'if (isTattooSlot(slot)) return null', 'the section takes the first zone\'s place before the rows are dropped')
  before(card, 'if (isTattooSlot(slot)) return null', 'if (isSlider(slot)) {', 'dropped before a row is built')
  assert.equal(TATTOO_ZONES[0].slot, 'tattooHand', 'the first zone heads the section')
  // The ink is the card's own swatch row (the slot row every colour slot draws), inside the section.
  assert.ok(card.includes('const pills = optionRow(slot)'))
  const section = between(card, 'function TattooSection(', '// --- The saved looks ---')
  const rows = read('./lookRows.ts')
  assert.ok(section.includes('{ink}'))
  // Three radiogroups of buttons, no select or field: switch scanning offers every button and presses it, and would
  // take a select for a typed field (scanning.ts).
  for (const name of ['Tattoo zone', 'Design family', 'Design']) assert.ok(section.includes(`<Options label="${name}" `), name)
  assert.match(card, /function Options\([^\n]*\n[\s\S]{0,300}role="radiogroup"\n\s*aria-label=\{label\}/, 'an Options row is a radiogroup named by its label')
  assert.equal(card.match(/role="radiogroup"/g)?.length, 1, 'the only one: every row of options is one stop for Tab')
  assert.ok(section.includes('role="group" aria-label="Tattoos"'))
  assert.doesNotMatch(section, /<select|<input|<option|onKeyDown/)
  assert.equal(section.match(/<button\b/g)?.length, 4, 'zone, none, family, design')
  assert.equal(section.match(/type="button"\s+role="radio"/g)?.length, 4, 'each a radio button')
  const scanning = read('../04_Connect_Hardware/scanning.ts')
  assert.match(scanning, /selector: 'button:not\(\[disabled\]\), /, 'the scan offers every button')
  assert.match(scanning, /const TYPED = '[^']*, select'/, 'and focuses a select instead of pressing it')
  // A zone's pill: its label, its design and what covers it read out; a dot when it holds a design; the cover beside it.
  assert.ok(section.includes("aria-label={`${z.label}, ${designName(worn[z.slot])}${cover ? `, ${cover}` : ''}`}"))
  assert.ok(section.includes('const cover = tattooCover(worn, z.slot)'), 'look.ts tattooCover (look.test.ts holds its rules)')
  assert.ok(section.includes('{inked && <span aria-hidden className="me-1 inline-block h-1.5 w-1.5 rounded-full bg-current align-middle" data-inked />}'))
  assert.ok(section.includes('{cover && <span className="ms-1 text-[11px] opacity-70" data-hint>· {cover}</span>}'))
  assert.ok(section.includes("const [zone, setZone] = useState<LookSlot>(() => CARD_ZONES.find((z) => worn[z.slot] > 0)?.slot ?? 'tattooHand')"), 'it starts on the first zone that holds a design')
  // None clears the zone; another family wears its first design at once; a design is worn as picked.
  assert.ok(section.includes('onClick={() => set(zone, 0)}'))
  // A family opens on its first design that is free or bought (a design the ink studio sells is locked: lookLock.ts).
  assert.ok(section.includes('onClick={() => { if (family !== f) set(zone, firstOpen(f)) }}'))
  assert.ok(section.includes('const firstOpen = (f: number): number => TATTOO_BY_FAMILY[f].find((id) => lockOf(zone, id) === null) ?? TATTOO_BY_FAMILY[f][0]'))
  assert.ok(section.includes('onClick={() => set(zone, id)}'))
  assert.ok(section.includes('const family = design > 0 ? TATTOO_MOTIFS[design - 1].family : null'), 'the family shown is the design\'s')
  assert.ok(section.includes('{family !== null && ('), 'no design row under none')
  assert.equal(TATTOO_FAMILIES.length, 8)
  assert.ok(TATTOO_BY_FAMILY.every((ids) => ids.length === 8), 'at most eight zones, nine families with none and eight designs: never sixty-five pills')
  // The labels: each zone's pill is its slotLabel, the person's own side.
  for (const z of TATTOO_ZONES) assert.ok(rows.includes(`case '${z.slot}': return '${z.label}'`), z.slot)
  assert.equal(TATTOO_ZONES.length, 8, 'every zone has its slot now')
  assert.ok(rows.includes("case 'tattooInk': return 'Ink'"))
  assert.ok(rows.includes("case 'sleeves': return 'Sleeves'"))
  assert.ok(rows.includes("case 'legwear': return 'Legs'"))
  // A coat keeps its sleeves down, so the sleeves' row is gone under one (look.ts tattooCover says the same in words).
  assert.equal(lookSlotActive(withLookSlot(LOOK_PRESETS[0].look, 'layer', LAYER.coat)!, 'sleeves'), false)
  // Full-length trousers hide the legs, so the Legs row shows for the skirt suit and below cropped trousers and culottes.
  const legsOn = (body: number, cut: number): boolean => lookSlotActive(withLookSlot(withLookSlot(LOOK_PRESETS[0].look, 'body', body)!, 'bottomCut', cut)!, 'legwear')
  assert.deepEqual([legsOn(0, TROUSER_CUT.straight), legsOn(0, TROUSER_CUT.cropped), legsOn(0, TROUSER_CUT.culottes), legsOn(3, 0)], [false, true, true, true])
  // The captions promise what this wardrobe shows, no more: rolled sleeves for the forearms, bare or sheer legs for the rest.
  assert.ok(section.includes("Shown on you in the city and in a shop's mirror. Forearms need rolled sleeves; the calf and the ankle bare or sheer legs."))
  assert.doesNotMatch(card + rows, /calves|thigh|knee tattoo/i, 'one calf, one ankle: no zone the wardrobe lacks')
  // The outline's skirt-suit legs follow the legwear (the neutral as hashed, as before).
  assert.ok(card.includes("out[SLOT.LEGWEAR] = look.body !== 3 ? out[SLOT.BOTTOM] : look.legwear === LEGWEAR.bare ? out[SLOT.SKIN] : look.legwear === LEGWEAR.sheer ? sheer(LEGWEAR_VEIL) : hose"))
  assert.ok(card.includes('shoe styles and finishes, the tie\'s and the bag\'s styles, the watch, the pin, rolled sleeves and tattoos show in the city, not in this outline; the umbrella, the headphones, the heel and the hair\'s second colour show in both.'))
  // The umbrella takes the cup's hand: under one the Cup row is gone (look.ts lookMask leaves a chosen cup off), and the
  // outline's box widens to an open canopy's reach, the plain box when nothing passes it.
  assert.equal(lookSlotActive(withLookSlot(LOOK_PRESETS[0].look, 'umbrella', 1)!, 'cup'), false)
  // The heel stands the outline up as the street stands the body (humanoid.ts heelPose), from both sides.
  assert.ok(card.includes("front: bodyOf(look, 'front'), side: bodyOf(look, 'left')"))
  assert.ok(read('./facePreview.ts').includes("silhouetteRings(look.body, bodyShapeOf(look), side, look.bottomCut, look.layer === LAYER.coat, look.heel)"))
  assert.ok(card.includes('const top = rings.reduce((v, r) => Math.max(v, r.y + 0.02), 2.12)'))
  assert.ok(card.includes('<svg viewBox={`${m(mirrored ? -right : left)} ${m(-top)} ${m(right - left)} ${m(top + 0.08)}`} width="78" height="143"'))
})

test('lookStore: its own key, a look within the wardrobe round-trips as a v5 record, a v4 record (thirty-two slots) reads as it is, a v3 record (twenty-nine slots), a v2 record (twenty) and a v1 record (fourteen) are upgraded, anything else reads as none, storage trouble is silent', () => {
  assert.equal(LOOK_KEY, 'civic-simulation:look:v1')
  assert.notEqual(LOOK_KEY, PROFILE_KEY)
  const store = mapStore()
  assert.equal(loadLook(store), null)
  const look = LOOK_PRESETS[4].look
  assert.equal(saveLook(look, store), true)
  assert.deepEqual(loadLook(store), look)
  assert.ok(Object.isFrozen(loadLook(store)))
  assert.equal(store.map.size, 1, 'nothing under any other key')
  assert.deepEqual(JSON.parse(store.map.get(LOOK_KEY)!), { v: 5, look })
  // Edited by hand to something the crowd does not wear: not a look.
  store.map.set(LOOK_KEY, JSON.stringify({ v: 5, look: { ...look, top: 99 } }))
  assert.equal(loadLook(store), null)
  store.map.set(LOOK_KEY, JSON.stringify({ v: 5, look: { ...look, vitiligo: 7 } }))
  assert.equal(loadLook(store), null, 'six vitiligo patterns')
  // A Monk tone, vitiligo and freckles round-trip.
  const marked = validateLook({ ...look, skin: 17, vitiligo: 3, freckles: 2 })!
  assert.equal(saveLook(marked, store), true)
  assert.deepEqual(loadLook(store), marked)
  // Every slot at its longest value, every tattoo zone inked with the longest numbers: the record stays far under the
  // length past which a stored value is taken for corruption (lookStore.ts RAW_MAX), so a tattooed look is kept.
  const rawMax = Number(/const RAW_MAX = (\d+)/.exec(read('../05_Observe_Environment/lookStore.ts'))![1])
  assert.equal(rawMax, 2048)
  const tattooed = validateLook({ ...LOOK_PRESETS[1].look, skin: 17, tattooHand: 64, tattooHandR: 63, tattooNeck: 62, tattooNape: 61, tattooInk: 7, footwear: 11, watch: 4 })!
  assert.ok(tattooed, 'a fully tattooed look is a look')
  assert.equal(saveLook(tattooed, store), true)
  assert.ok(store.map.get(LOOK_KEY)!.length < rawMax, `${store.map.get(LOOK_KEY)!.length} characters`)
  assert.deepEqual(loadLook(store), tattooed)
  // A look kept before the skin word (v 4, the thirty-two slots of the four words): worn as it was, no vitiligo, no freckles.
  const v4: Record<string, number> = {}
  for (const s of LOOK_V4_SLOTS) v4[s] = LOOK_PRESETS[6].look[s]
  store.map.set(LOOK_KEY, JSON.stringify({ v: 4, look: v4 }))
  assert.deepEqual(loadLook(store), { ...LOOK_PRESETS[6].look, vitiligo: 0, freckles: 0 })
  assert.deepEqual(loadLook(store), LOOK_PRESETS[6].look)
  const baseFace = { brow: 8, jaw: 8, chin: 8, cheek: 8, nose: 8, eyes: 8, lips: 8, age: 3, undertone: 0 }
  const baseWardrobe = { layer: 0, trim: 0, scarf: 0 }
  // A look kept before the layers (v 3, twenty-nine slots): worn again in its jacket, a matching trim, no scarf.
  const v3: Record<string, number> = {}
  for (const s of LOOK_V3_SLOTS) v3[s] = LOOK_PRESETS[2].look[s]
  store.map.set(LOOK_KEY, JSON.stringify({ v: 3, look: v3 }))
  assert.deepEqual(loadLook(store), upgradeFaceLook(v3))
  assert.deepEqual(loadLook(store), { ...LOOK_PRESETS[2].look, ...baseWardrobe })
  store.map.set(LOOK_KEY, JSON.stringify({ v: 3, look: { ...v3, layer: 2 } }))
  assert.equal(loadLook(store), null, 'a v3 record had no layer')
  // A look kept before the face (v 2, twenty slots): worn again with the base face.
  const v2: Record<string, number> = {}
  for (const s of LOOK_V2_SLOTS) v2[s] = s === 'hairStyle' ? 1 : LOOK_PRESETS[0].look[s as LookSlot]
  store.map.set(LOOK_KEY, JSON.stringify({ v: 2, look: v2 }))
  assert.deepEqual(loadLook(store), upgradeFigureLook(v2))
  assert.deepEqual(loadLook(store), { ...LOOK_PRESETS[0].look, ...baseFace, ...baseWardrobe, hairStyle: 1 })
  store.map.set(LOOK_KEY, JSON.stringify({ v: 2, look: { ...v2, hairStyle: 2 } }))
  assert.equal(loadLook(store), null, 'a v2 record had two hair styles')
  // A look kept before the figure (v 1, fourteen slots): worn again, its height and build carried into the sliders.
  const legacy: Record<string, number> = {}
  for (const s of LEGACY_LOOK_SLOTS) legacy[s] = s === 'height' ? 4 : s === 'build' ? 3 : LOOK_PRESETS[0].look[s as LookSlot]
  store.map.set(LOOK_KEY, JSON.stringify({ v: 1, look: legacy }))
  assert.deepEqual(loadLook(store), upgradeLegacyLook(legacy))
  assert.deepEqual(loadLook(store), { ...LOOK_PRESETS[0].look, height: 16, mass: 6, muscle: 8, shoulders: 8, hips: 8, legs: 8, posture: 8, head: 4, ...baseFace, ...baseWardrobe })
  store.map.set(LOOK_KEY, JSON.stringify({ v: 1, look: { ...legacy, top: 99 } }))
  assert.equal(loadLook(store), null, 'an old record outside the wardrobe is still none')
  store.map.set(LOOK_KEY, JSON.stringify({ v: 1, look }))
  assert.deepEqual(loadLook(store), look, 'a v1 record that already holds thirty-two slots reads as it is')
  store.map.set(LOOK_KEY, JSON.stringify({ v: 6, look }))
  assert.equal(loadLook(store), null, 'a layout from the future is not read')
  for (const raw of ['', 'not json', '[]', '{}', JSON.stringify({ v: 2 }), 'x'.repeat(3000)]) {
    store.map.set(LOOK_KEY, raw)
    assert.equal(loadLook(store), null, raw.slice(0, 12))
  }
  assert.equal(saveLook({ ...look, body: 7 } as unknown as Look, store), false, 'an invalid look is never written')
  saveLook(look, store)
  clearLook(store)
  assert.equal(loadLook(store), null)
  assert.equal(store.map.size, 0)
  // No storage, or a storage that throws: none, and no throw.
  assert.equal(loadLook(null), null)
  assert.equal(saveLook(look, null), false)
  clearLook(null)
  const broken: ProfileStore = { getItem: () => { throw new Error('blocked') }, setItem: () => { throw new Error('quota') }, removeItem: () => { throw new Error('blocked') } }
  assert.equal(loadLook(broken), null)
  assert.equal(saveLook(look, broken), false)
  clearLook(broken)
  // What the engine writes for the seed's look is the packed word of a valid look (the card's default agrees with the shader's default: agent 0).
  assert.equal(validateLook(lookFromSeed(0)) !== null, true)
  assert.notEqual(packLook(lookFromSeed(0)), LOOK_NONE)
  assert.notEqual(packFigure(lookFromSeed(0)), packFigure(lookFromSeed(1)), 'the seeds differ in figure too')
  assert.notEqual(packFace(lookFromSeed(0)), packFace(lookFromSeed(1)), 'and in face')
})
