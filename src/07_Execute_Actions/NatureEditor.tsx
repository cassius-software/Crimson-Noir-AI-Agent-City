// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the dials for a nature on the wardrobe card (Customizer.tsx): who one of the player's
 * own agents is, apart from what they are for (08_Swarm/nature.ts), and Sloane too, on their own tab (SloaneEditor.tsx;
 * `given` and `says` are what differs there). It shows what the nature reads as (the two strongest leanings, the mind,
 * the drives, the birth year, and a line the agent would say of themselves). "Set it yourself" opens the dials under
 * that: five rows of six stops for the leanings; the mind in
 * three small groups, which way it turns, the faculty that comes first and the one that helps it; the nine drives by
 * centre with which centre leads; and the year by phase and animal with how keenly it is kept. They are shut until
 * asked for, because the look is below them and a keyboard and switch scanning step through every button.
 * Every control is a button in a labelled group, so a finger, a mouse, a keyboard and switch scanning reach it as they
 * reach the rest of the card (a pad's buttons reach neither: the card has no pad navigation). Each press hands a
 * whole, valid nature to `onChange`, and a press on what is chosen already hands nothing; "As their name gives" hands
 * null. It keeps nothing of the nature itself: the roster does, on this device. Nothing here is about the player.
 * The rows measure the card, not the window (container queries), so a phone, a narrow split and text at 200 % each
 * give a label its own line, and then a leaning's two sides theirs, before anything would run past the card's edge.
 * What breaks if it is removed? An agent's nature can be set from the console alone, which a phone does not have.
 */
import { Fragment, useId, useState } from 'react'
import {
  ANIMALS, CENTRES, DRIVES, FACULTIES, KEEPS_WORDS, LEVELS, PHASES, POLES, TRAITS, centreDrives, drivesLine, mindLine, mindOf, natureLine, secondsTo, traitWord,
  withDrive, withKeeps, withLead, withLevel, withMindPart, withYear, yearAnimal, yearName, yearNamed, yearPhase, type Centre, type Nature,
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
  /** Optional: the words of the button that gives the first nature back, where it is not a name's own (Sloane's). */
  given?: { readonly label: string; readonly title: string }
  /** Optional: the line under "Says", where it is not an agent's (Sloane's own answer). */
  says?: string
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
 * one of 360), and as tall as any other control; on a wide card it is as wide as it is tall (--noir-hit). Where the
 * card has less than 12 rem of its own, as on a phone at 150 % text and up, each side of a leaning takes a row.
 */
const STOP = 'min-w-0! flex-1 rounded-full py-0.5 text-[12px] @min-[31rem]:min-w-[var(--noir-hit)]! @min-[31rem]:flex-none @min-[31rem]:px-1.5'

/**
 * A leaning laid out: each side's word and its three stops. Under 12 rem each side has its word above its own row; from
 * there the two words stand over one row of six; from 31 rem all of it is one line, a word at either end.
 */
const LEANING = 'grid grid-cols-1 items-center gap-x-2.5 gap-y-1 @min-[12rem]:grid-cols-2 @min-[31rem]:grid-cols-[5rem_auto_auto_1fr] @min-[31rem]:gap-x-3.5'
const LOW = { word: '@min-[12rem]:order-1 @min-[31rem]:text-right', stops: '@min-[12rem]:order-3 @min-[31rem]:order-2' } as const
const HIGH = { word: '@min-[12rem]:order-2 @min-[12rem]:text-right @min-[31rem]:order-4 @min-[31rem]:text-left', stops: '@min-[12rem]:order-4 @min-[31rem]:order-3' } as const

const TURNS = ['outward', 'inward'] as const
const CENTRE_WORDS: Readonly<Record<Centre, string>> = { gut: 'Gut', heart: 'Heart', head: 'Head' }
const KEEPS_SHORT = ['Makes little of it', 'Keeps it lightly', 'Keeps it keenly'] as const
const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1)
/** As the card sets its words: the apostrophe the lines are written with, curled. */
const typeset = (s: string): string => s.replaceAll("'", '’')

export function NatureEditor({ name, nature, own, onChange, given, says, pill, muted, rule, label }: NatureEditorProps) {
  const [open, setOpen] = useState(false)
  const dials = useId()
  const mind = mindOf(nature.levels)
  const lead = DRIVES[nature.drives[0] - 1].centre
  const phase = yearPhase(nature.year), animal = yearAnimal(nature.year)
  const chip = `rounded-full px-2.5 py-0.5 text-[12px] ${pill}`
  const side = `text-[12px] ${muted}`
  const row = 'flex min-w-0 flex-1 flex-wrap gap-1.5'
  // A label beside its controls where the card has room, above them where it has not: the outer ones, then the inner.
  const band = 'flex flex-col gap-1 @min-[26rem]:flex-row @min-[26rem]:items-start @min-[26rem]:gap-3'
  const head = `${label} min-h-0! @min-[26rem]:min-h-[var(--noir-hit)]!`
  const line = 'flex flex-col gap-x-1.5 @min-[12rem]:flex-row @min-[12rem]:items-start'
  const what = `flex w-10 shrink-0 items-center @min-[12rem]:min-h-[var(--noir-hit)] ${side}`
  /** Hands `next` on, unless it is what is there: a press on the lit stop is no change (nature.ts gives the nature back). */
  const put = (next: Nature): void => { if (next !== nature) onChange(next) }
  return (
    <div className={`@container mt-3 border-t pt-3 ${rule}`} data-nature={own ? 'own' : 'name'}>
      <div className="flex flex-col gap-1 @min-[14rem]:flex-row @min-[14rem]:items-start @min-[14rem]:gap-3">
        <div className={label}>Nature</div>
        <div className={row}>
          <button type="button" onClick={() => onChange(null)} aria-pressed={!own} className={chip} data-action="nature-name" title={given?.title ?? `The nature the name ${name} gives`}>{given?.label ?? 'As their name gives'}</button>
          <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-controls={dials} className={`${chip} ${own ? 'is-active' : ''}`} data-action="nature-dials">Set it yourself</button>
        </div>
      </div>
      <dl className="mt-2 grid grid-cols-1 gap-x-3 gap-y-0.5 text-[12px] @min-[14rem]:grid-cols-[5rem_1fr]" data-nature-reads aria-label={`${name}'s nature reads as`}>
        <dt className={muted}>Reads as</dt><dd data-nature-line>{natureLine(nature.levels)}</dd>
        <dt className={muted}>Mind</dt><dd data-nature-mind-line>{cap(mindLine(mind))}</dd>
        <dt className={muted}>Drives</dt><dd data-nature-drives-line>{typeset(cap(drivesLine(nature.drives).split(': ')[1] ?? ''))}</dd>
        <dt className={muted}>Year</dt><dd data-nature-year-line>{yearName(nature.year)} · {KEEPS_WORDS[nature.keeps]}</dd>
        <dt className={muted}>Says</dt><dd data-nature-says>“{typeset(says ?? natureLines(nature, 'mind')[0])}”</dd>
      </dl>
      <div id={dials} hidden={!open} data-nature-dials>
        {open && (
          <>
            <div className="mt-3 flex flex-col gap-2 @min-[31rem]:gap-1.5">
              {TRAITS.map((trait, i) => (
                <div key={trait} className={LEANING} role="radiogroup" aria-label={`${POLES[trait].dial}: ${POLES[trait].low} or ${POLES[trait].high}`} data-nature-dial={trait}>
                  {SIDES.map((levels, high) => (
                    <Fragment key={levels[0]}>
                      <span className={`${side} ${high ? HIGH.word : LOW.word}`} aria-hidden="true">{high ? POLES[trait].high : POLES[trait].low}</span>
                      <div className={`flex gap-1 @min-[31rem]:gap-1.5 ${high ? HIGH.stops : LOW.stops}`}>
                        {levels.map((level) => (
                          <button key={level} type="button" role="radio" aria-checked={nature.levels[i] === level} aria-label={cap(traitWord(trait, level))} title={cap(traitWord(trait, level))} onClick={() => put(withLevel(nature, i, level))} className={`${STOP} ${pill}`} data-nature-level={level}>
                            <span aria-hidden="true">{MARKS[Math.abs(level)]}</span>
                          </button>
                        ))}
                      </div>
                    </Fragment>
                  ))}
                </div>
              ))}
            </div>
            <div className={`mt-3 ${band}`}>
              <div className={head}>Mind</div>
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                <div className={line} role="radiogroup" aria-label="Which way their mind turns" data-nature-turns>
                  <span className={what} aria-hidden="true">Turn</span>
                  <div className={row}>
                    {TURNS.map((turn) => (
                      <button key={turn} type="button" role="radio" aria-checked={mind.outward === (turn === 'outward')} onClick={() => put(withMindPart(nature, { outward: turn === 'outward' }))} className={chip} data-nature-turn={turn}>{cap(turn)}</button>
                    ))}
                  </div>
                </div>
                <div className={line} role="radiogroup" aria-label="What they go by first" data-nature-firsts>
                  <span className={what} aria-hidden="true">First</span>
                  <div className={row}>
                    {FACULTIES.map((faculty) => (
                      <button key={faculty} type="button" role="radio" aria-checked={mind.first === faculty} onClick={() => put(withMindPart(nature, { first: faculty }))} className={chip} data-nature-first={faculty}>{cap(faculty)}</button>
                    ))}
                  </div>
                </div>
                <div className={line} role="radiogroup" aria-label={`What helps their ${mind.first}`} data-nature-seconds>
                  <span className={what} aria-hidden="true">Then</span>
                  <div className={row}>
                    {secondsTo(mind.first).map((faculty) => (
                      <button key={faculty} type="button" role="radio" aria-checked={mind.second === faculty} onClick={() => put(withMindPart(nature, { second: faculty }))} className={chip} data-nature-second={faculty}>{cap(faculty)}</button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
            <div className={`mt-2 ${band}`}>
              <div className={head}>Drives</div>
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                {CENTRES.map((centre) => (
                  <div key={centre} className={line} role="radiogroup" aria-label={`${CENTRE_WORDS[centre]}: what moves them`} data-nature-centre={centre}>
                    <span className={what} aria-hidden="true">{CENTRE_WORDS[centre]}</span>
                    <div className={row}>
                      {centreDrives(centre).map((n) => (
                        <button key={n} type="button" role="radio" aria-checked={nature.drives.includes(n)} onClick={() => put(withDrive(nature, n))} className={chip} data-nature-drive={n}>{typeset(cap(DRIVES[n - 1].aim))}</button>
                      ))}
                    </div>
                  </div>
                ))}
                <div className={line} role="radiogroup" aria-label="Which comes first" data-nature-leads>
                  <span className={what} aria-hidden="true">First</span>
                  <div className={row}>
                    {CENTRES.map((centre) => (
                      <button key={centre} type="button" role="radio" aria-checked={lead === centre} onClick={() => put(withLead(nature, centre))} className={chip} data-nature-lead={centre}>{CENTRE_WORDS[centre]}</button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
            <div className={`mt-2 ${band}`}>
              <div className={head}>Year</div>
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                <div className={row} role="radiogroup" aria-label="Birth year: the phase">
                  {PHASES.map((p) => (
                    <button key={p} type="button" role="radio" aria-checked={phase === p} onClick={() => put(withYear(nature, yearNamed(p, animal)))} className={chip} data-nature-phase={p}>{p}</button>
                  ))}
                </div>
                <div className={row} role="radiogroup" aria-label="Birth year: the animal">
                  {ANIMALS.map((a) => (
                    <button key={a} type="button" role="radio" aria-checked={animal === a} onClick={() => put(withYear(nature, yearNamed(phase, a)))} className={chip} data-nature-animal={a}>{a}</button>
                  ))}
                </div>
                <div className={row} role="radiogroup" aria-label="How they keep the count of years">
                  {KEEPS_SHORT.map((words, k) => (
                    <button key={words} type="button" role="radio" aria-checked={nature.keeps === k} onClick={() => put(withKeeps(nature, k))} className={chip} data-nature-keeps={k}>{words}</button>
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
