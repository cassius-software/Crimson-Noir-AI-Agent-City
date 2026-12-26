// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the operator's progress as a card, for anyone who never opens the console: the
 * level and the XP toward the next, the credits, the hero points, the resolve and the round; the three jobs, each
 * with its count, a bar, what it pays and a Swap button, and the run; the eight skills, each with its rank, what
 * earns it, whether it rests and its marks, and a Train button where a skill increase can be spent; the last
 * check as the console would print it, with a Reroll button while a hero point may reroll it; the surprises' odds,
 * the count to the sure bonus and how many there have been; and what pays in the city. Every word is the keeper's
 * (progress.ts cardOf), so the card is a view. It opens from the HUD's chip, a phone's header and the Menu, and Esc,
 * the close button or Done puts it away. The city keeps running under it, and while it is up the keys, the mouse and
 * the pad are the card's (the host holds the city's input, as under the wardrobe; the card borrows player 1's pads
 * from the game, as the pad's menu does): the arrows and the page keys scroll it, a pad's d-pad moves between its
 * buttons, its south button presses the one in focus, a stick scrolls, and east or the menu button puts it away. A
 * button pressed by a pointer gives the focus back to the card, since the button may be gone once it has done its
 * work; pressed by a key or a pad, the focus stays where the player is working: on that button while it stands, else
 * on the next of its kind (the next skill's Train), else on the card, and never on a button that does something else.
 * What breaks if it is removed? A phone or a pad has no way to spend a skill increase or a hero point, to swap a job,
 * or to read the odds, without the console.
 */
import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from 'react'
import { isEditableTarget } from '../04_Connect_Hardware/input.ts'
import { keysHost } from '../04_Connect_Hardware/keysHost.ts'
import { padEdges, padsFor, pageHand, readPads, usePadNav } from './padNav.ts'
import { cardOf, cardSwap, progressBridge, type CardJob, type CardSkill, type Progress } from './progress.ts'

export interface ProgressCardProps {
  /** Show the card (the host passes false under the veil, the console, another card or a halted city). */
  visible: boolean
  /** The page's keeper. */
  keeper: Progress
  /** Whether the card reads the pads (the host passes false while a card that must be answered first has them). */
  pad?: boolean
  /** Which pads are the card's, by index: player 1's in split screen (stable across renders). Every pad without it. */
  padFrom?: (padIndex: number) => boolean
  onClose: () => void
}

/** The standard mapping's east face button and menu button: either puts the card away (usePadNav has south and the d-pad). */
const PAD_EAST = 1
const PAD_MENU = 9
const PAD_CLOSE: readonly number[] = Object.freeze([PAD_EAST, PAD_MENU])
/** A stick past this scrolls the card, at this many pixels a second pushed all the way. */
const STICK_DEAD = 0.35
const STICK_PX_S = 900
/** What the keys scroll the card by, px: an arrow a few lines, a page key most of a screen of it. */
const KEY_SCROLL: Readonly<Record<string, number>> = Object.freeze({ ArrowDown: 56, ArrowUp: -56, PageDown: 320, PageUp: -320 })

/** The ring round the button in focus, whatever moved the focus there: a pad's d-pad sends no key for the browser to go by. */
const RING = 'focus:outline-2 focus:outline-offset-2 focus:outline-noir-crimson-tint'
/** What stands on the card's glass (brand/tokens.css): the shop card's own words for it (StoreCard.tsx). */
const T = {
  muted: 'text-noir-titanium-300',
  rule: 'border-noir-divider',
  pill: `noir-control min-h-[var(--noir-hit)] min-w-[var(--noir-hit)] ${RING}`,
  act: `noir-control min-h-[var(--noir-hit)] min-w-[var(--noir-hit)] border-noir-crimson text-white ${RING}`,
  primary: `noir-button-primary ${RING}`,
  head: 'text-[11px] font-semibold uppercase tracking-wide text-noir-titanium-300',
} as const

type Press = MouseEvent<HTMLButtonElement>

function SkillRow({ k, onTrain }: { k: CardSkill; onTrain: (k: CardSkill, e: Press) => void }) {
  return (
    <li className={`flex flex-wrap items-center gap-x-2 gap-y-1 border-b py-2 last:border-b-0 ${T.rule}`} data-skill={k.name}>
      <div className="min-w-0 flex-1">
        <div className="font-medium leading-tight">{k.title} <span className={`font-normal ${T.muted}`}>· {k.rank}</span></div>
        <div className={`text-[11px] leading-snug ${T.muted}`}>{k.does[0].toUpperCase() + k.does.slice(1)} · <span data-state>{k.state}</span></div>
        <div className={`text-[11px] leading-snug ${T.muted}`} data-mark>{k.mark[0].toUpperCase() + k.mark.slice(1)}</div>
      </div>
      {k.train && (
        <button type="button" onClick={(e) => onTrain(k, e)} className={`rounded-full px-3 py-0.5 text-[12px] font-semibold ${T.act}`} data-action="train">{k.train}</button>
      )}
    </li>
  )
}

/**
 * One job: its title and its count in words, the share done as a bar (hidden from a screen reader, which has the
 * count), what it pays, and Swap, named in full for a reader ('Swap Drive 1,000 m for another kind of job'). The bar
 * is titanium, as on the HUD: the crimson is the XP's.
 */
function JobRow({ j, slot, onSwap }: { j: CardJob; slot: number; onSwap: (slot: number, e: Press) => void }) {
  return (
    <li className={`flex flex-wrap items-center gap-x-2 gap-y-1 border-b py-2 last:border-b-0 ${T.rule}`} data-job={slot}>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <span className="min-w-0 font-medium leading-tight" data-title>{j.title}</span>
          <span className={`shrink-0 text-[11px] tabular-nums ${T.muted}`} data-count>{j.count}</span>
        </div>
        <div aria-hidden className="mt-1 h-1 w-full overflow-hidden rounded-full bg-noir-divider" data-bar>
          <div className="h-full bg-noir-titanium-200" style={{ width: `${(j.share * 100).toFixed(1)}%` }} />
        </div>
        <div className={`mt-1 text-[11px] leading-snug ${T.muted}`} data-pays>{j.pays}</div>
      </div>
      <button type="button" onClick={(e) => onSwap(slot, e)} aria-label={j.swap} className={`rounded-full px-3 py-0.5 text-[12px] font-semibold ${T.pill}`} data-action="swap">Swap</button>
    </li>
  )
}

export function ProgressCard({ visible, keeper, pad = true, padFrom, onClose }: ProgressCardProps) {
  const cardRef = useRef<HTMLElement>(null)
  const bodyRef = useRef<HTMLDivElement>(null)
  // Every change of the keeper's (a check, a purchase, a reset) redraws the card; so does each second while it is
  // open, for the skills' rests and the round's pips, which run on a clock and change no record.
  const [, setVersion] = useState(0)
  useEffect(() => keeper.subscribe(() => setVersion((v) => v + 1)), [keeper])
  useEffect(() => {
    if (!visible) return
    const id = setInterval(() => setVersion((v) => v + 1), 1000)
    return () => clearInterval(id)
  }, [visible])
  // What the last press did, said once (a live region). The host mounts the card when it is opened, so each opening starts quiet.
  const [said, setSaid] = useState('')
  // A press by a key or a pad whose button may be gone at the next drawing: which kind it was, and where it stood
  // among its kind. Once drawn, a focus that fell off the card goes to the button now in that place (the next
  // skill's Train; the last one, if it was the last), or to the card when none of the kind is left.
  const kept = useRef<{ action: string; at: number } | null>(null)
  useLayoutEffect(() => {
    const k = kept.current
    kept.current = null
    const card = cardRef.current
    if (!k || !card || card.contains(document.activeElement)) return
    const same = [...card.querySelectorAll<HTMLButtonElement>(`button[data-action="${k.action}"]`)]
    ;(same[Math.min(k.at, same.length - 1)] ?? card).focus({ preventScroll: true })
  })

  // Esc puts the card away (captured, so nothing under the card sees it), and the arrows and the page keys scroll
  // its body wherever the focus is, but in a field (Sloane's, beside the card), where they are the caret's. Enter
  // held on one of the card's buttons presses it once: a key's repeat must not spend a second skill increase.
  useEffect(() => {
    if (!visible) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose(); return }
      if (e.key === 'Enter' && e.repeat && e.target instanceof HTMLButtonElement && cardRef.current?.contains(e.target)) { e.preventDefault(); return }
      const by = KEY_SCROLL[e.key]
      if (by === undefined || e.altKey || e.ctrlKey || e.metaKey || isEditableTarget(e.target)) return
      e.preventDefault()
      bodyRef.current?.scrollBy({ top: by })
    }
    window.addEventListener('keydown', onKey, true)
    cardRef.current?.focus({ preventScroll: true })
    return () => window.removeEventListener('keydown', onKey, true)
  }, [visible, onClose])

  // The pad: south presses the button in focus and the d-pad moves between the buttons (usePadNav); here, east or the
  // menu button puts the card away, and a stick scrolls its body. Player 1's pads are borrowed from the game for as
  // long as the card reads them (keysHost.ts lend: stillness, and no press but the microphone's mute), so the south
  // button never opens a car's door as well; a city made anew while the card is up lends them again. With one hand
  // chosen the menu button is that hand's press or its next (padNav.ts padStep), so only east closes.
  usePadNav(cardRef, visible && pad, padFrom)
  useEffect(() => {
    if (!visible || !pad) return
    let lentTo = keysHost.get()
    lentTo?.lend('progress', true)
    let raf = 0
    let prev: Set<string> = new Set()
    let last = -1
    const poll = (t: number) => {
      const host = keysHost.get()
      if (host !== lentTo) { lentTo?.lend('progress', false); lentTo = host; lentTo?.lend('progress', true) }
      const pads = padsFor(readPads(), padFrom)
      const { held, down } = padEdges(prev, pads, PAD_CLOSE)
      prev = held
      if (down.has(PAD_EAST) || (down.has(PAD_MENU) && pageHand() === 'both')) { onClose(); return }
      let push = 0
      for (const p of pads) {
        if (!p || p.mapping !== 'standard') continue
        for (const axis of [p.axes[1] ?? 0, p.axes[3] ?? 0]) if (Math.abs(axis) > Math.abs(push)) push = axis
      }
      if (last >= 0 && Math.abs(push) > STICK_DEAD) bodyRef.current?.scrollBy({ top: push * STICK_PX_S * Math.min(0.1, (t - last) / 1000) })
      last = t
      raf = requestAnimationFrame(poll)
    }
    raf = requestAnimationFrame(poll)
    return () => {
      cancelAnimationFrame(raf)
      lentTo?.lend('progress', false)
    }
  }, [visible, pad, padFrom, onClose])

  if (!visible) return null
  const v = cardOf(keeper)
  const words = progressBridge(keeper)
  /**
   * After a press: what it did is said, and the card is drawn again. A pointer's press (a click that counts itself,
   * detail 1 or more) gives the focus back to the card itself: the button may be gone, and a key meant for the city
   * (Space, Enter) must not press it again. A key's or a pad's press (detail 0) leaves the focus to `kept` above.
   */
  const done = (text: string, e: Press) => {
    setSaid(text)
    setVersion((n) => n + 1)
    if (e.detail > 0) { cardRef.current?.focus({ preventScroll: true }); return }
    const action = e.currentTarget.dataset.action ?? ''
    kept.current = { action, at: [...(cardRef.current?.querySelectorAll(`button[data-action="${action}"]`) ?? [])].indexOf(e.currentTarget) }
  }
  const train = (k: CardSkill, e: Press) => {
    try { done(words.train(k.name), e) } catch (err) { done(err instanceof Error ? err.message : String(err), e) }
  }
  // The reroll is said as the card shows it (the new last check's first line), not as the console prints it.
  const reroll = (e: Press) => {
    try { words.reroll(); done(cardOf(keeper).last[0], e) } catch (err) { done(err instanceof Error ? err.message : String(err), e) }
  }
  // A swap costs nothing and its button stays where it was, so a key's or a pad's focus stays on it (`kept`).
  const swap = (slot: number, e: Press) => {
    try { done(cardSwap(keeper, slot), e) } catch (err) { done(err instanceof Error ? err.message : String(err), e) }
  }

  return (
    <div className="ui-zoom pointer-events-none absolute inset-0 z-30 flex items-end justify-end p-4 font-noir-text text-[13px] antialiased sm:items-center">
      <aside
        ref={cardRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="false"
        aria-label="Your progress"
        data-progress-card
        className="pointer-events-auto flex max-h-[min(42rem,100%)] w-[min(26rem,100%)] flex-col rounded-noir-panel noir-glass-card outline-none"
      >
        <div className="flex items-start gap-3 px-5 pt-4">
          <div className="min-w-0 flex-1">
            <div className="text-base font-semibold leading-tight">Your progress</div>
            <div className={`text-[11px] uppercase tracking-wide ${T.muted}`}>Level, credits, jobs, skills and rewards</div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className={`shrink-0 rounded-full px-2.5 py-1 text-[12px] ${T.pill}`}>×</button>
        </div>

        <div className="mx-5 mt-3 rounded-noir-control border border-noir-control-edge bg-noir-control px-3 py-2" data-standing>
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-semibold" data-level>{v.level} · {v.credits}</span>
            <span className={`text-[11px] tabular-nums ${T.muted}`} data-to-next>{v.toNext}</span>
          </div>
          <div aria-hidden className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-noir-divider" data-xp>
            <div className="h-full bg-noir-crimson" style={{ width: `${(v.xp * 100).toFixed(1)}%` }} />
          </div>
          <div aria-hidden className={`mt-1.5 text-[11px] tabular-nums ${T.muted}`} data-round>{v.round}</div>
          <span className="sr-only">{v.roundSaid}</span>
          {v.prepared && <div className={`text-[11px] ${T.muted}`} data-prepared>Prepared: {v.prepared}</div>}
        </div>

        <div ref={bodyRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-2 pt-1" data-body>
          <section className="mt-3" data-group="jobs">
            <h3 className={T.head}>Jobs</h3>
            <ul>{v.jobs.map((j, slot) => <JobRow key={slot} j={j} slot={slot} onSwap={swap} />)}</ul>
            <p className="mt-1 text-[12px] leading-snug" data-run>{v.run}</p>
            <p className={`mt-1 text-[11px] leading-snug ${T.muted}`} data-jobs-note>{v.jobsNote}</p>
          </section>

          <section className="mt-3" data-group="skills">
            <h3 className={T.head}>Skills</h3>
            {v.increases && <p className="mt-1 text-[12px] leading-snug text-white" data-increases>{v.increases}</p>}
            <ul>{v.skills.map((k) => <SkillRow key={k.name} k={k} onTrain={train} />)}</ul>
          </section>

          <section className="mt-3" data-group="last">
            <h3 className={T.head}>Last check</h3>
            {v.last.map((line, i) => <p key={i} className={`mt-1 text-[12px] leading-snug ${i === 0 ? '' : T.muted}`} data-last={i}>{line}</p>)}
            {v.reroll && <button type="button" onClick={reroll} className={`mt-2 rounded-full px-3 py-0.5 text-[12px] font-semibold ${T.act}`} data-action="reroll">{v.reroll}</button>}
            {v.rerollWhy && <p className={`mt-1 text-[11px] leading-snug ${T.muted}`} data-reroll-why>{v.rerollWhy}</p>}
          </section>

          <section className="mt-3" data-group="surprises">
            <h3 className={T.head}>Surprises</h3>
            {v.surprises.map((line, i) => <p key={i} className={`mt-1 text-[12px] leading-snug ${i === 0 ? '' : T.muted}`} data-surprise={i}>{line}</p>)}
          </section>

          <section className="mt-3" data-group="ways">
            <h3 className={T.head}>What pays</h3>
            <ul className={`mt-1 list-none text-[12px] leading-snug ${T.muted}`}>
              {v.ways.map((line) => <li key={line} className="py-0.5">{line}</li>)}
            </ul>
          </section>

          <section className="mt-3" data-group="terms">
            <h3 className={T.head}>Credits and your record</h3>
            {v.terms.map((line, i) => <p key={i} className={`mt-1 text-[11px] leading-snug ${T.muted}`} data-terms={i}>{line}</p>)}
          </section>
        </div>

        {/* Under the rule, beside Done: what the last press did, in white, in the place of the standing sentence (the
            live region is always there, so a reader hears it change; between the list and the rule it read as a row). */}
        <div className={`flex items-center justify-between gap-3 border-t px-5 py-3 ${T.rule}`}>
          <div className="min-w-0 flex-1">
            <p className="text-[12px] leading-snug text-white" role="status" aria-live="polite" data-said>{said}</p>
            {said === '' && <p className={`text-[11px] ${T.muted}`}>The city keeps running while this is open</p>}
          </div>
          <button type="button" onClick={onClose} className={`shrink-0 ${T.primary}`} data-action="done">Done</button>
        </div>
      </aside>
    </div>
  )
}
