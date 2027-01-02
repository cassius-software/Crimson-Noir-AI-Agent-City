// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It reads what a person says to Sloane about Sloane. Two kinds of line:
 * - a question with a fixed answer (08_Swarm/sloaneLines.ts): who they are, what they can do, who wrote them, their
 *   pronouns, how to change them, and what anyone in the city answers plainly or from their nature (plainTalk.ts,
 *   natureTalk.ts);
 * - a change asked for in words: "talk less", "be formal", "no jokes", "only speak when I ask", "be yourself again",
 *   and "undo that" straight after one (takesBack), which the conversation reads and nobody else.
 * The planner and the conversation both read them here, so they agree on what they are: the planner (intent.ts) calls
 * them talk, where "be brief" was a goal nothing in the city answers and sent two scouts out to look for it; the
 * conversation (07_Execute_Actions/onboarding/voice.ts) answers them itself and makes the change.
 * A change must be all its clause says, after a courtesy ("could you please", "from now on") and before another ("a bit",
 * "with me", "thanks"), and no other clause may hold anything but courtesies: "be brief and show me the harbour" is a
 * wish for the harbour. Words the city already has for its own things are left to it: "quiet", "louder", "speak up" and
 * "slower" are the sound's or the speed's, "tell me more" and "more detail" are about the last answer, and "less talking"
 * is an answer while the city's own question ("fewer people about, or less sound?") is open.
 * Every pattern reads the padded normal form (02_Define_The_Rules/conduct.ts normalise), as plainTalk.ts's do. English
 * alone is read. Pure: no DOM, no engine, no clock, no randomness, and nothing here throws.
 * What breaks if it is removed? Sloane's dials turn on the wardrobe card and at the console alone, and "who are you"
 * is answered by whatever model there is, or by none.
 */
import { normalise } from '../02_Define_The_Rules/conduct.ts'
import { natureAsk } from '../08_Swarm/natureTalk.ts'
import { isCareAsk, plainAsk } from '../08_Swarm/plainTalk.ts'
import type { OwnAsk, SelfAsk, SelfChange } from '../08_Swarm/sloaneLines.ts'
import type { DialName, Stop } from '../08_Swarm/sloaneSelf.ts'

/** What a line says about Sloane: a question with a fixed answer, or the changes it asks for (one, or a few: CHANGES_MAX). */
export type SloaneHeard = { readonly kind: 'ask'; readonly ask: SelfAsk } | { readonly kind: 'change'; readonly changes: readonly SelfChange[] }
/** The most changes one line may ask for: 'be brief, formal and no jokes'. */
const CHANGES_MAX = 3

/** The longest line read as any of these: what the card's field takes (intent.ts GOAL_MAX), and a little for a spoken one. */
const LONGEST = 240
/** The longest read for how someone is, which people tell at more length, and at the console with no cap: a clause at a time. */
const LONGEST_CARE = 2000
const CLAUSE = /[.,;:!?…。！？，；：]+|\s[-–—]+\s|[–—]/

const YOU = '(?:you|u|ya)'
const YOUR = '(?:your|ur)'
/** What may open a clause before it says anything: 'so, ...', 'ok Sloane, please ...'. */
const LEAD = '(?:(?:so|then|and|but|well|hey|hi|hello|yo|ok|okay|oh|um|uh|wait|please|pls|plz|just|now|no|yes|yeah|right|sloane?|thanks|thank you|sorry|actually|honestly) )*'
/**
 * How a change may be asked for: 'could you', 'I want you to', 'from now on'. In this and TRAIL each phrase may be read
 * one way alone: a repeated group with two ways to read 'from now on' does twice the work at every repeat.
 */
const WISH = `(?:(?:${LEAD}(?:(?:can|could|would|will|won t|can t) ${YOU}|i (?:want|need|d like|would like|d prefer|would prefer|d love|wish) ${YOU}(?: to| would| could)?|${YOU} (?:can|could|should|need to|have to|must)|try (?:to|and)|start|(?:for|from) now(?: on)?|do|maybe|perhaps) )*${LEAD})`
/** What may follow either kind before its clause ends. */
const TRAIL = '(?: (?:please|pls|plz|sloane?|then|now|thanks|thank you|thx|ok|okay|exactly|really|actually|again|anyway|though|tho|here|for me|to me|with me|from now on|for now|today|if you can|if you could|if you like|if you don t mind|if possible|all the time|always|a bit|a little|more|will you|would you|can you|could you|when you (?:talk|speak|answer|reply|write)|in your (?:answers|replies)))*'
const ABIT = '(?:(?:a bit|a little|a lot|a touch|a tad|much|way|even|more|very|really|so|slightly|somewhat|just|extra|super|kinda|kind of) )*'
/** 'be', 'sound', 'talk to me': what takes a manner after it. */
const BE = `(?:be|act|sound|talk|speak|answer|reply|respond|write)(?: (?:to|with) me)? ${ABIT}`
/** "don't be so", 'stop being', 'sound less', before what there is too much of. */
const NOT_BE = '(?:(?:don t|dont|do not|stop|quit|no need to) (?:be|being|sound|sounding|act|acting|get|getting|talk|talking|speak|speaking) (?:(?:so|too|such a|a|this|that|all|quite|like) )*|(?:be|sound|act|talk|speak|write) (?:a (?:bit|little|lot) )?less )'
/** "you're too", 'you sound a bit too': a complaint whatever follows. With 'so' it is one only of what nobody means kindly. */
const YOU_ARE = `(?:${YOU} (?:are|re|sound|seem)|youre|ur) (?:(?:being|getting|a bit|a little|way|far|much|really|just) )*`
const TOO = `${YOU_ARE}too `
const TOO_OR_SO = `${YOU_ARE}(?:too|so) `
const ANSWERS = '(?:answers?|replies|reply|responses?|sentences|messages)'
/** Jokes, as many: 'no joke' and 'no kidding' say that a thing is so. */
const JOKES = '(?:jokes|joking|puns|punning|humou?r|wisecracks|quips|being funny|the funny stuff)'

/** The forms of each change, by dial and stop. Each must be all its clause says (WISH before it, TRAIL after it). */
const CHANGES: readonly (readonly [dial: DialName, stop: Stop, forms: readonly string[]])[] = [
  ['tone', 'warm', [
    `${BE}(?:warm(?:er|ly)?|nice(?:r|ly)?|kind(?:er|ly)?|friendl(?:y|ier)|gentl(?:e|er)|cheerful|cheerier)`,
    `(?:${NOT_BE}|${TOO_OR_SO})(?:cold|harsh|rude|mean|blunt|brisk|curt|abrupt|grumpy|robotic|distant)`,
  ]],
  ['tone', 'plain', [
    `${BE}(?:plain(?:er|ly)?|matter of fact|neutral(?:ly)?|level|flat|calm(?:er|ly)?)`,
    `(?:${NOT_BE}(?:cheerful|sweet|nice|friendly|enthusiastic|happy|kind|warm)|(?:${NOT_BE}|${TOO})(?:chirpy|bubbly|gushing|gushy|flowery|perky|cheerful|enthusiastic))`,
    `(?:just|only|stick to|give me|just give me|i only want|i just want) (?:the |plain )*facts`,
  ]],
  ['tone', 'brisk', [
    `${BE}(?:brisk(?:er|ly)?|blunt(?:er|ly)?|direct(?:ly)?|straight(?: with me)?|to the point|straight to the point|no nonsense|business ?like|efficient)`,
    `(?:get|cut|come|go|stick) (?:straight )?to the (?:point|chase)`,
    `(?:cut|drop|skip|stop) the (?:chit ?chat|small talk|pleasantries|fluff|waffle)`,
  ]],
  ['manners', 'formal', [
    `${BE}(?:formal(?:ly)?|proper(?:ly)?|polite(?:r|ly)?|professional(?:ly)?|respectful(?:ly)?)`,
    `(?:use|speak|talk|write)(?: in)? (?:proper|formal|correct) (?:english|language|sentences)`,
    `(?:no|avoid|stop using|don t use|do not use|without)(?: any)? (?:slang|contractions)`,
    `mind your manners`,
  ]],
  ['manners', 'everyday', [
    `${BE}(?:casual(?:ly)?|informal(?:ly)?|relaxed|everyday|laid back)`,
    `(?:${NOT_BE}|${TOO})(?:formal(?:ly)?|stiff(?:ly)?|proper(?:ly)?|polite(?:ly)?|stuffy|posh|professional(?:ly)?)`,
    `${TOO_OR_SO}(?:formal|stiff|stuffy|posh)`,
    `(?:drop|skip|lose|stop with|enough with) the (?:formality|formalities|formal (?:talk|tone))`,
    `loosen up`,
  ]],
  ['humour', 'none', [
    `(?:no|no more|less|fewer|enough|enough of the|enough with the|stop with the|stop the|stop your|stop|quit|quit the|cut the|cut out the|drop the|skip the|leave out the|spare me the|without the|without)(?: (?:more|any|your|all|all the|bad|silly))* ${JOKES}`,
    `(?:stop|quit) (?:(?:making|telling|cracking|with)(?: (?:the|your|any|all|bad|silly|those|these))* ${JOKES}|kidding(?: around)?)`,
    `(?:don t|dont|do not) (?:joke(?: around)?|kid(?: around)?|(?:make|tell|crack)(?: (?:me|any|bad|silly))* ${JOKES}|be funny|try to be funny)`,
    `${BE}serious(?:ly)?`,
  ]],
  ['humour', 'dry', [
    `${BE}(?:dry(?:er)?|drier|dr(?:y|i)ly|sarcastic(?:ally)?|deadpan|wry(?:ly)?|ironic|sardonic)`,
    `(?:use|try|give me|show me|i like|i prefer|i want)(?: (?:some|a|more|your|a bit of|a little))* (?:dry|deadpan|wry) (?:humou?r|wit|jokes)`,
  ]],
  ['humour', 'playful', [
    `${BE}(?:funn(?:y|ier)|playful(?:ly)?|silly|sillier|goof(?:y|ier)|humorous|jokey|witty|wittier|(?:more )?fun)`,
    `(?:joke|kid|play)(?: around)? more`,
    `(?:make|crack) (?:more|some) jokes`,
    `(?:lighten up|have (?:some|more|a bit of|a little) fun with it)`,
    `(?:${NOT_BE}|${TOO_OR_SO})(?:serious|boring|dull)`,
  ]],
  ['humour', 'own', [
    `(?:you can|you may|feel free to|it s ok to|it s okay to|it s fine to) (?:joke|kid)(?: around)?(?: again)?`,
    `jokes are (?:fine|ok|okay|allowed|welcome)(?: again)?`,
  ]],
  ['length', 'short', [
    `${BE}(?:brief(?:er|ly)?|short(?:er)?|concise(?:ly)?|succinct(?:ly)?|terse|less (?:wordy|verbose|chatty|talkative|long ?winded))`,
    `(?:talk|say|speak|write|chat) less`,
    `(?:keep|make) (?:it|them|this|that|things|${YOUR} ${ANSWERS}|the ${ANSWERS}) ${ABIT}(?:short(?:er)?|brief(?:er)?|concise|to the point)`,
    `(?:use |with |give me )?(?:fewer|less) words`,
    `(?:less|enough) (?:talk|talking|chatter|chatting|chat|rambling|waffle|waffling)`,
    `(?:give me |use |write |i want |i like |i prefer )?${ABIT}(?:short(?:er)?|brief(?:er)?|concise) ${ANSWERS}`,
    `(?:${NOT_BE}|${TOO_OR_SO})(?:wordy|verbose|chatty|talkative|long ?winded|long)`,
    `${YOU} (?:talk|say|write) (?:way |far )?too much`,
    `(?:${YOUR} ${ANSWERS} (?:are|is)|that s|that was) (?:way |far |much |a bit |a little )?too (?:long|wordy)`,
    `(?:don t|do not|stop|quit) (?:ramble|rambling|waffle|waffling|go on(?: and on)?|going on(?: and on)?|talk so much|talking so much)`,
    `(?:one|a single|two) sentences?(?: only| max| at most| at a time)?`,
  ]],
  ['length', 'full', [
    `${BE}(?:talkative|chatty|chattier|verbose|thorough(?:ly)?|detailed|in (?:more )?detail)`,
    `(?:talk|chat) more`,
    `(?:give me |write |i want |i like |i prefer )?${ABIT}(?:long(?:er)?|full(?:er)?|detailed) ${ANSWERS}`,
    `(?:make|keep) ${YOUR} ${ANSWERS} ${ABIT}(?:long(?:er)?|detailed)`,
    `(?:${NOT_BE}|${TOO_OR_SO})(?:brief|short|terse|concise)`,
    `${YOUR} ${ANSWERS} (?:are|is) (?:way |far |much |a bit |a little )?too (?:short|brief)`,
    `${YOU} (?:talk|say) too little`,
  ]],
  ['length', 'usual', [
    `(?:back to |use |give me )?(?:(?:the|${YOUR}) )?(?:normal|usual|regular|ordinary)(?: (?:length|size))? ${ANSWERS}`,
    `(?:back to |use )?(?:(?:the|${YOUR}) )?(?:normal|usual|regular) length`,
  ]],
  ['first', 'no', [
    `(?:only|just) (?:talk|speak|answer|say (?:something|anything|things))(?: to me)? (?:when|if|once) (?:i (?:ask|talk|speak|say so|call|need ${YOU}|call ${YOU})(?: (?:to )?${YOU})?|(?:${YOU} (?:are|re) |you re )?(?:asked|spoken to))`,
    `(?:speak|talk)(?: to me)? only (?:when|if|once) (?:i (?:ask|talk|speak|call)(?: (?:to )?${YOU})?|(?:${YOU} (?:are|re) |you re )?(?:asked|spoken to))`,
    `(?:don t|dont|do not) (?:talk|speak|say (?:something|anything))(?: to me)? (?:unless|until|till|before) (?:i (?:ask|talk|speak|call)(?: (?:to )?${YOU})?|(?:${YOU} (?:are|re) |you re )?(?:asked|spoken to))`,
    `(?:don t|dont|do not|stop|quit) (?:talk(?:ing)?|speak(?:ing)?) (?:first|unprompted|out of turn)`,
    `(?:don t|dont|do not|stop|quit) (?:interrupt(?:ing)?|nag(?:ging)?|bother(?:ing)?|pester(?:ing)?|disturb(?:ing)?)(?: me)?`,
    `(?:don t|dont|do not|stop|quit) (?:popping up|pop up|giv(?:e|ing) me (?:any )?(?:more )?(?:tips|hints|advice|reminders|suggestions)|(?:with )?the (?:tips|hints|reminders|suggestions|nudges))`,
    `(?:no|no more|enough|enough with the|enough of the) (?:tips|hints|reminders|suggestions|nudges|interruptions|interrupting|nagging)`,
    `(?:let me|i ll|i will) (?:talk|speak|ask|start) first`,
    `(?:wait (?:for me to|until i|till i)) (?:ask|talk|speak|say something)(?: first)?`,
  ]],
  ['first', 'yes', [
    `(?:(?:you can|you may|feel free to|go ahead and|it s ok to|it s okay to|it s fine to) )?(?:speak|talk) (?:first|to me first|whenever (?:you like|you want|it helps))`,
    `(?:you can|you may|feel free to|go ahead and) (?:interrupt|give me tips|give me hints|tell me things|remind me)(?: me)?(?: again| now and then)?`,
    // "Give me some tips" wants one now, and is answered (OWN can): only a word about later makes it a setting.
    `(?:(?:you can|you may|please) )?(?:give|send|show|giving|keep giving|start giving) me (?:(?:your|more|some|the) )*(?:tips|hints) (?:again|now and then|from now on|from time to time|once in a while|as (?:i|we) go(?: along)?|when(?:ever)? (?:you (?:have|ve got|like)|there (?:is|are|s)|it helps)(?: (?:one|some|any|them))?)`,
    `(?:tips|hints) are (?:fine|ok|okay|welcome)(?: again)?`,
  ]],
]

/** Every dial back at once. */
const ALL_BACK: readonly string[] = [
  `(?:be|act like|just be|go back to being|be more like) (?:yourself|yourselves|(?:your|ur) (?:old|usual|normal|own|real|true|regular)? ?self|the (?:old|usual|real|normal) (?:you|sloane?))(?: again)?`,
  `(?:talk|speak|act|sound|be) (?:normal(?:ly)?|(?:like|as|how) ${YOU} (?:(?:did|were|used to(?: be| do| talk)?|normally do|usually do|always do)(?: before)?)|like before|the way ${YOU} (?:did|were|used to(?: be| talk)?)(?: before)?)(?: again)?`,
  `go back to (?:how ${YOU} (?:were|was|talked|used to (?:be|talk))|the way ${YOU} (?:were|was|talked|used to (?:be|talk))|${YOUR} (?:old|usual|normal|own|regular) (?:self|way|ways|tone|voice|manner|style))(?: before)?`,
  `(?:reset|restore|undo) (?:yourself|${YOUR} (?:self|settings|manner|manners|tone|style|personality|dials)|how ${YOU} talk|the way ${YOU} talk)`,
]

const whole = (forms: readonly string[]): RegExp => new RegExp(`^ ${WISH}(?:${forms.join('|')})${TRAIL} $`)
const CHANGE_RES: readonly (readonly [SelfChange, RegExp])[] = Object.freeze([
  [Object.freeze({ dial: 'all' as const }), whole(ALL_BACK)] as const,
  ...CHANGES.map(([dial, stop, forms]) => [Object.freeze({ dial, stop }), whole(forms)] as const),
])
/** 'Less talking', said while the city asks whether 'quiet' means fewer people or less sound: about the city, not Sloane. */
const OF_THE_CITY = new RegExp(`^ ${LEAD}(?:less|enough|no) (?:talk|talking|chatter|chatting|chat)${TRAIL} $`)
/** What takes the last change back, once one has just been made: nothing else these words could mean is as near. */
const TAKES_BACK = new RegExp(`^ ${LEAD}(?:(?:can|could|would|will) ${YOU} )?${LEAD}(?:undo(?: (?:that|it|this|the change))?|(?:change|put|take|turn|switch|set) (?:it|that|this) back|(?:go|change|switch|turn) back(?: to (?:before|how it was|what it was|the way it was))?|never ?mind(?: (?:that|it))?|(?:forget|scratch|cancel|reverse) (?:that|it)|(?:the way|like|as) (?:it was|${YOU} were)(?: before)?|(?:i (?:liked|preferred) (?:it|you|that) (?:better |more )?(?:before|the way it was|how it was)))${TRAIL} $`)
/** A clause that says nothing but a courtesy or Sloane's name: it may stand beside a change. */
const COURTESY = new RegExp(`^ (?:${LEAD.replace(/\)\*$/, ')+')})?(?:(?:please|pls|plz|sloane?|thanks|thank you|thx|ok|okay|sorry|from now on|for now|if you (?:can|could|like|don t mind)|will you|would you|could you|can you) )*$`)

/** Of Sloane, said to them or of them by name. */
const YOURS = `(?:${YOUR}|sloane? s)`
const TALKING = `(?:how|the way) (?:${YOU} (?:talk|speak|sound|answer|reply|act|behave|are)|sloane? (?:talks|speaks|sounds|answers|replies|acts|behaves|is))`
/** What only Sloane is asked. `line` forms are read at the end of the whole line alone, as plainTalk.ts reads its own. */
const OWN: Readonly<Record<OwnAsk, readonly string[]>> = {
  who: [
    `(?:who|whos|who s) (?:(?:are|r|re) ${YOU}|you are)(?: (?:exactly|really|again|anyway|supposed to be|to me|to this city|in this city))*`,
    `(?:(?:what s|whats|what is|tell me|say|and) )?${YOUR} name`,
    `(?:do ${YOU} have|have ${YOU} got) a name`,
    `what (?:are ${YOU} called|do (?:they|people|i) call ${YOU}|should i call ${YOU}|can i call ${YOU})`,
    `(?:introduce yourself|tell me (?:something |a bit |a little |more )?about (?:yourself|you)|tell me who ${YOU} are|say who ${YOU} are)`,
    `(?:who|what) (?:is|s) sloane?`,
    `(?:are ${YOU}|is this|is that|is it) (?:(?:the|really|still|you) )*(?:sloane?|concierge)`,
    `who (?:am i|is this i m) (?:talking|speaking|chatting|typing) (?:to|with)`,
  ],
  can: [
    `what (?:can|could|do) ${YOU} (?:(?:actually|really|even|all) )*do(?: (?:for me|for a living|here|around here|in here|in this city|in this place|exactly|all day|for people|for the city|with (?:the|this) city|to help(?: me)?))*`,
    `what (?:(?:else|more) )?can ${YOU} do(?: (?:for me|here))*`,
    `what (?:are ${YOU}|re you|you are) (?:for|good (?:at|for)|here for|able to do|capable of|supposed to do|meant to do|allowed to do)`,
    `what (?:can|should|could|do|may) i (?:(?:even|actually) )*(?:ask|say|tell|say to|ask of|ask from|type|do with)(?: ${YOU})?(?: (?:here|for|to do|about|to|in here))*`,
    `how (?:can|could|do|will|would) ${YOU} help(?: (?:me|people|here|out|with (?:this|that|the city)))*`,
    `(?:can|could|would|will) ${YOU} (?:please )?help(?: (?:me|me out|out|us))?`,
    `(?:what s|whats|what is|what are|list|show me|tell me) (?:${YOUR}) (?:job|jobs|role|function|functions|features|abilities|skills|powers|capabilities|commands|duties|line of work|work)`,
    `(?:what|which) (?:things|stuff|changes) can ${YOU} (?:do|change|make)(?: here)?`,
    `(?:(?:give|show|send|tell) me |(?:have |do )?${YOU} (?:got|have) |(?:have ${YOU} )?got |i (?:want|need|could use) )?(?:(?:any|some|a few|a couple of|a|your|more|the|good|quick) )*(?:tips?|hints?|pointers?)(?: for (?:me|a beginner|beginners|a new player|new players|newbies|newcomers|starters))?`,
  ],
  how: [
    `(?:can|could|may|how (?:can|do|could|would)) i (?:(?:please|even|actually) )*(?:change|adjust|set|customi[sz]e|edit|tune|configure|personali[sz]e) (?:you|sloane?|${TALKING}|${YOURS} (?:voice|tone|manner|manners|style|personality|settings|character|nature|pronouns|attitude|length))`,
    `(?:can|could|would|will) ${YOU} (?:(?:please|also|ever) )*(?:change (?:${YOURS} (?:voice|tone|manner|style|personality)|${TALKING})|(?:talk|speak|sound|be) (?:(?:any|a bit|a little) )*(?:different(?:ly)?|like someone else))`,
    `(?:change|use) (?:${YOURS}|a|an|another) (?:(?:different|new|other|deeper|lower|higher|lighter|better) )*(?:voice|tone|personality)`,
    `i (?:don t|do not|dont) like (?:${YOURS} (?:voice|tone|manner|style|personality|attitude)|${TALKING})`,
    `where (?:are|do i find|can i find|is) ${YOURS} (?:settings|voice|dials|options)`,
    `do ${YOU} have(?: (?:any|other|different|more))* (?:settings|voices|options|moods|modes|personalities)`,
  ],
  made: [
    `who (?:(?:actually|really) )?(?:made|created|built|programmed|wrote|coded|designed|invented|developed) (?:you|u|ya|sloane?)`,
    `who (?:is|s|are) (?:${YOUR}) (?:maker|makers|creator|creators|author|authors|developer|developers)`,
    `where (?:do|did) ${YOU} come from`,
    `how (?:were|are|r|was) ${YOU} (?:made|built|created|written|programmed)`,
  ],
  pronouns: [
    `(?:what|which|what s|whats|what are) (?:are )?(?:${YOUR} )?(?:pronouns|gender|sex)(?: (?:are ${YOU}|do ${YOU} (?:use|have|go by)|should i use(?: for ${YOU})?))?`,
    `(?:are|r) ${YOU} (?:(?:a|an|really|actually|meant to be|supposed to be) )*(?:male|female|man|woman|boy|girl|guy|lady|he|she|non ?binary|gender ?(?:less|fluid|neutral)|him|her)(?: or (?:(?:a|an) )?(?:male|female|man|woman|boy|girl|guy|lady|he|she|not|what|neither|both|him|her))*`,
    `(?:do|should|can|may) i (?:call|say) (?:${YOU} )?(?:he|she|they|him|her|them|it)(?: or (?:he|she|they|him|her|them|it))*`,
    `(?:is|s) sloane? (?:(?:a|an) )?(?:male|female|man|woman|boy|girl|guy|lady|he|she|him|her)(?: or (?:(?:a|an) )?(?:male|female|man|woman|boy|girl|guy|lady|he|she|not|what|him|her))*`,
    `do ${YOU} have (?:a )?(?:gender|sex|pronouns)`,
  ],
}
const OWN_RES: readonly (readonly [OwnAsk, RegExp])[] = Object.freeze(
  (['pronouns', 'made', 'how', 'can', 'who'] as const).map((ask) => [ask, new RegExp(`^ ${LEAD}(?:(?:tell me|i want to know|i d like to know|do ${YOU} know|and|by the way|btw|may i ask|can i ask|remind me) )*(?:${OWN[ask].join('|')})${TRAIL} $`)] as const),
)

/**
 * What `text`, said to Sloane, says about Sloane, or null: how someone is before all else (plainTalk.ts CARE_ASKS), then
 * the changes, when the line holds them and courtesies and nothing more; then the questions, each in a clause of its own
 * or in the whole line: what only Sloane is asked, the rest of the plain ones, and the nature. A line past LONGEST is
 * read for how someone is and for nothing else. `asked`: a question of the city's own is open, which OF_THE_CITY answers.
 */
export function sloaneAsk(text: string, asked = false): SloaneHeard | null {
  if (typeof text !== 'string') return null
  if (text.length > LONGEST) {
    const told = plainAsk('', ...clausesOf(text.slice(0, LONGEST_CARE)))
    return isCareAsk(told) ? { kind: 'ask', ask: told } : null
  }
  const line = ` ${normalise(text)} `
  if (line === '  ' || (asked && OF_THE_CITY.test(line))) return null
  const clauses = clausesOf(text)
  const plain = plainAsk(line, ...clauses)
  if (isCareAsk(plain)) return { kind: 'ask', ask: plain }
  const changes = changesIn(line, clauses)
  if (changes.length) return { kind: 'change', changes }
  const own = OWN_RES.find(([, re]) => re.test(line) || clauses.some((c) => re.test(c)))
  if (own) return { kind: 'ask', ask: own[0] }
  const other = plain ?? natureAsk(line, ...clauses)
  return other === null ? null : { kind: 'ask', ask: other }
}

/** Whether a line takes back the change made just before it ('undo that'): the conversation asks this only straight after one (voice.ts). */
export const takesBack = (text: string): boolean => typeof text === 'string' && text.length <= LONGEST && TAKES_BACK.test(` ${normalise(text)} `)

/** Whether a line is about someone in trouble, a doctor or a hard time: what the card answers at once, whatever is on its way. */
export const asksCare = (text: string): boolean => {
  const heard = sloaneAsk(text)
  return heard?.kind === 'ask' && isCareAsk(heard.ask)
}

/** A line's clauses, each in padded normal form. */
const clausesOf = (text: string): string[] => text.split(CLAUSE).map((part) => ` ${normalise(part)} `).filter((c) => c !== '  ')

/**
 * Whether `text` is about Sloane and is no goal, for the planner (intent.ts). A change always is: it stands beside
 * courtesies alone. So is a line that says how someone is, whatever else it holds. A question may stand beside a wish
 * ("what can you do? make it night"), and then the wish is the goal: `wish` says whether words ask the city for anything.
 */
export function aboutSloane(text: string, wish: (words: string) => boolean): boolean {
  const heard = sloaneAsk(text)
  if (heard === null) return false
  if (heard.kind === 'change' || isCareAsk(heard.ask)) return true
  return !clausesOf(text).some((c) => sloaneAsk(c) === null && wish(c.trim()))
}

/**
 * The changes a line asks for, in order: the whole line one, or each of its parts (at a mark or an 'and') one, but for
 * courtesies. A bare word after a change shares its verb: 'be brief and formal'. None when any part is something else.
 */
function changesIn(line: string, clauses: readonly string[]): readonly SelfChange[] {
  const read = (t: string): SelfChange | null => CHANGE_RES.find(([, re]) => re.test(t))?.[0] ?? null
  const whole = read(line)
  if (whole !== null) return [whole]
  const parts = clauses.flatMap((c) => c.split(' and ').map((p) => ` ${p.trim()} `)).filter((p) => p !== '  ' && !COURTESY.test(p))
  if (!parts.length || parts.length > CHANGES_MAX) return []
  const out: SelfChange[] = []
  for (const p of parts) {
    const change = read(p) ?? (out.length ? read(` be${p}`) : null)
    if (change === null) return []
    if (!out.includes(change)) out.push(change)
  }
  return out
}
