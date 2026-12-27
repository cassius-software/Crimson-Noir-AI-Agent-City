// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the English of Sloane's card and chip (07_Execute_Actions/Concierge.tsx): the name
 * question, the greetings, the goal dialogue's frame, the conversation's waits and refusals, the ways to get a model,
 * the brief's buttons, and the chip. Sloane (they/them) is the city's concierge; {name} is always their name, kept as
 * it is. What the city hands the card ready made stays as handed: the goal engine's questions, answers and plan
 * (06_Make_Decisions/intent.ts), a mentor's nudge, the model's own words, a router's reason, an agent's reading.
 * What breaks if it is removed? Sloane's card would have no words in any language.
 */
export const sloane = {
  /** The chip, on a phone, before the player has given a name. */
  yourName: 'Your name?',
  /** The chip, on a wider screen, before the player has given a name. */
  callYou: 'What should I call you?',
  /** The chip's main button, and a link on the card: {name} is Sloane's name. */
  tellGoal: 'Tell {name} a goal',
  /** The chip's button that opens the list of every control. */
  controls: 'Controls',
  /** The chip's button that opens the wardrobe. */
  look: 'Look',
  /** The card's and the chip's name for a screen reader: {name} is Sloane's name. */
  concierge: '{name}, your concierge',
  /** Beside Sloane's name at the top of the card: their role and their pronouns (they/them in English). */
  role: 'Concierge · they/them',
  /** The button that closes the card. */
  close: 'Close',
  /** Sloane's first words on a first visit: {name} is Sloane's name. */
  ask: 'Hi, I’m {name}, your concierge. I’ll get you set up — what should I call you?',
  /**
   * Over the goal field, before a goal is given. The goal engine (intent.ts) reads English only for now: a translation
   * says so, and the field's examples (goalShort, goalLong) keep the English words that work.
   */
  goalPrompt: 'What would you like the city to do? The time of day, the crowds, the traffic, how it runs, where to go — say it plainly.',
  /** Over the list of every control, once the player has a name: {player} is that name. */
  helpNamed: 'Here’s everything you can do, {player}.',
  /** Over the list of every control, before the player has given a name. */
  help: 'Here’s everything you can do.',
  /** The greeting after a new player names themselves: {player} is that name, drawn in bold. */
  greetNew: 'Great to meet you, {player}. Your avatar is ready — let’s get you moving.',
  /** The greeting after a player changes their name: {player} is the new name, drawn in bold. */
  greetRenamed: 'Got it — I’ll call you {player} from now on. Your avatar is ready.',
  /** The greeting for a player coming back: {player} is their name, drawn in bold. */
  greetBack: 'Welcome back, {player}. Your avatar is ready whenever you are.',
  /** The greeting when the player skipped the name question. */
  greetSkipped: 'No problem — you can tell me later. Here’s how to get around.',
  /** Under the greeting: a link into the goal dialogue. */
  orTell: 'or tell me what you’d like the city to do',
  /** Under a nudge: puts the card away. */
  gotIt: 'Got it',
  /** In the list of every control: opens the name question again. */
  changeName: 'Change my name',
  /** In the list of every control, before the player has given a name: {name} is Sloane's name. */
  tellName: 'Tell {name} your name',
  /** In the list of every control: opens the wardrobe. */
  changeLook: 'Change my look',
  /** The name field's placeholder and its name for a screen reader. */
  namePlaceholder: 'Your name',
  /** The button that sends the name, a goal or an answer. */
  continue: 'Continue',
  /** The button beside it while the player changes a name they have, and beside the goal field. */
  cancel: 'Cancel',
  /** The button beside the name field on a first visit. */
  skip: 'Skip',
  /** The button beside the answer field: back to the question before. */
  back: 'Back',
  /** The button that sends a line of the conversation. */
  send: 'Send',
  /** The button that ends the conversation. */
  done: 'Done',
  /** Goals offered as chips before the player types one. Each sends the English goal it stands for. */
  starterNight: 'Make it night',
  /** As starterNight: the hour of warm, low sunlight. */
  starterGolden: 'Golden hour',
  /** As starterNight: the city runs more smoothly. */
  starterSmoother: 'Smoother',
  /** As starterNight: fewer people in the streets. */
  starterFewer: 'Fewer people',
  /** As starterNight: a tour of the city. */
  starterTour: 'Show me around',
  /** The goal chips' group, for a screen reader, before a goal is given. */
  goalsToTry: 'Goals to try',
  /** The answer chips' group, for a screen reader, while a question is open. */
  quickReplies: 'Quick replies',
  /** The goal field's placeholder on a phone: an English goal that works (see goalPrompt). */
  goalShort: 'Make it night…',
  /** The goal field's placeholder on a wider screen: English goals that work (see goalPrompt). */
  goalLong: 'Make it night, or take me to the harbour',
  /** The answer field's placeholder, under a question with answer chips (English only for now, see goalPrompt). */
  ownWay: 'Or say it your own way',
  /** The goal field's name for a screen reader. */
  yourGoal: 'Your goal',
  /** The answer field's name for a screen reader. */
  yourAnswer: 'Your answer',
  /** The conversation field's placeholder on a phone. */
  sayShort: 'Say something…',
  /** The conversation field's placeholder on a wider screen. */
  sayLong: 'Say something, or ask for a change',
  /** The conversation field's name for a screen reader: {name} is Sloane's name. */
  wordsTo: 'Your words to {name}',
  /** Read by a screen reader before the player's own words, which follow in quotation marks. */
  youSaid: 'You said:',
  /** While the model gets ready for its first answer. */
  starting: 'Starting the model… the first answer takes longer',
  /** While the model works on an answer. */
  thinking: 'Thinking…',
  /** Stops the answer, or stops getting the model. */
  stop: 'Stop',
  /** Asks the last line again. */
  askAgain: 'Ask again',
  /** When no language model answers the page: “make it night” is an English goal that works (see goalPrompt). */
  noModel: 'No language model is answering this page yet, so I can’t chat. I can still change the city for you: try “make it night”.',
  /** When the model's answer took too long. */
  slow: 'The model took too long to answer. Ask again, or try something shorter.',
  /** When the model's answer failed the city's screen: it is not shown. */
  held: 'I won’t repeat what the model answered: it didn’t pass the city’s screen. Ask me something else.',
  /** When the player's own words failed the city's screen: not repeated, not sent anywhere. */
  refused: 'Let’s keep it to the city. What would you like it to do?',
  /** When the model could not answer. */
  failed: 'The model couldn’t answer this time. Ask again in a moment.',
  /** After the player pressed Stop. */
  stopped: 'Stopped. Say something else, or ask again.',
  /** The button that uses the model this browser already keeps. */
  useKept: 'Use the model kept here',
  /** The button that gets the site's model: {size} is its size as the site gives it ("0.4 GB"). */
  getModel: 'Get the model · {size}',
  /** The button that opens the picker for a model file on this device. */
  chooseFile: 'Choose a model file',
  /** The hint beside the picker: Qwen2.5 0.5B Instruct, Q4_K_M and .gguf are names, kept as they are. */
  smallModel: 'A small model file runs right in this page: a .gguf such as Qwen2.5 0.5B Instruct at Q4_K_M, about 0.4 GB.',
  /** When this browser cannot run a model file: {why} is the missing piece, in English. */
  noPageModel: 'This browser can’t run a model inside the page ({why}).',
  /** When the app's own model could not start: {why} is the app's reason, in English. */
  appModel: 'The model inside this app couldn’t start: {why}.',
  /** The site's model is already kept: {title} is the model's name; {where} is 'page' in the app, else 'browser'. */
  siteKept: '{where, select, page {{title} is kept in this page already.} other {{title} is kept in this browser already.}}',
  /** The site's model, offered: {title} its name, {size} its size. Apache-2.0 is its licence, kept as it is. */
  siteHint: '{title}, {size}: downloaded once from this site, checked against the copy this page was built for, and kept in this browser (Apache-2.0).',
  /** As siteHint, for the model that came with the app. */
  appHint: '{title}, {size}: it came with this app, and is checked against the copy the app was built for and kept in this page (Apache-2.0).',
  /** As siteHint, for the model that came with the package and its launcher. */
  launcherHint: '{title}, {size}: it came with this package and is served by its launcher on this machine, checked against the copy this page was built for, and kept in this browser (Apache-2.0).',
  /** The other way to a model: Ollama, LM Studio and llama.cpp are names, kept as they are. */
  server: 'Or start Ollama, LM Studio or a llama.cpp server on this computer and ask again.',
  /** As server, on a page served from another computer: {origin} is the page's address and OLLAMA_ORIGINS a setting, both kept as they are. */
  serverOrigin: 'Or start Ollama, LM Studio or a llama.cpp server on this computer and ask again (Ollama answers this page only with {origin} in OLLAMA_ORIGINS).',
  /** A fold that opens the places the page looked for a model, in English. */
  whereLooked: 'Where I looked',
  /** Getting the model, before its size is known: {from} is 'site' (a download), 'launcher' or 'app' (a copy). */
  getting: '{from, select, site {Downloading…} launcher {Copying from the launcher…} other {Copying from the app…}}',
  /** Getting the model: {done} of {total} megabytes ({unit} 'MB') or kilobytes ({unit} 'KB'); {from} as in getting. */
  gettingAmount: '{from, select, site {Downloading} launcher {Copying from the launcher} other {Copying from the app}} · {done, number, integer} of {total, number, integer} {unit, select, MB {MB} other {KB}}',
  /** Keeping the model in the page once it has come: {pct} is how far, in percent. */
  keeping: 'Keeping it in this page · {pct, number, integer}%',
  /** The progress bar's name for a screen reader while the model comes: {from} as in getting. */
  barGetting: '{from, select, site {Downloading the model} launcher {Copying the model from the launcher} other {Copying the model from the app}}',
  /** The progress bar's name for a screen reader while the model is kept. */
  barKeeping: 'Keeping the model in this page',
  /** The strip under the card's other views while the model comes: {name} is Sloane's name; {from} as in getting. */
  stripGetting: '{from, select, site {Downloading {name}’s model} launcher {Copying {name}’s model from the launcher} other {Copying {name}’s model from the app}}',
  /** The strip's bar while the model is kept: {name} is Sloane's name. */
  stripKeeping: 'Keeping {name}’s model in this page',
  /** The strip's short line on the chip while the model comes: {name} is Sloane's name, {pct} how far in percent. */
  chipGetting: '{name}’s model · {pct, number, integer}%',
  /** The strip's short line on the chip while the model is kept. */
  chipKeeping: 'Keeping {name}’s model · {pct, number, integer}%',
  /** The Stop button's name for a screen reader while the model comes: {name} is Sloane's name. */
  stopModel: 'Stop getting {name}’s model',
  /** Over the brief's steps already carried out. */
  planDone: 'Done',
  /** Over the brief's steps still to come. */
  planLater: 'Plan',
  /** Read by a screen reader before a step carried out. */
  stepDone: 'Done:',
  /** Read by a screen reader before a step still to come. */
  stepLater: 'To do:',
  /** The list of the team's agents at work, for a screen reader. */
  team: 'The team at work',
  /** An agent the safety gate stopped. */
  isolated: 'isolated by the gate',
  /** An agent at work that has not said what it reads yet. */
  reading: 'reading the city',
  /** Under the team's first rows: {n} more agents. */
  more: 'and {n, number, integer} more',
  /** The button that copies the brief for an engineer. */
  copyBrief: 'Copy brief',
  /** The same button once the brief is copied. */
  copied: 'Copied',
  /** The field that shows the brief when it could not be copied, for a screen reader. */
  briefByHand: 'The brief, to copy by hand',
  /** Opens the list of every control (a brief about the controls offers it). */
  showControls: 'Show the controls',
  /** Starts the goal dialogue again. */
  another: 'Another goal',
} as const
