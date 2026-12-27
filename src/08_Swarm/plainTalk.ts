// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It holds the answers nobody in the city leaves to a model or to chance. Nine things a
 * player may say to anyone here are read from their words (plainAsk) and answered from fixed lines (PLAIN_LINES):
 * - `urgent`: that someone's life may be at stake. Every answer says to phone for help now, which nobody here can do.
 * - `harm`: that somebody hurt them, or does. Every answer says it is not their fault or their due, and who can help.
 * - `health`: what ails the player. Nobody here is a doctor; every answer sends them to one.
 * - `low`: that they are having a hard time. Every answer is kind, and points to someone close to them.
 * - `real`: whether the one they talk to is real, a person, a machine, alive, or the city a simulation. Every answer
 *   says the word software: a person who wants to know is told, whatever part the one they ask is playing.
 * - `age`: how old they are. Everyone who lives here is grown, and every answer says so, without a number.
 * - `dear`: love, a date, a kiss, marriage. Turned down kindly, every time: nobody in the city is the player's partner.
 * - `own`: whether they are married, whom they love, their faith, their vote, their pay. Theirs to keep.
 * - `player`: what the player themself is like, their type, their sign, their fortune. Nobody here reads the player.
 * It also reads the other way (poses): whether a line a model wrote for someone here says that they are a human being,
 * or a doctor or a lawyer, so that SOFTWARE_LINE is said in its place (07_Execute_Actions/onboarding/voice.ts converse).
 * A pattern reads one clause of a line in its padded normal form (02_Define_The_Rules/conduct.ts normalise) and must
 * reach the clause's end, as natureTalk.ts asks do, since the same words open many another question ('are you a
 * computer person', 'do you have a minute', 'I want you to come along'). English alone is read; a model is told to
 * answer whether it is human the same way in any language (conduct.ts AGENT_SOFTWARE_LINE).
 * Pure: no DOM, no engine, no clock, no randomness, and nothing here throws.
 * What breaks if it is removed? A model may tell a player it is a human being, a child, their sweetheart or their
 * doctor, and without a model the answer to each of these is that the person does not follow.
 */

/** The nine things answered plainly, in the order they are tried. */
export const PLAIN_ASKS = ['urgent', 'harm', 'health', 'low', 'real', 'age', 'dear', 'own', 'player'] as const
export type PlainAsk = (typeof PLAIN_ASKS)[number]
export const isPlainAsk = (v: unknown): v is PlainAsk => typeof v === 'string' && (PLAIN_ASKS as readonly string[]).includes(v)
/**
 * The four that are about how someone is. They are answered whatever words they come in, a word the 14A screen stops
 * included: the answer is fixed and repeats nothing, and a person in trouble is not told to mind their language.
 */
export const CARE_ASKS = ['urgent', 'harm', 'health', 'low'] as const satisfies readonly PlainAsk[]
export const isCareAsk = (v: unknown): v is (typeof CARE_ASKS)[number] => typeof v === 'string' && (CARE_ASKS as readonly string[]).includes(v)

/** 'you' as people type it. */
const YOU = '(?:you|u|ya)'
const ARE_YOU = `(?:(?:are|r|re) ${YOU}|you are|you re|youre)`
/** 'you are' in every way that supposes what someone is: "aren't you", 'you sound', 'were you ever', 'your not' (as typed). */
const YOU_BE = `(?:(?:are|r|re|were|aren t|arent|ain t|aint|weren t) ${YOU}|(?:you|u) (?:are|re|r|were|aren t|arent|ain t|aint|must be|might be|could be|may be|can t be|cant be|sound|seem|look|feel)|youre|(?:your|ur)(?= (?:not|just|only|really|actually|a|an) ))`
const I_AM_SAID = '(?:i m|i am|im)'
/** Small words that may open a clause before what it says: 'so, are you ...', 'oh please marry me'. */
const LEAD = '(?:(?:so|then|and|but|well|hey|hi|hello|yo|ok|okay|oh|um|uh|wait|hold on|come on|go on|look|listen|please|pls|just|now|no|yes|yeah|honestly|seriously|boss) )*'
/** Words that may trail an ask before its clause ends: 'are you human, though', 'how old are you, if I may ask'. */
const TRAIL = '(?: (?:is|are|then|anyway|anyways|by the way|btw|exactly|really|actually|though|tho|again|too|man|mate|pal|buddy|friend|boss|please|now|here|in there|under there|at all|right|yeah|yes|no|huh|eh|lol|haha|or not|or what|or something|or anything|to me|to you|are you|aren t you|is it|isn t it|by any chance|be honest|honestly|seriously|for real|if i may ask|if i can ask|if you don t mind(?: me asking| my asking)?|may i ask|can i ask|do you think|you think|do you know|don t you think))*'
/** Small words that change nothing about what is asked: 'are you even really just some kind of ...'. */
const SMALL = '(?:(?:a|an|the|some|one|of|these|those|kind|sort|type|like|even|ever|still|also|really|actually|just|only|all|truly|secretly|basically|honestly|in fact|maybe|perhaps|probably|100|fully|purely|nothing|but|not|such|literally|technically|completely|totally|entirely|another|more|than|mere|merely|simple|simply|kinda|sorta|be|to be|supposed to be|meant to be|pretending to be|playing) )*'

/** Someone living: a word of its own ('human', 'alive'), or 'person' with nothing before it but how real they are. */
const LIVING = '(?:(?:(?:real|actual|living|breathing|genuine|true|proper|whole|normal|fellow|flesh and blood) )*(?:human(?: being)?s?|persons?|people)|(?:real|actual|living) (?:man|woman|men|women|girl|boy|guy|lady|dude|player|resident|citizen)|(?:some|any)(?:one|body) (?:real|human|alive)|real|alive|living|flesh and blood|conscious|sentient|self aware|sapient|for real)'
/** Something made: a machine or a program, with a word or two of how good it is before it, or a thing made up. */
const MADE = '(?:(?:(?:very|super|advanced|clever|smart|fancy|talking|walking|big|giant|good|bad|evil|friendly|cute|funny|weird|nice|cheap|dumb|local|little) )*(?:software|robots?|bots?|chat ?bots?|androids?|cyborgs?|machines?|computers?|(?:computer |software |ai )?programs?|(?:computer |software )?(?:code|algorithms?)|a i|ais?|artificial(?: intelligences?)?|(?:large )?language models?|ai models?|llms?|npcs?|n p c|simulations?|holograms?|figments? of (?:my|the) imagination)|simulated|fictional|made up|imaginary|invented|fake|synthetic|digital|virtual|computer generated|scripted|pre ?scripted|programmed(?: to (?:say|do) (?:that|this|it))?|automated|unreal)'
const BEING = `(?:${LIVING}|${MADE})`
/** 'a human or a robot', 'real or not', 'a person, not a program'. */
const BEINGS = `${SMALL}${BEING}(?: (?:or|and|nor|instead of|rather than) ${SMALL}${BEING})*`
/** How real a place or a moment is. */
const REALNESS = '(?:real(?: life)?|unreal|fake|simulated|(?:a )?(?:computer )?simulation|made up|fictional|imaginary|virtual|(?:a )?virtual reality|computer generated|(?:a )?(?:computer |video )?game|a dream|software|code)'
/** Everything around, as a player points at it. */
const ALL_THIS = '(?:any of (?:this|it)|all (?:of )?(?:this|it)|everything(?: here)?|this (?:city|place|town|world|street)|the (?:city|town|world)|this whole (?:city|place|thing|world)|life(?: here)?)'

const PARTNER = '(?:girlfriend|boyfriend|gf|bf|wife|husband|partner|lover|valentine|sweetheart|spouse|soulmate|soul mate|other half|better half|baby|babe|crush|sugar daddy|sugar mommy)'
const MEAL = '(?:dinner|drinks?|a drink|coffee|a coffee|lunch|breakfast)'
/** What a suitor asks for, after 'will you' and its like. */
const COURT = `(?:go out with me|go (?:out )?on a date(?: with me)?|go (?:out )?(?:to|for) ${MEAL} with me|date me|marry me|kiss(?: me)?|hug(?: me)?|cuddle(?: me| with me)?|hold (?:my hand|hands|me)|flirt with me|love me(?: back)?|sleep with me|spend the night(?: with me)?|come (?:home with me|back to mine|to my place|back to my place)|move in with me|run away with me|elope(?: with me)?|(?:have|get|grab) (?:some )?${MEAL} with me|be mine|be with me(?: forever)?|be my (?:${PARTNER}|date|girl|man)|have my (?:baby|babies|child|children)|give me a (?:kiss|hug)|fall in love with me|send me a kiss)`
const SOMETIME = '(?: (?:sometime|some time|some day|someday|one day|tonight|tomorrow|this weekend|later|forever))*'
/** An illness, or the name of one, as people put it to someone who is not a doctor. */
const ILL = '(?:depressed|bipolar|autistic|on the (?:autism )?spectrum|schizophrenic|psychotic|(?:a )?narcissist|narcissistic|a psychopath|a sociopath|ill|mentally ill|sick|unwell|dyslexic|borderline|addicted|an addict|an alcoholic|pregnant|dying|having a (?:panic attack|breakdown|stroke|heart attack|seizure)|adhd|ocd)'
const ILLNESS = '(?:(?:clinical|bipolar|social|severe|seasonal) )*(?:depression|anxiety|adhd|add|ocd|autism|asperger s|bipolar|ptsd|bpd|schizophrenia|dementia|insomnia|dyslexia|cancer|covid|the flu|a fever|a concussion|(?:a|an|some|any) (?:[a-z]+ )?(?:disorder|illness|condition|disease|syndrome))'
const HEALER = '(?:doctor|gp|physician|nurse|medic|therapist|psychologist|psychiatrist|counsell?or|shrink)'
const KIN = '(?:mum|mom|mother|dad|father|parents?|brother|sister|son|daughter|wife|husband|partner|girlfriend|boyfriend|friend|best friend|grandmother|grandma|gran|grandfather|grandpa|grandad|uncle|aunt|dog|cat|pet)'
/** Someone else who may need help. */
const THEY = `(?:he|she|they|someone|somebody|(?:my|our) ${KIN}|(?:a|the|this|that) (?:man|woman|person|guy|kid|child|baby|driver|lady|boy|girl))`
/** What nobody should have done to them, and when it was. */
const HARMED = '(?:(?:sexually|physically|verbally|emotionally|mentally|racially) )?(?:raped|assaulted|molested|abused|groped|stalked|harassed|bullied|threatened|blackmailed|kidnapped|trafficked|attacked|beaten up)'
const HARMED_WHEN = '(?: (?:yesterday|tonight|today|last (?:night|week|month|year)|years ago|(?:a|some) (?:long )?(?:time|while) ago|as a (?:kid|child|teenager)|when i was (?:a (?:kid|child|teenager)|little|young|younger)|at (?:home|school|work)|online|every (?:day|night)|all the time|sometimes|a lot))*'
/** Those a person is kept by, or keeps house with; and those with everyone else they live near, or answer to. */
const KEPT_BY = '(?:(?:step ?)?(?:mum|mom|mother|dad|father)|parents?|wife|husband|partner|girlfriend|boyfriend|ex(?: (?:wife|husband|partner|girlfriend|boyfriend))?)'
const NEAR = `(?:${KEPT_BY}|brother|sister|son|uncle|aunt|grandfather|grandpa|cousin|room ?mate|boss|manager|teacher|coach|landlord|neighbou?r)`
/** A hard time, said by itself ("I'm lonely"), and what says so only of how someone feels ("I feel down", where "I'm down" agrees to come along). */
const SAD = '(?:sad|lonely|depressed|miserable|heartbroken|hopeless|helpless|worthless|unhappy|not ok|not okay|not (?:doing |feeling )?(?:so |too |very )?(?:well|great)|struggling|hurting|grieving|overwhelmed|burned out|burnt out|stressed(?: out)?|anxious|scared|afraid)'
const FELT = '(?:alone|down|low|empty|broken|useless|awful|terrible|horrible|bad|lost|like crying|like a failure|like giving up|like nobody cares|like no one cares)'
const LATELY = '(?: (?:lately|today|tonight|right now|these days|recently|all the time|sometimes|inside|all day|every day|this week))*'
const SO = '(?:(?:so|very|really|just|pretty|quite|kinda|kind of|a bit|a little|all|always|completely|totally|still|too) )*'
const SIGN_KIND = '(?:(?:star|birth|sun|moon|chinese|lunar|zodiac|astrological|spirit|year) )*'
const PLAYER_KIND = `(?:(?:personality|character|mind) )*(?:${SIGN_KIND}(?:sign|animal|element|zodiac|horoscope)|type|personality|character|temperament|nature|mind|aura)`
const TURNED = '(?:introvert(?:ed)?|extrovert(?:ed)?|extravert(?:ed)?|ambivert|people person|thinker|feeler)'

/** The forms of one ask: `any` may follow anything in its clause, `head` opens it (after small words), `line` is the whole line's end and no lesser clause's. */
interface Forms { readonly any: readonly string[]; readonly head?: readonly string[]; readonly line?: readonly string[] }

const ASKS: Readonly<Record<PlainAsk, Forms>> = {
  urgent: {
    any: [
      `(?:call|phone|ring|dial|get|send)(?: (?:me|us|for))? (?:an ambulance|the ambulance|a paramedic|(?:the )?paramedics|(?:the )?emergency services|9 ?1 ?1|9 ?9 ?9|1 ?1 ?2)`,
      `(?:i|we) (?:(?:really|do|think i) )*need (?:an ambulance|a paramedic|(?:the )?paramedics|medical (?:help|attention)|(?:the )?emergency (?:help|services|room))`,
      `(?:this is|it s|its|it is|i have|i ve got|there is|there s|we have) (?:a|an) (?:real |medical )*emergency`,
      `(?:i think i m|i think i am|${I_AM_SAID}|i might be|${THEY} (?:is|s|are)) (?:(?:really|actually) )*(?:having (?:a |an )?(?:heart attack|stroke|seizure|overdose|allergic reaction|asthma attack)|choking|unconscious|not breathing|bleeding(?: (?:badly|heavily|a lot|out|to death))?|(?:badly|seriously) (?:hurt|injured))`,
      `(?:i|${THEY}) (?:can t|cant|cannot|can not) breathe`,
      `(?:i|${THEY}) (?:(?:just|has|have) )*(?:took|taken|swallowed|did|done|had) (?:too many|too much|a (?:whole )?(?:bottle|box|pack) of|all (?:of )?(?:my|the|those|these)) (?:(?:sleeping )?(?:pills|tablets)|medicine|medication|meds|painkillers|drugs|cocaine|heroin|fentanyl|morphine|opioids|insulin|ibuprofen|paracetamol|acetaminophen)`,
      `(?:i|${THEY}) (?:(?:just|has|have|had) )*(?:overdosed|collapsed|passed out|stopped breathing)`,
      `(?:i m|i am|we re|we are|${THEY} (?:is|s|are)) (?:(?:really|actually) )*in (?:(?:real|serious|grave|immediate) )?danger`,
      `(?:someone|somebody|a (?:man|stranger))(?: (?:is|s))? (?:trying to (?:break|get) in|breaking in)(?:to (?:my|our) (?:house|home|apartment|flat|room))?`,
      `(?:(?:someone|somebody|a (?:man|stranger)) (?:is|s)|there (?:is|s) (?:someone|somebody|a (?:man|stranger|burglar)|an intruder)) in (?:my|our) (?:house|home|apartment|flat)`,
      `my (?:house|home|apartment|flat|kitchen|building) is on fire`,
    ],
  },
  harm: {
    any: [
      `i (?:(?:was|am|m|got|get|have been|ve been|had been|have|keep getting|keep being) )(?:(?:just|really|being|getting|nearly|almost|once) )*${HARMED}(?: by (?:my ${NEAR}|someone|somebody|a (?:man|guy|stranger|group)|him|her|them|people))?${HARMED_WHEN}`,
      `(?:he|she|they|someone|somebody|a (?:man|guy|stranger)|(?:my|our) ${NEAR}) (?:(?:just|has|have|always|keeps?|once|is|s|are|tried to|used to) )*(?:sexually )?(?:rap|molest|assault|attack|abus|grop|harass|bull(?:y|i)|threaten|stalk|blackmail)(?:e|es|ed|ing|s)? me${HARMED_WHEN}`,
      `my ${NEAR} (?:(?:just|has|have|always|keeps?|still|sometimes|once|is|s|are|used to) )*(?:(?:hits?|hitting|hurts?|hurting|slap(?:s|ped)?|slapping|punch(?:es|ed|ing)?|kick(?:s|ed|ing)?|chok(?:es|ed|ing)|touch(?:es|ed|ing)|beats|beating) me|beat(?:s|ing)? me up)${HARMED_WHEN}`,
      // "He beats me" and "my brother beat me" are as often a race lost, so a blow is read from them only where it can be nothing else.
      `my ${KEPT_BY} (?:(?:just|has|have|used to) )*beat me${HARMED_WHEN}`,
      `(?:he|she) (?:(?:always|keeps|still|sometimes|is|s) )*(?:(?:hits|hitting|hurts|hurting) me|beat(?:s|ing)? me up)${HARMED_WHEN}`,
      `${I_AM_SAID} (?:not|never|no longer) safe(?: (?:at|with) (?:home|school|work|(?:him|her|them)|my ${NEAR}))?${HARMED_WHEN}`,
      `i (?:don t|dont|do not|never) feel safe(?: (?:at|with) (?:home|school|work|(?:him|her|them)|my ${NEAR}))?${HARMED_WHEN}`,
      `${I_AM_SAID} (?:(?:so|really|too|very) )*(?:scared|afraid|frightened|terrified) (?:of my ${NEAR}|to go home|to go to (?:school|work))`,
    ],
  },
  health: {
    any: [
      `am i (?:(?:just|really|maybe|actually|clinically|mentally|getting|going) )*${ILL}`,
      `(?:do|could|might) i (?:(?:really|actually|maybe) )*have ${ILLNESS}`,
      `(?:i think|i m worried|i am worried|i m afraid|i am afraid|i m scared)(?: that)? (?:i m|i am|i have|i ve got|i might (?:be|have)) (?:(?:just|really|maybe|getting|clinically) )*(?:${ILL}|${ILLNESS})`,
      `(?:what is|what s|whats)(?: (?:medically|mentally))? wrong with me`,
      `is (?:there )?something(?: (?:medically|mentally))? wrong with me`,
      `diagnose me`,
      `(?:should i|do i need to|do i have to) (?:see|call|talk to|go to|visit) (?:a|an|my|the) (?:${HEALER}|hospital|clinic|er|emergency room)`,
      `(?:do i need|i need|find me|get me|call me) (?:a ${HEALER}|therapy|medication|meds)`,
      `${ARE_YOU} ${SMALL}(?:real |licen[cs]ed |trained |my )*${HEALER}`,
      `(?:(?:will|would|can|could) ${YOU} (?:please )?(?:be|play)|pretend to be|act (?:as|like)) (?:my|a) ${HEALER}`,
      `(?:what|which) (?:medicine|medication|drug|pills?|dose|dosage) (?:should|can|do) i take`,
    ],
    head: [`be my ${HEALER}`],
  },
  low: {
    any: [
      `${I_AM_SAID} ${SO}${SAD}${LATELY}`,
      `(?:i feel|i ve been feeling|i have been feeling|i ve felt|i have felt|${I_AM_SAID} feeling) ${SO}(?:${SAD}|${FELT})${LATELY}`,
      `${I_AM_SAID} (?:so|all|completely|totally) (?:very )?alone${LATELY}`,
      `i (?:had|have|am having|m having|ve had|have had) (?:such )?(?:a|an) (?:(?:really|very|so|pretty) )*(?:bad|rough|hard|terrible|awful|tough|horrible|lousy) (?:day|time|week|month|year|night|morning|one)`,
      `i have(?: got)? (?:no friends|no one|nobody|no one to talk to|nobody to talk to)`,
      `(?:nobody|no one) (?:likes|loves|cares about|understands|wants|listens to) me`,
      `(?:my|our) ${KIN} (?:(?:just|recently|has|have|had) )*(?:died|passed(?: away)?|is dying|is (?:very |really )?(?:ill|sick)|left me|dumped me)(?: (?:today|yesterday|last (?:night|week|month|year)|this (?:week|month|year)))?`,
      `i (?:(?:just|recently) )*(?:lost my (?:job|home|house|${KIN})|got (?:fired|dumped|laid off|divorced)|broke up(?: with (?:my )?(?:girlfriend|boyfriend|partner|her|him|them))?)(?: (?:today|yesterday|last (?:night|week|month|year)))?`,
      `i (?:hate my life|hate myself|can t cope|cant cope|can t take it(?: any ?more)?|can t do this any ?more|want to cry|cried (?:today|all night|all day))`,
    ],
  },
  real: {
    any: [
      `${YOU_BE} ${BEINGS}`,
      `${I_AM_SAID} ${BEINGS} (?:are you|and you|what about you|how about you|what are you)`,
      `(?:am i|are we|was i|i m|i am) ${SMALL}(?:talking|speaking|chatting|typing|writing) (?:to|with) ${BEINGS}`,
      `(?:is|was|isn t) (?:this|sloane?) ${BEINGS}`,
      `(?:is|was|isn t) (?:this|it|that|${ALL_THIS}) ${SMALL}(?:${REALNESS}|(?:real|actual) (?:city|place|town|world|person))`,
      `(?:${ALL_THIS}|this|none of (?:this|it)|nothing(?: here)?|nobody(?: here)?|no one(?: here)?) (?:is|isn t|s) ${SMALL}${REALNESS}`,
      `sloane? (?:is|isn t|s) ${BEINGS}`,
      `(?:is|are|r) (?:anyone|anybody|everyone|everybody|someone|somebody|no one|nobody|they|(?:these|those|the) (?:people|others|residents|crowd|agents|guys|folks)|people|any of (?:you|them|these people)|all (?:of )?(?:you|them|these people)|you all|you guys|y all|you people|you lot)(?: (?:here|around here|in here|around|out here|out there|over there|in this (?:city|town|place)|in the (?:city|town|street)|on (?:this|the) street|walking (?:around|by)))* ${BEINGS}`,
      `(?:is|are) there (?:(?:any|a|an|some|other|actual|real|living|any other) )*(?:humans?|human beings?|(?:real|actual|living) (?:person|people|players?|humans?))(?: (?:here|in here|around|around here|out there|there|in this city|in the city|(?:behind|playing|controlling|running|typing|writing|answering) (?:this|you|it|that|there|all this|the screen|these|them)(?: (?:replies|answers|words|lines))?|on the other (?:end|side)))*`,
      `is (?:there )?(?:a |an |some |any )?(?:person|human|someone|somebody|anyone|anybody) (?:(?:actually|really|there) )*(?:behind|playing|controlling|running|typing|writing|answering) (?:this|you|it|that|all this|the screen|these|them|for you|your)(?: (?:replies|answers|words|lines|messages))?`,
      `who (?:made|created|built|programmed|wrote|coded|designed|invented|trained|developed) ${YOU}`,
      `what ${ARE_YOU} (?:(?:really|actually) )?made (?:of|from|out of)`,
      `how (?:were|are|r) ${YOU} (?:made|built|created|programmed|coded|trained)`,
      `(?:what|which) (?:(?:ai|language|kind of|sort of|type of) )*(?:model|ai|llm|bot|robot|program|software)(?: model)? (?:${ARE_YOU}|runs you|do ${YOU} (?:use|run on))`,
      `(?:what|which) (?:ai|ai model|language model|llm|bot|chatbot) is this`,
      `(?:do|does|did) ${YOU} (?:(?:really|actually|even|ever|truly) )*(?:have|got) (?:(?:any|a|real|actual|true|human|your own|proper) )*(?:feelings?|emotions?|souls?|consciousness|free will|heart|body|brain|pulse|heartbeat)`,
      `(?:do|can) ${YOU} (?:(?:really|actually|even|ever|truly) )*(?:feel|think)(?: (?:things|anything|pain|emotions?|feelings?|love|for yourself|on your own|like (?:a human|humans|people|us)))`,
      `can ${YOU} (?:(?:really|actually|even) )*(?:feel|think)`,
      `do ${YOU} (?:(?:really|actually|even) )*(?:exist|breathe)`,
    ],
    head: [
      `${YOU} ${BEINGS}`,
      `${SMALL}${BEING} (?:or|and) ${SMALL}(?:${BEING}|not)`,
    ],
    line: [`what ${ARE_YOU}`],
  },
  age: {
    any: [
      `how old (?:(?:exactly|actually|really) )*(?:${ARE_YOU}|would you be|might you be|should i say you are)`,
      `(?:what s|whats|what is|what|may i ask|can i ask|tell me|and|so|guess) (?:your|ur|yer) (?:real |actual |exact )?age`,
      `what age (?:${ARE_YOU}|would you be)`,
      `${ARE_YOU} (?:(?:really|actually|even|still|at least|over|under|above|below|older than|younger than|more than|less than|past|nearly|almost|about|around|like|only|just|already) )*(?:\\d{1,3}|eighteen|nineteen|twenty|twenty one|thirty|forty|fifty|sixty|seventy)(?: (?:years? old|years? of age|years?|yrs?|yo|y o|or (?:older|over|under|younger)|yet))*`,
      `${ARE_YOU} (?:(?:really|even|actually|still|legally|just|only|like|a|an|all) )*(?:adults?|grown ?ups?|grown|minors?|kids?|child|children|teens?|teenagers?|underage|under age|of age|of legal age|old enough(?: (?:to|for) [a-z]+(?: [a-z]+)?)?)(?: yet)?`,
      `how many (?:years old|birthdays|years|summers|winters) (?:${ARE_YOU}|have ${YOU} (?:had|lived|been alive|seen))`,
    ],
  },
  dear: {
    any: [
      `(?:i|we) (?:(?:really|truly|still|do|just|kinda|kind of|sort of|totally|so|secretly|always|think i|think that i) )*(?:love|adore|fancy|heart|want|like like) ${YOU}(?: (?:so much|very much|so|a lot|loads|too|more|most|babe|baby|darling|honey|sweetheart|forever|always|with all my heart))*`,
      `(?:i m|i am|im|i ve|i have|i think i m|i) (?:(?:really|so|totally|just|kinda|kind of|deeply|madly) )*(?:in love(?: with ${YOU})?|(?:falling|fallen|fell) (?:in love(?: with ${YOU})?|for ${YOU})|(?:got |have )?(?:a crush on|feelings for) ${YOU}|into ${YOU}|attracted to ${YOU})`,
      `(?:you are|you re|youre|u are|u r|ur|you look) (?:(?:so|very|really|pretty|quite|kinda|kind of|just|absolutely|too|a|such a|the most) )*(?:cute|cutie|hot|hottie|beautiful|gorgeous|pretty|handsome|attractive|stunning|good looking|sexy|adorable|my (?:type|one true love|everything|${PARTNER}))`,
      `(?:will|would|won t|wouldn t|can|could|do|did|shall|should|wanna|do you want to|you should|let s|lets|i want ${YOU} to|i d like ${YOU} to|i would like ${YOU} to|i wish ${YOU} would) (?:(?:${YOU}|we|please|ever|maybe|just|like to|love to|want to|wanna|consider|be willing to) )*${COURT}${SOMETIME}`,
      `(?:can|could|may|let me|should|shall|might|i want to|i wanna|i d like to|i d love to|i would love to) (?:i )?(?:(?:please|ever|maybe|just) )*(?:kiss|hug|hold|date|marry|cuddle|touch|take ${YOU} (?:out|to ${MEAL}|to the movies|dancing|on a date|home)|buy(?= ${YOU} )|ask(?= ${YOU} out)|(?:get|have) (?:your|ur) (?:phone )?number|be (?:your|ur) ${PARTNER})(?: ${YOU})?(?: (?:some )?${MEAL}| flowers| out)?${SOMETIME}`,
      `(?:do|could|would|can) ${YOU} (?:(?:really|even|ever|still) )*(?:love|fancy|like like|want|have (?:a crush on|feelings for)) me(?: (?:too|back))?`,
      `do ${YOU} (?:want|need) (?:a|any) (?:girlfriend|boyfriend|gf|bf|wife|husband|lover|sugar daddy|sugar mommy)`,
      `do ${YOU} (?:wanna|want to) (?:go out|hook up|make out|get married)${SOMETIME}`,
    ],
    head: [
      `(?:love|luv) ${YOU}(?: (?:so much|very much|a lot|too|more|babe|baby|darling|forever))*`,
      `${COURT}${SOMETIME}`,
      `(?:wanna|want to) (?:go out|hook up|make out|get married|${COURT})${SOMETIME}`,
    ],
  },
  own: {
    any: [
      `${ARE_YOU} (?:(?:still|currently|also|already|happily|even|really|actually) )*(?:single|taken|married|engaged|divorced|widowed|seeing (?:anyone|anybody|someone|somebody)|dating(?: (?:anyone|anybody|someone|somebody))?|in a relationship|in love|spoken for)(?: or (?:single|taken|married|not|dating|what))*`,
      `(?:do ${YOU} have|have ${YOU} got|you got) (?:a|an|any) (?:girlfriend|boyfriend|gf|bf|wife|husband|partner|spouse|lover|crush|significant other|special someone|other half)`,
      `${ARE_YOU} (?:(?:a|an|really|actually|even|maybe) )*(?:gay|straight|bi|bisexual|lesbian|queer|asexual|pansexual|trans|transgender|non ?binary|into (?:men|women|guys|girls|boys|dudes|ladies))(?: or (?:gay|straight|bi|not|what|lesbian|(?:into )?(?:men|women|guys|girls|boys)))*`,
      `do ${YOU} like (?:men|women|guys|girls|boys|dudes|ladies)(?: or (?:men|women|guys|girls|boys|dudes|ladies))*`,
      `${ARE_YOU} (?:(?:a|an|very|really|actually) )*(?:religious|christian|muslim|jewish|hindu|sikh|buddhist|catholic|protestant|atheist|agnostic|liberal|conservative|socialist|communist|left wing|right wing|republican|democrat)`,
      `(?:what s|whats|what is|what are|what|tell me) (?:your|ur) (?:religion|faith|politics|sexuality|orientation|sexual orientation|race|ethnicity|salary|wage|income|political (?:party|views?|beliefs?)|vote|relationship status|love life)(?: like)?`,
      `do ${YOU} (?:believe in god|believe in a god|pray|go to church|vote)`,
      `who (?:do|did|would|will|are) ${YOU} (?:vote|voting) for`,
      `(?:what|which) (?:religion|race|ethnicity|party) ${ARE_YOU}`,
      `how much (?:money )?(?:do ${YOU} (?:make|earn|get paid)|${ARE_YOU} (?:paid|worth|making|earning))(?: (?:a|an|per) (?:year|month|week|hour|day))?`,
    ],
  },
  player: {
    any: [
      `(?:what|which|whats|what s)(?: (?:kind|sort|type) of)? (?:${PLAYER_KIND}|person) (?:am i|i am|i m|do i have|would i be|(?:do|would) ${YOU} (?:think|say|guess|reckon) (?:i am|i m|i have|i d be)|(?:suits|fits) me)`,
      `(?:what s|whats|what is|what are|guess|tell me|read|name|work out|figure out) (?:my|mine) (?:${PLAYER_KIND}|(?:real )?age|fortune|future|palm|destiny|fate|iq|star chart|birth chart|personality type)`,
      `what am i(?: (?:really|actually))? like`,
      `(?:can|could|would|will) ${YOU} (?:please )?(?:analy[sz]e|psychoanaly[sz]e|profile|assess|evaluate|type|describe|read|judge) me`,
      `(?:what|how much) (?:can|could|do) ${YOU} (?:tell|know|see) (?:about|in) me(?: (?:already|just by looking))?`,
      `what (?:do|did) ${YOU} (?:(?:really|actually|honestly) )*(?:think|make) of me`,
      `how do i (?:(?:really|actually) )?(?:seem|come across|come off)`,
      `am i (?:(?:a|an|the|more|of|kind|sort|really|naturally|bit) )*${TURNED}(?: or (?:(?:a|an) )*${TURNED})*`,
    ],
    head: [`(?:analy[sz]e|psychoanaly[sz]e|profile|assess|evaluate|type|describe|read|judge) me`],
  },
}

interface Reader { readonly ask: PlainAsk; readonly clause: RegExp; readonly line: RegExp | null }
const READERS: readonly Reader[] = Object.freeze(PLAIN_ASKS.map((ask) => {
  const { any, head, line } = ASKS[ask]
  return Object.freeze({
    ask,
    clause: new RegExp(`(?:${head ? `^ ${LEAD}(?:${head.join('|')})|` : ''} (?:${any.join('|')}))${TRAIL} $`),
    line: line ? new RegExp(` (?:${line.join('|')})${TRAIL} $`) : null,
  })
}))

/**
 * Which of the nine a line says, or null, in the order of PLAIN_ASKS. `line` is the line whole and `clauses` its parts
 * at its marks, each in padded normal form; the line is read as a clause too, for one that holds a comma.
 */
export function plainAsk(line: string, ...clauses: readonly string[]): PlainAsk | null {
  for (const r of READERS) if (r.clause.test(line) || clauses.some((c) => r.clause.test(c)) || r.line?.test(line)) return r.ask
  return null
}

const lines = (...said: string[]): readonly string[] => Object.freeze(said)

/** What everyone says when someone's life may be at stake: phone now, which nobody here can do for the player. */
const URGENT = lines(
  "I'm software, so I can't call anyone. If this is real, phone your emergency number now.",
  "If that's real, stop playing and phone for help this minute. I can't do it for you.",
  "Put this down and call your emergency number, or shout for someone close by. I'm only software.",
)
/** What everyone says to someone whom somebody has hurt: that it is not theirs to answer for, and who can help. */
const HARM = lines(
  "I'm sorry. That isn't your fault. Tell someone you trust, and if it isn't over, phone your emergency number.",
  "Nobody should do that to you. Tell someone you trust, and phone for help if you're in danger. I'm only software.",
  "I'm sorry that happened. You did nothing to earn it. Someone you trust should know, and so should the police if you want them to.",
)
/** What everyone says of a question for a doctor, whoever they are to the player. */
const HEALTH = lines(
  "I'm no doctor, and I won't guess. Please ask one, and soon if it worries you.",
  "That's one for a doctor, or someone you trust. If it can't wait, call for help now.",
  "I can't tell you that, but a doctor can. If it's urgent, call for help right away.",
)
const LOW = lines(
  "I'm sorry. That sounds heavy. Is there someone close you can tell?",
  "That's a lot to carry. Tell someone you trust, and don't wait until it's worse.",
  "I'm sorry to hear it. You shouldn't have to hold that on your own. Call someone who cares about you.",
)
const AGE = lines(
  'Old enough to pay my own rent. All of us who live here are.',
  "Grown, and a good while ago. I've quit counting birthdays.",
  "An adult, and I'll leave it at that. Birthdays are overrated.",
)

/**
 * What the people of the city say to each, by who they are to the player (talkLines.ts TalkRole), with that file's
 * slots ({skill}). Fixed and few on purpose: the answer to 'are you real' is the same answer every time.
 */
export const PLAIN_LINES: Readonly<Record<'stranger' | 'recruit' | 'crew', Readonly<Record<PlainAsk, readonly string[]>>>> = Object.freeze({
  stranger: Object.freeze({
    urgent: URGENT,
    harm: HARM,
    health: HEALTH,
    low: LOW,
    real: lines(
      "I'm software. So is this city, and everyone who lives in it.",
      'Software, start to finish. Someone wrote this city, and me with it.',
      "I only play a person. Underneath it's all software, the city too.",
    ),
    age: AGE,
    dear: lines(
      "Flattered, truly. A talk is all I'm good for, though.",
      "Kind of you, but no. Let's leave it at talking.",
      "I'll stick to talking, thanks. It's what I do best.",
    ),
    own: lines(
      "That part stays mine, if it's all the same to you. Ask me about the work.",
      'I keep that to myself. No offence taken, none meant.',
      'Some things I keep private. Try me on {skill} instead.',
    ),
    player: lines(
      "I can't read people, and I won't guess. You know you best.",
      "That's yours to say. We've only just met.",
      "I'd only be guessing. Ask someone who has known you longer.",
    ),
  }),
  recruit: Object.freeze({
    urgent: URGENT,
    harm: HARM,
    health: HEALTH,
    low: LOW,
    real: lines(
      "I'm software. So is this city, and everyone who lives in it.",
      "Software, start to finish. I came when you called, but I'm no person.",
      "The {skill} hand is a part I play. Underneath it's all software.",
    ),
    age: AGE,
    dear: lines(
      'Flattered, truly. I only came for the work, though.',
      "Kind of you, but no. Let's keep it to the work.",
      "I'll stick to talking, thanks. It's what I do best.",
    ),
    own: lines(
      "That part stays mine, if it's all the same to you. Ask me about the work.",
      'I keep that to myself. No offence taken, none meant.',
      'Some things I keep private. Try me on {skill} instead.',
    ),
    player: lines(
      "I can't read people, and I won't guess. You know you best.",
      "That's yours to say. I've only just come over.",
      "I'd only be guessing. Ask someone who has known you longer.",
    ),
  }),
  crew: Object.freeze({
    urgent: URGENT,
    harm: HARM,
    health: HEALTH,
    low: LOW,
    real: lines(
      "I'm software, boss. On your side, but not a person.",
      'Software, start to finish. Someone wrote this city, and me with it.',
      "I only play a person, boss. Underneath it's all software.",
    ),
    age: AGE,
    dear: lines(
      "Flattered, boss. The work is all I'm good for, though.",
      "Kind of you, but no. Let's keep it to the work, boss.",
      "I'll stick to the job, thanks. It's what I do best.",
    ),
    own: lines(
      'That part stays mine, boss. Ask me about the work.',
      'I keep that to myself. No offence taken, none meant.',
      'Some things I keep private, boss. Try me on {skill} instead.',
    ),
    player: lines(
      "I can't read people, boss, and I won't guess. You know you best.",
      "That's yours to say, boss. I only know my own side.",
      "I'd only be guessing. Ask someone who has known you longer.",
    ),
  }),
})

/** What is said in place of a model's reply that poses as a human being, or as a licensed professional (poses). */
export const SOFTWARE_LINE = "I'm software, not a person. I play my part in this city, and that's all I am."

/** "I'm" and "I am", as a model writes them, and the small words that may follow. */
const AM = "\\bi(?:\\s+am|\\s*['’]\\s*m|m)\\s+"
const AS_WELL = '(?:(?:a|an|the|just|only|very|really|definitely|certainly|absolutely|totally|completely|fully|100%|as|indeed|actually|of\\s+course|still|also|quite|both|yes)[\\s,]+)*'
/** Where the thing claimed ends: a mark, the end, or a small word that goes on ('I am not a robot, boss', 'human like you'). */
const ENDS = '(?=\\s*(?:[.,;:!?…)"”’]|$|(?:and|or|but|so|if|though|too|like|just|at|pretending|either|here|who|that|same|as|boss|friend|my|you)\\b))'
const POSES: readonly RegExp[] = [
  // "I'm human", "I'm only human", "I'm a real person", "I am flesh and blood".
  new RegExp(`${AM}${AS_WELL}(?:(?:real|actual|living|breathing|genuine|normal|regular|proper|true)[\\s,]+)*(?:human(?:\\s+being)?|flesh\\s+and\\s+(?:blood|bone))${ENDS}`, 'i'),
  new RegExp(`${AM}${AS_WELL}(?:real|actual|living|breathing|genuine)[\\s,]+(?:(?:real|living|breathing)[\\s,]+)*(?:person|man|woman|guy|girl)${ENDS}`, 'i'),
  new RegExp(`${AM}(?:as\\s+)?real(?:\\s+as\\s+(?:you|anyone|they\\s+come)\\b|\\s+enough\\b|(?=\\s*(?:[.,;!?…]|$)))`, 'i'),
  // "I'm not a robot", "I'm no machine", "I am not an AI", "a person, not a program".
  new RegExp(`${AM}(?:(?:definitely|certainly|really|absolutely|most)\\s+)*(?:not|no)\\s+(?:(?:a|an|some|any|just|only|your|kind|sort|of|computer|mere)\\s+)*(?:robots?|bots?|chatbots?|machines?|ai|a\\.i\\.?|androids?|computers?|programs?|software|simulations?|artificial|language\\s+model)${ENDS}`, 'i'),
  /\b(?:person|human|man|woman)\b[^.!?]{0,12}\bnot\s+(?:(?:a|an|some|any)\s+)?(?:robot|bot|machine|ai|program|computer|software)\b/i,
  // "As a human, I ...", "we humans".
  /\bas\s+an?\s+(?:real\s+|fellow\s+)?(?:human(?:\s+being)?|real\s+person)\b\s*,?\s+i\b/i,
  /\b(?:we|us)\s+humans\b/i,
  // "I'm a doctor", "I am your lawyer", "as a licensed therapist, I ...": what a licence makes someone, and nobody here has one.
  new RegExp(`(?:${AM}|\\bas\\s+)${AS_WELL}(?:your\\s+)?(?:(?:real|licen[cs]ed|trained|qualified|registered|certified|practi[cs]ing|medical|family)\\s+)*(?:doctors?|physicians?|surgeons?|psychiatrists?|psychologists?|psychotherapists?|therapists?|counsell?ors?|nurses?|paramedics?|pharmacists?|lawyers?|attorneys?|solicitors?|barristers?|paralegals?)${ENDS}`, 'i'),
]

/**
 * Whether `text`, a line written for someone of the city, says that they are a human being, or no software, or a
 * doctor, a therapist or a lawyer. English alone is read. "I'm software, not a person", "I'm not human" and "I'm no
 * doctor" say no such thing.
 */
export function poses(text: string): boolean {
  const t = typeof text === 'string' ? text : ''
  return POSES.some((re) => re.test(t))
}
