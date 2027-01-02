// Copyright (c) 2026 Julian Cassius Subban
// SPDX-License-Identifier: MIT
// Auxiliary tooling of Crimson Noir OS / Agent City, open source under the MIT License (LICENSES/MIT.txt).
/**
 * Why does this file exist? It says what each of realmodel's answers is (tools/browser/smoke.mjs), in classes a
 * reader of the job's log can count: an answer with no words, a city action line on a question that asked for no
 * change, the list of city actions or other words of the system prompt read out, the question said back, a label in
 * front, the start of an earlier answer said again. Each class is read from the answer alone, the same way whatever
 * the prompt says, so a measuring run (site-model.yml's `rounds` input) counts the same classes before and after a
 * change to the prompt, each with its Wilson interval. It also reads the model file's own sampling keys from the
 * runtime's log. It is a module of its own because `npm test` never imports smoke.mjs (importing it starts a
 * browser): src/09_Cognition/realAnswers.test.ts pins it on the answers CI's runs printed.
 * Every class is recorded, never asserted: nothing here fails a check.
 * What breaks if it is removed? realmodel's flags rows, its sampling keys row and its rounds' counts; nothing in the
 * page.
 */

/** Every class an answer can be flagged with, in the order answerFlags gives them. */
export const FLAGS = Object.freeze(['no words', 'unasked line', 'catalogue', 'prompt', 'question', 'label', 'repeat'])

/** Text in lower case, each run of characters that are neither a letter nor a digit made one space. */
export const norm = (s) => String(s ?? '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

/**
 * Words of the system prompt (localCompute.ts BASE_REALITY and systemPrompt, actions.ts ACTION_RULES, the moments of
 * shortTerm.ts) that an answer to realmodel's questions has no reason to say.
 */
const PROMPT_WORDS = /\bThe actions:|\bCity actions\b|\bHH:MM\b|\b14A\b|business-casual|\btethered\b|\bright now:|\bJust before this\b|\bexpertise is exactly\b|\banswering for agent\b|\boldest first\b/i
/** Pieces of the list of city actions (actions.ts ACTION_RULES): two or more in one answer is the list read out. */
const CATALOGUE_BITS = Object.freeze([
  /\btime \d{1,2}:\d\d\b|\bHH:MM\b/i, /\brain (?:on|off)\b/i, /\blight (?:haze|exposure|sun|fill)\b|\bsun or fill\b/i,
  /\bquality (?:auto|lite|minimal|low|medium|high|ultra)\b/i, /\bcars (?:park|drive)\b/i, /\bcrowd \d/i, /\bsound (?:on|off|\d)/i,
])
/** A label in capitals in front of the answer: "GREETING:", "AGENT 72 (Design, WGSL):". */
const LABEL = /^\s*["*_]*[A-Z]{3,}\b[^:\n]{0,40}:/

/**
 * The classes `text` falls in, as an answer to `question`, in FLAGS' order (none: an empty list):
 * - 'no words': no letter or digit in it;
 * - 'unasked line': the question asked for no change (`changeAsked` false), and the answer's result `r` carries a
 *   city action line all the same, whether read (`r.act`, proposed or refused) or set aside unread (`r.unread`);
 * - 'catalogue': two or more pieces of the list of city actions, or "The actions:";
 * - 'prompt': other words of the system prompt;
 * - 'question': the question itself, or, for a question of 6 words or more, all of it but its first word when that is
 *   12 characters or more (a short question's tail, such as `it night please`, is an ordinary phrase of a reply);
 * - 'label': a label in capitals in front;
 * - 'repeat': its first 8 words (at least 5 of them) are how one of the `earlier` answers began.
 * Letters and digits are compared in lower case with everything else between them as one space.
 */
export function answerFlags(text, question, earlier = [], changeAsked = false, r = {}) {
  const said = String(text ?? '')
  const flags = []
  if (!/[\p{L}\p{N}]/u.test(said)) flags.push('no words')
  if (!changeAsked && (r?.act || r?.unread)) flags.push('unasked line')
  if (CATALOGUE_BITS.filter((re) => re.test(said)).length >= 2 || /\bThe actions:/i.test(said)) flags.push('catalogue')
  if (PROMPT_WORDS.test(said)) flags.push('prompt')
  const t = norm(said), q = norm(question), tail = q.split(' ').slice(1).join(' ')
  if (t && (t === q || (q.split(' ').length >= 6 && tail.length >= 12 && t.includes(tail)))) flags.push('question')
  if (LABEL.test(said)) flags.push('label')
  const head = t.split(' ').slice(0, 8).join(' ')
  if (head.split(' ').length >= 5 && earlier.some((e) => norm(e).startsWith(head))) flags.push('repeat')
  return flags
}

/** The normal distribution's two-sided 95% point. */
const Z95 = 1.959964

/**
 * The Wilson score interval of a share seen `k` times in `n`, at 95% (`z`): `lo` and `hi` between 0 and 1. With no
 * sample at all it is the whole range.
 */
export function wilson(k, n, z = Z95) {
  if (!(n > 0)) return { lo: 0, hi: 1 }
  const p = k / n, z2 = z * z, d = 1 + z2 / n
  const mid = (p + z2 / (2 * n)) / d
  const half = (z / d) * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))
  return { lo: Math.max(0, mid - half), hi: Math.min(1, mid + half) }
}

/** `k` of `n` as a row says it: "2/10 (Wilson 95% 5.7-51.0%)". */
export function share(k, n) {
  const { lo, hi } = wilson(k, n)
  return `${k}/${n} (Wilson 95% ${(100 * lo).toFixed(1)}-${(100 * hi).toFixed(1)}%)`
}

/** A line of llama.cpp's loader listing one of the file's keys, as the page's console echoes it (?debug). */
const LISTED_KEY = /- kv\s+\d+:\s/
/** And one of the file's own sampling keys among them: its name after general.sampling., and its value. */
const SAMPLING_KEY = /- kv\s+\d+:\s+general\.sampling\.(\S+)\s+\S+\s+=\s+(.*)$/

/**
 * The model file's own sampling keys (general.sampling.*: the sampler settings its maker wrote into it), read from
 * the loader's list of the file's keys in `lines` (a page's console): each key once with its last value, in the order
 * first listed; an empty list when the loader listed the file's keys and none of them is one. Null when `lines` hold
 * no such list at all (the runtime's log did not reach them), which says nothing of the file.
 */
export function samplingKeys(lines) {
  if (!lines.some((l) => LISTED_KEY.test(l))) return null
  const keys = new Map()
  for (const l of lines) {
    const m = SAMPLING_KEY.exec(l)
    if (m) keys.set(m[1], m[2].trim())
  }
  return [...keys].map(([key, value]) => ({ key, value }))
}

/**
 * A measuring run's counts, one for each question in the order first asked: `{ ask, line }`. `rows`: one for each
 * time a question was asked, with its name (`ask`), whether the model answered it (`answered`: the tier let it
 * through and nothing failed or stood in), whether that answer was whole and in words (`words`), its `flags`
 * (answerFlags) and the kind of its city action (`act`: 'proposed', 'refused' or none) with the line proposed
 * (`line`). The counts are over the answers the model gave, each `k/n` with its Wilson interval, a class seen in none
 * of them too; the times it was asked and gave none are said first, and the lines proposed last, each with how often.
 */
export function roundsSummary(rows) {
  const asks = [...new Set(rows.map((x) => x.ask))]
  return asks.map((ask) => {
    const of = rows.filter((x) => x.ask === ask && x.answered === true), n = of.length
    const none = rows.filter((x) => x.ask === ask).length - n
    const count = (f) => of.filter(f).length
    const parts = [
      `in words ${share(count((x) => x.words === true), n)}`,
      ...FLAGS.map((flag) => `${flag} ${share(count((x) => x.flags.includes(flag)), n)}`),
      `proposed ${share(count((x) => x.act === 'proposed'), n)}`,
      `refused ${share(count((x) => x.act === 'refused'), n)}`,
    ]
    const lines = new Map()
    for (const x of of) if (x.act === 'proposed' && x.line) lines.set(x.line, (lines.get(x.line) ?? 0) + 1)
    const proposed = lines.size === 0 ? '' : `; the lines proposed: ${[...lines].map(([l, k]) => `${l} (${k})`).join(', ')}`
    const head = `${n} answer${n === 1 ? '' : 's'}${none > 0 ? ` (and ${none} time${none === 1 ? '' : 's'} no answer)` : ''}`
    return { ask, line: `${head}; ${parts.join('; ')}${proposed}` }
  })
}
