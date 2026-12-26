// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the first thing a new visitor sees: a quiet full-screen card on the brand's ink where
 * Sloane, the concierge, talks them into their city in plain words. Four short turns (a name, where to start, what time of
 * day, sound on or off), each answered with one typed word or one tap, while the lakefront metropolis is built in the
 * background (lakefrontClient.ts over its worker) and its progress is told in plain words under the conversation; a
 * small map of the five regions appears as soon as it is built, with the visitor's start marked. At the end one button
 * walks in. A returning visitor never sees this (script.ts needsOnboarding); someone who knows their way around has a
 * skip link to the expert path (the procedural city, the page's own defaults). The words are the script's, or the
 * configured model's rewording of them when it answers in time (voice.ts). The card speaks the player's language
 * (src/lang/en/onboarding.ts), with a language button at its foot so a newcomer can switch before the first answer;
 * the model rewords English lines only and Sloane's voice speaks the English line. Built from the brand tokens alone
 * (src/brand/tokens.css): black glass on ink, titanium words, crimson for the rule, a dot and the button that walks in.
 * What breaks if it is removed? A first visitor is dropped into the city with no idea what it is or what to do, and the
 * lakefront map is never built for them.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type JSX } from 'react'
import { REGIONS, ZONE, type Zone } from '../../01_Initialize_World/lakefront.ts'
import { LakefrontBuilder, type BuilderPort } from '../../01_Initialize_World/lakefrontClient.ts'
import type { BuildStage } from '../../01_Initialize_World/lakefrontPack.ts'
import type { RegionPack } from '../../01_Initialize_World/region/pack.ts'
import { NAME_MAX, saveProfile, sanitizeName, seedFromName } from '../../05_Observe_Environment/profile.ts'
import { MonolithLogo } from '../../MonolithLogo.tsx'
import { cycleLanguage } from '../../lang/browser.ts'
import { LanguageGlyph } from '../../lang/LanguageGlyph.tsx'
import { SOURCE } from '../../lang/locales.ts'
import { languageName, tr, trEnglish } from '../../lang/store.ts'
import { useLang } from '../../lang/useLang.ts'
import { CONCIERGE_NAME } from '../Concierge.tsx'
import {
  NO_ANSWERS, SKIPPED, answer, choicesFor, lineFor, nextStep, optionsFrom, outcomeOf, said, saveOnboarding, type Answers, type SavedOnboarding, type Step,
} from './script.ts'
import { scriptedVoice, type Voice } from './voice.ts'

/** What the onboarding hands the page when it is over. */
export interface Outcome {
  saved: SavedOnboarding
  /** The page options the answers set (none when skipped). */
  options: { startHour: number; audio: boolean } | null
  /** The map built in the background, starting where the visitor chose (null when skipped, or when the build failed). */
  pack: RegionPack | null
}

/**
 * A turn of the conversation so far, kept as what was asked and answered rather than as words, so a switch of language
 * redraws the whole conversation; Sloane's turn keeps the model's rewording where there was one (English only).
 */
type Turn = { who: 'sloane'; step: Step; answers: Answers; reworded: string | null } | { who: 'you'; step: Step; answers: Answers }

/** The ink shades the five regions and the lake are drawn in on the small map (titanium steps; crimson is the start). */
const ZONE_INK: readonly string[] = ['#5a5a60', '#8c8c90', '#c8c8cc', '#2c2e36', '#e7e9ec', '#0a0a0e']

/** The small map: one pixel per block, the five regions in titanium, the sea in ink, the start as a crimson dot. */
function ZoneMap({ zones, blocks, start }: { zones: Uint8Array; blocks: number; start: Zone | null }): JSX.Element {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current
    const ctx = c?.getContext('2d')
    if (!c || !ctx) return
    c.width = blocks; c.height = blocks
    const img = ctx.createImageData(blocks, blocks)
    let sk = 0, sm = 0, sn = 0
    for (let i = 0; i < blocks * blocks; i++) {
      const z = zones[i]
      const hex = ZONE_INK[z] ?? ZONE_INK[5]
      img.data[i * 4] = parseInt(hex.slice(1, 3), 16); img.data[i * 4 + 1] = parseInt(hex.slice(3, 5), 16); img.data[i * 4 + 2] = parseInt(hex.slice(5, 7), 16); img.data[i * 4 + 3] = 255
      if (start !== null && z === start) { sk += (i % blocks) + 0.5; sm += Math.floor(i / blocks) + 0.5; sn++ }
    }
    ctx.putImageData(img, 0, 0)
    if (sn) {
      ctx.fillStyle = '#e8203a'
      ctx.beginPath(); ctx.arc(sk / sn, sm / sn, Math.max(1.5, blocks / 40), 0, Math.PI * 2); ctx.fill()
    }
  }, [zones, blocks, start])
  const where = start === null ? 'Your city, seen from above: five regions and the lake.' : `Your city from above. The red dot is where you start: ${REGIONS[start].name}.`
  return <canvas ref={ref} role="img" aria-label={where} className="h-28 w-28 rounded-noir-control border border-noir-control-edge [image-rendering:pixelated]" style={{ imageRendering: 'pixelated' }} />
}

export interface OnboardingProps {
  /** The world seed (the page's `?seed`, 1337 by default): the map is built for it. */
  seed: number
  onDone(outcome: Outcome): void
  /** The builder's port: the worker (lakefrontWorkerPort.ts builderPort), or the inline one. */
  port(): BuilderPort
  /** Who says the lines: the script, or the configured model over it (voice.ts). */
  voice?: Voice
  /** Sloane's spoken voice (speaker.ts): the last line is said aloud once the visitor has chosen sound on. */
  speaker?: { speak(text: string): Promise<unknown>; stop(): void }
}

export function Onboarding({ seed, onDone, port, voice = scriptedVoice(), speaker }: OnboardingProps): JSX.Element {
  // The card draws again when the player switches language (the button at its foot, or a key of the page's).
  const lang = useLang()
  const english = lang.tag === SOURCE
  const [step, setStep] = useState<Step>('name')
  const [answers, setAnswers] = useState<Answers>(NO_ANSWERS)
  const [turns, setTurns] = useState<Turn[]>([])
  const [reworded, setReworded] = useState<{ step: Step; text: string } | null>(null)
  const [typed, setTyped] = useState('')
  const [stage, setStage] = useState<BuildStage | null>(null)
  const [zones, setZones] = useState<{ grid: Uint8Array; blocks: number } | null>(null)
  const [failed, setFailed] = useState<string | null>(null)
  const [leaving, setLeaving] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const builderRef = useRef<LakefrontBuilder | null>(null)
  const doneRef = useRef(onDone)
  useEffect(() => { doneRef.current = onDone }, [onDone])

  // The build starts the moment the card opens, before a word is said.
  useEffect(() => {
    let b: LakefrontBuilder
    try {
      b = new LakefrontBuilder(seed, port(), {
        onStage: (s) => setStage(s),
        onBuilt: (_counts, grid) => setZones({ grid, blocks: Math.round(Math.sqrt(grid.length)) }),
      })
    } catch (err) {
      setFailed(err instanceof Error ? err.message : String(err))
      return
    }
    builderRef.current = b
    b.pack(ZONE.metropolis).catch((err: unknown) => setFailed(err instanceof Error ? err.message : String(err)))
    return () => { b.dispose(); builderRef.current = null }
  }, [seed, port])

  // Sloane's line for the step: the script at once, in the language in use; in English, the model's rewording if it
  // comes in time (the model is asked and answers in English, so another language keeps the script's line).
  useEffect(() => {
    if (!english) return
    const scripted = lineFor(step, answers, CONCIERGE_NAME)
    const ctl = new AbortController()
    void voice.say(scripted, ctl.signal).then((s) => { if (!ctl.signal.aborted && s !== scripted) setReworded({ step, text: s }) })
    return () => ctl.abort()
    // The answers a step's line reads were fixed when the step was entered.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, voice, english])
  const line = english && reworded?.step === step ? reworded.text : lineFor(step, answers, CONCIERGE_NAME)

  useEffect(() => { if (step === 'name') inputRef.current?.focus() }, [step])

  // Sloane speaks the lines after the sound question, once the visitor said On (before it nothing is known of their
  // wish, so nothing sounds); the scripted line is said, and the model's rewording, if it comes, is not said twice.
  // The voice speaks English (speaker.ts chooses English voices): the English of the line the card shows, in any
  // language, as a film keeps its voices and subtitles the rest.
  const speakerRef = useRef(speaker)
  useEffect(() => { speakerRef.current = speaker }, [speaker])
  useEffect(() => {
    if (answers.audio !== true || step === 'name' || step === 'place' || step === 'time' || step === 'sound') return
    void speakerRef.current?.speak(lineFor(step, answers, CONCIERGE_NAME, trEnglish))
    // The scripted line is said; a rewording arriving later changes the card, not the voice.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, answers.audio])
  useEffect(() => () => speakerRef.current?.stop(), [])

  const choices = useMemo(() => choicesFor(step), [step])

  const take = useCallback((value: unknown) => {
    const next = answer(answers, step, value)
    setAnswers(next)
    const kept = reworded?.step === step ? reworded.text : null
    setTurns((t) => [...t, { who: 'sloane', step, answers, reworded: kept }, { who: 'you', step, answers: next }])
    setStep(nextStep(step))
  }, [answers, step, reworded])

  const onName = (e: FormEvent) => {
    e.preventDefault()
    take(sanitizeName(typed))
  }

  const finish = useCallback(async () => {
    if (leaving) return
    setLeaving(true)
    const name = sanitizeName(answers.name)
    if (name) saveProfile({ name, seed: seedFromName(name) })
    const saved = outcomeOf(answers)
    saveOnboarding(saved)
    let pack: RegionPack | null = null
    try { pack = (await builderRef.current?.pack(answers.place ?? ZONE.metropolis)) ?? null } catch (err) { setFailed(err instanceof Error ? err.message : String(err)) }
    doneRef.current({ saved, options: optionsFrom(answers), pack })
  }, [answers, leaving])

  const skip = useCallback(() => {
    if (leaving) return
    setLeaving(true)
    saveOnboarding(SKIPPED)
    doneRef.current({ saved: SKIPPED, options: null, pack: null })
  }, [leaving])

  const building = stage !== 'ready' && !failed
  const progress = failed ? tr('onboarding.buildFailed') : tr('onboarding.stage', { stage: stage ?? 'none' })

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="onboarding-title" data-onboarding={step} className="ui-zoom absolute inset-0 z-[1100] flex overflow-y-auto bg-noir-ink px-4 py-6 font-noir-text text-noir-titanium-200 antialiased">
      <div className="noir-panel m-auto flex w-full max-w-md flex-col gap-4 p-4 sm:p-6">
        <header className="flex items-center gap-3">
          <MonolithLogo size={28} title="" />
          <div className="min-w-0">
            <div id="onboarding-title" className="truncate text-[17px] font-semibold leading-[22px] text-noir-titanium-100">{CONCIERGE_NAME}</div>
            <div className="noir-label">{tr('onboarding.guide')}</div>
          </div>
          <span className="ms-auto inline-block h-2 w-2 rounded-full bg-noir-crimson" aria-hidden="true" />
        </header>
        <div className="noir-rule" aria-hidden="true" />

        <ol className="flex flex-col gap-2 text-[15px] leading-5" aria-label={tr('onboarding.saidSoFar')}>
          {turns.map((t, i) => (
            <li key={i} className={t.who === 'sloane' ? 'max-w-[90%] text-noir-titanium-300' : 'max-w-[90%] self-end rounded-noir-control border border-noir-control-edge bg-noir-control px-3 py-1.5 text-noir-titanium-100'}>
              {t.who === 'you' ? said(t.step, t.answers) : english && t.reworded !== null ? t.reworded : lineFor(t.step, t.answers, CONCIERGE_NAME)}
            </li>
          ))}
          <li className="text-noir-titanium-100" aria-live="polite" data-onboarding-line>{line}</li>
        </ol>

        {step === 'name' && (
          <form onSubmit={onName} className="flex gap-2">
            <input
              ref={inputRef}
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              maxLength={NAME_MAX}
              autoComplete="off"
              aria-label={tr('onboarding.yourName')}
              placeholder={tr('onboarding.yourName')}
              className="noir-field min-w-0 flex-1 px-3 py-2 text-[15px]"
            />
            <button type="submit" className="noir-button">{typed.trim() ? tr('onboarding.thatsMe') : tr('onboarding.skipName')}</button>
          </form>
        )}

        {choices && (
          <div className="flex flex-wrap gap-2" role="group" aria-label={tr('onboarding.yourAnswer')}>
            {choices.map((c) => (
              <button key={c.label} type="button" onClick={() => take(c.value)} title={tr(c.words[1])} className="noir-button" data-choice={c.label}>{tr(c.words[0])}</button>
            ))}
          </div>
        )}

        {step === 'ready' && (
          <div className="flex flex-col gap-3">
            <button type="button" onClick={() => void finish()} disabled={leaving} className="noir-button-primary self-start px-5 py-2.5 text-[15px] disabled:opacity-60" data-onboarding-enter>
              {leaving ? tr('onboarding.opening') : building ? tr('onboarding.walkInWhenReady') : tr('onboarding.walkIn')}
            </button>
          </div>
        )}

        <div className="border-t border-noir-divider" aria-hidden="true" />
        <footer className="flex items-center gap-3">
          {zones && <ZoneMap zones={zones.grid} blocks={zones.blocks} start={answers.place} />}
          <div className="min-w-0 flex-1">
            <div className="noir-label">{tr('onboarding.building')}</div>
            <div className="mt-1 text-[13px] leading-[18px] text-noir-titanium-300" aria-live="polite" data-onboarding-stage={stage ?? ''}>{progress}</div>
          </div>
        </footer>
        <div className="flex flex-wrap items-center gap-x-3">
          {/* The language, at hand before the first answer: Auto, then each language in turn (src/lang/browser.ts
              cycleLanguage, as the Menu's item does), kept between visits. The globe finds it in any language. */}
          <button type="button" onClick={() => cycleLanguage()} className="inline-flex min-h-[var(--noir-hit)] items-center text-[13px] text-noir-titanium-300 underline-offset-2 hover:text-noir-titanium-100 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-noir-crimson-tint" data-onboarding-lang>
            <LanguageGlyph />{tr('menu.language', { name: languageName() })}
          </button>
          <button type="button" onClick={skip} className="ms-auto inline-flex min-h-[var(--noir-hit)] items-center text-[13px] text-noir-titanium-300 underline-offset-2 hover:text-noir-titanium-100 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-noir-crimson-tint" data-onboarding-skip>
            {tr('onboarding.skipAll')}
          </button>
        </div>
      </div>
    </div>
  )
}
