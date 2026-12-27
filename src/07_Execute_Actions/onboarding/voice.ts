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
 * model answers, so the card can say so plainly instead of refusing. And it is the people of the street in conversation
 * (personChat): the person the player stops to talk with answers in their own framing (08_Swarm/talkLines.ts
 * personPrompt) through the same road and the same screen (converse), shorter still (PERSON_MAX, PERSON_SENTENCES), with
 * no echoed name and no next turn made up for the player, never acting, and `none` at once where the host says the
 * model is not warm and cheap enough to spend on a passer-by, so the script answers instead. A passer-by's request is
 * kept on this device (09_Cognition/router.ts RouterRequest `cloud: false`), so the router never hands it to the claude
 * provider, whatever it has found. No model's words for anyone in the city, Sloane included, pose as a human being or
 * as a doctor or a lawyer (08_Swarm/plainTalk.ts poses): a conversation's reply that does is stopped and its plain line
 * said instead, and a rewording that does is the script's own line.
 * What a person says to Sloane about Sloane reaches no model (06_Make_Decisions/sloaneAsk.ts): who they are, what they
 * can do and that they are software have fixed answers (08_Swarm/sloaneLines.ts), and "be brief" is a change made there
 * and then (SelfPort). How Sloane is set (08_Swarm/sloaneSelf.ts) shapes the rest: the framing a model is given, the
 * length it is stopped at and the manners its words are put in. As the city wrote Sloane, nothing of it differs.
 * What breaks if it is removed? The concierge has only its script (which is fine), the configured backend is unused
 * until the console asks it something, nobody answers talk on Sloane's card, and the people of the street have only
 * their scripted lines.
 */
import { heldBack } from '../../02_Define_The_Rules/conduct.ts'
import { admitWords } from '../../02_Define_The_Rules/ring0Gate.ts'
import { actionCut } from '../../06_Make_Decisions/actions.ts'
import { sloaneAsk, takesBack } from '../../06_Make_Decisions/sloaneAsk.ts'
import { isCareAsk, poses, SOFTWARE_LINE } from '../../08_Swarm/plainTalk.ts'
import { changeAnswer, selfAnswer, takenBack, type SelfChange } from '../../08_Swarm/sloaneLines.ts'
import { firstSentences, inManners, natureAsked, REPLY, replySentences, rewordAsked, SELF_DEFAULT, settled, STYLE, styled, type SloaneSelf } from '../../08_Swarm/sloaneSelf.ts'
import type { RouterRequest } from '../../09_Cognition/router.ts'
import type { Mind } from '../operator.ts'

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

/** Sloane's framing of the planner's sentence (06_Make_Decisions/intent.ts rootOf): their own words, as `self` talks, every number and place kept. */
export const sloanePrompt = (line: string, self: SloaneSelf = SELF_DEFAULT): string =>
  `You are Sloane, the concierge of a city of software agents, telling the person you help what the city will do. Say the following ${rewordAsked(self)}. Keep every number and every place name exactly. Do not add offers, lists, questions, or anything else. Reply with the words only.\n\n${line}`

/** Every number the line carries (a count of sub-agents, a time): a rewording that drops one is not said. */
export const keepNumbers = (line: string): readonly string[] => line.match(/\d+/g) ?? []

/**
 * Sloane's voice over the page's mind for the card's brief: the planner's sentence reworded in Sloane's words (the
 * local servers first, then the model in this page, by the router's own order), screened as the onboarding's is
 * (REWORD_MAX, the numbers kept, admitWords), and the planner's sentence itself on any failure or timeout. The plan
 * under it, and the dispatch, never depend on the answer: this is Sloane's phrasing, not Sloane's decision. `live` is
 * asked at every sentence, not once when the city starts: false (the player set the scripted provider since) keeps the
 * planner's sentence and asks no mind. `self` is how Sloane is set, read at every sentence too. An answer carrying an action line ("ACTION: quality low", what the scripted mind
 * appends) is a command, never Sloane's sentence.
 */
export function sloaneVoice(mind: Mind, timeoutMs = SLOANE_REWORD_MS, live: () => boolean = () => true, self: () => SloaneSelf = () => SELF_DEFAULT): Voice {
  const voice = modelVoice(mind, keepNumbers, timeoutMs, (line) => sloanePrompt(line, self()))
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
      return poses(said) ? line : said
    },
  }
}

/** One turn of the conversation on Sloane's card: the person's words, or Sloane's reply as shown. */
export interface ChatTurn { readonly who: 'you' | 'sloane'; readonly text: string }
/**
 * How one reply ended. `said`: the model's words, screened and cut to CHAT_MAX, or the page's own answer where the line
 * is about Sloane (`apart`: given to someone in trouble, so neither turn is kept and no later ask carries what they
 * said to a model). `none`: no model answers this page (the
 * router found no server and no kept file, or the scripted provider is set), with the router's reason. `slow`: the model
 * timed out, with which wait ran out (the first piece, a stall: the runtime's own words). `held`: the 14A screen stopped
 * the model's words (nothing of them is shown). `refused`: the person's own words failed the 14A screen, so no model was
 * asked (as the operator tier disengages). `failed`: anything else, with why.
 */
export type ChatResult =
  | { readonly kind: 'said'; readonly text: string; readonly apart?: boolean }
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
  /**
   * The page's own answer to the last of `turns`, at once and with no model asked, or null where `reply` would ask one:
   * a line about Sloane that comes while a question of the city's is open is answered over it (Concierge.tsx). A change
   * it confirms is made.
   */
  own?(turns: readonly ChatTurn[]): ChatResult | null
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

/** Sloane as the player has set them (08_Swarm/sloaneStore.ts): read at every reply, and changed when a line asks for it. */
export interface SelfPort {
  now(): SloaneSelf
  /** Makes the changes and returns Sloane as they are then. */
  change(changes: readonly SelfChange[]): SloaneSelf
  /** Takes the last of them back, and returns Sloane as they are then; null when there is none to take back. */
  undo?(): SloaneSelf | null
}
/** What a conversation with Sloane has of the page. */
export interface ChatCity {
  /** How Sloane is set, in the city and in the console alone alike; without it they are as the city wrote them. */
  readonly self?: SelfPort
}

/** Where a conversation with Sloane happens: her card in the city, or the console alone (?boot=tty), where no city runs. */
export type ChatPlace = 'city' | 'console'

/** Sloane's framing for each place: who she is, what she can do there when asked, and that she never acts. */
const FRAMING: Readonly<Record<ChatPlace, readonly string[]>> = Object.freeze({
  city: [
    'You are Sloane, the concierge of Crimson Noir: Agent City, a city of software agents that the person is walking through. Talk with them as yourself: ' + STYLE,
    'If they ask what you can do: you can change the time of day, the crowds, the traffic, the picture quality and the sound, show them the controls, and send sub-agents to work at the city\'s sixteen workplaces; they only need to say what they want.',
    'Nothing you say in this conversation changes the city, so never write an ACTION line; tell them what to ask for instead. You know nothing of the news, the weather outside or the person beyond what they tell you, and you say so when asked.',
  ],
  console: [
    'You are Sloane, the concierge of Crimson Noir: Agent City, a city of software agents. The city is not running here: the person is talking to you from its console alone. Talk with them as yourself: ' + STYLE,
    'You can only talk here. If they ask what you can do, or ask you to change the time of day, the crowds, the traffic, the picture or the sound, say plainly that nothing can change from this console, and that the city itself needs a browser or app whose web view has WebGPU.',
    'Never write an ACTION line. You know nothing of the news, the weather outside or the person beyond what they tell you, and you say so when asked.',
  ],
})

/**
 * Sloane's framing for a conversation and the turns so far. In the city (her card): who she is, what the city can do
 * when asked (the city's planner acts on what the person asks). In the console alone: no city runs there and nothing
 * can change, so she offers no change to it. `self` puts its own way of talking where the framing has the city's
 * (sloaneSelf.ts STYLE), and a nature the player gave Sloane in one more line.
 */
export function chatPrompt(turns: readonly ChatTurn[], where: ChatPlace = 'city', self: SloaneSelf = SELF_DEFAULT): string {
  const nature = natureAsked(self)
  const said = turns.slice(-CHAT_TURNS).map((t) => `${t.who === 'you' ? 'Person' : 'Sloane'}: ${t.text.replace(/\s+/g, ' ').trim().slice(0, TURN_MAX)}`)
  return [
    ...FRAMING[where].map((line) => styled(line, self)),
    ...(nature ? [nature] : []),
    '',
    'The conversation so far:',
    ...said,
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
 * A reply as `self` says it: chatWords, held to the sentences and characters of a short length (sloaneSelf.ts REPLY),
 * and every contraction written out under formal manners. `soFar`: the reply is still being written, so words its next
 * one may put another way wait for it (settled): what is shown is only ever added to.
 */
export function selfWords(text: string, self: SloaneSelf, soFar = false): string {
  const held = REPLY[self.length]
  const words = chatWords(text)
  const kept = held === null ? words : capped(firstSentences(words, held.sentences), held.chars)
  return inManners(soFar ? settled(kept, self) : kept, self)
}
/** Whether the text so far is all `self` lets a reply be, so the model can stop: past its characters, or a sentence over. */
function saidEnough(text: string, self: SloaneSelf): boolean {
  const held = REPLY[self.length]
  const line = text.replace(/\s+/g, ' ').trim()
  return line.length > (held?.chars ?? CHAT_MAX) || (held !== null && firstSentences(line, held.sentences).length < line.length)
}

/**
 * One line of a reply held to `max` characters: as it is when it fits, else cut at the last sentence end (sloaneSelf.ts
 * replySentences) past half of `max` where there is one, else at a whole word with an ellipsis (Sloane's chatWords and
 * a passer-by's personWords).
 */
function capped(kept: string, max: number): string {
  if (kept.length <= max) return kept
  let whole = ''
  for (const sentence of replySentences(kept)) {
    const more = whole ? `${whole} ${sentence}` : sentence
    if (more.length >= max) break
    whole = more
  }
  if (whole.length > max / 2) return whole
  const cut = kept.slice(0, max)
  const word = cut.lastIndexOf(' ')
  return `${(word > 0 ? cut.slice(0, word) : cut).trimEnd()}…`
}

/** What makes a model's text a reply as it may be shown; `soFar` when the text is still being written. */
type Cut = (text: string, soFar?: boolean) => string

/** A last line that may still be turning into an action line: its decoration and the word, and nothing yet to say. */
const ACTION_START = /^\s*(?:\d+[.)]\s+)?[\x60*_>"#\-\s]*(?:city\s+)?action[\x60*_"]*\s*$/i
/**
 * The words of a reply still streaming that may be shown (and screened) now: whole words only (the last may still be
 * growing, and a part of a word reads as another word to the screen), less what the screen cannot judge yet (letters
 * standing alone that may still be spelling a word, words an ordinary phrase may still be opening: conduct.ts
 * heldBack), and nothing of a last line that may be becoming an action line. `cut` makes those words a reply as it may
 * be shown: Sloane's chatWords, or a passer-by's personWords, told that more is to come.
 */
export function chatSoFar(text: string, cut: Cut = chatWords): string {
  const nl = text.lastIndexOf('\n')
  const whole = ACTION_START.test(text.slice(nl + 1)) ? text.slice(0, nl + 1) : text
  const space = whole.search(/\s\S*$/)
  return cut(space < 0 ? '' : whole.slice(0, heldBack(whole, 0, space + 1)), true)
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
 * loading, reading the prompt; never another request's) goes to `onPhase`, so a slow phone shows that it is working. The router's own waits bound the reply (the first piece, a stall, a load in
 * this page), so nothing here times it out: a model loading in this page is never stopped by a deadline of Sloane's;
 * one that runs out is `slow` with the runtime's words. `live` is asked at every reply: false (the scripted provider
 * is set) answers `none`. `where` picks her framing (chatPrompt): her card in the city, or the console alone.
 * A line about Sloane is answered here instead, whether or not any model is live (ownAnswer), and `city.self` is how
 * they are set: read at every reply, for the framing, the length and the manners, and changed when a line asks for it.
 */
export function sloaneChat(mind: Mind, live: () => boolean = () => true, where: ChatPlace = 'city', city: ChatCity = {}): Chat {
  const own = (turns: readonly ChatTurn[]): ChatResult | null => ownAnswer(turns, where, city.self)
  return {
    own,
    reply: async (turns, signal, onText, onPhase) => {
      const said = signal.aborted ? null : own(turns)
      if (said !== null) return said
      const self = city.self?.now() ?? SELF_DEFAULT
      return converse(mind, live, chatPrompt(turns, where, self), (t, soFar) => selfWords(t, self, soFar), (t) => saidEnough(t, self), CHAT_TURNS, true, turns, signal, onText, onPhase)
    },
  }
}

/**
 * The page's own answer to the person's last turn when it is about Sloane (06_Make_Decisions/sloaneAsk.ts), else null and
 * a model is asked. Someone hurt, ill or having a hard time is answered whatever words it comes in, even ones the 14A
 * screen stops (plainTalk.ts CARE_ASKS): the answer is fixed and repeats nothing, and what they said is kept out of
 * every later ask (`apart`). Any other line passes the screen first, as every turn does. A change is made as it is
 * confirmed, and 'undo that' as the next thing said takes it back; with no `port` to make it in, it is the model's turn.
 */
function ownAnswer(turns: readonly ChatTurn[], where: ChatPlace, port: SelfPort | undefined): ChatResult | null {
  const last = turns.at(-1)
  if (last?.who !== 'you') return null
  const heard = sloaneAsk(last.text)
  if (heard === null) {
    const self = takesBack(last.text) && justChanged(turns.slice(0, -1)) ? port?.undo?.() ?? null : null
    return self && { kind: 'said', text: takenBack(self) }
  }
  const self = port?.now() ?? SELF_DEFAULT
  if (heard.kind === 'ask' && isCareAsk(heard.ask)) return { kind: 'said', text: selfAnswer(heard.ask, self, where), apart: true }
  if (!admitWords(last.text).admitted) return { kind: 'refused' }
  if (heard.kind === 'ask') return { kind: 'said', text: selfAnswer(heard.ask, self, where, turns.filter((t) => t.who === 'sloane').map((t) => t.text)) }
  return port ? { kind: 'said', text: changeAnswer(heard.changes, port.change(heard.changes), self) } : null
}

/** Whether the last thing the person said in `turns` was a change to how Sloane talks: what 'undo that' may take back. */
export function justChanged(turns: readonly ChatTurn[]): boolean {
  const said = turns.filter((t) => t.who === 'you').at(-1)
  return said !== undefined && sloaneAsk(said.text)?.kind === 'change'
}

/**
 * One reply in a conversation, Sloane's or a passer-by's, over the page's mind as sloaneChat tells it: `live` asked
 * first, the person's last `keep` turns screened (`refused` asks nothing), `prompt` asked as talk bound to no one, each
 * streamed step made a reply by `cut` in whole words (chatSoFar) and screened (`held` stops the model and shows
 * nothing), the model stopped at an action line or once `max` is had (so many characters, or a test of the text so
 * far), and the whole reply cut and screened once more. A
 * step that poses as a human being or a licensed professional (08_Swarm/plainTalk.ts poses) stops the model, and what
 * is said is SOFTWARE_LINE, as `cut` puts it. No deadline of its own: the router's waits bound it, and the caller's `signal` stops it. `cloud` false keeps the request
 * on this device (09_Cognition/router.ts RouterRequest): the router never hands it to the claude provider, and with
 * nothing else to answer it fails 'offline', which is `none`.
 */
async function converse(
  mind: Mind, live: () => boolean, prompt: string, cut: Cut, max: number | ((text: string) => boolean), keep: number, cloud: boolean,
  turns: readonly { readonly who: string; readonly text: string }[], signal: AbortSignal, onText?: (soFar: string) => void, onPhase?: (phase: string | null) => void,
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
  const enough = typeof max === 'number' ? (soFar: string): boolean => soFar.replace(/\s+/g, ' ').trim().length > max : max
  let text = ''
  let shown = ''
  let held = false
  let full = false
  let posed = false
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
  const ask: RouterRequest = { tethers: [], signal: ctl.signal, prompt, talk: true, cloud, onPhase: (p) => { if (!text) tell(p) } }
  try {
    const answer = await mind.answer(ask, (p) => {
      if (p.kind !== 'text' || held || full || posed) return
      if (!text) tell(null)
      text += p.text
      const words = chatSoFar(text, cut)
      if (!admitWords(words).admitted) {
        held = true
        ctl.abort(new Error('the 14A screen stopped the reply'))
        return
      }
      posed = poses(words)
      if (posed) {
        ctl.abort(new Error('the reply poses as a human being'))
        return
      }
      // At an action line, or past the cap (the words shown are already cut to it): enough, and the model stops.
      if (actionCut(text) >= 0 || enough(text)) {
        full = true
        ctl.abort(new Error('the reply is long enough'))
      }
      if (words !== shown) {
        shown = words
        onText?.(words)
      }
    })
    if (answer.standIn !== undefined) return { kind: 'none', why: answer.standIn }
  } catch (e) {
    if (held) return { kind: 'held' }
    if (posed) return { kind: 'said', text: cut(SOFTWARE_LINE) }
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
  if (posed || poses(said)) return { kind: 'said', text: cut(SOFTWARE_LINE) }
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
      converse(mind, live, prompt, (t) => personWords(t, name), PERSON_MAX, PERSON_TURNS, false, turns, signal, onText, onPhase),
  }
}
