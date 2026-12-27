// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It says who a person is when the player talks to them, and what they say when no model
 * answers. Who they are is a TalkWho: the label over their head (the city's own 'Pedestrian 1234 (Rust)', the form
 * the engine's speech captions use, or a hired agent's roster name), the short line beneath it, their two skills, and
 * the voice they speak in (a voice profile that is never Sloane's, a number that picks one of the browser's offline
 * voices, and a hired agent's own speech-provider voice when the roster names one). What they say without a model is
 * a scripted line chosen by role (a passer-by, a recruit the player asked over, or one of the player's own agents) and
 * by what the player seems to want (a greeting, who they are, their work, help, a change to the city, thanks, goodbye,
 * anything else, or words the 14A screen refuses). The choice is deterministic: the same person, intent and turn give
 * the same line, and a conversation never repeats a line until it has used every other one for that intent. Every
 * line is original, short (at most three sentences and 240 characters), in a light noir tone in plain words, names no
 * place and says nothing of the weather or the news; every filled line passes the 14A screen (02_Define_The_Rules/
 * conduct.ts) and is never heard as a recruitment request (03_Spawn_Agents/skills.ts parseRequest), because the
 * browser's own recogniser could hear a line coming back through the speakers and act on it. The tests hold every
 * line to that for every role, skill, sample name and time of day, and a filled line that still failed would be
 * replaced by the role's fixed line at run time. It also builds the prompt a model is given when one may answer
 * (personPrompt): who the person is, the rules of the conversation, what is known about them, and the last few turns.
 * Pure: no DOM, no engine, no clock, no randomness. The conversation's controller (07_Execute_Actions/talk.ts) uses it.
 * What breaks if it is removed? People fall silent on every phone (where no model answers them), and nobody the
 * player walks up to has a name or a voice.
 */
import { normalise, screen } from '../02_Define_The_Rules/conduct.ts'
import { mix, parseRequest, SKILL_WORDS, SKILLS, skillsOf } from '../03_Spawn_Agents/skills.ts'
import type { RecruitView } from '../07_Execute_Actions/simProtocol.ts'
import { natureOf, natureOfName, seedOfName, type Nature } from './nature.ts'
import { isNatureAsk, mannered, mannerOf, natureAsk, NATURE_ASKS, natureLines, natureTold, type Moment, type NatureAsk } from './natureTalk.ts'
import { isCareAsk, PLAIN_ASKS, PLAIN_LINES, plainAsk } from './plainTalk.ts'
import { VOICE_PROFILES, voiceProfile, type AgentIdentity, type VoiceProfile } from './roster.ts'

/**
 * Who a person is to the player. A stranger is anyone walking by. A recruit is someone the player asked over by
 * skill, walking over or walking with them. Crew is one of the player's own agents from the roster, hired as that
 * person (a hired agent is a recruit too; the roster record wins).
 */
export type TalkRole = 'stranger' | 'recruit' | 'crew'

/**
 * How a person sounds. `profile` shapes a browser voice's pitch and rate and is never Sloane's (`velvet`); `pick` is
 * a fixed number per person that chooses among the browser's offline voices (the speaker takes it modulo how many
 * there are); `provider` is a hired agent's own speech-provider voice, and null for everyone else, so a passer-by never
 * speaks in the operator's provider voice or spends its quota.
 */
export interface TalkVoice {
  readonly profile: VoiceProfile
  readonly pick: number
  readonly provider: string | null
}

/**
 * A person as the conversation knows them. `label` is what the label over their head, the chip and the toasts call
 * them; `name` is what the transcript and the prompt call them (a pedestrian's number without the skill, or the
 * roster name); `line` is the short line under the label; `skill` and `skill2` fill the scripted lines. With the
 * town preview on (`?town=1`) the screen draws resident.ts shownAs of this record instead, a name that stays and what
 * the person is doing now; the record itself is the same either way, so captions, voices and prompts do not change.
 */
export interface TalkWho {
  readonly row: number
  readonly role: TalkRole
  readonly label: string
  readonly name: string
  readonly line: string
  readonly skill: string
  readonly skill2: string
  readonly voice: TalkVoice
  /** Who they are apart from what they can do (08_Swarm/nature.ts): a hired agent's own, else the one their row gives. */
  readonly nature: Nature
  /**
   * A number of their own, which settles what a nature leaves even: their row, or for a hired agent the one their name
   * gives, so they are the same person whichever pedestrian they are hired over.
   */
  readonly own: number
}

/** Keeps the browser-voice pick apart from the profile choice, which mixes the bare row. */
const PICK_SALT = 0x68e31da4

/**
 * Who pedestrian `row` is to the player: crew when the roster has a record hired as them, else a recruit when the
 * recruiter lists them, else a stranger. The label of a stranger or a recruit is `Pedestrian ${row} (${skill})`, the
 * form the engine's speech captions use (engine.ts speechOut), where a recruit's skill is the one they were asked over
 * for and a stranger's is the first of their two; a hired agent is labelled by their roster name. The voice profile
 * is a hired agent's own when the roster names a profile other than Sloane's, else one of the eleven others chosen
 * by the row; `provider` is passed through for a hired agent only. Their nature is the roster's for a hired agent (the
 * one the player set, else the one their name gives) and the row's own for everyone else.
 */
export function talkWho(row: number, identity: AgentIdentity | null, recruit: Pick<RecruitView, 'skill' | 'state'> | null, provider: string | null): TalkWho {
  const own = skillsOf(row)
  const spare = SKILLS[mix(row | 0) % SKILLS.length]
  const asked = recruit && typeof recruit.skill === 'string' && recruit.skill.trim() ? recruit.skill.trim() : ''
  const skill = asked || own[0] || spare
  const skill2 = own.find((s) => s !== skill) ?? SKILLS[((SKILLS as readonly string[]).indexOf(skill) + 1) % SKILLS.length]
  const role: TalkRole = identity ? 'crew' : recruit ? 'recruit' : 'stranger'
  const numbered = skill ? `Pedestrian ${row} (${skill})` : `Pedestrian ${row}`
  const label = identity ? identity.name : numbered
  const name = identity ? identity.name : `Pedestrian ${row}`
  const line = identity
    ? identity.role ? `${identity.role} · ${skill}` : `${skill} · ${skill2}`
    : recruit ? `${skill} · ${recruit.state === 'Active' ? 'with you' : 'coming over'}` : `${skill} · ${skill2}`
  const chosen = identity ? voiceProfile(identity.voice) : null
  const profile = chosen && chosen !== VOICE_PROFILES[0] ? chosen : VOICE_PROFILES[1 + (mix(row | 0) % (VOICE_PROFILES.length - 1))]
  const voice: TalkVoice = Object.freeze({ profile, pick: mix((row | 0) ^ PICK_SALT), provider: identity ? provider : null })
  const nature = identity ? identity.nature ?? natureOfName(identity.name) : natureOf(row) ?? natureOfName('')
  return Object.freeze({ row, role, label, name, line, skill, skill2, voice, nature, own: identity ? seedOfName(identity.name) : row })
}

/**
 * What the player seems to want from one line: a greeting, who the person is, their work, help (to follow, to do
 * something for them, to be told where to go), a change to the city (Sloane's to make), thanks, goodbye, anything
 * else, `refused` when the 14A screen does not admit the words, one of the three asks about the person's nature
 * (their sign, their mind, what drives them: natureTalk.ts), or one of the eight things answered plainly whoever is
 * asked (whether they are real, their age, the player's health: plainTalk.ts). The order is the index the variant
 * formula uses.
 */
export const INTENTS = ['greet', 'who', 'work', 'help', 'city', 'thanks', 'bye', 'other', 'refused', ...NATURE_ASKS, ...PLAIN_ASKS] as const
export type Intent = (typeof INTENTS)[number]
/** The intents answered from the tables of lines below; the three asks about a nature are answered from the person's own (natureTalk.ts). */
export type ScriptIntent = Exclude<Intent, NatureAsk>

/** The skill words a line about someone's work names, as the screen's normal form reads them (lone letters left out). */
const SKILL_TALK = [...new Set(Object.values(SKILL_WORDS).flat())].filter((w) => w.length > 2 && normalise(w) === w)

/**
 * A list of words with each negative also as people type it without the apostrophe: "don't" reads 'don t', and a
 * typed or heard 'dont' is the same word ('dont I have to go' asks as "don't I have to go" does).
 */
const glued = (words: string): string => `${words}|${words.split('|').filter((w) => w.endsWith(' t')).map((w) => w.replace(' ', '')).join('|')}`
/** The verbs that ask when they come before their subject ('do you', 'can I', "don't you"), and those subjects. */
const ASK_VERBS = glued('do|does|did|can|could|will|would|should|shall|may|might|must|is|are|am|was|were|have|has|don t|doesn t|didn t|won t|can t|isn t|aren t')
const PEOPLE = 'i|you|u|ya|we|they|he|she'
/**
 * The subjects other than a pronoun that a verb before them asks about ('does everyone have to go', 'do the others need
 * to go', "do y'all have to go", 'do my agents have to go', 'is anybody there'). OTHERS stand for people and ask after
 * such a verb at the head of a clause, after a name too ('boss, does everyone have to go'), but not where the verb
 * tells (ASKS_OTHERS, NAMED_ASKS_OTHERS: 'do everyone a favour', 'have everyone over', 'Mira is everyone's favourite').
 * 'all' asks only first ('is all well'), since 'Mira does all the work' tells, and after 'have' or 'had' but before
 * what a wish or a statement has (HAVE_ALL: 'have all the others gone', but 'have all the fun'). DETERMINERS open a
 * noun ('the', 'my', 'your') and ask after such a verb first in a clause, but 'have' or 'had' before one wishes or
 * tells ('have the best day', 'had the best time'), and a name before the verb is its subject ('Mira is the best',
 * 'work was the worst'): there only a modal asks ('Mira, can the others come'), as a modal never takes a noun after it.
 * In the middle of a clause a verb before a noun is a statement's ('this is my stop', 'I did my best', 'I have someone
 * waiting'), so only a modal asks there, or a question about everyone going (MAY_ASK). A name as the subject ('does
 * Mira have to go') is not read as one: a name cannot be told from a word a statement with no subject puts there ('was
 * great, gotta go', 'will probably have to go').
 */
const OTHERS = 'everyone|everybody|anyone|anybody|someone|somebody|people|y all|yall|others|the others'
const DETERMINERS = 'the|my|your|his|her|our|their'
/**
 * The verbs that never take a noun after them: before one of OTHERS or DETERMINERS they ask, anywhere ('can the others
 * come', 'may the kids stay'). A wish's 'may' is read as 'wish' first (MAY_WISHES: 'may the force be with you').
 */
const MODAL = glued('can|could|will|would|should|shall|may|might|must|can t|couldn t|won t|wouldn t|shouldn t|mustn t')
/** A question word before a verb or a word that asks with it ('what do', 'where is', "who's", 'how far', 'what to'). */
const ASK_WH = '(?:where|what|how|who|why|when|which) (?:s|re|do|does|did|is|are|was|were|can|could|will|would|should|have|has|about|else|time|kind|sort|far|long|much|many|to)|whats|wheres|hows|whos|whys'
/**
 * A question anywhere in the line, which a thanks gives way to: a verb before its subject or a question word before a
 * verb. A question word with a subject after it is not one ("that's what I needed", "that's how it goes"). This and
 * every pattern of words after it read the screen's normal form of the line (lower case, letters and digits, single
 * spaces) padded with a space at each end, so ' bye ' is a whole word and "I'm" reads 'i m'; CLAUSE and TRAILING alone
 * read the line as typed. None looks behind, which Safari before 16.4 cannot parse: what comes before a match is read
 * in code.
 */
const ASKS = new RegExp(` (?:(?:${ASK_VERBS}) (?:${PEOPLE}|it)|${ASK_WH}) `)

/** The question words ("what's" reads 'what s'; a typed "whats" stays one word). */
const WH = 'what|where|when|why|who|whom|whose|which|how|whats|wheres|whens|whys|whos|hows'
/** Every verb that asks when it comes before a person: ASK_VERBS and the rest ('had I', "couldn't you", "weren't they"). */
const AUX = `${ASK_VERBS}|${glued('had|couldn t|wouldn t|shouldn t|wasn t|weren t|haven t|hasn t|hadn t|mustn t')}`
/** AUX but the words in `drop`. */
const auxBut = (...drop: string[]): string => AUX.split('|').filter((w) => !drop.includes(w)).join('|')
/**
 * AUX but 'have' and 'had', which before 'the', 'my' or 'your' wish or tell ('have the best day', 'had the best time').
 */
const AUX_ASKS_NOUN = auxBut('have', 'had')
/**
 * The verbs that ask when they come before 'it', 'this', 'that' or 'there' ('is it far', 'can that wait', 'was there
 * time', 'may this wait'). 'do', 'did', 'have' and 'has' are not among them: in a plain statement they take 'it' as
 * their object ('I did it', 'then do it', 'have it your way'). A wish's 'may' is read as 'wish' first (MAY_WISHES:
 * 'may it go well', 'may there be peace').
 */
const ASK_IT = glued('is|are|was|were|isn t|aren t|wasn t|weren t|does|doesn t|can|could|can t|couldn t|will|would|won t|wouldn t|should|shouldn t|shall|may|might|must')
const IT = 'it|this|that|there|these|those'
/** The farewell words. */
const BYE_WORD = 'bye|goodbye|good bye|byebye|bye bye|farewell|cya'
/** The farewells that close a conversation whatever else the line says, when a clause holds nothing else. */
const FAREWELL = `${BYE_WORD}|laters|see (?:you|ya)(?: later| around| there| next time| when i see (?:you|ya))?|take care(?: of yourself)?|good night|goodnight|catch (?:you|ya) later|talk (?:to you )?(?:later|soon)`
/** A going that says goodbye at the end of a clause: 'gotta go', 'have to run', 'better get going'. */
const GOING = '(?:gotta|got to|have to|need to|must|should|better) (?:go|run|get going|head off|be going|be off)'
/**
 * Words that may trail a farewell: 'goodbye for now', 'see you then, boss', 'bye all', 'take care, thanks'. Not 'ok',
 * which may ask after one ('I have to go, OK?').
 */
const BYE_TAIL = '(?: (?:now|then|for now|for today|tomorrow|again|soon|boss|friend|pal|mate|buddy|man|everyone|everybody|all|guys|folks|thanks|thank you|thank u|thx|cheers))*'
/**
 * The small words a farewell alone may open with: 'ok, bye', 'well, goodbye', 'thanks, take care'. STATES are those
 * that may also say how something is ('is everyone's car ok', 'is the order right'), so BYE_LEAD_SAID leaves them out.
 */
const STATES = 'ok|okay|k|well|alright|all right|right|great|cool|sure'
const BYE_LEAD_SAID = '(?: (?:so|oh|and|anyway|anyways|then|now|thanks|thank you|thank u|thx|cheers|yeah|yes|yep|no))*'
const BYE_LEAD = `(?: (?:${STATES}|so|oh|and|anyway|anyways|then|now|thanks|thank you|thank u|thx|cheers|yeah|yes|yep|no))*`
/**
 * The end of a clause, or only a farewell before it ('... again', '... again bye', '... number gotta go', '... I have
 * to go'): how a wish or a statement that ends there is told from a question that goes on. `going` is the going a
 * farewell may say with no 'I' or 'we' first, `lead` the small words it may open with.
 */
const onlyBye = (going: string, lead = BYE_LEAD): string => `(?:${lead}(?: (?:i|we) (?:${GOING})| (?:${FAREWELL}|${going}|i m off|i m leaving|i ll be off|i ll be going))${BYE_TAIL})? $`
const ONLY_BYE = onlyBye(GOING)
/** ONLY_BYE but a bare 'got to go' (HAVE_DONE). */
const ONLY_BYE_NOT_GOT = onlyBye(GOING.replace('|got to|', '|'))
/**
 * A past participle other than a going word: one in -ed (not need, feed, speed, bed, red and the like), or one of the
 * common irregular ones ('eaten', 'seen', 'paid', 'understood', 'flown').
 */
const PARTICIPLE = '(?!(?:need|feed|seed|speed|breed|bleed|proceed|succeed|exceed|indeed|weed|heed|deed|greed|bed|red|wed|shed|hundred) )[a-z]+ed|had|done|seen|gotten|met|heard|paid|made|said|told|sold|taken|eaten|given|written|driven|forgotten|chosen|broken|spoken|known|shown|grown|fallen|begun|won|lost|slept|kept|brought|bought|caught|found|sat|sent|spent|built|fed|read|woken|put|set|cut|shut|understood|drunk|flown|worn|felt|taught|thrown|risen|hidden|run|become|hurt|beaten|fought|held|stolen|forgiven|bitten|blown|drawn|frozen|ridden|shaken|stood|stuck|struck|swum|sung|torn|thought|meant|led|lent|lit'
/**
 * What makes 'may' and a person or a noun a wish, not a question: a positive list of a wish's verb and what it wishes
 * for, so anything else asks ('may they have water', 'may he rest a while', 'may she be my partner', 'may the dog sleep
 * inside', 'may it be possible to stay'). WISH_HAVE is 'have' and a good thing: a good, great, safe or happy day,
 * night, trip or one, a long life, fun, the best of luck, sweet dreams, luck or peace ('may you have a great day', 'may
 * all of you have a good one'); 'have' and anything else asks ('may he have my seat', 'may they have a room'). 'one' is
 * a wish's only after you (THING_NOUN: 'may she have the best one' asks for it).
 */
const WISH_ADJ = 'good|great|nice|safe|lovely|wonderful|happy|blessed|fantastic|pleasant|peaceful|merry|beautiful|healthy|brilliant|grand|restful|calm|smooth|bright|joyful|joyous|amazing|awesome|magical|marvellous|marvelous|splendid|super|terrific|relaxing|cosy|cozy|sweet|fun'
const WISH_NOUN = 'day|days|night|nights|time|times|trip|journey|evening|weekend|week|year|years|life|lives|holiday|holidays|vacation|flight|rest|sleep|dream|dreams|morning|afternoon|birthday|christmas|summer|winter|future|retirement|road|ride home|trip home|way home|drive home|walk home|journey home'
const THING_NOUN = `one|${WISH_NOUN}`
const wishHave = (noun: string): string => `have (?:(?:a|an) )?(?:(?:very|really|truly|most|wonderfully) )?(?:${WISH_ADJ}) (?:${noun})|have (?:a )?long (?:and (?:happy|healthy) )?li(?:fe|ves)|have (?:fun|a blast|a ball|the best (?:of luck|of everything|of times|${noun})|the time of (?:your|their|his|her|our) li(?:fe|ves)|sweet dreams|(?:good |the best of )?luck|all the (?:luck|best)|peace|joy|happiness|good health|good fortune|many happy returns)`
/**
 * The other wishes (WISH): 'be' and a good state (WISH_BE: 'be well', 'be blessed', 'be at peace', 'be ever in your
 * favour'); enjoy your evening or the rest of the day (not 'enjoy the pool'; after anyone but you, only a day, a night,
 * a trip or the like: ENJOY_SAID, so 'may my wife enjoy your garden' asks); never forget, change or end; rest in peace
 * or easy, sleep well or tight, find your way or peace, live long, get home safe, get well, stay safe, feel better; and
 * 'always' or 'forever' only before a wish's verb (WISH_ALWAYS: 'may we always be friends', 'may we always have this',
 * but 'may they always park here' and 'may we always have this table' ask). After you each of these (WISH_DONE) is no
 * wish before 'if', 'whether', 'to' or a word that asks leave (WISH_STOP: 'may you be happy here'). Prosper, thrive,
 * flourish or fare wish before anything but such a word or a past participle (MAY_LEAVE), and shine, win, rise or last
 * only where the clause ends or only a farewell follows (WISH_END: 'may you win', 'may your light shine', but 'may the
 * kids win a prize' asks). After a noun 'win' wishes only after 'the best' ('may the best one win', but 'may the kids
 * win' asks leave); after he, she or they none of these wishes ('may he win' asks).
 */
const WISH_BE = 'be (?:(?:ever|always|forever) )?(?:well|safe|happy|blessed|healthy|at peace|in peace|loved|strong|proud|merry|bright|peace|joy|love|light|lucky|glad|cherished|remembered|yours|kind to (?:you|us|them|him|her)|good to (?:you|us|them|him|her)|on your side|in your favou?r)'
const WISH_ENJOY = 'enjoy (?:(?:your|their|his|her|our|every|each) [a-z]+|the (?:rest|night|day|evening|weekend|holidays?|trip|journey|years|moment|ride home)|life|it all|yourselves|yourself|themselves|himself|herself)'
const ENJOY_SAID = `enjoy (?:(?:your|their|his|her|our|every|each|the) (?:${WISH_NOUN}|moment|moments|stay|visit)|the rest of (?:the|your|their|his|her|our) (?:${WISH_NOUN})|life|it all|yourselves|yourself|themselves|himself|herself)`
const WISH_NEVER = 'never (?:forget(?: (?:it|this|that|you|us|them|him|her|each other|this day|today|tonight))?|be(?: (?:lonely|alone|sad|afraid|apart|hungry|cold|lost|forgotten))?|lose|walk alone|stop|change|part|fade|end|grow old|give up|want for|lack|fear|worry|say goodbye|have to (?:say goodbye|part|worry))'
const WISH_FIND = 'find (?:(?:your|their|his|her|its|our) )?(?:way|peace|happiness|love|joy|comfort|strength)|find what (?:you|they|he|she|we) (?:seek|need|want|are looking for|re looking for)'
const WISH_LIVE = 'live (?:long|well|forever|happily|in peace)'
const WISH_STAY = 'stay (?:safe|well|warm|strong|healthy|happy|blessed|young)'
/**
 * What a wish may end with where the clause must end after it (WISH_SAID, MAY_NOUN_WISH): soon, always, forever, again,
 * one day, ever after, or 'and' and another good state ('may she rest in peace forever', 'may they live long and
 * prosper'). Not 'too', 'tomorrow', 'tonight', 'here' or a place, which a question asks with ('may the kids have fun
 * too', 'may my friend come to you tomorrow').
 */
const WISH_TAIL = '(?: (?:soon|always|forever|for ever|for always|again|one day|someday|some day|ever after|and (?:prosper|thrive|flourish|(?:be )?(?:well|happy|healthy|safe|strong|blessed|loved|free|whole|sound|merry|bright|joyful|lucky|glad|proud|at peace|in peace)))){0,2}'
const WISH_ALWAYS = `(?:always|forever) (?:(?:be|remember|love|cherish)(?: (?:friends|together|close|family|this|that|it|each other|you|us|them|him|her|this day))?|${WISH_FIND}|${WISH_LIVE}|${WISH_STAY}|have (?:this|each other|days like (?:this|these)|fun|peace|love|joy|hope|faith|friends)(?=${WISH_TAIL}${ONLY_BYE})|keep (?:in touch|each other|the faith|our word|our promise|smiling|going)|stay (?:friends|close|together|in touch)|walk (?:together|side by side|tall|in the light)|stand (?:together|tall|strong|by each other))`
const wishDone = (have: string, enjoy: string): string => `${have}|${WISH_BE}|${enjoy}|${WISH_NEVER}|rest (?:in peace|easy|well|peacefully|soundly)|sleep (?:well|tight|soundly|sound|peacefully|easy)(?: tonight)?|${WISH_FIND}|${WISH_LIVE}|get home (?:safe|safely|well|soon|ok|okay|alright|all right|in one piece)|get (?:well|better)(?: soon)?|${WISH_STAY}|feel better(?: soon)?|${WISH_ALWAYS}`
const WISH_DONE = wishDone(wishHave(THING_NOUN), WISH_ENJOY)
const WISH_STOP = 'if|whether|to|here|there|now|first|next|over|off|let|please'
const MAY_LEAVE = `here|there|now|first|next|too|over|let|${PARTICIPLE}`
const WISH_LAST = 'shine(?: (?:on|bright|brightly|forever|always))?|rise|last(?: forever| long)?'
const WISH_END = `${WISH_LAST}|win`
const WISH = `(?:${WISH_DONE}) (?!(?:${WISH_STOP}) )|(?:prosper|thrive|flourish|fare) (?!(?:${MAY_LEAVE}) )|(?:${WISH_END})${ONLY_BYE}`
/**
 * A wish after a noun (WISH_SAID) or he, she or they (WISH_HE_SAID): the same wishes, but 'one' is no wish's noun
 * there, enjoying asks but for a day, a night or a trip (ENJOY_SAID), shine, rise or last wish only after a noun, and
 * each wishes only where the clause ends, maybe after WISH_TAIL, or only a farewell follows. A permission question goes
 * on past the wish's words where a wish has nothing more: 'may the kids have fun in the pool', 'may he get better
 * seats', 'may the kids stay warm inside', 'may my friend come to you tomorrow', 'may she have the best one'.
 */
const wishSaid = (end: string): string => `(?:${wishDone(wishHave(WISH_NOUN), ENJOY_SAID)}|prosper|thrive|flourish|fare well${end})${WISH_TAIL}${ONLY_BYE}`
const WISH_SAID = wishSaid(`|${WISH_LAST}`)
const WISH_HE_SAID = wishSaid('')
/**
 * After we, 'never' or 'always' before a wish's verb ('may we never forget it', 'may we always be friends'; 'may we
 * always stay here' asks), or meeting again (we or all of us: 'may we meet again', 'may all of us see each other again
 * soon') where the clause ends or only a farewell follows, since 'may we meet again tomorrow' asks.
 */
const MAY_WE_WISH = `we (?:${WISH_ALWAYS}|${WISH_NEVER}) (?!(?:${WISH_STOP}) )|(?:we|all of (?:us|you)) (?:meet|see each other|cross paths) (?:again|once more)(?: soon| someday| one day)?${ONLY_BYE}`
/**
 * A noun after 'may' (MAY_NOUN): 'it', 'this', 'that', 'there' or 'all' and up to three words, or 'the', 'my', 'your'
 * and the like and one to three words, none of them 'be', 'have', 'and', 'or', 'to' or a verb that leads another
 * ('come', 'go', 'try': so 'may the kids stay and have fun' and 'may the kids come have fun' ask). Before a wish where
 * the clause ends (WISH_SAID, or MAY_NOUN_WISH: come true, go well, bless you, rise to meet you, the force, the lord or
 * the light be with you; work out only after it, this, that, all or everything; come to you or your way only after
 * things, luck, joy or the like, since a person may ask to) it wishes: 'may all your dreams come true', 'may it go
 * well', 'may there be peace', 'may the force be with you', 'may your days be blessed', 'may it all work out'. Before
 * anything else it asks: 'may my friend come too', 'may the kids stay', 'may this wait till Monday', 'may the dog sleep
 * inside', 'may it be possible to stay', 'may my brother work out', 'may my friend come to you'; and 'it', 'this' or
 * 'that' before 'be yours' asks ('may this be yours').
 */
const NOUN_WORD = ' (?!(?:be|have|and|or|to|come|go|run|try|help|let) )[a-z]+'
const MAY_NOUN = `(?:${IT}|all)(?:${NOUN_WORD}){0,3}|(?:${DETERMINERS})(?:${NOUN_WORD}){1,3}`
const WISH_THING = 'things|luck|fortune|blessings|joy|love|happiness|success|peace|wishes|wealth|health|riches|light'
const MAY_NOUN_WISH = `(?:(?:${MAY_NOUN}) (?:come true|go (?:well|smoothly)(?: for (?:you|you all|all of you|both of you|us|us all|all of us|them|him|her))?|bless (?:you|us|them|him|her|all)|rise (?:up )?to meet (?:you|us|them|him|her))|(?:${IT}|all|everything|things)(?: all| of (?:it|this|that))? work out|(?:all|(?:all )?(?:${DETERMINERS}))(?:${NOUN_WORD}){0,2} (?:${WISH_THING}) come (?:to you|your way)|(?:the|your|our) (?:force|lord|light|spirit|angels|stars|saints|gods?) be (?:ever |always )?with (?:you|you all|us|us all|all of you))${WISH_TAIL}${ONLY_BYE}`
/**
 * 'may' before a wish, which wishes, not asks: after you (maybe 'all' or 'both', or all, both or each of you) a wish
 * before anything but a word that asks leave (WISH: 'may you have a great day', 'may you have a great day at work',
 * 'may you all have a great night', 'may you be blessed'); after they, he or she or a noun (MAY_NOUN) a wish where the
 * clause ends, maybe after WISH_TAIL, or only a farewell follows (WISH_HE_SAID, WISH_SAID: 'may she rest in peace',
 * 'may they be safe', 'may all of us be happy'); 'the best' and a word before 'win' there; MAY_WE_WISH and
 * MAY_NOUN_WISH; 'may I' always asks. A clause is read for a question with the 'may' of each wish in it read as 'wish'
 * (unwished), so anything else with 'may' asks: 'may I go', 'may you help me', 'may he come too', 'may we go now', 'may
 * they have water', 'may the kids have fun in the pool'. The wish after a subject sits in a lookahead of its own, which
 * keeps the pattern quick to compile (the first line with 'may' in it compiles it). It is over 20 KB, past which V8
 * compiles a pattern without optimising it: measured on one machine (not by a test), its first use takes about 20 ms
 * and each later read a few microseconds. Written under 20 KB (WISH_SAID once for he, she, they and a noun) it read
 * two to nine times quicker but its first use took 60 to 80 ms, a longer stall on the first line with 'may' in it.
 */
const YOU_ALL = '(?:you|u|ya)(?: all| both| two| guys)?|(?:all|both|each) of you(?: all)?'
const MAY_WISHES = new RegExp(` may (?=(?:${YOU_ALL})(?= (?:${WISH}))|(?:they|he|she)(?: all| both)?(?= (?:${WISH_HE_SAID}))|(?!(?:${IT}) be yours )(?:${MAY_NOUN})(?= (?:${WISH_SAID}))|the best(?: [a-z]+)? win${ONLY_BYE}|${MAY_WE_WISH}|${MAY_NOUN_WISH})`, 'g')
/** Clause `c` (padded normal form) with the 'may' of each wish in it read as 'wish'. */
const unwished = (c: string): string => (c.includes(' may ') ? c.replace(MAY_WISHES, ' wish ') : c)
/** A verb before a person, which asks ('do you', 'can I', "don't we", 'may he come too'). */
const AUX_PEOPLE = `(?:${AUX}) (?:${PEOPLE})`
/**
 * A modal before someone else or a noun, which asks anywhere ('I have to go, can the others come'): MODAL before one
 * of OTHERS or DETERMINERS ('may the others come too', 'may the kids stay'), and 'may all of' or 'may all' and a noun
 * ('Mira, may all of us come'). 'may all' and a verb asks only at the head of a clause (OPENS: 'may all come in'), as
 * anywhere else it tells ('we may all have to move', 'things may all change', 'it may all work out').
 */
const MODAL_ASKS = `(?:(?:${MODAL}) (?:${OTHERS}|${DETERMINERS})|may all (?:of|these|those|${DETERMINERS}))`
/**
 * What follows 'have', 'has' or 'had' and one of OTHERS when it tells or asks for something, not asks a question
 * ('have everyone over', 'have someone call me', 'have people coming over', 'have someone to meet'): over, round,
 * around or ready where the clause ends or only a farewell follows ('has anyone around here seen her' asks); a word in
 * -ing, but everything, anything, something and nothing ('has everyone everything they need' asks), with at most two
 * words after it, none of them 'got', before that end ('has anyone working here got a minute' asks); a verb in its
 * plain form whose past is spelt otherwise, such as call, wait or meet ('have the others called' asks); and 'to'
 * before a verb a plan names (meet, see, thank, visit, feed, talk to, catch up with, look after, care for, pick up,
 * get back to): 'to' before any other verb asks ('has everyone to sign this', 'have the others to go'). The end of the
 * clause here takes no bare 'got to go', which after 'has anyone working here' is the question's own verb.
 */
const HAVE_DONE = `(?:(?:a?round|over|ready)${ONLY_BYE_NOT_GOT}|(?!(?:every|any|some|no)thing )[a-z]+ing(?: (?!got )[a-z]+){0,2}${ONLY_BYE_NOT_GOT}|(?:call|wait|meet|help|bring|send|pick|drop|check|look|see|tell|ask|show|take|give|get|go|do|make|fix|clean|cook|cover|sign|text|ring|email|stay|sit|stop|keep|leave|walk|drive|join|follow|watch|write|pay|try|buy|to (?:meet|see|thank|visit|feed|talk to|catch up with|look after|care for|pick up|get back to)) )`
/**
 * A verb before one of OTHERS, which asks ('does everyone have to go', 'is anybody there', 'have the others gone'),
 * but not 'do' or 'did' before 'a', 'an' or 'proud' ('do everyone a favour', 'do everyone proud'), nor 'have', 'has' or
 * 'had' before a word of HAVE_DONE ('have someone call me').
 */
const ASKS_OTHERS = `(?:(?:do|did) (?:${OTHERS})(?! (?:a|an|proud) )|(?:have|has|had) (?:${OTHERS})(?! ${HAVE_DONE})|(?:${auxBut('do', 'did', 'have', 'has', 'had')}) (?:${OTHERS}))`
/**
 * ASKS_OTHERS at the head of a clause, where 'has' before one of OTHERS always asks ('has anyone charging cables', 'has
 * anyone around'): a statement drops 'I' before 'have' or 'had' ('have someone waiting', 'had people over'), but seldom
 * a subject before 'has', so one worded so ('Has someone waiting, gotta go') stays open for Done.
 */
const HEAD_ASKS_OTHERS = `(?:has (?:${OTHERS})|${ASKS_OTHERS})`
/**
 * ASKS_OTHERS after a name, where the name is the verb's subject when the one of OTHERS owns a noun that ends the
 * clause or comes only before a farewell ("Mira is everyone's favourite", "Jo does everyone's hair", "Mira has
 * everyone's number, gotta go"); one that goes on asks ("boss, does anyone's phone work", "boss, is everyone's bag
 * packed"). After 'is', 'are', 'was', 'were' or 'am' a word that may say how the noun is (STATES: ok, alright, right,
 * well, great, cool, sure) is no farewell's small word there (ONLY_BYE_SAID), so "boss is everyone's car ok bye" asks,
 * and nor is 'good' before 'bye' or 'night' ("mira was everyone's food good bye", "good? Bye" with no punctuation). After
 * 'do', 'does' or 'did' only a farewell word may follow the noun (ONLY_BYE_WORD), as 'see you' or 'have to go' there is
 * the question's own verb ("mira did everyone's family see you", "mira does everyone's family have to go"), and after
 * 'have', 'has' or 'had' no bare 'got to go' ("mira has everyone's family got to go").
 */
const ONLY_BYE_SAID = onlyBye(GOING, BYE_LEAD_SAID)
const ONLY_BYE_WORD = `(?:${BYE_LEAD}(?: (?:${BYE_WORD}|laters|good night|goodnight))${BYE_TAIL})? $`
const DO_OWNED = 'do|does|did|dont|doesnt|didnt'
const OWNED = `(?:${OTHERS}) s (?:(?:favourite|favorite|best|own) )?[a-z]+`
const NAMED_ASKS_OTHERS = `(?:has (?:anyone|anybody)(?! s )|(?!(?:is|are|was|were|am) ${OWNED}(?! good (?:bye|night) )${ONLY_BYE_SAID}|(?:${DO_OWNED}) ${OWNED}${ONLY_BYE_WORD}|(?:have|has|had) ${OWNED}${ONLY_BYE_NOT_GOT}|(?!(?:is|are|was|were|am|have|has|had|${DO_OWNED}) )[a-z]+ ${OWNED}${ONLY_BYE})${ASKS_OTHERS})`
/** What may open a noun after 'all': 'the', 'my', 'your', 'these', 'those' or 'of the'. */
const ALL_DET = '(?:(?:the|my|your|these|those|of the) )?'
/** A noun of up to three words after 'all' (the last word follows this), maybe with ALL_DET first. */
const ALL_NOUN = `${ALL_DET}(?:[a-z]+ ){0,2}`
/**
 * 'have' or 'had' and 'all' at the head of a clause (HAVE_ALL) ask ('have all the kids gone', 'have all the students
 * understood', 'have all the guests at the party left', 'had all the kids already eaten', 'have all my friends left'),
 * but before what a wish or a statement has there (ALL_TELLS): the fun, the best, the luck or the time, sorts or kinds
 * of, of it, a day or a night, that or this, a person and a want ('have all you need', 'had all I needed'), my love or
 * my best; each only where, within the next six words (a person and the word after it count as one), none of them a
 * going word or a participle, the clause ends or only a farewell follows (TELLS_REST: 'had all the time in the world',
 * 'had all the fun we wanted', 'had all the time in the world, I have to go', but 'have all the best seats already
 * gone' and 'have all the best rooms in the hotel been taken' ask). The six words are read once and never given back,
 * which keeps the pattern quick; a farewell's words count among them, so a statement that runs on past them ('had all
 * sorts of fun with the kids today gotta go') stays open for Done, and so does 'had all the fun I could have had'. 'had
 * all my' or 'had all our' tells too ('Had all my questions answered'), so a question worded so ('had all my bags
 * packed') closes without its mark, but not before up to six words and a going word (HAD_ALL_GONE: 'had all my bags
 * gone' asks, after small words too); before people (PEOPLE_NOUN) it asks ('had all my agents gone'), so a statement
 * worded so ('Had all my friends over') stays open for Done.
 * After a name (NAMED_HAVE_ALL), which may be a plural that is the verb's subject ('Kids have all gone home', 'Guests
 * had all left', 'Prices have all gone up'), they ask only before people ('boss, have all the others gone', "have y'all
 * left": PEOPLE_ALL), up to six words and a going word (GONE: gone, left, been, come, arrived, finished or got, the
 * first word not one of these, 'gotta', 'had to' or a participle: NOT_NOUN; 'boss, had all the kids gone', 'boss, have
 * all the best rooms in the hotel been taken'), a plural or a group and 'got to', 'gotta' or 'had to' (PLURAL_TO: 'have
 * all the staff gotta go'), and 'have all' before up to four words and a past participle ('Mira, have all the guests
 * checked in', 'boss, have all night buses already stopped'), which holds a statement worded so open for Done ('Kids
 * have all the bags packed', 'Shops have all prices reduced'). 'boss had all the answers, gotta go' and 'Mira had all
 * the guests seated' tell.
 */
const ALL_TELLS = 'the (?:fun|best|luck|time)|fun|luck|(?:sorts|kinds|sort|kind|manner) of|of (?:it|this|that)|day|night|week|morning|evening|afternoon|weekend|year|summer|winter|along|together|that|this|(?:i|we|you|they|he|she) (?:need|needed|want|wanted|wish|wished|could|can|asked|like|liked|ever)|my (?:love|best|thanks|heart|blessings)'
const PEOPLE_NOUN = 'others|rest|people|guys|folks|folk|kids|children|guests|agents|recruits|staff|team|crew|men|women|friends|players|workers|members|visitors|students|family|gang|class|group|band|squad|crowd|boys|girls|lads|ladies|neighbours|neighbors|passengers|customers|clients|officers|drivers|parents|mates|pals|colleagues|cousins|brothers|sisters'
const GOING_ALL = 'gone|left|been|come|arrived|finished|got'
/** A person and the word after it count as one word in TELLS_REST: 'had all the fun we wanted', 'have all you need'. */
const PERSON = 'i|we|you|they|he|she|it'
const TELLS_REST = `(?=(?<rest>(?: (?:(?:${PERSON})(?= )(?: [a-z]+)?|(?!(?:${GOING_ALL}|${PARTICIPLE}) )[a-z]+)){0,6}))\\k<rest>${ONLY_BYE}`
const HAVE_ALL = `(?:have all|had all(?! (?:my|our) (?!(?:${PEOPLE_NOUN}) )[a-z]+ ))(?! (?:${ALL_TELLS})${TELLS_REST})`
const PEOPLE_ALL = '(?:the )?(?:others|rest|people|guys|folks|lot)|of (?:you|us|them)|y all|yall|you (?:guys|lot|people|folks|two)'
const PLURAL_TO = `${ALL_NOUN}(?:[a-z]+s|staff|team|crew|men|women|children|folk|family|gang|class|group|band|squad|crowd) (?:got to|gotta|had to)`
const GONE = 'gone|left|been|come|arrived|finished|got(?! to )'
const NOT_NOUN = `(?:${GOING_ALL}|gotta|had to|${PARTICIPLE})`
const HAD_ALL_GONE = `had all (?!${NOT_NOUN} )(?:[a-z]+ ){1,6}(?:${GONE})`
const NAMED_HAVE_ALL = `(?:have all (?:${PEOPLE_ALL}|(?!${NOT_NOUN} )(?:(?:[a-z]+ ){1,6}(?:${GONE})|(?:[a-z]+ ){1,4}(?:${PARTICIPLE})|${PLURAL_TO}))|${HAD_ALL_GONE})`
/** The small words a clause may open with before what it says ('ok, but', 'so', 'erm', 'excuse me', 'by the way'). */
const HEAD_WORDS = 'ok|okay|alright|right|well|and|but|so|oh|hey|hi|hello|then|now|also|anyway|actually|wait|sorry|thanks|thank you|cheers|no|yes|yeah|um|uh|hmm|er|erm|umm|uhm|hm|mm|please|really|excuse me|pardon me|by the way|btw'
/**
 * Words that are never a name (a person, a pointer, a verb that asks, a word that joins, a word that talks about a
 * farewell instead of saying it), so a name before a farewell or a question ('Mira, bye', 'Mira where is it') is told
 * from the first word of a sentence ('I did it').
 */
const NOT_NAME_WORDS = `${WH}|${PEOPLE}|${AUX}|${ASK_IT}|if|whether|me|my|your|his|her|our|us|them|their|it|its|this|that|these|those|there|here|a|an|the|some|any|no|not|never|nor|and|or|but|so|to|of|for|in|at|on|with|from|about|by|into|out|up|down|off|over|away|back|around|say|says|said|saying|kiss|party|don|doesn|didn|won|cannot|couldn|wouldn|shouldn|isn|aren|wasn|weren|haven|hasn|hadn|mustn|s|t|re|ll|d|m|ve`
const NOT_NAME = new Set(NOT_NAME_WORDS.split('|'))
/** One word that may be a name or a vocative ('Mira', 'boss'). */
const NAME = `(?!(?:${NOT_NAME_WORDS}) )[a-z]+`
/**
 * The lead-ins a question may follow at the head of a clause, past the small words ('I mean do I have to go', 'in that
 * case does everyone have to go', 'quick question, do I have to go', 'tell me do I have to go', 'to be honest is it
 * far', 'like I said may my friend come'): a bounded list, so a plain goodbye that opens so still closes ('I mean it,
 * bye', 'one thing at a time, bye', 'tell me later, bye', 'to be honest I had fun, bye'). No entry is a run of others
 * or of the small words ('so tell me' is 'so' and 'tell me'): a run with two readings, said many times over, doubles
 * the work for each time it is said in a loop that may go back (HAVE_ALL_ASKED).
 */
const LEAD_INS = 'i mean|in that case|in which case|i wonder|i was wondering|i m wondering|quick question|just checking|just asking|just wondering|just curious|one (?:more |last )?thing|last thing|tell me|let me ask|out of curiosity|real quick|oh my god|oh my gosh|omg|come to think of it|on second thought|i guess|i suppose|serious question|honest question|honestly|seriously though|seriously|frankly|listen|look|say|to be honest|to be fair|as i said|like i said|as i say|like i say|not sure but|just to check|the thing is|in any case|out of interest|before i forget|i was just wondering|i m just wondering|(?:one )?last question|final question|for the record|quick one'
/**
 * A clause that opens as a question, after the small words a clause may open with or a lead-in (LEAD_INS) and maybe a
 * name ('ok, but what do you do', 'Mira, where is it', 'so do I have to go', 'I mean do I have to go', 'is it far'): a
 * question word, a verb before a person (AUX_PEOPLE) or someone else (HEAD_ASKS_OTHERS, or NAMED_ASKS_OTHERS after a
 * name), a verb that asks before 'it', a modal before a noun ('Mira can the others come'), or 'have all' before people
 * or a going (NAMED_HAVE_ALL: 'boss, have all the others gone'); and with no name first, a verb before 'all' or a noun
 * ('is all well', 'may all of us come too', 'so do the others need to go', 'does your boss need to go') or 'have all'
 * or 'had all' but before what a wish or a statement has (HAVE_ALL, HAD_ALL_GONE). A statement opens with its subject
 * ("that's what I needed", 'I did it', 'Mira is the best') or a verb that does not ask ('then do it', 'have it your
 * way', 'got it', 'have the best day', 'have all the fun', 'may it go well'). The small words and lead-ins are read
 * once, a lead-in before a small word ('oh my god' before 'oh'), and never given back, which keeps the pattern linear
 * in a long run of them ('ok ok ok ...'); so none of them is read as a name ('ok have all my thanks gotta go' closes,
 * as it does without the 'ok').
 */
const OPENS = new RegExp(`^(?=(?<lead>(?: (?:${LEAD_INS}|${HEAD_WORDS})(?= ))*))\\k<lead>(?: ${NAME}(?: (?:${HEAD_WORDS}))* (?:${WH}|${AUX_PEOPLE}|${NAMED_ASKS_OTHERS}|(?:${ASK_IT}) (?:${IT})|${MODAL_ASKS}|${NAMED_HAVE_ALL})| (?:${WH}|${AUX_PEOPLE}|${HEAD_ASKS_OTHERS}|(?:${ASK_IT}) (?:${IT})|${MODAL_ASKS}|(?:${AUX_ASKS_NOUN}) all|${HAVE_ALL}|${HAD_ALL_GONE}|(?:${AUX_ASKS_NOUN}) (?:${DETERMINERS}))) `)
/**
 * A question word, a verb and its subject, in that order, anywhere: only a question turns them round ('so what do you
 * do', 'which way is it', 'what time is it'); a relative keeps the subject first ("that's what you do", 'that's how it
 * is'). 'it', 'this' and 'that' count only after a verb that cannot take them as its object ("that's what did it").
 */
const WH_TURNED = new RegExp(` (?:where|what|how|who|why|when|which)(?: (?:way|far|long|much|many|often|else|time))? (?:(?:s|re|${ASK_VERBS}) (?:${PEOPLE})|(?:s|${glued('is|was|isn t|wasn t|will|would|can|could|should|shall|may|might|must|won t|can t')}) (?:it|this|that)) `)
/**
 * A request to be told something, anywhere: 'tell me where I need to go', 'show me how it works', "I'm wondering if you
 * could help". "I'll tell you what" and 'thanks for telling me how it works' ask nothing.
 */
const ASKED_FOR = / (?:tell|show|teach|remind|explain|wonder|wondering)(?: me| us)? (?:where|what|how|who|why|when|which|if|whether) /
/**
 * A question about everyone or the others going, anywhere in a clause, however long the lead-in ('I mean does everyone
 * have to go', 'in that case do the others need to go'): 'do', 'does', 'did', 'have', 'has' or 'had' (or its negative)
 * before one of OTHERS and 'have to', 'need to', 'got to' or 'gotta'. A statement seldom puts those words in that
 * order; one that does stays open for Done (a spoken 'Mira, as do the others, gotta go').
 */
const OTHERS_GOING = `(?:${glued('do|does|did|have|has|had|don t|doesn t|didn t|haven t|hasn t|hadn t')}) (?:${OTHERS}) (?:have to|need to|got to|gotta)`
/**
 * A question about the player or the one they talk to going, anywhere in a clause, however it is led in ('to be honest
 * do I have to go', 'like I said should I go now', 'not sure but do you have to go'): a verb that asks before a person,
 * maybe 'have to', 'need to', 'got to' or 'want to', and a going word; 'have' or 'has' before a person and 'got to' and
 * a going word; or 'am', 'is' or 'are' before a person and going, leaving or off. A statement puts the person first ('I
 * do have to go', 'I should head out'), and 'so do I' has no going after it.
 */
const GO_WORDS = 'go|leave|run|head (?:out|off|home|back)|get going|be going|be off|be leaving|take off|get (?:out|home)'
const SELF_GOING = `(?:${glued('do|does|did|should|must|can|could|may|shall|will|would|might|don t|doesn t|didn t|shouldn t|can t|couldn t|won t|wouldn t|mustn t')}) (?:${PEOPLE}) (?:(?:really |still |actually |even |just )?(?:have to|need to|got to|gotta|ought to|want to|wanna) )?(?:${GO_WORDS})|(?:${glued('have|has|haven t|hasn t')}) (?:${PEOPLE}) got to (?:${GO_WORDS})|(?:${glued('am|is|are|was|were|isn t|aren t|wasn t|weren t')}) (?:${PEOPLE}) (?:going|leaving|heading (?:out|off|home|back)|off)`
/**
 * OTHERS_GOING or SELF_GOING in a clause, which holds the line open even when its last clause is a farewell alone. The
 * clause is read with the 'may' of each wish in it read as 'wish' (unwished: 'may you get home safe' asks nothing).
 */
const GOING_ASKED = new RegExp(` (?:${OTHERS_GOING}|${SELF_GOING}) `)
/** 'have all' or 'had all' at the head of a clause before anything, as a clause typed with a question mark reads it. */
const HAVE_ALL_ASKED = new RegExp(`^(?: (?:${HEAD_WORDS}|${LEAD_INS}))* (?:have|had) all `)
/**
 * Anything in a clause that might make the line a question, or hold more to say, when no clause is a farewell alone: a
 * question word, 'if' or 'whether', a verb before a person (but 'may' before a wish) or one that asks before 'it', a
 * modal before someone else ('I have to go, can the others come'), a question about everyone going (OTHERS_GOING), a
 * request to be told ('tell me', 'show me', 'I wonder'), what the person makes of it ('you think', 'you mean', 'any
 * chance'), or a farewell taken back ('wait', 'hold on', 'one more thing', 'a question'). A line Chrome's recogniser
 * heard has no question mark, and one the page's own wrote has a full stop for it, so these are all a spoken question
 * has.
 */
const MAY_ASK = new RegExp(` (?:${WH}|if|whether|${AUX_PEOPLE}|(?:${ASK_IT}) (?:${IT})|${MODAL_ASKS}|${OTHERS_GOING}|(?:tell|show|teach|remind) (?:me|us)|explain|wonder|wondering|wondered|(?:you|u|ya) (?:think|mean|sure|reckon|suppose)|any chance|wait|hold on|hang on|one more thing|question|before (?:i|you) go|by the way|btw) `)
/** What splits a typed line into clauses: the end of a sentence, a comma, a colon or a dash. */
const CLAUSE = /[.,;:!?…。！？，；：]+|\s[-–—]+\s|[–—]/
/** What may trail a line after its last word (spaces, quotes, emoji): anything but a letter, a digit or a question mark. */
const TRAILING = /[^\p{L}\p{N}?？]+$/u
/** A clause that is a farewell and nothing more but its small words. */
const BARE = new RegExp(`^${BYE_LEAD} (?:${FAREWELL})${BYE_TAIL} $`)
/** A line that is only 'later' or 'so long' (with an 'ok' or a 'thanks' before), which mean goodbye only alone. */
const BYE_ALONE = new RegExp(`^(?: (?:ok|okay|alright|right|well|so|thanks|thank you|cheers))* (?:later|so long)${BYE_TAIL} $`)
/** A farewell word at the head of the line: 'bye, Mira', 'goodbye and good luck' (not 'farewell', as often a noun: 'farewell party'). */
const BYE_HEAD = /^(?: (?:ok|okay|alright|right|well|so|thanks|thank you|cheers))* (?:bye|goodbye|good bye|byebye|cya) /
/**
 * A farewell that ends a clause: 'ok, bye', 'I have to go now', "I'll see you around", 'gotta go'. The first group is
 * a 'see you' farewell, the second a 'have to go' one and the third a farewell word, each read with the word before.
 */
const BYE_END = new RegExp(` (?:(see (?:you|ya)(?: later| around| there| next time)?)|(${GOING})|(${BYE_WORD})|laters|take care(?: of yourself)?|good night|goodnight|catch (?:you|ya) later|talk (?:to you )?(?:later|soon)|i m off|i m leaving|i ll be off|i ll be going)${BYE_TAIL} $`)
/** A negative as the word before a farewell reads it: "don't" ends in 't', a typed 'dont' is whole ('I dont see you'). */
const NEGATIVES = ['t', 'not', 'never', 'cannot', ...glued('don t|doesn t|didn t|can t|couldn t|won t|wouldn t|shouldn t|mustn t').split('|').filter((w) => !w.includes(' '))]
/**
 * The word before 'see you' that makes it no goodbye: 'nice to see you', 'I see you', 'I can see you', "can't see you",
 * 'I cant see you', 'let me see you', 'I did see you', 'I wanna see you'.
 */
const SEE_NOT_AFTER = new Set(['to', 'i', 'we', 'they', 'he', 'she', 'me', 'us', 'can', 'could', 'still', 'did', 'wanna', ...NEGATIVES])
/**
 * The word before 'have to go' that makes it someone else's going or none, not the player's: 'you need to go', "I
 * don't have to go", 'we dont need to go', 'I never have to go'.
 */
const GO_NOT_AFTER = new Set(['you', 'u', 'ya', 'they', 'he', 'she', 'it', ...NEGATIVES])
/** The word before a farewell word that makes it a word talked about, not said: "don't say goodbye", 'I hate the goodbye'. */
const SAY_NOT_AFTER = new Set(['say', 'says', 'said', 'saying', 'a', 'the', 'my', 'your', 'our', 'his', 'her', 'their', 'this', 'that'])

/**
 * Words that are never the name after a farewell ('bye Mira'): only one that takes the farewell back or holds more to
 * say ('bye wait', 'see you um', 'take care hold on', 'see you er', 'see you later also', 'see you oh'), tags it as a
 * question ('see you ok', 'take care yeah', 'see you tomorrow eh', 'see you tomorrow hey', 'see you later really') or
 * may lead into one ('see you so', 'see you btw'), so a spoken 'bye wait' stays open as a typed 'bye, wait' does. Any
 * other word there is a name or a word said in passing, and the farewell closes: 'see you anyway', 'take care please',
 * 'well, see you anyway', and so 'bye actually' and 'bye sorry' too.
 */
const NOT_LAST_NAME = new Set(['wait', 'hold', 'hang', 'question', 'explain', 'wonder', 'wondering', 'wondered', 'btw', 'um', 'uh', 'hmm', 'er', 'so', 'ok', 'okay', 'alright', 'right', 'yeah', 'yes', 'really', 'eh', 'huh', 'hey', 'also', 'oh'])

/** Whether clause `c` (padded normal form) is a farewell alone, maybe with a name first or last ('bye Mira', 'Mira bye'). */
function bare(c: string): boolean {
  if (BARE.test(c)) return true
  const words = c.trim().split(' ')
  if (words.length < 2 || words.length > 8) return false
  const named = (w: string): boolean => /^[a-z]{2,}$/.test(w) && !NOT_NAME.has(w)
  const last = words[words.length - 1]
  return (named(words[0]) && BARE.test(` ${words.slice(1).join(' ')} `)) || (named(last) && !NOT_LAST_NAME.has(last) && BARE.test(` ${words.slice(0, -1).join(' ')} `))
}

/** Whether clause `c` ends with the player's own farewell: 'I have to go', never 'you have to go' or 'nice to see you'. */
function closes(c: string): boolean {
  const m = BYE_END.exec(c)
  if (!m) return false
  const before = c.slice(0, m.index)
  const prior = before.slice(before.lastIndexOf(' ') + 1)
  return !((m[1] && SEE_NOT_AFTER.has(prior)) || (m[2] && GO_NOT_AFTER.has(prior)) || (m[3] && SAY_NOT_AFTER.has(prior)))
}

/**
 * Whether the line says goodbye, which closes the conversation. The rule leans one way on purpose: a goodbye missed
 * costs the player a press of Done, a goodbye wrongly heard cuts them off mid-question. `raw` is the line as typed or
 * heard, split into clauses at its punctuation; `t` is its padded normal form. Chrome's recogniser writes no
 * punctuation, so a line it heard is one clause; the page's own writes capitals and sentence punctuation, so its line
 * reads as typed, but with a full stop where a rising voice asked ('See you later.', 'Bye.'), which closes. Never a
 * goodbye when the line ends with a question mark, a clause opens as a question (OPENS) or, typed with its question
 * mark, does so with its 'may' read as it is, not as a wish, or has 'have all' or 'had all' at its head before anything
 * (HAVE_ALL_ASKED: 'may we meet again? Bye', 'Have all the fun? See you'; but 'may we meet again, bye' closes), a
 * clause asks about everyone going or the player or the one they talk to going, however it is led in (GOING_ASKED:
 * 'oh my god do the others need to go, bye', 'to be honest do I have to go, bye'), a question word turns a verb and its
 * subject round, or it asks to be told something.
 * - Then for sure: the line is only 'later' or 'so long', or its last clause is a farewell alone (with small words, a
 *   name or 'boss': "Thanks, that's what I needed. Bye!", "I'll tell you what, bye", 'ok bye', 'bye Mira', 'thanks,
 *   take care'; a word that takes the farewell back, tags it or may ask is no name: 'bye wait', 'see you ok', but 'see
 *   you anyway' closes, NOT_LAST_NAME). A clause that only looks like a question does not hold it open: a wish ('may
 *   it go well', 'may we meet again'), a request or a statement ('have everyone over', "Mira is everyone's
 *   favourite", 'have all the fun'). A farewell alone as the first clause counts too when nothing after it might ask
 *   (MAY_ASK, or a question mark): 'bye, where is the station' and 'bye, wait, one more thing' stay open.
 * - Otherwise only when nothing in the line might ask (MAY_ASK, or a question mark anywhere) and a farewell heads it
 *   or ends one of its clauses as the player's own: 'I have to go now', 'gotta go, see you', 'I need to go, thanks',
 *   'goodbye and good luck'. So 'so do I have to go', 'does everyone have to go', 'where exactly do I need to go' and
 *   an unpunctuated 'ok I know where to go now bye' stay open, and so do 'nice to see you', 'you need to go', "I don't
 *   have to go" and "don't say goodbye".
 */
function farewell(raw: string, t: string): boolean {
  const end = raw.replace(TRAILING, '')
  if (end.endsWith('?') || end.endsWith('？')) return false
  const marked = raw.split(/[?？]/).slice(0, -1).map((part) => ` ${normalise(part.split(CLAUSE).pop() ?? '')} `)
  const clauses = raw.split(CLAUSE).map((part) => ` ${normalise(part)} `).filter((c) => c !== '  ')
  if (clauses.length === 0 || ASKED_FOR.test(t) || WH_TURNED.test(t) || marked.some((c) => OPENS.test(c) || HAVE_ALL_ASKED.test(c))) return false
  if (clauses.some((c) => { const u = unwished(c); return OPENS.test(u) || GOING_ASKED.test(u) })) return false
  if (BYE_ALONE.test(t) || bare(clauses[clauses.length - 1])) return true
  const mayAsk = (some: readonly string[]): boolean => /[?？]/.test(raw) || some.some((c) => MAY_ASK.test(unwished(c)))
  if (bare(clauses[0])) return !mayAsk(clauses.slice(1))
  return !mayAsk(clauses) && (BYE_HEAD.test(t) || clauses.some(closes))
}

/** Thanks, which wins over everything but a goodbye unless the line also asks something ('no thanks, what do you do?', 'thanks, what drives you?'). */
const THANKS = / (?:thanks|thank you|thank u|thx|cheers|much obliged|appreciate it|appreciated|grateful)(?= )/

/** A change to the city, or a mention of Sloane: over every other intent but a goodbye and thanks. */
const CITY = / sloane? | (?:make|turn|switch|change|set|speed up|slow down|skip|dim|brighten)(?: \S+)* (?:night|day|daytime|morning|noon|evening|dusk|dawn|time|traffic|cars|crowd|crowds|sound|music|volume|quality|graphics|picture|lights|clock|city)(?= )| take me (?:to|home|somewhere) | teleport| controls /

/**
 * How the intents after goodbye, thanks, what is answered plainly, a change to the city and an ask about the person's
 * nature are recognised, in the order they are tried: a greeting only when nothing more specific was asked ('hi, what
 * is your name' asks who they are).
 */
const INTENT_RES: readonly (readonly [Intent, RegExp])[] = [
  ['who', / (?:who are you|who r u|who s this|who is this|what s your name|whats your name|what is your name|your name|introduce yourself|tell me about yourself|about you|where are you from|where you from|who you are)(?= )/],
  ['help', / (?:help|assist|come with|come along|follow me|walk with me|join me|join us|tag along|work for me|work with me|team up|hire|recruit|lost|directions|where should i|what should i|where do i|what do i do|how do i|advice|any tips|a tip|recommend|what can you do|can you do|a hand)(?= )/],
  ['work', new RegExp(` (?:what do you do|what you do|your job|a job|for work|for a living|work on|working on|you work|your work|your skills?|good at|you know about|your trade|line of work|busy|code|coding|program|programming|skills?|craft|${SKILL_TALK.join('|')})(?= )`)],
  ['greet', / (?:hi|hello|hey|hiya|howdy|good morning|good afternoon|good evening|good day|morning|evening|afternoon|how are you|how s it going|how you doing|how are things|what s up|whats up|sup|excuse me|pardon me|greetings|(?:nice|good|great|glad|pleased) to (?:see|meet) (?:you|ya))(?= )/],
]

/** Characters of a line read for its intent (a heard or typed line is at most 200; the screen still reads it whole). */
const INTENT_READ = 400

/**
 * What the player seems to want from `text` (Intent); `refused` when the 14A screen does not admit it, `other` when
 * nothing matches. That someone's life may be at stake comes before everything, the screen included, and so do how the
 * player is and what ails them before the screen (plainTalk.ts CARE_ASKS): the answer is fixed, and nobody in trouble
 * is told to mind their words. A goodbye is tried next ('thanks, bye' ends the conversation), then thanks unless the
 * line also asks something, their nature and what is answered plainly included ('thanks, I love you' is thanks all the
 * same), then what is answered plainly in any of its clauses (plainAsk: 'are you real', before a mention of Sloane, so
 * 'is Sloane real' is answered), then a change to the city, then an ask about the person's nature in any of its clauses
 * (natureTalk.ts natureAsk: 'what's your sign', before 'who are you' and their work), then INTENT_RES in its order.
 */
export function intentOf(text: string): Intent {
  const raw = typeof text === 'string' ? text : ''
  const head = raw.slice(0, INTENT_READ)
  const t = ` ${normalise(head)} `
  const clauses = head.split(CLAUSE).map((part) => ` ${normalise(part)} `)
  const plain = plainAsk(t, ...clauses)
  if (plain === 'urgent') return plain
  if (!screen(raw).admissible) return isCareAsk(plain) ? plain : 'refused'
  if (farewell(head, t)) return 'bye'
  const ask = natureAsk(t, ...clauses)
  if (!ask && (!plain || plain === 'dear') && !ASKS.test(t) && THANKS.test(t)) return 'thanks'
  if (plain) return plain
  if (CITY.test(t)) return 'city'
  if (ask) return ask
  for (const [intent, re] of INTENT_RES) if (re.test(t)) return intent
  return 'other'
}

/**
 * Whether the player's line, read as `intent`, may stand among the turns a model is shown later: never one the 14A
 * screen refuses, whether it was turned away or, about how they are, answered all the same.
 */
export const keepsTurn = (intent: Intent, text: string): boolean => intent !== 'refused' && (!isCareAsk(intent) || screen(text).admissible)

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
/** The small words people put before a name or after a greeting. */
const LEAD = '(?:(?:hi|hello|hey|hiya|ok|okay|so|right|please|excuse me|pardon me)[\\s,.!:;-]+)*'
/** A line that speaks to Sloane first ("hi Sloane, …", "Sloan?"): hers, never a greeting to the person near. */
const TO_SLOANE = new RegExp(`^${LEAD}sloane?\\b(?!['’])`, 'i')
/** A greeting at the head of a line. */
const GREETING = /^(?:hi|hello|hey|hiya|excuse me|pardon me|good (?:morning|afternoon|evening))\b/i

/**
 * Whether `text` greets the person near (so a spoken greeting may open the conversation): a greeting at the head of
 * the line (hi, hello, hey, hiya, excuse me, pardon me, good morning, afternoon or evening), or a hired agent's own
 * name at its head. A line that speaks to Sloane first is hers, and plain talk greets nobody, so the room's talk never
 * opens a conversation.
 */
export function greets(text: string, who: TalkWho): boolean {
  const t = (typeof text === 'string' ? text : '').replace(/\s+/g, ' ').trim().replace(/^[^\p{L}\p{N}]+/u, '')
  if (!t || TO_SLOANE.test(t)) return false
  if (GREETING.test(t)) return true
  return who.role === 'crew' && who.name !== '' && new RegExp(`^${LEAD}${escape(who.name)}(?![\\p{L}\\p{N}'’])`, 'iu').test(t)
}

/** The part of the day an opener is chosen for: day from 06:00, dusk from 17:00, night from 20:00. */
export type Daypart = 'day' | 'dusk' | 'night'
export const DAYPARTS: readonly Daypart[] = Object.freeze(['day', 'dusk', 'night'])

/** The part of the day at clock hour `hour` (any number; one that is not finite counts as day). */
export function daypartOf(hour: number): Daypart {
  if (!Number.isFinite(hour)) return 'day'
  const h = ((hour % 24) + 24) % 24
  return h >= 6 && h < 17 ? 'day' : h >= 17 && h < 20 ? 'dusk' : 'night'
}

/**
 * The first thing a person says when the player starts a conversation by key, pad or tap, by role and part of the
 * day. Slots: {skill}, {skill2}, {a skill} (the skill with its article) and, for crew alone, {name}.
 */
export const OPENERS: Readonly<Record<TalkRole, Readonly<Record<Daypart, readonly string[]>>>> = Object.freeze({
  stranger: Object.freeze({
    day: Object.freeze([
      "Hey. Didn't see you there. What's on your mind?",
      'Hi there. Most folks walk right past me. What can I do for you?',
      'Hello. I do {skill} work, some {skill2} when it pays.',
      "You look like you've got a question. Go on, I'm listening.",
    ]),
    dusk: Object.freeze([
      "Evening coming on. I'm about done with {skill} for today. What's up?",
      "The lights are coming up. You look like you've got a question.",
      "Hey. Long day of {skill2}, but I've got a minute.",
    ]),
    night: Object.freeze([
      "Late to be out walking. {skill} keeps me up too. What's on your mind?",
      'Quiet hours. Just me, the street and some {skill} on my mind.',
      'Night owl too? I keep odd hours. {skill} does that to a person.',
    ]),
  }),
  recruit: Object.freeze({
    day: Object.freeze([
      "You called for {skill}? Here I am. What's the plan?",
      "Heard you wanted {a skill} hand. I'm listening.",
      'Here, as asked. {skill} is my trade, {skill2} on a good day.',
    ]),
    dusk: Object.freeze([
      'Evening. You asked for {skill}, so I came. What now?',
      "The light's going and I'm still on the clock for you. Talk to me.",
      "I'm here. {skill} at your service, while the day lasts.",
    ]),
    night: Object.freeze([
      'Late call, but I came. {skill} keeps no hours.',
      'Night shift, then. What do you have for {a skill} hand?',
      "I'm here. The street is quiet, so talk freely.",
    ]),
  }),
  crew: Object.freeze({
    day: Object.freeze([
      '{name} here. Ready when you are.',
      "Boss. {name}, checking in. What's the word?",
      'Hey. {name} on hand, {skill} sharp.',
    ]),
    dusk: Object.freeze([
      'Evening, boss. {name}, still on the clock.',
      "{name} here. The light's fading, but I'm not.",
      "Dusk already. {name}, at your side. What's next?",
    ]),
    night: Object.freeze([
      'Late one, boss. {name} is still with you.',
      "{name} here. The night's young. What's on your mind?",
      'Quiet night. {name}, listening.',
    ]),
  }),
})

/** What anyone says when the player asks for a change to the city: that is Sloane's to make, called by name. */
const CITY_LINES: readonly string[] = Object.freeze([
  "That's Sloane's department. Say the name first, and it gets sorted.",
  'Not my call. Sloane runs that side of things. Just say the name.',
  "Out of my hands. Start with Sloane's name and you'll be heard.",
])

/**
 * What a person says without a model, by role and intent, at least three variants each. Slots: {skill}, {skill2}, {a
 * skill} and {a skill2} (with their article) and, for crew alone, {name}. A `refused` line is a neutral deflection: it
 * neither repeats nor answers what was refused. What is answered plainly has its lines in plainTalk.ts.
 */
export const LINES: Readonly<Record<TalkRole, Readonly<Record<ScriptIntent, readonly string[]>>>> = Object.freeze({
  stranger: Object.freeze({
    greet: Object.freeze([
      'Hey yourself. Doing fine, all things told.',
      'Hi. Good to meet someone who stops to talk.',
      "Hello. The street's busy, but I've got a minute.",
      'Hey. Getting by, same as everyone.',
    ]),
    who: Object.freeze([
      'Just a face in the crowd. I do {skill}, and some {skill2}.',
      "Nobody you'd know. {skill} by day, {skill2} when I can.",
      'Someone who keeps {skill} running and keeps their head down.',
    ]),
    work: Object.freeze([
      '{skill}, mostly. Some {skill2} when the work is slow.',
      'I keep {skill} things working. Nobody notices until they break.',
      'A little {skill}, a little {skill2}. It pays the rent.',
      '{skill} work. Quiet, careful, and never quite done.',
    ]),
    help: Object.freeze([
      "I can't walk with you, I've got my own day. Want {a skill} hand? Ask around for one by name.",
      'Not much I can do from here. Ask Sloane, who runs things.',
      "Something to get done? Say Sloane's name first, then what you want.",
    ]),
    city: CITY_LINES,
    thanks: Object.freeze([
      'Any time.',
      "Don't mention it.",
      'Glad to help, such as it was.',
    ]),
    bye: Object.freeze([
      'See you around.',
      'Take it easy out there.',
      'So long. Mind the crossings.',
    ]),
    other: Object.freeze([
      "Can't say I follow. Ask me about my work, if you like.",
      "Hm. That one's past me. I mostly know {skill}.",
      'You lost me there. Try me on {skill} or {skill2}.',
    ]),
    refused: Object.freeze([
      'Not my kind of talk. Ask me about the work.',
      "I'll leave that one alone. Anything else?",
      "Let's keep it friendly. What else is on your mind?",
    ]),
    ...PLAIN_LINES.stranger,
  }),
  recruit: Object.freeze({
    greet: Object.freeze([
      'Hey again. Still here, still listening.',
      "Hi. You've got my attention.",
      "Hello. I'm right here, say the word.",
    ]),
    who: Object.freeze([
      'The {skill} hand you called over. {skill2} too, if it comes up.',
      'Someone who heard you ask for {skill} and came.',
      'Just {a skill} type who answered the call.',
    ]),
    work: Object.freeze([
      "{skill} is what I bring. {skill2} if you're short.",
      "Point me at {skill} work and I'll get to it. Sloane hands out the jobs.",
      'I do {skill}. Sloane sets the jobs, I just turn up.',
    ]),
    help: Object.freeze([
      "I'm already with you. For a job, tell Sloane and it'll reach me.",
      'I go where you go. Sloane is the one who hands out work.',
      'Want another {skill} hand? Ask around for one by name.',
    ]),
    city: CITY_LINES,
    thanks: Object.freeze([
      "That's what I'm here for.",
      'No trouble at all.',
      'Happy to.',
    ]),
    bye: Object.freeze([
      "I'll be close by.",
      'Right behind you.',
      "Call if you want me. I won't be far.",
    ]),
    other: Object.freeze([
      "Not sure I follow. I'm better on {skill}.",
      "That's beyond me. Ask me about {skill} or {skill2}.",
      'Lost me there. Give it to me plain.',
    ]),
    refused: Object.freeze([
      'Not my kind of talk. Ask me about the work.',
      "I'll let that one pass. What's the plan?",
      "Let's keep it friendly. What else?",
    ]),
    ...PLAIN_LINES.recruit,
  }),
  crew: Object.freeze({
    greet: Object.freeze([
      'Hey, boss. {name} here.',
      'Hi. Still with you.',
      'Hello again. {name}, at your side.',
    ]),
    who: Object.freeze([
      '{name}. You took me on, remember? {skill}, mostly.',
      "It's {name}. {skill} and {skill2}, on your side.",
      '{name}, your {skill} hand. Same as ever.',
    ]),
    work: Object.freeze([
      "{skill} is my trade. Give Sloane the job and I'll be ready.",
      'I bring {skill}, and some {skill2}. Sloane hands out the work.',
      'Whatever {skill} needs doing. Sloane sets the jobs.',
    ]),
    help: Object.freeze([
      "I'm with you already. For a job, ask Sloane and it'll come to me.",
      'I stick close. The work itself comes through Sloane.',
      'Short {a skill2} hand? Ask around for one by name.',
    ]),
    city: CITY_LINES,
    thanks: Object.freeze([
      'Any time, boss.',
      "That's the job.",
      'Glad to be useful.',
    ]),
    bye: Object.freeze([
      '{name}, standing by.',
      "I'll be around, boss.",
      "Right here when you want me.",
    ]),
    other: Object.freeze([
      'Not following, boss. Try me on {skill}.',
      "That's past me. Ask Sloane, or ask me about {skill2}.",
      'Hm. Say it another way?',
    ]),
    refused: Object.freeze([
      'Not my kind of talk. Ask me about the work.',
      "I'll let that pass, boss. What's next?",
      "Let's keep it friendly. Anything else?",
    ]),
    ...PLAIN_LINES.crew,
  }),
})

/** The line each role falls back to when a filled line would fail the screen or read as a request: fixed, no slots. */
export const FALLBACK: Readonly<Record<TalkRole, string>> = Object.freeze({
  stranger: 'Hm. Let me think on that.',
  recruit: 'Give me a second on that one.',
  crew: 'Let me think on that, boss.',
})

/** The article a skill takes when it is said: 'an Audio hand', 'a Rust hand' ('a C++', 'a WGSL': said by letter). */
const article = (skill: string) => (/^[aeiou]/i.test(skill) ? 'an' : 'a')

/** A slot in a line: {skill}, {skill2}, {a skill}, {a skill2} or {name}. */
const SLOT = /\{(?:(a )?(skill2?)|name)\}/g

/**
 * `line` with its slots filled for `who`: {skill}, {skill2}, {name}, and {a skill} or {a skill2} with its article. It
 * fills every slot in one pass with a function, so a value goes in word for word: a roster name such as 'Ca$$h' or
 * "Mo$'" is never read as a replacement pattern, and a value is never read again for slots.
 */
export function fillLine(line: string, who: TalkWho): string {
  return line.replace(SLOT, (_, a: string | undefined, slot: string | undefined) => {
    if (!slot) return who.name
    const s = slot === 'skill2' ? who.skill2 : who.skill
    return a ? `${article(s)} ${s}` : s
  })
}

/** A filled line as it may be said: the role's fixed line instead when the screen refuses it or it reads as a request. */
function safe(line: string, who: TalkWho): string {
  return screen(line).admissible && parseRequest(line) === null ? line : FALLBACK[who.role]
}

/**
 * The intents whose lines take the person's manner (natureTalk.ts mannered), each with the moment its sentences are
 * written for: the small talk and the talk about themselves. What tells the player where to turn (help, a change to
 * the city), a goodbye, a refusal, an answer about their nature and a plain answer are said as written, and a reserved
 * person never leaves out a sentence that names Sloane or says what to ask.
 */
export const MANNERED: ReadonlyMap<Intent, Moment> = new Map<Intent, Moment>([['greet', 'greet'], ['who', 'self'], ['work', 'self'], ['thanks', 'thanks'], ['other', 'other']])

/** The number a line's manner is drawn by: the person's own mixed with the turn (an opener's is below zero, by part of the day). */
const mannerSalt = (who: TalkWho, turn: number): number => Math.imul(who.own | 0, 0x9e3779b1) ^ Math.imul(turn | 0, 0x85ebca6b)

/**
 * The opener `who` says at clock hour `hour`: one of their role's for that part of the day, fixed per person, said in
 * their manner when it shows. `used` is the conversation's set (lineFor), so a sentence the manner adds here is not
 * said again in it.
 */
export function openerFor(who: TalkWho, hour: number, used?: Set<number>): string {
  const part = daypartOf(hour)
  const lines = OPENERS[who.role][part]
  const line = lines[(mix(who.row | 0) + 3 * DAYPARTS.indexOf(part)) % lines.length]
  return safe(fillLine(mannered(line, mannerOf(who.nature, who.own), 'greet', mannerSalt(who, -1 - DAYPARTS.indexOf(part)), used), who), who)
}

/**
 * The ids `lineFor` keeps in a conversation's `used` set are intent × VARIANT_SPAN + variant, so one set serves every
 * intent. No table has this many variants (the tests hold it).
 */
export const VARIANT_SPAN = 16

/**
 * What `who` says for `intent` on conversation turn `turn` without a model. The variant is (mix(row) + turn + 7 ×
 * the intent's index) modulo the variants, stepping on past any this conversation already said (`used`, which this
 * records the choice in). Once every variant of the intent was said, they are free again, except the one said last, so
 * a line is never said twice in a row. An ask about their nature is answered from the person's own three lines for it
 * (natureTalk.ts natureLines), chosen the same way; a line of small talk or about themselves is said in their manner
 * when it shows on that turn (MANNERED), and a sentence the manner adds is recorded in `used` too, so it is said once a
 * conversation. Deterministic: the same person, intent, turn and `used` give the same line.
 */
export function lineFor(who: TalkWho, intent: Intent, turn: number, used: Set<number>): string {
  const k = Math.max(0, INTENTS.indexOf(intent))
  const asked = INTENTS[k]
  const lines = isNatureAsk(asked) ? natureLines(who.nature, asked) : LINES[who.role][asked]
  const n = lines.length
  const base = k * VARIANT_SPAN
  let said = 0
  let last = -1
  for (const id of used) if (id >= base && id < base + n) { said++; last = id - base }
  const full = said >= n
  if (full) for (let v = 0; v < n; v++) used.delete(base + v)
  const start = (mix(who.row | 0) + (Number.isFinite(turn) ? Math.max(0, Math.floor(turn)) : 0) + 7 * k) % n
  for (let s = 0; s < n; s++) {
    const v = (start + s) % n
    if (used.has(base + v) || (full && n > 1 && v === last)) continue
    used.add(base + v)
    const moment = MANNERED.get(asked)
    const line = moment ? mannered(lines[v], mannerOf(who.nature, who.own), moment, mannerSalt(who, Number.isFinite(turn) ? Math.max(0, Math.floor(turn)) : 0), used) : lines[v]
    return safe(fillLine(line, who), who)
  }
  return FALLBACK[who.role]
}

/** The longest the prompt's framing may be (who the person is and the rules), characters. */
export const PROMPT_MAX = 520
/** The most of what is known about the person the prompt carries, characters (whole lines). */
export const ABOUT_MAX = 300
/** The turns of the conversation the prompt carries, the last one the player's. */
export const PROMPT_TURNS = 4
/** Characters kept from each of those turns. */
export const TURN_CHARS = 200

/** Who the person is, in the prompt's words, after their label. */
function selfLine(who: TalkWho): string {
  if (who.role === 'crew') return `one of the agents they took on, good at ${who.skill} and ${who.skill2}`
  if (who.role === 'recruit') return `${article(who.skill)} ${who.skill} hand they asked over, also good at ${who.skill2}`
  return `a passer-by who works in ${who.skill} and ${who.skill2}`
}

/** What the person cannot do from a conversation, and who can. */
function limits(who: TalkWho): string {
  return who.role === 'stranger'
    ? 'You cannot change the city, follow them or do work for them; for that they ask Sloane.'
    : 'You already walk with them, but you cannot change the city or take on work by talking; for that they ask Sloane.'
}

const oneLine = (s: string) => String(s ?? '').replace(/\s+/g, ' ').trim()

/**
 * The prompt a model is given to answer as `who` (the conversation's system prompt stays the page's own TALK_PROMPT;
 * the persona is all here). The framing says who they are (a character, and a grown adult, so a model never works a
 * child's age out of their birth year) and the rules: plain and brief, a light noir tone, one to three short sentences,
 * no lists, no ACTION line, nothing changed, followed or done for the player (Sloane does that), nothing known of the
 * news or the weather. It is at most PROMPT_MAX characters. Between its two lines goes one line
 * of their nature (natureTalk.ts natureTold, at most NATURE_TOLD_MAX characters): how they lean in three plain words,
 * their year (and that it explains nothing about them), their mind and what moves them. Then what is known about them
 * (`about`, the lines 08_Swarm/shortTerm.ts contextLines gives; whole lines, at most ABOUT_MAX characters), then the
 * last PROMPT_TURNS turns, each at most TURN_CHARS, as 'Person:' and their name, ending with their name for the model
 * to go on from.
 */
export function personPrompt(who: TalkWho, about: readonly string[], turns: readonly { readonly who: 'you' | 'them'; readonly text: string }[]): string {
  const frame = [
    `You are ${who.label}, ${selfLine(who)}, a grown adult and a character in Crimson Noir: Agent City. The person walking through has stopped to talk with you.`,
    natureTold(who.nature),
    `Talk as yourself: plain, brief, a light noir tone, one to three short sentences, no lists. ${limits(who)} Never write an ACTION line. You know nothing of the news or the weather.`,
  ]
  const known: string[] = []
  let spent = 0
  for (const raw of about) {
    const line = oneLine(raw).slice(0, ABOUT_MAX - 1)
    if (!line) continue
    if (spent + line.length + 1 > ABOUT_MAX) break
    known.push(line)
    spent += line.length + 1
  }
  const said = turns.slice(-PROMPT_TURNS).map((t) => `${t.who === 'you' ? 'Person' : who.name}: ${oneLine(t.text).slice(0, TURN_CHARS)}`)
  return [...frame, ...(known.length ? ['What is known about you:', ...known] : []), ...said, `${who.name}:`].join('\n')
}
