// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the English of the wardrobe's card (07_Execute_Actions/Customizer.tsx, its words
 * built in wardrobeWords.ts): the slot names, the previews' labels, the tattoo section, the presets' row, the lock
 * lines, the look code, an agent's tab and the card's frame. The options themselves (a hairstyle, a weave, a garment) are
 * the console's words too (`look set hairStyle bun`) and are named in their own lines; a shop's line, a shop's name and a
 * person's name stay as they are. Slot names are short: they sit in a column 5 rem wide, in capitals.
 * What breaks if it is removed? The wardrobe's card would have no words in any language.
 */
export const wardrobe = {
  /** The body: which of the four suits the look is built on. */
  slotBody: 'Body',
  /** How tall, in metres. */
  slotHeight: 'Height',
  /** How heavy the frame is. */
  slotMass: 'Mass',
  /** How muscular. */
  slotMuscle: 'Muscle',
  /** How broad the shoulders are. */
  slotShoulders: 'Shoulders',
  /** How wide the hips are. */
  slotHips: 'Hips',
  /** How long the legs are. */
  slotLegs: 'Legs',
  /** How upright the body stands. */
  slotPosture: 'Posture',
  /** The head's size. */
  slotHead: 'Head',
  /** The brow ridge. */
  slotBrow: 'Brow',
  /** The jaw. */
  slotJaw: 'Jaw',
  /** The chin. */
  slotChin: 'Chin',
  /** The cheekbones. */
  slotCheek: 'Cheekbones',
  /** The nose. */
  slotNose: 'Nose',
  /** The eyes. */
  slotEyes: 'Eyes',
  /** The lips. */
  slotLips: 'Lips',
  /** The skin's tone. */
  slotSkin: 'Skin',
  /** How old the face looks. */
  slotAge: 'Age',
  /** The skin's undertone. */
  slotUndertone: 'Undertone',
  /** Vitiligo: where the skin has lighter patches. */
  slotVitiligo: 'Vitiligo',
  /** Freckles. */
  slotFreckles: 'Freckles',
  /** The hairstyle. */
  slotHairStyle: 'Hair',
  /** The hair's curl pattern (1A to 4C). */
  slotCurl: 'Curl pattern',
  /** The hair's colour. */
  slotHairColour: 'Hair colour',
  /** What is worn on the head (a hijab, a turban, a cap). */
  slotHeadwear: 'Headwear',
  /** The headwear's colour. */
  slotHeadwearColour: 'Headwear colour',
  /** Facial hair. */
  slotFacialHair: 'Facial hair',
  /** Hearing aids or cochlear implants. */
  slotHearing: 'Hearing devices',
  /** A prosthetic limb. */
  slotProsthetic: 'Prosthetic',
  /** The prosthetic's finish. */
  slotProstheticFinish: 'Prosthetic finish',
  /** The outer layer: a jacket, shirt sleeves or a coat. */
  slotLayer: 'Layer',
  /** The outer layer's cut ({coat} 'yes' under a coat). */
  slotCut: '{coat, select, yes {Coat\'s cut} other {Cut}}',
  /** The outer layer's colour: {piece} is 'coat', 'blazer' (smart casual), 'top' (skirt suit) or else a jacket. */
  slotTop: '{piece, select, coat {Coat} blazer {Blazer} top {Top} other {Jacket}}',
  /** The outer layer's weave ({coat} 'yes' under a coat). */
  slotTopWeave: '{coat, select, yes {Coat\'s weave} other {Weave}}',
  /** The trim's colour. */
  slotTrim: 'Trim',
  /** The lower garment's cut: {piece} is 'skirt', 'chinos' (smart casual) or else trousers. */
  slotBottomCut: '{piece, select, skirt {Skirt\'s cut} chinos {Chinos\' cut} other {Trousers\' cut}}',
  /** The lower garment's colour: {piece} as in slotBottomCut. */
  slotBottom: '{piece, select, skirt {Skirt} chinos {Chinos} other {Trousers}}',
  /** The lower garment's weave: {piece} is 'skirt', or else trousers. */
  slotBottomWeave: '{piece, select, skirt {Skirt\'s weave} other {Trousers\' weave}}',
  /** The shirt's colour: {piece} is 'blouse' (the pantsuit and the skirt suit), or else a shirt. */
  slotShirt: '{piece, select, blouse {Blouse} other {Shirt}}',
  /** The shoes' style. */
  slotFootwear: 'Shoe style',
  /** The shoes' colour. */
  slotShoes: 'Shoe colour',
  /** The shoes' finish. */
  slotShoeFinish: 'Shoe finish',
  /** The heel. */
  slotHeel: 'Heel',
  /** A tie. */
  slotTie: 'Tie',
  /** The tie's style. */
  slotTieStyle: 'Tie style',
  /** A scarf's colour. */
  slotScarf: 'Scarf',
  /** A pin on the lapel. */
  slotLapelPin: 'Lapel pin',
  /** Glasses. */
  slotEyewear: 'Glasses',
  /** The glasses' frames. */
  slotFrames: 'Frames',
  /** A watch. */
  slotWatch: 'Watch',
  /** A bag. */
  slotBag: 'Bag',
  /** The bag's style. */
  slotBagStyle: 'Bag style',
  /** A coffee cup in hand. */
  slotCup: 'Cup',
  /** An umbrella. */
  slotUmbrella: 'Umbrella',
  /** Headphones. */
  slotHeadphones: 'Headphones',
  /** A tattoo zone: the left hand. */
  slotTattooHand: 'Left hand',
  /** A tattoo zone: the right hand. */
  slotTattooHandR: 'Right hand',
  /** A tattoo zone: the neck. */
  slotTattooNeck: 'Neck',
  /** A tattoo zone: the back of the neck. */
  slotTattooNape: 'Nape',
  /** The tattoos' ink colour. */
  slotTattooInk: 'Ink',
  /** A tattoo zone: the left forearm. */
  slotTattooForearm: 'Left forearm',
  /** A tattoo zone: the right forearm. */
  slotTattooForearmR: 'Right forearm',
  /** The shirt's sleeves: full or rolled. */
  slotSleeves: 'Sleeves',
  /** What the legs wear under a skirt or cropped trousers: bare, sheer or opaque. */
  slotLegwear: 'Legs',
  /** A tattoo zone: the left calf. */
  slotTattooCalf: 'Left calf',
  /** A tattoo zone: the right ankle. */
  slotTattooAnkleR: 'Right ankle',
  /** Under the body's silhouette seen from the front. */
  front: 'Front',
  /** Under the body's silhouette seen from the side. */
  side: 'Side',
  /** Under the face seen from the front. */
  face: 'Face',
  /** Under the face seen from the side. */
  profile: 'Profile',
  /**
   * Beside the two silhouettes: {height} is the figure's height as the slider shows it ("1.68 m"). It says what the
   * outline shows and what only the city shows.
   */
  figureNote: '{height}, standing. The same rings the city draws; the tie, the bag and hose as hashed keep the street\'s own colours; shoe styles and finishes, the tie\'s and the bag\'s styles, the watch, the pin, rolled sleeves and tattoos show in the city, not in this outline; the umbrella, the headphones and the heel show in both.',
  /** Beside the two views of the head: what the close-up shows and what only the street shows. */
  faceNote: 'The head\'s own rings, up close. The eyes keep the colour the street gives them; the age, the undertone, facial hair short of a long beard and a prosthetic show on the street alone.',
  /** A height on the slider: {m} metres, with two decimals. */
  height: '{m, number, ::.00} m',
  /** The presets' row: a fresh look out of the same wardrobe. */
  randomise: 'Randomise',
  /** The presets' row: back to the look the visitor's own seed gives. */
  reset: 'Reset',
  /** The row of builds over the body sliders (slight, lean, athletic…). */
  build: 'Build',
  /** The row of face shapes over the face sliders (oval, round, square…). */
  faceShape: 'Face shape',
  /** The row of garments over the outer layer's rows. */
  garment: 'Garment',
  /** The row of lower garments: {skirt} 'yes' for the skirt suit's skirts, else trousers. */
  lowerGarments: '{skirt, select, yes {Skirts} other {Trousers}}',
  /** The tattoo section's heading. */
  tattoos: 'Tattoos',
  /** Beside the heading: where the tattoos show, and what must be bare for some zones to show. */
  tattoosNote: 'Shown on you in the city and in a shop\'s mirror. Forearms need rolled sleeves; the calf and the ankle bare or sheer legs.',
  /** The row of tattoo zones. */
  zone: 'Zone',
  /** The row of tattoo zones, for a screen reader. */
  zoneGroup: 'Tattoo zone',
  /** A zone's name for a screen reader: {zone} the zone, {design} what it holds (or none). */
  zoneLabel: '{zone}, {design}',
  /** As zoneLabel, with {cover}: what hides the design in the city. */
  zoneCovered: '{zone}, {design}, {cover}',
  /** The row of design families. */
  family: 'Design family',
  /** The row of designs in a family. */
  design: 'Design',
  /** No design on a zone. */
  none: 'none',
  /** What hides a tattoo: a prosthetic limb over it. */
  coverLimb: 'covered by the limb',
  /** What hides a tattoo on the right hand: the coffee cup. */
  coverCup: 'the cup covers it',
  /** What hides a tattoo on the neck. */
  coverTurtleneck: 'the turtleneck covers it',
  /** Why a forearm's tattoo is hidden under a coat. */
  coverCoat: 'a coat keeps its sleeves down',
  /** Why a forearm's tattoo is hidden under full sleeves. */
  coverSleeves: 'roll the sleeves to show it',
  /** What hides the left calf's tattoo under culottes. */
  coverCulottes: 'the culottes cover most of it',
  /** What hides a tattoo on the leg under full-length trousers. */
  coverTrousers: 'the trousers cover it',
  /** What hides a tattoo on the leg under boots. */
  coverBoots: 'the boots cover it',
  /** What hides a tattoo on the leg under opaque hose. */
  coverOpaque: 'opaque legs cover it',
  /** Why a tattoo on the leg is hidden while the city picks the legwear. */
  coverHashed: 'pick bare or sheer legs to show it',
  /** Two shop names in a list: {a} and {b}. A longer list is built of these in a row. */
  and: '{a} and {b}',
  /** Under a row with options a shop sells: {shops} names the shops; {price} the lowest price; {many} 'yes' when more than one of the shops' lines is locked there. */
  soldAt: '{many, select, yes {Sold at {shops}, from {price}: buy it there to wear it here.} other {Sold at {shops}, {price}: buy it there to wear it here.}}',
  /** A locked option in full: {item} the shop's line, {shop} the shop, {arcade} where it stands, {price}, {level} the level it needs. Names are kept as they are. */
  lock: '{item}: sold at {shop}, {arcade}, for {price} (level {level, number, integer}); buy it there to wear it',
  /** A locked colour, for a screen reader: {option} the colour, {lock} the lock line. */
  lockedLabel: '{option}, locked: {lock}',
  /** A locked colour's tooltip: {option} the colour, {lock} the lock line. */
  lockedTitle: '{option}: {lock}',
  /** One line a look was worn without: {item} the line, {shop} its shop, {price}. */
  heldOne: '{item} ({shop}, {price})',
  /** After a preset, a code or Randomise: {held} lists what was left off (heldOne, joined by commas). */
  held: 'Worn without what the shops still hold: {held}.',
  /** On the player's own look when the card opens: {lines} names what a shop sells that the look already wore; {n} how many. */
  keptOn: '{n, plural, one {Kept on from before: {lines}. A shop sells it: take it off and close the card, and it waits there until bought.} other {Kept on from before: {lines}. A shop sells them: take one off and close the card, and it waits there until bought.}}',
  /** The look code's row. */
  code: 'Code',
  /** Copies the look code. */
  copy: 'Copy',
  /** The same button once the code is copied. */
  copied: 'Copied',
  /** The code field's placeholder. */
  pasteCode: 'Paste a code',
  /** The code field's name for a screen reader. */
  codeLabel: 'A look code to wear',
  /** Wears the pasted code. */
  wear: 'Wear',
  /** When the pasted text is not a look code. */
  notCode: 'That is not a look code from this wardrobe.',
  /** An agent not hired yet: {command} is the console command, shown as code and kept as it is; {name} the agent's name. */
  notHired: 'Not hired yet. In the console (~): {command} asks someone nearby over as {name}.',
  /** A hired agent: {agent} the pedestrian's number; {ask} and {say} the console commands, kept as they are; {name} the agent's name. */
  hired: 'Hired as pedestrian {agent}: they answer {ask} and {say} as {name}.',
  /** The agent's pronouns row. */
  pronouns: 'Pronouns',
  /** The agent's role row, and the field's name for a screen reader. */
  role: 'Role',
  /** The role field's placeholder. */
  rolePlaceholder: 'What they are for, in your words',
  /** The agent's voice row. */
  voice: 'Voice',
  /** The voice profiles, for a screen reader. */
  voiceGroup: 'Voice profile',
  /** The provider voice field's placeholder. */
  providerVoice: 'Or a voice your speech provider lists',
  /** The provider voice field's name for a screen reader. */
  providerLabel: 'A provider voice',
  /** Uses the provider voice typed. */
  use: 'Use',
  /** Says a line in the agent's voice. */
  hear: 'Hear',
  /** The Hear button's tooltip. */
  hearTitle: 'Hear this voice (the city\'s sound must be on)',
  /** The agent's look row. */
  look: 'Look',
  /** The agent wears the look the city's hash gives them. */
  asCity: 'As the city dresses them',
  /** Removes the agent: {name} is their name. */
  forget: 'Forget {name}',
  /** The card's title on the player's own tab, and its name for a screen reader. */
  yourLook: 'Your look',
  /** The card's name for a screen reader on an agent's tab: {name} is the agent's name. */
  agentLook: '{name}\'s look',
  /** Under the title on the player's own tab. */
  introYou: 'Everything here is what the city already wears. Each change is worn at once: your eye never sees itself, but your shadow and everyone else do.',
  /** Under the title on an agent's tab. */
  introAgent: 'One of your own agents. Everything here is what the city already wears; their look is worn the moment they are hired.',
  /** The close button's name for a screen reader. */
  close: 'Close',
  /** The tabs (you, then each agent), for a screen reader. */
  tabs: 'Who to dress',
  /** The player's own tab. */
  you: 'You',
  /** The new agent field's placeholder. */
  newAgent: 'New agent’s name',
  /** The new agent field's name for a screen reader. */
  newAgentLabel: 'A new agent’s name',
  /** Adds the agent typed. */
  add: 'Add',
  /** Puts the card away. */
  done: 'Done',
} as const
