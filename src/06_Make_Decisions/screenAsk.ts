// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It reads the plain questions a person asks Sloane about what their own screen shows: the
 * city's time, where they stand, how many people and vehicles are about, who waits at the lights, who is on a crosswalk
 * or at work indoors, how busy it is, their speed, the picture's quality and frame rate, and which model talks. The
 * planner and the conversation both read them here, so they agree on what they are:
 * - the planner (intent.ts) calls them talk. Its word lists look for wishes, so "how many people are in the city?" read
 *   as a wish about the crowd ("More people about, or fewer?"), and "what's my speed?" as a wish to drive;
 * - the conversation (07_Execute_Actions/onboarding/voice.ts) answers them from the screen's own list in the page's
 *   words (screenNow.ts factLine) and asks no model. A small model shown the same facts still gives a wrong one often
 *   enough to matter (MANUAL.md, "Onboarding and the spatial HUD", has the figures and how they were taken), and a
 *   fixed question about a known number needs none: the answer comes at once, is the screen's, and is there with no
 *   model.
 * The forms are fixed patterns over the whole sentence, as those about her memory are (keepsake.ts), and narrow on
 * purpose: one word more that changes the question ("what's the time in London?", "how many people can you add?") and
 * it is none of these. A question that counts people or vehicles in other words ("how many people did I pass?") is
 * read by asksCount, and one that asks for a share of them or which group is the larger ("are more people waiting or
 * crossing?") by asksShare: talk too, never a wish, and the model's to answer under the screen's check.
 * What breaks if it is removed? Asking how many people are in the city offers to change how many there are, asking
 * their speed sends the person to a car, and every figure Sloane gives is a small model's reading of her prompt.
 */
import { LEAD, plain } from './keepsake.ts'

/**
 * One thing the screen shows that a person can ask for outright. The counts carry the names the page's one list of the
 * city's figures gives them (07_Execute_Actions/onboarding/screenNow.ts CityCount); `busy` is people and vehicles both.
 */
export type ScreenFact = 'time' | 'place' | 'people' | 'vehicles' | 'waiting' | 'crossing' | 'working' | 'busy' | 'speed' | 'quality' | 'frames' | 'model'

/** The most questions one turn may hold ("what time is it, and where am I?"), and the longest turn read as any. */
const ASKS_MAX = 4
const LONGEST = 160

const PEOPLE = '(?:people|pedestrians|persons|folks|humans|citizens|residents|inhabitants|passers-?by|ppl)'
const VEHICLES = '(?:cars|vehicles)'
/**
 * The city itself, however it is called, and now, however it is said: words that leave a question about it the same. One
 * street of it is not it ("how many cars are on this street?"): the screen counts the whole city and no part of it.
 */
const WHERE = String.raw`(?:in|on|around|across|about|of) (?:(?:the|this|your) (?:whole |entire )?(?:city|town|place|map)|(?:the|these|your) (?:streets|roads)|the (?:street|road))|in (?:crimson noir|agent city|here|total)|there|here|around|about|out|outside`
const WHEN = String.raw`(?:right |just )?now|at (?:the|this) (?:moment|hour|time)|currently|at present|today|tonight|this (?:morning|afternoon|evening)|exactly|roughly|altogether|overall|please|pls|then|sloane`
const IDLE = String.raw`(?:,? (?:${WHERE}|${WHEN}))*`
/** The same, with the verb of a count anywhere among them: "people are there", "people there are in the city". */
const ARE = String.raw`(?:,? (?:are|r|is|${WHERE}|${WHEN}))*`
/** What may stand before the question: a joining word, her name and a courtesy (keepsake.ts LEAD), a "tell me". */
const OPEN = String.raw`(?:(?:so|and|well|um|uh|also|but|now|then|ok|okay|hey|hi|hello)[, ]+)*${LEAD}`
const TELL = String.raw`(?:(?:just )?(?:tell|show|give) me|say|let me know|(?:do )?(?:you|u) (?:happen to )?know|any idea|i(?:'d| would) (?:like|love) to know|i want to know|i wonder|i'm wondering)`
const WHATS = String.raw`wh?at(?:'?s| is| are)?`
const HOW_MANY = String.raw`(?:how many|(?:${WHATS} )?(?:the )?(?:total |current |exact )?(?:number|count) of)`
const ME = String.raw`(?:am i|are we|i am|we are|i'?m|we're)`
/** Who a part of the crowd is asked of: how many people, or whether anyone at all ("is anyone waiting at the lights?"), which the count answers too. */
const WHO = String.raw`(?:${HOW_MANY} ${PEOPLE}${ARE}|(?:is|are)(?: there)? (?:anyone|anybody|someone|somebody|(?:any |many |a lot of |lots of )?${PEOPLE})(?: (?:still|already))?${IDLE})`
const WAITING = String.raw`(?:waiting|stopped|standing|stuck)(?: (?:at|for|by) (?:the |a )?(?:(?:red|traffic) )*(?:lights?|signals?|crosswalks?|crossings?)(?: to change)?| to cross(?: (?:the |a )?(?:streets?|roads?))?)?`
const CROSSING = String.raw`(?:(?:on|using) (?:the |a )?(?:zebra )?(?:crosswalks?|crossings?)|crossing(?: (?:the |a )?(?:streets?|roads?))?)`
const DAYPART = String.raw`(?:day|night|day ?time|night ?time|dawn|morning|noon|midday|afternoon|evening|midnight)`

const ask = (body: string): RegExp => new RegExp(String.raw`^${OPEN}(?:${TELL}[, ]+)?(?:${body})${IDLE}$`, 'i')

/** The forms, a narrower count before a wider one ("how many people are waiting" before "how many people are there"). */
const FORMS: readonly (readonly [ScreenFact, RegExp])[] = [
  ['time', ask(String.raw`${WHATS} the (?:current |local |city |city's )?(?:time|hour)(?: of (?:the )?day)?|what (?:time|hour)(?: of (?:the )?day)? (?:is it|it is|do you have|have you got)|(?:do you have|have you got|you got|got) the time|what about the time|is it (?:still |already )?(?:${DAYPART}|late|early)(?: yet| already| still)?|is it (?:closer|nearer) to ${DAYPART}(?: (?:or|than)(?: to)? ${DAYPART})?`)],
  ['time', new RegExp(String.raw`^${OPEN}${TELL}[, ]+the (?:current |city )?time(?: of day)?${IDLE}$|^and the time${IDLE}$`, 'i')],
  ['place', ask(String.raw`where(?:abouts)? ${ME}(?: (?:at|standing))?|(?:what|which) (?:street|road|avenue|corner|crossing|intersection|district|area|neighbou?rhood|part of (?:the )?(?:city|town)|quarter|block) (?:is this|this is|${ME})(?: (?:standing )?(?:on|in|at|near))?|${WHATS} (?:this|my) (?:street|road|district|area|neighbou?rhood|location|position)(?: called)?|${WHATS} the name of this (?:street|road|district|area|neighbou?rhood)`)],
  ['waiting', ask(String.raw`${WHO} ${WAITING}`)],
  ['crossing', ask(String.raw`${WHO} ${CROSSING}`)],
  ['working', ask(String.raw`${WHO} (?:(?:working|at work|at (?:their|the) desks?)(?: (?:indoors|inside|in (?:the )?(?:offices?|workplaces?|buildings?)))?|indoors|inside)|how many ${PEOPLE} work (?:here|indoors|inside|in (?:the|this) (?:city|town|place))`)],
  ['busy', ask(String.raw`(?:are|is)(?: there)? more (?:${PEOPLE} (?:or|than) ${VEHICLES}|${VEHICLES} (?:or|than) ${PEOPLE})${ARE}|(?:${HOW_MANY} ${PEOPLE} and (?:how many )?${VEHICLES}|${HOW_MANY} ${VEHICLES} and (?:how many )?${PEOPLE})${ARE}|is it (?:very |really |that )?(?:busy|crowded)|(?:is the (?:city|town|place|street)|are the (?:streets|roads)) (?:very |really |that )?(?:busy|crowded|packed|full|quiet|empty)|how (?:busy|crowded) (?:is it|it is)|how (?:busy|crowded|packed|full|quiet|empty) (?:(?:is|are) (?:the|this) (?:city|town|place|streets?|roads?)|(?:the|this) (?:city|town|place|streets?|roads?) (?:is|are))`)],
  ['people', ask(String.raw`${HOW_MANY} ${PEOPLE}${ARE}(?: (?:live|living|walking|walking around|out and about)${ARE})?|are there (?:many|a lot of|lots of) ${PEOPLE}|${WHATS} the population|how (?:big|large) is the (?:crowd|population)`)],
  ['vehicles', ask(String.raw`${HOW_MANY} ${VEHICLES}${ARE}(?: (?:driving|driving around|moving)${ARE})?|are there (?:many|a lot of|lots of) ${VEHICLES}|how much traffic${ARE}|is there (?:much|a lot of|lots of) traffic|how(?:'?s| is) (?:the )?traffic|is (?:the )?traffic (?:very |really |that )?(?:heavy|light|bad|busy|slow)(?: or (?:heavy|light|not))?`)],
  ['speed', ask(String.raw`how fast (?:${ME}(?: (?:going|driving|moving|travell?ing))?|is (?:the|my|our) car (?:going|driving|moving|travell?ing))|${WHATS} (?:my|our|the|the car's) (?:current )?speed|what speed ${ME} (?:going|doing|driving|driving at|at)`)],
  ['quality', ask(String.raw`${WHATS} (?:the|my) (?:current )?(?:picture|graphics|image|visual) (?:quality|tier|settings?)(?: (?:set )?(?:to|at))?|what are (?:the|my) graphics(?: set)? (?:to|at|on)|what (?:(?:picture|graphics|image|visual) )?(?:quality|graphics|tier)(?: tier| level| settings?)? (?:${ME}|is (?:it|this|the city|the picture))(?: (?:on|at|in|using|running|running at|running on|set to))?`)],
  ['frames', ask(String.raw`${WHATS} (?:my|the|our) (?:current )?(?:frame ?rate|fps|frames (?:a|per) second)|(?:how many|what) (?:fps|frame ?rate|frames (?:a|per) second)(?: (?:${ME}|do i|do we|is (?:it|this|the city))(?: (?:getting|have|get|at|on|running|running at|doing))?)?`)],
  ['model', ask(String.raw`(?:what|which)(?: (?:kind|sort|type) of)?(?: (?:ai|language|local))* (?:model|ai|llm) (?:are you|you are|do you (?:use|run|run on)|you (?:use|run on)|(?:are you|you are|you're) (?:using|running|running on|powered by|based on|built on)|(?:powers|runs) you|is (?:answering|behind you|powering you))|what (?:are you|do you) (?:running|run) on|${WHATS} your model|(?:do you run|are you(?: running)?) (?:local|locally|(?:on|in) (?:my|this) (?:own )?(?:computer|device|machine|phone|tablet|laptop|pc|browser|page))`)],
]

/** Whether more people wait or cross: the two counts answer it. */
const WAIT_OR_CROSS = ask(String.raw`(?:are|is)(?: there)? more ${PEOPLE} (?:${WAITING} (?:or|than) ${CROSSING}|${CROSSING} (?:or|than) ${WAITING})`)

/** What one question asks for, or null when it is none of the forms. */
const factOf = (said: string): ScreenFact | null => FORMS.find(([, re]) => re.test(said))?.[0] ?? null

/**
 * What `text` asks of the screen, in the order asked, or null when any part of it is something else: one question, or a
 * few joined by a mark or an "and" ("what time is it, and how many people are out?"), each of them one of the forms
 * from end to end.
 */
export function screenAsk(text: string): readonly ScreenFact[] | null {
  if (typeof text !== 'string') return null
  const said = plain(text)
  if (said === '' || said.length > LONGEST) return null
  const whole = factOf(said)
  if (whole !== null) return [whole]
  if (WAIT_OR_CROSS.test(said)) return ['waiting', 'crossing']
  const parts = said.split(/\s*[?!.;,]+(?:\s+|$)|\s+(?:and|plus)\s+/i).map(plain).filter((p) => p !== '')
  if (parts.length < 2 || parts.length > ASKS_MAX) return null
  const facts = parts.map(factOf)
  return facts.every((f) => f !== null) ? [...new Set(facts)] : null
}

/** A question that opens by counting people or vehicles, any kind of them ("how many parked cars", "how many of these people"). */
const COUNTING = new RegExp(String.raw`^${OPEN}(?:${TELL}[, ]+)?(?:${HOW_MANY} (?:of )?(?:[\w-]+ )?(?:${PEOPLE}|${VEHICLES}|taxis|cabs|buses|trucks|vans|bikes)|how much traffic)\b`, 'i')
/** What makes it a wish after all ("how many people can you add?", "how many more cars?"), or more than the one question. */
const WISHES = /\b(?:add|more|fewer|less|max|maximum|make|set|put|send|spawn|should|want|need|like)\b/i
const GOES_ON = /[.,;:!?]\s|\b(?:and|but|then|so)\b/i

/**
 * Whether `text` is one question that counts people or vehicles as they are ("how many people did I pass?", "how many
 * taxis are there?") in words the forms above do not take. It wishes for nothing, so the planner must not read a wish
 * about the crowd or the traffic into it.
 */
export function asksCount(text: string): boolean {
  if (typeof text !== 'string') return false
  const said = plain(text)
  const opening = said.length > LONGEST ? null : COUNTING.exec(said)
  if (opening === null) return false
  const rest = said.slice(opening[0].length)
  return !WISHES.test(rest) && !WISHES.test(opening[0].replace(new RegExp(String.raw`^${OPEN}(?:${TELL})?`, 'i'), '')) && !GOES_ON.test(rest)
}

/** A question that opens by asking for a part of them ("what share of the people"), or whether there are more of one than of another ("are more people waiting or"). */
const SHARE = new RegExp(String.raw`^${OPEN}(?:${TELL}[, ]+)?(?:(?:(?:what|which) (?:share|part|portion|fraction|proportion|percentage|percent)|how (?:much|many)) of (?:(?:the|all|these|those) )*(?:${PEOPLE}|${VEHICLES}|crowd|traffic|population)\b|(?:are|is) (?:there )?(?:more|fewer|less) (?:of the )?(?:${PEOPLE}|${VEHICLES}|traffic)\b.* (?:or|than)\b)`, 'i')

/**
 * Whether `text` is one question about a share of the people or the vehicles, or about which of two groups of them is
 * the larger. The "more" in it compares and wishes for nothing ("are there more cars than people?").
 */
export function asksShare(text: string): boolean {
  if (typeof text !== 'string') return false
  const said = plain(text)
  const opening = said.length > LONGEST ? null : SHARE.exec(said)
  if (opening === null) return false
  const rest = said.slice(opening[0].length)
  return !WISHES.test(rest) && !GOES_ON.test(rest)
}
