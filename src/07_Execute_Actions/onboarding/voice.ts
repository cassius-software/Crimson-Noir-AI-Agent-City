// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is how the concierge speaks during the onboarding: in its own scripted words always, and,
 * when a model backend is configured and answers in time (the cognition router: Claude through the visitor's loopback
 * gateway, Ollama or llama.cpp on this machine), in that model's rewording of the same line for a brand-new visitor.
 * The script is shown first and stays if the model is slow, silent, errors, or answers with something too long,
 * that drops a choice the line names, or that fails the 14A screen (02_Define_The_Rules/ring0Gate.ts admitWords: the
 * one place a model's words are shown as the city's own without the operator tier, so the Zeroth Law's screen is
 * applied here), so the onboarding never waits on a model, never loses a question and never shows a refused word.
 * It is also Sloane in conversation (sloaneChat): talk on the card (intent.ts Brief.chat) put to the same mind with
 * Sloane's framing, streamed back under the same screen, never acting, and `none` with the router's reason where no
 * model answers, so the card can say so plainly instead of refusing. In the city a plain question about what the
 * person's screen shows is answered from the screen itself, and for anything else she is shown it and held to it
 * (screenNow.ts: the page's own answers, the block in her prompt, and the check that stops a reply stating a figure the
 * screen does not show). What she remembers of the person from earlier visits is set after her framing
 * (acquaintance.ts), for a model on this device only; words about that memory ("remember that ...", "forget
 * everything", "what do you remember about me?": 06_Make_Decisions/keepsake.ts) are answered from her notes and reach
 * no model. And it is the people of the street in conversation (personChat): the person the player stops to talk with
 * answers in their own framing (08_Swarm/talkLines.ts personPrompt) through the same road and the same screen
 * (converse), shorter still (PERSON_MAX, PERSON_SENTENCES), with no echoed name and no next turn made up for the player,
 * never acting, and `none` at once where the host says the model is not warm and cheap enough to spend on a passer-by,
 * so the script answers instead. A passer-by's request is kept on this device (09_Cognition/router.ts RouterRequest
 * `cloud: false`), so the router never hands it to the claude provider, whatever it has found.
 * What breaks if it is removed? The concierge has only its script (which is fine), the configured backend is unused
 * until the console asks it something, nobody answers talk on Sloane's card, and the people of the street have only
 * their scripted lines.
 */
import { heldBack } from '../../02_Define_The_Rules/conduct.ts'
import { admitWords } from '../../02_Define_The_Rules/ring0Gate.ts'
import { actionCut } from '../../06_Make_Decisions/actions.ts'
import { memoryAsk } from '../../06_Make_Decisions/keepsake.ts'
import { screenAsk } from '../../06_Make_Decisions/screenAsk.ts'
import type { RouterRequest } from '../../09_Cognition/router.ts'
import type { Mind } from '../operator.ts'
import type { Acquaintance } from './acquaintance.ts'
import { factLine, groundedLine, nowLine, settled, ungrounded, type ScreenNow } from './screenNow.ts'

/** Something that says a line: the words to show for it. */
export interface Voice {
  /** The words for `line`, aborted by `signal`; the line itself when nothing better is had in time. */
  say(line: string, signal: AbortSignal): Promise<string>
}

/** The script, word for word. */
export const scriptedVoice = (): Voice => ({ say: (line) => Promise.resolve(line) })

/** A reworded line may be at most this long: a model that rambles is not what a first visitor needs. */
export const REWORD_MAX = 240
/** How long the model has before the script stands. */
export const REWORD_MS = 2500

/** The onboarding's framing of a line for the model: plain words for a five-year-old, every question and choice kept. */
export const welcomePrompt = (line: string): string =>
  `You are a friendly guide welcoming someone who has never used a computer game. Say the following to them in plain, simple words a five-year-old would understand, in one or two short sentences. Keep every question and every choice it names exactly. Do not add offers, lists, or anything else. Reply with the words only.\n\n${line}`

/** How long Sloane's rewording of a brief may take: the card already shows the planner's sentence, so longer than the onboarding's. */
export const SLOANE_REWORD_MS = 4000

/** Sloane's framing of the planner's sentence (06_Make_Decisions/intent.ts rootOf): their own words, every number and place kept. */
export const sloanePrompt = (line: string): string =>
  `You are Sloane, the concierge of a city of software agents, telling the person you help what the city will do. Say the following in your own warm, plain words, in one or two short sentences. Keep every number and every place name exactly. Do not add offers, lists, questions, or anything else. Reply with the words only.\n\n${line}`

/** Every number the line carries (a count of sub-agents, a time): a rewording that drops one is not said. */
export const keepNumbers = (line: string): readonly string[] => line.match(/\d+/g) ?? []

/**
 * Sloane's voice over the page's mind for the card's brief: the planner's sentence reworded in Sloane's words (the
 * local servers first, then the model in this page, by the router's own order), screened as the onboarding's is
 * (REWORD_MAX, the numbers kept, admitWords), and the planner's sentence itself on any failure or timeout. The plan
 * under it, and the dispatch, never depend on the answer: this is Sloane's phrasing, not Sloane's decision. `live` is
 * asked at every sentence, not once when the city starts: false (the player set the scripted provider since) keeps the
 * planner's sentence and asks no mind. An answer carrying an action line ("ACTION: quality low", what the scripted mind
 * appends) is a command, never Sloane's sentence.
 */
export function sloaneVoice(mind: Mind, timeoutMs = SLOANE_REWORD_MS, live: () => boolean = () => true): Voice {
  const voice = modelVoice(mind, keepNumbers, timeoutMs, sloanePrompt)
  return {
    say: async (line, signal) => {
      let asks = false
      try {
        asks = live()
      } catch {
        asks = false
      }
      if (!asks) return line
      const said = await voice.say(line, signal)
      return ACTION_LINE.test(said) ? line : said
    },
  }
}
/** An action line in a mind's answer (06_Make_Decisions/actions.ts parses these): never said as a sentence. */
const ACTION_LINE = /\bACTION\s*:/i

/** Words a rewording must keep: the names and choices the line offers, so a chip still matches what was said. */
export function mustKeep(line: string, keep: readonly string[]): boolean {
  const low = line.toLowerCase()
  return keep.every((k) => low.includes(k.toLowerCase()))
}

/**
 * The model's voice over the page's mind: asks for the line in plain words for a five-year-old, keeping every question
 * and choice; falls back to the script on any failure, timeout, or an answer that is too long, drops a kept word or
 * fails the 14A screen.
 */
export function modelVoice(mind: Mind, keep: (line: string) => readonly string[] = () => [], timeoutMs = REWORD_MS, ask: (line: string) => string = welcomePrompt): Voice {
  return {
    say: async (line, signal) => {
      const ctl = new AbortController()
      const onAbort = () => ctl.abort(signal.reason)
      if (signal.aborted) return line
      signal.addEventListener('abort', onAbort, { once: true })
      const timer = setTimeout(() => ctl.abort(new Error('the model took too long')), timeoutMs)
      let text = ''
      try {
        await mind.answer({
          tethers: [],
          signal: ctl.signal,
          prompt: ask(line),
        }, (p) => { if (p.kind === 'text') text += p.text })
      } catch {
        return line
      } finally {
        clearTimeout(timer)
        signal.removeEventListener('abort', onAbort)
      }
      const said = text.replace(/\s+/g, ' ').trim()
      if (!said || said.length > REWORD_MAX || !mustKeep(said, keep(line)) || !admitWords(said).admitted) return line
      return said
    },
  }
}

/**
 * One turn of the conversation on Sloane's card: the person's words, or Sloane's reply as shown. `home`: a reply that
 * says, or may say, what she keeps of the person (ChatResult `home`), so no prompt that leaves this device carries it.
 */
export interface ChatTurn { readonly who: 'you' | 'sloane'; readonly text: string; readonly home?: true }
/**
 * How one reply ended. `said`: the model's words, screened and cut to CHAT_MAX. `none`: no model answers this page (the
 * router found no server and no kept file, or the scripted provider is set), with the router's reason. `slow`: the model
 * timed out, with which wait ran out (the first piece, a stall: the runtime's own words). `held`: the 14A screen stopped
 * the model's words (nothing of them is shown). `refused`: the person's own words failed the 14A screen, so no model was
 * asked (as the operator tier disengages). `failed`: anything else, with why. A `said` with `stray` is not the model's
 * reply: the model stated a figure the person's screen does not show (`stray` names it, screenNow.ts ungrounded), so
 * the text is the page's own line of what the screen does show. A `said` with `fresh` is her line that she has
 * forgotten everything (acquaintance.ts forget): the host drops the turns before it, so nothing she was told earlier
 * in the visit rides in a later prompt. A `said` with `home` says or may repeat what she keeps of the person (the
 * page's own answer about her notes, or the reply of a model here that was shown them), so it stays on this device: the
 * host marks its turn so (ChatTurn) and has it spoken only by a voice made here (speaker.ts).
 */
export type ChatResult =
  | { readonly kind: 'said'; readonly text: string; readonly stray?: string; readonly fresh?: true; readonly home?: true }
  | { readonly kind: 'none'; readonly why: string }
  | { readonly kind: 'slow'; readonly why: string }
  | { readonly kind: 'held' }
  | { readonly kind: 'refused' }
  | { readonly kind: 'failed'; readonly why: string }
/**
 * Sloane in conversation: a reply to the last of `turns`, the words so far given to `onText` as they arrive, and what
 * the model is doing for this reply until the first of them (waiting its turn, loading, reading the prompt: the
 * request's own phase, AnswerRequest.onPhase) to `onPhase`, null once there is nothing to say about it.
 */
export interface Chat {
  reply(turns: readonly ChatTurn[], signal: AbortSignal, onText?: (soFar: string) => void, onPhase?: (phase: string | null) => void): Promise<ChatResult>
}

/** A chat reply is cut here (at the last sentence end before it, where there is one) and the model is stopped. */
export const CHAT_MAX = 600
/** The turns of the conversation the model is shown, the last one the person's. */
export const CHAT_TURNS = 8
/** Characters kept from each turn the model is shown. */
const TURN_MAX = 400
/** Why the chat answers nothing when the player set the scripted provider. */
export const SCRIPTED_CHOSEN = 'the scripted mind is chosen, and it does not hold a conversation (ask provider auto)'

/**
 * The person's turns the model would be shown (the last `keep`: Sloane's CHAT_TURNS, a passer-by's PERSON_TURNS), each
 * through the 14A screen the operator tier puts every prompt through.
 */
const admitted = (turns: readonly { readonly who: string; readonly text: string }[], keep = CHAT_TURNS): boolean =>
  turns.slice(-keep).every((t) => t.who !== 'you' || admitWords(t.text).admitted)

/** Where a conversation with Sloane happens: her card in the city, or the console alone (?boot=tty), where no city runs. */
export type ChatPlace = 'city' | 'console'

/** Sloane's framing for each place: who she is, what she can do there when asked, and that she never acts. */
const FRAMING: Readonly<Record<ChatPlace, readonly string[]>> = Object.freeze({
  city: [
    'You are Sloane, the concierge of Crimson Noir: Agent City, a city of software agents that the person is walking through. Talk with them as yourself: warm, plain and brief, one to three short sentences, no lists and no headings.',
    'If they ask what you can do: you can change the time of day, the crowds, the traffic, the picture quality and the sound, show them the controls, and send sub-agents to work at the city\'s sixteen workplaces; they only need to say what they want.',
    'Nothing you say in this conversation changes the city, so never write an ACTION line; tell them what to ask for instead. You know nothing of the news, the weather outside or the person beyond what they tell you, and you say so when asked.',
  ],
  console: [
    'You are Sloane, the concierge of Crimson Noir: Agent City, a city of software agents. The city is not running here: the person is talking to you from its console alone. Talk with them as yourself: warm, plain and brief, one to three short sentences, no lists and no headings.',
    'You can only talk here. If they ask what you can do, or ask you to change the time of day, the crowds, the traffic, the picture or the sound, say plainly that nothing can change from this console, and that the city itself needs a browser or app whose web view has WebGPU.',
    'Never write an ACTION line. You know nothing of the news, the weather outside or the person beyond what they tell you, and you say so when asked.',
  ],
})

/** One turn as the model is shown it: who spoke, and their words on one line, cut at TURN_MAX. */
const turnLine = (t: ChatTurn): string => `${t.who === 'you' ? 'Person' : 'Sloane'}: ${t.text.replace(/\s+/g, ' ').trim().slice(0, TURN_MAX)}`

/**
 * Sloane's framing for a conversation and the turns so far. In the city (her card): who she is, what the city can do
 * when asked (the city's planner acts on what the person asks). In the console alone: no city runs there and nothing
 * can change, so she offers no change to it. With `now` (the city alone): what the person's screen shows at this ask
 * (screenNow.ts nowLine), set just before their last turn, so their words are still the last thing she reads and the
 * framing and the older turns stay the prefix a runtime has read before. With `remembered` (the city alone): what she
 * knows of the person from earlier visits (acquaintance.ts rememberedLine), set after her framing, where it is the
 * same at every turn of a visit and so part of that prefix.
 */
export function chatPrompt(turns: readonly ChatTurn[], where: ChatPlace = 'city', now: ScreenNow | null = null, remembered = ''): string {
  const said = turns.slice(-CHAT_TURNS).map(turnLine)
  const block = now !== null && where === 'city' ? [nowLine(now)] : []
  return [
    ...FRAMING[where],
    ...(remembered !== '' && where === 'city' ? [remembered] : []),
    '',
    'The conversation so far:',
    ...said.slice(0, -1),
    ...block,
    ...said.slice(-1),
    'Sloane:',
  ].join('\n')
}

/**
 * The words of a reply as they may be shown: nothing from the first action line on (06_Make_Decisions/actions.ts
 * actionCut, the parser's own reading, so a dressed-up line such as `**Action**: time 21:00` is cut and prose such as
 * "the best course of action: tell me" is kept), no echoed name, one line, and at most CHAT_MAX characters, cut at a
 * sentence end where there is one, else at a whole word.
 */
export function chatWords(text: string): string {
  const at = actionCut(text)
  return capped((at < 0 ? text : text.slice(0, at)).replace(/\s+/g, ' ').trim().replace(/^sloane\s*:\s*/i, ''), CHAT_MAX)
}

/**
 * One line of a reply held to `max` characters: as it is when it fits, else cut at the last sentence end past half of
 * `max` where there is one, else at a whole word with an ellipsis (Sloane's chatWords and a passer-by's personWords).
 */
function capped(kept: string, max: number): string {
  if (kept.length <= max) return kept
  const cut = kept.slice(0, max)
  const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '))
  if (end > max / 2) return cut.slice(0, end + 1)
  const word = cut.lastIndexOf(' ')
  return `${(word > 0 ? cut.slice(0, word) : cut).trimEnd()}…`
}

/** A last line that may still be turning into an action line: its decoration and the word, and nothing yet to say. */
const ACTION_START = /^\s*(?:\d+[.)]\s+)?[\x60*_>"#\-\s]*(?:city\s+)?action[\x60*_"]*\s*$/i
/**
 * The words of a reply still streaming that may be shown (and screened) now: whole words only (the last may still be
 * growing, and a part of a word reads as another word to the screen), less what the screen cannot judge yet (letters
 * standing alone that may still be spelling a word, words an ordinary phrase may still be opening: conduct.ts
 * heldBack), and nothing of a last line that may be becoming an action line. `cut` makes those words a reply as it may
 * be shown: Sloane's chatWords, or a passer-by's personWords.
 */
export function chatSoFar(text: string, cut: (text: string) => string = chatWords): string {
  const nl = text.lastIndexOf('\n')
  const whole = ACTION_START.test(text.slice(nl + 1)) ? text.slice(0, nl + 1) : text
  const space = whole.search(/\s\S*$/)
  return cut(space < 0 ? '' : whole.slice(0, heldBack(whole, 0, space + 1)))
}

/**
 * Sloane's card's small line for what the model in this page (or the one the app runs itself) is doing for a reply
 * before its first words (the request's own phase, 09_Cognition/inPage.ts and nativeMind.ts): waiting for another
 * answer, its first-run check, its load, or how much of the prompt it has read, so a phone that takes minutes shows that
 * it is working.
 */
export function phaseLine(phase: string): string {
  const read = /^reading the prompt (\d{1,3})%$/.exec(phase)
  if (read) return `Reading the conversation · ${read[1]}%`
  const preparing = /^preparing the model in the app (\d{1,3})%$/.exec(phase)
  if (preparing) return `Preparing the model inside the app · ${preparing[1]}%`
  if (phase === 'loading the model in this page') return 'Loading the model in this page…'
  if (phase === 'loading the model in the app') return 'Loading the model inside the app…'
  return phase ? phase[0].toUpperCase() + phase.slice(1) : ''
}

/** The failure code a cognition error carries (09_Cognition/localCompute.ts CognitionError), read without importing it. */
const codeOf = (e: unknown): string | undefined => {
  if (typeof e !== 'object' || e === null || !('code' in e)) return undefined
  const c = (e as { code?: unknown }).code
  return typeof c === 'string' ? c : undefined
}
const messageOf = (e: unknown): string => (e instanceof Error && e.message ? e.message : String(e))

/** A passer-by's reply is cut here (at a sentence end where there is one) and the model is stopped: a word in passing, not a speech. */
export const PERSON_MAX = 240
/** The turns of a conversation in the street the model is shown and the person's words screened over, the last one the person's. */
export const PERSON_TURNS = 4
/** At most this many sentences in a passer-by's reply: one to three, as their framing asks. */
export const PERSON_SENTENCES = 3

/** One turn of a conversation in the street: the person's words (`you`), or the reply of the one they talk with as shown (`them`). */
export interface PersonTurn { readonly who: 'you' | 'them'; readonly text: string }
/**
 * Someone in the street in conversation: a reply to the last of `turns` under `prompt` (their framing and the turns so
 * far, 08_Swarm/talkLines.ts personPrompt, ending with `name` and a colon), `name` being what the prompt calls them, so
 * an echo of it is dropped. The words so far go to `onText` as they arrive and the request's own phase to `onPhase`
 * until the first of them, as Sloane's Chat does; the result reads as hers (ChatResult), and `none` says only that the
 * model is not to be asked for this person now.
 */
export interface PersonChat {
  reply(prompt: string, name: string, turns: readonly PersonTurn[], signal: AbortSignal, onText?: (soFar: string) => void, onPhase?: (phase: string | null) => void): Promise<ChatResult>
}

/** Where a sentence ends: its stop marks and any closing quote or bracket, before a space or the end. */
const SENTENCE_END = /[.!?]+["'”’)\]]*(?=\s|$)/g
/** The person's next turn, which a model that runs on writes for them: nothing from it on is the reply. */
const NEXT_TURN = /\bPerson\s*:/

/**
 * The words of a passer-by's reply as they may be shown: nothing from the first action line on (actionCut, as Sloane's
 * are cut), one line, no echoed `name:` at its head (with or without the skill in brackets that their label carries,
 * and nothing while the head is still only part of that echo), nothing from a following `Person:` on (the model writing
 * the player's next turn), at most PERSON_SENTENCES sentences, and at most PERSON_MAX characters, cut at a sentence end
 * where there is one, else at a whole word with an ellipsis.
 */
export function personWords(text: string, name: string): string {
  const at = actionCut(text)
  let kept = (at < 0 ? text : text.slice(0, at)).replace(/\s+/g, ' ').trim()
  const who = name.replace(/\s+/g, ' ').trim()
  if (who) {
    if (`${who}:`.toLowerCase().startsWith(kept.toLowerCase())) return ''
    const echo = who.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    kept = kept.replace(new RegExp(`^${echo}(?:\\s*\\([^)]*\\))?\\s*:\\s*`, 'i'), '')
  }
  const next = kept.search(NEXT_TURN)
  if (next >= 0) kept = kept.slice(0, next).trimEnd()
  const last = [...kept.matchAll(SENTENCE_END)][PERSON_SENTENCES - 1]
  if (last) kept = kept.slice(0, last.index + last[0].length)
  return capped(kept, PERSON_MAX)
}

/**
 * Sloane in conversation over the page's mind, as the brief's rewording is (the local servers first, then the model in
 * this page, by the router's own order; no person is tethered, so the expertise rule is lifted). The person's words are
 * screened first, as the operator tier screens every prompt (the router screens nothing): words the 14A screen refuses
 * reach no model (`refused`). Otherwise they go to the model as a conversation (AnswerRequest.talk: the short talk
 * prompt, 09_Cognition/localCompute.ts TALK_PROMPT, in place of the operator's) with Sloane's framing and the last
 * CHAT_TURNS turns; the reply is streamed in whole words, each step screened with admitWords (a refused word stops the
 * model and shows nothing of the reply), cut at the first action line by the parser's own reading (a conversation never
 * acts: the planner does, from what the person asks) and at CHAT_MAX, and screened whole once more at the end. Until
 * the first words, the request's own phase (AnswerRequest.onPhase: the model in this page waiting for another answer,
 * loading, reading the prompt; never another request's) goes to `onPhase`, so a slow phone shows that it is working.
 * The router's own waits bound the reply (the first piece, a stall, a load in this page), so nothing here times it out:
 * a model loading in this page is never stopped by a deadline of Sloane's; one that runs out is `slow` with the
 * runtime's words. `live` is asked at every reply: false (the scripted provider is set) answers `none`. `where` picks
 * her framing (chatPrompt): her card in the city, or the console alone. The city (`city`) gives her two things more:
 * - `screen` reads what the person's screen shows now (screenNow.ts). A plain question about it
 *   (06_Make_Decisions/screenAsk.ts) is answered from that reading at once, whether or not any model is live. For
 *   anything else she is shown it, each step of her reply is checked against it, and a reply that states a figure it
 *   does not hold is stopped and answered with the page's own line of what the screen shows (`said`, with `stray`
 *   naming the figure);
 * - `memory` is what she keeps of the person between visits (acquaintance.ts). A turn that asks her to remember
 *   something, to forget everything or to say what she remembers (06_Make_Decisions/keepsake.ts) is answered from it at
 *   once, whether or not any model is live. In any other turn a model on this device is sent it after her framing, and
 *   a model elsewhere (the Claude gateway, a model Ollama runs on its cloud) the same conversation without it, and
 *   without the turns that say or may repeat it (AnswerRequest `homePrompt`, outward, ChatTurn `home`). While a service
 *   elsewhere says her lines aloud (`away`), no model is sent it.
 */
export function sloaneChat(mind: Mind, live: () => boolean = () => true, where: ChatPlace = 'city', city: ChatCity = {}): Chat {
  return {
    reply: async (turns, signal, onText, onPhase) => {
      const { screen, memory, name, away } = where === 'city' ? city : ({} as ChatCity)
      // Words about her memory of the person are answered from her notes, in the page's own words: no model is asked,
      // so what is kept and what is erased never depends on what a model made of the sentence. A note passes the 14A
      // screen first, as every turn does, and a refused one is never kept. Erasing and reading back are fixed
      // sentences with nothing to screen, and are never refused for what an earlier turn said: a person can always
      // have her notes read out or erased.
      const last = turns.at(-1)
      const wants = memory && last?.who === 'you' ? memoryAsk(last.text) : null
      if (memory && last && wants) {
        if (wants.kind === 'keep' && !admitWords(last.text).admitted) return { kind: 'refused' }
        if (signal.aborted) return { kind: 'failed', why: 'stopped' }
        if (wants.kind === 'forget') return { kind: 'said', text: memory.forget(), fresh: true, home: true }
        return { kind: 'said', text: wants.kind === 'keep' ? memory.keep(wants.note) : memory.recall(who(name)), home: true }
      }
      // What the screen shows, read once at the ask: the block she is shown and the facts her reply is held to are the
      // same reading. A screen that cannot be read is no screen (the reply goes unchecked, as in the console alone).
      let now: ScreenNow | null = null
      if (screen) {
        try {
          now = screen()
        } catch {
          now = null
        }
      }
      // A plain question about what the screen shows ("how many people are in the city?") is answered from that reading
      // in the page's own words: no model is asked, so the figure is the screen's whichever model is set, and whether
      // or not any is. One the screen has no fact for (no model named yet) goes on to the conversation.
      const facts = now !== null && last?.who === 'you' ? screenAsk(last.text) : null
      const line = now !== null && facts !== null ? factLine(facts, now) : null
      if (line !== null) return signal.aborted ? { kind: 'failed', why: 'stopped' } : { kind: 'said', text: line }
      // What she keeps of the person stays on this device: a model that runs here asks for the prompt with the notes in
      // it, which marks its reply as one that may repeat them; any other is sent the same conversation without them. So
      // is every model while a service elsewhere says her lines aloud: what no model was shown, no reply can hold.
      let remembered = ''
      try {
        remembered = away?.() === true ? '' : memory?.remembered(who(name)) ?? ''
      } catch {
        remembered = ''
      }
      const prompt = chatPrompt(memory ? outward(turns) : turns, where, now)
      const withNotes = remembered === '' ? prompt : chatPrompt(turns, where, now, remembered)
      let home = false
      const put = withNotes === prompt ? { prompt } : { prompt, homePrompt: () => { home = true; return withNotes } }
      const said = await converse(mind, live, put, chatWords, CHAT_MAX, CHAT_TURNS, true, turns, signal, onText, onPhase, now === null ? undefined : grounding(now, turns, remembered))
      return home && said.kind === 'said' && said.stray === undefined ? { ...said, home: true } : said
    },
  }
}

/**
 * The turns any model may be sent: what the person asked of her notes ("remember that ...", "what do you remember about
 * me?": keepsake.ts) and every reply of hers that says or may repeat them (ChatTurn `home`) are left out.
 */
const outward = (turns: readonly ChatTurn[]): readonly ChatTurn[] => turns.filter((t) => (t.who === 'you' ? memoryAsk(t.text) === null : t.home !== true))

/**
 * What Sloane has in the city and not in the console alone: `screen` reads what the person's screen shows now
 * (screenNow.ts), `memory` is what she keeps of the person between visits (acquaintance.ts), `name` reads the name
 * they gave her (the profile's; '' when none), and `away` says whether a service off this device says her lines aloud
 * now (speaker.ts saysAway).
 */
export interface ChatCity { readonly screen?: () => ScreenNow | null; readonly memory?: Acquaintance; readonly name?: () => string; readonly away?: () => boolean }

/** The person's name as the host gives it now; '' when it gives none or cannot. */
function who(name: (() => string) | undefined): string {
  try {
    return name?.() ?? ''
  } catch {
    return ''
  }
}

/** What holds a reply to the screen (converse): the figure a reply strays to, if any, and the line said in its place. */
interface Grounding { stray(words: string): string | null; readonly instead: string }

/** The screen's check for one ask: the turns she was shown and what she remembers of the person are hers to repeat, and the person's last turn says what was asked. */
function grounding(now: ScreenNow, turns: readonly ChatTurn[], remembered = ''): Grounding {
  const shown = [remembered, ...turns.slice(-CHAT_TURNS).map(turnLine)].join('\n')
  const asked = turns.findLast((t) => t.who === 'you')?.text ?? ''
  return { stray: (words) => ungrounded(words, now, shown, asked), instead: groundedLine(now) }
}

/**
 * One reply in a conversation, Sloane's or a passer-by's, over the page's mind as sloaneChat tells it: `live` asked
 * first, the person's last `keep` turns screened (`refused` asks nothing), `put` asked as talk bound to no one, each
 * streamed step made a reply by `cut` in whole words (chatSoFar) and screened (`held` stops the model and shows
 * nothing), the model stopped at an action line or once past `max`, and the whole reply cut and screened once more. No
 * deadline of its own: the router's waits bound it, and the caller's `signal` stops it. `cloud` false keeps the request
 * on this device (09_Cognition/router.ts RouterRequest): the router never hands it to the claude provider, and with
 * nothing else to answer it fails 'offline', which is `none`. `ground` (Sloane in the city) holds the reply to the
 * person's screen: a step that states a figure the screen does not show stops the model, shows nothing more, and the
 * reply is `ground.instead`.
 */
async function converse(
  mind: Mind, live: () => boolean, put: Pick<RouterRequest, 'prompt' | 'homePrompt'>, cut: (text: string) => string, max: number, keep: number, cloud: boolean,
  turns: readonly { readonly who: string; readonly text: string }[], signal: AbortSignal, onText?: (soFar: string) => void, onPhase?: (phase: string | null) => void,
  ground?: Grounding,
): Promise<ChatResult> {
  let asks = false
  try {
    asks = live()
  } catch {
    asks = false
  }
  if (!admitted(turns, keep)) return { kind: 'refused' }
  if (!asks) return { kind: 'none', why: SCRIPTED_CHOSEN }
  if (signal.aborted) return { kind: 'failed', why: 'stopped' }
  const ctl = new AbortController()
  const onAbort = () => ctl.abort(signal.reason)
  signal.addEventListener('abort', onAbort, { once: true })
  let text = ''
  let shown = ''
  let held = false
  let full = false
  /** The figure the reply strayed to (ground.stray), once it has. */
  let stray: string | null = null
  // The phase until the first piece of text; the host's line is never the reply's failure.
  let phase: string | null = null
  const tell = (next: string | null): void => {
    if (next === phase) return
    phase = next
    try {
      onPhase?.(next)
    } catch {
      // the card's line, not the reply's
    }
  }
  const ask: RouterRequest = { tethers: [], signal: ctl.signal, ...put, talk: true, cloud, onPhase: (p) => { if (!text) tell(p) } }
  try {
    const answer = await mind.answer(ask, (p) => {
      if (p.kind !== 'text' || held || full || stray !== null) return
      if (!text) tell(null)
      text += p.text
      const words = chatSoFar(text, cut)
      if (!admitWords(words).admitted) {
        held = true
        ctl.abort(new Error('the 14A screen stopped the reply'))
        return
      }
      // Held to the screen: a figure whose clause is still open may be growing, or not have said yet what it counts,
      // so it is neither judged nor shown until the clause is whole (screenNow.ts settled).
      const sure = ground ? settled(words) : words
      stray = ground?.stray(sure) ?? null
      if (stray !== null) {
        ctl.abort(new Error('the reply states a figure the screen does not show'))
        return
      }
      // At an action line, or past the cap (the words shown are already cut to it): enough, and the model stops.
      if (actionCut(text) >= 0 || text.replace(/\s+/g, ' ').trim().length > max) {
        full = true
        ctl.abort(new Error('the reply is long enough'))
      }
      if (sure !== shown) {
        shown = sure
        onText?.(sure)
      }
    })
    if (answer.standIn !== undefined) return { kind: 'none', why: answer.standIn }
  } catch (e) {
    if (held) return { kind: 'held' }
    if (stray !== null && ground) return { kind: 'said', text: ground.instead, stray }
    if (!full) {
      if (signal.aborted) return { kind: 'failed', why: 'stopped' }
      const code = codeOf(e)
      if (code === 'offline') return { kind: 'none', why: messageOf(e) }
      if (code === 'timeout') return { kind: 'slow', why: messageOf(e) }
      return { kind: 'failed', why: messageOf(e) }
    }
  } finally {
    signal.removeEventListener('abort', onAbort)
    tell(null)
  }
  const said = cut(text)
  if (!said) return { kind: 'failed', why: 'the model said nothing' }
  if (!admitWords(said).admitted) return { kind: 'held' }
  // The whole reply once more (its last word was still arriving at the last step), or a stop that came as it ended.
  stray ??= ground?.stray(said) ?? null
  if (stray !== null && ground) return { kind: 'said', text: ground.instead, stray }
  return { kind: 'said', text: said }
}

/**
 * Someone in the street in conversation over the page's mind: the host hands the router itself (App's `local`, never
 * the operator's wrapper, so a passer-by's words never reach the HUD's answer line), and `live` (App's peopleThink)
 * says at every reply whether that model is warm and cheap enough to spend on a passer-by; false answers `none` at once
 * and asks nothing, so the script speaks. Otherwise the reply goes as Sloane's does (converse): talk bound to no one
 * with their own framing as the prompt, the person's last PERSON_TURNS turns screened first, every step screened,
 * shown through personWords (no echoed name, no made-up next turn, at most PERSON_SENTENCES sentences and PERSON_MAX
 * characters), the model stopped at an action line or past PERSON_MAX, and never acting: nothing here reads an action.
 * Every request is kept on this device (`cloud: false`), so the router never spends the operator's cloud key on a
 * passer-by, even when `live` said yes before a look found the gateway or after the model it found stopped answering.
 */
export function personChat(mind: Mind, live: () => boolean): PersonChat {
  return {
    reply: async (prompt, name, turns, signal, onText, onPhase) =>
      converse(mind, live, { prompt }, (t) => personWords(t, name), PERSON_MAX, PERSON_TURNS, false, turns, signal, onText, onPhase),
  }
}
