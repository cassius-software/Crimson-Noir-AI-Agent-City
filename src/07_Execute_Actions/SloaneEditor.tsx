// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is Sloane's own tab on the wardrobe card (Customizer.tsx): how the concierge of the city
 * talks, sounds and leans, as the player sets it (08_Swarm/sloaneSelf.ts says what each dial does, sloaneStore.ts keeps
 * it on this device). At the top a question and what Sloane answers to it now, in the very words the conversation gives
 * (sloaneLines.ts), so a press shows at once what it changed there; "Hear it" says that line aloud and "Ask something
 * else" turns to the next question, both told to a screen reader as they change. Under it the five dials, each with
 * what the chosen stop does in a few words; the voice profile; the pronouns their card shows; the nature
 * (NatureEditor.tsx, as for one of the player's own agents); and one button that puts everything back as the city wrote
 * it. The last line says what no dial changes, and who is told of them.
 * Every control is a button in a labelled group, as on the rest of the card, and every press hands the store one field,
 * which keeps it and tells the voice, the conversation and the cards. Which question is shown is the one thing kept
 * here. Nothing on this tab is about the player. The rows measure the card, not the window, as NatureEditor.tsx's do.
 * What breaks if it is removed? Sloane can be changed from the console or in so many words alone: nobody sees that they
 * can be changed at all, nor hears a change before the next conversation.
 */
import { useState, useSyncExternalStore } from 'react'
import { PRONOUNS, VOICE_PROFILES, voiceProfile } from '../08_Swarm/roster.ts'
import { SAMPLES, selfAnswer } from '../08_Swarm/sloaneLines.ts'
import { DIAL_WORDS, natureOfSelf, SELF_DEFAULT, stopWords } from '../08_Swarm/sloaneSelf.ts'
import { asWritten, type SloaneStore } from '../08_Swarm/sloaneStore.ts'
import { NatureEditor } from './NatureEditor.tsx'
import { CONCIERGE_NAME } from './onboarding/script.ts'

export interface SloaneEditorProps {
  /** How Sloane is set, kept and told to everyone who shows or speaks them. */
  store: Pick<SloaneStore, 'now' | 'onChange' | 'set' | 'reset'>
  /** Says a line aloud as Sloane is set now; without it there is no Hear button. */
  onHear?(line: string): void
  /** The card's classes for a pill, a muted line and a rule (Customizer.tsx Theme). */
  pill: string
  muted: string
  rule: string
  /** The classes of the card's label column, so these rows line up with an agent's. */
  label: string
}

const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1)
/** As the card sets its words: the apostrophe the lines are written with, curled. */
const typeset = (s: string): string => s.replaceAll("'", '’')

export function SloaneEditor({ store, onHear, pill, muted, rule, label }: SloaneEditorProps) {
  const self = useSyncExternalStore(store.onChange, store.now, store.now)
  const [turn, setTurn] = useState(0)
  const [ask, asked] = SAMPLES[turn % SAMPLES.length]
  const line = selfAnswer(ask, self)
  const chip = `rounded-full px-2.5 py-0.5 text-[12px] ${pill}`
  const row = 'flex flex-wrap gap-1.5'
  // A label beside its controls where the card has room, above them where it has not.
  const band = 'mt-2 flex flex-col gap-1 @min-[26rem]:flex-row @min-[26rem]:items-start @min-[26rem]:gap-3'
  const head = `${label} min-h-0! @min-[26rem]:min-h-[var(--noir-hit)]!`
  const does = `mt-1 text-[11px] leading-snug ${muted}`
  return (
    <div className="@container" data-sloane={asWritten(self) ? 'written' : 'set'}>
      <div className="mt-3 rounded-noir-control bg-noir-control px-3 py-2" data-sloane-sample={ask}>
        <div aria-live="polite">
          <p className={`text-[12px] leading-snug ${muted}`}>“{asked}”</p>
          <p className="mt-1 text-[14px] leading-snug" data-sloane-says>{typeset(line)}</p>
        </div>
        <div className={`mt-2 ${row}`}>
          {onHear && <button type="button" onClick={() => onHear(line)} className={chip} data-action="sloane-hear" title="Hear this line as Sloane is set now (the city's sound must be on)">Hear it</button>}
          <button type="button" onClick={() => setTurn(turn + 1)} className={chip} data-action="sloane-ask">Ask something else</button>
        </div>
      </div>
      <p className={`mt-3 text-[12px] leading-snug ${muted}`}>Set how {CONCIERGE_NAME} talks here, or just say it to {CONCIERGE_NAME}: “be brief”, “be formal”, “no jokes”, “only speak when I ask”.</p>
      {DIAL_WORDS.map(({ dial, label: name, stops }) => (
        <div key={dial} className={band}>
          <div className={head}>{name}</div>
          <div className="min-w-0 flex-1">
            <div className={row} role="radiogroup" aria-label={name} data-sloane-dial={dial}>
              {stops.map(({ stop, label: word, does: what }) => (
                <button key={stop} type="button" role="radio" aria-checked={self[dial] === stop} title={cap(what)} onClick={() => store.set(dial, stop)} className={chip} data-sloane-stop={stop}>{word}</button>
              ))}
            </div>
            <p className={does} data-sloane-does={dial}>{cap(stopWords(dial, self[dial])?.does ?? '')}</p>
          </div>
        </div>
      ))}
      <div className={band}>
        <div className={head}>Voice</div>
        <div className="min-w-0 flex-1">
          <div className={row} role="radiogroup" aria-label="Voice profile" data-sloane-voices>
            {VOICE_PROFILES.map((p) => (
              <button key={p.name} type="button" role="radio" aria-checked={self.voice === p.name} title={cap(p.blurb)} onClick={() => store.set('voice', p.name)} className={`${chip} capitalize`} data-sloane-voice={p.name}>{p.name}</button>
            ))}
          </div>
          <p className={does}>{typeset(cap(voiceProfile(self.voice)?.blurb ?? ''))}. This shapes the voice your device has; one you choose from a speech provider is heard as it comes.</p>
        </div>
      </div>
      <div className={band}>
        <div className={head}>Pronouns</div>
        <div className={`min-w-0 flex-1 ${row}`} role="radiogroup" aria-label="Pronouns" data-sloane-pronouns>
          {PRONOUNS.map((p) => (
            <button key={p} type="button" role="radio" aria-checked={self.pronouns === p} onClick={() => store.set('pronouns', p)} className={chip} data-sloane-pronoun={p}>{p}</button>
          ))}
        </div>
      </div>
      <NatureEditor
        name={CONCIERGE_NAME}
        nature={natureOfSelf(self)}
        own={self.nature !== null}
        onChange={(next) => store.set('nature', next)}
        given={{ label: `As the city wrote ${CONCIERGE_NAME}`, title: `The nature the city wrote ${CONCIERGE_NAME} with` }}
        says={selfAnswer('mind', { ...SELF_DEFAULT, nature: self.nature })}
        pill={pill}
        muted={muted}
        rule={rule}
        label={label}
      />
      <div className={`mt-3 border-t pt-3 ${rule}`}>
        <button type="button" onClick={() => store.reset()} aria-pressed={asWritten(self)} className={chip} data-action="sloane-reset">Everything as the city wrote it</button>
        <p className={`mt-2 text-[11px] leading-snug ${muted}`}>Nothing here changes that {CONCIERGE_NAME} is software and says so, or what someone who needs help is told. All of it is kept on this device; a language model you set up to write for {CONCIERGE_NAME} is told what you chose.</p>
      </div>
    </div>
  )
}
