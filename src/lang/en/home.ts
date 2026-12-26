// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the English of a home's card (07_Execute_Actions/HomeCard.tsx) and of the furnishing
 * visit behind it (furnishVisit.ts): the deed a visitor sees, the sky floor's row, the five or six tabs, the floor
 * plan's words for a screen reader, the toolbar, and every line the reason line says after a press. A home's name,
 * its address, the furniture's catalogue names and the agents' names are names, and stay as they are; what the city
 * hands the card ready made (a rest's words, why the engine waits, another home's name) comes in English for now.
 * Each line must say what the card said before, to the letter, in English: homeWords.test.ts holds them.
 * Key names (Enter, Space, Esc, B, Q, E, R, Z, C, Delete) are the keyboard's, kept as they are.
 * What breaks if it is removed? A home's card would have no words in any language.
 */
export const home = {
  // ------------------------------------------------ the deed view
  // The one sentence about each of the seven homes, under its name on the deed (homeView.ts CITY_LINES says the same).
  /** The free loft. */
  taglineMicroLoft: 'One bright room that costs nothing to claim: the first home any operator can call their own.',
  /** The brownstone. */
  taglineBrownstone: 'Brick walls and old-city manners: the classic first step up from a single room.',
  /** The timber loft. */
  taglineTimberLoft: 'Warm timber and wide glass, with room to host friends on long evenings.',
  /** The penthouse, at the foot of Crimson Tower. */
  taglinePenthouse: "A polished residence for an operator on the rise, with a tower's name on the deed.",
  /** The glass villa. */
  taglineGlassVilla: 'Glass on every side and space to spare, for an operator who likes the light.',
  /** The estate. */
  taglineEstate: 'A deep, quiet house with space enough to host the whole team.',
  /** The Sky-Mansion, the city's grandest, at the foot of the Crown Spire. */
  taglineSkyMansion: 'The grandest home in the city, kept for an operator at the very top of the ladder.',
  /** Under a tower home's line: {tower} is spire for the Crown Spire, else Crimson Tower (both names, kept as they are). */
  skyNote: '{tower, select, spire {The residence at the foot of the Crown Spire, with a sky floor up the spire.} other {The residence at the foot of Crimson Tower, with a sky floor up the tower.}}',
  /** The same where this map has no sky floor for it. */
  noSky: 'In this map the deed is a ground-floor home, with no sky floor.',
  /** The title of the sky floor's row. */
  skyFloor: 'Sky floor',
  /** On the ground: how high the sky floor is, in metres. */
  floorUp: '{metres, number, integer} m up the tower, behind clear glass on all four sides.',
  /** On the sky floor: how high the player is. */
  floorHere: 'You are {metres, number, integer} m up the tower.',
  /** In the Tower tab: how to ride. */
  rideKeys: "Enter, Space or the pad's south button rides.",
  /** The ride's button: {up} is yes on the ground, no on the sky floor. */
  ride: '{up, select, yes {Go up} other {Go down}}',
  /** The same button's name for a screen reader. */
  rideLabel: "{up, select, yes {Go up to the sky floor, {metres, number, integer} metres up} other {Go down to the home's doorway}}",
  /** The card's name for a screen reader while the owner furnishes. {home} is the home's name. */
  furnishTitle: 'Furnish {home}',
  /** Beside a home the player owns. */
  yours: 'Yours',
  /** A deed's price when it costs nothing. */
  free: 'Free',
  /** The free loft's button. */
  claim: 'Claim (free)',
  /** Under the engine's reason the owner cannot furnish yet, when the home also offers a rest. */
  restWaits: 'Resting here waits for the same reason.',
  /** Under a deed for sale: {shop} is the design house's name. */
  alsoSold: 'Also sold at {shop}',
  /** The card's foot while furnishing. */
  saved: 'Saved in this browser · Esc or B to finish',
  /** The card's foot on the deed. */
  closes: 'Esc or B closes',

  // ------------------------------------------------ the furnishing view
  /** A tab's name. {tab}: furniture, floor, walls, rest, staff, or other (Tower, where the home has a sky floor). */
  tab: '{tab, select, furniture {Furniture} floor {Floor} walls {Walls} rest {Rest} staff {Staff} other {Tower}}',
  /** The tabs' name for a screen reader: {tower} is yes where the Tower tab is there. */
  tabs: '{tower, select, yes {Furnish, rest, staff or ride} other {Furnish, rest or staff}}',
  /** A furniture line's button for a screen reader: owned, how many stand here of the most a room holds; else its price. */
  pickLabel: '{owned, select, yes {{item}: {n, number, integer} of {cap, number, integer} placed here} other {{item}: {price}, not yours yet}}',
  /** Under an owned line's name: how many stand here of the most a room holds. */
  placedCount: '{n, number, integer}/{cap, number, integer} placed',
  /** Buy a line from here. */
  order: 'Order',
  /** The same for a screen reader: {item} is the line's name, {price} an amount ("450 cr"). */
  orderLabel: 'Order the {item} for {price}',
  /** In the Rest tab, and said, where the host offers no rest. */
  noRest: 'Resting is not offered here',
  /** In the Rest tab: how to rest. */
  restKeys: "Enter, Space, the pad's south button or Rest below rests here.",
  /** The row of the player's agents, for a screen reader. */
  agents: 'Your agents',
  /** An agent's button for a screen reader: {name}, and {where} they stand (the line below). */
  agentLabel: '{name}: {where}',
  /** A workstation nobody stands at. */
  nobody: 'Nobody',
  /** The workstations' group, for a screen reader. */
  stations: 'Workstations here',
  /** A workstation's button for a screen reader: its number, {where} (the cursor words below), and {who} stands there. */
  stationLabel: 'Workstation {n, number, integer}, {where}: {who}',
  /** The same button's words. */
  stationRow: 'Workstation {n, number, integer} · {who}',
  /** Under the workstations. Post is the button's word (below). */
  staffHelp: 'Choose an agent, move the cursor onto a workstation and press Post. They stand at it between visits, and step away while they are out with you.',
  /** Before the names of the saved pieces this home cannot place now. */
  notPlaced: 'Not placed here ({n, number, integer})',
  /** Forget those pieces. */
  clear: 'Clear',
  /** The same for a screen reader. */
  clearLabel: 'Clear the pieces not placed here',
  /**
   * The floor plan for a screen reader. {sky} is yes on a sky floor; {placed} of {max} pieces; {where} the cursor (the
   * cursor words below); {staff} is yes in the Staff tab, with {staffed} of {stations} workstations staffed.
   */
  planLabel: 'Floor plan: {sky, select, yes {the far windows at the top, the arrival} other {the back wall at the top, the doorway}} at the bottom; {placed, number, integer} of {max, number, integer} pieces placed; the cursor at {where}{staff, select, yes {; {staffed, number, integer} of {stations, number, integer} workstations staffed} other {}}',
  /** The toolbar, for a screen reader. */
  toolbar: 'Furnishing',
  /** A button's name with its key, for a screen reader: {label} is the name, {key} the key's name, kept as it is. */
  withKey: '{label} ({key})',
  /** ◀ for a screen reader: {what} is agent (Staff tab), finish (Floor, Walls) or other (a piece). */
  prevLabel: '{what, select, agent {Previous agent} finish {Previous finish} other {Previous piece}}',
  /** ▶ the same. */
  nextLabel: '{what, select, agent {Next agent} finish {Next finish} other {Next piece}}',
  /** Turn the piece in hand. */
  rotate: 'Rotate',
  /** The same for a screen reader. */
  rotateLabel: 'Rotate the piece',
  /** Rest at home (a verb: the Rest tab's button). */
  restButton: 'Rest',
  /** The same for a screen reader. */
  restLabel: 'Rest here',
  /** Post an agent at a workstation (the Staff tab's button). */
  post: 'Post',
  /** The same for a screen reader: {name} is the agent chosen. */
  postLabel: 'Post {name} at the workstation under the cursor',
  /** Put the piece in hand down (the button). */
  place: 'Place',
  /** The same for a screen reader: {piece} is its short name (the piece line below). */
  placeLabel: 'Place the {piece}',
  /** The same button with nothing in hand, for a screen reader. */
  pickUpLabel: 'Pick up the piece under the cursor',
  /** Take an agent off their workstation (the Staff tab's button). */
  standDown: 'Stand down',
  /** The same for a screen reader. */
  standDownLabel: 'Stand down the agent at this workstation',
  /** Take a piece out of the home (the button). */
  remove: 'Remove',
  /** The same for a screen reader. */
  removeLabel: 'Remove the piece',
  /** Take back the last edit. */
  undo: 'Undo',
  /** Turn the camera to another side. */
  view: 'View',
  /** The same for a screen reader. */
  viewLabel: 'Turn the camera',

  // ------------------------------------------------ the reason line under the plan
  /** The piece in hand at the cursor, and whether it fits there ({verdict}: one of the verdict lines below). */
  reasonHand: '{piece} at {where}: {verdict}',
  /** A piece under the cursor, nothing in hand. Place and Remove are the buttons' words. */
  reasonUnder: '{piece} at {where}: Place picks it up, Remove takes it out',
  /** Nothing in hand nor under the cursor. */
  reasonEmpty: 'Nothing in hand at {where}: choose a piece in the strip',
  /** Where the cursor is: columns from the room's left as seen from the doorway, rows from its back, from 1. */
  where: 'column {c, number, integer}, row {r, number, integer}',
  // Whether the piece in hand fits at the cursor (homeLayout.ts canPlace), said under the plan.
  /** It fits. */
  verdictOk: 'Fits',
  /** Part of it would stand outside the room. */
  verdictOutside: 'Outside the room',
  /** Another piece stands there. */
  verdictOverlap: 'Something is already there',
  /** It would stand on the block kept clear inside the doorway. */
  verdictDoorway: 'Keeps the doorway clear',
  /** The same on a sky floor, whose kept block is where the ride arrives. */
  verdictArrival: 'Keeps the arrival clear',
  /** This line must stand with its back against a wall. */
  verdictWall: 'Goes against a wall',
  /** {cap} is the most of this one line a room holds. */
  verdictCopies: '{cap, number, integer} of these is the most for one room',
  /** A room holds 16 pieces at most. */
  verdictFull: '16 pieces is the most a room holds',
  /** The player stands on those cells. */
  verdictYou: 'You are standing there',
  /** It would wall off part of the room. */
  verdictSealed: 'Would cut off part of the room',
  /** It would stand on a workstation's seat. */
  verdictSeat: "Would block a workstation's seat",
  /** The line is not the player's yet: Order (the button) buys it. */
  verdictUnowned: 'Not yours yet: Order it',
  /**
   * A furniture line's short name, on the plan (its first letter), the strip and the reason line. {piece}: desk,
   * console, holo-table, sofa, bookcase, espresso-bar, piano, green-wall, workstation, or other ({name}, its catalogue name).
   */
  piece: '{piece, select, desk {Desk} console {Console} holo-table {Holo table} sofa {Sofa} bookcase {Bookcase} espresso-bar {Espresso bar} piano {Piano} green-wall {Green wall} workstation {Workstation} other {{name}}}',
  /**
   * A floor's or walls' finish. {finish}: polished-concrete, oak-boards, limestone, glass, exposed-brick, oak-panelling,
   * board-formed-concrete, blackened-steel, or other ({name}, as the home's rules name it).
   */
  finish: '{finish, select, polished-concrete {Polished concrete} oak-boards {Oak boards} limestone {Limestone} glass {Glass} exposed-brick {Exposed brick} oak-panelling {Oak panelling} board-formed-concrete {Board-formed concrete} blackened-steel {Blackened steel} other {{name}}}',
  /** Said when a finish is chosen: {part} is floor or other (walls), {finish} the finish line above. */
  finishSet: '{part, select, floor {Floor: {finish}} other {Walls: {finish}}}',
  /** In the Walls tab on a sky floor, and said there (without a full stop: the card adds one where it shows it). */
  skyWalls: "The sky floor's walls are its windows: there is nothing to finish here",

  // ------------------------------------------------ said after a press
  /** A piece picked up. {waits} is yes when it is a workstation with an agent ({name}) posted at it. */
  pickedUp: '{piece} picked up: Place puts it down, Undo puts it back{waits, select, yes {; {name} waits until it is back in its place} other {}}',
  /** A piece put down: {moved} is yes when it was picked up from elsewhere in the home. */
  placed: '{moved, select, yes {{piece} moved at {where}} other {{piece} placed at {where}}}',
  /** Place with nothing in hand nor under the cursor. */
  nothingToPick: 'Nothing here to pick up: choose a piece in the strip',
  /** The Tower tab's Place where the home has no sky floor here. */
  noSkyFloor: 'This home has no sky floor in this map',
  /** A workstation by its number: {start} is yes at the start of a line (a capital letter in English). */
  station: '{start, select, yes {Workstation {n, number, integer}} other {workstation {n, number, integer}}}',
  /** Under an agent's name: posted here at a workstation since moved or put away. */
  stationGone: 'Workstation moved or put away',
  /** Under an agent's name: posted nowhere. */
  stationFree: 'Free',
  /** After where an agent stands, while they walk with the player. */
  outWithYou: '{where} · out with you',
  /** The Staff tab off a workstation. {post} is yes when an agent ({name}) is chosen. */
  nothingToStaff: 'Nothing to staff at {where}: move onto a workstation{post, select, yes { to post {name}} other {}}',
  /** The Staff tab where the host keeps no staff. */
  notStaffed: 'Staffing is not offered here',
  /** The Staff tab with no agent of the player's own. "agent new" is a console command, kept as it is. */
  noAgents: "No agents of your own yet: name one in the wardrobe's Agents tab, or type agent new and a name in the console",
  /** The Staff tab with no workstation placed. {post} as above. */
  noStation: 'No workstation stands here yet: place one in the Furniture tab{post, select, yes { to post {name}} other {}}',
  /**
   * The Staff tab on workstation {n} at {where}: {here} is yes when someone ({who}) stands there; {mine} is yes when
   * that is the agent chosen ({name}).
   */
  stationLine: 'Workstation {n, number, integer} at {where}: {here, select, yes {{who} is here} other {free}}; {mine, select, yes {Stand down frees it} other {Post puts {name} here}}',
  /** Post where the agent already stands. */
  alreadyAt: '{name} is already at workstation {n, number, integer}',
  /**
   * An agent posted. {moved} is yes when they came from another workstation or home ({from}); {freed} is yes when
   * another agent ({was}) stood there; {out} is yes while the agent walks with the player.
   */
  posted: '{name} is at workstation {n, number, integer} now{moved, select, yes { (moved from {from})} other {}}{freed, select, yes {; {was} is free} other {}}{out, select, yes {; out with you until you part} other {}}',
  /** Stand down where nobody stands. */
  nobodyAt: 'Nobody is at workstation {n, number, integer}',
  /** An agent stood down. */
  left: '{name} left workstation {n, number, integer}',
  /** A piece in hand taken out. */
  takenOut: '{piece} taken out of the home',
  /** Remove with nothing under the cursor. */
  nothingToRemove: 'Nothing here to remove',
  /** A piece taken out from under the cursor. */
  removed: '{piece} removed',
  /** Rotate in the Staff tab. */
  turnInFurniture: 'Workstations turn in the Furniture tab',
  /** Rotate with nothing in hand. */
  nothingToTurn: 'Nothing in hand to turn: choose a piece in the strip',
  /** Undo with nothing to take back. */
  nothingToUndo: 'Nothing to undo',
  /** An edit taken back. */
  undone: 'Undone',
  /** A line ordered from here: its name, its {price} and the credits {left} (amounts). Place is the button's word. */
  ordered: '{item} bought for {price}; {left} left: move it into place and press Place',
  /** Clear pressed. */
  cleared: 'The pieces not placed here are cleared',
} as const
