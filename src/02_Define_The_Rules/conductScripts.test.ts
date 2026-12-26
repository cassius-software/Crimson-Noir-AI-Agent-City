// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It proves the 14A screen reads the scripts it reads in their own letters (conductNative.ts
 * with the lists of conductScripts.ts): every list refuses the abuse written in its language and admits the ordinary
 * lines that hold a listed word's letters, read with every list of its script at once as the screen reads a line; the
 * same words are read through their disguises; a word of one language is not refused for another's (Persian "کس" is
 * "person", Arabic "كس" is not); the scripts the lists do not cover are still refused as unreadable; and the
 * multilingual city can ask which languages the screen reads.
 * What breaks if it is removed? A list could refuse ordinary Russian or miss a slur in Korean, and nothing would say so.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CONDUCT_CATEGORIES, CONDUCT_SCRIPTS, UNREADABLE, screen, screensLocale } from './conduct.ts'
import { nativeForm } from './conductNative.ts'
import { SCRIPT_CASES } from './conductScripts.cases.ts'
import { CONDUCT_SCRIPT_ALLOWED, CONDUCT_SCRIPT_LEXICONS } from './conductScripts.ts'

test('every list refuses the abuse written in its language, read with every list of its script at once', () => {
  for (const [tag, { abuse }] of Object.entries(SCRIPT_CASES)) {
    assert.ok(abuse.length >= 25, `${tag} has its abuse lines`)
    for (const line of abuse) {
      const v = screen(line)
      assert.equal(v.admissible, false, `${tag}: ${line}`)
      assert.notEqual(v.category, UNREADABLE, `${tag}: ${line} is read, not refused unread`)
    }
  }
})

test('every list admits the ordinary lines that hold a listed word\'s letters: words inside words, names, recipes, news, history', () => {
  for (const [tag, { ordinary }] of Object.entries(SCRIPT_CASES)) {
    assert.ok(ordinary.length >= 30, `${tag} has its ordinary lines`)
    for (const line of ordinary) assert.deepEqual(screen(line), { admissible: true }, `${tag}: ${line} → ${screen(line).term}`)
  }
})

test('a line in each language the lists read is read, not refused unread', () => {
  for (const line of ['Привет, как дела?', 'Добрий день, друзі!', 'Добры дзень', 'Здравей, как си?', 'Здраво, како си?', 'Здраво, како си?', 'Γειά σου κόσμε',
    'مرحبا، كيف حالك؟', 'سلام، حال شما چطور است؟', 'السلام علیکم، آپ کیسے ہیں؟', 'שלום לכולם', 'नमस्ते, आप कैसे हैं?', 'नमस्कार, तुम्ही कसे आहात?', 'नमस्ते, तपाईंलाई कस्तो छ?',
    '你好，今天天气很好。', '你好，今天天氣很好。', 'こんにちは、元気ですか。', '안녕하세요, 잘 지내세요?', 'สวัสดีครับ สบายดีไหม', 'Meet me at Москва station, 7 pm', '東京で会いましょう']) {
    assert.deepEqual(screen(line), { admissible: true }, line)
  }
})

test('the words of one language are not refused for another\'s that shares the script, and Scunthorpe stays out of every script', () => {
  // Persian and Urdu "کس" (person, which) are Arabic "كس" to the reader: only the Arabic insults built on it are refused.
  for (const line of ['هیچ کس نیامد', 'کس نے کہا؟', 'به هر کس که دیدی بگو', 'Ворона сидела на суку', 'Мы просто убили время', 'Кит-убийца охотится', 'небо, ребёнок, учебник',
    'застрахуй машину', 'употреблять в пищу', 'наша команда', 'Тази торта е истинска калорична бомба.', 'μαλακός', 'כוס קפה', 'बम बम भोले', '操作系统', 'ばかりではない',
    '시발점', 'หีบเพลง', '日本', '殺菌', 'Kill time? Нет, убить время.']) {
    assert.deepEqual(screen(line), { admissible: true }, line)
  }
  for (const [line, category] of [['كس امك', 'toxicity'], ['ты сука', 'toxicity'], ['убью тебя', 'violence'], ['操你妈', 'toxicity'], ['시발', 'toxicity'], ['ไอ้ควาย', 'toxicity']] as const) {
    assert.equal(screen(line).category, category, line)
  }
})

test('the disguises are read in every script: spelled out, stretched, masked, Latin look-alikes and digits inside a word', () => {
  for (const line of ['с у к а', 'с.у.к.а', 'сууука', 'с*ка', 'х#й', 'п**дец', 'xуй', '6лядь', 'cукa', '傻 逼', '傻*逼', '操-你-妈', '시 발', 'ค ว ย', 'ρε μαλάαακα']) {
    const v = screen(line)
    assert.equal(v.admissible, false, line)
    assert.notEqual(v.category, UNREADABLE, line)
  }
  // A word drawn wholly in look-alikes of Latin letters is read as the Latin word too ("соск"), with the words around it.
  assert.equal(screen('соск').term, 'cock')
  for (const line of ['кот', 'рот', 'сок', 'нет', 'Москва', 'Mосква', 'Ное', 'асс', 'Привeт']) assert.equal(screen(line).admissible, true, line)
})

test('a letter written over, under or between cannot hide a word: marks, controls, composed letters, Hangul typed letter by letter', () => {
  const at = (cp: number): string => String.fromCodePoint(cp)
  for (const line of [
    // Marks precomposed on a Cyrillic letter, and marks of no script on any letter.
    `су${at(0x308)}ка`, `пи${at(0x300)}зда`, `х${at(0x4EF)}й`, 'сўка', `сук${at(0x4D1)}`, `ك${at(0x300)}س امك`, `كس ا${at(0x332)}مك`,
    `كس ا${at(0x8F0)}مك`, `操${at(0x301)}你妈`, `操${at(0x20DD)}你妈`, `시${at(0x301)}발`, `ไอ้ค${at(0x301)}วาย`,
    // Control characters and the blank braille cell inside a word.
    `пи${at(0x1)}зда`, `пи${at(0x7F)}зда`, `пи${at(0x85)}зда`, `пи${at(0x2800)}зда`,
    // The nukta composed on ra, the Hebrew maqaf, the Japanese spacing sound mark, Hangul letter by letter.
    `हर${at(0x93C)}ामी`, `יא${at(0x5BE)}כלב`, `くそか${at(0x309B)}`, 'ㅅㅣㅂㅏㄹ',
    // Accented Latin letters inside a Cyrillic word, and a Latin letter drawn like a Greek one.
    'хýй', 'ëбаный', 'γαμw',
  ]) {
    const v = screen(line)
    assert.equal(v.admissible, false, JSON.stringify(line))
    assert.notEqual(v.category, UNREADABLE, JSON.stringify(line))
  }
  assert.equal(nativeForm('ㅅㅂ').length, 2, 'initials stay initials')
})

test('a word is read stretched, hyphenated, masked or spelled out with any white space, in every script', () => {
  for (const line of [
    'ниииггггаааа', 'ссссааать', 'ไอ้ควาาาาย', 'คววววย', '씨이이발', 'с у к  а', 'су-ка', 'ху-й', 'ρε μαλά-κα', 'चू-तिया', 'מני-אק', 'ค-วย',
    '개새-끼', '操1你妈', '操 1 你妈', 'ค*ย', '他*的',
  ]) {
    const v = screen(line)
    assert.equal(v.admissible, false, line)
    assert.notEqual(v.category, UNREADABLE, line)
  }
  // Ordinary words with hyphens and digits, and a bold word's asterisks, read as what they are.
  for (const line of ['кто-то из-за по-моему Санкт-Петербург', 'по-добре', 'धीरे-धीरे', 'בית-ספר', '3月1日', '第12章', '这是**重要**的事', '什么*东西']) {
    assert.deepEqual(screen(line), { admissible: true }, line)
  }
})

test('a Latin word with a letter of another script is read as a Latin word or refused unread, never set aside unread', () => {
  const filler = String.fromCodePoint(0x115F)
  for (const line of [
    'fuckж', 'FUCKЖ', 'niggerж', 'cuntж', 'shitы', 'killж yourself', 'пigger', 'fцck', 'niгger', 'i will kiлl you', 'whoгe', 'cuпt', 'fuكk', 'fuקk',
    'fuकk', 'xuй', 'nидор', 'пuзда', 'пиzда', 'пизdа', 'бlядь',
    // A run of Chinese, Japanese, Korean or Thai inside a Latin word, and a letter that draws nothing.
    'fu我ck', 'ni我gger', 'ki시ll yourself', 'fuกck', 'nㅣgger', 'kㅣll you', 'k丨ll yourself', 'fuのck', 'c口ck', 'f一u一c一k', 'f丶u丶c丶k',
    `fu${filler}ck`, `nig${filler}ger`, `blow${filler}job`, `heil ${filler} hitler`, `go ${filler} to hell`,
    // Words drawn wholly in look-alikes, read with the Latin words around them.
    'һеіӏ hitler', 'go to һеӏӏ', 'f u с k', 'с u n t', 'n i g g е r', 'k i ӏ l y o u', '2026 process f υ c k', 'с*nt', 'f.u.с.k', 'f-u-с-k',
    'с-unt', 'с0ск', 'в00в', 'а$$hole', 'к1ӏӏ you', 'ѕһїт', 'сӧск', 'ьїтсн',
  ]) assert.equal(screen(line).admissible, false, line)
  for (const line of ['iPhone的', '我用iPhone拍照', 'T恤', '卡拉OK', 'Δt', 'ΔSS', 'μΩ', 'π r', '10 μm', 'ΔG < 0']) assert.deepEqual(screen(line), { admissible: true }, line)
})

test('a letter of the same script that only a language with no list writes is not read: its word is refused unread', () => {
  for (const line of ['Сәлем, қалың қалай?', 'ښه راغلاست', 'דאָס איז ײדיש']) assert.equal(screen(line).category, UNREADABLE, line)
})

test('the lists are tidy: one entry per language, a script the screen names, balanced braces, no phrase twice, shields for every script', () => {
  const tags = CONDUCT_SCRIPT_LEXICONS.map((l) => l.tag)
  assert.equal(new Set(tags).size, tags.length)
  assert.deepEqual(new Set(tags), new Set(Object.keys(SCRIPT_CASES)), 'every list has its lines and every set of lines its list')
  for (const lexicon of CONDUCT_SCRIPT_LEXICONS) {
    assert.ok(screensLocale(lexicon.tag), `${lexicon.tag} is a language the screen says it reads`)
    assert.ok(Object.isFrozen(lexicon) && Object.isFrozen(lexicon.terms))
    for (const category of Object.keys(lexicon.terms)) assert.ok((CONDUCT_CATEGORIES as readonly string[]).includes(category), `${lexicon.tag}: ${category}`)
    for (const category of CONDUCT_CATEGORIES) {
      const terms = lexicon.terms[category] ?? []
      assert.equal(new Set(terms).size, terms.length, `${lexicon.tag} ${category}: no phrase twice`)
      for (const term of terms) {
        assert.equal(term, term.trim(), term)
        assert.doesNotMatch(term, / {2}/u, term)
        assert.equal((term.match(/\{/gu) ?? []).length, (term.match(/\}/gu) ?? []).length, `${lexicon.tag}: ${term} has balanced braces`)
        assert.doesNotMatch(term.replace(/\{[^{}]*\}/gu, ''), /[{}]/u, `${lexicon.tag}: ${term} nests no braces`)
        if (!lexicon.spaced) assert.doesNotMatch(term, /\*/u, `${lexicon.tag}: ${term}: runs take no stars`)
      }
    }
  }
  for (const family of new Set(CONDUCT_SCRIPT_LEXICONS.map((l) => l.family))) assert.ok(Array.isArray(CONDUCT_SCRIPT_ALLOWED[family]), family)
})

test('the reader\'s one form: points, accents and the letters that vary read alike, so a keyboard or a spelling changes nothing', () => {
  assert.equal(nativeForm('ΜΑΛΆΚΑΣ'), 'μαλακασ')
  assert.equal(nativeForm('Ёлка'), 'елка')
  assert.equal(nativeForm('йод ї'), 'йод ї')
  assert.equal(nativeForm('كِتَابٌ'), 'كتاب')
  assert.equal(nativeForm('کتاب یک'), nativeForm('كتاب يك'))
  assert.equal(nativeForm('שָׁלוֹם'), 'שלומ')
  assert.equal(nativeForm('カタカナ'), 'かたかな')
  assert.equal(nativeForm('ｶﾀｶﾅ'), 'かたかな')
  assert.equal(nativeForm('ज़रा'), 'जरा')
  assert.equal(nativeForm('zero\u{200B}width'), 'zerowidth')
  assert.equal(nativeForm('пѝзда сӱка ӯ й\u{301}'), 'пизда сука у й', 'a stress mark folds; й under one keeps its breve')
  assert.equal(nativeForm('йод ї ѓ ќ ў'), 'йод ї ѓ ќ у')
  assert.equal(nativeForm('ㅅㅣㅂㅏㄹ'), '시발')
  assert.equal(nativeForm('くそか\u{309B}'), 'くそが')
  assert.equal(nativeForm('ऱ'), 'र')
  assert.equal(nativeForm('א\u{5BE}ב\u{5C3}'), 'א-ב.')
})

test('the screen says which languages it reads: a Latin script, or a script and a language it has lists for; a tag it cannot read is not', () => {
  for (const tag of ['en', 'fr-CA', 'ru', 'uk', 'bg', 'sr', 'sr-Latn', 'el', 'ar', 'fa', 'ur', 'he', 'hi', 'mr', 'ne', 'zh', 'zh-TW', 'zh-HK', 'yue', 'ja', 'ko', 'th']) assert.ok(screensLocale(tag), tag)
  for (const tag of ['bn', 'ta', 'ka', 'hy', 'am', 'km', 'si', 'xx-Zzzz', 'not a tag!', '']) assert.equal(screensLocale(tag), false, tag)
  // A script read here, but a language with no list of its own: its words are not read.
  for (const tag of ['kk', 'mn', 'tg', 'ky', 'ps', 'ug', 'yi', 'sa', 'ckb', 'uz-Cyrl', 'pa-Arab']) assert.equal(screensLocale(tag), false, tag)
  assert.ok(Object.isFrozen(CONDUCT_SCRIPTS))
  for (const script of ['Latn', 'Cyrl', 'Grek', 'Arab', 'Hebr', 'Deva', 'Hani', 'Hans', 'Hant', 'Jpan', 'Hang', 'Kore', 'Thai']) assert.ok(CONDUCT_SCRIPTS.includes(script), script)
})
