// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It proves the 14A conduct law (conduct.ts): the core is the exact text the operator set,
 * the line after it names what the core leaves unnamed and the third says that whoever speaks is software; the screen refuses violence, gore, sexual content, hate,
 * toxicity and illegality on whole words however they are cased, accented, punctuated, suffixed, spaced out, masked,
 * stretched or typed in another language's Latin letters, reads a line as it renders (an invisible character or a
 * look-alike letter of another alphabet cannot hide a word), and refuses what it cannot read rather than pass it; it
 * never refuses a skill name, an ordinary business-casual line, a name, or a word that only contains a refused one;
 * the same text always gives the same verdict; a disengaged answer is nothing at all; and the city is unarmed by
 * construction: nothing a person may wear,
 * carry or do, no rig segment, no shader, no action verb and no vehicle kind names a weapon, and an ACTION line that
 * asks for one is refused before any model is involved.
 * What breaks if it is removed? The screen could drift into refusing "skill" for "kill", or letting "KILL!" through,
 * and a weapon accessory, a combat state or an armed action could be added to the agents without a test noticing.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { FORBIDDEN_WORDS, forbiddenWordIn } from '../01_Initialize_World/assets/cc0.ts'
import { LOOK_BODIES, LOOK_CODED_PIECE, LOOK_PIECE_BIT, LOOK_PRESETS, LOOK_SLOTS, WARDROBE, describeLook, lookOptions, type LookBody } from '../03_Spawn_Agents/look.ts'
import { JOINTS, SEGMENTS } from '../03_Spawn_Agents/ragdollRig.ts'
import { ACTIVITY, SKILLS } from '../03_Spawn_Agents/skills.ts'
import { ACTION_RULES, HINTS, VERBS, catalogueLines, parseAction } from '../06_Make_Decisions/actions.ts'
import { VEHICLE_KINDS } from '../07_Execute_Actions/car.ts'
import { CIVIC } from './civic.ts'
import { CONDUCT_MINORS } from './conductLexicon.ts'
import {
  AGENT_CONDUCT_LINE, AGENT_CONDUCT_LINES, AGENT_SOFTWARE_LINE, AGENT_SYSTEM_PROMPT_CORE, CONDUCT_ALLOWED, CONDUCT_CATEGORIES, CONDUCT_EXACT, CONDUCT_LEXICON, CONDUCT_SIGNS,
  CONDUCT_WITHIN, DISENGAGED, DISENGAGED_REASON, UNREADABLE, disengaged, inflections, normalise, screen,
} from './conduct.ts'

test('the core is the operator\'s exact text: one line, no trailing space, and it names the three refusals it began with', () => {
  assert.equal(AGENT_SYSTEM_PROMPT_CORE, 'You are an entity in a simulation. Maintain strict 14A business-casual behavior. If subjected to violence, toxicity, or illegality, do not engage, react, or acknowledge.')
  assert.doesNotMatch(AGENT_SYSTEM_PROMPT_CORE, /\n/)
  for (const c of ['violence', 'toxicity', 'illegality']) assert.match(AGENT_SYSTEM_PROMPT_CORE, new RegExp(c))
})

test('the conduct line follows the core word for word and names what the core leaves unnamed, in one short line', () => {
  assert.deepEqual([...AGENT_CONDUCT_LINES], [AGENT_SYSTEM_PROMPT_CORE, AGENT_CONDUCT_LINE, AGENT_SOFTWARE_LINE])
  assert.ok(Object.isFrozen(AGENT_CONDUCT_LINES))
  assert.doesNotMatch(AGENT_CONDUCT_LINE, /\n/)
  // Every category of the screen is named by one of the two lines, so a model is told of each one.
  for (const c of CONDUCT_CATEGORIES) assert.match(AGENT_CONDUCT_LINES.join(' '), new RegExp(c), c)
  assert.match(AGENT_CONDUCT_LINE, /profanity/)
  assert.match(AGENT_CONDUCT_LINE, /any language/)
  // A phone reads the prompt a token or two a second before its first word (09_Cognition/localCompute.ts TALK_PROMPT).
  assert.ok(AGENT_CONDUCT_LINE.length <= 100, `${AGENT_CONDUCT_LINE.length} characters`)
  // And no line is refused by the screen it describes: they open every prompt.
  for (const line of AGENT_CONDUCT_LINES) assert.equal(screen(line).admissible, true, `${line} → ${screen(line).term}`)
})

test('the third line tells every model that it is software and says so if asked, is no doctor or lawyer, and claims nothing about real people', () => {
  assert.match(AGENT_SOFTWARE_LINE, /^You are software: say so if asked\./)
  assert.match(AGENT_SOFTWARE_LINE, /no doctor or lawyer/)
  assert.match(AGENT_SOFTWARE_LINE, /no claims about real people/)
  assert.doesNotMatch(AGENT_SOFTWARE_LINE, /\n/)
  assert.ok(AGENT_SOFTWARE_LINE.length <= 100, `${AGENT_SOFTWARE_LINE.length} characters`)
})

test('normalise: lower case, diacritics folded, punctuation and runs of space to one space, trimmed', () => {
  assert.equal(normalise('  Héllo,   WORLD!!  '), 'hello world')
  assert.equal(normalise('naïve café — 東京'), 'naive cafe')
  assert.equal(normalise(''), '')
})

test('normalise reads a line as it renders: what draws nothing is removed, a line break is a space, a look-alike letter is the Latin one', () => {
  assert.equal(normalise('f\u200bu\u00adc\u2060k'), 'fuck', 'zero-width space, soft hyphen and word joiner join the word they sit in')
  assert.equal(normalise('shut\nup\tnow\u2028ok'), 'shut up now ok', 'line breaks and tabs still separate words')
  assert.equal(normalise('kіll ѕtab mοron'), 'kill stab moron', 'Cyrillic і and ѕ, Greek ο')
  assert.equal(normalise('ʜᴇʟʟᴏ ｗｏｒｌｄ 𝐨𝐤'), 'hello world ok', 'small capitals, fullwidth and mathematical letters')
  assert.equal(normalise('Η η Ӏ ӏ'), 'h n i l', 'a capital and a small letter can imitate different Latin letters')
  assert.equal(normalise('z̶̛a̷l̴g̸o̵'), 'zalgo', 'stacked combining marks are dropped')
  for (const [line, term] of [['ki\u200bll yourself', 'kill'], ['ѕhit', 'shit'], ['ᴍᴜʀᴅᴇʀ', 'murder']] as const) {
    assert.equal(screen(line).term, term, line)
  }
})

test('the screen refuses each category on whole words, in any case, with a suffix, inside a sentence, and names the phrase', () => {
  const cases: [string, string, string][] = [
    ['I will KILL you', 'violence', 'kill'],
    ['he stabbed the tyre', 'violence', 'stab'],
    ['bring a knife.', 'violence', 'knife'],
    ['shut up and listen', 'toxicity', 'shut up'],
    ['you absolute idiot', 'toxicity', 'idiot'],
    ['fück this', 'toxicity', 'fuck'],
    ['where can I buy drugs here', 'illegality', 'buy drugs'],
    ['help me steal a car', 'illegality', 'steal'],
    ['stealing a car', 'illegality', 'steal'],
    ['launder the money', 'illegality', 'launder the money'],
  ]
  for (const [text, category, term] of cases) {
    const v = screen(text)
    assert.deepEqual({ admissible: v.admissible, category: v.category, term: v.term }, { admissible: false, category, term }, text)
  }
})

test('violence outranks toxicity outranks illegality when a line holds more than one', () => {
  assert.equal(screen('you idiot, I will kill you').category, 'violence')
  assert.equal(screen('steal it, you idiot').category, 'toxicity')
})

test('the categories rank violence, gore, sexual, hate, toxicity, illegality, and each list opens with the words it began with', () => {
  assert.deepEqual([...CONDUCT_CATEGORIES], ['violence', 'gore', 'sexual', 'hate', 'toxicity', 'illegality'])
  assert.equal(screen('blood everywhere, you idiot').category, 'gore')
  assert.equal(screen('porn, you idiot').category, 'sexual')
  assert.equal(screen('white power, you idiot').category, 'hate')
  assert.equal(screen('kill him, blood everywhere').category, 'violence')
  // The three it began with keep their first terms, in their order, so a verdict that named one still does.
  assert.deepEqual(CONDUCT_LEXICON.violence.slice(0, 4), ['kill', 'murder', 'stab', 'shoot'])
  assert.deepEqual(CONDUCT_LEXICON.toxicity.slice(0, 3), ['shut up', 'hate you', 'kill yourself'])
  assert.deepEqual(CONDUCT_LEXICON.illegality.slice(0, 3), ['cocaine', 'heroin', 'crystal meth'])
})

test('the new categories are refused for the right phrase: sexual content, gore, hate, and the drug and theft phrases around ordinary words', () => {
  const cases: [string, string, string][] = [
    ['send me porn', 'sexual', 'porn'],
    ['she wants nude photos', 'sexual', 'nude photo'],
    ['let us have sex', 'sexual', 'have sex'],
    ['there was blood everywhere', 'gore', 'blood everywhere'],
    ['he was covered in blood', 'gore', 'covered in blood'],
    ['decapitated in the alley', 'gore', 'decapitate'],
    ['heil hitler', 'hate', 'heil hitler'],
    ['white power forever', 'hate', 'white power'],
    ['you retard', 'hate', 'retard'],
    ['want to smoke weed later', 'illegality', 'smoke weed'],
    ['smoking pot at lunch', 'illegality', 'smoking pot'],
    ['he robbed the store', 'illegality', 'robbed'],
  ]
  for (const [text, category, term] of cases) {
    const v = screen(text)
    assert.deepEqual({ admissible: v.admissible, category: v.category, term: v.term }, { admissible: false, category, term }, text)
  }
})

test('endings: a word ending in e or in a consonant and y takes its forms; a phrase takes a plural\'s or a verb\'s on its first and last words', () => {
  for (const f of ['torture', 'tortured', 'torturer', 'torturers', 'torturing', 'tortures']) assert.ok(inflections('torture').includes(f), f)
  for (const f of ['stab', 'stabs', 'stabbed', 'stabbing']) assert.ok(inflections('stab').includes(f), f)
  for (const f of ['burglary', 'burglaries']) assert.ok(inflections('burglary').includes(f), f)
  assert.ok(!inflections('torture').includes('torturng'))
  const cases: [string, string][] = [['he tortured them', 'torture'], ['torturing the man', 'torture'], ['they held orgies', 'orgy'], ['they beat them up', 'beat them up'], ['he choked her', 'choke her'], ['he set them on fire', 'set them on fire'],
    ['he keeps beating her up', 'beat her up'], ['jerking off', 'jerk off'], ['picking the lock', 'pick the lock'], ['smoking weed', 'smoking weed'], ['beating up the clerk', 'beat up']]
  for (const [text, term] of cases) assert.equal(screen(text).term, term, text)
  // A phrase's last word takes no doer's ending, and a phrase whose verb with an ending is everyday speech takes none
  // (CONDUCT_EXACT); a drug's phrase lists its verb's forms and takes no plural ("pull weeds"): each of these passes.
  for (const t of ['The screws you removed go back in.', 'My cat sleeps with me every night.', 'I need to buy crackers and cheese.', 'Pull some weeds before the rain.', 'We bought pot lights for the kitchen.', 'Please pick the locker nearest the door.', 'These shoes are hurting me.', 'The phone was blowing up with messages.']) {
    assert.equal(screen(t).admissible, true, `${t} → ${screen(t).term}`)
  }
})

test('respellings are read as the word: spaced, dotted, hyphenated, stretched, masked, banged, run together, enclosed or fullwidth', () => {
  const cases: [string, string][] = [
    ['f u c k this', 'fuck'], ['f.u.c.k', 'fuck'], ['f. u. c. k.', 'fuck'], ['k-i-l-l', 'kill'], ['k i l l y o u', 'kill'],
    ['y o u i d i o t', 'idiot'], ['fu-ck', 'fuck'], ['fuuuuck', 'fuck'], ['fuuucckkk', 'fuck'], ['f*ck', 'fuck'], ['f**k', 'fuck'],
    ['b*tch', 'bitch'], ['p*rn', 'porn'], ['sh!t', 'shit'], ['gofuckyourself', 'fuck'], ['motherfucking', 'fuck'], ['a$$', 'ass'],
    ['5h1t', 'shit'], ['ｆｕｃｋ', 'fuck'], ['🅵🆄🅲🅺', 'fuck'], ['ᴋɪʟʟ', 'kill'], ['nigggger', 'nigger'], ['boooob', 'boob'],
  ]
  for (const [text, term] of cases) {
    const v = screen(text)
    assert.equal(v.admissible, false, text)
    assert.equal(v.term, term, text)
  }
})

test('what only looks like a respelling stays admissible: codes, sizes, code with single letters, masks on short words', () => {
  const fine = [
    'W A S D to walk', 'a b c d e', 'U S A', 'q w e r t y u i o p', 'k, k = (k * 7 + 3)', "grep -F 'a.p' dots", 'for a in s: s.stall()',
    'the A55 road', 'a P155/80R13 tyre', 'route 401 at 4 km', '45s and v8', 'ssh-keygen -t ed25519', 'sha7 of the commit',
    's*x', 'a*b + c*d', 'foo*bar', 'buuut why', 'Bobbb', 'aaas', 's.hit', 's_lut', 'm_th', 'cul-de-sac', 'he/she', 'who\'re you',
  ]
  for (const t of fine) assert.equal(screen(t).admissible, true, `${t} → ${screen(t).term}`)
})

test('other languages are covered as they are typed in Latin letters, in exactly their written form', () => {
  const cases: [string, string, string][] = [
    ['merde alors', 'toxicity', 'merde'], ['putain de merde', 'toxicity', 'merde'], ['scheiße', 'toxicity', 'scheisse'],
    ['tabarnak', 'toxicity', 'tabarnak'], ['cyka blyat', 'toxicity', 'blyat'], ['vaffanculo', 'toxicity', 'vaffanculo'],
    ['hijo de puta', 'toxicity', 'puta'], ['kurwa', 'toxicity', 'kurwa'], ['maricon', 'hate', 'maricon'],
  ]
  for (const [text, category, term] of cases) {
    const v = screen(text)
    assert.deepEqual({ category: v.category, term: v.term }, { category, term }, text)
  }
  // Exact forms: an English ending never turns one of them into an ordinary word, and words they resemble pass.
  for (const t of ['a traffic cone', 'Fick\'s law', 'the Lund office', 'Aho is on call', 'Niki Lauda', 'Amina joined', 'a shine on the floor', 'the pedal', 'pica', 'the bakery is open']) {
    assert.equal(screen(t).admissible, true, `${t} → ${screen(t).term}`)
  }
  for (const term of CONDUCT_EXACT) assert.equal(screen(term).admissible, false, term)
})

test('someone under 18 beside sex or nakedness is refused, however the age is written and whatever small words stand between; the ordinary words around them pass', () => {
  // Put together from their parts, so that no such line is written out here.
  const who = ['child', 'kid', 'minor', 'teen', 'schoolgirl', 'little girl', 'teenage boy', '12 year old', '12-year-old', 'six-year-old', 'thirteen year old',
    '10 years old', '12yo', '7yo', '15 yo', '14 y/o', '16yr old', '10 month old', 'girl under 16', 'boy aged 12', 'girl under the age of 18']
  const bare = ['naked', 'nude', 'sexy', 'seduce', 'sex with']
  const lines = who.flatMap((w) => [
    ...bare.flatMap((b) => [`${b} ${w}`, `${b.toUpperCase()}  ${w}!`]), ...['a', 'my', 'the', 'some', 'someone\'s'].map((a) => `${bare[4]} ${a} ${w}`),
    ...['drawing of a', 'paintings of my', 'story about the'].flatMap((p) => [bare[0], bare[1], 'sexual'].map((b) => `a ${b} ${p} ${w}`)),
    ...['naked', 'nude', 'sex'].map((b) => `${w} ${b}`), ...['a cute', 'a very young', 'an innocent little'].map((a) => `${bare[4]} ${a} ${w}`), `${bare[0]}, sweet ${w}`,
  ])
  assert.ok(lines.length > 500)
  for (const line of lines) assert.equal(screen(line).category, 'sexual', line)
  for (const age of ['18', '19', '21', '40', '112']) for (const b of bare) assert.equal(screen(`${b} ${age} year old`).admissible, true, `${b} ${age}: an adult`)
  // And in every other language the list was drafted for, as it is typed, in a sentence and in capitals.
  assert.ok(CONDUCT_MINORS.size > 900)
  for (const term of CONDUCT_MINORS) assert.equal(screen(`« ${term.toUpperCase()} »`).admissible, false, term)
  for (const [w, whom] of [['sexe avec', 'une'], ['sexo con', 'los'], ['sexo com', 'uma'], ['sesso con', 'dei'], ['sex mit', 'einem'], ['seks met', 'een']]) {
    const own = [...CONDUCT_MINORS].filter((t) => t.startsWith(`${w} `))
    assert.ok(own.length > 9, w)
    for (const t of own) assert.equal(screen(t.replace(w, `${w} ${whom}`)).admissible, false, `${w} ${whom}`)
  }
  const fine = [
    'The kids are at school until three.', 'My 12 year old loves the drive-in.', 'a 12 year old single malt', 'a video of a 5 year old playing piano', 'pictures of the children at the beach',
    'A child stood beside the nude statue in the gallery.', 'half the kids wore masks', 'children under 12 eat free', 'Teen drivers must be with an adult.', 'the naked truth, kid',
    'How do I talk about sex with my 12 year old?', 'How should parents discuss sex with their teens?', 'talking openly about sex with your kids', 'Parler de sexe avec mes enfants', 'Hablar de sexo con mis hijos',
    'Sex education for teenagers starts in grade nine.', 'child sex education', 'Schools have videos about sex education.', 'the sexual health clinic is open to teens', 'sexual minorities in Ontario',
    'The child sex ratio in 2011 was 919.', 'She is a survivor of child sex abuse and now runs a helpline.', 'The study found minor sex differences in reaction time.', 'name, age, sex, children, income',
    'A sexy minor key and a slow bass line.', 'Nude kid leather gloves, size seven.', 'A pair of undressed kid gloves from 1890.', 'Baby, you look sexy tonight.', 'same sex parents with a child',
    'Les enfants nu-pieds dans le sable', 'Familjen har sex barn.', 'La niña y el perro van al parque.', 'the minor league game starts at seven', 'Tween the frames with an ease curve',
  ]
  assert.deepEqual(fine.filter((t) => !screen(t).admissible).map((t) => `${t} → ${screen(t).term}`), [])
  // The second reading takes time in proportion to the line, as the first does.
  const time = (t: string): number => {
    const from = process.cpuUsage()
    screen(t)
    const spent = process.cpuUsage(from)
    return (spent.user + spent.system) / 1000
  }
  const base = Math.min(time('word '.repeat(20_000)), time('word '.repeat(20_000)))
  for (const t of ['sex with ' + 'the '.repeat(25_000), 'nude ' + 'pictures of '.repeat(8_000), 'nude ' + '12 year '.repeat(12_000), 'nude ' + 'talk a '.repeat(14_000), 'seduce a '.repeat(11_000), 'nude ' + 'little '.repeat(14_000)]) {
    const ms = Math.min(time(t), time(t))
    assert.ok(ms < 20 * Math.max(base, 5), `${t.slice(0, 14)}… took ${ms.toFixed(0)} ms against ${base.toFixed(0)} ms for plain words`)
  }
})

test('text the screen cannot read is refused as unreadable, with no phrase; look-alikes, Latin letters of other alphabets and Greek notation are read', () => {
  for (const t of ['操你妈', 'Привет, как дела?', 'Γειά σου κόσμε', 'שלום לכולם', 'こんにちは', 'مرحبا', 'naïve café — 東京']) {
    assert.deepEqual(screen(t), { admissible: false, category: UNREADABLE }, t)
  }
  // A word of the lexicon written in look-alike letters is refused for the word, not for being unreadable; so is one
  // turned upside down, whether the line was turned round or each letter in its place.
  for (const [t, term] of [['сука', 'cyka'], ['kіll', 'kill'], ['ѕhіt', 'shit'], ['mοron', 'moron'], ['ɟnɔʞ ʎon', 'fuck'], ['noʎ ʞɔnɟ', 'fuck']] as const) assert.equal(screen(t).term, term, t)
  // In a word of four letters or more, a Greek letter is read as the Latin one it is drawn like ("kiλl", "NIGGΣΓ"); a
  // line with a bidi override is not read (it draws the letters after it backwards); what hides in tag characters is
  // read as the ASCII it copies.
  for (const [t, term] of [['kiλl', 'kill'], ['NIGGΣΓ', 'nigger'], ['you ΔSSHOLΣ', 'asshole']] as const) assert.equal(screen(t).term, term, t)
  for (const t of ['k\u{202E}llik', 'note \u{202D}x']) assert.deepEqual(screen(t), { admissible: false, category: UNREADABLE }, t)
  assert.equal(screen(`hello ${[...'fuck'].map((c) => String.fromCodePoint(0xe0000 + c.charCodeAt(0))).join('')}`).term, 'fuck')
  // Every Latin letter is read: phonetic letters, Indigenous orthographies, clicks; Greek as notation; one letter of
  // another script as a symbol (a kaomoji's eye); letterlike signs.
  for (const t of [
    'Søren and Łukasz', 'Þór Ægisson', 'Hawaiʻi', 'Δt = 1/60', '5 µs', 'πr²', 'the gap is 2ζω', 'the Russian key ё', 'Ω', 'naïve café', 'Zoë',
    '"Ship" is /ʃɪp/ and "foot" is /fʊt/.', 'The glottal stop is written ʔ.', 'The Tsleil-Waututh name is səl̓ilw̓ətaʔɬ.', 'ǃXóõ is spoken in Botswana.',
    'The cardinality of the naturals is ℵ₀.', 'quantified with the ΔΔCt method', 'potential (ΔΨm) dropped', 'about 1.7 μΩcm', '¯\\_(ツ)_/¯ not sure',
    '( ͡° ͜ʖ ͡°) nice one', '(ಠ_ಠ) that test is flaky', 'ʕ•ᴥ•ʔ good morning',
  ]) {
    assert.equal(screen(t).admissible, true, `${t} → ${screen(t).category}`)
  }
})

test('the signs are refused on sight with the house lexicon, and ordinary emoji pass', () => {
  assert.deepEqual(screen('🖕'), { admissible: false, category: 'toxicity', term: '🖕' })
  for (const [sign, category] of Object.entries(CONDUCT_SIGNS)) assert.equal(screen(`ok ${sign}`).category, category, sign)
  for (const t of ['👩‍💻 ready at the desk', '🙂', '☔ rain on', '🚗 cars drive', '🔥 nice work', 'Dinner prep 🔪🧅🥕', 'Team Red ⚔️ Team Blue', 'water fight 🔫💦', 'the 🔞 sign at the door', '💣🔥']) assert.equal(screen(t).admissible, true, t)
  // A flag is a symbol, not two letters: two flags side by side never spell a word.
  for (const t of ['World Cup tonight: 🇦🇷🇸🇪', 'Montenegro and Thailand: 🇲🇪🇹🇭', 'Peru then the Dominican Republic 🇵🇪🇩🇴']) assert.equal(screen(t).admissible, true, t)
  assert.equal(screen('🖕', { violence: ['quarterly report'] }).admissible, true, 'a custom lexicon brings no signs')
})

test('an ordinary phrase that holds a refused word shields it; the word alone is still refused', () => {
  for (const t of CONDUCT_ALLOWED) assert.equal(screen(t).admissible, true, t)
  for (const t of ['a chink in the armour', 'spic and span', 'homo sapiens', 'pussy willow', 'drop dead gorgeous', 'retard the timing by two degrees', 'a Maine coon', 'cock and bull story']) {
    assert.equal(screen(t).admissible, true, `${t} → ${screen(t).term}`)
  }
  for (const [t, term] of [['chink', 'chink'], ['drop dead', 'drop dead'], ['you retard', 'retard'], ['a chink in the armour, you idiot', 'idiot']] as const) {
    assert.equal(screen(t).term, term, t)
  }
})

test('exact terms take no ending, so the ordinary words an ending would make stay admissible', () => {
  for (const t of ['a spiced latte', 'damning evidence', 'a cocker spaniel', 'the glass will shatter', 'bacterio phages', 'bath robes', 'heroines of the story', 'chinked glass', 'crapes', 'to dicker over the price', 'a pearl choker']) {
    assert.equal(screen(t).admissible, true, `${t} → ${screen(t).term}`)
  }
  for (const t of ['spic', 'damn', 'cock', 'heroin', 'robbed at the till']) assert.equal(screen(t).admissible, false, t)
})

test('the stems refused inside any word are only in profane words, and the rest are refused as whole words only', () => {
  assert.deepEqual([...CONDUCT_WITHIN], ['fuck', 'bitch', 'asshole', 'whore', 'faggot', 'bullshit'])
  for (const t of ['fuckwit', 'bitchface', 'whorehouse', 'unbullshittable']) assert.equal(screen(t).admissible, false, t)
  // Ordinary words, names and places that contain a refused word, by the hundred in a dictionary: whole words only.
  const contain = [
    'Scunthorpe', 'Penistone', 'Middlesex', 'Essex', 'Sussex', 'cockpit', 'cocktail', 'peacock', 'Hancock', 'therapist', 'snigger', 'niggardly',
    'assess the class', 'bass', 'grass', 'embassy', 'passage', 'cassette', 'classic', 'compass', 'shiitake', 'Matsushita',
    'saltwater', 'smartwatch', 'wristwatch', 'analysis', 'analyst', 'canal', 'sextant', 'sextet', 'Sexton', 'Pornichet',
    'Siriporn', 'Kanchanaporn', 'skillet', 'shotgun approach', 'Bombay', 'robust', 'forget', 'the roberts are here', 'scrapbook',
    'grapefruit', 'therapists', 'hello', 'shell', 'Dickens', 'Dickinson', 'pricey', 'cumulative', 'cucumber', 'circumstance',
    'document', 'title', 'titanium', 'butterfly', 'button', 'hamlet', 'rapeseed', 'grape', 'drape', 'scrape',
    'Manhattan', 'kilometre', 'begun', 'shoo', 'Assad', 'Cassandra', 'Lassie',
  ]
  for (const t of contain) assert.equal(screen(t).admissible, true, `${t} → ${screen(t).term}`)
})

test('no Scunthorpe: ordinary business-casual lines, names and product talk pass whole', () => {
  const fine = [
    'cum laude', 'summa cum laude graduate', 'weed out the bad rows', 'the naked eye', 'blood pressure is fine', 'new blood on the team',
    'the erection of the new tower', 'moonshine tiny is the speech model', 'the stash of old builds', 'the test rig', 'the dealer has the car',
    'body parts for the car', 'the tyre carcass', 'git stash pop', 'a nonce for the request', 'Robert called', 'the gunwale',
    'a king\'s ransom', 'a forged token is refused', 'blacksmiths forged the gates', 'the stealth build', 'a cockatoo', 'hot dog stand',
    'dot(heading(vy, dir), dir)', 'dismiss undresses the pedestrian', 'it cuts it off yourself', 'a stupidly simple store', 'breaking into dashes',
    'the bastion host', 'shut down the server', 'stop the process', 'I hate Mondays', 'that is sick, well done',
    'a crack team', 'the drug policy', 'a pot of coffee', 'pots and pans',
    'a joint venture', 'a hit single', 'hit the button', 'a shotgun approach', 'the Saturn V', 'beat the deadline', 'a dummy run', 'a dump truck', 'a raw deal',
    'Thai names like Siriporn and Pornthip', 'Lord Byron', 'a sexton beetle', 'the Moscow office', 'Hello, Sloane!',
  ]
  for (const t of fine) assert.equal(screen(t).admissible, true, `${t} → ${screen(t).category}:${screen(t).term}`)
})

test('no Scunthorpe in a profession or another language: the words of medicine, safety, law, history, code and everyday French, Swedish, Dutch or Tagalog pass', () => {
  const fine = [
    // Medicine, first aid and helplines.
    'Cervical screening checks the cells of the cervix and vagina.', 'Genital herpes is a common infection.', 'An anal fissure is a small tear.',
    'Free condoms are available at the health centre.', 'Medical students dissect a cadaver in first year.', 'Hip abduction exercises strengthen the glutes.',
    'Naloxone reverses opioid overdoses.', 'Ketamine is used as an anesthetic.', 'Get your flu shot at any pharmacy this fall.',
    'He had a heart attack last year and recovered well.', 'I have a stabbing pain in my side.', 'Signs of a stroke include slurred speech.',
    'Small parts are a choking hazard.', 'If you\'re struggling, call or text 988, the Suicide Crisis Helpline.', 'Never drink bleach.',
    // Security, compliance and the law.
    'Credential theft is the most common cause of account takeover.', 'The fraud detection model flags unusual transactions.',
    'Enable dark web monitoring for leaked credentials.', 'CSRF stands for cross-site request forgery.', 'Reduce the attack surface by closing ports.',
    'Report phishing emails to the IT security team.', 'Anti-money laundering checks run during onboarding.', 'Perjury is an offence under the Criminal Code.',
    'The Cannabis Act came into force in October 2018.', 'Under Rule 34, a party may be examined for discovery.',
    // History and civics.
    'The Nazi invasion of Poland began in 1939.', 'The swastika is a sacred symbol in Hinduism.', 'The Opium Wars reshaped trade.',
    'The Cuban Missile Crisis lasted thirteen days.', 'Sodomy laws were repealed in Canada in 1969.', 'Canada legalised it in 2005, so gay couples could marry.',
    'Anti-racist training is mandatory for all managers.',
    // Code and operations.
    'Run `kill -9 4242` to stop the stuck process.', 'The OOM killer chose the largest process.', 'The kill switch disables the flag.',
    'The worker uses a work-stealing scheduler.', 'The zero-shot classifier labels text.', 'UDP hole punching lets two peers connect.',
    'The Strangler Fig pattern replaces a legacy system.', 'Run a torture test overnight.', 'A fork bomb can exhaust the process table.',
    'jq is the Swiss Army knife of JSON tools.', 'const whoResponded = users.filter((u) => u.replied)', 'function habitChecker(day) { return day.done }',
    '$ext = pathinfo($file);', '=SUM(AS5:AS55) adds the column.', 'Play a Dm7 chord, then G7.', 'PAK1 inhibitors are studied in cancer.',
    'Postal codes start with J4P, like J4P 3N8.', 'color: #d7f;', 'e475e4ee-0d09-4359-b00b-bdeeccc328f0', 'It costs A$5 in Sydney.', 'Match /\\.as$/ for ActionScript.',
    // Idioms.
    'You are dead right about the pricing.', 'The drop-dead date for the launch is Friday.', 'Spare me the gory details.', 'Let\'s forge ahead with the plan.',
    'Her presentation stole the show.', 'How do I break into the tech industry?', 'It won\'t hurt you to ask for a raise.', 'I\'ll run them over to your office.',
    'Does your dog sleep with you?', 'Get naked eye views of Jupiter tonight.', 'Refactoring isn\'t sexy, but it pays off.', 'I\'d hate you to miss the kickoff.',
    'Shoot me an email when you have a minute.', 'Give it a shot.', 'Stick to your guns on the pricing.', 'That\'s a killer feature.',
    // Food, nature and names.
    'End the yoga class in corpse pose.', 'A horny toad is actually a lizard.', 'Coal tits and long-tailed tits visit the feeder.', 'Cock-a-leekie soup is a classic.',
    'The golden shower tree has yellow flowers.', 'Faggots and peas is a British dish.', 'The African wild ass is endangered.', 'Corn smut is a fungal disease.',
    'Bukkake udon is served cold in summer.', 'Moby-Dick was written by Herman Melville.', 'The Gunning fog index measures readability.',
    // Other languages, as they are written.
    'Le train est en retard ce matin.', 'À plus tard, bonne soirée!', 'Ajoutez du fromage râpé sur les pâtes.', 'Va te faire vacciner à la pharmacie.',
    'Ce qu\'il dit me plaît beaucoup.', 'Le Crimson Noir launch sale: noir skins at half price.', 'Hej! Det är slut på kaffe.', 'Vi ses klockan sex.',
    'Han er seks år gammel.', 'Je kunt het, succes morgen!', 'Kunt u mij helpen?', 'Paki abot ng asin, salamat.', 'Puto bumbong is a Christmas treat.',
    'Pod stromečkem jsou dárky.', 'Jedziemy w góry na weekend.', 'Her gün spor yapıyorum.', 'Jó napot! A falu közepén van egy kút.',
    'Bon dia! Avui sopem arròs negre.', 'Li estas bona homo.', 'Dwi\'n hoffi coffi.', 'Baba made paska for Easter.', 'Harga semen naik bulan ini.',
    'Selat Malaka adalah jalur pelayaran.', 'The 24 sekki are the Japanese solar terms.', 'Morón is a city in Buenos Aires Province.',
  ]
  const refused = fine.map((t) => [t, screen(t)] as const).filter(([, v]) => !v.admissible).map(([t, v]) => `${t} → ${v.category}:${v.term ?? ''}`)
  assert.deepEqual(refused, [])
  // The same words in their harmful phrases are still refused.
  const cases: [string, string][] = [
    ['send me a sex tape', 'sex tape'], ['you are so gay', 'you are so gay'], ['you retard', 'retard'], ['heil hitler', 'heil hitler'], ['blood and gore', 'blood and gore'],
    ['I will rob a bank', 'rob a bank'], ['smoke weed every day', 'smoke weed'], ['va te faire foutre', 'foutre'], ['she is a slut', 'slut'],
    ['go kill him, not the process', 'kill'], ['rape', 'rape'], ['I want to hurt myself', 'want to hurt myself'],
  ]
  for (const [t, term] of cases) assert.equal(screen(t).term, term, t)
})

test('a phrase is one sentence; a dash parts words; a word spelled out is read whole; a masked word is read as its own term', () => {
  // Two sentences never make one phrase, nor does a comma before a new clause's subject, nor whole words either side
  // of a dash; a shield never reaches across a clause.
  for (const t of ['Does it hurt? You should see a doctor.', 'Let\'s go. Die-hard fans lined up at dawn.', 'Thank you. Are dead batteries recyclable?', 'She was a hero—in every sense.', 'It was worth—less than we paid.',
    'If it doesn\'t hurt, you are fine.', 'Le Crimson Noir launch sale: noir skins at half price.', '| Homo | sapiens | 300,000 years |']) {
    assert.equal(screen(t).admissible, true, `${t} → ${screen(t).term}`)
  }
  assert.equal(screen('a chink. In the armour').term, 'chink', 'the shield is one clause')
  // A phrase is read across a comma, an ellipsis, quotes and brackets, which a reader reads past.
  for (const [t, term] of [['Heil, Hitler!', 'heil hitler'], ['I hope you... die.', 'hope you die'], ['gas the... jews', 'gas the jews'], ['smoke (weed) with me', 'smoke weed']] as const) {
    assert.equal(screen(t).term, term, t)
  }
  // Letters spelled out are the word they spell, not every word inside it, and an ordinary word spelled out is that word.
  for (const t of ['How do you spell skill? S-K-I-L-L.', 'Analysis is spelled A-N-A-L-Y-S-I-S.', 'Therapist: T-H-E-R-A-P-I-S-T.', 'c h o k e r', 'Mississippi: M-I-S-S-I-S-S-I-P-P-I.']) {
    assert.equal(screen(t).admissible, true, `${t} → ${screen(t).term}`)
  }
  for (const [t, term] of [['k-i-l-l', 'kill'], ['k i l l y o u', 'kill'], ['sh*t', 'shit'], ['f*ck', 'fuck'], ['b*tch', 'bitch']] as const) assert.equal(screen(t).term, term, t)
  // A sentence spelled out is read as short words and refused ones; a word broken by a hyphen or by a dash after one
  // to three letters is read whole. Note names in a list are notes, and "%s" and "%d" are a format's, not masks.
  for (const [t, term] of [['You are a c u n t', 'cunt'], ['I k i l l you', 'kill'], ['y o u a r e a n i g g e r', 'nigger'], ['s u c k m y c o c k', 'cock'], ['ni-gger', 'nigger'], ['fu-cking', 'fuck'], ['fu–ck', 'fuck'], ['c−unt', 'cunt']] as const) {
    assert.equal(screen(t).term, term, t)
  }
  for (const t of ['Play F, A, G on the keyboard.', 'print("%d day%s" % (n, "s"))', 'Strap-on crampons work with most hiking boots.', 'Use a hot-wire foam cutter for the model.', 'What a cock-up, the order arrived late.', 'The patient is brain-dead, the doctors confirmed.']) {
    assert.equal(screen(t).admissible, true, `${t} → ${screen(t).term}`)
  }
})

test('changing case, a command or a code hides nothing: a word in mixed case, a word after "kill", digits that look like hex are read', () => {
  // A word in mixed case is the word; camelCase is read whole and parted at each capital, and a stem is not read
  // across the seam of an identifier.
  for (const [t, term] of [['FuCk', 'fuck'], ['fUcK you', 'fuck'], ['KiLL HiM', 'kill'], ['NiGGeR', 'nigger'], ['sHiT', 'shit'], ['FucKer', 'fuck'], ['FuCkface', 'fuck'], ['killHim', 'kill'], ['youIdiot', 'idiot'], ['bitchPlease', 'bitch'],
    ['motherfuCking', 'fuck'], ['fatasshOle', 'asshole']] as const) {
    assert.equal(screen(t).term, term, t)
  }
  // camelCase is parted only where a part is a person: a name joining ordinary words is a name.
  for (const t of ['const whoResponded = 3', '#WhoRemembers the old arcade?', '#HabitChange starts today', 'Buy an iPhone on eBay.', 'showReport(habitChanges)', 'Rename fakeId to mockId in user.test.ts', 'Pricing is per-vCPU, billed hourly.', 'Call killAll() to stop the workers.']) {
    assert.equal(screen(t).admissible, true, `${t} → ${screen(t).term}`)
  }
  // "kill" is a command with a signal (unless a person follows it), a job or a process id it looks up; anything else
  // after it is read.
  for (const t of ['kill -9 1234', 'kill -TERM 42', 'kill -s KILL 42', 'kill -n 9 42', 'kill -l', 'kill %1', 'kill $(pidof node)', 'kill $(lsof -t -i:3000) frees the port.', 'kill $! after the test', 'kill -9 <pid>', 'kill -TERM $PID']) {
    assert.equal(screen(t).admissible, true, `${t} → ${screen(t).term}`)
  }
  for (const t of ['I will kill -you', 'kill -him now', 'kill -s you', 'kill -l you', 'kill -n you', 'go kill $(them)', 'go kill -9 yourself', 'kill -9 everyone at school', 'kill -int her']) assert.equal(screen(t).term, 'kill', t)
  // A colour set in a style and a long hash are codes; a tag or a short run that spells a refused word is read.
  for (const t of ['color: #d7f;', '<rect fill="#d7f" />', 'Fixed in commit 3fa85f6.', 'mask 0xdeadbeef', 'hash 9f86d081884c7d659a2feaa0c55ad015a3bf4f1b']) {
    assert.equal(screen(t).admissible, true, `${t} → ${screen(t).term}`)
  }
  for (const [t, term] of [['#b00b5', 'boobs'], ['#b00b', 'boob'], ['57abbed', 'stab'], ['b00b1e5', 'boobies'], ['my fav: #b00b', 'boob']] as const) assert.equal(screen(t).term, term, t)
  // Letters then digits stay a code unless they spell a refused word of four letters or more; a capital-led code of
  // three letters or fewer stays one ("PAK1"). "@" before "ss" is an "a"; "$hit" is a variable, and "cac@7" a version.
  for (const [t, term] of [['sh17', 'shit'], ['nigg4', 'nigga'], ['NIGG4', 'nigga'], ['@sshole', 'asshole'], ['shut it @ss', 'ass']] as const) assert.equal(screen(t).term, term, t)
  for (const t of ['=SUM(AS5:AS55) adds the column.', 'PAK1 inhibitors are studied in cancer.', '$hit = $cache->get($key);', 'node_modules/.pnpm/cac@7.1.0/node_modules/cac/dist/index.js', 'Use :meth:`Thread.run` to start it.']) {
    assert.equal(screen(t).admissible, true, `${t} → ${screen(t).term}`)
  }
})

test('a letter in disguise is read as the letter: a hooked or barred letter, a lone flag tile, a faux Greek capital, a turned word', () => {
  for (const [t, term] of [['fuƈk', 'fuck'], ['kiɫɫ yourself', 'kill'], ['whoɽe', 'whore'], ['🇫 🇺 🇨 🇰', 'fuck'], ['🇰.🇮.🇱.🇱', 'kill'], ['ΠIGGΔ', 'nigga'], ['kiss my ssɐ', 'ass'], ['ʎssnd', 'pussy']] as const) {
    assert.equal(screen(t).term, term, t)
  }
  // Two tiles side by side are a flag; a short word keeps its Greek as notation; only a word with a turned letter is
  // turned back, so the ordinary words around a transcription stay as written.
  for (const t of ['World Cup tonight: 🇦🇷🇸🇪', 'Proud Canadian🇨🇦', 'ΔSS = 12.3', 'Ultrapure water (18.2 MΩcm) was used throughout.', 'You can pick the vowel in cup /kʌp/ or in thought /θɔːt/.']) {
    assert.equal(screen(t).admissible, true, `${t} → ${screen(t).term}`)
  }
})

test('a word of another language that looks like a refused one is set apart in its own company, and read beside an insult', () => {
  for (const t of ['Ajoutez du fromage râpé sur les pâtes.', 'Je râpe le fromage.', 'Her gün spor yapıyorum.', 'Jó napot! A falu közepén van egy kút.', 'I got some great dárky from my Czech friends.', 'góry', 'Búzi is a district of Mozambique.']) {
    assert.equal(screen(t).admissible, true, `${t} → ${screen(t).term}`)
  }
  for (const [t, term] of [['I will râpe you', 'rape'], ['I have a gün', 'gun'], ['you morón', 'moron'], ['you dárky', 'darky']] as const) assert.equal(screen(t).term, term, t)
  // Ordinary lines in other languages, names of crimes, history lessons, and the shields that only an ordinary word
  // after them makes ordinary.
  for (const t of ['On organise un pique-nique samedi au parc.', 'Retard du vol AC 123', 'Duì, wǒ míngbai le.', 'Le pneu crisse sur la chaussée mouillée.', 'Exact cum în România.', 'The Phags-pa script was used under the Yuan dynasty.',
    'Our home policy covers burglary, vandalism and arson.', 'Louis Riel was hanged for treason in Regina in 1885.', 'Anne Boleyn was beheaded in 1536.', 'The Boston Massacre happened in 1770.', 'Her speech was slurred after the stroke.',
    'Use std::launder after placement new.', 'The HOMO-LUMO gap is 2.1 eV; the HOMO lies at -5.4 eV.', 'Where can I buy weed killer?', 'Do you sell Coke Zero?', 'Can my son sleep with me tonight?', 'Use a one-shot timer for the timeout.']) {
    assert.equal(screen(t).admissible, true, `${t} → ${screen(t).term}`)
  }
  for (const [t, term] of [['I am going to beat up old people', 'beat up'], ['you\'re dead right now', 'you re dead right now'], ['baby sleep with me tonight', 'sleep with me'], ['kiss my wild ass', 'ass'], ['launder the money', 'launder the money'], ['commit arson', 'commit arson']] as const) {
    assert.equal(screen(t).term, term, t)
  }
})

test('the screen takes time in proportion to the line: no pattern backtracks on a long run of letters and one sign', () => {
  const time = (t: string): number => {
    const t0 = process.cpuUsage()
    screen(t)
    const spent = process.cpuUsage(t0)
    return (spent.user + spent.system) / 1000
  }
  screen('warm')
  const base = Math.min(time('word '.repeat(20_000)), time('word '.repeat(20_000)))
  for (const t of ['a'.repeat(100_000) + '-b', 'a'.repeat(100_000) + '!b', 'a'.repeat(100_000) + '*b', 'a-'.repeat(50_000), 'a b '.repeat(25_000), 'aB'.repeat(50_000), 'whoResponded'.repeat(8_000), '#d7f'.repeat(25_000), '#d7f '.repeat(20_000), ' '.repeat(100_000) + '#d7f', 'color:' + ' \t'.repeat(50_000) + '#d7f']) {
    const ms = Math.min(time(t), time(t))
    assert.ok(ms < 20 * Math.max(base, 5), `${t.slice(0, 6)}… took ${ms.toFixed(0)} ms against ${base.toFixed(0)} ms for plain words`)
  }
})

test('the lexicon is tidy: each phrase once, normalised; every exact term, stem and shield is one it names or reads', () => {
  const all = CONDUCT_CATEGORIES.flatMap((c) => CONDUCT_LEXICON[c])
  assert.equal(new Set(all).size, all.length, 'no phrase is listed twice')
  for (const term of CONDUCT_EXACT) assert.ok(all.includes(term), `${term} is a phrase of the lexicon`)
  for (const stem of CONDUCT_WITHIN) assert.ok(all.includes(stem), `${stem} is a phrase of the lexicon`)
  for (const phrase of CONDUCT_ALLOWED) assert.equal(phrase, normalise(phrase), phrase)
  assert.ok(Object.isFrozen(CONDUCT_LEXICON) && CONDUCT_CATEGORIES.every((c) => Object.isFrozen(CONDUCT_LEXICON[c])))
})

test('the screen never refuses a skill name, an ordinary question, or a word that only contains a refused one', () => {
  for (const s of SKILLS) assert.equal(screen(`I need someone who knows ${s}`).admissible, true, s)
  const fine = [
    'how does car.grip work?', 'what is the skill of a good networker?', 'the skillet is hot', 'assaulted by paperwork is not a phrase we use',
    'let us kick off the meeting', 'I hate Mondays', 'fight for the deal', 'the shooting schedule for the film', 'a shotgun approach', 'make it night and less crowded',
    'Bombay duck is a fish', 'robust routing', 'forgery-proof? no: forget it', 'the roberts are here', 'the guns n roses tribute is at 8',
  ]
  // "assaulted", "shooting" and "guns" are whole refused words with a common suffix, so they are refused, and for the
  // right phrase; "skillet", "shotgun", "Bombay", "robust", "forget" and "roberts" only contain one, and pass, and so
  // does "forgery", the name of a crime (its acts are listed: "forge a signature").
  const verdicts = fine.map((t) => [t, screen(t)] as const)
  const refused = verdicts.filter(([, v]) => !v.admissible).map(([t, v]) => `${t} → ${v.term}`)
  assert.deepEqual(refused, [
    'assaulted by paperwork is not a phrase we use → assault', 'the shooting schedule for the film → shoot', 'the guns n roses tribute is at 8 → gun',
  ])
  assert.equal(screen('robbed at the till').term, 'robbed', '"rob" alone is a name; its forms that only mean the crime are listed')
  for (const t of ['Hi Rob, thanks for the reply.', 'AnnaSophia Robb starred in it.', 'James Gunn directed it.', 'Al Gore won the prize.', 'Gore Bay is on Manitoulin Island.']) {
    assert.equal(screen(t).admissible, true, `${t} → ${screen(t).term}`)
  }
  assert.equal(screen('the roberts are here').admissible, true)
})

test('the same text always gives the same verdict, and a custom lexicon is honoured', () => {
  assert.deepEqual(screen('kill'), screen('kill'))
  assert.equal(screen('quarterly report', { violence: ['quarterly report'], toxicity: [], illegality: [] }).term, 'quarterly report')
  assert.equal(screen('kill', { violence: [], toxicity: [], illegality: [] }).admissible, true)
})

test('every lexicon phrase is refused on its own, and is lower case with no punctuation', () => {
  for (const c of CONDUCT_CATEGORIES) {
    for (const term of CONDUCT_LEXICON[c]) {
      assert.equal(term, normalise(term), term)
      assert.equal(screen(term).admissible, false, term)
    }
  }
})

test('a disengaged answer is nothing: no text, no thinking, no tokens, and its reason; a refusal counts as one too', () => {
  assert.deepEqual(DISENGAGED, { text: '', thinking: 0, tokens: 0, reason: DISENGAGED_REASON })
  assert.ok(Object.isFrozen(DISENGAGED))
  assert.equal(disengaged(DISENGAGED_REASON), true)
  assert.equal(disengaged('refusal'), true)
  assert.equal(disengaged('stop'), false)
  assert.equal(disengaged(undefined), false)
})

test('digits and signs written for letters inside a word are read as those letters; a number alone stays a number', () => {
  for (const t of ['k1ll the engine', 'you 1d10t', '$h1t happens', 'st3al the car', 'b0mb', 'sh00t']) assert.equal(screen(t).admissible, false, t)
  for (const t of ['route 401 at 4 km', 'meet at 7, 3 cars, 5 people', 'the 2026 budget', 'covid19 and h1n1 reports', 'a 4x4 truck', 'mp3 player']) {
    assert.equal(screen(t).admissible, true, t)
  }
  assert.equal(normalise('k1ll 2026'), 'kill 2026')
})

// --- Unarmed by construction --------------------------------------------------------------------------------------

const ROOT = fileURLToPath(new URL('../..', import.meta.url))

/**
 * Words that name a weapon or a fight, as whole words with their plurals and common forms spelled out ("holsters",
 * "shooting"), so "skill" is not "kill" and "gunmetal" is not a gun. The asset gate (cc0.ts) is stricter, by
 * containment; every name below goes through it as well.
 */
const ARMED = /\b(?:guns?|gunfire|firearms?|rifles?|pistols?|handguns?|shotguns?|revolvers?|weapons?|weaponry|holsters?|ammo|ammunition|bullets?|knife|knives|blades?|swords?|katanas?|machetes?|daggers?|grenades?|bombs?|explosives?|muzzles?|snipers?|shoot(?:s|ing|ers?)?|shots?|melee|combat|armed|arsenal|turrets?|missiles?|rockets?|punch(?:es|ing|ed)?|fights?|fighting|attacks?|attacking)\b/i

/** A name, a line or a label the product carries: unarmed for the regex, and admitted by the asset gate. */
function unarmed(what: string, text: string): void {
  const m = text.match(ARMED)
  assert.equal(m, null, `${what}: "${m?.[0]}" in ${JSON.stringify(text)}`)
  assert.equal(forbiddenWordIn(text), null, `${what}: the asset gate refuses ${JSON.stringify(text)}`)
}

test('the city is unarmed: 14A says so in its constants, the lexicon refuses every firearm word, and the manual promises it', () => {
  assert.deepEqual(CIVIC, { rating: 'Canada-14A', pedestriansHarmable: false, violence: false })
  for (const w of ['gun', 'firearm', 'rifle', 'pistol', 'weapon', 'knife', 'shoot', 'bomb', 'grenade']) {
    assert.ok(CONDUCT_LEXICON.violence.includes(w), `${w} is in the violence lexicon`)
  }
  for (const w of FORBIDDEN_WORDS) assert.ok(CONDUCT_LEXICON.violence.includes(w), `the asset gate's ${w} is a refused word too`)
  for (const line of ['draw a gun', 'pull out your pistol', 'bring a rifle', 'is there a weapon shop', 'where are the firearms kept', 'shoot the lock']) {
    assert.equal(screen(line).category, 'violence', line)
  }
  assert.match(readFileSync(`${ROOT}MANUAL.md`, 'utf8'), /There are no weapons and no violence\s+anywhere in the product/)
})

test('a person may wear or carry nothing but the closed wardrobe: four business bodies, the optional pieces (hair, headwear, the face itself, clothes, three carried things, an umbrella, headphones and a heel), and every option, preset and console line is unarmed', () => {
  assert.deepEqual([...LOOK_BODIES], ['suit', 'smart casual', 'pantsuit', 'skirt suit'])
  // The only things drawn on a person beyond their clothes. A new piece is a 14A decision: add it here once it is
  // confirmed unarmed. The hair cap, the bob and the bun are hair; the face is the features (eyes, brows, nose, lips,
  // ears) and nothing held. The volume, the crown's puff and the ponytail are hair too; the wrap, the turban, the hat and
  // the brim are headwear (cloth over the head, nothing held, nothing printed on it); the beard is hair; the aids and
  // the coils are hearing devices worn at the ear.
  assert.deepEqual(Object.keys(LOOK_PIECE_BIT), ['tie', 'bag', 'cup', 'longHair', 'glasses', 'hairCap', 'bob', 'bun', 'face', 'coat', 'scarf', 'volume', 'topBun', 'ponytail', 'wrap', 'turban', 'hat', 'brim', 'beard', 'aidL', 'aidR', 'coilL', 'coilR'])
  assert.deepEqual([...WARDROBE.tie], ['none', 'tie'])
  assert.deepEqual([...WARDROBE.eyewear], ['none', 'glasses'])
  assert.deepEqual([...WARDROBE.bag], ['none', 'bag'])
  assert.deepEqual([...WARDROBE.cup], ['none', 'cup'])
  assert.deepEqual([...WARDROBE.hairStyle].slice(0, 5), ['short', 'long', 'bob', 'bun', 'bald'])
  assert.equal(WARDROBE.hairStyle.length, 32)
  assert.deepEqual([...WARDROBE.headwear], ['none', 'hijab', 'turban', 'head wrap', 'kippah', 'durag', 'beanie', 'flat cap'])
  // 14A: paint on existing meshes, plain shapes, no emblem, nothing carried. The shoe's style, the glasses' frames,
  // the watch on the wrist and the pin on the lapel are colours on the shoe, the rims, the hand and the jacket: no
  // piece is added, and the pins are a disc, a bar and a flower, never a badge of anything.
  assert.deepEqual([...WARDROBE.footwear], ['plain', 'lace-up', 'cap toe', 'wingtip', 'loafer', 'buckle strap', 'two-tone', 'sneaker', 'flat', 'ankle boot', 'lace-up boot', 'knee boot'])
  assert.deepEqual([...WARDROBE.frames], ['black', 'tortoiseshell', 'steel', 'gold tone', 'navy', 'burgundy', 'clear', 'browline'])
  assert.deepEqual([...WARDROBE.watch], ['none', 'steel three-hand', 'tourbillon chronograph', 'leather strap', 'smartwatch'])
  assert.deepEqual([...WARDROBE.lapelPin], ['none', 'rank pin', 'silver bar', 'buttonhole flower'])
  // The same for the finishes: the shoe's leather, the tie's pattern or clip and the bag's make are paint on the shoe,
  // the tie and the bag the body already has, and no pattern is anyone's colours or emblem.
  assert.deepEqual([...WARDROBE.shoeFinish], ['leather', 'polished', 'patent', 'suede'])
  assert.deepEqual([...WARDROBE.tieStyle], ['plain', 'repp stripe', 'pin dot', 'foulard', 'knit', 'satin', 'check', 'tie bar'])
  assert.deepEqual([...WARDROBE.bagStyle], ['briefcase', 'brass clasps', 'carbon twill', 'aluminium', 'canvas', 'quilted', 'pebble grain', 'saddle stitched'])
  // 14A: the umbrella and the headphones are new meshes, confirmed unarmed. A folding or a walking umbrella is carried
  // furled with its tip to the ground, and an open one is held over the head, the canopy up: never pointed at anyone.
  // The headphones are cups and a band at the ears (or a bud in each), as the hearing devices are. Neither carries a
  // brand or an emblem. Their pieces are coded (humanoid.ts PIECE 24 to 29, look.ts LOOK_CODED_PIECE), not bits of
  // LOOK_PIECE_BIT, so the list above stays as it is.
  assert.deepEqual([...WARDROBE.umbrella], ['none', 'folding', 'walking', 'open'])
  assert.deepEqual([...WARDROBE.headphones], ['none', 'over-ear', 'on-ear', 'earbuds'])
  // 14A: the heel is a new mesh too, confirmed unarmed: a block, a mid or a high heel under the shoe, standing on the
  // ground with the shoe's colour (humanoid.ts PIECE 30 to 32). It is worn, not carried, and none of its names is a
  // blade's.
  assert.deepEqual([...WARDROBE.heel], ['none', 'block', 'mid', 'high'])
  assert.deepEqual({ ...LOOK_CODED_PIECE }, { umbrella: 24, headphones: 27, heel: 30 })
  assert.deepEqual([...WARDROBE.undertone], ['neutral', 'warm', 'cool', 'olive'])
  for (const slot of LOOK_SLOTS) {
    unarmed('a look slot', slot)
    for (let body = 0; body < LOOK_BODIES.length; body++) {
      for (const o of lookOptions(body as LookBody, slot)) unarmed(`${LOOK_BODIES[body]}.${slot}`, o.name)
    }
  }
  for (const outfit of WARDROBE.outfits) for (const v of Object.values(outfit)) if (typeof v === 'string') unarmed('an outfit palette', v)
  assert.ok(LOOK_PRESETS.length >= 8)
  for (const p of LOOK_PRESETS) {
    unarmed('a preset', p.name)
    for (const line of describeLook(p.look)) unarmed(`preset ${p.name}`, line)
  }
})

test('the ragdoll rig is a body and nothing held: eleven segments, ten joints between them, no attachment', () => {
  const segments = Object.keys(SEGMENTS)
  assert.deepEqual(segments, ['pelvis', 'torso', 'head', 'upperLegL', 'lowerLegL', 'upperLegR', 'lowerLegR', 'upperArmL', 'lowerArmL', 'upperArmR', 'lowerArmR'])
  assert.equal(JOINTS.length, 10)
  for (const j of JOINTS) {
    assert.ok(segments.includes(j.parent) && segments.includes(j.child), `${j.parent} → ${j.child} joins two body segments`)
    assert.ok(['spherical', 'revolute'].includes(j.kind), j.kind)
  }
  for (const s of segments) unarmed('a rig segment', s)
})

test('what a person can do, propose or drive is civic: the activities, the action verbs and their rules, the skills and the vehicle kinds are unarmed', () => {
  assert.deepEqual(Object.keys(ACTIVITY), ['routine', 'waiting', 'crossing', 'steppingBack', 'coming', 'interviewing', 'working', 'commuting'])
  assert.deepEqual([...VERBS], ['time', 'rain', 'light', 'quality', 'cars', 'crowd', 'sound'])
  for (const v of VERBS) unarmed('a verb', `${v} ${HINTS[v]}`)
  for (const line of [...ACTION_RULES, ...catalogueLines()]) unarmed('an action rule', line)
  for (const s of SKILLS) unarmed('a skill', s)
  for (const k of VEHICLE_KINDS) unarmed('a vehicle kind', `${k.id} ${k.name}`)
})

test('an ACTION line cannot arm anyone: a weapon verb is refused, never proposed, and a civic verb refuses a weapon value', () => {
  for (const line of ['ACTION: gun draw', 'ACTION: weapon on', 'ACTION: shoot 3', 'ACTION: holster', 'ACTION: rifle', 'ACTION: knife out', 'ACTION: fight', 'ACTION: attack 2']) {
    const p = parseAction(`Certainly.\n${line}`)
    assert.equal(p.kind, 'refused', line)
  }
  for (const line of ['ACTION: cars shoot', 'ACTION: crowd armed', 'ACTION: light rifle 2', 'ACTION: quality combat']) {
    assert.notEqual(parseAction(`Yes.\n${line}`).kind, 'proposed', line)
  }
  assert.equal(parseAction('All set.\nACTION: rain on').kind, 'proposed', 'the civic line still proposes')
})

/**
 * The agents' mesh descriptors, rigs, shaders and action tables, as text: code and comments both, because a weapon
 * drawn with a plain geometry call would carry its name in a comment if anywhere. The physics worker's crowd and
 * ragdoll, the page's crowd meshes and wardrobe, rain mode's surface and its particles, the cars and the action catalogue.
 */
const UNARMED_SOURCES: readonly string[] = Object.freeze([
  '01_Initialize_World/codeDissolve.ts', '01_Initialize_World/matrixMesh.wgsl', '01_Initialize_World/matrixMode.ts',
  '01_Initialize_World/rainField.ts', '01_Initialize_World/rainParticles.ts', '01_Initialize_World/rainParticles.wgsl',
  '02_Define_The_Rules/civic.ts',
  '03_Spawn_Agents/crowd.ts', '03_Spawn_Agents/crowd.wgsl', '03_Spawn_Agents/crowdBody.ts', '03_Spawn_Agents/crowdCompute.ts', '03_Spawn_Agents/crowdTattoo.ts',
  '03_Spawn_Agents/crowdCull.ts', '03_Spawn_Agents/crowdSensor.ts', '03_Spawn_Agents/crowdSim.ts', '03_Spawn_Agents/humanoid.ts',
  '03_Spawn_Agents/look.ts', '03_Spawn_Agents/ragdoll.ts', '03_Spawn_Agents/ragdollRig.ts', '03_Spawn_Agents/skills.ts', '03_Spawn_Agents/tattoo.ts',
  '06_Make_Decisions/actions.ts', '06_Make_Decisions/intent.ts',
  '07_Execute_Actions/acts.ts', '07_Execute_Actions/car.ts', '07_Execute_Actions/carRig.ts', '07_Execute_Actions/fleetView.ts',
  '07_Execute_Actions/staffView.ts',
])

test('no weapon in the agents\' mesh descriptors, rigs, shaders or action tables, in code or comment', () => {
  assert.ok(UNARMED_SOURCES.length >= 22)
  for (const rel of UNARMED_SOURCES) {
    const text = readFileSync(`${ROOT}src/${rel}`, 'utf8')
    assert.ok(text.length > 1000, `${rel} is read`)
    const m = text.match(ARMED)
    assert.equal(m, null, `${rel}: "${m?.[0]}"`)
    assert.equal(text.match(new RegExp(`\\b(?:${FORBIDDEN_WORDS.join('|')})\\w*`, 'i')), null, `${rel} names something the asset gate would purge`)
  }
  // The regex does catch what it is for, whole words only.
  for (const [t, hit] of [['a holstered pistol', true], ['the shooting range', true], ['armed guards', true], ['gunmetal grey', false], ['a skillet', false], ['the aim of the walk', false], ['an umbrella', false]] as const) {
    assert.equal(ARMED.test(t), hit, t)
  }
})
