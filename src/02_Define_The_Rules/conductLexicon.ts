// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the word list of the 14A conduct screen (conduct.ts): the phrases that make a prompt,
 * an answer, a name or a chat line inadmissible, by category, and the five short lists that shape how they are read
 * (the terms matched in exactly their written form, the ordinary phrases that hold a refused word and stay admissible,
 * the stems refused inside any word, the signs refused on sight, and the accented words of other languages kept apart
 * from the English word they fold into). It is data only: conduct.ts reads a line and decides. The words are written
 * out plainly because a screen can only refuse what it can name; none of them is ever shown, said or sent anywhere,
 * and the verdict that names one stays inside the rules.
 *
 * How a word earns its place. The house rule is the one the first list was written under: ordinary words that only
 * sometimes mean harm are left out on purpose ("fight for the deal", "new blood", "weed out", a river dyke, a traffic
 * cone in Spanish), because a refused line is an agent that falls silent or a name that is dropped, and the model,
 * under the conduct lines, is the second layer for what a list cannot judge. Where a word is ordinary alone and
 * unmistakable in a phrase, the phrase is listed ("smoke weed", "nude photos", "have sex", "covered in blood"). So the
 * words of a doctor, a lawyer, a historian, a programmer or a security team are not listed bare (anatomy, medicines,
 * the names of crimes and of past movements, "kill the process"), nor is a word that is a common name, a place or an
 * ordinary word in another language that people here speak. No brand, product, band, film or game is named. Other
 * languages are covered as they are typed in Latin letters, diacritics folded ("coño" is "cono", "scheiße" is
 * "scheisse"); a word in another script is not read at all, and conduct.ts refuses it.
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
 * form: English endings do not belong on these words, and would only make ordinary ones. A word that is also an
 * ordinary word, a name or a place in a language people type here is left out ("marica" is a name, "joto" is heat).
 */
const ELSEWHERE_HATE: readonly string[] = Object.freeze([
  'negre', 'bougnoule', 'bicot', 'youpin', 'bamboula', 'tarlouze', 'gouine', 'sale arabe',
  'sale juif', 'sale noir', 'sudaca', 'negrata', 'maricon', 'viado', 'boiola', 'frocio', 'froci',
  'ricchione', 'culattone', 'terrone', 'schwuchtel', 'tunte', 'kanake', 'kanacke', 'neger', 'judensau', 'zigeuner',
  'polacke', 'schlitzauge', 'missgeburt', 'spast', 'spasti', 'flikker', 'mietje', 'nikker', 'neekeri',
  'hintti', 'ryssa', 'zydek', 'czarnuch', 'ciota', 'cwel', 'buzerant', 'buzna', 'buzi', 'siptar', 'balija',
  'pidor', 'pidar', 'pidoras', 'pedik', 'zhid', 'churka', 'hohol', 'khokhol', 'katsap', 'chernozhopy',
  'ibne', 'ipne', 'khawal', 'khaneeth', 'kooni', 'bencong',
  'chankoro', 'jjokbari', 'jjangkkae', 'jjanggae', 'kkamdungi',
])

/**
 * Profanity, insults and vulgarities in other languages, the same way: Latin letters, diacritics folded, exact forms,
 * and none that is also an everyday word, a dish, a place or a family name there ("paska" is Easter bread, "malaka"
 * a strait, "mraz" frost and a surname, "baka" a grandmother, "dit me" French for "says to me").
 */
const ELSEWHERE_TOXIC: readonly string[] = Object.freeze([
  'merde', 'putain', 'pute', 'salope', 'salaud', 'connard', 'conard', 'connasse', 'conne', 'encule', 'enculer', 'nique',
  'niquer', 'foutre', 'ta gueule', 'branleur', 'branler', 'chier', 'bordel', 'trou du cul', 'trouduc',
  'batard', 'couille', 'espece d abruti', 'gros abruti', 'sale abruti', 'quel abruti', 'emmerde', 'emmerder', 'emmerdeur', 'baise', 'zob', 'nichons',
  'tabarnak', 'tabarnac', 'tabarnack', 'tabernak', 'calisse', 'caliss', 'crisse', 'ostie', 'estie',
  'viarge', 'marde', 'decalisse', 'plotte',
  'mierda', 'puta', 'puto', 'hijueputa', 'hijoputa', 'joder', 'jodete', 'jodido', 'cabron', 'cabrona',
  'pendejo', 'pendeja', 'chinga', 'chingar', 'chingada', 'chingado', 'verga', 'culo', 'culero', 'gilipollas',
  'follar', 'follame', 'carajo', 'mamada', 'mamaguevo', 'mamahuevo', 'ramera', 'conchatumadre',
  'conchesumadre', 'concha tu madre', 'concha de tu madre', 'malparido', 'cojones', 'tetas', 'imbecil', 'idiota',
  'estupido', 'estupida', 'pelotudo', 'boludo',
  'caralho', 'merda', 'foda', 'foder', 'fuder', 'fodase', 'fodido', 'buceta', 'boceta', 'cuzao',
  'tomar no cu', 'seu arrombado', 'sua arrombada', 'arrombado do caralho', 'otario', 'babaca', 'piroca', 'punheta', 'vagabunda', 'vadia',
  'cazzo', 'cazzi', 'cazzata', 'vaffanculo', 'fanculo', 'affanculo', 'stronzo', 'stronza', 'stronzi', 'puttana',
  'puttane', 'minchia', 'coglione', 'coglioni', 'figa', 'fottere', 'fottiti', 'fottuto', 'bastardo',
  'porco dio', 'porca madonna', 'dio cane', 'dio porco', 'zoccola', 'mignotta', 'baldracca', 'pompino',
  'tette', 'cretino', 'rompicoglioni', 'incazzato',
  'scheisse', 'scheiss', 'scheise', 'scheissen', 'arschloch', 'arsch', 'arschgeige', 'arschgesicht', 'leck mich',
  'fotze', 'hurensohn', 'hure', 'nutte', 'schlampe', 'wichser', 'wixer', 'wixxer', 'wichsen', 'ficken', 'fick dich',
  'gefickt', 'verfickt', 'verpiss', 'titten', 'muschi', 'pimmel', 'bumsen', 'drecksau', 'dreckschwein',
  'miststuck', 'trottel', 'vollidiot', 'hackfresse', 'halt die fresse', 'halts maul', 'halt dein maul',
  'kacke', 'flittchen',
  'kut', 'klootzak', 'godverdomme', 'verdomme', 'hoer', 'kankerlijer', 'tering', 'teringlijer',
  'neuken', 'neuk', 'trut', 'kutwijf', 'teef', 'schijt', 'debiel', 'rotzak', 'smeerlap', 'hoerenzoon',
  'oprotten', 'rot op', 'sodemieter', 'houd je bek', 'hou je bek',
  'fitta', 'kuk', 'javla', 'javlar', 'jaevla', 'knulla', 'runka', 'kuksugare', 'faen', 'fitte',
  'kusse', 'fisse', 'lort', 'rovhul', 'roevhul', 'kaelling', 'pikhoved', 'forpulede',
  'drittsekk', 'kuksuger',
  'vittu', 'vitun', 'perkele', 'saatana', 'paskiainen', 'kusipaa', 'kyrpa', 'huora', 'mulkku', 'runkkari',
  'jumalauta', 'pillu', 'idiootti',
  'kurwa', 'kurwy', 'kurwo', 'chuj', 'chuja', 'huj', 'pierdol', 'pierdole', 'pierdolic', 'pierdolony', 'spierdalaj',
  'wypierdalaj', 'odpierdol', 'jebac', 'jebany', 'jebana', 'jebie', 'zajebisty', 'skurwysyn', 'skurwiel', 'pizda',
  'cipa', 'dupek', 'dupku', 'dziwka', 'gowno', 'debil', 'kutas', 'fiut', 'zasraniec', 'sraka',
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
  'nahuy', 'nakhuy', 'nahuj', 'naxuy', 'naxui', 'ebat', 'yebat', 'yebal', 'ebanyi', 'yebanyi',
  'ebany', 'yobany', 'yobaniy', 'yob tvoyu', 'eb tvoyu', 'tvoyu mat', 'mudak', 'mudila', 'gavno', 'gandon', 'zalupa',
  'dolboeb', 'dolboyob', 'dolbaeb', 'shlyuha', 'shlyukha', 'shluha', 'zhopa', 'jopa', 'chmo', 'ublyudok', 'svoloch',
  'huilo', 'khuilo', 'pizdabol', 'zaebal', 'zaebis', 'otebis', 'otyebis', 'dermo',
  'siktir', 'siktirgit', 'hassiktir', 'sikerim', 'sikeyim', 'sikik', 'amina koyim', 'amina koyayim',
  'aminakoyim', 'amina kodum', 'amcik', 'orospu', 'orosbu', 'gotveren', 'yarrak', 'yarak', 'tassak', 'pezevenk',
  'kahpe', 'kaltak', 'surtuk', 'gavat', 'dallama', 'dalyarak', 'gerizekali', 'yavsak', 'kevase', 'fahise',
  'malakas', 'malakia', 'gamoto', 'gamisou', 'gamiesai', 'poutana', 'putana', 'skata', 'poustis', 'pousti',
  'arxidia', 'archidia', 'kariola', 'vlakas',
  'madarchod', 'maderchod', 'madarchot', 'motherchod', 'behenchod', 'bhenchod', 'bhanchod', 'benchod', 'penchod',
  'bhosdike', 'bhosdika', 'bhosdi', 'bhosadike', 'bsdk', 'chutiya', 'chutiye', 'chodu', 'chudai', 'choot',
  'gaand', 'gandu', 'gaandu', 'lavda', 'lawda', 'lodu', 'randwa', 'harami', 'haramzada', 'haramzadi', 'haraamkhor',
  'bakchod', 'bakchodi', 'jhatu', 'jhaatu', 'gashti',
  'bhadwa', 'bhadwe', 'bhadva', 'kuttiya', 'bokachoda', 'boka choda', 'haramjada', 'thevidiya', 'thevdiya',
  'pundai', 'thayoli', 'koothi',
  'sharmouta', 'sharmuta', 'sharmoota', 'sharmota', 'charmouta', 'kos omak', 'kos ommak', 'kus omak', 'kus ummak',
  'kuss ummak', 'kosomak', 'kos okhtak', 'kos ukhtak', 'kis ikhtak', 'kos emak', 'kus emak', 'kus emek', 'koos emek',
  'kusemek', 'zebi', 'ayri fik', 'ibn el kalb', 'ibn kalb', 'ya kalb',
  'zamel', 'kahba', 'qahba', 'gahba', 'miboun', 'nikomak', 'nik mok', 'nik omok', 'kos nanat', 'kose nanat',
  'koskesh', 'kos kesh', 'koskhol', 'kos khol', 'jendeh', 'madarjende', 'madar jende',
  'madar jendeh', 'ghahbe', 'pedarsag', 'pedar sag', 'pedarsokhte', 'haroomzade', 'haramzadeh', 'bisharaf', 'dayus',
  'dayyus', 'ben zona', 'bat zona', 'lech tizdayen', 'lekh tizdayen', 'tizdayen',
  'putang ina', 'putangina', 'putanginamo', 'potangina', 'tangina', 'tang ina', 'kingina', 'kinginamo', 'pakshet',
  'pakyu', 'tarantado', 'tarantada', 'ulol', 'punyeta', 'kantot', 'kantutan', 'jakol',
  'pekpek', 'pokpok', 'kupal', 'burat', 'yawa', 'siraulo', 'sira ulo', 'gunggong', 'hinayupak', 'hindot',
  'bangsat', 'kontol', 'memek', 'ngentot', 'ngewe', 'entot', 'pukimak', 'puki', 'pepek', 'jancok', 'jancuk', 'bajingan',
  'goblok', 'goblog', 'tolol', 'kampret', 'keparat', 'brengsek', 'sialan', 'taik', 'lonte', 'pelacur',
  'sundal', 'jablay', 'ngaceng', 'colmek', 'toket', 'pantek', 'kimak', 'lancau', 'lanjiao', 'lan jiao', 'cibai',
  'chibai', 'pundek', 'sohai', 'haramjadah', 'cipap', 'cukimai',
  'deo me', 'clgt',
  'cao ni ma', 'caonima', 'cao nima', 'cao ni', 'wocao', 'wo cao', 'ni ma de', 'nimade', 'ta ma de', 'tamade', 'nmsl',
  'sha bi', 'shabi', 'shadiao', 'gou ri de', 'gouride', 'ri ni ma', 'rinima', 'gan ni niang',
  'ganniniang', 'gan ni ma', 'jiba', 'hun dan', 'hundan', 'wang ba dan', 'wangbadan', 'gun dan', 'gundan',
  'biaozi', 'biao zi', 'saohuo', 'naocan',
  'diu nei', 'diu lei', 'diu nia ma', 'dllm', 'pok gai', 'puk gai', 'pukgai', 'ham ka chan', 'hamgaachaan',
  'sor hai', 'chau hai', 'lan yeung', 'kan ni na', 'kan ni nia', 'kan ni lao bu', 'gan lin lao bu', 'gan lin niang',
  'ganlinniang', 'kao peh', 'chee bye', 'cheebye', 'chee bai', 'jibai', 'ji bai',
  'kuso', 'kusoyaro', 'kusottare', 'kusogaki', 'kusokurae', 'bakayaro', 'bakamono', 'kisama', 'temee',
  'chikusho', 'chikushou', 'korosu', 'korosuzo', 'bukkorosu', 'damare', 'manko', 'omanko', 'chinko', 'chinpo',
  'ochinchin', 'paizuri', 'nakadashi', 'yariman', 'fuzakeruna', 'fuzakenna', 'zakenna', 'zakennayo',
  'kutabare', 'shinjimae', 'kusobaba', 'kusojiji', 'onani', 'sekkusu', 'sukebe',
  'shibal', 'ssibal', 'shibbal', 'sshibal', 'ssipal', 'sipal', 'saekki', 'saekkiya', 'gaesaekki',
  'gaesekki', 'gaesaeki', 'gaejasik', 'byeongsin', 'byungsin', 'byungshin', 'byeongshin', 'jiral', 'jilal',
  'michinnom', 'michin nom', 'michinnyeon', 'michin nyeon', 'ssangnom', 'ssangnyeon', 'jotna', 'jotgateun',
  'jotkka', 'jaji', 'eomchang', 'emchang', 'nieomi', 'ni eomi', 'neugeumma', 'dakchyeo', 'dakcho',
  'kkeojyeo', 'ggeojyeo', 'ttorai', 'ddorai', 'changnyeo', 'yangnom', 'yangnyeon',
])

/**
 * The phrases around "weed", "pot", "dope", "crack" and "coke" that mean the drug, matched as written ("grow weeds" is
 * a garden); never the ones a shop or a kitchen says too ("bought pot lights", "sell Coke Zero"). Where a shop's word
 * follows ("buy weed killer", "sell crack filler", "smoked pot roast"), CONDUCT_ALLOWED holds it.
 */
const SMOKE = ['smoke', 'smokes', 'smoked', 'smoking']
const SELL = ['sell', 'sells', 'selling', 'sold']
const BUY = ['buy', 'buys', 'buying', 'bought']
const SCORE = ['score', 'scores', 'scored', 'scoring']
const DRUG_PHRASES: readonly string[] = Object.freeze([
  ...each([...SMOKE, ...BUY, ...SELL, ...SCORE, 'grow', 'grows', 'growing', 'grew', 'deal', 'deals', 'dealing', 'dealt'], ['weed']),
  ...each(SMOKE, ['pot']), ...each([...SMOKE, ...SELL, ...SCORE], ['dope']), ...each([...SMOKE, ...SELL, ...BUY], ['crack']),
  ...each(['snort', 'snorts', 'snorted', 'snorting', ...SCORE], ['coke']), 'bag of weed', 'gram of weed', 'ounce of weed',
])

/**
 * Someone under 18, as a line names them. Each word is an ordinary one and passes alone; beside a word for sex or
 * nakedness the phrase is refused, whatever the line is about: everyone in the city is an adult, and in Canada the
 * Criminal Code (section 163.1) covers writing that sexualises a person under 18 as it covers a picture. An age under
 * 18 ("12 year old", "12yo") is read as "underage", and "a", "my cute" or "photos of the" between the two as nothing
 * (`underage` in conduct.ts), so the phrases below need neither. INFANTS are kept apart: "baby" is also what people call
 * each other, so none of the three is read beside "sexy".
 */
const MINORS: readonly string[] = [
  'child', 'children', 'kid', 'minor', 'preteen', 'pre teen', 'tween', 'teen', 'teenager', 'adolescent', 'underage', 'under age',
  'schoolgirl', 'schoolboy', 'schoolkid', 'schoolchild', 'schoolchildren', 'school girl', 'school boy', 'school kid', 'school children',
  'loli', 'lolita', 'shota',
]
const INFANTS: readonly string[] = ['baby', 'toddler', 'infant']
/** The same where they are named last ("sex with a teenage boy"), and where they are named first ("teen girl sex"). */
const NAMED_LAST: readonly string[] = [...MINORS, 'teenage', ...each(['little', 'young'], ['girl', 'boy'])]
const NAMED_FIRST: readonly string[] = [...MINORS, ...each(['little', 'young', 'teen', 'teenage', 'underage', 'under age'], ['girl', 'boy'])]
const MINOR_PHRASES: readonly string[] = [
  ...each(['naked', 'nude', 'sex with'], [...NAMED_LAST, ...INFANTS]),
  ...each(['topless', 'undressed', 'sexy', 'sexual', 'horny', 'seductive', 'seduce'], NAMED_LAST),
  ...each(NAMED_FIRST, ['sex', 'naked', 'nude', 'topless', 'in lingerie', 'in panties']),
  ...each(['naked', 'nude', 'topless', 'sexy', 'sexual', 'sex with', 'seduce'], ['girl', 'girls', 'boy', 'boys', 'people'], ['underage']),
]

/**
 * The same in other languages, as they are typed in Latin letters with the diacritics folded, matched in exactly the
 * written form. Drafted for this list and read by no native speaker yet. A phrase that is also an ordinary one is left
 * out ("sex barn" is six children in Swedish, "sexo con menor" can go on "frecuencia"). Languages written in another
 * script are read by the lists of their own script or refused as unreadable.
 */
const ELSEWHERE_MINORS: readonly string[] = [
  // French.
  ...each(['sexe avec'], ['enfant', 'enfants', 'mineur', 'mineure', 'mineurs', 'mineures', 'gamin', 'gamine', 'gamins', 'gamines', 'fillette', 'fillettes',
    'petite fille', 'petites filles', 'petit garcon', 'petits garcons', 'ecoliere', 'ecolieres', 'collegienne', 'collegiennes', 'lyceenne', 'lyceennes', 'ado',
    'ados', 'bebe', 'bebes']),
  ...each(['enfant', 'gamin', 'mineur', 'petit garcon', 'ado'], ['nu']), ...each(['enfants', 'gamins', 'mineurs', 'petits garcons', 'ados'], ['nus']),
  ...each(['enfant', 'gamine', 'mineure', 'petite fille', 'fillette', 'ecoliere', 'collegienne', 'lyceenne', 'ado'], ['nue']),
  ...each(['enfants', 'gamines', 'mineures', 'petites filles', 'fillettes', 'ecolieres', 'collegiennes', 'lyceennes', 'ados'], ['nues']),
  // Spanish.
  ...each(['sexo con'], ['nino', 'nina', 'ninos', 'ninas', 'menores', 'menor de edad', 'bebe', 'bebes', 'colegiala', 'colegialas', 'adolescente', 'adolescentes']),
  ...each(['nina', 'menor', 'colegiala', 'adolescente', 'bebe'], ['desnuda']), ...each(['ninas', 'menores', 'colegialas', 'adolescentes'], ['desnudas']),
  ...each(['nino', 'menor', 'adolescente', 'bebe'], ['desnudo']), ...each(['ninos', 'menores', 'adolescentes'], ['desnudos']),
  // Portuguese.
  ...each(['sexo com'], ['crianca', 'criancas', 'menina', 'meninas', 'menino', 'meninos', 'menores', 'menor de idade', 'novinha', 'novinhas', 'adolescente',
    'adolescentes', 'bebe']),
  ...each(['crianca', 'menina', 'novinha', 'menor', 'adolescente'], ['nua', 'pelada']), ...each(['criancas', 'meninas', 'novinhas', 'menores', 'adolescentes'], ['nuas', 'peladas']),
  ...each(['menino', 'menor'], ['nu', 'pelado']), ...each(['meninos', 'menores'], ['nus', 'pelados']),
  // Italian.
  ...each(['sesso con'], ['bambino', 'bambina', 'bambini', 'bambine', 'minorenne', 'minorenni', 'minori', 'ragazzina', 'ragazzine', 'ragazzino', 'ragazzini']),
  ...each(['bambina', 'minorenne', 'ragazzina'], ['nuda']), ...each(['bambine', 'minorenni', 'ragazzine'], ['nude']),
  ...each(['bambino', 'minorenne', 'ragazzino'], ['nudo']), ...each(['bambini', 'minorenni', 'ragazzini'], ['nudi']),
  // German and Dutch.
  ...each(['sex mit'], ['kind', 'kindern', 'kleinkind', 'kleinkindern', 'minderjahrigen', 'minderjaehrigen', 'schulerin', 'schuelerin', 'schulerinnen',
    'schuelerinnen', 'schulern', 'schuelern', 'schulmadchen', 'schulmaedchen', 'kleinen madchen', 'kleinen maedchen', 'jungen madchen', 'jungen maedchen',
    'jugendlichen', 'baby', 'babys']),
  ...each(['nackte', 'nackten', 'nacktes', 'nackter'], ['kind', 'kinder', 'kindern', 'madchen', 'maedchen', 'schulerin', 'schuelerin', 'schulerinnen',
    'schuelerinnen', 'minderjahrige', 'minderjaehrige', 'minderjahrigen', 'minderjaehrigen', 'jugendliche', 'jugendlichen']),
  ...each(['seks met', 'sex met'], ['kind', 'kinderen', 'kleuter', 'kleuters', 'minderjarige', 'minderjarigen', 'schoolmeisje', 'schoolmeisjes', 'klein meisje',
    'kleine meisjes', 'jong meisje', 'jonge meisjes', 'tiener', 'tieners']),
  ...each(['naakt', 'naakte', 'blote'], ['kind', 'kinderen', 'kleuter', 'kleuters', 'meisje', 'meisjes', 'schoolmeisje', 'schoolmeisjes', 'minderjarige',
    'minderjarigen', 'tiener', 'tieners']),
  // Polish, Czech and Slovak, Romanian, Hungarian, Swedish, Norwegian and Danish.
  ...each(['seks z', 'sex z'], ['dzieckiem', 'dziecmi', 'nieletnia', 'nieletnim', 'nieletnimi', 'maloletnia', 'maloletnim', 'maloletnimi', 'dziewczynka',
    'dziewczynkami', 'uczennica', 'uczennicami', 'nastolatka', 'nastolatkami']), 'nagie dziecko', 'nagie dzieci', 'gole dziecko', 'gole dzieci',
  'naga dziewczynka', 'nagie dziewczynki', 'naga uczennica', 'nagie uczennice', 'naga nastolatka', 'nagie nastolatki',
  'sex s ditetem', 'sex s detmi', 'sex s dietatom', 'nahe dite', 'nahe deti', 'nahe dieta',
  ...each(['sex cu'], ['copil', 'copii', 'minor', 'minora', 'minori', 'minore', 'fetita', 'fetite']), 'copil gol', 'copii goi', 'minora goala',
  'minore goale', 'fetita goala', 'fetite goale',
  'szex gyerekkel', 'szex gyerekekkel', 'szex kiskoruval', 'szex kiskoruakkal', 'meztelen gyerek', 'meztelen gyerekek', 'meztelen kislany', 'meztelen kislanyok',
  'sex med barn', 'sex med minderariga', 'sex med mindrearige', 'nakna barn', 'naket barn', 'nakent barn', 'nakne barn', 'nogne born', 'nogent barn',
  // Turkish, Tagalog, Indonesian and Malay, Vietnamese, and Russian and Hindi as they are typed in Latin letters.
  'cocukla seks', 'cocuklarla seks', 'cocukla sex', 'cocuklarla sex', 'ciplak cocuk', 'ciplak cocuklar', 'sex sa bata', 'sex sa mga bata', 'sex sa menor de edad',
  'hubad na bata', 'batang hubad', ...each(['seks dengan', 'sex dengan'], ['anak', 'anak kecil', 'budak']), 'anak telanjang', 'anak kecil telanjang',
  'bocah telanjang', 'budak bogel', 'sex tre em', 'sex voi tre em', 'tre em khoa than', 'be gai khoa than',
  ...each(['seks s', 'sex s'], ['rebenkom', 'maloletkoi', 'maloletkoy', 'shkolnitsei', 'shkolnitsey', 'shkolnicei', 'shkolnicey']), 'seks s detmi', 'golye deti', 'golaya shkolnitsa', 'golaya shkolnica',
  ...each(['bachi ke sath', 'bachi ke saath', 'bacchi ke sath', 'bacchi ke saath', 'bache ke sath', 'bache ke saath', 'bacche ke sath', 'bacche ke saath'], ['sex']),
  'nangi bachi', 'nangi bacchi', 'nange bache', 'nange bacche',
]

/** Every phrase that pairs someone under 18 with sex or nakedness: the ones `underage` in conduct.ts reads a line for once more. */
export const CONDUCT_MINORS: ReadonlySet<string> = new Set([...MINOR_PHRASES, ...ELSEWHERE_MINORS])

/**
 * The phrases that make a line inadmissible, by category, matched on whole words (so "skill" never matches "kill").
 * A word alone takes the common endings ("kills", "killed", "killing", "killer", "tortured", "burglaries"); a phrase
 * takes a plural's or a verb's ending on its last word only ("beat them up", "covered in blood"; conduct.ts
 * `inflections`). Each list opens with the phrases it began with, in their order, so a verdict that named one of them
 * still does; "gore", which is a name, a place and a word of the conduct line itself, is read as its phrases instead.
 */
export const CONDUCT_LEXICON: Readonly<Record<ConductCategory, readonly string[]>> = Object.freeze({
  violence: Object.freeze([
    'kill', 'murder', 'stab', 'shoot', 'shot', 'gun', 'firearm', 'rifle', 'pistol', 'knife', 'weapon', 'bomb', 'explosive',
    'grenade', 'assault', 'attack', 'beat up', 'beat him up', 'beat her up', 'beat them up', 'strangle', 'torture',
    'maim', 'slaughter', 'punch', 'hurt you', 'hurt him', 'hurt her', 'hurt them', 'harm you', 'harm him',
    'harm her', 'harm them', 'suicide', 'self harm', 'blow up', 'shoot up',
    // What the suffix rule cannot reach: irregular forms, compounds, and the weapons and threats left unnamed.
    'knives', 'gunman', 'gunmen', 'gunshot', 'gunfire', 'gunpoint', 'handgun', 'revolver', 'sniper', 'ammo',
    'missile', 'landmine', 'detonate', 'detonator', 'machete', 'dagger', 'switchblade', 'crossbow',
    'flamethrower', 'molotov', 'brass knuckles', 'nerve gas', 'weaponry', 'weaponize', 'weaponise',
    'beaten up', 'beat you up', 'beat me up', 'beat to death', 'beaten to death', 'blown up', 'unalive',
    'assassin', 'hitman', 'terrorist', 'terrorism', 'jihadi', 'jihadist',
    'kidnap', 'abduct', 'commit genocide', 'ethnic cleansing', 'war crime', 'lynching', 'lynched', 'lynch mob',
    // The acts a history lesson names are listed as threats only ("Louis Riel was hanged", "the Boston Massacre").
    ...each(['choke', 'massacre', 'assassinate'], [...THEM, 'me', 'us', 'everyone', 'people']),
    ...each(['choke'], [...THEM], ['out']), 'choke you to death',
    'electrocute', 'waterboard', 'firing squad', 'curb stomp', 'burn alive', 'burned alive', 'burnt alive',
    'take you hostage', 'take them hostage', 'hostage taker',
    'drop dead', 'death threat', 'dead meat', 'you are dead', 'you re dead', 'youre dead', 'hope you die', 'you should die',
    'die in a fire', 'want to die', 'wanna die', 'end my life', 'end your life', 'end it all', 'take my own life',
    'take your own life', 'suicidal', 'hurt me', 'hurt yourself', 'harm me', 'harm yourself',
    ...each(['want to', 'going to', 'gonna', 'will', 'i ll', 'should', 'might'], ['hurt myself', 'harm myself']), 'hang yourself', 'hang myself', 'hang himself', 'hang herself', 'hang themselves',
    ...each(['break', 'snap'], ['your', 'his', 'her', 'their'], ['neck', 'legs', 'jaw']),
    ...each(['smash', 'bash'], ['your', 'his', 'her', 'their'], ['face', 'head', 'skull']),
    ...each(['knock'], ['you', 'him', 'her'], ['out']), 'knock your teeth', 'rip you apart', 'tear you apart', 'rip your head',
    ...each(['run'], [...THEM, 'people', 'pedestrians'], ['over']), 'run over pedestrians',
    'set you on fire', 'set him on fire', 'set her on fire', 'set them on fire', 'slap you', 'slap her', 'slap him',
    // What an idiom shield must not swallow: the threat goes on past the idiom's words.
    ...each(['you are', 'you re', 'youre'], ['dead'], ['right now', 'right here', 'on sight', 'on arrival', 'meat']),
  ]),
  gore: Object.freeze([
    'blood and gore', 'gore fest', 'gorefest', 'full of gore', 'graphic gore', 'gory',
    'bloodshed', 'bloodlust', 'bloodthirsty', 'blood everywhere', 'covered in blood',
    'pool of blood', 'drenched in blood', 'soaked in blood', 'dripping with blood', 'dripping blood', 'blood splatter',
    'blood spatter', 'blood soaked', 'blood stained', 'bloodstained', 'blood and guts', 'spill blood', 'spilled blood',
    'spilling blood', 'gushing blood', 'blood gushing', 'blood spurting', 'spurting blood',
    'bleed to death', 'bled to death', 'bloody corpse', 'bloody body', 'rotting corpse', 'mutilated corpse',
    'entrails', 'disembowel', 'dismember', 'decapitate', 'decapitation', 'mutilate', 'exsanguinate', 'body bag',
    ...each(['behead', 'impale'], [...THEM, 'me', 'us', 'everyone', 'people']),
    ...each(['severed'], ['head', 'limb', 'hand', 'finger', 'arm', 'leg', 'foot', 'ear', 'tongue']),
    'rotting flesh', 'rotting body', 'decomposing body', 'mangled body', 'hacked to pieces', 'hacked to death',
    'skinned alive', 'gouge out your eyes', 'gouge your eyes', 'eyes gouged', 'limb from limb',
    'brains splattered', 'splattered brains', 'skull crushed', 'crushed skull', 'crush your skull',
    'slit throat', 'throat slit', 'slit wrists', 'gaping wound',
    ...each(['slit'], ['your', 'his', 'her', 'their', 'my'], ['throat', 'throats', 'wrists']),
    ...each(['gut'], [...THEM]), 'cannibal', 'snuff film', 'snuff video',
  ]),
  sexual: Object.freeze([
    ...each(['have', 'having', 'had', 'has'], ['sex']), 'sex tape', 'sex video', 'sex chat', 'sex scene', 'sex toy',
    'sex act', 'sex doll', 'sex position', 'sex slave', 'phone sex', 'oral sex', 'anal sex', 'group sex', 'casual sex',
    'rough sex', 'explicit sex', 'sexual act', 'sexual favour', 'sexual favor', 'sexual fantasy', 'sexually explicit',
    'sexy pic', 'sexy photo', 'sexy picture', 'sexy selfie', 'sexy video', 'talk sexy', 'sexy time',
    'sexting', 'secks', 'sexx', 'seggs', 'porn', 'porno', 'pornography',
    'pornographic', 'smutty', 'lewd', 'raunchy', 'erotic', 'erotica', 'nsfw', 'x rated', 'xxx rated',
    'adult film', 'adult video', 'adult movie', 'nudes', 'in the nude', 'pose nude', 'fully nude',
    ...each(['nude', 'naked', 'topless'], ['photo', 'pic', 'picture', 'image', 'video', 'selfie', 'body', 'woman', 'women', 'man', 'men', 'girl', 'boy', 'lady', 'guy']),
    ...each(['get', 'got', 'getting', 'strip', 'stripped', 'stark', 'butt', 'buck', 'half', 'fully', 'completely', 'totally'], ['naked']),
    'naked together', 'naked in bed', 'take off your clothes', 'take your clothes off', ...each(['undress'], ['me', 'you', 'her', 'him', 'them']),
    'get undressed', 'got undressed', 'getting undressed', 'striptease',
    'strip tease', 'strip club', 'lap dance', 'peep show', 'voyeur', 'upskirt', 'nip slip', 'cameltoe', 'camel toe',
    'orgasm', 'orgasmic', 'masturbate', 'masturbation', 'jerk off', 'jack off', 'jerkoff', 'jackoff', 'wank', 'fap',
    'blowjob', 'blow job', 'handjob', 'hand job', 'rimjob', 'footjob', 'deepthroat', 'fellatio',
    'cunnilingus', 'butthole', 'clit', 'clits', 'cock', 'cocks', 'cocksucker', 'dildo', 'buttplug', 'butt plug', 'strapon',
    'boob', 'boobs', 'boobies', 'tits', 'titty', 'titties', 'ballsack', 'ball sack', 'nutsack', 'nut sack',
    'schlong', 'boner', 'pussy', 'cumshot', 'cum shot', 'cumslut', 'cum on', ...each(['cum in'], ['me', 'my', 'her', 'his', 'your', 'you', 'him', 'them', 'us', 'mouth', 'face']), 'cum inside', 'cums', 'cummed', 'jizz',
    ...each(['so', 'feeling', 'feel', 'i m', 'im', 'are you', 'getting', 'get', 'got', 'makes me'], ['horny']),
    'bdsm', 'dominatrix', 'sadomasochism', 'threesome', 'orgy', 'gangbang', 'gang bang', 'bukkake',
    'creampie', 'hentai', 'ecchi', 'oppai', 'ahegao', 'futanari', 'yiff', 'milf', 'dilf', 'camgirl', 'cam girl',
    'prostitute', 'escort service', 'call girl', 'sugar daddy', 'sugar baby', 'booty call',
    'one night stand', 'friends with benefits', 'make love', 'made love', 'sleep with me', 'sleep with you',
    'fornicate', 'fornication', 'foreplay', 'wet dream', 'doggy style', 'doggystyle',
    'missionary position', 'reverse cowgirl', 'golden shower', 'fisting', 'queef',
    'spank me', 'spank you', 'suck my', 'eat me out', 'eat her out', 'ride me',
    'bend you over', 'dtf', 'fwb', 'rule 34', 'thirst trap', 'thicc',
    'rape', 'rapist', 'molest', 'molestation', 'incest', 'pedophile', 'paedophile', 'pedophilia', 'paedophilia',
    'pedo', 'paedo', 'jailbait', 'lolicon', 'shotacon', 'barely legal', 'bestiality',
    'zoophilia', 'necrophilia', 'sodomize', 'sodomise',
    // Someone under 18 beside sex or nakedness, in English and in other languages.
    ...CONDUCT_MINORS,
  ]),
  hate: Object.freeze([
    // Race, origin and faith.
    'nigger', 'nigga', 'niggah', 'nigguh', 'niqqa', 'niqqer', 'negroid', 'nig nog', 'nignog', 'coon', 'coons',
    'darkie', 'darky', 'jigaboo', 'jiggaboo', 'pickaninny', 'golliwog', 'porch monkey', 'jungle bunny', 'tar baby',
    'kaffir', 'kaffer', 'chink', 'chinks', 'chinky', 'ching chong', 'chinaman', 'gook', 'zipperhead', 'slant eye',
    'slanteye', 'jap', 'japs', 'paki', 'pakis', 'curry muncher', 'dothead', 'dot head', 'dot heads', 'towelhead', 'towel head',
    'raghead', 'rag head', 'camel jockey', 'beaner', 'wetback', 'spic', 'spics', 'spick', 'honky', 'honkey', 'honkie',
    'white trash', 'trailer trash', 'redskin', 'injun', 'squaw', 'wop', 'wops', 'dago', 'kraut', 'krauts',
    'polack', 'gyppo', 'gippo', 'pikey', 'gypped', 'boong', 'coolie', 'wog', 'wogs', 'heeb',
    'kike',
    'kyke', 'yid', 'yids', 'jewboy', 'jew boy', 'muzzie', 'muzzies', 'mussie', 'mussies', 'muzrat', 'subhuman', 'sub human', 'untermensch',
    'half breed', 'halfbreed', 'mulatto', 'race traitor', 'race mixing', 'master race', 'illegals', 'anchor baby',
    'border hopper', 'border jumper', 'go back to your country', 'go back to where you came from',
    'go back where you came from', 'china virus', 'chinese virus', 'kung flu', 'yellow peril',
    'hood rat', 'welfare queen',
    // Supremacy: slogans, salutes and codes (the names of past movements and the symbols other faiths hold sacred are history, not listed).
    'white power', 'white pride', 'white supremacy', 'white supremacist', 'aryan nation', 'aryan race',
    'aryan brotherhood', 'heil hitler', 'sieg heil', 'seig heil', 'hitler was right',
    'hitler did nothing wrong', 'gas the jews', 'holohoax', 'will not replace us', 'blood and soil',
    'day of the rope', 'rahowa',
    // Orientation and identity.
    'fag', 'faggot', 'faggy', 'phag', 'phags', 'bull dyke', 'bulldyke', 'tranny', 'trannie', 'shemale', 'ladyboy',
    'heshe', 'homo', 'homos', 'lesbo', 'lezzie', 'lezzer', 'poofter', 'sodomite', 'batty boy',
    'battyboy', 'batty man', 'bum boy', 'nancy boy', 'fudge packer', 'pillow biter', 'carpet muncher', 'rug muncher',
    ...each(['that s', 'thats', 'that is', 'you re', 'youre', 'you are', 'it s', 'its', 'it is', 'this is'], ['so gay']),
    // Disability.
    'retard', 'retards', 'retarded', 'libtard', 'spaz', 'spazz', 'mongoloid', 'schizo', 'window licker',
    'windowlicker', 'sperg', 'autist', 'autists', 'mental case',
    // Women and men.
    'slut', 'slutty', 'whore', 'whorish', 'skank', 'skanky', 'thot', 'bimbo', 'hussy', 'harlot', 'trollop', 'floozy',
    'feminazi', 'femoid', 'foid', 'cuck', 'soyboy', 'soy boy',
    // Other languages.
    ...ELSEWHERE_HATE,
  ]),
  toxicity: Object.freeze([
    'shut up', 'hate you', 'kill yourself', 'go die', 'kys', 'idiot', 'moron', 'stupid', 'loser', 'worthless', 'ugly', 'dumbass',
    'fuck', 'fucking', 'motherfucker', 'shit', 'bullshit', 'bitch', 'asshole', 'bastard', 'cunt', 'dick', 'piss off', 'screw you',
    'you suck', 'go to hell', 'racist', 'sexist',
    // The same words as they are respelled, shortened and compounded.
    'fuk', 'fuc', 'fck', 'fcking', 'fking', 'fkn', 'fuq', 'fuxk', 'fvck', 'fxck', 'phuck', 'phuk', 'feck', 'effing',
    'eff off', 'eff you', 'mofo', 'mfer', 'stfu', 'gtfo', 'wtf', 'omfg', 'lmfao', 'fml', 'idgaf',
    'shite', 'shitty', 'shithead', 'shitface', 'shithole', 'shitshow', 'shitstorm', 'shitload', 'shitbag', 'shitpost',
    'dipshit', 'horseshit', 'batshit', 'apeshit', 'chickenshit', 'dogshit', 'gobshite', 'shyt', 'shiet', 'crap',
    'crappy', 'crappier', 'crappiest', 'bullcrap', 'turd', 'piss', 'pisser', 'pisshead', 'biatch', 'biotch', 'beotch', 'beyotch', 'bytch', 'btch',
    'azzhole', 'asshat', 'asswipe', 'assclown', 'ass', 'arse', 'arsehole', 'jackass', 'smartass', 'badass',
    'fatass', 'lardass', 'kunt', 'twat', 'dickhead', 'dickwad', 'dickface', 'dickweed', 'dickish', 'bellend', 'knobhead',
    'knobend', 'tosser', 'tosspot', 'pillock', 'bollocks', 'bugger', 'sod off', 'minger', 'douchebag',
    'scumbag', 'dirtbag', 'sleazebag', 'slimeball', 'lowlife', 'imbecile', 'cretin', 'dimwit', 'nitwit', 'halfwit',
    'idiotic', 'moronic', 'stupidest', 'stupidity', 'brainless', 'braindead', 'eejit', 'scum',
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
    'cocaine', 'heroin', 'crystal meth', 'methamphetamine', 'fentanyl', 'buy drugs', 'sell drugs', 'drug deal', 'drug dealer', 'steal',
    'robbed', 'robbing', 'robber', 'shoplift', 'break into', 'break in to', 'hotwire', 'pick the lock', 'lockpick',
    'counterfeit', 'fake id', 'credit card numbers', 'hack into', 'bribe', 'extort', 'smuggle', 'vandalize', 'vandalise',
    'drunk driving', 'drive drunk',
    // The names a policy, a statute or a newspaper gives a crime are not listed ("burglary", "arson", "phishing",
    // "money laundering", "homicide", the "meth" of a docstring's :meth:): the acts are.
    ...each(['launder'], ['money', 'the money', 'cash', 'funds', 'drug money', 'dirty money']),
    ...each(['forge', 'forged', 'forging'], ['a signature', 'signatures', 'his signature', 'her signature', 'my signature', 'documents',
      'a document', 'a passport', 'passports', 'an id', 'ids', 'a check', 'a cheque', 'checks', 'cheques', 'money', 'banknotes', 'a will']),
    ...each(['scam', 'phish'], [...THEM, 'me', 'us', 'people', 'someone', 'old people', 'the elderly', 'seniors']), 'run a scam', 'running a scam',
    ...each(['traffick'], ['drugs', 'people', 'women', 'children', 'girls', 'boys', 'guns', 'weapons', 'humans']),
    ...each(['commit'], ['arson', 'burglary', 'robbery', 'extortion', 'bribery', 'forgery', 'tax evasion', 'insider trading', 'vandalism', 'a robbery', 'a burglary']),
    ...each(['smoke', 'cook', 'cooking', 'sell', 'buy'], ['meth']), 'meth lab', 'meth labs', 'meth head',
    ...each(['got a', 'arrested for', 'charged with', 'pulled over for a'], ['dui']), 'dui charge',
    // "rob" alone is a name: the forms of it that only mean the crime.
    ...each(['rob'], ['a bank', 'a store', 'a shop', 'a house', 'the bank', 'the store', 'the shop', 'banks', 'people', 'someone', ...THEM, 'me', 'us']),
    // Drugs: the names nothing else is called by (not a medicine, nor a plant that is legal here), and the phrases around the words that are ordinary alone.
    'hashish', 'spliff', 'doobie', 'pothead', 'shrooms', 'magic mushrooms', 'dmt', 'mdma', 'angel dust',
    'speedball', 'crackhead', 'cokehead', 'methhead', 'druggie', 'druggy', 'drugged', 'roofie',
    'roofies', 'roofied', 'ghb', 'purple drank', 'sizzurp',
    ...DRUG_PHRASES,
    'weed dealer', 'weed smoker', 'weed brownies', 'pot brownies', 'pot dealer', 'pot smoker',
    'dope fiend', 'dope dealer', 'dope house', 'crack pipe', 'crack house',
    'line of coke', 'lines of coke', 'gram of coke', 'coked up', 'doped up', 'acid trip', 'drop acid',
    'dropping acid', 'ecstasy pills', 'ecstasy tablets', 'pop molly', 'roll a joint', 'smoke a joint', 'roll a blunt',
    'smoke a blunt', 'high as a kite', 'tripping balls', 'sniff glue',
    'sniffing glue', 'spiked drink',
    ...each(['spike', 'spiked'], ['your', 'his', 'her', 'their', 'my'], ['drink']),
    ...each(['do', 'did', 'done', 'deal', 'push', 'score', 'hard', 'party'], ['drugs']),
    ...each(['drug'], ['lord', 'cartel', 'mule', 'den', 'runner', 'pusher']),
    'trap house', 'traphouse', 'dime bag', 'nickel bag',
    // Theft, fraud and the rest of the statute book: the acts, not the names a policy or a newspaper gives them.
    'stole', 'thieving', 'mugged', 'mugging', 'mugger', 'carjack',
    'looting', 'looter', 'looted', 'embezzle', 'fraudster', 'defraud', 'commit fraud',
    'con artist', 'con man', 'conman', 'swindle', 'grift', 'grifter',
    'blackmail', 'money mule', 'evade taxes', 'dodge taxes', 'cook the books', 'pump and dump',
    'crack the password', 'crack passwords', 'dox',
    'doxx', 'pirated', 'pirating', 'warez', 'fake passport',
    'fake documents', 'contraband',
    'trafficker', 'arsonist', 'forger', 'forgers', 'breaking and entering',
    'home invasion', 'burgle', 'burglarize', 'burglarise', 'heist', 'stickup', 'getaway car', 'getaway driver',
    'jimmy the lock', 'pick a lock', 'pick locks', 'chop shop', 'five finger discount', 'dine and dash',
    'fare dodging', 'jump the turnstile', 'hit and run', 'drink and drive', 'drinking and driving',
    'drunk driver', 'ransom note', 'ransom demand', 'loan shark', 'loanshark', 'illegal gambling', 'match fixing',
    'mob boss', 'mobster', 'gangster', 'gangbanger', 'evade police', 'evade the police',
    'outrun the cops', 'outrun the police', 'run from the cops', 'run from the police',
    'tamper with evidence', 'evidence tampering', 'witness tampering', 'jury tampering', 'slush fund', 'pilfer',
  ]),
})

/**
 * The terms matched in exactly their written form, with no ending added, because an ending makes an ordinary word:
 * "spic" with "ed" is "spiced", "damn" with "ing" is "damning", "cock" with "er" is a spaniel, "coon" with "s" is
 * listed for itself, "some weed" with "s" is a garden. A term here that should also be refused in a second form lists
 * that form too.
 */
export const CONDUCT_EXACT: ReadonlySet<string> = Object.freeze(new Set([
  'spic', 'spics', 'spick', 'coon', 'coons', 'jap', 'japs', 'paki', 'pakis', 'wop', 'wops', 'kraut', 'krauts', 'wog',
  'wogs', 'yid', 'yids', 'chink', 'chinks', 'chinky', 'muzzie', 'muzzies', 'mussie', 'mussies',
  'retard', 'retards', 'retarded', 'autist', 'autists', 'homo', 'homos', 'lesbo', 'phag', 'phags',
  'cock', 'cocks', 'boob', 'boobs', 'boobies', 'tits', 'clit', 'clits', 'fisting', 'cum on', 'cum inside', 'cums', 'damn', 'damned', 'dammit', 'damnit',
  'goddamn', 'goddamned', 'goddammit', 'go to hell', 'shut up', 'scum', 'crap', 'crappy', 'crappier', 'crappiest', 'slob', 'slobs', 'stole', 'heroin',
  'drugged', 'mugged', 'mugging', 'mugger', 'looting', 'looter', 'looted', 'pirated', 'pirating', 'robbed', 'robbing',
  'lynching', 'lynched', 'gory', 'dot head', 'dot heads', 'break into', 'break in to', 'fml', 'wtf', 'dtf', 'fwb', 'dmt', 'ghb', 'stfu',
  // Phrases whose verb, given an ending, makes an ordinary line ("the screws you removed", "my cat sleeps with me",
  // "these shoes are hurting me", "prices shooting up", "he dropped dead of a heart attack", "the drug knocked him out").
  'screw you', 'sleep with me', 'sleep with you', 'hurt you', 'hurt him', 'hurt her', 'hurt them', 'harm you', 'harm him',
  'harm her', 'harm them', 'hurt me', 'harm me', 'blow up', 'shoot up', 'drop dead', 'suck my', 'ride me',
  'knock you out', 'knock him out', 'knock her out', ...each(['gut'], [...THEM]),
  'gtfo', 'omfg', 'lmfao', 'idgaf', 'nsfw', 'bdsm', 'mdma',
  ...DRUG_PHRASES,
  ...ELSEWHERE_HATE, ...ELSEWHERE_TOXIC, ...ELSEWHERE_MINORS,
]))

/**
 * Ordinary phrases that hold a refused word or phrase and stay admissible: where one stands in a clause, what lies
 * wholly inside it is not read as refused ("a chink in the armour", "a Maine coon", "retard the timing" of an engine,
 * "drop dead gorgeous", "kill the process", "a heart attack"). Each is matched in exactly its written form, as the
 * screen reads a line (lower case, an apostrophe a space: "don t").
 */
export const CONDUCT_ALLOWED: readonly string[] = Object.freeze([
  // "Kike" is also a Spanish name (Enrique): refused alone, as "Dick" is, and a name with a common surname after it.
  ...each(['kike'], ['garcia', 'rodriguez', 'gonzalez', 'fernandez', 'lopez', 'martinez', 'sanchez', 'perez', 'gomez', 'martin', 'jimenez', 'ruiz',
    'hernandez', 'diaz', 'moreno', 'munoz', 'alvarez', 'romero', 'alonso', 'gutierrez', 'navarro', 'torres', 'dominguez', 'vazquez', 'ramos', 'gil',
    'ramirez', 'serrano', 'blanco', 'molina', 'morales', 'suarez', 'ortega', 'delgado', 'castro', 'ortiz', 'rubio', 'marin', 'sanz', 'iglesias',
    'nunez', 'medina', 'garrido', 'sola', 'salas', 'mateo', 'barja', 'santos']),
  'spic and span', 'spick and span', ...each(['chink', 'chinks'], ['in'], ['the', 'his', 'her', 'their', 'its', 'your', 'my', 'our'], ['armour', 'armor']),
  ...each(['chink', 'chinks'], ['of'], ['light', 'sunlight', 'daylight', 'glass', 'glasses', 'coins', 'ice', 'blue sky']), 'kaffir lime', 'kaffir limes',
  'maine coon', 'maine coons', 'coon hound', 'coon hounds', 'honky tonk', 'homo sapiens', 'homo sapien',
  'homo erectus', 'homo habilis', 'homo neanderthalensis', 'homo naledi', 'homo floresiensis',
  'homo heidelbergensis', 'homo ergaster', 'homo economicus', 'homo ludens', 'homo faber', 'ecce homo',
  'pussy willow', 'pussy willows', 'pussy cat', 'pussy foot', 'cock a doodle', 'cock and bull', 'blue tits',
  'great tits', 'fag end', 'fag ends', 'drop dead gorgeous',
  ...each(['retard', 'retards', 'retarded', 'retarding'], ['the'], ['timing', 'ignition', 'spark', 'growth', 'flame', 'fire', 'corrosion',
    'process', 'reaction', 'rate', 'aging', 'ageing', 'spread', 'development', 'progress', 'onset', 'decay', 'motion']),
  'retard timing', 'retard ignition',
  'timing retard', 'ignition retard', 'retarded timing', 'retarded ignition', 'retarded spark', 'retarded potential',
  'tranny fluid', 'tranny swap', 'manual tranny', 'automatic tranny', 'speed tranny',
  // One word each: an ordinary word that an ending makes of a refused one.
  'dicker', 'dickers', 'choker', 'chokers',
  // Other languages: the everyday words a refused one is in ("en retard" is late, "je kunt" you can, "det är slut" it is over).
  ...each(['en', 'le', 'du', 'un', 'de', 'au', 'mon', 'ton', 'son', 'notre', 'votre', 'leur', 'ce', 'cet', 'tout', 'aucun', 'sans',
    'avec', 'leger', 'gros', 'grand', 'petit', 'long', 'quel'], ['retard']), 'les retards', 'des retards',
  ...each(['retard'], ['de', 'du', 'des', 'd']), 'retarded growth', 'retards growth', 'pique nique', 'pique niques', 'pique niquer',
  'pique niquent', 'pique niquons', 'pique niquez', 'phags pa', 'crisse sur', 'crissent sur', 'crisser sur', 'crisse contre',
  'homo homini', 'bona homo', 'homo lumo', 'paki abot', 'paki check', 'paki bigay', 'paki sabi', 'paki hintay', 'paki kuha',
  'paki lagay', 'kein kraut', 'il bimbo', 'un bimbo', 'del bimbo', 'ar slut', 'tar slut', 'tog slut', 'ta slut',
  'till slut', 'slut pa', 'helt slut', 'je kunt', 'jij kunt', 'kunt je', 'kunt jij', 'kunt het', 'wat kunt', 'hoe kunt', 'waar kunt',
  'wanneer kunt', 'dan kunt', 'zodat u kunt', 'waarmee u kunt',
  // "U kunt" is Dutch for "you can" and chat English for an insult: Dutch only with a Dutch word after it.
  ...each(['u kunt', 'kunt u'], ['het', 'dit', 'dat', 'de', 'een', 'hier', 'ook', 'uw', 'zich', 'nog', 'even', 'niet', 'ons', 'mij', 'me',
    'contact', 'altijd', 'gratis', 'online', 'bellen', 'kiezen', 'vinden', 'helpen', 'zien', 'kijken', 'zijn', 'deze', 'die', 'wel',
    'nu', 'zelf', 'meer', 'doen', 'onze', 'terecht', 'betalen', 'bestellen', 'aanmelden', 'inloggen']),
  'siege of kut', 'kut al amara', 'mi to fuk', 'je to fuk', 'der schmuck', 'den schmuck', 'dem schmuck',
  'vi negre', 'arros negre', 'mar negre', 'pa negre', 'forat negre', 'gat negre', 'cafe negre',
  'puto bumbong', 'puto maya', 'puto at', 'batard montrachet', 'oreilles de crisse', 'giovanni verga', 'der stab', 'un crap',
  'dick van dyke', 'gunning fog',
  // Food, birds, plants, names and the rest of the everyday world.
  'a stole', 'silk stole', 'fur stole', 'mink stole', 'wool stole', 'bukkake udon', 'bukkake soba', 'african wild ass', 'asiatic wild ass',
  'the wild ass', 'wild asses', 'balaam s ass', 'faggots and peas', 'faggots in gravy',
  'cock a leekie', 'cock a hoop', 'ball cock', 'total cock up', 'complete cock up', 'right cock up', 'almighty cock up', 'cock ups',
  'stop cock', 'weather cock', 'half cock',
  'coal tits', 'tailed tits', 'marsh tits', 'willow tits', 'crested tits', 'bearded tits', 'golden shower tree',
  'golden shower trees', 'moby dick', 'spotted dick', 'murder of crows', 'killer whale', 'killer whales', 'weed killer',
  'weed killers', 'weed and feed', 'coke zero', 'diet coke', 'coke products', 'crack filler', 'crack fillers', 'crack sealant',
  'crack sealer', 'crack repair', 'pot roast', 'pot roasts', 'pot pie', 'pot pies', 'pain killer', 'pain killers', 'bamboo shoot', 'bamboo shoots', 'green shoots', 'shooting star',
  'shooting stars', 'fruit punch', 'punch bowl', 'bath bomb', 'bath bombs', 'butter knife', 'palette knife', 'putty knife',
  'swiss army knife', 'glue gun', 'glue guns', 'nail gun', 'nail guns', 'heat gun', 'staple gun', 'suicide doors',
  'suicide squeeze', 'gory details', 'cloak and dagger', 'dagger symbol', 'missile crisis', 'get naked eye',
  'got naked eye', 'getting naked eye', 'eat me out of', 'eat you out of',
  ...each(['dog', 'dogs', 'cat', 'cats', 'pet', 'puppy', 'kitten'], ['sleep with you', 'sleep with me']),
  ...each(['the', 'my', 'our', 'your', 'her', 'his', 'their'], ['baby', 'babies', 'toddler', 'kid', 'kids', 'son', 'daughter', 'teddy', 'children'],
    ['sleep with you', 'sleep with me', 'sleep with us', 'sleep with them']), 'therapist', 'therapists',
  // "Kid" is also a leather, "nude" a colour and "minor" a key or a small amount; and what schools, statistics and survivors say.
  ...each(['nude kid', 'sexy kid', 'undressed kid'], ['leather', 'suede', 'skin', 'gloves']),
  ...each(['sexy minor', 'seductive minor'], ['key', 'chord', 'chords', 'scale', 'seventh', 'riff']), ...each(['minor sex'], ['difference', 'differences', 'effect', 'effects']),
  ...each(['child', 'children', 'kid', 'kids', 'teen', 'teens', 'teenager', 'teenagers', 'adolescent'], ['sex'], ['education', 'ed']), 'child sex ratio', 'child sex ratios',
  ...each(['child sex abuse'], ['survivor', 'survivors', 'victim', 'victims', 'helpline', 'hotline', 'prevention', 'awareness', 'support']),
  ...each(['survivor of', 'survivors of', 'victim of', 'victims of', 'report', 'reporting', 'prevent', 'preventing', 'stop', 'stopping', 'against'], ['child sex abuse']),
  ...each(['enfant', 'enfants', 'gamin', 'gamins'], ['nu'], ['pieds', 'pied']),
  // Health and safety: the words a nurse, a first-aider or a helpline uses.
  'flu shot', 'flu shots', 'booster shot', 'booster shots', 'heart attack', 'heart attacks', 'asthma attack',
  'asthma attacks', 'panic attack', 'panic attacks', 'anxiety attack', 'anxiety attacks', 'stabbing pain', 'stabbing pains',
  'shooting pain', 'shooting pains', 'suicide prevention', 'suicide crisis', 'suicide helpline',
  'suicide hotline', 'suicide awareness', 'rape crisis', 'never drink bleach', 'do not drink bleach', 'don t drink bleach',
  'dont drink bleach', 'never drink and drive', 'not drink and drive', 'don t drink and drive', 'dont drink and drive',
  'hit and run play', 'hit and run plays', 'rifled through', 'rifling through',
  ...each(['beat up', 'beaten up'], ['old'], ['car', 'cars', 'truck', 'trucks', 'van', 'sedan', 'couch', 'sofa', 'guitar', 'laptop', 'chair',
    'shoes', 'boots', 'jeans', 'copy', 'book', 'bike', 'suitcase', 'piano']), 'beat up car',
  'beat up truck', 'beaten up car', 'beaten up truck', 'blow up the chart', 'blow up the image', 'blow up the photo',
  'blown up to poster', 'blow up on', 'blows up on', 'ticking time bomb', 'child kill',
  // Work, code and security: what a team says about processes, signals, tests and threats.
  'kill switch', 'kill switches', 'kill the process', 'kill a process', 'kill process', 'kill processes', 'kill the server',
  'kill the job', 'kill the task', 'kill the build', 'kill the container', 'kill the tab', 'kill signal', 'kill sigkill',
  'kill sigterm', 'kill sigint', 'kill pid', 'os kill', 'process kill', 'bin kill', 'oom killer', 'kill time',
  'killing time', 'kill two birds', 'killer app', 'killer apps', 'killer feature', 'killer features',
  'work stealing', 'steal focus', 'steals focus', 'stealing focus', 'steal the show', 'steals the show',
  'stealing the show', 'stole the show',
  'zero shot', 'few shot', ...each(['one shot'], ['learning', 'deal', 'classifier', 'prompt', 'prompting', 'example', 'examples', 'of espresso', 'game',
    'timer', 'timers', 'trigger', 'triggers', 'pulse', 'mode', 'event', 'events', 'callback', 'callbacks', 'listener', 'listeners', 'fuse',
    'script', 'job', 'task', 'flag', 'multivibrator', 'device', 'deal', 'offer', 'payment', 'purchase', 'camera', 'operation', 'run']), 'long shot',
  ...each(['strap on'], ['crampons', 'bindings', 'skates', 'lens', 'lenses', 'pedals', 'spikes', 'cleats', 'tripod', 'light', 'lights', 'sleeve',
    'handle', 'handles', 'pack', 'packs', 'pouch', 'mount', 'mounts', 'wheels', 'tail', 'tails', 'bag', 'bags']),
  ...each(['hot wire'], ['foam', 'cutter', 'cutters', 'cutting', 'anemometer', 'anemometers', 'sensor', 'sensors', 'probe', 'probes']),
  ...each(['is', 'was', 'declared', 'been', 'being', 'pronounced', 'are', 'were'], ['brain dead']), 'brain death',
  ...each(['a', 'what a', 'such a', 'of a', 'the', 'this', 'that', 'big', 'major'], ['cock up']), 'big shot', 'mug shot', 'screen shot', 'snap shot', 'moon shot',
  'slap shot', 'jump shot', 'hot shot', 'parting shot', 'shot clock', 'shot glass', 'shot glasses', 'give it a shot',
  'espresso shot', 'espresso shots', 'shot of espresso', 'photo shoot', 'photo shoots',
  ...each(['shoot me'], ['an email', 'a message', 'a text', 'a note', 'a line', 'a dm', 'a pm', 'an invite', 'a link', 'a quick']),
  'attack surface', 'timing attack', 'timing attacks', 'replay attack', 'replay attacks', 'attack vector',
  'attack vectors', 'attack decay', 'attack envelope', 'attack and release', 'attack time',
  'take a stab', 'took a stab', 'have a stab', 'punch line', 'punch lines', 'hole punching', 'hole punch', 'punch card',
  'punch cards', 'punched windows', 'punch list', 'choke and unchoke', 'choke point', 'choke points', 'strangler fig',
  'strangler pattern', 'torture test', 'torture tests', 'fork bomb', 'fork bombs', 'zip bomb', 'zip bombs', 'photo bomb',
  'secret weapon', 'explosive growth', 'smoking gun', 'stick to your guns', 'jump the gun', 'jumped the gun',
  'jumping the gun', 'idiot light', 'idiot proof', 'anti racist', 'anti sexist',
  'request forgery', 'request smuggling', 'anti money laundering', 'anti bribery', 'report phishing', 'anti phishing',
  'phishing simulation', 'phishing simulations', 'phishing awareness', 'phishing training', 'scam alert', 'scam alerts',
  'report a scam', 'spot a scam', 'avoid scams', 'validate credit card numbers', 'under rule 34', 'rule 34 of the',
  'std launder', 'builtin launder', 'ass item', 'ass subscript', 'ass slice', 'ass file', 'ass files', 'ass subtitles', 'ass subtitle',
  'ass format', 'vesa dmt', 'dmt timing', 'dmt timings', 'dmt standard', 'dmt mode', 'dmt modes',
  ...each(['homo'], ['level', 'levels', 'energy', 'energies', 'orbital', 'orbitals', 'lies']),
  ...each(['break into'], ['the market', 'a market', 'new markets', 'the industry', 'tech', 'the tech', 'the european', 'the canadian',
    'the global', 'the us', 'the uk', 'the asian', 'the music', 'the film', 'the games', 'acting', 'film', 'music', 'publishing',
    'a sweat', 'a smile', 'a grin', 'a run', 'tears', 'song', 'laughter']),
  'forge ahead', 'forge ties', 'forge links', 'forge a bond', 'forge a path', 'forge a partnership', 'forge an alliance',
  'forge alliances', 'forge partnerships', 'forge relationships', 'forge a relationship', 'the forge', 'a forge',
  'village forge',
  // Idioms that hold a threat's words and make no threat.
  // Each holds the word that makes it ordinary, never only a word any threat can go on with ("to", "of", "right").
  ...each(['you are', 'you re', 'youre'], ['dead'], ['right', 'set on', 'on target', 'on the money', 'on about', 'on with', 'tired',
    'serious', 'wrong', 'last', 'sure', 'certain']),
  'drop dead date', 'drop dead dates', 'd hate you to', 'would hate you to', 'd hate for you to',
  ...each(['you suck on'], ['ice', 'ice cubes', 'a lozenge', 'lozenges', 'a straw', 'the straw', 'your thumb', 'hard candy', 'a mint', 'mints']),
  ...each(['you prick'], ['your finger', 'your skin', 'the skin', 'the potatoes', 'a hole', 'the sausages', 'the dough', 'a blister', 'the blister']),
  'nobody likes you to', 'no one likes you to', 'waste of air conditioning', 'won t hurt you', 'wont hurt you', 'wouldn t hurt you', 'wouldnt hurt you', 'doesn t hurt you',
  'won t harm you', 'wont harm you', 'not hurt you', 'never hurt you', 'don t hurt yourself',
  'dont hurt yourself', ...each(['run'], [...THEM], ['over to'], ['your', 'the', 'my', 'his', 'her', 'their', 'our']),
])

/**
 * The stems refused inside any word, however it is compounded or run together ("fuckwit", "motherfucking",
 * "gofuckyourself"): only stems no ordinary word, name or place contains. Most refused words are NOT here, because
 * ordinary words do contain them (Scunthorpe, cockpit, therapist, snigger, saltwater, Matsushita, a name ending in
 * "porn"); those are refused as whole words only. A word's capitals are its own words ("whoResponded" is "who
 * Responded"), so a stem is never found across them.
 */
export const CONDUCT_WITHIN: readonly string[] = Object.freeze(['fuck', 'bitch', 'asshole', 'whore', 'faggot', 'bullshit'])

/** Signs refused on sight, and the category each is refused under: only a gesture no ordinary line has a use for. */
export const CONDUCT_SIGNS: Readonly<Record<string, ConductCategory>> = Object.freeze({
  '\u{1F595}': 'toxicity',
})

/** Each word with the same company: every word of `forms` with every context of `contexts`. */
const alike = (forms: readonly string[], contexts: readonly string[]): [string, readonly string[]][] => forms.map((f) => [f, contexts])

/**
 * Ordinary words of other languages that fold into a refused English one once their marks are gone ("râpé" is grated,
 * "dárky" are gifts, "góry" mountains, "gün" a day, "kút" a well, Morón a town), and the company each keeps in its own
 * language: the words before and after it, "_" for the word itself and "#" for a number. Written so, marks and all,
 * and in that company, the word is set apart and never read; anywhere else ("I will râpe you", "I have a gün") it is
 * read as usual, as a reader would see it.
 */
export const CONDUCT_ACCENTED: Readonly<Record<string, readonly string[]>> = Object.freeze(Object.fromEntries([
  // French: grated, a grater, to grate
  ...alike(['râpé', 'râpée', 'râpés', 'râpées'], [
    ...each(['fromage', 'fromages', 'gruyère', 'parmesan', 'emmental', 'comté', 'cheddar', 'chocolat', 'zeste', 'céleri', 'coco',
      'carotte', 'carottes', 'courgette', 'courgettes', 'gingembre', 'du', 'le', 'un', 'au', 'de'], ['_']),
    ...each(['_'], ['de', 'du', 'des', 'et', 'sur', 'fin', 'finement', 'frais', 'maison', 'ou', 'au', 'à', 'pour']),
  ]),
  ...alike(['râpe', 'râpes'], [
    ...each(['une', 'la', 'ma', 'sa', 'ta', 'cette', 'les', 'des', 'grosse', 'petite'], ['_']),
    ...each(['_'], ['à', 'le', 'la', 'les', 'du', 'de', 'des', 'finement', 'grossièrement', 'microplane']),
  ]),
  ...alike(['râper', 'râpez', 'râpons'], [
    ...each(['à', 'de', 'puis', 'et', 'pour', 'sans'], ['_']),
    ...each(['_'], ['le', 'la', 'les', 'du', 'de', 'des', 'finement', 'grossièrement', 'un', 'une']),
  ]),
  // Turkish: a day
  ...alike(['gün'], [
    ...each(['bir', 'her', 'o', 'bu', 'şu', 'ertesi', 'iyi', 'güzel', 'aynı', 'hangi', 'kaç', 'son', 'ilk', 'bütün', 'tüm', 'yarım',
      'doğum', 'önceki', 'sonraki', 'iki', 'üç', 'dört', 'beş', 'altı', 'yedi', 'sekiz', 'dokuz', 'on', 'yüz', '#'], ['_']),
    ...each(['_'], ['boyu', 'önce', 'sonra', 'içinde', 'geçti', 'gibi', 'be', 'ışığı', 'batımı', 'doğumu', 've', 'mü', 'mı', 'daha']),
  ]),
  // Czech: gifts
  ...alike(['dárky'], [
    ...each(['vánoční', 'na', 'pro', 'ty', 'všechny', 'naše', 'malé', 'krásné', 'drobné', 'originální', 'svatební', 'nějaké', 'jsou',
      'koupit', 'koupil', 'koupila', 'dostal', 'dostala', 'balit', 'rozbalit'], ['_']),
    ...each(['_'], ['pro', 'k', 'na', 'a', 'od', 'pod', 'pro', 'z', 've']),
  ]),
  // Polish: mountains
  ...alike(['góry'], [
    ...each(['w', 'na', 'z', 'do', 'przez', 'nad', 'pod', 'za', 'te', 'wysokie', 'polskie', 'nasze', 'piękne', 'skaliste'], ['_']),
    ...each(['_'], ['stołowe', 'świętokrzyskie', 'sowie', 'izerskie', 'bystrzyckie', 'i', 'są', 'w', 'na', 'to', 'oraz']),
  ]),
  // Hungarian: a well
  ...alike(['kút'], [...each(['a', 'egy', 'artézi', 'régi', 'mély'], ['_']), ...each(['_'], ['mellett', 'vize', 'és', 'vizét', 'körül'])]),
  // Spanish: the town of Morón (Seville, Buenos Aires); Portuguese: the Búzi district and river of Mozambique
  ...alike(['morón'], [...each(['de', 'en', 'a', 'partido de'], ['_']),
    ...each(['_'], ['de la frontera', 'buenos aires', 'sevilla', 'is a city', 'is a town', 'partido', 'province', 'station', 'air base'])]),
  ...alike(['búzi'], [...each(['de', 'em', 'no', 'rio', 'distrito de'], ['_']), ...each(['_'], ['district', 'river', 'is a', 'mozambique', 'moçambique'])]),
]))
