// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the sound check's card (soundCheck.ts has the why and the logic): opened by
 * `?soundcheck` in the address, over everything, from the first render (a city that never starts can still say what
 * its device plays). One beep a step, each started by a press (a browser starts sound only from one), then "Did you
 * hear it?" with two buttons: a sound file, a fast output, a steady output, the city; and where none of the city's
 * ways was heard and the microphone is open, two more with the microphone released. At the end the verdict in plain
 * words, the report to copy or photograph, and the cure where the check found one: the city moved to the kind of
 * output this device plays (kept, and the page loaded again), or the microphone kept off. The microphone the check
 * released is opened again when the card goes unless it was chosen to stay off. Closed and opened again on the same
 * visit (the HUD's Sound check chip), it stands where it was, and says what the city's sound did in the meantime.
 * What breaks if it is removed? `?soundcheck` opens nothing, and a silent device has no way to say why.
 */
import { useCallback, useEffect, useId, useRef, useState, type JSX } from 'react'
import { BRAND } from '../brand.ts'
import { deviceHints, pageBuild, pageEnv, platformOf, type UaData } from './bootFailure.ts'
import { usePadNav } from './padNav.ts'
import {
  ANSWER_MS, BEEP, STEPS, addressFor, gapsSaid, gapsSince, playElement, playFresh, reportOf, stepsFor, verdictOf,
  type Answer, type Answers, type CityFacts, type Gaps, type MicFacts, type Played, type SoundFacts, type Step, type StepId,
} from './soundCheck.ts'
import { OUTPUT_HINT, keepOutput, keptOutput, outputKind, soundDevice, type OutputKind } from './speakers.ts'

/** What the card needs of the page: the city's sound once the city has started, the microphone, and who reads speech. */
export interface SoundCheckHost {
  city(): { probe(): CityFacts; beep(): boolean; unlock(): void } | null
  mic: { readonly open: boolean; facts(): MicFacts; mute(): unknown; listen(): Promise<unknown> }
  /** Who reads speech now: the page's own recogniser's phase and the browser's recogniser's state, in words. */
  ears(): string
  /** What the city is drawing at: frames a second and the quality tier, or '' until it draws. */
  pace(): string
  adapter: string
  /** Where the check had got to when its card was last closed on this visit, or null; and the card saying where it is. */
  kept(): SoundCheckKept | null
  keep(at: SoundCheckKept): void
}

/**
 * What a card opened again carries on from: the step, the answers, what each route saw, whether the microphone was
 * open during the check and is kept off since, and the gaps the city's sound had had as the card closed.
 */
export interface SoundCheckKept {
  at: number
  answers: Answers
  played: Partial<Record<StepId, Played>>
  micOpen: boolean
  keptOff: boolean
  gaps: Gaps | null
}

const BUTTON = 'min-h-12 px-4 text-sm focus:outline-2 focus:outline-offset-2 focus:outline-noir-crimson-tint'
/** Clear of a phone's notch and home bar (RecoveryCard.tsx has the same). */
const SAFE_PADDING = {
  padding: 'max(12px, env(safe-area-inset-top)) max(12px, env(safe-area-inset-right)) max(12px, env(safe-area-inset-bottom)) max(12px, env(safe-area-inset-left))',
} as const
/** How long a released microphone is given before the next beep: the device closes, and a phone leaves call mode. */
const RELEASE_MS = 900
/** When, into the city's beep, its level is read (the first note is sounding and the limiter has settled). */
const READ_MS = 350
/** How often an output of the city's that is waking is asked whether it runs yet. */
const WAKE_MS = 100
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

/** The kind of output the city asks for on this page, and who said so (speakers.ts outputKind), as App read them. */
function asked(): { kind: OutputKind; why: string } {
  const env = pageEnv()
  let word: string | null = null
  try { word = new URLSearchParams(window.location.search).get('output') } catch { /* no address to read */ }
  const o = outputKind(word, soundDevice(env.ua, platformOf(env.ua, env.touchPoints).os), keptOutput())
  return { kind: o.kind, why: o.why === 'address' ? 'the address says so' : o.why === 'kept' ? 'chosen on this device' : "this system's default" }
}

/** Everything the device says of itself at this moment (soundCheck.ts SoundFacts). */
async function gather(host: SoundCheckHost, micOpen: boolean, closedAt: Gaps | null): Promise<SoundFacts> {
  const env = pageEnv()
  const p = platformOf(env.ua, env.touchPoints, env.standalone)
  const nav = navigator as Navigator & { userAgentData?: UaData; userActivation?: { hasBeenActive: boolean } }
  const [device, devices] = await Promise.all([deviceHints(nav.userAgentData), soundDevices()])
  const city = host.city()?.probe() ?? null
  return {
    build: pageBuild(),
    version: BRAND.version,
    worker: nav.serviceWorker?.controller ? 'yes' : 'no',
    agent: env.ua,
    device,
    // The touch points say what the user agent may not: a phone asked for the desktop site reads as a desktop here.
    os: `${p.os} · ${p.browser}${p.inApp ? " · inside another app's view" : ''}${env.native ? ' · the app' : ''} · ${env.touchPoints} touch points`,
    adapter: host.adapter,
    visible: `${document.visibilityState}${document.hasFocus() ? '' : ', not in front'}`,
    pace: host.pace(),
    since: gapsSince(city?.gaps, closedAt),
    touched: nav.userActivation ? (nav.userActivation.hasBeenActive ? 'yes' : 'no') : '',
    output: `${asked().kind} (${asked().why})`,
    city,
    mic: host.mic.facts(),
    micOpen,
    ears: host.ears(),
    devices,
  }
}

/** The city's own beep: started, its level read while it sounds, then given its time. */
async function playCity(host: SoundCheckHost): Promise<Played> {
  const city = host.city()
  if (!city) return { ok: false, note: 'the city has not started' }
  city.unlock()
  // A press wakes an output that was asleep, and the first press of all makes it: a slow phone whose city has only
  // just started takes its time over that. It is waited for as long as the other routes wait for theirs.
  for (let t = 0; t < ANSWER_MS && city.probe().state !== 'running'; t += WAKE_MS) await wait(WAKE_MS)
  const before = city.probe()
  if (!city.beep()) return { ok: false, note: `the city's sound is ${before.enabled ? before.state : 'switched off'}${before.context && before.context !== before.state ? ` (output ${before.context})` : ''}${before.failure ? `: ${before.failure}` : ''}` }
  await wait(READ_MS)
  const during = city.probe()
  await wait(BEEP.seconds * 1000 - READ_MS + 250)
  const after = city.probe()
  const level = during.level ? `${Math.round(during.level.rms)} dB (peak ${Math.round(during.level.peak)})` : 'no reading'
  return { ok: true, note: `mixer ${after.state} · level in the beep ${level} · clock moved ${(after.time - before.time).toFixed(1)} s` }
}

/** The kind of output the city uses: what its sound says once it has started, what the page asked for until then. */
function cityKind(host: SoundCheckHost): OutputKind {
  return host.city()?.probe().kind ?? asked().kind
}

function play(step: Step, host: SoundCheckHost): Promise<Played> {
  if (step.route === 'element') return playElement()
  if (step.route === 'city') return playCity(host)
  return playFresh(OUTPUT_HINT[step.route === 'fresh' ? cityKind(host) : step.route])
}

export function SoundCheckCard({ host, onClose }: { host: SoundCheckHost; onClose(): void }): JSX.Element {
  const root = useRef<HTMLDivElement>(null)
  const first = useRef<HTMLButtonElement>(null)
  const title = useId()
  usePadNav(root)
  // Opened again on one visit (the HUD's chip, after a walk or a drive), the check stands where it was closed.
  const [was] = useState(() => host.kept())
  /** The microphone is still off because an earlier opening of the card kept it off (the pill may have opened it since). */
  const [offYet] = useState(() => was?.keptOff === true && !host.mic.open)
  const [at, setAt] = useState(was?.at ?? 0)
  const [answers, setAnswers] = useState<Answers>(was?.answers ?? {})
  // The microphone was open at some step: only then can releasing it tell anything (soundCheck.ts stepsFor).
  const [micOpen, setMicOpen] = useState(() => was?.micOpen || host.mic.open)
  const steps = stepsFor(answers, micOpen)
  const [played, setPlayed] = useState<Partial<Record<StepId, Played>>>(was?.played ?? {})
  /** The current step: waiting for its press, sounding, or asking what was heard. */
  const [phase, setPhase] = useState<'ready' | 'sounding' | 'asking'>('ready')
  const [facts, setFacts] = useState<SoundFacts | null>(null)
  const [copied, setCopied] = useState('')
  const [cityUp, setCityUp] = useState(() => host.city() !== null)
  /** The check released the microphone (the ref is for the card's going), and whether it is to stay so then. */
  const released = useRef(offYet)
  const [wasReleased, setWasReleased] = useState(offYet)
  const [keepOff, setKeepOff] = useState(offYet)
  const keepOffRef = useRef(offYet)
  const done = at >= steps.length
  const step = done ? null : steps[at]

  useEffect(() => {
    if (document.pointerLockElement) document.exitPointerLock()
    ;(first.current ?? root.current?.querySelector('button'))?.focus()
  }, [])
  // The card lies over everything, so it keeps the keyboard. The city comes up behind it, and what opens there takes
  // focus as it would on any visit (Sloane's name field, the recovery card's Restart): the next Enter would have
  // answered a question nobody could see. What asked for focus meanwhile has it once this card goes.
  useEffect(() => {
    const card = root.current
    let waits: HTMLElement | null = null
    const keep = (e: FocusEvent): void => {
      const to = e.target, from = e.relatedTarget
      if (!card || !(to instanceof HTMLElement) || card.contains(to)) return
      if (to.matches('input, textarea') || to.closest('[role="dialog"], [role="alertdialog"]')) waits = to
      ;(from instanceof HTMLElement && card.contains(from) ? from : first.current ?? card.querySelector('button'))?.focus()
    }
    document.addEventListener('focusin', keep)
    return () => {
      document.removeEventListener('focusin', keep)
      if (waits?.isConnected) waits.focus({ preventScroll: true })
    }
  }, [])
  // The city may still be starting under the card: its step waits for it.
  useEffect(() => {
    if (cityUp) return
    const t = setInterval(() => { if (host.city() !== null) setCityUp(true) }, 500)
    return () => clearInterval(t)
  }, [cityUp, host])
  // What the device says, read as the card opens, at each answer and as the city comes up: the report is whole wherever
  // the check stops.
  useEffect(() => {
    let shown = true
    void gather(host, micOpen, was?.gaps ?? null).then((f) => { if (shown) setFacts(f) }, () => undefined)
    return () => { shown = false }
  }, [host, micOpen, at, phase, cityUp, was])
  // Where the check stands, handed to the host as the card goes.
  const here = useRef<Omit<SoundCheckKept, 'gaps'> | null>(null)
  useEffect(() => { here.current = { at, answers, played, micOpen, keptOff: wasReleased && keepOff } }, [at, answers, played, micOpen, wasReleased, keepOff])
  useEffect(() => () => {
    if (here.current) host.keep({ ...here.current, gaps: host.city()?.probe().gaps ?? null })
  }, [host])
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
    if (h.mic.open) setMicOpen(true)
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
    if (host.mic.open) setMicOpen(true)
    setAnswers((was) => ({ ...was, [step.id]: a }))
    setAt(at + 1)
    setPhase('ready')
  }, [step, at, host])

  const kind = facts?.city?.kind ?? asked().kind
  const verdict = verdictOf(answers, kind, micOpen)
  const lines = facts ? reportOf(facts, answers, played) : ['Reading the device…']
  const gaps = done || was ? gapsSaid(facts?.city?.gaps, facts?.since) : ''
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
  // The city's own beep was passed over while the city was starting: that one step again, the other answers kept.
  const toCity = useCallback(() => {
    setAnswers((was) => ({ ...was, city: undefined }))
    setAt(STEPS.findIndex((s) => s.id === 'city'))
    setPhase('ready')
  }, [])
  // The cure for a city on the wrong kind of output: the other kind kept for this device, and the page again.
  const move = useCallback((to: OutputKind) => {
    const next = addressFor(window.location.href, to, keepOutput(to))
    if (next === window.location.href) window.location.reload()
    else window.location.assign(next)
  }, [])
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
              {at === 0 && phase === 'ready' ? 'A short two-note beep, played four different ways. Set the media volume to about half. After each beep, say whether you heard it.' : `Beep ${at + 1} of ${steps.length}`}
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
            {verdict.cause === 'starting' && (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button type="button" data-sound="city" disabled={!cityUp} onClick={toCity} className={`${BUTTON} noir-button-primary`}>Go back to the city's beep</button>
                {!cityUp && <span className="text-xs text-noir-titanium-200" role="status">The city is still starting.</span>}
              </div>
            )}
            {verdict.cause === 'switch' && verdict.to && (
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" data-sound="move" onClick={() => move(verdict.to!)} className={`${BUTTON} noir-button-primary`}>Use the {verdict.to === 'steady' ? 'steady' : 'fast'} output for the city</button>
              </div>
            )}
            {(wasReleased || verdict.cause === 'microphone') && (
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" data-sound="keep" aria-pressed={keepOff} onClick={() => keep(true)} className={`${BUTTON} ${verdict.cause === 'microphone' && !keepOff ? 'noir-button-primary' : 'noir-button'}`}>Keep the microphone off</button>
                <button type="button" data-sound="restore" aria-pressed={!keepOff} onClick={() => keep(false)} className={`${BUTTON} noir-button`}>Turn the microphone back on</button>
              </div>
            )}
            {wasReleased && <p className="mt-2 text-xs text-noir-titanium-300" role="status">{keepOff ? 'The microphone stays off. The pill on the screen turns it on again.' : 'The microphone comes back on when this card closes.'}</p>}
            <p className="mt-4 text-noir-titanium-200">Take a screenshot of the report below, or copy it, and send it.</p>
          </div>
        )}
        {gaps && <p data-sound-gaps="" className="mt-4 leading-relaxed text-noir-titanium-200">{gaps}</p>}
        <details className="mt-4 text-xs text-noir-titanium-300" open={done || was !== null}>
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
