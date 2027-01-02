// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the page's safety notice, read before every headset session: the hazards, that the
 * mode is untried on a real headset, and what it reads of the wearer (the words are headsetNotice.ts's, and so are the
 * reasons for them). The menu's Headset and the console's `xr vr` only bring it up (engine.ts onXrNotice); its Start is
 * the one way into a session, and asks for it inside its own press, since a browser grants one only to a gesture. Not
 * now is its equal, comes first and does nothing else. Nothing is ticked beforehand, nothing runs out, and no agreement
 * is remembered: whoever puts the headset on next may be somebody else.
 * Opened, the title has the focus, so a screen reader reads from the top, a small screen shows the top, and an Enter
 * still held from the console's `xr vr` agrees to nothing; a pad's south face button presses the first button, which is
 * the one that leaves. It is an alertdialog so that the console under it leaves its keys alone (Terminal.tsx).
 * English whatever the page's language, marked as such: headsetNotice.ts says why.
 * What breaks if it is removed? Nobody can start the headset mode, and nobody is warned.
 */
import { useEffect, useId, useRef, type JSX } from 'react'
import { HEADSET_NOTICE, HEADSET_NOTICE_VERSION, noticeParagraphs } from './headsetNotice.ts'
import { usePadNav } from './padNav.ts'

const BUTTON = 'noir-button min-h-12 px-4 text-sm focus:outline-2 focus:outline-offset-2 focus:outline-noir-crimson-tint'
/** Clear of a phone's notch and home bar (RecoveryCard.tsx has the same). */
const SAFE_PADDING = {
  padding: 'max(12px, env(safe-area-inset-top)) max(12px, env(safe-area-inset-right)) max(12px, env(safe-area-inset-bottom)) max(12px, env(safe-area-inset-left))',
} as const

/** `asking`: Start begins a session (`onStart`, inside the press). Without it the notice is only read again, and closed. */
export function HeadsetNotice({ asking, onStart, onClose }: { asking: boolean; onStart(): void; onClose(): void }): JSX.Element {
  const root = useRef<HTMLDivElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const title = useId(), body = useId()
  usePadNav(root)
  useEffect(() => {
    if (document.pointerLockElement) document.exitPointerLock()
    heading.current?.focus({ preventScroll: true })
  }, [])
  // Esc puts it away and agrees to nothing (captured, so the game's own key handling never sees it).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose() }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onClose])
  return (
    <div
      ref={root}
      role="alertdialog"
      aria-modal="true"
      aria-labelledby={title}
      aria-describedby={body}
      data-headset-notice={HEADSET_NOTICE_VERSION}
      lang="en"
      dir="ltr"
      className="ui-zoom fixed inset-0 z-[10001] flex items-center justify-center bg-black/80 font-noir-text text-sm"
      style={SAFE_PADDING}
    >
      <div className="noir-glass-card max-h-full w-full max-w-xl overflow-y-auto overscroll-contain rounded-noir-panel p-4 sm:p-6">
        <h1 ref={heading} id={title} tabIndex={-1} className="text-lg font-semibold leading-snug text-white outline-none">{HEADSET_NOTICE.title}</h1>
        {/* The full text before a session, whichever it will be: there is nothing yet to say whether the room will show. */}
        <div id={body} className="mt-3 space-y-2.5 leading-relaxed text-noir-titanium-100">
          {noticeParagraphs('opaque').map((p) => <p key={p}>{p}</p>)}
        </div>
        <details className="mt-3 text-noir-titanium-200">
          <summary className="cursor-pointer select-none leading-[var(--noir-hit)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-noir-crimson-tint">{HEADSET_NOTICE.readsTitle}</summary>
          <p className="mt-1 leading-relaxed">{HEADSET_NOTICE.reads}</p>
          <p className="mt-2 leading-relaxed">{HEADSET_NOTICE.room}</p>
        </details>
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" data-headset="later" onClick={onClose} className={BUTTON}>{asking ? HEADSET_NOTICE.later : 'Close'}</button>
          {asking && <button type="button" data-headset="start" onClick={onStart} className={BUTTON}>{HEADSET_NOTICE.start}</button>}
        </div>
      </div>
    </div>
  )
}
