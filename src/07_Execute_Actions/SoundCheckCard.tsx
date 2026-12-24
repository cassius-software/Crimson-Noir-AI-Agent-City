// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the sound check's card (soundCheck.ts has the why and the logic): opened by
 * `?soundcheck` in the address, over everything, from the first render (a city that never starts can still say what
 * its device plays). One beep a step, each started by a press (a browser starts sound only from one), then "Did you
 * hear it?" with two buttons; the last two steps release the microphone first, and only where it was open. At the end
 * the verdict in plain words, the report to copy or photograph, and, where the microphone was the cause, the choice to
 * keep it off so the city is heard at once. The microphone is opened again when the card goes unless that was chosen.
 * What breaks if it is removed? `?soundcheck` opens nothing, and a silent device has no way to say why.
 */
import { useCallback, useEffect, useId, useRef, useState, type JSX } from 'react'
import { BRAND } from '../brand.ts'
import { deviceHints, pageBuild, pageEnv, platformOf, type UaData } from './bootFailure.ts'
import { usePadNav } from './padNav.ts'
import {
  BEEP, STEPS, playElement, playFresh, playStream, reportOf, stepsFor, verdictOf,
  type Answer, type Answers, type CityFacts, type MicFacts, type Played, type SoundFacts, type Step, type StepId,
} from './soundCheck.ts'

/** What the card needs of the page: the city's sound once the city has started, the microphone, and who reads speech. */
export interface SoundCheckHost {
  city(): { probe(): CityFacts; beep(): boolean; unlock(): void } | null
  mic: { readonly open: boolean; facts(): MicFacts; mute(): unknown; listen(): Promise<unknown> }
  /** Who reads speech now: the page's own recogniser's phase and the browser's recogniser's state, in words. */
  ears(): string
  adapter: string
}

const BUTTON = 'min-h-12 px-4 text-sm focus:outline-2 focus:outline-offset-2 focus:outline-noir-crimson-tint'
/** Clear of a phone's notch and home bar (RecoveryCard.tsx has the same). */
const SAFE_PADDING = {
  padding: 'max(12px, env(safe-area-inset-top)) max(12px, env(safe-area-inset-right)) max(12px, env(safe-area-inset-bottom)) max(12px, env(safe-area-inset-left))',
} as const
/** How long a released microphone is given before the next beep: the device closes, and a phone leaves call mode. */
const RELEASE_MS = 900
/** When, into the city's beep, its level is read (the first note is sounding and the leveller has settled). */
const READ_MS = 350
const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

/** The sound devices the browser lists, by kind and name; never an id. '' where it lists none or will not say. */
async function soundDevices(): Promise<string> {
  try {
    const list = await navigator.mediaDevices?.enumerateDevices?.()
    if (!list) return ''
    const of = (kind: string): string => {
      const all = list.filter((d) => d.kind === kind)
      if (all.length === 0) return 'none'
      const names = all.map((d) => d.label.replace(/[^\x20-\x7e]/g, '').trim().slice(0, 40)).filter((n) => n !== '')
      return names.length > 0 ? names.slice(0, 6).join(', ') : `${all.length} unnamed`
    }
    return `out: ${of('audiooutput')} · in: ${of('audioinput')}`
  } catch {
    return ''
  }
}

/** Everything the device says of itself at this moment (soundCheck.ts SoundFacts). */
async function gather(host: SoundCheckHost): Promise<SoundFacts> {
  const env = pageEnv()
  const p = platformOf(env.ua, env.touchPoints, env.standalone)
  const nav = navigator as Navigator & { userAgentData?: UaData; userActivation?: { hasBeenActive: boolean } }
  const [device, devices] = await Promise.all([deviceHints(nav.userAgentData), soundDevices()])
  return {
    build: pageBuild(),
    version: BRAND.version,
    worker: nav.serviceWorker?.controller ? 'yes' : 'no',
    agent: env.ua,
    device,
    os: `${p.os} · ${p.browser}${p.inApp ? " · inside another app's view" : ''}${env.native ? ' · the app' : ''}`,
    adapter: host.adapter,
    visible: `${document.visibilityState}${document.hasFocus() ? '' : ', not in front'}`,
    touched: nav.userActivation ? (nav.userActivation.hasBeenActive ? 'yes' : 'no') : '',
    city: host.city()?.probe() ?? null,
    mic: host.mic.facts(),
    ears: host.ears(),
    devices,
  }
}

/** The city's own beep: started, its level read while it sounds, then given its time. */
async function playCity(host: SoundCheckHost): Promise<Played> {
  const city = host.city()
  if (!city) return { ok: false, note: 'the city has not started' }
  city.unlock()
  // A press wakes an output that was asleep; it is given a moment to say so.
  if (city.probe().state !== 'running') await wait(400)
  const before = city.probe()
  if (!city.beep()) return { ok: false, note: `the city's sound is ${before.state}${before.context && before.context !== before.state ? ` (output ${before.context})` : ''}${before.failure ? `: ${before.failure}` : ''}` }
  await wait(READ_MS)
  const during = city.probe()
  await wait(BEEP.seconds * 1000 - READ_MS + 250)
  const after = city.probe()
  const level = during.level ? `${Math.round(during.level.rms)} dB (peak ${Math.round(during.level.peak)})` : 'no reading'
  return { ok: true, note: `mixer ${after.state} · level in the beep ${level} · clock moved ${(after.time - before.time).toFixed(1)} s` }
}

function play(step: Step, host: SoundCheckHost): Promise<Played> {
  return step.route === 'element' ? playElement() : step.route === 'fresh' ? playFresh() : step.route === 'stream' ? playStream() : playCity(host)
}

export function SoundCheckCard({ host, onClose }: { host: SoundCheckHost; onClose(): void }): JSX.Element {
  const root = useRef<HTMLDivElement>(null)
  const first = useRef<HTMLButtonElement>(null)
  const title = useId()
  usePadNav(root)
  // The steps: the four everyone takes, and the two with the microphone released where it was seen open by the fourth.
  const [steps, setSteps] = useState<readonly Step[]>(() => stepsFor(false))
  const [at, setAt] = useState(0)
  const [answers, setAnswers] = useState<Answers>({})
  const [played, setPlayed] = useState<Partial<Record<StepId, Played>>>({})
  /** The current step: waiting for its press, sounding, or asking what was heard. */
  const [phase, setPhase] = useState<'ready' | 'sounding' | 'asking'>('ready')
  const [facts, setFacts] = useState<SoundFacts | null>(null)
  const [copied, setCopied] = useState('')
  const [cityUp, setCityUp] = useState(() => host.city() !== null)
  const micSeen = useRef(host.mic.open)
  /** The check released the microphone (the ref is for the card's going), and whether it is to stay so then. */
  const released = useRef(false)
  const [wasReleased, setWasReleased] = useState(false)
  const [keepOff, setKeepOff] = useState(false)
  const keepOffRef = useRef(false)
  const done = at >= steps.length
  const step = done ? null : steps[at]

  useEffect(() => {
    if (document.pointerLockElement) document.exitPointerLock()
    first.current?.focus()
  }, [])
  // The city may still be starting under the card: its step waits for it.
  useEffect(() => {
    if (cityUp) return
    const t = setInterval(() => { if (host.city() !== null) setCityUp(true) }, 500)
    return () => clearInterval(t)
  }, [cityUp, host])
  // What the device says, read as the card opens and again at each answer: the report is whole wherever the check stops.
  const refresh = useCallback(() => { void gather(host).then(setFacts, () => undefined) }, [host])
  useEffect(() => { refresh() }, [refresh, at, phase])
  // The microphone the check released opens again as the card goes, unless it was chosen to stay off.
  useEffect(() => () => {
    if (released.current && !keepOffRef.current) void host.mic.listen()
  }, [host])

  const run = useCallback(async () => {
    if (!step || phase === 'sounding') return
    const h = host
    setPhase('sounding')
    // Every press is a gesture: an output of the city's that was asleep wakes with it.
    h.city()?.unlock()
    if (h.mic.open) micSeen.current = true
    if (step.quiet && h.mic.open) {
      released.current = true
      setWasReleased(true)
      h.mic.mute()
      await wait(RELEASE_MS)
    }
    const p = await play(step, h)
    setPlayed((was) => ({ ...was, [step.id]: p }))
    setPhase('asking')
  }, [step, phase, host])

  const answer = useCallback((a: Answer) => {
    if (!step) return
    const next = at + 1
    setAnswers((was) => ({ ...was, [step.id]: a }))
    // The fourth answer decides whether the last two steps are taken: only a microphone that was open can be released.
    if (next === stepsFor(false).length && steps.length === next && (micSeen.current || host.mic.open)) setSteps(stepsFor(true))
    setAt(next)
    setPhase('ready')
  }, [step, at, steps, host])

  const verdict = verdictOf(answers, steps)
  const lines = facts ? reportOf(facts, steps, answers, played) : ['Reading the device…']
  const text = lines.join('\n')
  const copy = useCallback(() => {
    const ok = (): void => setCopied('Copied.')
    const no = (): void => setCopied('Could not copy here: take a screenshot instead.')
    try { void navigator.clipboard.writeText(text).then(ok, no) } catch { no() }
  }, [text])
  const keep = useCallback((off: boolean) => {
    keepOffRef.current = off
    setKeepOff(off)
    if (!off && released.current) void host.mic.listen()
    if (off && host.mic.open) { released.current = true; setWasReleased(true); host.mic.mute() }
  }, [host])
  const now = step ? played[step.id] : undefined
  const waitsForCity = step !== null && step.route === 'city' && !cityUp

  return (
    <div
      ref={root}
      role="dialog"
      aria-modal="true"
      aria-labelledby={title}
      data-sound-check={done ? verdict.cause : step ? step.id : ''}
      className="ui-zoom fixed inset-0 z-[10002] flex items-center justify-center bg-black/80 font-noir-text text-sm"
      style={SAFE_PADDING}
    >
      <div className="noir-glass-card max-h-full w-full max-w-xl overflow-y-auto overscroll-contain rounded-noir-panel p-4 sm:p-6">
        <div className="mb-2 flex items-start justify-between gap-3">
          <h1 id={title} className="text-lg font-semibold leading-snug">Sound check</h1>
          <button type="button" data-sound="close" onClick={onClose} className={`${BUTTON} noir-button`}>Close</button>
        </div>
        {step && (
          <div data-sound-step={step.id}>
            <p className="text-noir-titanium-200">
              {at === 0 && phase === 'ready' ? 'A short two-note beep, played a few different ways. Set the media volume to about half. After each beep, say whether you heard it.' : `Beep ${at + 1} of ${steps.length}`}
            </p>
            <h2 className="mt-3 text-base font-semibold">{STEPS.indexOf(step) + 1}. {step.title}</h2>
            <p className="mt-1 text-xs leading-relaxed text-noir-titanium-300">{step.says}</p>
            {step.quiet && phase === 'ready' && <p className="mt-2 text-xs leading-relaxed text-noir-titanium-200">The microphone is switched off for this beep.</p>}
            {waitsForCity && <p className="mt-2 text-xs leading-relaxed text-noir-titanium-200" role="status">The city is still starting. This beep needs it: wait a moment, or skip it.</p>}
            {phase !== 'asking' && (
              <div className="mt-4 flex flex-wrap gap-2">
                <button ref={first} type="button" data-sound="play" disabled={phase === 'sounding' || waitsForCity} onClick={() => { void run() }} className={`${BUTTON} noir-button-primary`}>
                  {phase === 'sounding' ? 'Playing…' : 'Play the beep'}
                </button>
                {waitsForCity && <button type="button" data-sound="skip" onClick={() => answer('skipped')} className={`${BUTTON} noir-button`}>Skip this one</button>}
              </div>
            )}
            {phase === 'asking' && now && (
              <div className="mt-4" role="group" aria-label="Did you hear the beep?">
                {now.ok
                  ? <p className="font-semibold">Did you hear the beep?</p>
                  : <p className="text-noir-titanium-200">This beep could not be played here ({now.note}).</p>}
                <div className="mt-3 flex flex-wrap gap-2">
                  {now.ok && <button type="button" data-sound="heard" onClick={() => answer('heard')} className={`${BUTTON} noir-button-primary`}>Yes, I heard it</button>}
                  {now.ok && <button type="button" data-sound="silent" onClick={() => answer('silent')} className={`${BUTTON} noir-button`}>No, nothing</button>}
                  {!now.ok && <button type="button" data-sound="next" onClick={() => answer('failed')} className={`${BUTTON} noir-button-primary`}>Next</button>}
                  <button type="button" data-sound="again" onClick={() => { void run() }} className={`${BUTTON} noir-button`}>Play it again</button>
                </div>
              </div>
            )}
          </div>
        )}
        {done && (
          <div data-sound-verdict={verdict.cause}>
            <h2 className="mt-1 text-base font-semibold">{verdict.headline}</h2>
            <p className="mt-2 leading-relaxed text-noir-titanium-200">{verdict.advice}</p>
            {wasReleased && (
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" data-sound="keep" aria-pressed={keepOff} onClick={() => keep(true)} className={`${BUTTON} ${verdict.cause === 'microphone' && !keepOff ? 'noir-button-primary' : 'noir-button'}`}>Keep the microphone off</button>
                <button type="button" data-sound="restore" aria-pressed={!keepOff} onClick={() => keep(false)} className={`${BUTTON} noir-button`}>Turn the microphone back on</button>
              </div>
            )}
            {wasReleased && <p className="mt-2 text-xs text-noir-titanium-300" role="status">{keepOff ? 'The microphone stays off. The pill on the screen turns it on again.' : 'The microphone comes back on when this card closes.'}</p>}
            <p className="mt-4 text-noir-titanium-200">Take a screenshot of the report below, or copy it, and send it.</p>
          </div>
        )}
        <details className="mt-4 text-xs text-noir-titanium-300" open={done}>
          <summary className="cursor-pointer select-none leading-[var(--noir-hit)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-noir-crimson-tint">What this device says</summary>
          <pre data-sound-report="" className="mt-2 select-all whitespace-pre-wrap break-words font-noir-mono text-[11px] leading-snug text-noir-titanium-200">{text}</pre>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <button type="button" data-sound="copy" onClick={copy} className={`${BUTTON} noir-button`}>Copy the report</button>
            <span role="status">{copied}</span>
          </div>
        </details>
      </div>
    </div>
  )
}
