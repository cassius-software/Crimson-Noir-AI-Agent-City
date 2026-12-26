// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the dials for an agent's nature on the wardrobe card's Agents tab (Customizer.tsx):
 * who one of the player's own agents is, apart from what they are for (08_Swarm/nature.ts). It shows what the nature
 * reads as (the two strongest leanings, the mind, the drives, the birth year, and a line the agent would say of
 * themselves). "Set it yourself" opens the dials under that: five rows of six stops for the leanings, the sixteen
 * minds, the nine drives by centre with which centre leads, and the year by phase and animal with how keenly it is
 * kept. They are shut until asked for, because the look is below them and a pad's menu steps through every button.
 * Every control is a button in a labelled group, so a finger, a keyboard, a pad's menu and switch scanning reach it as
 * they reach the rest of the card. Each press hands a whole, valid nature to `onChange`; "As their name gives" hands
 * null. It keeps nothing of the nature itself: the roster does, on this device. Nothing here is about the player.
 * What breaks if it is removed? An agent's nature can be set from the console alone, which a phone does not have.
 */
import { useId, useState } from 'react'
import {
  ANIMALS, CENTRES, DRIVES, KEEPS_WORDS, LEVELS, MIND_LETTERS, PHASES, POLES, TRAITS, centreDrives, drivesLine, mindLine, mindOf, natureLine, traitWord,
  withDrive, withKeeps, withLead, withLevel, withMindOf, withYear, yearAnimal, yearName, yearNamed, yearPhase, type Centre, type Nature,
} from '../08_Swarm/nature.ts'
import { natureLines } from '../08_Swarm/natureTalk.ts'

export interface NatureEditorProps {
  /** The agent's name, for the labels a screen reader hears. */
  name: string
  /** The nature in force: the one the player set, else the one the name gives. */
  nature: Nature
  /** Whether the player set it (false: it is the name's own). */
  own: boolean
  /** A whole nature to keep, or null for the name's own again. */
  onChange(next: Nature | null): void
  /** The card's classes for a pill, a muted line and a rule (Customizer.tsx Theme). */
  pill: string
  muted: string
  rule: string
  /** The classes of the card's label column, so these rows line up with the ones above. */
  label: string
}

/** How far a stop leans, drawn: one, two or three marks. Its words are the button's name. */
const MARKS = ['', '•', '••', '•••'] as const

/** The leanings' stops by side, the dead middle between them left out: strongest to slightest, then slightest to strongest. */
const SIDES = [LEVELS.slice(0, 3), LEVELS.slice(3)] as const

/**
 * A stop on a narrow card is a sixth of its width, so a row never breaks in two (48 px on a phone 390 px wide, 43 px on
 * one of 360), and as tall as any other control; on a wide card it is as wide as it is tall (--noir-hit).
 */
const STOP = 'min-w-0! flex-1 rounded-full py-0.5 text-[12px] @min-[31rem]:min-w-[var(--noir-hit)]! @min-[31rem]:flex-none @min-[31rem]:px-1.5'

const CENTRE_WORDS: Readonly<Record<Centre, string>> = { gut: 'Gut', heart: 'Heart', head: 'Head' }
const KEEPS_SHORT = ['Makes little of it', 'Keeps it lightly', 'Keeps it keenly'] as const
const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1)
/** As the card sets its words: the apostrophe the lines are written with, curled. */
const typeset = (s: string): string => s.replaceAll("'", '’')

export function NatureEditor({ name, nature, own, onChange, pill, muted, rule, label }: NatureEditorProps) {
  const [open, setOpen] = useState(false)
  const dials = useId()
  const mind = mindOf(nature.levels)
  const lead = DRIVES[nature.drives[0] - 1].centre
  const phase = yearPhase(nature.year), animal = yearAnimal(nature.year)
  const chip = `rounded-full px-2.5 py-0.5 text-[12px] ${pill}`
  const side = `text-[12px] ${muted}`
  const row = 'flex min-w-0 flex-1 flex-wrap gap-1.5'
  return (
    <div className={`@container mt-3 border-t pt-3 ${rule}`} data-nature={own ? 'own' : 'name'}>
      <div className="flex items-start gap-3">
        <div className={label}>Nature</div>
        <div className={row}>
          <button type="button" onClick={() => onChange(null)} aria-pressed={!own} className={chip} data-action="nature-name" title={`The nature the name ${name} gives`}>As their name gives</button>
          <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-controls={dials} className={`${chip} ${own ? 'is-active' : ''}`} data-action="nature-dials">Set it yourself</button>
        </div>
      </div>
      <dl className="mt-2 grid grid-cols-[5rem_1fr] gap-x-3 gap-y-0.5 text-[12px]" data-nature-reads aria-label={`${name}'s nature reads as`}>
        <dt className={muted}>Reads as</dt><dd data-nature-line>{natureLine(nature.levels)}</dd>
        <dt className={muted}>Mind</dt><dd data-nature-mind-line>{cap(mindLine(mind))}</dd>
        <dt className={muted}>Drives</dt><dd data-nature-drives-line>{typeset(cap(drivesLine(nature.drives).split(': ')[1] ?? ''))}</dd>
        <dt className={muted}>Year</dt><dd data-nature-year-line>{yearName(nature.year)} · {KEEPS_WORDS[nature.keeps]}</dd>
        <dt className={muted}>Says</dt><dd data-nature-says>“{typeset(natureLines(nature, 'mind')[0])}”</dd>
      </dl>
      <div id={dials} hidden={!open} data-nature-dials>
        {open && (
          <>
            <div className="mt-3 flex flex-col gap-2 @min-[31rem]:gap-1.5">
              {TRAITS.map((trait, i) => (
                <div key={trait} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 @min-[31rem]:flex-nowrap @min-[31rem]:justify-start" role="radiogroup" aria-label={`${POLES[trait].dial}: ${POLES[trait].low} or ${POLES[trait].high}`} data-nature-dial={trait}>
                  <span className={`${side} @min-[31rem]:w-20 @min-[31rem]:shrink-0 @min-[31rem]:text-right`} aria-hidden="true">{POLES[trait].low}</span>
                  <span className={`${side} @min-[31rem]:order-last`} aria-hidden="true">{POLES[trait].high}</span>
                  <div className="flex w-full gap-x-2.5 @min-[31rem]:w-auto @min-[31rem]:gap-x-3.5">
                    {SIDES.map((levels) => (
                      <div key={levels[0]} className="flex flex-1 gap-1 @min-[31rem]:flex-none @min-[31rem]:gap-1.5">
                        {levels.map((level) => (
                          <button key={level} type="button" role="radio" aria-checked={nature.levels[i] === level} aria-label={cap(traitWord(trait, level))} title={cap(traitWord(trait, level))} onClick={() => onChange(withLevel(nature, i, level))} className={`${STOP} ${pill}`} data-nature-level={level}>
                            <span aria-hidden="true">{MARKS[Math.abs(level)]}</span>
                          </button>
                        ))}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-3 flex items-start gap-3">
              <div className={label}>Mind</div>
              <div className={row} role="radiogroup" aria-label="Mind, by its four letters">
                {MIND_LETTERS.map((letters) => (
                  <button key={letters} type="button" role="radio" aria-checked={mind.letters === letters} title={cap(mindLine(mindOf(withMindOf(nature, letters).levels)))} onClick={() => onChange(withMindOf(nature, letters))} className={`${chip} font-noir-mono`} data-nature-mind={letters}>{letters}</button>
                ))}
              </div>
            </div>
            <div className="mt-2 flex items-start gap-3">
              <div className={label}>Drives</div>
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                {CENTRES.map((centre) => (
                  <div key={centre} className="flex items-start gap-1.5" role="radiogroup" aria-label={`${CENTRE_WORDS[centre]}: what moves them`} data-nature-centre={centre}>
                    <span className={`flex min-h-[var(--noir-hit)] w-10 shrink-0 items-center ${side}`} aria-hidden="true">{CENTRE_WORDS[centre]}</span>
                    <div className={row}>
                      {centreDrives(centre).map((n) => (
                        <button key={n} type="button" role="radio" aria-checked={nature.drives.includes(n)} onClick={() => onChange(withDrive(nature, n))} className={chip} data-nature-drive={n}>{typeset(cap(DRIVES[n - 1].aim))}</button>
                      ))}
                    </div>
                  </div>
                ))}
                <div className="flex items-start gap-1.5" role="radiogroup" aria-label="Which comes first" data-nature-leads>
                  <span className={`flex min-h-[var(--noir-hit)] w-10 shrink-0 items-center ${side}`} aria-hidden="true">First</span>
                  <div className={row}>
                    {CENTRES.map((centre) => (
                      <button key={centre} type="button" role="radio" aria-checked={lead === centre} onClick={() => onChange(withLead(nature, centre))} className={chip} data-nature-lead={centre}>{CENTRE_WORDS[centre]}</button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
            <div className="mt-2 flex items-start gap-3">
              <div className={label}>Year</div>
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                <div className={row} role="radiogroup" aria-label="Birth year: the phase">
                  {PHASES.map((p) => (
                    <button key={p} type="button" role="radio" aria-checked={phase === p} onClick={() => onChange(withYear(nature, yearNamed(p, animal)))} className={chip} data-nature-phase={p}>{p}</button>
                  ))}
                </div>
                <div className={row} role="radiogroup" aria-label="Birth year: the animal">
                  {ANIMALS.map((a) => (
                    <button key={a} type="button" role="radio" aria-checked={animal === a} onClick={() => onChange(withYear(nature, yearNamed(phase, a)))} className={chip} data-nature-animal={a}>{a}</button>
                  ))}
                </div>
                <div className={row} role="radiogroup" aria-label="How they keep the count of years">
                  {KEEPS_SHORT.map((words, k) => (
                    <button key={words} type="button" role="radio" aria-checked={nature.keeps === k} onClick={() => onChange(withKeeps(nature, k))} className={chip} data-nature-keeps={k}>{words}</button>
                  ))}
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
