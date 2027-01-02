// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the card the city's sound is set on. How loud the city was could only be said by
 * typing `audio 40` at the console or by telling Sloane, and that headphones are on by adding a word to the address.
 * Here is the volume, with two buttons beside it for a pad or a thumb, and a mute; what the visitor listens with, where
 * that changes anything (a phone's own speaker, an output with six speakers: audio.ts heardOn); a drone that flies once
 * round the listener's head and then over it, with a picture of where it is (Soundscape.fly), so that anybody can hear
 * what the 3D sound does and whether their headphones let them; and the way to the sound check, for when there is
 * nothing to hear. Opened by the Menu's Sound item (menuItems.ts) and the HUD's pill, closed by Escape, its button or a
 * press beside it; the city goes on behind it, so every change is heard as it is made.
 * What breaks if it is removed? A city that is too loud can only be turned down at its console, and headphones on a
 * phone play the sound made for its speaker.
 */
import { useCallback, useEffect, useId, useRef, useState, type JSX, type KeyboardEvent } from 'react'
import { DOME, sideOf, type Side } from './dome.ts'
import type { Listening, Through } from './listening.ts'
import { usePadNav } from './padNav.ts'

/** What the card needs of the city's sound (audio.ts Soundscape). */
export interface CitySound {
  readonly heardOn: 'small' | 'six' | 'ears'
  status(): { state: string; volume: number }
  unlock(): void
  fly(): boolean
  land(): void
  flight(out: { x: number; y: number; z: number }): 'off' | 'soon' | 'flying'
}

/** What the card needs of the page. */
export interface SoundCardHost {
  /** The city's sound, once the city has started. */
  city(): CitySound | null
  /** Every player's sound turned on or off, or its volume in percent (engine.ts setAudio). */
  set(arg: 'on' | 'off' | number): void
  /** What the city is heard through and who said so (listening.ts), and the visitor's own word on it, which is kept. */
  listening(): Listening
  listen(through: Through): void
  /** Opens the sound check (SoundCheckCard.tsx) in this card's place. */
  check(): void
}

const BUTTON = 'min-h-12 px-4 text-sm focus:outline-2 focus:outline-offset-2 focus:outline-noir-crimson-tint'
/** Clear of a phone's notch and home bar (SoundCheckCard.tsx has the same). */
const SAFE_PADDING = {
  padding: 'max(12px, env(safe-area-inset-top)) max(12px, env(safe-area-inset-right)) max(12px, env(safe-area-inset-bottom)) max(12px, env(safe-area-inset-left))',
} as const
/** One step of the volume, percent. */
const STEP = 5
/** How often the card looks whether somebody else has set the volume, ms. */
const FOLLOW_MS = 400
/** How long the city's sound is waited for when a press has to wake it, and how often it is asked, ms. */
const WAKE = { most: 2500, every: 100 } as const
const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))
const clampStep = (v: number): number => Math.min(100, Math.max(0, Math.round(v / STEP) * STEP))

const WHERE: Readonly<Record<Side, string>> = { ahead: 'In front of you', right: 'On your right', behind: 'Behind you', left: 'On your left', over: 'Over your head' }

/** The picture's scale: how many of its units a metre is, and the head's middle in it. */
const PLAN = { metre: 17, middle: 66 } as const

/**
 * Where the drone is, seen from above: the listener's head in the middle, looking up the picture, the way round it, and
 * the drone, drawn larger the higher over the head it flies. The picture runs by itself, from the sound's own clock.
 */
function Flight({ city, up, onEnd }: { city: CitySound | null; up: boolean; onEnd(): void }): JSX.Element {
  const dot = useRef<SVGCircleElement>(null)
  const [side, setSide] = useState<Side | 'soon' | null>(null)
  useEffect(() => {
    if (!up || !city) return
    const at = { x: 0, y: 0, z: 0 }
    let raf = 0
    const draw = (): void => {
      const now = city.flight(at)
      if (now === 'off') { onEnd(); return }
      const el = dot.current
      if (now === 'flying' && el) {
        el.setAttribute('cx', (PLAN.middle + at.x * PLAN.metre).toFixed(1))
        el.setAttribute('cy', (PLAN.middle + at.z * PLAN.metre).toFixed(1))
        el.setAttribute('r', (5 + 2.2 * Math.max(0, at.y)).toFixed(1))
      }
      setSide(now === 'soon' ? 'soon' : sideOf(at.x, at.y, at.z))
      raf = requestAnimationFrame(draw)
    }
    raf = requestAnimationFrame(draw)
    return () => { cancelAnimationFrame(raf); setSide(null) }
  }, [city, up, onEnd])
  const { middle, metre } = PLAN
  return (
    <div className="flex shrink-0 flex-col items-center gap-1">
      <svg viewBox="0 0 132 132" width="132" height="132" role="img" aria-label="Seen from above: the drone goes once round your head by the right, and then over it from front to back." className="text-noir-titanium-300">
        <circle cx={middle} cy={middle} r={DOME.lap.far * metre} fill="none" stroke="currentColor" strokeOpacity="0.45" strokeDasharray="3 4" />
        {/* The head, its nose up the picture and an ear on either side. */}
        <path d={`M${middle - 4} ${middle - 12} L${middle} ${middle - 18} L${middle + 4} ${middle - 12} Z`} fill="currentColor" />
        <ellipse cx={middle - 12.5} cy={middle} rx="2.5" ry="4.5" fill="currentColor" />
        <ellipse cx={middle + 12.5} cy={middle} rx="2.5" ry="4.5" fill="currentColor" />
        <circle cx={middle} cy={middle} r="12" fill="currentColor" />
        <circle ref={dot} data-flight-dot="" cx={middle} cy={middle - DOME.lap.far * metre} r="5" className="fill-noir-crimson-tint" opacity={up ? 1 : 0.55} />
      </svg>
      {/* Not read out: a reader's voice would lie over the sound it speaks of, and the picture's own words say the way. */}
      <span aria-hidden="true" data-flight-side={side ?? ''} className="h-4 text-xs text-noir-titanium-200">{side === null ? '' : side === 'soon' ? 'On its way' : WHERE[side]}</span>
    </div>
  )
}

export function SoundCard({ host, onClose }: { host: SoundCardHost; onClose(): void }): JSX.Element {
  const root = useRef<HTMLDivElement>(null)
  const title = useId(), volumeId = useId()
  usePadNav(root)
  const [city] = useState(() => host.city())
  const [volume, setVolume] = useState(() => Math.round((city?.status().volume ?? 0.8) * 100))
  const [on, setOn] = useState(() => city?.status().state !== 'off')
  const [heard, setHeard] = useState(() => host.listening())
  /** The drone: not there, asked for while the city's sound wakes, or on its way (Soundscape.flight has the rest). */
  const [flight, setFlight] = useState<'none' | 'waking' | 'up'>('none')
  const [failed, setFailed] = useState(false)
  /** The press the drone answers to, counted: a later one, or the card's end (-1), calls an earlier one's waiting off. */
  const asked = useRef(0)

  // The keyboard comes to the card and goes back where it was; a flight ends with the card.
  useEffect(() => {
    if (document.pointerLockElement) document.exitPointerLock()
    const before = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null
    root.current?.querySelector<HTMLElement>('[data-sound="quieter"]')?.focus({ preventScroll: true })
    return () => {
      asked.current = -1
      city?.land()
      if (before?.isConnected) before.focus({ preventScroll: true })
    }
  }, [city])

  // Sloane, told that it is too loud, sets the volume too, and she can be told while the card is open.
  useEffect(() => {
    if (!city) return
    const id = setInterval(() => {
      const now = city.status()
      setVolume(Math.round(now.volume * 100))
      setOn(now.state !== 'off')
    }, FOLLOW_MS)
    return () => clearInterval(id)
  }, [city])

  const turn = useCallback((to: number) => {
    const v = clampStep(to)
    setVolume(v)
    host.set(v)
    if (!on) { host.set('on'); setOn(true) }
  }, [host, on])
  const mute = useCallback(() => { host.set(on ? 'off' : 'on'); setOn(!on) }, [host, on])
  const listen = useCallback((through: Through) => {
    host.listen(through)
    setHeard(host.listening())
  }, [host])
  const landed = useCallback(() => setFlight('none'), [])
  const fly = useCallback(async () => {
    if (!city) return
    const press = asked.current = Math.max(0, asked.current) + 1
    if (flight !== 'none') { city.land(); setFlight('none'); return }
    // This press is what lets a browser start or wake the sound.
    city.unlock()
    if (!on) { host.set('on'); setOn(true) }
    setFailed(false)
    setFlight('waking')
    for (let t = 0; t < WAKE.most; t += WAKE.every) {
      if (city.fly()) { setFlight('up'); return }
      await wait(WAKE.every)
      if (asked.current !== press) return
    }
    setFlight('none')
    setFailed(true)
  }, [city, flight, host, on])

  // Escape closes it; Tab goes round inside it, since what lies behind takes no press while it is open.
  const onKeyDown = useCallback((e: KeyboardEvent) => {
    if (e.key === 'Escape') { e.stopPropagation(); onClose(); return }
    if (e.key !== 'Tab') return
    const all = [...(root.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input') ?? [])]
    const last = all[all.length - 1]
    if (e.shiftKey ? document.activeElement === all[0] : document.activeElement === last) {
      e.preventDefault()
      ;(e.shiftKey ? last : all[0])?.focus()
    }
  }, [onClose])

  const kind = city?.heardOn ?? 'ears'
  const round = kind === 'ears' || heard.through === 'headphones'
  return (
    <div className="ui-zoom fixed inset-0 z-[10001] flex items-center justify-center font-noir-text text-sm" style={SAFE_PADDING}>
      <div aria-hidden className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div ref={root} role="dialog" aria-modal="true" aria-labelledby={title} data-sound-card="" onKeyDown={onKeyDown} className="noir-glass-card relative max-h-full w-full max-w-lg overflow-y-auto overscroll-contain rounded-noir-panel p-4 sm:p-6">
        <div className="mb-2 flex items-start justify-between gap-3">
          <h1 id={title} className="text-lg font-semibold leading-snug">Sound</h1>
          <button type="button" data-sound="close" onClick={onClose} className={`${BUTTON} noir-button`}>Close</button>
        </div>

        <label htmlFor={volumeId} className="flex items-baseline justify-between gap-3 font-semibold">
          <span>Volume</span>
          <span className="font-noir-mono tabular-nums" data-sound-volume="">{on ? `${volume} %` : 'Off'}</span>
        </label>
        <div className="mt-1 flex items-center gap-2">
          <button type="button" data-sound="quieter" aria-label="Quieter" disabled={volume <= 0} onClick={() => turn(volume - STEP)} className={`${BUTTON} noir-button`}>−</button>
          <input
            id={volumeId} type="range" min={0} max={100} step={STEP} value={volume} aria-valuetext={on ? `${volume} percent` : 'off'}
            onChange={(e) => turn(Number(e.target.value))}
            className="min-h-[var(--noir-hit)] min-w-0 flex-1 accent-noir-crimson focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-noir-crimson-tint"
          />
          <button type="button" data-sound="louder" aria-label="Louder" disabled={volume >= 100} onClick={() => turn(volume + STEP)} className={`${BUTTON} noir-button`}>+</button>
          <button type="button" data-sound="mute" aria-pressed={!on} onClick={mute} className={`${BUTTON} noir-button`}>{on ? 'Mute' : 'Muted'}</button>
        </div>

        {kind !== 'ears' && (
          <div className="mt-4" role="group" aria-label="What are you listening with?">
            <p className="font-semibold">What are you listening with?</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <button type="button" data-sound="headphones" aria-pressed={heard.through === 'headphones'} onClick={() => listen('headphones')} className={`${BUTTON} ${heard.through === 'headphones' ? 'noir-button-primary' : 'noir-button'}`}>Headphones</button>
              <button type="button" data-sound="speaker" aria-pressed={heard.through === 'speaker'} onClick={() => listen('speaker')} className={`${BUTTON} ${heard.through === 'speaker' ? 'noir-button-primary' : 'noir-button'}`}>{kind === 'six' ? 'Six speakers' : "This device's speaker"}</button>
            </div>
            {heard.why === 'devices' && heard.through === 'headphones' && <p className="mt-2 text-xs text-noir-titanium-300">Your headphones were found by themselves.</p>}
            {heard.why === 'address' && <p className="mt-2 text-xs text-noir-titanium-300">This page's address says so for this visit.</p>}
          </div>
        )}

        <div className="mt-4">
          <h2 className="font-semibold">Hear it move</h2>
          <p className="mt-1 text-xs leading-relaxed text-noir-titanium-200">
            A drone flies once round your head and then over it, and the city steps back meanwhile.{' '}
            {!round ? (kind === 'six' ? 'Your six speakers play it round the room.' : "This device's own speaker can only let it come and go: with headphones on, choose them above.")
              : 'Headphones tell you the most: two loudspeakers can only play left and right.'}
          </p>
          <div className="mt-2 flex items-center justify-between gap-4">
            <button type="button" data-sound="fly" disabled={!city} aria-pressed={flight !== 'none'} onClick={() => { void fly() }} className={`${BUTTON} ${flight === 'none' ? 'noir-button-primary' : 'noir-button'}`}>{flight === 'none' ? 'Fly it round me' : 'Stop'}</button>
            <Flight city={city} up={flight === 'up'} onEnd={landed} />
          </div>
          {failed && <p role="status" className="mt-2 text-xs leading-relaxed text-noir-titanium-200">The sound did not start here. The sound check below can say why.</p>}
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-noir-divider pt-4">
          <span className="text-noir-titanium-200">Nothing to hear, or it breaks up?</span>
          <button type="button" data-sound="check" onClick={host.check} className={`${BUTTON} noir-button`}>Sound check</button>
        </div>
      </div>
    </div>
  )
}
