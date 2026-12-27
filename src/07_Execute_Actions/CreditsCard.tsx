// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the credits card: what the map the page walks is made from, in the words its
 * licences ask for, each with its licence's address printed to read or copy and never as a link, since the page names
 * no address off this machine (credits.ts has the words and the why). It opens from `?credits`
 * in the address and from the welcome card's fine print, in every build, over everything, and holds the keyboard while
 * it is open so that no key walks or drives the city behind it. Esc or its button puts it away.
 * What breaks if it is removed? Nothing in the running product credits the open data the surveyed region is built from.
 */
import { useEffect, useId, useRef, type JSX } from 'react'
import type { Credits } from './credits.ts'
import { usePadNav } from './padNav.ts'

const BUTTON = 'min-h-12 px-4 text-sm focus:outline-2 focus:outline-offset-2 focus:outline-noir-crimson-tint'
/** Clear of a phone's notch and home bar (RecoveryCard.tsx and SoundCheckCard.tsx have the same). */
const SAFE_PADDING = {
  padding: 'max(12px, env(safe-area-inset-top)) max(12px, env(safe-area-inset-right)) max(12px, env(safe-area-inset-bottom)) max(12px, env(safe-area-inset-left))',
} as const

export function CreditsCard({ credits, onClose }: { credits: Credits; onClose(): void }): JSX.Element {
  const root = useRef<HTMLDivElement>(null)
  const close = useRef<HTMLButtonElement>(null)
  const title = useId()
  usePadNav(root)

  // The card has the keyboard while it is open: Esc puts it away, and a key meant for anything outside it (the
  // city's walk, a shortcut) stops here, captured before the city's own handlers hear it. Close is the card's one
  // control, so Tab stays on it; a copy of selected words does what it does. Something behind the card may ask for the
  // focus while it is open (Sloane's name field does as the city comes up, and Tab and Enter would do nothing from
  // there): it waits, and has it when the card goes, else what had it before the card does.
  useEffect(() => {
    if (document.pointerLockElement) document.exitPointerLock()
    let next = document.activeElement
    close.current?.focus()
    const inside = (t: EventTarget | null): boolean => t instanceof Node && root.current !== null && root.current.contains(t)
    const guard = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose(); return }
      if (e.key !== 'Tab' && inside(e.target)) return
      e.preventDefault()
      e.stopPropagation()
      close.current?.focus()
    }
    const hold = (e: FocusEvent): void => {
      if (inside(e.target)) return
      if (e.target instanceof Element) next = e.target
      close.current?.focus()
    }
    window.addEventListener('keydown', guard, true)
    document.addEventListener('focusin', hold, true)
    return () => {
      window.removeEventListener('keydown', guard, true)
      document.removeEventListener('focusin', hold, true)
      if (next instanceof HTMLElement && next.isConnected) next.focus({ preventScroll: true })
    }
  }, [onClose])

  return (
    <div
      ref={root}
      role="dialog"
      aria-modal="true"
      aria-labelledby={title}
      data-credits=""
      onKeyDown={(e) => e.stopPropagation()}
      className="ui-zoom fixed inset-0 z-[10002] flex items-center justify-center bg-black/80 font-noir-text text-sm"
      style={SAFE_PADDING}
    >
      {/* Focusable by a press alone, so words selected in it can be copied: the keys then belong to the card, not the page. */}
      <div tabIndex={-1} className="noir-glass-card max-h-full w-full max-w-xl overflow-y-auto overscroll-contain rounded-noir-panel p-4 outline-none sm:p-6">
        <div className="mb-2 flex items-start justify-between gap-3">
          <h1 id={title} className="text-lg font-semibold leading-snug">{credits.title}</h1>
          <button ref={close} type="button" data-credits="close" onClick={onClose} className={`${BUTTON} noir-button`}>Close</button>
        </div>
        {credits.intro !== '' && <p className="leading-relaxed text-noir-titanium-200">{credits.intro}</p>}
        <ul className="mt-3 list-disc space-y-2 pl-5 leading-relaxed text-noir-titanium-200">
          {credits.lines.map((line) => (
            <li key={line.text} data-credit-line="">
              {line.text}
              {line.address && (
                <span data-credit-address="" className="mt-0.5 block select-text break-all text-xs text-noir-titanium-300">
                  {line.address}
                </span>
              )}
            </li>
          ))}
        </ul>
        {credits.notice.map((n) => <p key={n} className="mt-3 text-xs leading-relaxed text-noir-titanium-300">{n}</p>)}
      </div>
    </div>
  )
}
