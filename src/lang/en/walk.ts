// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the English of the first walk (09_Cognition/firstWalk.ts, shown by
 * 07_Execute_Actions/onboarding/FirstWalk.tsx): the steps a newcomer takes before the city is theirs, in seven
 * chapters (on foot: look and walk, run, ping a spot; Sloane: a goal, the clock; cars: get in, drive, the Garage, get
 * out; places: a workplace, a shop, a home; you: the wardrobe; views: rain mode, the HUD, ghost view; and the console),
 * what Sloane says at each (the one thing to do, a hint when nothing happens, the offer to do it for them, an aside
 * when a step is done early or the console opened early, the line when the city opens), what each is in words
 * a five-year-old follows, the five W's (who, what, when, where, why) answered as plainly, the card's own words, the
 * first card's reading of the machine and the marker's words over the world. Sloane (they/them) is the city's
 * concierge, talking to someone who has never done any of this: plain words, short sentences, every one of them true
 * of the city as it runs. Sloane's voice still speaks these lines in English (the card shows them in the player's
 * language, as a film keeps its voices and subtitles the rest), and only the English line is reworded by a model.
 * Values a translation keeps as they are: {name} the newcomer's name, {concierge} Sloane's name, {control} a key, a
 * button or a stick as the device prints it ("E", "A", "W A S D", "R", "~", "Menu", "Enter car"), {room} a
 * workplace's own name. {family} says which device the newcomer holds (keyboard, pad, touch) and {named} whether a name
 * was given; {look}, {walk}, {browse} and {doorstep} are this file's own pieces (lookHow, walkHow, browseHow,
 * doorstepHow) put into a sentence; {throttle} and {brake} are pedals as the device prints them, {show} a card's
 * button, {title} a step's title, {metres} a distance. The words a line names on screen are the screen's own: Look (Sloane's chip, sloane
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
  /** What the last stage is, as to a five-year-old: Enter is the key. */
  eli5Console: 'The console is where you type to the city. Type a word, press Enter, and the city answers.',
  /** The second step's title (on foot): running. */
  titleRun: 'Run',
  /** Its button: Sloane runs a few steps for them. */
  showRun: 'Run for me',
  /** Ask: {control} is the run control as the device prints it (Shift; a pad's left-stick click, LS or L3; the touch Run button, a toggle). Walking is 2 metres a second, running 5.2. */
  askRun: 'Now run. {family, select, keyboard {Hold {control} while you walk.} pad {Press {control} while you walk, and you run until the stick goes back to the middle.} other {Tap {control}, then walk with the stick: you run until you tap {control} again.}} Running is more than twice as fast as walking.',
  /** Hint: {control} the run control, {move} the walking keys. */
  hintRun: '{family, select, keyboard {Hold {control} down and keep walking with {move}; let go of {control} to walk again.} pad {{control} is a click of the left stick: push it in while you walk.} other {{control} is a button at the bottom right. Tap it once, then push the stick.}} The button on this card runs a few steps for you.',
  /** As to a five-year-old. */
  eli5Run: 'Running is walking, only faster: more than twice as fast. Same you, same streets, just quicker.',
  runWho: 'You, on foot. Running is for your own two feet; a car has its own way to go fast.',
  runWhat: 'The same walk, faster: walking is about 2 metres a second, and running about 5.',
  runWhen: 'Whenever you are on foot and want to get somewhere sooner.',
  runWhere: 'Anywhere you can walk: the pavements, the streets and in through the open doors.',
  runWhy: 'Because the city is big, and some places are a long walk away.',
  /** The third step's title: a ping marks what you look at. */
  titlePing: 'Ping a spot',
  showPing: 'Ping for me',
  /** Ask: {control} the ping control (Q; a pad's right shoulder button; the touch Ping button). */
  askPing: 'Now point something out without a word. Look at a spot, a person or a car and {family, select, touch {tap {control}} other {press {control}}}: a ping marks it over the city and on the minimap for a few seconds.',
  /** Hint: whatever is in the middle of the view gets the ping. */
  hintPing: '{family, select, keyboard {{control} pings, and so does pressing the mouse wheel down.} pad {{control} is the right shoulder button.} other {{control} is a button at the bottom right.}} Whatever is in the middle of your view gets the ping; the button on this card pings for you.',
  eli5Ping: 'A ping is like pointing with your finger: it puts a mark on what you look at, so you can show it without saying a word.',
  pingWho: 'You make it. A recruit walking with you can answer it, and in a shared room the others read it in their captions.',
  pingWhat: 'A mark on a spot, a person, a car or a pole, with a ring on the minimap and a short sound where it lands. It asks one of four things: go, look, gather or wait.',
  pingWhen: 'Whenever you want to show something. It fades on its own within fifteen seconds; press again within a second to change what it asks.',
  pingWhere: 'Wherever you look, up to 60 metres away: the middle of your view is what gets marked.',
  pingWhy: 'Because pointing is quicker than explaining. A go or gather ping also asks the people walking with you to come to that spot.',
  /** The fifth step's title (Sloane's chapter): moving the city's clock. */
  titleClock: 'Turn the clock',
  showClock: 'Turn it for me',
  /** Ask: the keyboard's square brackets, a pad's d-pad, the touch Menu's items (menu clockForward, clockBack). */
  askClock: 'The city’s clock is yours to turn. {family, select, keyboard {Press ] to go an hour ahead, or [ to go an hour back.} pad {Press right on the d-pad to go an hour ahead, or left to go an hour back.} other {Open the Menu in the corner and tap Clock +1 h, or Clock −1 h.}}',
  hintClock: 'One press moves the clock one hour, and the light changes with it. {family, select, keyboard {The keys are the square brackets, [ and ].} pad {The d-pad is the cross of four buttons on the left of the pad.} other {Clock +1 h is in the Menu’s list.}} The button on this card turns it an hour for you.',
  eli5Clock: 'The city has a clock, and you can move it. Make it morning, noon or night, and the light outside changes.',
  /** Keep “make it night” in English. */
  clockWho: 'You, or me if you ask: “make it night” works too.',
  clockWhat: 'The time of day in the city, an hour a press. Nobody waits for it: the people and the cars carry on, in a new light.',
  clockWhen: 'Whenever you like: to see the city by day, at sunset or by night.',
  clockWhere: 'Anywhere in the city. The clock on the HUD shows the time it is now.',
  clockWhy: 'Because the same street looks very different at noon and at midnight, and you get to see both without waiting a whole day.',
  /** The seventh step's title (cars): driving. */
  titleDrive: 'Drive',
  showDrive: 'Drive for me',
  /** Ask: {throttle} and {brake} the pedals as the device prints them (W and S; a pad's triggers), {move} the pad's steering stick, {metres} how far. */
  askDrive: 'Now drive a little way, about {metres, plural, one {# metre} other {# metres}}. {family, select, keyboard {{throttle} goes, {brake} brakes and backs up, and A and D steer.} pad {{throttle} goes, {brake} brakes, and the {move} stick steers.} other {Push the stick up to go and to the sides to steer; Brake slows you down.}}',
  hintDrive: 'If you got out, get back into a car first. {family, select, keyboard {Then hold {throttle} to go.} pad {Then squeeze {throttle} to go.} other {Then push the stick up to go.}} Nobody can get hurt: your car passes right through people. The button on this card drives a few metres for you.',
  eli5Drive: 'Driving is moving in the car instead of on your feet. Go, steer to turn, and brake to stop.',
  driveWho: 'You, at the wheel. The city’s other cars are driven by the city itself, and they keep to its laws too.',
  driveWhat: 'A car that goes where you steer it. Under every wheel sits the city’s First Law: no car may hurt a person, so yours passes right through anyone in its way.',
  driveWhen: 'Whenever you are at the wheel, for as long as you like.',
  driveWhere: 'On the city’s streets, and anywhere else a car fits.',
  driveWhy: 'Because a car crosses the city far faster than your feet, and it shows the laws at work: a readout counts every time one steps in.',
  /** The eighth step's title: the Garage, where a car is restyled (hud garage, menu garage). */
  titleGarage: 'The Garage',
  showGarage: 'Open the Garage',
  /** Ask: B or the HUD's Garage chip; on a pad {control} is its menu button, whose list has Garage; the Garage chip on touch. */
  askGarage: 'Every car you drive can be made your own. Stop the car, then {family, select, keyboard {press B or click the Garage chip} pad {press {control} and choose Garage} other {tap the Garage chip}}: paint, wheels, height, body and lights, worn by the car at once. Close the card when you have looked.',
  hintGarage: 'The Garage opens at the wheel of a car that stands still. {family, select, keyboard {Let go of {throttle}, wait for the car to stop, then press B.} pad {Let go of {throttle}, wait for the car to stop, then press {control} and choose Garage.} other {Let go of the stick, wait for the car to stop, then tap the Garage chip.}} Change everything or nothing; the button on this card opens it for you.',
  eli5Garage: 'The Garage is where you dress up your car: new paint, new wheels, a new shape. The car wears it straight away.',
  garageWho: 'You, for the cars you drive. Your builds are kept on this device, one for each kind of car.',
  garageWhat: 'Paint, wheels, how high the car sits, its body parts and its lights, every one of them the city’s own design.',
  garageWhen: 'When you are at the wheel and the car stands still. Every choice shows on the car at once, and you can change it again any time.',
  garageWhere: 'At the wheel. While the card is open, the camera circles the car so you can see it from every side.',
  garageWhy: 'Because the city is yours, and so is how your car looks.',
  /** The ninth step's title: getting out of the car. */
  titleOut: 'Get out',
  showOut: 'Get me out',
  /** Ask: {control} the enter-and-leave control (E; a pad's south face button); touch has its own Exit car button. */
  askOut: 'Last thing in the car: get out. {family, select, touch {Tap Exit car.} other {Press {control}, the same control that got you in.}} You are back on your own two feet.',
  hintOut: '{family, select, touch {Exit car is one of the buttons at the bottom right.} other {Press {control} once.}} The button on this card gets you out.',
  eli5Out: 'Getting out is getting in, the other way round. The car stays behind, and you walk again.',
  outWho: 'You, whenever you are done driving.',
  outWhat: 'Leaving the car and standing on the street again, ready to walk.',
  outWhen: 'Whenever you are done driving, or want to go somewhere on foot.',
  outWhere: 'Right where the car is.',
  outWhy: 'Because a lot of the city happens on foot: talking to people, and walking into a workplace, a shop or a home.',
  /** The eleventh step's title: one of the shops (storefronts). */
  titleShop: 'A shop',
  showShop: 'Take me to a shop',
  /** Ask: {browse} is browseHow. The shops: a tailor, a watchmaker, a tattoo studio, a prosthetics atelier, a design house. */
  askShop: 'The city has shops on the street: a tailor, a watchmaker, a tattoo studio and more. Walk into one and {browse}: its card shows what it sells, and trying things on is free. Close the card when you have looked.',
  /** Hint: the minimap draws a shop's floor in amber. */
  hintShop: 'A shop is a glass room with a counter and a mirror at the back; the minimap draws its floor in amber. Step inside and {browse}; the button on this card takes you into the nearest one.',
  eli5Shop: 'Shops sell things for you to wear, and one sells homes. Trying on is free; buying takes credits, the city’s own play money.',
  shopWho: 'You. The people of the city walk past the shops; you can walk in.',
  shopWhat: 'A card that lists every line the shop sells, each with its level and its price. Try on wears it until the card closes; Buy keeps it.',
  shopWhen: 'Whenever you are on foot inside a shop: its card opens there.',
  shopWhere: 'On the city’s streets, each on its own lot. While the card is open, the camera steps out and circles you like a mirror (not in a headset or a shared room).',
  shopWhy: 'Because what you wear is up to you, and every price is shown before you choose. Credits are play money: they never turn into real money.',
  /** The twelfth step's title: one of the homes for sale. */
  titleHome: 'A home',
  showHome: 'Take me to a home',
  /** Ask: {doorstep} is doorstepHow. A deed is the paper that says who owns a home. */
  askHome: 'Some lots on the street are homes for sale. Step into one and {doorstep}: its card shows the deed, the paper that says who owns it. The smallest home is free to claim. Close the card when you have read it.',
  hintHome: 'Homes are glass rooms on their own lots, like the shops. Step inside one and {doorstep}; the button on this card takes you into the nearest.',
  eli5Home: 'You can have a home in the city. Each home has a deed that says who owns it, and the smallest one is free.',
  homeWho: 'You, once you claim or buy it. Until then it is for sale, and anyone may walk in and read its deed.',
  homeWhat: 'A deed: the paper that says who owns a home, with its level and its price. A home you own can be furnished.',
  homeWhen: 'Whenever you are on foot inside a home: its card opens there.',
  homeWhere: 'On their own lots around the city. Where a home has a sky floor up its tower, the card’s Go up takes you there.',
  homeWhy: 'Because a place of your own makes the city home. Its deed is one line in the city’s catalogue, kept in one place, so every card agrees on what is yours.',
  /** The fourteenth step's title (views). Rain mode: binary code falling through the city. */
  titleRain: 'Rain mode',
  showRain: 'Show me rain mode',
  /** Ask: M on a keyboard; on a pad {control} is its menu button, whose list has Rain mode; the touch Menu's Rain mode (menu rain). */
  askRain: 'Now see the city another way. {family, select, keyboard {Press M} pad {Press {control} and choose Rain mode} other {Open the Menu and tap Rain mode}} to turn rain mode on: code falls through the city. Look around, then turn it off the same way.',
  hintRain: 'Rain mode goes on and off with the same {family, select, keyboard {key, M} pad {item in the menu} other {item in the Menu}}. Turn it on, have a look, and turn it off again; the button on this card does both for you.',
  eli5Rain: 'Rain mode shows the city as code: green 0s and 1s fall through the air, and every wall turns dark with lines on it.',
  rainWho: 'You choose it. While it is on, the people and the cars pass through each other.',
  rainWhat: 'A way of seeing: binary code falling through the city, every surface dark and lined, and people and cars passing through each other while the ground still holds them.',
  rainWhen: 'Whenever you like, for as long as you like. It goes off the same way it came on.',
  rainWhere: 'All over the city, out of doors. Indoors stays dry: the rain falls in the street past the doorway.',
  rainWhy: 'Because underneath the picture the city is code, and this lets you see it.',
  /** The fifteenth step's title: hiding the HUD (the screen's own panels) and bringing it back. */
  titleHud: 'Hide the HUD',
  showHud: 'Show me',
  /** Ask: H; on a pad {control} is its menu button, whose list has Hide HUD (then Show HUD); the touch Menu's item (menu hud). */
  askHud: 'The HUD is the screen’s own panels: the map, the clock and the readouts. {family, select, keyboard {Press H} pad {Press {control} and choose Hide HUD} other {Open the Menu and tap Hide HUD}} for a clean view, then bring it back the same way. This card stays put.',
  hintHud: '{family, select, keyboard {H hides the HUD, and H again brings it back.} pad {In the menu, Hide HUD hides it, and Show HUD brings it back.} other {In the Menu, Hide HUD hides it, and Show HUD brings it back.}} The button on this card does both for you.',
  eli5Hud: 'The HUD is the writing on the glass in front of you: the map, the clock and the numbers. Hide it to see only the city.',
  hudWho: 'You. It hides only what you see; the city carries on just the same.',
  hudWhat: 'The panels round the edges of the screen: the minimap, the place and the clock, the frame rate, and the chips that come up near shops, homes, cars and people.',
  hudWhen: 'Whenever you want a clean view: for a picture, or to take in a street.',
  hudWhere: 'Round the edges of the screen. This card and the console stay while it is hidden.',
  hudWhy: 'Because sometimes the city looks best with nothing on top of it, and it is good to know the way back.',
  /** The sixteenth step's title: ghost view, every physics shape drawn as falling green code. */
  titleGhost: 'Ghost view',
  showGhost: 'Show me ghost view',
  /** Ask: G; on a pad {control} is its menu button, whose list has Ghost view; the touch Menu's item (menu ghost). */
  askGhost: 'One more way to see. {family, select, keyboard {Press G} pad {Press {control} and choose Ghost view} other {Open the Menu and tap Ghost view}} to see every shape the physics feels, drawn as falling green code. Then turn it off the same way.',
  hintGhost: 'Ghost view goes on and off with the same {family, select, keyboard {key, G} pad {item in the menu} other {item in the Menu}}. The button on this card turns it on, and off again, for you.',
  eli5Ghost: 'Ghost view shows the hidden shapes the city uses to know what bumps into what, like seeing a building’s skeleton.',
  ghostWho: 'You. It changes only your picture; nothing in the city moves any differently.',
  ghostWhat: 'The physics, made visible: every shape the city uses to know what touches what, drawn as falling green code.',
  ghostWhen: 'Whenever you are curious how the city works underneath. It needs the picture’s finishing pass, so it does not work in a headset or a split screen.',
  ghostWhere: 'Everywhere you look: the shapes are drawn right where the things are.',
  ghostWhy: 'Because the city hides nothing: what you see and what the physics feels can be held side by side.',
  /** The chapters on the card's path: on foot, Sloane, cars, places, you, views, the console. */
  chapter: '{chapter, select, foot {On foot} sloane {Sloane} cars {Cars} places {Places} you {You} views {Views} other {The console}}',
  /** Sloane's offer on a step still not done well after the hint: {show} is the card's button for the step (showMove and the rest), named as it reads. */
  stuck: '{named, select, yes {No rush, {name}.} other {No rush.}} If this one is fiddly, {family, select, touch {tap} other {use}} “{show}” on this card and I’ll do it for you, so you can watch how it goes.',
  /** Said when a later step was done ahead of its turn: {title} is its title. */
  asideEarly: 'Ahead of me: that’s “{title}” done too.',
  /** Said when the console opens before the last step: {title} is the step the newcomer is on. */
  asideConsole: 'That’s the console, the last stop of this walk. {family, select, keyboard {Esc puts it away for now;} touch {Close puts it away for now;} other {Put it away for now, and}} let’s finish “{title}” first.',
  /** A step's first line when the step before it was left out (it turned out not to work on this device, or the newcomer passed it): why it went, then what to do now ({ask}, the step's own line). */
  leftOut: '{asked, select, yes {Passed “{title}”, as you asked.} other {“{title}” doesn’t work on this device, so I’ve left it out.}} {ask}',
  /** On the card of a step that fills the screen with moving lights (rain mode, ghost view), before it starts. */
  lights: 'This one fills the screen with moving lights.',
  /** The button beside it that passes that step. */
  passLights: 'Pass this one',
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
  voiceWho: 'Me, Sloane, the city’s concierge. It means a helper who looks after the city’s visitors.',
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
  /** The fifth stage: why? {shops} yes on a map with shops. */
  styleWhy: 'Because the city is yours, so you should look like you. Only the city’s own wardrobe can be worn: {shops, select, yes {no typed word, no shared code and no shop} other {no typed word and no shared code}} can dress anyone in anything else.',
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
  brain: '{state, select, device {Thinking on this device} off {Thinking off this machine} server {Thinking with a model on this machine} getting {Getting Sloane’s model, {pct, number, percent}} keeping {Keeping Sloane’s model, {pct, number, percent}} checking {The app checks Sloane’s model, {pct, number, percent}} other {Ready to plan}}',
  /** Beside the keys while the card lends a hand: what each does. */
  control: '{control, select, look {Look} move {Walk} interact {Get in} leave {Get out} run {Run} ping {Ping} clock {Clock} throttle {Go} hud {HUD} ghost {Ghost view} other {Console}}',
  /** The button that shows the rest of a folded card. */
  more: 'More',
  /** The same button once it is open. */
  less: 'Less',
  /** On the card for a moment once a step is done, as the next one comes: {title} is the step's title (titleMove and the rest). */
  stamp: 'Done: {title}',
  /** The card's button that shows every step of the walk in its chapters, and the same button once the list is open. */
  path: '{open, select, yes {Hide the steps} other {All the steps}}',
  /** The list of every step, as a screen reader names it. */
  pathTitle: 'Every step of your first walk',
  /** After each step's title in that list, for a screen reader: done, the one you are on, or still to come. */
  pathState: '{state, select, done {done} now {you are here} other {still to come}}',
  /** At the card's foot: the walk cannot be skipped; it ends at the console. */
  noSkip: 'No skip: the city opens the moment you reach the console, on the last card.',
  /** The marker's word over the world and on the minimap: a parked car, a car in traffic, a shop's or a home's doorway, a workplace's doorway. */
  beacon: '{kind, select, parked {Parked car} car {Car} shop {Shop door} home {Home door} other {Workplace door}}',
} as const
