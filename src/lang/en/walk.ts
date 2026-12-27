// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the English of the first walk (09_Cognition/firstWalk.ts, shown by
 * 07_Execute_Actions/onboarding/FirstWalk.tsx): the six things a newcomer does before the city is theirs (look and
 * walk, talk to Sloane, get into a parked car, step inside a workplace, choose a look, open the console), what Sloane
 * says at each (the one thing to do, a hint when nothing happens, the line when the city opens), what each is in words
 * a five-year-old follows, the five W's (who, what, when, where, why) answered as plainly, the card's own words, the
 * first card's reading of the machine and the marker's words over the world. Sloane (they/them) is the city's
 * concierge, talking to someone who has never done any of this: plain words, short sentences, every one of them true
 * of the city as it runs. Sloane's voice still speaks these lines in English (the card shows them in the player's
 * language, as a film keeps its voices and subtitles the rest), and only the English line is reworded by a model.
 * Values a translation keeps as they are: {name} the newcomer's name, {concierge} Sloane's name, {control} a key, a
 * button or a stick as the device prints it ("E", "A", "W A S D", "R", "~", "Menu", "Enter car"), {room} a
 * workplace's own name. {family} says which device the newcomer holds (keyboard, pad, touch) and {named} whether a name
 * was given; {look}, {walk}, {browse} and {doorstep} are this file's own pieces (lookHow, walkHow, browseHow,
 * doorstepHow) put into a sentence. The words a line names on screen are the screen's own: Look (Sloane's chip, sloane
 * look), Done (wardrobe done), Browse and For sale (the HUD's chips, hud browse and forSale), Menu and Console (menu
 * label and console). The goal "make it night" stays in English: Sloane reads goals in English for now.
 * What breaks if it is removed? The first walk would have no words in any language.
 */
export const walk = {
  /** The first stage's title on the card. */
  titleMove: 'Look and walk',
  /** The second stage's title. */
  titleVoice: 'Talk to Sloane',
  /** The third stage's title: the city's cars, parked along the streets for anyone to drive. */
  titleFleet: 'The parked fleet',
  /** The fourth stage's title. */
  titleWork: 'Inside a workplace',
  /** The fifth stage's title: choosing how you look. */
  titleStyle: 'Your look',
  /** The last stage's title: the city's command line. */
  titleConsole: 'The console',
  /** The first stage's button for someone who cannot do it themselves: Sloane turns their head and walks a few steps for them. */
  showMove: 'Walk for me',
  /** The second stage's button: Sloane plans a goal for them. */
  showVoice: 'Plan one for me',
  /** The third stage's button: Sloane walks them to the nearest parked car. */
  showFleet: 'Take me to a car',
  /** The fourth stage's button: Sloane walks them into the nearest workplace. */
  showWork: 'Take me inside',
  /** The fifth stage's button: opens the wardrobe card. */
  showStyle: 'Open the wardrobe',
  /** The last stage's button: opens the console. */
  showConsole: 'Open the console',
  /** How to look around, put into a sentence after a colon or "First" (askMove, hintMove): with a mouse, with a pad's right stick ({control} names it), with a finger. */
  lookHow: '{family, select, keyboard {hold the mouse button down and drag} pad {push the {control} stick} other {drag one finger across the screen}}',
  /** How to walk, put into a sentence after "then" (askMove, hintMove): with the keys {control} names, with a pad's left stick, with the on-screen stick. */
  walkHow: '{family, select, keyboard {walk a few steps with {control} or the arrow keys} pad {walk a few steps with the {control} stick} other {walk a few steps with the stick in the corner}}',
  /** How to open a shop's card from inside the shop, put into a sentence: the B key, a pad's button {control}, or the Browse chip on a touch screen (the HUD's chip, hud browse). */
  browseHow: '{family, select, keyboard {press B} pad {press {control}} other {tap Browse}}',
  /** How to open a home's card from inside the home: the same keys, and on a touch screen the chip that reads For sale (hud forSale). */
  doorstepHow: '{family, select, keyboard {press B} pad {press {control}} other {tap For sale}}',
  /** Sloane's line as the walk starts, with the newcomer's name when they gave one ({named} yes) or without. {look} and {walk} are lookHow and walkHow. */
  askMove: '{named, select, yes {Welcome in, {name}.} other {Welcome in.}} Let’s start with your eyes and your feet: {look} and the whole view turns with you; then {walk}.',
  /** The second stage: tap (touch) or click Sloane's name on the chip (the small card with Sloane's name on it) and type a goal. Keep “make it night” in English. */
  askVoice: '{named, select, yes {Now talk to me, {name}.} other {Now talk to me.}} {family, select, touch {Tap} other {Click}} my name on the chip and tell me a goal in your own words, like “make it night”. I may ask a few questions to be sure what you mean, then I do what can be done now.',
  /** The third stage: stand by a parked car's door and tap or press {control} (the key or button that gets into a car). */
  askFleet: 'See the cars? Find one that is parked, stand right by its door until a prompt appears, and {family, select, touch {tap {control}} other {press {control}}} to get in. Drive a little; the car will not let you hurt anyone.',
  /** The fourth stage. */
  askWork: 'Now go indoors. Sixteen workplaces have open doors on the street, from a robotics lab, a warehouse and a kitchen to a greenhouse, a control tower and a server vault. Step through any one of them.',
  /** The fifth stage: Look is the word at the end of Sloane's chip (sloane look), Done the wardrobe's button (wardrobe done). */
  askStyle: '{named, select, yes {Now choose how you look, {name}.} other {Now choose how you look.}} {family, select, touch {Tap} other {Click}} Look at the end of my chip: pick your clothes and their colours, your hair, your skin, your face and your build, then press Done.',
  /** Added to askStyle on a map with shops; {browse} is browseHow. */
  askStyleShops: 'Or walk into one of the shops on the street and {browse} to try its lines on; trying on is free.',
  /** Added to askStyle on a map with homes for sale; {doorstep} is doorstepHow. */
  askStyleHomes: 'Or step into a home for sale, a glass room on its own lot, and {doorstep} to read its deed; the smallest is free to claim.',
  /** The last stage's first sentence, with the newcomer's name or without. */
  askConsoleLast: '{named, select, yes {Last one, {name}, and then the city is yours.} other {Last one, and then the city is yours.}}',
  /** The last stage on a touch screen: Menu is the touch Menu's button (menu label), Console its first item (menu console). */
  askConsoleTouch: 'Open the Menu in the corner and tap Console: the city’s command line, where the city answers to typed words.',
  /** The last stage on a pad: {control} is the pad's menu button; Console is that menu's item; the on-screen keys rise with the console to type on. */
  askConsolePad: 'Open the console with the button on this card, or press {control} and choose Console: the city’s command line, where the city answers to typed words, on keys that rise with it.',
  /** The last stage on a keyboard: {control} is the console's key (~). */
  askConsoleKeys: 'Press the {control} key to open the console: the city’s command line, where the city answers to typed words.',
  /** The last stage's last sentence. */
  askConsoleOpen: 'The moment it opens, everything here is open to you.',
  /** Sloane's hint when nothing has moved for a while on the first stage; {look} and {walk} are lookHow and walkHow. */
  hintMove: 'Nothing has moved yet. First {look}, then {walk}; three steps is plenty.',
  /** The hint on the second stage. Keep “make it night” in English. */
  hintVoice: 'My chip is the small card with my name on it. {family, select, touch {Tap} other {Click}} it, choose a goal, type a few words and send them; “make it night” works.',
  /** The hint on the third stage: the prompt is the line at the bottom of the screen that names the key or button to get in. */
  hintFleet: 'Cars park along the kerbs. Walk up to one until the prompt appears at the bottom of the screen, then {family, select, touch {tap {control}} other {press {control}}}; the button on this card takes you to the nearest one.',
  /** The hint on the fourth stage, first sentence: the nearest workplace ({room} its own name, kept as it is), how far and which way on the compass. */
  hintWorkNear: 'The nearest is the {room}, about {metres, plural, one {# metre} other {# metres}} to the {bearing, select, north {north} south {south} east {east} other {west}}; its door faces the street.',
  /** The same first sentence when no workplace can be named. */
  hintWorkAny: 'A workplace is a low building with a wide open doorway on the street.',
  /** The hint on the fourth stage, second sentence. */
  hintWork: 'Walk through the doorway and stop inside; the button on this card takes you there.',
  /** The hint on the fifth stage: Look (sloane look) and Done (wardrobe done) as the screen shows them. */
  hintStyle: 'Look is the small word at the end of my chip. {family, select, touch {Tap} other {Click}} it, change anything you like or nothing at all, and press Done.',
  /** Added to hintStyle on a map with shops; {browse} is browseHow. */
  hintStyleShops: 'A shop works too: walk in, {browse}, and press Done when you have looked.',
  /** Added to hintStyle on a map with homes for sale; {doorstep} is doorstepHow. */
  hintStyleHomes: 'So does a home: step inside, {doorstep}, and press Done when you have read its deed.',
  /** The fifth stage's hint, last sentence. */
  hintStyleButton: 'The button on this card opens the wardrobe for you.',
  /** The hint on the last stage on a touch screen. */
  hintConsoleTouch: 'The Menu is the button marked Menu in the corner. Tap it, then tap Console at the top of the list; the button on this card opens it too.',
  /** The hint on the last stage on a pad: {control} is the pad's menu button. "The key left of 1, under Esc" is where the console's key sits on a keyboard. */
  hintConsolePad: 'The button on this card opens the console; so does {control}, then Console, with keys that rise with it. On a keyboard it is the key left of 1, under Esc.',
  /** The hint on the last stage on a keyboard: {control} is the console's key (~). */
  hintConsoleKeys: 'The {control} key is the one left of 1, under Esc. Press it once and the console drops down from the top of the screen; the button on this card opens it too.',
  /** What the first stage is, as to a five-year-old. */
  eli5Move: 'This is you, in the city. Turn your head to look around, and walk to go somewhere. The picture goes where you go.',
  /** What the second stage is, as to a five-year-old. */
  eli5Voice: 'I’m Sloane, the city’s helper. Tell me what you want in your own words, and I’ll do what I can.',
  /** What the third stage is, as to a five-year-old. */
  eli5Fleet: 'The city has cars. Find a parked one, get in and drive. Your car will never hurt anyone.',
  /** What the fourth stage is, as to a five-year-old. */
  eli5Work: 'The people of the city have jobs. Walk through an open door and watch them at work.',
  /** What the fifth stage is, as to a five-year-old. */
  eli5Style: 'You choose how you look: your clothes, your hair, your skin, your face and your shape.',
  /** Added on a map with shops. */
  eli5StyleShops: 'Shops on the street sell clothes too, and trying them on is free.',
  /** Added on a map with homes for sale. */
  eli5StyleHomes: 'You can even have a home: the homes on the street are for sale, and the smallest one is free.',
  /** What the last stage is, as to a five-year-old: Enter is the key. */
  eli5Console: 'The console is where you type to the city. Type a word, press Enter, and the city answers.',
  /** The five W's as the card's buttons and its answers' heads show them, each a question on its own. */
  w: '{w, select, who {Who?} what {What?} when {When?} where {Where?} other {Why?}}',
  /** The list of answers, as a screen reader names it. */
  fiveWs: 'Who, what, when, where and why',
  /** The first stage: who? */
  moveWho: 'You. You are a person in this city, standing on the street like everyone else, not a camera floating in the sky.',
  /** The first stage: what? */
  moveWhat: 'Looking and walking. Turn your head and the whole picture turns with you; walk, and you move through the city.',
  /** The first stage: when? */
  moveWhen: 'Right now, and any time after. There is no rush: if nothing happens for a few seconds, I show you which control to use.',
  /** The first stage: where? */
  moveWhere: 'Anywhere on the streets and pavements, and in through any open door.',
  /** The first stage: why? */
  moveWhy: 'Because everything else in the city is somewhere, and you have to get there first.',
  /** The second stage: who? A concierge looks after a building's visitors. */
  voiceWho: 'Me, Sloane, the city’s concierge. That is a grown-up word for a helper who looks after visitors like you.',
  /** The second stage: what? Keep “make it night” in English. */
  voiceWhat: 'A goal, in your own words, like “make it night”. I may ask you a few questions to be sure what you mean, then I change what I can, like the time of day, the picture or the sound, and write the rest down for you.',
  /** The second stage: when? */
  voiceWhen: 'Whenever you want me. I am on my chip during this walk, and after it too.',
  /** The second stage: where? */
  voiceWhere: 'On my chip: the small card with my name on it. Open it and tell me there.',
  /** The second stage: why? */
  voiceWhy: 'Because the city is yours to direct, and that starts with me understanding what you want.',
  /** The third stage: who? Flying craft hop between landing pads on the roofs. */
  fleetWho: 'The people of the city, and you. Cars of eight kinds drive, park and wait for a driver, and flying craft hop between pads on the rooftops.',
  /** The third stage: what? The city's First Law: no car may hurt a person. */
  fleetWhat: 'A car you can drive. Before any car moves, it checks the city’s First Law: if a person is in the way, it stops. Yours keeps people safe too: while you drive, it passes right through them, and nobody is pushed.',
  /** The third stage: when? */
  fleetWhen: 'When a car is parked. A parked car stays where it is until someone stands at its door and gets in; nobody drives off in one on their own.',
  /** The third stage: where? */
  fleetWhere: 'Along the kerbs, where cars park. Stand right by a door until a prompt appears at the bottom of the screen, then do what it says.',
  /** The third stage: why? A readout is a number on the screen. */
  fleetWhy: 'Because it shows the city keeps its promise: the law sits under every wheel, so nobody gets hurt, and a readout counts every time a law steps in.',
  /** The fourth stage: who? Agents are software helpers. */
  workWho: 'The people of the city, at work. Some of them are agents: computer helpers that do real work, reading and answering, not pretending.',
  /** The fourth stage: what? The HUD is the screen's own panels. */
  workWhat: 'Jobs. They type, check things and talk at their stations, by a bench, a table or a bed, and the HUD counts who is at work.',
  /** The fourth stage: when? */
  workWhen: 'Whenever you ask the city for something: the job ends up at a station like these, and you can walk in and watch it being done.',
  /** The fourth stage: where? */
  workWhere: 'In sixteen kinds of workplace with open doors on the street, from a robotics lab, a warehouse and a kitchen to a greenhouse, a control tower and a server vault.',
  /** The fourth stage: why? The joint bridge is how a robot's joints are driven from the city. */
  workWhy: 'Because every job needs a place to be done. A robot, real or make-believe, can drive a body here too, over the joint bridge: this is where the make-believe and the real meet.',
  /** The fifth stage: who? Vitiligo is a skin condition with lighter patches. */
  styleWho: 'You, and everyone else. Everyone on the street is dressed from the same wardrobe as you, and each person gets their own look, across all ten skin tones, with freckles on some and vitiligo on a few. Your own agents get a tab each, with a voice and a look.',
  /** The fifth stage: what? */
  styleWhat: 'Your look: your clothes and their colours, your hair, skin, face and build. It all comes from the city’s own business-casual wardrobe: suits, smart casual, pantsuits and skirt suits, with a jacket, shirt sleeves or a coat.',
  /** The fifth stage: when? Look is the word on Sloane's chip (sloane look). */
  styleWhen: 'Any time. Look, at the end of my chip, opens the wardrobe during this walk and after it. Your look has a short code, so you can take it to another device or give it to a friend.',
  /** The fifth stage: where? */
  styleWhere: 'On the wardrobe card, which draws you just as you look on the street.',
  /** Added on a map with shops. */
  styleWhereShops: 'In a shop, while its card is open, the camera steps out and circles you like a mirror (not in a headset or a shared room).',
  /** Added on a map with homes for sale. */
  styleWhereHomes: 'Inside a home for sale, its doorstep card shows the deed: the paper that says who owns it.',
  /** The fifth stage: why? {shops} yes on a map with shops. */
  styleWhy: 'Because the city is yours, so you should look like you. Only the city’s own wardrobe can be worn: {shops, select, yes {no typed word, no shared code and no shop} other {no typed word and no shared code}} can dress anyone in anything else.',
  /** Added on a map with homes for sale. */
  styleWhyHomes: 'A home works the same way: its deed is one line in the city’s catalogue, kept in one place, so every card agrees on what is yours.',
  /** The last stage: who? The kernel is the program at the bottom of everything. */
  consoleWho: 'You and the city. You type the words, and the city answers: the clock, the people, the cars, and the kernel underneath it all.',
  /** The last stage: what? help and noir are commands, typed as they are; Crimson Noir Script is the console's language, a name. */
  consoleWhat: 'A command line: a place to tell the computer exactly what you mean, in words. help lists every command, and the console has its own language too, Crimson Noir Script: type noir and a line to try it.',
  /** The last stage: when? */
  consoleWhen: 'Now, to finish this walk: the moment the console opens, the whole city is yours. After that, open it whenever you like.',
  /** The last stage: where? */
  consoleWhere: 'At the top of the screen. It drops down over the city when you open it, and goes away again when you close it.',
  /** The last stage: why? Ring-0 is the kernel's name. */
  consoleWhy: 'Because this city is a coding tool you live in, and telling a computer exactly what you mean is what you will do most here. Nothing you type can switch the laws off: underneath, a kernel called Ring-0 holds four laws in rank order, and every car, agent and command goes through them.',
  /** The card's offer while it lends a hand on the third stage: the marker over the world points at a car; the button is the stage's own. */
  assistFleet: 'Want a hand? Follow the marker to a parked car, or {family, select, touch {tap the button below} other {use the button below}} and I’ll take you there.',
  /** The offer on the fourth stage. */
  assistWork: 'Want a hand? Follow the marker to a doorway, or {family, select, touch {tap the button below} other {use the button below}} and I’ll take you in.',
  /** The offer on every other stage. */
  assist: 'Want a hand? {family, select, touch {Tap the button below} other {Use the button below}} and I’ll do it for you.',
  /** Sloane's line when the walk is over, with the newcomer's name or without. */
  passed: '{named, select, yes {The city is yours, {name}.} other {The city is yours.}} Everything you just did, you can do again any time; and I am on the chip whenever you want me.',
  /** The card's head. */
  yourFirstWalk: 'Your first walk',
  /** Where the newcomer is in the walk: stage 2 of 6. */
  count: '{index, number, integer} of {count, number, integer}',
  /** The card as a screen reader names it, and the start of the folded strip's name: the walk, the stage's number and its title. */
  region: 'Your first walk, {index, number, integer} of {count, number, integer}: {title}',
  /** Said after the strip's name when a line came while the card was folded. */
  stripUnread: 'A new line from {concierge}.',
  /** The end of the strip's name: what a tap on it does. */
  stripToggle: '{open, select, yes {Fold {concierge}’s line.} other {Show {concierge}’s line.}}',
  /** Before Sloane's line on the card. */
  speaker: '{concierge}:',
  /** The first card's reading of the device, as a screen reader names it. */
  yourMachine: 'Your machine',
  /** The machine reading's first row. */
  device: 'Device',
  /** The machine reading's second row: how good the picture is. */
  picture: 'Picture',
  /** What kind of device, as the machine reading's first row says it. */
  machineDevice: '{device, select, phone {A phone} desktop {A laptop or desktop} workstation {A workstation} other {A computer}}',
  /** Its graphics, after a comma (a phone's, built into the computer, or a graphics card of its own); not said when not known. */
  machineGraphics: '{gpu, select, mobile {phone graphics} integrated {built-in graphics} other {its own graphics card}}',
  /** Sloane's row in the machine reading: where Sloane thinks (on this device, off it, with a model here), Sloane's own model arriving or checked, with how much has come, or ready. */
  brain: '{state, select, device {Thinking on this device} off {Thinking off this machine} server {Thinking with a model on this machine} getting {Getting her model, {pct, number, percent}} keeping {Keeping her model, {pct, number, percent}} checking {The app checks her model, {pct, number, percent}} other {Ready to plan}}',
  /** Beside the keys while the card lends a hand: what each does. */
  control: '{control, select, look {Look} move {Walk} interact {Get in} other {Console}}',
  /** The button that shows the rest of a folded card. */
  more: 'More',
  /** The same button once it is open. */
  less: 'Less',
  /** At the card's foot: the walk cannot be skipped; it ends at the console. */
  noSkip: 'No skip: the city opens the moment you reach the console, on the last card.',
  /** The marker's word over the world and on the minimap: a parked car, a car in traffic, a workplace's doorway. */
  beacon: '{kind, select, parked {Parked car} car {Car} other {Workplace door}}',
} as const
