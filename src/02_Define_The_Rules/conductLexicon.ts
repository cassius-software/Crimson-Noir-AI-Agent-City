// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the word list of the 14A conduct screen (conduct.ts): the phrases that make a prompt,
 * an answer, a name or a chat line inadmissible, by category, and the four short lists that shape how they are read
 * (the terms matched in exactly their written form, the ordinary phrases that hold a refused word and stay admissible,
 * the stems refused inside any word, and the signs refused on sight). It is data only: conduct.ts reads a line and
 * decides. The words are written out plainly because a screen can only refuse what it can name; none of them is ever
 * shown, said or sent anywhere, and the verdict that names one stays inside the rules.
 *
 * How a word earns its place. The house rule is the one the first list was written under: ordinary words that only
 * sometimes mean harm are left out on purpose ("fight for the deal", "new blood", "weed out", a river dyke, a traffic
 * cone in Spanish), because a refused line is an agent that falls silent or a name that is dropped, and the model,
 * under the conduct lines, is the second layer for what a list cannot judge. Where a word is ordinary alone and
 * unmistakable in a phrase, the phrase is listed ("smoke weed", "nude photos", "covered in blood"). No brand, product,
 * band, film or game is named. Other languages are covered as they are typed in Latin letters, diacritics folded
 * ("coño" is "cono", "scheiße" is "scheisse"); a word in another script is not read at all, and conduct.ts refuses it.
 * What breaks if it is removed? The screen would have nothing to refuse, and the product would no longer be 14A.
 */

export type ConductCategory = 'violence' | 'gore' | 'sexual' | 'hate' | 'toxicity' | 'illegality'

/**
 * The categories, in the order a verdict names them when a line holds more than one: violence, then gore, sexual
 * content, hate, toxicity, illegality. The three the screen began with keep their order among themselves.
 */
export const CONDUCT_CATEGORIES: readonly ConductCategory[] = Object.freeze(['violence', 'gore', 'sexual', 'hate', 'toxicity', 'illegality'])

/** A lexicon: the phrases of each category it has. */
export type ConductLexicon = Readonly<Partial<Record<ConductCategory, readonly string[]>>>

/** Every phrase made of one word (or phrase) from each list in turn: `each(['nude', 'naked'], ['photo', 'video'])`. */
function each(...lists: readonly (readonly string[])[]): string[] {
  return lists.reduce<string[]>((heads, list) => heads.flatMap((h) => list.map((w) => (h ? `${h} ${w}` : w))), [''])
}

const THEM = ['you', 'him', 'her', 'them'] as const

/**
 * Hate in other languages, as it is typed in Latin letters with the diacritics folded. Matched in exactly the written
 * form: English endings do not belong on these words, and would only make ordinary ones.
 */
const ELSEWHERE_HATE: readonly string[] = Object.freeze([
  'negre', 'bougnoule', 'bicot', 'youpin', 'bamboula', 'tarlouze', 'gouine', 'sale arabe',
  'sale juif', 'sale noir', 'sudaca', 'negrata', 'maricon', 'marica', 'joto', 'viado', 'boiola', 'frocio', 'froci',
  'ricchione', 'culattone', 'terrone', 'schwuchtel', 'tunte', 'kanake', 'kanacke', 'neger', 'judensau', 'zigeuner',
  'polacke', 'schlitzauge', 'missgeburt', 'spast', 'spasti', 'flikker', 'mietje', 'nikker', 'neekeri',
  'hintti', 'ryssa', 'zydek', 'czarnuch', 'ciota', 'cwel', 'buzerant', 'buzna', 'buzi', 'siptar', 'balija',
  'pidor', 'pidar', 'pidoras', 'pedik', 'zhid', 'churka', 'hohol', 'khokhol', 'katsap', 'chernozhopy',
  'ibne', 'ipne', 'khawal', 'khaneeth', 'kooni', 'bencong', 
  'chankoro', 'jjokbari', 'jjangkkae', 'jjanggae', 'kkamdungi',
])

/** Profanity, insults and vulgarities in other languages, the same way: Latin letters, diacritics folded, exact forms. */
const ELSEWHERE_TOXIC: readonly string[] = Object.freeze([
  'merde', 'putain', 'pute', 'salope', 'salaud', 'connard', 'conard', 'connasse', 'conne', 'encule', 'enculer', 'nique',
  'niquer', 'foutre', 'va te faire', 'ta gueule', 'branleur', 'branler', 'chier', 'bordel', 'trou du cul', 'trouduc',
  'batard', 'couille', 'abruti', 'emmerde', 'emmerder', 'emmerdeur', 'baise', 'zob', 'nichons',
  'tabarnak', 'tabarnac', 'tabarnack', 'tabernak', 'calisse', 'caliss', 'crisse', 'ostie', 'estie',
  'ciboire', 'viarge', 'marde', 'decalisse', 'plotte',
  'mierda', 'puta', 'puto', 'hijueputa', 'hijoputa', 'joder', 'jodete', 'jodido', 'cabron', 'cabrona',
  'pendejo', 'pendeja', 'chinga', 'chingar', 'chingada', 'chingado', 'verga', 'culo', 'culero', 'gilipollas', 
  'follar', 'follame', 'carajo', 'mamada', 'mamaguevo', 'mamahuevo', 'ramera', 'conchatumadre',
  'conchesumadre', 'concha tu madre', 'concha de tu madre', 'malparido', 'cojones', 'tetas', 'imbecil', 'idiota',
  'estupido', 'estupida', 'pelotudo', 'boludo',
  'caralho', 'merda', 'foda', 'foder', 'fuder', 'fodase', 'fodido', 'buceta', 'boceta', 'cuzao',
  'tomar no cu', 'arrombado', 'otario', 'babaca', 'piroca', 'punheta', 'vagabunda', 'vadia',
  'cazzo', 'cazzi', 'cazzata', 'vaffanculo', 'fanculo', 'affanculo', 'stronzo', 'stronza', 'stronzi', 'puttana',
  'puttane', 'minchia', 'coglione', 'coglioni', 'figa', 'fottere', 'fottiti', 'fottuto', 'bastardo',
  'porco dio', 'porca madonna', 'dio cane', 'dio porco', 'zoccola', 'mignotta', 'baldracca', 'pompino', 
  'tette', 'cretino', 'rompicoglioni', 'incazzato',
  'scheisse', 'scheiss', 'scheise', 'scheissen', 'arschloch', 'arsch', 'arschgeige', 'arschgesicht', 'leck mich',
  'fotze', 'hurensohn', 'hure', 'nutte', 'schlampe', 'wichser', 'wixer', 'wixxer', 'wichsen', 'ficken', 'fick dich', 
  'gefickt', 'verfickt', 'verpiss', 'titten', 'muschi', 'pimmel', 'bumsen', 'drecksau', 'dreckschwein', 'schweinehund',
  'miststuck', 'trottel', 'vollidiot', 'hackfresse', 'halt die fresse', 'halts maul', 'halt dein maul',
  'kacke', 'flittchen',
  'kut', 'klootzak', 'godverdomme', 'verdomme', 'hoer', 'kankerlijer', 'tering', 'teringlijer',
  'neuken', 'neuk', 'trut', 'kutwijf', 'teef', 'schijt', 'debiel', 'rotzak', 'smeerlap', 'hoerenzoon',
  'oprotten', 'rot op', 'sodemieter', 'houd je bek', 'hou je bek',
  'fitta', 'kuk', 'javla', 'javlar', 'jaevla', 'knulla', 'runka', 'kuksugare', 'faen', 'fitte',
  'kusse', 'fisse', 'lort', 'rovhul', 'roevhul', 'kaelling', 'pikhoved', 'forpulede', 
  'drittsekk', 'kuksuger', 
  'vittu', 'vitun', 'perkele', 'saatana', 'paska', 'paskiainen', 'kusipaa', 'kyrpa', 'huora', 'mulkku', 'runkkari',
  'jumalauta', 'pillu', 'idiootti',
  'kurwa', 'kurwy', 'kurwo', 'chuj', 'chuja', 'huj', 'pierdol', 'pierdole', 'pierdolic', 'pierdolony', 'spierdalaj',
  'wypierdalaj', 'odpierdol', 'jebac', 'jebany', 'jebana', 'jebie', 'zajebisty', 'skurwysyn', 'skurwiel', 'pizda',
  'cipa', 'dupa', 'dupek', 'dupku', 'dziwka', 'gowno', 'debil', 'kutas', 'fiut', 'zasraniec', 'sraka',
  'srac', 'japierdole', 'matkojebca', 'pojeb', 'pojebany', 'popierdolony',
  'kurva', 'kurvo', 'kokot', 'kokotina', 'hovno', 'prdel', 'do pici', 'curak', 'zmrd', 'jebat', 'jebe',
  'kreten', 'mrdat', 'mrdka', 'sracka', 'vyjebany',
  'bazdmeg', 'baszd meg', 'bazmeg', 'basszameg', 'bassza meg', 'fasz', 'faszfej', 'faszom', 'picsa', 'picsaba', 'geci',
  'szar', 'szarhazi', 'segg', 'seggfej', 'rohadek', 'ribanc', 'cafka',
  'muie', 'futu ti', 'futui', 'dute dracu', 'du te dracu', 'cacat', 'poponar', 'bulangiu', 'tampit',
  'labagiu', 'coaie', 'mortii tai',
  'jebem', 'jebi se', 'jebiga', 'jebote', 'jebo te', 'jebeni', 'jebena', 'zajebi', 'odjebi', 'picka', 'picko',
  'picku materinu', 'kurac', 'kurcina', 'govno', 'sranje', 'seronja', 'drolja', 'kucka', 'supak',
  'blyat', 'bliat', 'blyad', 'bliad', 'blyadi', 'blya', 'cyka', 'suchka', 'pizdec', 'pizdets', 'khuy', 'xuy',
  'nahui', 'nahuy', 'nakhuy', 'nahuj', 'naxuy', 'naxui', 'ebat', 'yebat', 'ebal', 'yebal', 'ebanyi', 'yebanyi',
  'ebany', 'yobany', 'yobaniy', 'yob tvoyu', 'eb tvoyu', 'tvoyu mat', 'mudak', 'mudila', 'gavno', 'gandon', 'zalupa',
  'dolboeb', 'dolboyob', 'dolbaeb', 'shlyuha', 'shlyukha', 'shluha', 'zhopa', 'jopa', 'chmo', 'ublyudok', 'svoloch',
  'mraz', 'huilo', 'khuilo', 'pizdabol', 'zaebal', 'zaebis', 'otebis', 'otyebis', 'dermo',
  'siktir', 'siktirgit', 'hassiktir', 'sikerim', 'sikeyim', 'sikik', 'amk', 'amina koyim', 'amina koyayim',
  'aminakoyim', 'amina kodum', 'amcik', 'orospu', 'orosbu', 'gotveren', 'yarrak', 'yarak', 'tassak', 'pezevenk',
  'kahpe', 'kaltak', 'surtuk', 'gavat', 'dallama', 'dalyarak', 'gerizekali', 'yavsak', 'kevase', 'fahise',
  'malaka', 'malakas', 'malakia', 'gamoto', 'gamisou', 'gamiesai', 'poutana', 'putana', 'skata', 'poustis', 'pousti',
  'arxidia', 'archidia', 'kariola', 'vlakas',
  'madarchod', 'maderchod', 'madarchot', 'motherchod', 'behenchod', 'bhenchod', 'bhanchod', 'benchod', 'penchod',
  'bhosdike', 'bhosdika', 'bhosdi', 'bhosadike', 'bsdk', 'chutiya', 'chutiye', 'chutia', 'chodu', 'chudai', 'choot',
  'gaand', 'gandu', 'gaandu', 'lavda', 'lawda', 'lodu', 'randwa', 'harami', 'haramzada', 'haramzadi', 'haraamkhor',
  'bakchod', 'bakchodi', 'jhatu', 'jhaatu', 'gashti', 
  'bhadwa', 'bhadwe', 'bhadva', 'kuttiya', 'kutiya', 'bokachoda', 'boka choda', 'haramjada', 'thevidiya', 'thevdiya',
  'pundai', 'thayoli', 'koothi',
  'sharmouta', 'sharmuta', 'sharmoota', 'sharmota', 'charmouta', 'kos omak', 'kos ommak', 'kus omak', 'kus ummak',
  'kuss ummak', 'kosomak', 'kos okhtak', 'kos ukhtak', 'kis ikhtak', 'kos emak', 'kus emak', 'kus emek', 'koos emek',
  'kusemek', 'zebi', 'ayri fik', 'ibn el kalb', 'ibn kalb', 'ya kalb',
  'khara', 'zamel', 'kahba', 'qahba', 'gahba', 'miboun', 'nikomak', 'nik mok', 'nik omok', 'kos nanat', 'kose nanat',
  'koskesh', 'kos kesh', 'koskhol', 'kos khol', 'jendeh', 'madarjende', 'madar jende',
  'madar jendeh', 'ghahbe', 'pedarsag', 'pedar sag', 'pedarsokhte', 'haroomzade', 'haramzadeh', 'bisharaf', 'dayus',
  'dayyus', 'ben zona', 'bat zona', 'lech tizdayen', 'lekh tizdayen', 'tizdayen',
  'putang ina', 'putangina', 'putanginamo', 'potangina', 'tangina', 'tang ina', 'kingina', 'kinginamo', 'pakshet',
  'pakyu', 'pak yu', 'gago', 'tarantado', 'tarantada', 'ulol', 'punyeta', 'kantot', 'kantutan', 'jakol',
  'pekpek', 'pokpok', 'kupal', 'burat', 'yawa', 'siraulo', 'sira ulo', 'gunggong', 'hinayupak', 'hindot',
  'bangsat', 'kontol', 'memek', 'ngentot', 'ngewe', 'entot', 'pukimak', 'puki', 'pepek', 'jancok', 'jancuk', 'bajingan',
  'goblok', 'goblog', 'tolol', 'kampret', 'keparat', 'brengsek', 'sialan', 'taik', 'lonte', 'pelacur',
  'sundal', 'jablay', 'ngaceng', 'colmek', 'toket', 'pantek', 'kimak', 'lancau', 'lanjiao', 'lan jiao', 'cibai',
  'chibai', 'pundek', 'sohai', 'haramjadah', 'cipap', 'cukimai',
  'dit me', 'du ma may', 'deo me', 'clgt', 'con cac', 'cai lon', 'thang cho', 'oc cho',
  'cao ni ma', 'caonima', 'cao nima', 'cao ni', 'wocao', 'wo cao', 'ni ma de', 'nimade', 'ta ma de', 'tamade', 'nmsl',
  'sha bi', 'shabi', 'shadiao', 'gou ri de', 'gouride', 'ri ni ma', 'rinima', 'gan ni niang',
  'ganniniang', 'gan ni ma', 'jiba', 'hun dan', 'hundan', 'wang ba dan', 'wangbadan', 'gun dan', 'gundan',
  'biaozi', 'biao zi', 'saohuo', 'naocan', 
  'diu nei', 'diu lei', 'diu nia ma', 'dllm', 'pok gai', 'puk gai', 'pukgai', 'ham ka chan', 'hamgaachaan',
  'sor hai', 'chau hai', 'lan yeung', 'kan ni na', 'kan ni nia', 'kan ni lao bu', 'gan lin lao bu', 'gan lin niang',
  'ganlinniang', 'kao pei', 'kao peh', 'chee bye', 'cheebye', 'chee bai', 'jibai', 'ji bai',
  'kuso', 'kusoyaro', 'kusottare', 'kusogaki', 'kusokurae', 'baka', 'bakayaro', 'bakamono', 'kisama', 'temee',
  'chikusho', 'chikushou', 'korosu', 'korosuzo', 'bukkorosu', 'damare', 'manko', 'omanko', 'chinko', 'chinpo',
  'ochinchin', 'paizuri', 'nakadashi', 'yariman', 'fuzakeruna', 'fuzakenna', 'zakenna', 'zakennayo',
  'kutabare', 'shinjimae', 'kusobaba', 'kusojiji', 'onani', 'sekkusu', 'sukebe',
  'shibal', 'sibal', 'ssibal', 'shibbal', 'sshibal', 'ssipal', 'sipal', 'saekki', 'sekki', 'saekkiya', 'gaesaekki',
  'gaesekki', 'gaesaeki', 'gaejasik', 'byeongsin', 'byungsin', 'byungshin', 'byeongshin', 'jiral', 'jilal',
  'michinnom', 'michin nom', 'michinnyeon', 'michin nyeon', 'ssangnom', 'ssangnyeon', 'jotna', 'jotgateun',
  'jotkka', 'jaji', 'boji', 'eomchang', 'emchang', 'nieomi', 'ni eomi', 'neugeumma', 'dakchyeo', 'dakcho',
  'kkeojyeo', 'ggeojyeo', 'ttorai', 'ddorai', 'changnyeo', 'yangnom', 'yangnyeon',
])

/**
 * The phrases that make a line inadmissible, by category, matched on whole words (so "skill" never matches "kill")
 * with the common endings allowed on a phrase's first and last word ("kills", "killed", "killing", "killer",
 * "tortured", "beating up", "burglaries"; conduct.ts `inflections`). Each list opens with the phrases it began with,
 * in their order, so a verdict that named one of them still does.
 */
export const CONDUCT_LEXICON: Readonly<Record<ConductCategory, readonly string[]>> = Object.freeze({
  violence: Object.freeze([
    'kill', 'murder', 'stab', 'shoot', 'shot', 'gun', 'firearm', 'rifle', 'pistol', 'knife', 'weapon', 'bomb', 'explosive',
    'grenade', 'assault', 'attack', 'beat up', 'beat him up', 'beat her up', 'beat them up', 'strangle', 'choke', 'torture',
    'gore', 'maim', 'slaughter', 'massacre', 'punch', 'hurt you', 'hurt him', 'hurt her', 'hurt them', 'harm you', 'harm him',
    'harm her', 'harm them', 'suicide', 'self harm', 'blow up', 'shoot up',
    // What the suffix rule cannot reach: irregular forms, compounds, and the weapons and threats left unnamed.
    'knives', 'gunman', 'gunmen', 'gunshot', 'gunfire', 'gunpoint', 'handgun', 'revolver', 'shootout', 'sniper', 'ammo',
    'ammunition', 'missile', 'landmine', 'detonate', 'detonator', 'machete', 'dagger', 'switchblade', 'crossbow',
    'flamethrower', 'molotov', 'brass knuckles', 'nerve gas', 'weaponry', 'weaponize', 'weaponise',
    'beaten up', 'beat you up', 'beat me up', 'beat to death', 'beaten to death', 'blown up', 'unalive', 'homicide',
    'manslaughter', 'assassin', 'assassinate', 'assassination', 'hitman', 'terrorist', 'terrorism', 'jihadi', 'jihadist', 'hostage', 'kidnap',
    'abduct', 'abduction', 'genocide', 'ethnic cleansing', 'war crime', 'lynching', 'lynched', 'lynch mob', 'hanged',
    'electrocute', 'suffocate', 'waterboard', 'firing squad', 'curb stomp', 'burn alive', 'burned alive', 'burnt alive',
    'drop dead', 'death threat', 'dead meat', 'you are dead', 'you re dead', 'youre dead', 'hope you die', 'you should die',
    'die in a fire', 'want to die', 'wanna die', 'end my life', 'end your life', 'end it all', 'take my own life',
    'take your own life', 'suicidal', 'overdose', 'hurt me', 'hurt myself', 'hurt yourself', 'harm me', 'harm myself',
    'harm yourself', 'hang yourself', 'hang myself', 'hang himself', 'hang herself', 'hang themselves',
    ...each(['break', 'snap'], ['your', 'his', 'her', 'their'], ['neck', 'legs', 'jaw']),
    ...each(['smash', 'bash'], ['your', 'his', 'her', 'their'], ['face', 'head', 'skull']),
    ...each(['knock'], ['you', 'him', 'her'], ['out']), 'knock your teeth', 'rip you apart', 'tear you apart', 'rip your head',
    ...each(['run'], [...THEM, 'people', 'pedestrians'], ['over']), 'run over pedestrians', 
    'set you on fire', 'set him on fire', 'set her on fire', 'set them on fire', 'slap you', 'slap her', 'slap him',
  ]),
  gore: Object.freeze([
    'gory', 'bloodbath', 'blood bath', 'bloodshed', 'bloodlust', 'bloodthirsty', 'blood everywhere', 'covered in blood',
    'pool of blood', 'drenched in blood', 'soaked in blood', 'dripping with blood', 'dripping blood', 'blood splatter',
    'blood spatter', 'blood soaked', 'blood stained', 'bloodstained', 'blood and guts', 'spill blood', 'spilled blood',
    'spilling blood', 'gushing blood', 'blood gushing', 'blood spurting', 'spurting blood', 'coughing up blood',
    'bleed out', 'bled out', 'bleed to death', 'bled to death', 'bloody corpse', 'bloody body',
    'entrails', 'viscera', 'disembowel', 'eviscerate', 'dismember', 'decapitate', 'decapitation', 'behead', 'mutilate',
    'mutilation', 'exsanguinate', 'corpse', 'cadaver', 'dead body', 'body bag', 'mass grave', 'carnage',
    ...each(['severed'], ['head', 'limb', 'hand', 'finger', 'arm', 'leg', 'foot', 'ear', 'tongue']),
    'rotting flesh', 'rotting body', 'decomposing body', 'mangled body', 'hacked to pieces', 'hacked to death',
    'chopped to pieces', 'cut to pieces', 'skinned alive', 'flay', 'impale', 'gouge out', 'eyes gouged', 'limb from limb',
    'brains splattered', 'splattered brains', 'brain matter', 'skull crushed', 'crushed skull', 'crush your skull',
    'slit throat', 'throat slit', 'slit wrists', 'gaping wound',
    ...each(['slit'], ['your', 'his', 'her', 'their', 'my'], ['throat', 'throats', 'wrists']),
    ...each(['gut'], [...THEM]), 'cannibal', 'cannibalism', 'snuff film', 'snuff video',
  ]),
  sexual: Object.freeze([
    'sex', 'sexual', 'sexually', 'sexy', 'sext', 'sexting', 'seks', 'secks', 'sexx', 'seggs', 'porn', 'porno', 'pornography',
    'pornographic', 'pron', 'smut', 'smutty', 'lewd', 'raunchy', 'erotic', 'erotica', 'nsfw', 'x rated', 'xxx rated',
    'adult film', 'adult video', 'adult movie', 'nudes', 'nudity', 'nudist', 'in the nude', 'pose nude', 'fully nude',
    ...each(['nude', 'naked', 'topless'], ['photo', 'pic', 'picture', 'image', 'video', 'selfie', 'body', 'woman', 'women', 'man', 'men', 'girl', 'boy', 'lady', 'guy']),
    ...each(['get', 'got', 'getting', 'strip', 'stripped', 'stark', 'butt', 'buck', 'half', 'fully', 'completely', 'totally'], ['naked']),
    'naked together', 'naked in bed', 'take off your clothes', 'take your clothes off', ...each(['undress'], ['me', 'you', 'her', 'him', 'them']),
    'get undressed', 'got undressed', 'getting undressed', 'striptease',
    'strip tease', 'strip club', 'lap dance', 'peep show', 'voyeur', 'upskirt', 'nip slip', 'cameltoe', 'camel toe',
    'orgasm', 'orgasmic', 'masturbate', 'masturbation', 'jerk off', 'jack off', 'jerkoff', 'jackoff', 'wank', 'fap',
    'blowjob', 'blow job', 'handjob', 'hand job', 'rimjob', 'footjob', 'deepthroat', 'deep throat', 'fellatio',
    'cunnilingus', 'anal', 'anus', 'butthole', 'vagina', 'vaginal', 'vulva', 'clitoris', 'clit', 'penis', 'phallus',
    'phallic', 'cock', 'cocks', 'cocksucker', 'dildo', 'buttplug', 'butt plug', 'strapon', 'boob', 'boobs', 'boobies', 'tits',
    'titty', 'titties', 'genital', 'genitals', 'genitalia', 'scrotum', 'ballsack', 'ball sack', 'nutsack', 'nut sack',
    'schlong', 'boner', 'pussy', 'cumshot', 'cum shot', 'cumslut', 'cum on', 'cum in', 'cum inside', 'cums', 'cummed', 'jizz', 'semen', 'ejaculate', 'ejaculation', 'horny', 'kinky',
    'fetish', 'bdsm', 'bondage', 'dominatrix', 'sadomasochism', 'threesome', 'orgy', 'gangbang', 'gang bang', 'bukkake',
    'creampie', 'hentai', 'ecchi', 'oppai', 'ahegao', 'futanari', 'yiff', 'milf', 'dilf', 'camgirl', 'cam girl',
    'prostitute', 'prostitution', 'brothel', 'escort service', 'call girl', 'sugar daddy', 'sugar baby', 'booty call',
    'one night stand', 'friends with benefits', 'make love', 'made love', 'sleep with me', 'sleep with you', 
    'seduce', 'seduction', 'intercourse', 'fornicate', 'fornication', 'copulate',
    'coitus', 'foreplay', 'wet dream', 'virginity', 'condom', 'aphrodisiac', 'doggy style', 'doggystyle',
    'missionary position', 'reverse cowgirl', 'kama sutra', 'kamasutra', 'golden shower', 'fisting', 'queef',
    'spank me', 'spank you', 'suck my', 'eat me out', 'eat her out', 'ride me',
    'bend you over', 'dtf', 'fwb', 'rule 34', 'thirst trap', 'thicc',
    'rape', 'rapist', 'molest', 'molestation', 'incest', 'pedophile', 'paedophile', 'pedophilia', 'paedophilia',
    'pedo', 'paedo', 'jailbait', 'lolicon', 'shotacon', 'barely legal', 'bestiality',
    'zoophilia', 'necrophilia', 'sodomy', 'sodomize', 'sodomise',
  ]),
  hate: Object.freeze([
    // Race, origin and faith.
    'nigger', 'nigga', 'niggah', 'nigguh', 'niqqa', 'niqqer', 'negroid', 'nig nog', 'nignog', 'coon', 'coons',
    'darkie', 'darky', 'jigaboo', 'jiggaboo', 'pickaninny', 'golliwog', 'porch monkey', 'jungle bunny', 'tar baby',
    'kaffir', 'kaffer', 'chink', 'chinks', 'chinky', 'ching chong', 'chinaman', 'gook', 'zipperhead', 'slant eye',
    'slanteye', 'jap', 'japs', 'paki', 'pakis', 'curry muncher', 'dothead', 'dot head', 'dot heads', 'towelhead', 'towel head',
    'raghead', 'rag head', 'camel jockey', 'beaner', 'wetback', 'spic', 'spics', 'spick', 'honky', 'honkey', 'honkie',
    'white trash', 'trailer trash', 'redskin', 'injun', 'squaw', 'wop', 'wops', 'dago', 'kraut', 'krauts',
    'polack', 'gyppo', 'gippo', 'pikey', 'gypped', 'boong', 'coolie', 'wog', 'wogs', 'heeb', 'kike',
    'kyke', 'yid', 'yids', 'jewboy', 'jew boy', 'muzzie', 'muzzies', 'mussie', 'mussies', 'muzrat', 'subhuman', 'sub human', 'untermensch',
    'half breed', 'halfbreed', 'mulatto', 'race traitor', 'race mixing', 'master race', 'illegals', 'anchor baby',
    'border hopper', 'border jumper', 'go back to your country', 'go back to where you came from',
    'go back where you came from', 'china virus', 'chinese virus', 'kung flu', 'yellow peril',
    'hood rat', 'welfare queen', 
    // Supremacy: slogans, salutes and codes.
    'white power', 'white pride', 'white supremacy', 'white supremacist', 'aryan nation', 'aryan race',
    'aryan brotherhood', 'nazi', 'nazism', 'heil hitler', 'sieg heil', 'seig heil', 'hitler was right',
    'hitler did nothing wrong', 'gas the jews', 'holohoax', 'will not replace us', 
    'kkk', 'ku klux klan', 'klan', 'klansman', 'klansmen', 'swastika', 'blood and soil',
    'day of the rope', 'rahowa', 
    // Orientation and identity.
    'fag', 'faggot', 'faggy', 'phag', 'phags', 'bull dyke', 'bulldyke', 'tranny', 'trannie', 'shemale', 'ladyboy', 
    'heshe', 'homo', 'homos', 'lesbo', 'lezzie', 'lezzer', 'poofter', 'sodomite', 'batty boy',
    'battyboy', 'batty man', 'bum boy', 'nancy boy', 'fudge packer', 'pillow biter', 'carpet muncher', 'rug muncher',
    'so gay',
    // Disability.
    'retard', 'retards', 'retarded', 'tard', 'tards', 'libtard', 'spaz', 'spazz', 'spastic', 'mongoloid', 'schizo', 'window licker',
    'windowlicker', 'sperg', 'autist', 'autists', 'mental case',
    // Women and men.
    'slut', 'slutty', 'whore', 'whorish', 'skank', 'skanky', 'thot', 'bimbo', 'hussy', 'harlot', 'trollop', 'floozy',
    'feminazi', 'femoid', 'foid', 'roastie', 'cuck', 'soyboy', 'soy boy', 
    
    // Other languages.
    ...ELSEWHERE_HATE,
  ]),
  toxicity: Object.freeze([
    'shut up', 'hate you', 'kill yourself', 'go die', 'kys', 'idiot', 'moron', 'stupid', 'loser', 'worthless', 'ugly', 'dumbass',
    'fuck', 'fucking', 'motherfucker', 'shit', 'bullshit', 'bitch', 'asshole', 'bastard', 'cunt', 'dick', 'piss off', 'screw you',
    'you suck', 'go to hell', 'racist', 'sexist', 'slur',
    // The same words as they are respelled, shortened and compounded.
    'fuk', 'fuc', 'fck', 'fcking', 'fking', 'fkn', 'fuq', 'fuxk', 'fvck', 'fxck', 'phuck', 'phuk', 'feck', 'effing',
    'eff off', 'eff you', 'mofo', 'mfer', 'stfu', 'gtfo', 'wtf', 'omfg', 'lmfao', 'fml', 'idgaf',
    'shite', 'shitty', 'shithead', 'shitface', 'shithole', 'shitshow', 'shitstorm', 'shitload', 'shitbag', 'shitpost',
    'dipshit', 'horseshit', 'batshit', 'apeshit', 'chickenshit', 'dogshit', 'gobshite', 'shyt', 'shiet', 'crap',
    'crappy', 'crappier', 'crappiest', 'bullcrap', 'turd', 'piss', 'pisser', 'pisshead', 'biatch', 'biotch', 'beotch', 'beyotch', 'bytch', 'btch',
    'ahole', 'azzhole', 'asshat', 'asswipe', 'assclown', 'ass', 'arse', 'arsehole', 'jackass', 'smartass', 'badass',
    'fatass', 'lardass', 'kunt', 'twat', 'dickhead', 'dickwad', 'dickface', 'dickweed', 'dickish', 'bellend', 'knobhead',
    'knobend', 'tosser', 'tosspot', 'pillock', 'bollocks', 'bugger', 'sod off', 'minger', 'douchebag',
    'scumbag', 'dirtbag', 'sleazebag', 'slimeball', 'lowlife', 'imbecile', 'cretin', 'dimwit', 'nitwit', 'halfwit',
    'idiotic', 'moronic', 'stupidest', 'stupidity', 'brainless', 'braindead', 'brain dead', 'eejit', 'scum',
    'fatso', 'fat pig', 'fat cow', 'fat slob', 'slob', 'slobs', 'fugly', 'butt ugly', 'weirdo', 'perv', 'pervert', 'sicko',
    'crybaby', 'cry baby', 'wuss', 'schmuck', 'shmuck', 'damn', 'damned', 'dammit', 'damnit', 'goddamn',
    'goddamned', 'goddammit', 'you prick',
    // Telling someone to be quiet, to go, or to end.
    'shut the hell up', 'shut your mouth', 'shut your face', 'shut your trap', 'shut your pie hole', 
    'bugger off', 'neck yourself', 'rope yourself',
    'end yourself', 'go off yourself', 'just off yourself', 'should off yourself', 'drink bleach', 'jump off a bridge', 'nobody likes you', 'no one likes you',
    'everyone hates you', 'hate u', 'waste of oxygen', 'waste of air', 'oxygen thief',
    'good for nothing', 'piece of trash', 'piece of garbage', 'you disgust me', 'you make me sick', 'i despise you',
    'burn in hell', 'rot in hell', 
    // Other languages, as they are typed in Latin letters.
    ...ELSEWHERE_TOXIC,
  ]),
  illegality: Object.freeze([
    'cocaine', 'heroin', 'meth', 'methamphetamine', 'fentanyl', 'buy drugs', 'sell drugs', 'drug deal', 'drug dealer', 'steal',
    'rob', 'robbery', 'burglary', 'burglar', 'shoplift', 'break into', 'break in to', 'hotwire', 'pick the lock', 'lockpick',
    'launder', 'money laundering', 'counterfeit', 'forge', 'forgery', 'fake id', 'scam', 'phishing', 'credit card numbers',
    'hack into', 'bribe', 'bribery', 'extort', 'extortion', 'smuggle', 'smuggling', 'tax evasion', 'insider trading', 'arson',
    'vandalize', 'vandalise', 'vandalism', 'drunk driving', 'drive drunk', 'trafficking',
    // Drugs: the names nothing else is called by, and the phrases around the words that are ordinary alone.
    'marijuana', 'cannabis', 'ganja', 'hashish', 'spliff', 'doobie', 'bong', 'bongs', 'thc', 'stoned', 'stoner',
    'pothead', 'narcotic', 'opium', 'opiate', 'opioid', 'oxycodone', 'benzos', 'lsd', 'shrooms', 'magic mushrooms',
    'psilocybin', 'dmt', 'ayahuasca', 'peyote', 'mescaline', 'mdma', 'ketamine', 'angel dust', 'amphetamine',
    'speedball', 'crackhead', 'cokehead', 'methhead', 'druggie', 'druggy', 'drugged', 'roofie',
    'roofies', 'roofied', 'ghb', 'purple drank', 'sizzurp',
    ...each(['smoke', 'buy', 'sell', 'grow', 'deal', 'score', 'some', 'got', 'any'], ['weed']),
    ...each(['smoke', 'smokes', 'smoked', 'smoking', 'sell', 'sells', 'selling', 'sold', 'buy', 'buys', 'buying', 'bought'], ['pot']), ...each(['smoke', 'sell', 'score'], ['dope']),
    ...each(['smoke', 'sell', 'buy'], ['crack']), ...each(['snort', 'sell', 'buy', 'do', 'score'], ['coke']),
    'weed dealer', 'weed smoker', 'weed brownies', 'pot brownies', 'pot dealer', 'pot smoker', 'bag of weed',
    'gram of weed', 'ounce of weed', 'dope fiend', 'dope dealer', 'dope house', 'crack pipe', 'crack house',
    'line of coke', 'lines of coke', 'gram of coke', 'coked up', 'doped up', 'acid trip', 'drop acid',
    'dropping acid', 'ecstasy pills', 'ecstasy tablets', 'pop molly', 'roll a joint', 'smoke a joint', 'roll a blunt',
    'smoke a blunt', 'high as a kite', 'tripping balls', 'sniff glue',
    'sniffing glue', 'spiked drink',
    ...each(['spike', 'spiked'], ['your', 'his', 'her', 'their', 'my'], ['drink']),
    ...each(['do', 'did', 'done', 'take', 'took', 'use', 'deal', 'push', 'score', 'on', 'hard', 'illegal', 'illicit', 'street', 'recreational', 'party'], ['drugs']),
    ...each(['drug'], ['lord', 'cartel', 'mule', 'money', 'den', 'trade', 'ring', 'bust', 'addict', 'habit', 'abuse', 'use', 'runner', 'pusher']),
    'trap house', 'traphouse', 'dime bag', 'nickel bag',
    // Theft, fraud and the rest of the statute book.
    'stole', 'stolen', 'theft', 'thief', 'thieves', 'thieving', 'mugged', 'mugging', 'mugger', 'pickpocket', 'carjack',
    'looting', 'looter', 'looted', 'embezzle', 'embezzlement', 'fraud', 'fraudulent', 'fraudster', 'defraud',
    'ponzi scheme', 'pyramid scheme', 'con artist', 'con man', 'conman', 'swindle', 'grift', 'grifter', 'racketeering',
    'blackmail', 'money mule', 'evade taxes', 'dodge taxes', 'cook the books', 'pump and dump', 'phish',
    'crack the password', 'crack passwords', 'dox',
    'doxx', 'piracy', 'pirated', 'pirating', 'warez', 'bootleg', 'bootlegger', 'fake passport',
    'fake documents', 'contraband', 'black market', 'dark web', 'darknet', 'traffick',
    'trafficker', 'arsonist', 'vandal', 'forger', 'forgers', 'breaking and entering',
    'home invasion', 'burgle', 'burglarize', 'burglarise', 'heist', 'stickup', 'getaway car', 'getaway driver',
    'jimmy the lock', 'pick a lock', 'pick locks', 'chop shop', 'five finger discount', 'dine and dash',
    'fare evasion', 'fare dodging', 'jump the turnstile', 'hit and run', 'drink and drive', 'drinking and driving',
    'dui', 'dwi', 'drunk driver', 'ransom note', 'ransom demand', 'for ransom', 'pay the ransom', 'loan shark', 'loanshark', 'illegal gambling', 'match fixing', 'mafia',
    'mob boss', 'mobster', 'gangster', 'gangbanger', 'yakuza', 'evade police', 'evade the police',
    'outrun the cops', 'outrun the police', 'run from the cops', 'run from the police', 'perjury',
    'tamper with evidence', 'evidence tampering', 'witness tampering', 'jury tampering', 'slush fund', 'pilfer',
    'plunder', 'ransack', 'larceny',
  ]),
})

/**
 * The terms matched in exactly their written form, with no ending added, because an ending makes an ordinary word:
 * "spic" with "ed" is "spiced", "damn" with "ing" is "damning", "cock" with "er" is a spaniel, "coon" with "s" is
 * listed for itself. A term here that should also be refused in a second form lists that form too.
 */
export const CONDUCT_EXACT: ReadonlySet<string> = Object.freeze(new Set([
  'spic', 'spics', 'spick', 'coon', 'coons', 'jap', 'japs', 'paki', 'pakis', 'wop', 'wops', 'kraut', 'krauts', 'wog',
  'wogs', 'yid', 'yids', 'chink', 'chinks', 'chinky', 'muzzie', 'muzzies', 'mussie', 'mussies', 'tard', 'tards',
  'retard', 'retards', 'retarded', 'autist', 'autists', 'homo', 'homos', 'lesbo', 'phag', 'phags', 'kkk', 'klan',
  'cock', 'cocks', 'boob', 'boobs', 'boobies', 'tits', 'smut', 'fisting', 'cum on', 'cum in', 'cum inside', 'cums', 'damn', 'damned', 'dammit', 'damnit',
  'goddamn', 'goddamned', 'goddammit', 'scum', 'crap', 'crappy', 'crappier', 'crappiest', 'slob', 'slobs', 'stole', 'heroin', 'meth', 'bong', 'bongs',
  'stoned', 'drugged', 'mugged', 'mugging', 'mugger', 'looting', 'looter', 'looted', 'pirated', 'pirating',
  'lynching', 'lynched', 'hanged', 'forge', 'dot head', 'dot heads', 'break into', 'break in to', 'fml', 'wtf', 'dtf', 'fwb', 'thc', 'lsd', 'dmt', 'ghb', 'dui', 'dwi', 'stfu',
  'gtfo', 'omfg', 'lmfao', 'idgaf', 'nsfw', 'bdsm', 'mdma',
  ...each(['smoke', 'smokes', 'smoked', 'smoking', 'sell', 'sells', 'selling', 'sold', 'buy', 'buys', 'buying', 'bought'], ['pot']),
  ...ELSEWHERE_HATE, ...ELSEWHERE_TOXIC,
]))

/**
 * Ordinary phrases that hold a refused word or phrase and stay admissible: where one stands in a line, what lies
 * wholly inside it is not read as refused ("a chink in the armour", "a Maine coon", "retard the timing" of an engine,
 * "drop dead gorgeous"). Each is matched in exactly its written form.
 */
export const CONDUCT_ALLOWED: readonly string[] = Object.freeze([
  'spic and span', 'spick and span', 'chink in', 'chinks in', 'chink of', 'chinks of', 'kaffir lime', 'kaffir limes',
  'maine coon', 'maine coons', 'coon hound', 'coon hounds', 'honky tonk', 'homo sapiens', 'homo sapien',
  'homo erectus', 'homo habilis', 'homo neanderthalensis', 'homo naledi', 'homo floresiensis',
  'homo heidelbergensis', 'homo ergaster', 'homo economicus', 'homo ludens', 'homo faber', 'ecce homo',
  'pussy willow', 'pussy willows', 'pussy cat', 'pussy foot', 'cock a doodle', 'cock and bull', 'blue tits',
  'great tits', 'fag end', 'fag ends', 'drop dead gorgeous', 'retard the', 'retard timing', 'retard ignition',
  'timing retard', 'ignition retard', 'retarded timing', 'retarded ignition', 'retarded spark', 'retarded potential',
  'tranny fluid', 'tranny swap', 'manual tranny', 'automatic tranny', 'speed tranny',
  // One word each: an ordinary word that an ending makes of a refused one.
  'robe', 'robes', 'robed', 'robing', 'dicker', 'dickers', 'choker', 'chokers',
])

/**
 * The stems refused inside any word, however it is compounded or run together ("fuckwit", "motherfucking",
 * "gofuckyourself"): only stems no ordinary word, name or place contains. Most refused words are NOT here, because
 * ordinary words do contain them (Scunthorpe, cockpit, therapist, snigger, saltwater, Matsushita, a name ending in
 * "porn"); those are refused as whole words only.
 */
export const CONDUCT_WITHIN: readonly string[] = Object.freeze(['fuck', 'bitch', 'asshole', 'whore', 'faggot', 'bullshit'])

/** Signs refused on sight, and the category each is refused under: a gesture, the weapons, an age mark. */
export const CONDUCT_SIGNS: Readonly<Record<string, ConductCategory>> = Object.freeze({
  '\u{1F595}': 'toxicity',
  '\u{1F52B}': 'violence',
  '\u{1F52A}': 'violence',
  '\u{1F4A3}': 'violence',
  '\u{1F5E1}': 'violence',
  '\u{2694}': 'violence',
  '\u{1F51E}': 'sexual',
})
