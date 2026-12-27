// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is what Sloane says of themself, word for word: who they are and what they can do, that
 * they are software, who wrote them, how to change the way they talk, and their nature; the same ten things everyone
 * in the city answers plainly (plainTalk.ts PLAIN_ASKS); and the one line that says a change asked for in words has
 * been made, or taken back. These are fixed because they are facts, or matter too much to leave to a model that may
 * invent: a small one asked what it can do answers with somebody else's list. They need no model, so they are said at
 * once on a phone that takes a minute to read a prompt, and where no model answers at all.
 * Each answer is written in three tones and in up to three parts: the answer, what else is worth knowing, and more
 * still. The length says how many are said, the humour may add one aside, beside the part it plays on, and formal
 * manners write it out (sloaneSelf.ts). An answer already given in the conversation says so, so asking twice does not
 * sound like a machine that did not hear. The four answers about how someone is (CARE_ASKS) are one line each that no dial touches: nobody
 * in trouble gets a joke, a shorter answer or "as I said".
 * Pure: no DOM, no engine, no clock, no randomness, and nothing here throws.
 * What breaks if it is removed? Without a model Sloane cannot say who they are; with one, what they say of themself is
 * whatever it makes up, that they are a human being included.
 */
import { DRIVES, natureWords, yearName, type Nature } from './nature.ts'
import { mindLines, NATURE_ASKS, sentences, type NatureAsk } from './natureTalk.ts'
import { isCareAsk, PLAIN_ASKS, type CARE_ASKS, type PlainAsk } from './plainTalk.ts'
import { DIALS_DEFAULT, inManners, natureOfSelf, plainDials, toneOf, type DialName, type SloaneSelf, type Stop, type Tone } from './sloaneSelf.ts'

/** What only Sloane is asked: who they are, what they can do, how to change them, who wrote them, and what to call them. */
export const OWN_ASKS = ['who', 'can', 'how', 'made', 'pronouns'] as const
export type OwnAsk = (typeof OWN_ASKS)[number]
/** Everything about Sloane that has a fixed answer. */
export const SELF_ASKS: readonly SelfAsk[] = Object.freeze([...PLAIN_ASKS, ...NATURE_ASKS, ...OWN_ASKS])
export type SelfAsk = PlainAsk | NatureAsk | OwnAsk
/** Where Sloane is asked: on the card in the city, or in the console alone, where no city runs (onboarding/voice.ts ChatPlace). */
export type SelfPlace = 'city' | 'console'

/** A change asked for in words: one dial to a stop, or every dial back where the city put it. */
export type SelfChange = { readonly dial: DialName; readonly stop: Stop } | { readonly dial: 'all' }

/** The answer, then what else is worth knowing, then more still. */
type Parts = readonly [core: string, more?: string, full?: string]
type InTones = Readonly<Record<Tone, Parts>>
/**
 * One aside for each kind of humour, where the subject bears one: a sentence, said right after the first part, which it
 * plays on, or `last` where the parts read on from one another.
 */
interface Aside { readonly dry: string; readonly playful: string; readonly last?: true }
interface Answer { readonly said: InTones; readonly aside?: Aside }

/** What Sloane says when someone's life may be at stake, to someone who was hurt, when asked for a doctor, and to someone having a hard time. */
export const CARE_LINES: Readonly<Record<(typeof CARE_ASKS)[number], string>> = Object.freeze({
  urgent: "I'm software, and I can't call anyone for you. If this is real, phone 911 or your local emergency number now, or get someone near you to call.",
  harm: "I'm sorry. That's not your fault. I'm only software, so please tell someone you trust, and if you're not safe right now, phone 911 or your local emergency number.",
  health: "I'm no doctor, and I won't guess. Please ask one, and soon if it worries you. If it can't wait, phone 911 or your local emergency number.",
  low: "I'm sorry. That sounds heavy, and I'm only software. A person can help more than I can: someone you trust, a doctor, or a helpline where you live.",
})

/** What the other way of making a change is, wherever Sloane is asked. */
const ELSEWHERE: Readonly<Record<SelfPlace, string>> = {
  city: 'My tab on the wardrobe card has the rest, my voice included. Look opens it.',
  console: 'Typing sloane set in this console lists the rest.',
}
const ALL_BACK = 'Say "be yourself again" and every dial goes back to how the city wrote me.'
const CONSOLE_ONLY = "The city isn't running here, so from this console I can only talk."

/** Everything but the care answers, for `self` asked at `place`. */
const ANSWERS: Readonly<Record<Exclude<SelfAsk, (typeof CARE_ASKS)[number]>, (self: SloaneSelf, place: SelfPlace, nature: Nature) => Answer>> = {
  who: (_, place) => {
    const can = "I can change the hour, the crowds, the traffic, the picture and the sound, and send sub-agents out to work."
    const more = (city: string): readonly [string, string] => (place === 'city' ? [city, can] : [CONSOLE_ONLY, 'Type help to see what it can do.'])
    return {
      said: {
        warm: ["I'm Sloane, the concierge of this city, and software like everyone who lives in it.", ...more("Tell me what you'd like, and I'll see to it.")],
        plain: ["I'm Sloane, the concierge of this city. I'm software, like everyone who lives in it.", ...more('You say what you want, and I set it up.')],
        brisk: ['Sloane, concierge. Software, like everyone here.', ...more('Say what you need.')],
      },
      // Of the city, which is not there from the console alone.
      ...(place === 'city' && { aside: { dry: 'The city runs on time, and I take the credit.', playful: "Think of me as the city's front door, with opinions." } }),
    }
  },
  can: (_, place) => (place === 'console'
    ? {
        said: {
          warm: ['From this console I can only talk, and gladly.', 'The hour, the crowds, the traffic, the picture and the sound are for the city itself, and that needs a browser or an app with WebGPU.', "Type help and you'll see what the console can do."],
          plain: ['From this console I can only talk.', 'The hour, the crowds, the traffic, the picture and the sound change in the city itself, and that needs a browser or an app with WebGPU.', 'Type help to see what the console can do.'],
          brisk: ['Here I can only talk.', 'Everything else needs the city, and that needs a browser or an app with WebGPU.', 'Type help for the rest.'],
        },
        aside: { dry: 'I do it well, at least.', playful: 'I am a very good listener, though.' },
      }
    : {
        said: {
          warm: ['I look after the time of day, the crowds, the traffic, the picture and the sound, and any of it can change.', "I can also show you the controls, or send sub-agents to work at any of the city's sixteen workplaces.", "Say it in your own words, and if anything isn't clear I'll ask."],
          plain: ['I can change the time of day, the crowds, the traffic, the picture and the sound.', "I can also show the controls, and send sub-agents to work at the city's sixteen workplaces.", "Say it in your own words. If something isn't clear, I ask."],
          brisk: ['Time of day, crowds, traffic, picture, sound: I can change them all.', 'I can show the controls and send sub-agents, too.', 'Say it in your own words.'],
        },
        aside: { dry: 'Miracles take a little longer.', playful: 'Ask for midnight at noon: it never gets old.' },
      }),
  how: (_, place) => ({
    said: {
      warm: ['You can change how I talk just by telling me: be brief, be formal, no jokes, only speak when I ask.', ELSEWHERE[place], ALL_BACK],
      plain: ['You can change how I talk. Say "be brief", "be formal", "no jokes" or "only speak when I ask".', ELSEWHERE[place], ALL_BACK],
      brisk: ['That can change. Say "be brief", "be formal" or "no jokes".', ELSEWHERE[place], ALL_BACK],
    },
  }),
  made: () => ({
    said: {
      warm: ['I was written along with this city, as part of Crimson Noir: Agent City.', 'When a language model writes my words, the console says which one: type operator unlock there, then ask.', 'This answer was written by hand, though.'],
      plain: ['I was written with this city. Both are part of Crimson Noir: Agent City.', 'If a language model writes my words, the console says which one: type operator unlock there, then ask.', 'This answer is written by hand.'],
      brisk: ['Written with this city, as part of Crimson Noir: Agent City.', 'Type operator unlock and then ask in the console to see which language model writes my words, if one does.', 'This part is written by hand.'],
    },
    aside: { dry: 'I have seen worse beginnings.', playful: 'We share a birthday, the city and I.' },
  }),
  pronouns: (self, place) => {
    const any = self.pronouns === 'any'
    const change = place === 'city' ? 'You can change it on my tab of the wardrobe card.' : 'Typing sloane set pronouns in this console lists the others.'
    return {
      said: {
        warm: [`${any ? 'Any pronouns will do' : `I go by ${self.pronouns}`}. I'm software, so I'm neither a man nor a woman.`, change],
        plain: [`${any ? 'Any pronouns' : cap(self.pronouns)}. I'm software, neither a man nor a woman.`, change],
        brisk: [`${any ? 'Any' : cap(self.pronouns)}. I'm software: neither a man nor a woman.`],
      },
    }
  },
  real: () => ({
    said: {
      warm: ["I'm software, not a person.", 'This city is software too, and so is everyone who lives in it, and a language model may write some of my words.', "Ask me any time, and you'll get the same answer."],
      plain: ["I'm software, not a person.", 'This city is software too, and so is everyone who lives in it. A language model may write some of my words.', 'The answer is the same whenever you ask.'],
      brisk: ['Software. Not a person.', 'Same goes for everyone who lives here.', 'A language model may write some of my words.'],
    },
    aside: { dry: 'I checked.', playful: 'No pulse, no coffee breaks.' },
  }),
  age: () => ({
    said: {
      warm: ["I'm software, so I have no age, and I'm written as a grown adult.", 'The city and I were written together, if that helps.'],
      plain: ["No age. I'm software, written as a grown adult.", "I'm as old as this city's code."],
      brisk: ['No age. Software, written as a grown adult.'],
    },
    aside: { dry: "I've aged well, for a program.", playful: "I don't look a day over version one." },
  }),
  dear: () => ({
    said: {
      warm: ["That's kind of you, but I'm software, and I'm here to help. I can't be anyone's sweetheart.", 'What I can do is look after your city.'],
      plain: ["Thank you, but no. I'm software, and I'm here to help.", "Is there something you'd like done?"],
      brisk: ["Kind, but no. I'm software.", 'What do you need?'],
    },
  }),
  own: () => ({
    said: {
      warm: ["There's nothing there to tell. I'm software, with no family, no faith, no vote and no pay.", "I'd sooner hear what you'd like to do."],
      plain: ["None of that applies to me. I'm software: no family, no faith, no vote, no pay."],
      brisk: ["None of the above. I'm software."],
    },
    aside: { dry: 'Not even a library card.', playful: 'It does keep the paperwork down.' },
  }),
  player: () => ({
    said: {
      warm: ["I won't guess at that. You know yourself far better than I could.", 'I hear what you ask of the city, and that says nothing about who you are.'],
      plain: ["I don't read people, and I won't guess.", 'You know yourself best.'],
      brisk: ['Not mine to say.', 'You know you best.'],
    },
  }),
  // What the page keeps of a visitor: the name they gave (Concierge's profile) and the turns of this visit, on the device,
  // but for a model the player has set up to answer from somewhere else (09_Cognition/router.ts).
  known: () => ({
    said: {
      warm: ["Your name, if you gave me one, and what you've said to me this visit.", "It stays on this device, unless you've set up a model that runs somewhere else, which then reads what we say.", "I don't know who you are beyond that, and I don't guess."],
      plain: ["Your name, if you gave it, and what you've said to me this visit.", "It stays on this device, unless you've set up a model that runs somewhere else, which then reads what we say.", 'I know nothing else about you.'],
      brisk: ['Your name, if you gave it, and what you said this visit.', "It stays on this device, unless you've set up a model that runs elsewhere.", 'Nothing else.'],
    },
  }),
  sign: (_, __, nature) => {
    const year = yearName(nature.year)
    const custom = `The year is a custom I ${['make little of', 'keep lightly', 'hold dear'][nature.keeps]}, and it explains nothing about me.`
    return {
      said: {
        warm: [`I was never born, but the city gave me a year all the same: ${year}.`, custom],
        plain: [`I wasn't born. The city has me down as ${year}.`, custom],
        brisk: [`Never born. On paper, ${year}.`, 'It explains nothing.'],
      },
      aside: { dry: 'Nobody baked a cake.', playful: 'I still say yes to a lantern.' },
    }
  },
  drive: (_, __, nature) => {
    const [a, b, c] = nature.drives.map((n) => DRIVES[n - 1].doing)
    return {
      said: {
        warm: [`${cap(a)}, before anything else.`, `Then ${b}. That's how I was written.`, `And ${c}, when there's room for it.`],
        plain: [`${cap(a)} first, then ${b}.`, "That's how I'm written.", `After those, ${c}.`],
        brisk: [`${cap(a)}. Then ${b}.`, `Then ${c}.`],
      },
      aside: { dry: "It's in the job description.", playful: 'That, and a tidy skyline.', last: true },
    }
  },
  mind: (_, __, nature) => {
    const [first, second] = mindLines(nature)
    const [a, b] = natureWords(nature.levels)
    return {
      said: {
        warm: [first, second, "That's how I'm written, anyway."],
        plain: [`I'm ${a} and ${b}.`, first, second],
        brisk: [`${cap(a)}, ${b}.`, first, second],
      },
      aside: { dry: 'The brochure says charming.', playful: 'My references are mostly buildings.', last: true },
    }
  },
}

const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1)
/** How many of an answer's parts each length says. */
const PARTS: Readonly<Record<Stop<'length'>, number>> = { short: 1, usual: 2, full: 3 }
/** The most sentences of an answer at a short length, the aside among them (sloaneSelf.ts DIAL_WORDS: 'a sentence or two'). */
const SHORT_SENTENCES = 2

/** Words that keep their capital in the middle of a sentence: 'As I said, I'm software'. */
const KEEPS_CAPITAL = /^(?:I\b|Sloane\b)/
/** The answer again, to someone who has had it in this conversation. */
const again = (line: string): string => `As I said, ${KEEPS_CAPITAL.test(line) ? line : line.charAt(0).toLowerCase() + line.slice(1)}`

/**
 * What Sloane says to `ask` as `self`, asked at `place`: as many parts as the length allows, the humour's aside after
 * the first of them or after the last (Aside; at a short length only where the two make a sentence or two), in the
 * manners set. `said` holds what Sloane has said in the conversation so far: an answer already among it is given again
 * in one part, as something said before. The care answers are their one line, whatever the rest.
 */
export function selfAnswer(ask: SelfAsk, self: SloaneSelf, place: SelfPlace = 'city', said: readonly string[] = []): string {
  if (isCareAsk(ask)) return CARE_LINES[ask]
  const answer = ANSWERS[ask](self, place, natureOfSelf(self))
  const parts = answer.said[toneOf(self)].filter((p): p is string => p !== undefined)
  const joke = self.humour === 'dry' || self.humour === 'playful' ? answer.aside?.[self.humour] : undefined
  const [first, ...rest] = parts.slice(0, PARTS[self.length])
  const aside = joke !== undefined && (self.length !== 'short' || sentences(first).length < SHORT_SENTENCES) ? [joke] : []
  const line = inManners([first, ...(answer.aside?.last ? [...rest, ...aside] : [...aside, ...rest])].join(' '), self)
  return said.includes(line) ? inManners(again(parts[0]), self) : line
}

/**
 * The questions the sample on Sloane's tab of the wardrobe card answers (SloaneEditor.tsx), one at a time, as a player
 * would put them: between them they show what every dial does to an answer.
 */
export const SAMPLES: readonly (readonly [ask: SelfAsk, asked: string])[] = Object.freeze([
  ['who', 'Who are you?'], ['can', 'What can you do?'], ['mind', 'What are you like?'], ['real', 'Are you real?'],
  ['drive', 'What drives you?'], ['made', 'Who made you?'], ['sign', 'What’s your sign?'],
] as const)

/** What Sloane says as a change is made, by dial and stop: said in the new way already. */
const CHANGED: { readonly [K in DialName]: Readonly<Record<Stop<K>, string>> } = {
  tone: { own: 'Back to my own tone.', warm: 'Warmer it is.', plain: 'Plain it is.', brisk: 'Brisk. Got it.' },
  manners: { everyday: 'No more formality, then.', formal: 'Very well. I will speak formally from now on.' },
  humour: { own: "I'll joke when a joke turns up.", none: 'No more jokes.', dry: 'Dry it is. Do try to contain yourself.', playful: 'Playful it is. You asked for it.' },
  length: { short: 'Short answers from now on.', usual: 'Back to my usual length.', full: "Longer answers from now on, where there's more to say." },
  first: { yes: "I'll speak up when I have a tip for you.", no: "I'll only speak when you ask." },
}
/** The same for a tone asked for that is the one in force by nature already: kept from now on, and no other to be heard. */
const AS_IT_IS: Readonly<Record<Tone, string>> = {
  warm: "This is as warm as I get, but I'll keep to it.",
  plain: "I'm plain already, and I'll stay that way.",
  brisk: "Brisk already. I'll stay so.",
}
/** What puts one change back, offered where there is something to put back (06_Make_Decisions/sloaneAsk.ts takesBack). */
const TAKE_BACK = 'Say "undo that" to take it back.'

/**
 * What Sloane says to `changes` asked for in words: `self` is Sloane once they are made, and `was` before. A change that
 * was so already says that, and so does a tone that sounds no different; one that moves a dial off the city's own
 * setting, or puts back dials the player had set, says how to take it back, once.
 */
export function changeAnswer(changes: readonly SelfChange[], self: SloaneSelf, was: SloaneSelf): string {
  const said: string[] = []
  let back = false
  for (const change of changes) {
    if (change.dial === 'all') {
      said.push(plainDials(was) ? 'This is my usual self.' : 'Back to my usual self.')
      back ||= !plainDials(was)
      continue
    }
    const { dial, stop } = change
    if (was[dial] === stop) continue
    if (dial === 'tone' && stop !== 'own' && toneOf(was) === stop) { said.push(AS_IT_IS[toneOf(was)]); continue }
    said.push((CHANGED[dial] as Readonly<Record<string, string>>)[stop])
    back ||= stop !== DIALS_DEFAULT[dial]
  }
  if (!said.length) return inManners("That's how I talk already.", self)
  return inManners([...said, ...(back ? [TAKE_BACK] : [])].join(' '), self)
}

/** What Sloane says once the last change is taken back, as they are then. */
export const takenBack = (self: SloaneSelf): string => inManners("All right, I'm back to how I talked before.", self)

/** `self` with `changes` made: each dial at its stop, or, for all of them, the five dials back where the city put them. */
export function changed(self: SloaneSelf, changes: readonly SelfChange[]): SloaneSelf {
  return changes.reduce<SloaneSelf>((s, c) => (c.dial === 'all' ? { ...s, ...DIALS_DEFAULT } : { ...s, [c.dial]: c.stop }), self)
}
