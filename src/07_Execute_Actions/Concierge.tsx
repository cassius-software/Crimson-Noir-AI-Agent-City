// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the spatial HUD's Concierge: Sloane (they/them), an original character
 * who meets the player as the boot veil lifts. On a first visit Sloane asks what to call them — with a
 * keyboard the name field is already focused, so they just type and press Enter (zero clicks) — saves
 * the profile that seeds their avatar, and answers by name with three glyph-aware tips. A returning
 * player is welcomed back by name. Either way Sloane then offers to take a goal: a plain-language wish
 * ("make it night", "it feels laggy") that the deterministic 5-Whys engine in intent.ts refines through a
 * few questions with quick-reply chips and a text field, then shows as a brief — the steps the host
 * applied ticked, the rest as a plan — with a copyable architecture brief for an engineer. A goal about
 * work is dispatched: the host opens the brief's team (08_Swarm/team.ts) and its lanes show under the
 * brief as they read the city. Sloane may say the brief's sentence in their own words (the host's `reword`,
 * the page's mind): the words change, never the plan, and the planner's sentence stands until they arrive.
 * A goal that is talk ("how's it going", "who are you", intent.ts Brief.chat) is a conversation instead: the host's
 * `chat` (onboarding/voice.ts sloaneChat) streams the model's reply onto the card and the field stays open for the next
 * turn, where anything that maps to the city is a goal again. Where no model answers, Sloane says so plainly and offers
 * the ways to get one (a model file kept in this page, a server on this computer); nothing is sent and nothing applied.
 * What is asked about Sloane themself, and a change to how they talk said in words ("be brief"), are answered with no
 * model at all (06_Make_Decisions/sloaneAsk.ts): over the card's own question, where one is open, which waits for its
 * answer. A line about someone in trouble waits for nothing and has the card to itself. The card says beside their name
 * that Sloane is software, shows the pronouns the player set (`self`), and says every line of theirs in the manners set.
 * The card then settles into a small chip that offers the goal dialogue and reopens the full control list.
 * The ORC Notice is the card's fine print (on a phone held in landscape, or a desktop window short at a large text
 * size, only in the full list).
 * What breaks if it is removed? Nobody is greeted, the avatar never gets a name or seed, first-time
 * players get no controls help, a goal has nowhere to go, and the ORC Notice is no longer shown in the
 * running product.
 *
 * Only the card and the chip take pointer events. Placement never covers the centre of view: desktop,
 * below the centre and above the HUD's bottom-centre prompts; phone upright, the band under the header and
 * minimap (clear of the on-screen keyboard); phone in landscape, bottom-centre between the thumbs.
 * The tiles of "The city now" (the town preview; CityTiles.tsx) are a layer apart with a rule of its own: they stand
 * in place of the card only on the visitor's tap and for a bounded time, and that rule is written there.
 */
import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type FormEvent, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react'
import { ORC_NOTICE } from '../02_Define_The_Rules/degrees.ts'
import { NAME_MAX, saveProfile, sanitizeName, seedFromName, type Profile } from '../05_Observe_Environment/profile.ts'
import { FiveWhys, GOAL_MAX, type Brief, type Control, type PlanStep, type WhyStep } from '../06_Make_Decisions/intent.ts'
import { asksCare, sloaneAsk, takesBack } from '../06_Make_Decisions/sloaneAsk.ts'
import { controlHints, isPadFamily, type GlyphFamily } from './glyphs.ts'
import { pageHand } from './padNav.ts'
import { GlyphKey } from './Hud.tsx'
import type { SiteModelFrom, SiteModelHost, SiteModelLine, SiteModelProgress } from '../09_Cognition/siteModel.ts'
import type { SiteJobState } from '../09_Cognition/siteJob.ts'
import type { Nudge } from '../09_Cognition/tutorial.ts'
import { inManners, SELF_DEFAULT, type SloaneSelf } from '../08_Swarm/sloaneSelf.ts'
import type { LaneLine } from '../08_Swarm/team.ts'
import { justChanged, phaseLine, type Chat, type ChatTurn, type Voice } from './onboarding/voice.ts'
import { CONCIERGE_NAME } from './onboarding/script.ts'
import { heardGoal } from './onboarding/heard.ts'
import { CITY_WORDS, cityFigures, cityShow, type CityShow, type CitySource } from './onboarding/cityNow.ts'
import { CityTiles } from './CityTiles.tsx'
import { insideKeys } from '../04_Connect_Hardware/keyboardSense.ts'
import { keysView } from '../04_Connect_Hardware/keysHost.ts'
import { languageName, tr } from '../lang/store.ts'
import { useLang } from '../lang/useLang.ts'
import { LanguageGlyph } from '../lang/LanguageGlyph.tsx'

/** The Concierge's name (onboarding/script.ts), for any other surface that mentions them. */
export { CONCIERGE_NAME }

const SLOANE = {
  name: CONCIERGE_NAME,
  /** How long a greeting stays open before settling into the chip (and how long a controller player,
   *  who cannot type, sees the name question). */
  settleMs: 8000,
  /** Ground covered, from any input, that counts as the first movement and puts an open card away. */
  settleMetres: 1,
  /** How long one of Sloane's unasked lines (a nudge from the mentor, 09_Cognition/tutorial.ts) stays open before the chip. */
  nudgeMs: 14000,
} as const

type View = 'ask' | 'greet' | 'help' | 'chip' | 'goal' | 'nudge' | 'show'
type Mood = 'new' | 'back' | 'renamed' | 'skipped'

/** Keys that mean the player is under way: the open card steps aside. */
const MOVE_KEYS: ReadonlySet<string> = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'KeyE'])

/** Goals offered as chips before the player types one: plain phrases the engine maps. */
const STARTERS = ['Make it night', 'Golden hour', 'Smoother', 'Fewer people', 'Show me around'] as const

/** The goal dialogue: no goal yet, a question on screen, or (questions over) the brief. `applied` are
 *  the immediate steps the host carried out, ticked in the card and the copyable brief. `aside` is what Sloane said
 *  to a line about Sloane while the question was open: it stands over the question until the dialogue moves on. */
interface Dialogue { whys: FiveWhys | null; step: WhyStep | null; brief: Brief | null; applied: readonly Control[]; aside?: string }
/** Lanes shown under a brief before "and N more". */
const TEAM_ROWS = 6

/** How a reply in the conversation stands (onboarding/voice.ts ChatResult, `waiting` while it streams in, and `stopped`
 *  by the person's Stop). */
type TalkState = 'waiting' | 'said' | 'none' | 'slow' | 'held' | 'refused' | 'failed' | 'stopped'
/** The reply on the card: which ask it answers, how it stands, the words so far, why it failed (a router's reason, or
 *  the wait that ran out), and what the model is doing before its first words (loading, reading the prompt). */
interface Talk { readonly id: number; readonly state: TalkState; readonly text: string; readonly why: string; readonly phase: string }
/** Turns of the conversation kept for the visit (the model is shown the last of them, voice.ts CHAT_TURNS). */
const TALK_KEPT = 16
/** What Sloane says when no model answers this page: plainly that none does, and what they can still do. */
const NO_MODEL_LINE = 'No language model is answering this page yet, so I can’t chat. I can still change the city for you: try “make it night”.'
/** A model file small enough for a first visit, named in the hint beside the picker (it runs on a processor alone). */
const SMALL_MODEL_HINT = 'A small model file runs right in this page: a .gguf such as Qwen2.5 0.5B Instruct at Q4_K_M, about 0.4 GB.'
/** A page Ollama answers by default (localhost, 127.0.0.1 and 0.0.0.0 on any port; not [::1]). */
const LOOPBACK_PAGE = /^https?:\/\/(?:localhost|127\.0\.0\.1|0\.0\.0\.0)(?::\d+)?$/
/** What Sloane says over an open question to a line about them in words the screen refuses: the question says the rest. */
const REFUSED_ASIDE = 'Let’s keep it to the city.'
/** The card's line for a reply. */
function talkLine(t: Talk | null): string {
  switch (t?.state) {
    case undefined: return ''
    case 'waiting': return t.text || '…'
    case 'said': return t.text
    case 'none': return NO_MODEL_LINE
    case 'slow': return 'The model took too long to answer. Ask again, or try something shorter.'
    case 'held': return 'I won’t repeat what the model answered: it didn’t pass the city’s screen. Ask me something else.'
    // The person's words failed the 14A screen: not engaged with, not repeated, not sent anywhere.
    case 'refused': return 'Let’s keep it to the city. What would you like it to do?'
    case 'failed': return 'The model couldn’t answer this time. Ask again in a moment.'
    case 'stopped': return 'Stopped. Say something else, or ask again.'
  }
}
const NO_GOAL: Dialogue = { whys: null, step: null, brief: null, applied: [] }

/** A dialogue given up front (a deep link, a server render): its goal and answers already in. */
function resume(goal: { text: string; answers?: readonly string[] } | undefined): Dialogue {
  const text = goal?.text.trim() ?? ''
  if (!text) return NO_GOAL
  const whys = new FiveWhys(text)
  for (const a of goal?.answers ?? []) whys.answer(a)
  const step = whys.next()
  return { whys, step, brief: step ? null : whys.brief(), applied: [] }
}

/** The registration number never breaks at its hyphens; the notice text itself stays verbatim. */
const ORC_REGISTRATION = 'TX 9-307-067'
const [ORC_BEFORE, ORC_AFTER] = ORC_NOTICE.split(ORC_REGISTRATION)

/** Card and chip positions per layout (full class strings, so Tailwind sees them). The HUD's matching
 *  geometry: wide frame 1.25 rem, minimap 13 rem bottom-left, bottom-centre capture hint ≈ 2.6 rem tall
 *  (4.4 rem with its key row) and enter prompt at 5 rem + 2.5 rem tall; compact frame 0.75 rem, minimap
 *  7 rem top-right with the speed chip (≈ 3.6 rem) under it while driving. Touch (TouchControls.tsx): the
 *  stick's zone 11.5 rem square 0.5 rem from the bottom-left corner (its right edge 12 rem in), and the buttons
 *  in the bottom-right, whose top and left edges the overlay publishes as --touch-top and --touch-left (the
 *  fallbacks stand for the frame before it has). Every touch card keeps clear of the buttons: held upright it
 *  ends above them; in landscape on foot it stands in the band between the stick and the buttons (on a narrow
 *  phone it gives up the stick's inner edge rather than shrink under 15.5 rem); at the wheel it stands over
 *  them. Upright a card starts 7.5 rem under the frame's top: under the minimap and the HUD's one panel beside it,
 *  with the first walk's strip, which ends level with the minimap (status chips below that line take no taps, and an
 *  open card lies over them). On a short screen every card scrolls inside its own height rather than run off the top
 *  (the controls list grows by the Menu's row on touch). The chip stands under the minimap and under the HUD's panels (their foot
 *  is --hud-bottom, published by the HUD), ending above the touch buttons; upright on foot the HUD's toasts start
 *  below it (--chip-bottom, published here), and at the wheel one toast stands with the panels and the chip below it. On a short touch screen in landscape it rises to end above the buttons when they reach up that far, and
 *  if that would meet the minimap it moves left of it, narrowing (its goal text truncates) to stay clear of the HUD's
 *  left column (17 rem of status chips and toasts, which also keeps it off the stick) and, level with the header and
 *  readout (--hud-row-bottom), of their right edge (--hud-right), down to 10.5 rem: under about 600 px across that
 *  floor can still reach a toast.
 *  Text size (access.ts): the card and chip sit inside the overlay's zoom, which multiplies every length in them, so
 *  each length measured in the window's own pixels (the published edges above, the viewport's height) is divided by
 *  --ui-zoom first, or at 200 % the card would clear the buttons by twice their height and run off the screen.
 *  The on-screen keys (04_Connect_Hardware/ScreenKeys.tsx) take their height (--keys-height, published only while they
 *  stand) off the viewport's in every height here, so a card anchored at the top ends above them, not under them.
 *  Which placements apply follows the touch overlay being on screen (`overlay`), not the glyphs: a pad paired with a
 *  phone shows its glyphs while the buttons stay.
 *  Desktop: a column from just below the centre of view down to the HUD frame. The card stands at its foot
 *  on a spacer that clears the bottom-centre prompts; in a short window the spacer gives way first (down to
 *  the capture hint, which has its key row only under the HUD's ROOMY query, repeated here), so the card
 *  stays below the centre unless it is taller than the whole column. It keeps 22 rem across where it can, but never
 *  more than the frame less its insets on both sides (at 200 % text a window 640 to 703 px across has no 24.5 rem). */
export const WIDE_COLUMN = 'absolute top-[calc(50%+1rem)] bottom-[max(1.25rem,env(safe-area-inset-bottom))] left-1/2 flex w-[min(38rem,max(22rem,calc(100%_-_30.5rem)),calc(100%_-_2_*_max(max(1.25rem,env(safe-area-inset-left)),max(1.25rem,env(safe-area-inset-right)))))] -translate-x-1/2 flex-col justify-end'
/** The same column while the first walk's card stands on the right of a wide screen (onboarding/FirstWalk.tsx AT.wide: 20
 *  rem wide, 1.25 rem in): it spans from the minimap's clearance to 0.75 rem short of that card, centred there up to 38
 *  rem, so the two stand side by side instead of the card lying over the right end of Sloane's (her Continue button
 *  among it) on any window under about 1,300 px across. It applies from 60 rem across (besideRoom, at the text size's zoom), where at least
 *  22.75 rem is left; in a narrower window the walk's card steps aside while this card is open instead. */
export const WIDE_BESIDE = 'absolute top-[calc(50%+1rem)] bottom-[max(1.25rem,env(safe-area-inset-bottom))] left-[15.25rem] right-[calc(max(1.25rem,env(safe-area-inset-right))_+_20.75rem)] mx-auto flex w-auto max-w-[38rem] flex-col justify-end'
export const WIDE_SPACER = 'h-[8.5rem] min-h-[3.25rem] shrink [@media(min-width:1100px)_and_(min-height:600px)]:min-h-[5rem]'
/** Her card in a wide column: its own height, but never past the screen's top (the frame's insets and the spacer's least
 *  height off the viewport less the on-screen keys, at the text size's zoom). Without it her Controls card at 150 % text
 *  ran 155 px off the top of a 900 x 600 window. Past that height it is a column whose head (Close), field and buttons
 *  keep their size while what lies between them (her line, the goals, the tips) gives way and scrolls, the fine print
 *  under them first shrinking to two lines that scroll (or waiting in the full list: NOTICE_ROOM_REM); only where even
 *  those outrun it does the whole card scroll. Scrolled as one block, her goal field (focused without a scroll) stood
 *  below the card's foot at 1280 x 720 and 200 % text, with Continue and Cancel, and typing scrolled Close off its top. */
const WIDE_CARD_AT = 'relative flex shrink-0 flex-col max-h-[calc(calc(calc(100dvh_-_var(--keys-height,0px))_/_var(--ui-zoom,1))_-_max(1.25rem,env(safe-area-inset-top))_-_max(1.25rem,env(safe-area-inset-bottom))_-_3.25rem)] overflow-y-auto overscroll-contain [@media(min-width:1100px)_and_(min-height:600px)]:max-h-[calc(calc(calc(100dvh_-_var(--keys-height,0px))_/_var(--ui-zoom,1))_-_max(1.25rem,env(safe-area-inset-top))_-_max(1.25rem,env(safe-area-inset-bottom))_-_5rem)]'
const CARD_AT = {
  tall: 'top-[calc(max(0.75rem,env(safe-area-inset-top))+7.5rem)] right-[max(0.75rem,env(safe-area-inset-right))] left-[max(0.75rem,env(safe-area-inset-left))] mx-auto max-h-[calc(calc(calc(100dvh_-_var(--keys-height,0px))_/_var(--ui-zoom,1))_-_max(0.75rem,env(safe-area-inset-top))_-_7.5rem_-_max(0.75rem,env(safe-area-inset-bottom)))] max-w-[28rem] overflow-y-auto overscroll-contain',
  tallTouch: 'top-[calc(max(0.75rem,env(safe-area-inset-top))+7.5rem)] right-[max(0.75rem,env(safe-area-inset-right))] left-[max(0.75rem,env(safe-area-inset-left))] mx-auto max-h-[calc(calc(calc(100dvh_-_var(--keys-height,0px))_/_var(--ui-zoom,1))_-_max(0.75rem,env(safe-area-inset-top))_-_7.5rem_-_calc(var(--touch-top,0.75rem)_/_var(--ui-zoom,1))_-_0.5rem)] max-w-[28rem] overflow-y-auto overscroll-contain',
  short: 'bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-[max(calc(env(safe-area-inset-left,0px)+0.75rem),min(calc(env(safe-area-inset-left,0px)+12.5rem),calc(100%_-_calc(var(--touch-left,12rem)_/_var(--ui-zoom,1))_-_16rem)))] right-[calc(calc(var(--touch-left,12rem)_/_var(--ui-zoom,1))_+_0.5rem)] mx-auto max-h-[calc(calc(calc(100dvh_-_var(--keys-height,0px))_/_var(--ui-zoom,1))_-_max(0.75rem,env(safe-area-inset-bottom))_-_max(0.75rem,env(safe-area-inset-top)))] max-w-[28rem] overflow-y-auto overscroll-contain',
  shortDriving: 'bottom-[calc(calc(var(--touch-top,10.5rem)_/_var(--ui-zoom,1))_+_0.5rem)] left-[max(calc(env(safe-area-inset-left,0px)+0.75rem),min(calc(env(safe-area-inset-left,0px)+12.5rem),calc(100%_-_max(0.75rem,env(safe-area-inset-right))_-_15.5rem)))] right-[max(0.75rem,env(safe-area-inset-right))] mx-auto max-h-[calc(calc(calc(100dvh_-_var(--keys-height,0px))_/_var(--ui-zoom,1))_-_calc(var(--touch-top,10.5rem)_/_var(--ui-zoom,1))_-_0.5rem_-_max(0.75rem,env(safe-area-inset-top)))] max-w-[28rem] overflow-y-auto overscroll-contain',
  shortRaised: 'bottom-[calc(max(0.75rem,env(safe-area-inset-bottom))+4.5rem)] left-1/2 max-h-[calc(calc(calc(100dvh_-_var(--keys-height,0px))_/_var(--ui-zoom,1))_-_max(0.75rem,env(safe-area-inset-bottom))_-_4.5rem_-_max(0.75rem,env(safe-area-inset-top)))] w-[min(28rem,calc(100%_-_26rem_-_env(safe-area-inset-left,0px)_-_env(safe-area-inset-right,0px)))] min-w-[18rem] -translate-x-1/2 overflow-y-auto overscroll-contain',
} as const
/** Her chip's places. wide, above the minimap (its 13 rem and 0.75 rem apart), up to 18 rem, but never past the frame's
 *  top inset: the chip is 2.125 rem tall (her 24 px mark, its padding and border), and at 200 % text it ran 48 px off the
 *  top of a 700 x 500 window (Controls out of reach) and 8 px off a 960 x 540 one; it keeps to the left, so the
 *  conversation's column right of it (TalkLayer.tsx) still clears it. compact, under the minimap: up to 18 rem, but
 *  never wider than the frame less its insets on both sides, so at a large text size on a phone (150 % on a 390 px
 *  screen, 200 % on a 430 px one) it never runs off the left edge. shortTouch, a phone held sideways: up to 18 rem between the HUD's left column and the minimap's, and at
 *  least 10.5 rem, but never past the frame's left inset (at 200 % on a 568 x 320 screen it ran 32 px off). Narrowed,
 *  the words of her goal button give way first, down to her mark; then Controls and Look eat into their own padding. */
const CHIP_AT = {
  wide: 'bottom-[min(calc(max(1.25rem,env(safe-area-inset-bottom))_+_13.75rem),calc(100%_-_max(1.25rem,env(safe-area-inset-top))_-_2.125rem))] left-[max(1.25rem,env(safe-area-inset-left))] max-w-[18rem]',
  compact: 'right-[max(0.75rem,env(safe-area-inset-right))] max-w-[min(18rem,calc(100%_-_max(0.75rem,env(safe-area-inset-left))_-_max(0.75rem,env(safe-area-inset-right))))]',
  shortTouch: '[--chip-top:min(calc(max(0.75rem,env(safe-area-inset-top))_+_7.5rem),calc(calc(100dvh_/_var(--ui-zoom,1))_-_calc(var(--touch-top,0px)_/_var(--ui-zoom,1))_-_2.5rem))] [--chip-right:calc(max(0.75rem,env(safe-area-inset-right))_+_clamp(0rem,calc((max(0.75rem,env(safe-area-inset-top))_+_7.25rem_-_var(--chip-top))_*_100),7.5rem))] [--chip-left:max(calc(max(0.75rem,env(safe-area-inset-left,0px))_+_17.5rem),min(calc(calc(var(--hud-right,0px)_/_var(--ui-zoom,1))_+_0.5rem),calc(max(0.75rem,env(safe-area-inset-left,0px))_+_17.5rem_+_clamp(0px,calc((calc(var(--hud-row-bottom,0px)_/_var(--ui-zoom,1))_+_0.25rem_-_var(--chip-top))_*_10000),100vw))))] top-(--chip-top) right-(--chip-right) max-w-[min(max(10.5rem,min(18rem,calc(100%_-_var(--chip-right)_-_var(--chip-left)))),calc(100%_-_var(--chip-right)_-_max(0.75rem,env(safe-area-inset-left))))]',
} as const
/** The compact chip's top (inline, not a class, because the same expression is published as --chip-bottom): under
 *  the minimap, or the speed chip at the wheel, and under the HUD's panels (--hud-bottom, from Hud.tsx) when they
 *  reach lower, as a readout with a device line does on an upright phone, but always ending above the touch buttons
 *  (where both cannot hold it stands over a panel, which takes no taps, never over a button). */
const CHIP_TOP = {
  /** On a short touch screen in landscape while the first walk's card is up between the thumbs (onboarding/FirstWalk.tsx
   *  AT.between, `beside` here): CHIP_AT.shortTouch's own top, unless the walk card's band, from 10.5 rem under the top
   *  inset down to the HUD's chips at the foot (--hud-foot, Hud.tsx), is short of 8 rem (a large text size, a short
   *  screen, captions or a shop's chip at the foot). Then the chip moves up to the top row, over the HUD's header and
   *  readout, which take no taps, and the walk's card rises to stand under it. Both read the same band through the
   *  same step (0 while the band holds 8 rem, else the screen's height), so they agree without a word between them;
   *  the step reads the HUD's foot latched at its highest (--hud-foot-peak, footPeak.ts), so captions coming and going
   *  never flip the chip from under a thumb. The chip publishes its foot as --chip-bottom for the card. */
  walk: 'max(max(0.75rem, env(safe-area-inset-top)), calc(min(calc(max(0.75rem, env(safe-area-inset-top)) + 7.5rem), calc(calc(100dvh / var(--ui-zoom, 1)) - calc(var(--touch-top, 0px) / var(--ui-zoom, 1)) - 2.5rem)) - clamp(0px, calc((8rem - calc(calc(100dvh / var(--ui-zoom, 1)) - max(0.75rem, env(safe-area-inset-top)) - 10.5rem - max(max(0.75rem, env(safe-area-inset-bottom)), calc(calc(var(--hud-foot-peak, var(--hud-foot, 0px)) / var(--ui-zoom, 1)) + 0.5rem)))) * 10000), 100vh)))',
  foot: 'min(max(calc(max(0.75rem, env(safe-area-inset-top)) + 7.5rem), calc(calc(var(--hud-bottom, 0px) / var(--ui-zoom, 1)) + 0.5rem)), calc(calc(100dvh / var(--ui-zoom, 1)) - calc(var(--touch-top, 0px) / var(--ui-zoom, 1)) - 2.5rem))',
  driving: 'min(max(calc(max(0.75rem, env(safe-area-inset-top)) + 11.75rem), calc(calc(var(--hud-bottom, 0px) / var(--ui-zoom, 1)) + 0.5rem)), calc(calc(100dvh / var(--ui-zoom, 1)) - calc(var(--touch-top, 0px) / var(--ui-zoom, 1)) - 2.5rem))',
} as const

/** A media query as a stable external store (same queries as the HUD's compact layout). */
function mediaStore(query: string) {
  let list: MediaQueryList | null = null
  const media = () => (list ??= window.matchMedia(query))
  return {
    subscribe(onChange: () => void) {
      const m = media()
      m.addEventListener('change', onChange)
      return () => m.removeEventListener('change', onChange)
    },
    matches: () => media().matches,
    server: () => false,
  }
}
// oxlint-disable-next-line react/only-export-components -- the conversation's panel (TalkLayer.tsx) follows the same layout
export const SMALL = mediaStore('(max-width: 639px), (max-height: 499px)')
// oxlint-disable-next-line react/only-export-components -- as SMALL
export const SHORT = mediaStore('(max-height: 499px)')
const LANDSCAPE = mediaStore('(orientation: landscape)')
/** Wide enough for Sloane's card beside the first walk's: 60 rem at 100 % text (FirstWalk.tsx steps its card aside below it). */
export const BESIDE_ROOM_PX = 960
/**
 * The same room at a text size's zoom (access.ts, `--ui-zoom`): both cards and every measure between them are inside
 * the zoom, so at 200 % they need twice the window. One query for both sides; one store per zoom.
 */
export function besideRoomQuery(zoom: number): string {
  return `(min-width: ${Math.round(BESIDE_ROOM_PX * Math.max(1, zoom))}px)`
}
const ROOM_STORES = new Map<string, ReturnType<typeof mediaStore>>()
/** How many queries' stores are kept at once: a zoom asks three (room beside, across and tall), so some twenty zooms' worth. */
const ROOMS_KEPT = 64
function roomStore(query: string): ReturnType<typeof mediaStore> {
  let store = ROOM_STORES.get(query)
  if (!store) {
    ROOM_STORES.set(query, (store = mediaStore(query)))
    // The zoom carries the screen's fit (screenFit.ts), which takes a new value for every thousandth while a window
    // larger than 1920 by 1080 is dragged: the newest are kept (one dropped while in use is only made again).
    if (ROOM_STORES.size > ROOMS_KEPT) for (const oldest of ROOM_STORES.keys()) { ROOM_STORES.delete(oldest); break }
  }
  return store
}
export function besideRoom(zoom: number): ReturnType<typeof mediaStore> {
  return roomStore(besideRoomQuery(zoom))
}
/** A window at least `rem` across at a text size's zoom (TalkLayer.tsx: room for its column right of her chip). */
// oxlint-disable-next-line react/only-export-components -- the conversation's panel (TalkLayer.tsx) asks its room of the same stores
export function roomAcross(rem: number, zoom: number): ReturnType<typeof mediaStore> {
  return roomStore(`(min-width: ${Math.round(rem * 16 * Math.max(1, zoom))}px)`)
}
/** The least window height, in rem of the zoom, where her wide card keeps the ORC Notice under every view: her goals
 *  whole above the field with the notice's two lines under it (about 22 rem of card under the frame's insets and the
 *  column's least spacer, 7.5 rem). Below it the notice closes the full list instead, as on a phone held sideways: under
 *  every view at 200 % text it left her lines 9 of their 205 px (in the zoom's own px) at 700 x 500, her goals and her
 *  answers all but hidden, and 91 at 1280 x 720. */
const NOTICE_ROOM_REM = 30
function roomTall(rem: number, zoom: number): ReturnType<typeof mediaStore> {
  return roomStore(`(min-height: ${Math.round(rem * 16 * Math.max(1, zoom))}px)`)
}

function isEditable(t: EventTarget | null): boolean {
  if (!t || typeof t !== 'object') return false
  const el = t as { isContentEditable?: boolean; tagName?: unknown }
  if (el.isContentEditable) return true
  const tag = typeof el.tagName === 'string' ? el.tagName.toUpperCase() : ''
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT'
}

/** Why the model the app runs itself couldn't start (App.tsx, from 09_Cognition/nativeMind.ts), as the card says it. */
export interface AppModelLine {
  /** The app's reason, the model's file name already taken out (the card never names the model). */
  readonly why: string
  /** A model server can run beside the app (a computer, not a phone or tablet): the line about starting one stays. */
  readonly servers: boolean
  /** Whether the app's model is what answers now (the provider is auto or native): only then is the hint its. */
  blamed(): boolean
}

export interface ConciergeProps {
  /** Show the Concierge (pass false while the boot veil covers the page, the HUD is hidden or the terminal is open). */
  visible: boolean
  /** The saved profile (loadProfile()), or null on a first visit. */
  profile: Profile | null
  /** Called once the player has named themselves; the profile is already saved. */
  onProfile(p: Profile): void
  /** Control glyphs matching the input in use (snapshot.supplier.glyphs). */
  family: GlyphFamily
  /** Optional: the touch overlay is on screen (snapshot.supplier.touch); the card and chip keep clear of its buttons.
   *  Defaults to touch glyphs. */
  overlay?: boolean
  driving: boolean
  /** Optional: night in the city (snapshot.customer.daylight < 0.35). Not read: the glass is the same at noon and at midnight. */
  dark?: boolean
  /** Optional: ms before a greeting settles into the chip (default 8000; tests shorten it). */
  settleMs?: number
  /** Optional: metres walked plus driven so far (snapshot.experience). Its growth is movement from any
   *  input, a controller's stick included (which sends no key events), and puts an open card away. */
  travelled?: number
  /** Optional: the host applies an immediate plan step (time, quality, audio) and says whether it did.
   *  Without it every step is shown as a plan. */
  onIntent?(step: PlanStep): boolean
  /** Optional: open on the goal dialogue instead of the greeting, with this goal (and any answers) already
   *  given — a deep link, or a server render of that view. Steps the answers have already reached are shown
   *  as the plan, not applied: the host applies only what the player reaches through the dialogue. */
  goal?: { text: string; answers?: readonly string[] }
  /** Optional: the host opens the wardrobe (Customizer.tsx); the chip and the full list then offer it. */
  onLook?(): void
  /** Optional: the host steps the language (src/lang/browser.ts cycleLanguage); the full list then offers it, named
   *  in the language it switches to, so a player who cannot read the current one can still find their own. */
  onLanguage?(): void
  /** Optional: how Sloane is set (08_Swarm/sloaneStore.ts): the pronouns beside their name and the manners of every line. */
  self?: SloaneSelf
  /** Optional: the host opens the wardrobe on Sloane's own tab; the full list then offers it. */
  onSelf?(): void
  /**
   * Optional: a line Sloane says unasked (the mentor's nudge, 09_Cognition/tutorial.ts): shown as the card when it is a
   * new one (its id changed) and no question or goal is open, then settled into the chip like a greeting. Its text may
   * change while it shows (the model's rewording arriving).
   */
  nudge?: Nudge | null
  /** Optional: the player opened the goal dialogue (the mentor counts it as talking to Sloane). */
  onGoal?(): void
  /** Optional: the player sent a goal in their own words (the first walk's voice stage counts it as talking to Sloane). */
  onGoalSent?(text: string): void
  /** Optional: Sloane's spoken voice (onboarding/speaker.ts): called with each line the card shows, as plain words. */
  onSay?(text: string): void
  /**
   * Optional: words the visitor said near the open microphone (the on-device recogniser's final transcript,
   * 04_Connect_Hardware/microphone.ts beside 08_Swarm/recruitment.ts), each with its own id; a recruitment request
   * never arrives here. An open question takes them as its answer and the open goal prompt as the goal; otherwise only
   * a line that names Sloane first ("Sloane, make it night") opens the goal dialogue with the rest (onboarding/heard.ts),
   * so the room's talk is never a goal. Each utterance is taken once.
   */
  heard?: { id: number; text: string } | null
  /**
   * Optional: Sloane's own words (onboarding/voice.ts sloaneVoice): a brief's sentence is put to it once and shown when
   * it arrives; the plan under it, the dispatch and what is spoken stay the planner's. Null: the planner's words.
   */
  reword?: Voice | null
  /**
   * Optional: Sloane in conversation (onboarding/voice.ts sloaneChat, over the page's mind): a goal that is talk
   * (intent.ts Brief.chat) gets the model's reply, streamed onto the card, and the field stays open for the next turn.
   * Null: no model can be asked, and talk gets the plain line saying so.
   */
  chat?: Chat | null
  /** Optional: opens the picker for a model file kept in this page (Menu › Model file), offered when no model answers. */
  onPickModel?(): void
  /** Optional: why this page cannot run a model file (the browser lacks a piece), said in place of the picker. */
  noPageModel?: string | null
  /**
   * Optional: why the model inside this app couldn't start, where the app runs one itself (09_Cognition/nativeMind.ts),
   * said in place of the site's and the browser's hints when no model answers, while that model is what answers; on a
   * computer still followed by the line about starting a model server. Null: the app runs none, or it can start.
   */
  appModel?: AppModelLine | null
  /**
   * Optional: the model this site serves beside the page (09_Cognition/siteModel.ts, built by App.tsx), offered when no
   * model answers: one tap downloads it, checks it, keeps it and asks the last turn again. The page may get it by itself
   * too (09_Cognition/siteAuto.ts): either way its one job (siteJob.ts) shows its progress and its Stop here, on the
   * conversation, on the card's other views and on the chip. Null: nothing to offer.
   */
  siteModel?: SiteModelHost | null
  /** Optional: the lanes of the team the host opened for the brief (08_Swarm/team.ts lines), shown under it as they run. */
  lanes?: readonly LaneLine[] | null
  /** Optional: the first walk's card is on screen (it stands on the right of a wide screen): the wide column keeps left of it. */
  beside?: boolean
  /** Optional: the text size's zoom (access.ts scale / 100), for the room the two cards need side by side. */
  zoom?: number
  /** Optional: told whether Sloane's card (not her chip) is on screen, so the first walk's card can step aside for it in a narrow window. */
  onOpen?(open: boolean): void
  /** Optional: the town preview (`?town=1`). The HUD's snapshot while "The city now" may be offered and shown, else
   *  null: with none the button is not drawn and the tiles are never up. Read once, at the tap. */
  city?: CitySource | null
}

export function Concierge({ visible, profile, onProfile, family, overlay = family === 'touch', driving, settleMs = SLOANE.settleMs, travelled, onIntent, goal, onLook, onLanguage, self = SELF_DEFAULT, onSelf, nudge = null, onGoal, onGoalSent, onSay, heard = null, reword = null, chat = null, onPickModel, noPageModel = null, appModel = null, siteModel = null, lanes = null, beside = false, zoom = 1, onOpen, city = null }: ConciergeProps) {
  useLang()
  const small = useSyncExternalStore(SMALL.subscribe, SMALL.matches, SMALL.server)
  const room = besideRoom(zoom)
  const roomy = useSyncExternalStore(room.subscribe, room.matches, room.server)
  const tall = roomTall(NOTICE_ROOM_REM, zoom)
  const noticeRoom = useSyncExternalStore(tall.subscribe, tall.matches, tall.server)
  const short = useSyncExternalStore(SHORT.subscribe, SHORT.matches, SHORT.server)
  const landscape = useSyncExternalStore(LANDSCAPE.subscribe, LANDSCAPE.matches, LANDSCAPE.server)
  const [view, setView] = useState<View>(() => (goal ? 'goal' : profile ? 'greet' : 'ask'))
  const [mood, setMood] = useState<Mood>(() => (profile ? 'back' : 'new'))
  /** The name given this session: the parent's `profile` may lag it by a render. */
  const [given, setGiven] = useState('')
  const [skipped, setSkipped] = useState(false)
  /** The one text field: the name, then a goal, then each answer. */
  const [draft, setDraft] = useState('')
  const [dialogue, setDialogue] = useState<Dialogue>(() => resume(goal))
  /** The brief's sentence in Sloane's own words, once the mind has answered for this brief (the brief itself names it:
   *  a later brief with the same sentence starts from the planner's words again, whatever the provider is by then). */
  const [worded, setWorded] = useState<{ brief: Brief; text: string } | null>(null)
  // One ask a brief: the planner's sentence shows (and is spoken) meanwhile, and a new brief or a card that goes ends the ask.
  useEffect(() => {
    const b = dialogue.brief
    // Talk is answered by the conversation below, never reworded.
    if (!reword || !b || b.chat) return
    const ctl = new AbortController()
    const root = b.root
    reword.say(root, ctl.signal).then((text) => { if (!ctl.signal.aborted && text && text !== root) setWorded({ brief: b, text }) }, () => {})
    return () => ctl.abort()
  }, [reword, dialogue.brief])
  /** The conversation: the reply on the card, the ask under way (a newer ask ends it) and the turns of the visit so far. */
  const [talk, setTalk] = useState<Talk | null>(null)
  const [asking, setAsking] = useState<{ id: number; turns: readonly ChatTurn[] } | null>(null)
  const turnsRef = useRef<readonly ChatTurn[]>([])
  /** Whether the last thing the visitor said here changed how Sloane talks: what "undo that" takes back. */
  const changedLast = useRef(false)
  const talkId = useRef(0)
  // One ask a turn: the words stream onto the card as they come; a newer turn ends it. A card that settles into the
  // chip lets the reply finish (it is kept for the next turn); nothing here ever times it out (voice.ts sloaneChat).
  useEffect(() => {
    if (!asking || !chat) return
    const id = asking.id
    const ctl = new AbortController()
    const put = (t: Partial<Talk>) => { if (!ctl.signal.aborted) setTalk((v) => (v?.id === id ? { ...v, ...t } : v)) }
    chat.reply(asking.turns, ctl.signal, (soFar) => put({ text: soFar }), (phase) => put({ phase: phase ?? '' })).then((r) => {
      if (ctl.signal.aborted) return
      if (r.kind === 'said') {
        // An answer that stands apart (voice.ts ChatResult) keeps neither turn: no later ask carries the person's words.
        turnsRef.current = r.apart ? turnsRef.current.slice(0, -1) : [...turnsRef.current, { who: 'sloane' as const, text: r.text }].slice(-TALK_KEPT)
        put({ state: 'said', text: r.text, why: '', phase: '' })
        return
      }
      // Words the screen refused are not kept as a turn: no later ask carries them.
      if (r.kind === 'refused' && turnsRef.current.at(-1)?.who === 'you') turnsRef.current = turnsRef.current.slice(0, -1)
      put({ state: r.kind, text: '', why: r.kind === 'none' || r.kind === 'failed' || r.kind === 'slow' ? r.why : '', phase: '' })
    }, (e: unknown) => put({ state: 'failed', text: '', why: e instanceof Error ? e.message : String(e), phase: '' }))
    return () => ctl.abort()
  }, [chat, asking])
  /** Puts the turns so far to Sloane (the last one the person's); with no conversation to ask, the plain line at once. */
  const askTurns = (turns: readonly ChatTurn[]) => {
    talkId.current += 1
    const id = talkId.current
    setTalk({ id, state: chat ? 'waiting' : 'none', text: '', why: '', phase: '' })
    setAsking(chat ? { id, turns } : null)
  }
  const talkOn = (text: string) => {
    turnsRef.current = [...turnsRef.current, { who: 'you' as const, text }].slice(-TALK_KEPT)
    changedLast.current = justChanged(turnsRef.current)
    askTurns(turnsRef.current)
  }
  /** A reply still on its way: the next turn waits for it or for Stop, so a second message never cuts short a model
   *  that is still loading for the first (a new ask would end that load and start it again). */
  const replying = talk?.state === 'waiting'
  /** The last reply the person has had on the card (shown and said); one that came while the card was away is unseen. */
  const [seenTalk, setSeenTalk] = useState(0)
  const unseen = talk !== null && talk.state !== 'waiting' && talk.id !== seenTalk
  /** The brief on the clipboard, or shown to copy by hand where the clipboard is out of reach. */
  const [copied, setCopied] = useState<'no' | 'yes' | 'shown'>('no')
  /** Bumped whenever a card opens or a question changes: restarts the settle timer and the focus effect. */
  const [epoch, setEpoch] = useState(0)
  const cardRef = useRef<HTMLElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  /** The next ask or goal card takes focus even on touch (the player tapped for it, so a keyboard may rise). */
  const focusNext = useRef(false)
  /** Back to the field after a button that goes away when pressed (Stop, Ask again): focus never falls to the page, where
   *  the next letter typed would be a step that puts the card away. */
  const refocus = () => {
    focusNext.current = true
    setEpoch((n) => n + 1)
  }
  /** The last turn again (after a model file was chosen, a server started, or a slow answer). */
  const askAgain = () => {
    if (turnsRef.current.at(-1)?.who === 'you') askTurns(turnsRef.current)
    refocus()
  }
  /** The person's Stop: the ask ends (a model loading in this page for it stops loading, as any stop of an answer does). */
  const stopTalk = () => {
    setAsking(null)
    setTalk((v) => (v && v.state === 'waiting' ? { ...v, state: 'stopped', text: '', why: '', phase: '' } : v))
    refocus()
  }
  /** The site's model on offer (siteModel.offer): undefined until the card first needs it, null where there is none. */
  const [site, setSite] = useState<SiteModelLine | null | undefined>(undefined)
  /** Getting it (siteJob.ts): the page's one job, started by the tap here or by the page itself, whoever reads it. */
  const job = useSyncExternalStore(siteModel?.job.subscribe ?? NO_SUBSCRIBE, siteModel?.job.state ?? NO_JOB, NO_JOB)
  /** How far it has come while it runs, or null. */
  const getting: SiteModelProgress | null = job?.phase === 'running' ? job : null
  /** Where it comes from, for the words: this site, or the app that carries it (copied, not downloaded). */
  const from: SiteModelFrom = siteModel?.from ?? 'site'
  /** Why the last try to get it ended short (a plain sentence), or ''. */
  const gotWhy = job?.phase === 'failed' ? job.why : ''
  /** The last tapped try that ended short whose reason the card has shown: one that came while the card was away keeps
   *  the conversation for it (a try the page started by itself says why in a toast, and never opens the card). */
  const [whySeenId, setWhySeenId] = useState(0)
  const whySeen = !(job?.phase === 'failed' && job.how === 'tap' && job.id !== whySeenId)
  /** The model has just arrived and the last turn is asked again: the wait says it is starting, not thinking. */
  const [starting, setStarting] = useState(false)
  /** Whether the card is on a conversation, read when a download ends minutes after the render that started it. */
  const onChat = useRef(false)
  useEffect(() => { onChat.current = dialogue.brief?.chat === true })
  const offering = talk?.state === 'none' && siteModel !== null && !noPageModel
  // Asked again at each conversation that ends with no model, and after each try to get it: whether the site serves it
  // (the host asks the manifest once a visit, again only after the site could not be reached) and whether this
  // browser keeps it now, so the button never says "kept" of a copy that has gone, nor hides an offer for good.
  const noneOf = talk?.id
  const fetchingSite = getting !== null
  useEffect(() => {
    if (!offering || fetchingSite || !siteModel) return
    let live = true
    siteModel.offer().then((o) => { if (live) setSite(o) }, () => { if (live) setSite(null) })
    return () => { live = false }
  }, [offering, fetchingSite, noneOf, siteModel])
  // Adjusted while rendering: the start is over once the answer to the turn asked again has come (or none could).
  if (starting && talk?.state !== 'waiting') setStarting(false)
  /** After a button that goes away (the offer, Stop) or a download that ends: back to the field, as refocus does, but
   *  never on touch, where no stray key can put the card away and an unasked on-screen keyboard would cover the bar. */
  const refocusKeys = () => {
    if (family !== 'touch') refocus()
  }
  /** When a download ends, minutes after the tap: back to the field only if focus is still on the card or has fallen
   *  to the page, never taken from a control elsewhere (the HUD, the first walk's card). */
  const refocusAtEnd = () => {
    const a = document.activeElement
    if (!a || a === document.body || cardRef.current?.contains(a)) refocusKeys()
  }
  /** The tap: the site's model downloaded, checked and kept (or, kept already, chosen); its end is met below. */
  const getSite = () => {
    if (!siteModel || getting) return
    refocusKeys()
    void siteModel.job.start('tap')
  }
  // How each job ended, met once, whoever started it: kept, so the offer says so and a conversation still on the card
  // is asked again (a goal typed since is the visitor's next thing, and an answer to an old turn would come where
  // nothing shows it); and back to the field after the visitor's own tap.
  const endMet = useRef(0)
  const meetEnd = useEffectEvent((end: SiteJobState) => {
    if (end.phase === 'done') {
      setSite((v) => (v ? { ...v, kept: true } : v))
      // Only a conversation that found no model is asked again: a reply on its way, one the visitor stopped or held,
      // or one already said stays as it is, whenever a download the page started by itself ends.
      if (onChat.current && talk?.state === 'none' && turnsRef.current.at(-1)?.who === 'you') {
        setStarting(true)
        askTurns(turnsRef.current)
      }
    }
    if (end.how === 'tap') refocusAtEnd()
  })
  useEffect(() => {
    if (!job || job.phase === 'running' || job.id === endMet.current) return
    endMet.current = job.id
    meetEnd(job)
  }, [job])
  /** Stop while it downloads: nothing is kept, and the offer is back. Once the file is handed to the copy it runs to
   *  its end (it is kept and chosen): a Stop still on screen for that frame does nothing (siteJob.ts stop). */
  const stopGetting = () => {
    if (siteModel?.job.stop('person')) refocusKeys()
  }
  // Previous props, for adjusting state while rendering (React's pattern for reacting to a prop change).
  const [seenProfile, setSeenProfile] = useState(profile)
  const [seenDriving, setSeenDriving] = useState(driving)
  const [seenNudge, setSeenNudge] = useState(0)

  const name = given || profile?.name || ''
  // The line as plain words, for Sloane's voice (onSay): said once per line shown, never for the chip or the full list.
  // A nudge is one line however it is reworded (the script's words are said; a model's rewording changes the card
  // only), and a card hidden and shown again (the console, H) is the same line, not a new one: only the chip or the
  // full list in between lets the same words be said again.
  // A reply is said once it is whole (never word by word as it streams).
  // Every line of Sloane's, shown or said, is in the manners set (sloaneSelf.ts); the same line in other manners is not a
  // new one. What the player said, and what a button offers them to say, is left as it is.
  const say = (words: string): string => inManners(words, self)
  const talking = view === 'goal' && dialogue.brief?.chat === true
  const words = talking ? (talk && talk.state !== 'waiting' ? talkLine(talk) : '') : spokenLine(view, mood, name, nudge, dialogue)
  const spoken = say(words)
  const spokenKey = view === 'nudge' && nudge ? `nudge:${nudge.id}` : words
  // Adjusted while rendering: a reply is seen once the card shows it.
  if (visible && talking && talk && talk.state !== 'waiting' && talk.id !== seenTalk) setSeenTalk(talk.id)
  // Adjusted while rendering: so is the reason a download ended short, once the card shows it.
  if (!whySeen && job && visible && talking && talk?.state === 'none' && gotWhy !== '' && getting === null) setWhySeenId(job.id)
  const sayRef = useRef(onSay)
  const saidRef = useRef('')
  useEffect(() => { sayRef.current = onSay }, [onSay])
  useEffect(() => {
    if (!spokenKey) { saidRef.current = ''; return }
    if (!visible || spokenKey === saidRef.current) return
    saidRef.current = spokenKey
    sayRef.current?.(spoken)
  }, [visible, spokenKey, spoken])
  const open = (v: View) => {
    setView(v)
    setEpoch((n) => n + 1)
  }
  const settle = () => setView('chip')
  const skip = () => {
    inputRef.current?.blur()
    setSkipped(true)
    setMood('skipped')
    open('greet')
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const clean = sanitizeName(draft)
    // Blur first: the game must receive keys the moment the card changes.
    inputRef.current?.blur()
    if (!clean) {
      if (name) settle() // an emptied rename changes nothing
      else skip()
      return
    }
    const p: Profile = { name: clean, seed: seedFromName(clean) }
    saveProfile(p)
    const renamed = name !== '' && name !== clean
    setGiven(clean)
    setMood(renamed ? 'renamed' : name ? 'back' : 'new')
    onProfile(p)
    open('greet')
  }
  const onInputKey = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return
    if (e.key === 'Escape') {
      e.preventDefault()
      cancelAsk()
    }
  }
  /** Skip on a first visit; on a rename, leave the name as it was. */
  const cancelAsk = () => {
    if (!name) return skip()
    inputRef.current?.blur()
    settle()
  }
  const askForName = () => {
    focusNext.current = true
    setDraft(name)
    open('ask')
  }

  // The goal dialogue. The engine lives in state as an opaque handle and is only ever advanced from an
  // event, after which a fresh Dialogue is set; renders read `step` and `brief`, never the engine.
  /** Runs the dialogue on: the next question, or — questions over — the brief, every immediate step not
   *  yet applied offered to the host first. */
  const advance = (whys: FiveWhys, applied: readonly Control[]) => {
    const step = whys.next()
    let done = applied
    if (!step) {
      const fresh = whys.brief().plan.filter((s) => s.immediate && !applied.includes(s.control) && onIntent?.(s) === true).map((s) => s.control)
      done = fresh.length ? [...applied, ...fresh] : applied
    }
    const brief = step ? null : whys.brief(done)
    // Talk while a reply is still on its way (however it got here: typed, heard, after Another goal) waits in the field,
    // but for a line about someone in trouble, which is answered at once.
    if (brief?.chat && replying && !asksCare(brief.goal)) {
      setDraft(brief.goal)
      return
    }
    setDialogue({ whys, step, brief, applied: done })
    setCopied('no')
    setDraft('')
    // Talk is the next turn of the conversation, and its field stays up for the turn after (on touch too).
    if (brief?.chat) {
      talkOn(brief.goal)
      focusNext.current = true
    } else {
      changedLast.current = false
      if (family === 'touch') inputRef.current?.blur() // on touch the chips are the way to answer: let the on-screen keyboard drop between questions
    }
    setEpoch((n) => n + 1)
  }
  /** `chatting`: a conversation is on the card, so words that map to nothing are its next turn (intent.ts FiveWhys).
   *  "Undo that" as the next thing said after a change to how Sloane talks is talk too, whatever the card shows. */
  const startGoal = (text: string, chatting = false) => {
    const goalText = text.trim()
    if (!goalText) return
    advance(new FiveWhys(goalText, { chatting: chatting || (changedLast.current && takesBack(goalText)) }), [])
    onGoalSent?.(goalText)
  }
  const reply = (text: string) => {
    // A reply still on its way: the words wait in the field (a heard line too), to go with Send once it lands.
    if (dialogue.brief?.chat && replying && !asksCare(text)) {
      setDraft((d) => (d.trim() ? d : text))
      return
    }
    const { whys, step } = dialogue
    // No question is open, or someone is in trouble and has the card to themselves: the line is a goal, or talk.
    if (!whys || !step || asksCare(text)) {
      startGoal(text, dialogue.brief?.chat === true)
      return
    }
    // A line about Sloane ("who are you", "be brief") is no answer to the question on the card: it is answered over
    // the question, which waits. Where the page has no answer of its own to it, it is talk.
    if (sloaneAsk(text, true) !== null || (changedLast.current && takesBack(text))) {
      const turns = [...turnsRef.current, { who: 'you' as const, text: text.trim() }]
      const own = chat?.own?.(turns) ?? null
      if (own === null) {
        startGoal(text)
        return
      }
      if (own.kind === 'said') {
        changedLast.current = justChanged(turns)
        turnsRef.current = [...turns, { who: 'sloane' as const, text: own.text }].slice(-TALK_KEPT)
      }
      setDialogue({ ...dialogue, aside: own.kind === 'said' ? own.text : REFUSED_ASIDE })
      setDraft('')
      setEpoch((n) => n + 1)
      return
    }
    whys.answer(text)
    advance(whys, dialogue.applied)
  }
  const submitGoal = (e: FormEvent) => {
    e.preventDefault()
    if (draft.trim()) reply(draft)
  }
  /** Esc: a question goes back to the goal (kept in the field); the goal prompt and the brief close. */
  const backOut = () => {
    if (dialogue.whys && dialogue.step) {
      setDraft(dialogue.whys.brief().goal)
      setDialogue(NO_GOAL)
      setEpoch((n) => n + 1)
      return
    }
    inputRef.current?.blur()
    settle()
  }
  const onGoalKey = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return
    if (e.key === 'Escape') {
      e.preventDefault()
      backOut()
    }
  }
  const openGoal = () => {
    focusNext.current = true
    // A conversation whose reply is still on its way, or came while the card was away, is opened again as it stands;
    // so is one whose model is still downloading (tapped there, or found no model while the page gets it), or whose
    // download ended short while the card was away.
    if (dialogue.brief?.chat && (replying || unseen || (getting !== null && (job?.how === 'tap' || talk?.state === 'none')) || (!whySeen && talk?.state === 'none'))) {
      open('goal')
      onGoal?.()
      return
    }
    setDraft('')
    setDialogue(NO_GOAL)
    setCopied('no')
    open('goal')
    onGoal?.()
  }
  // Words the visitor said (heard.ts decides what of them is Sloane's): an open question or goal prompt takes the line,
  // else a line that names Sloane first opens the goal dialogue with the rest. After the render, so the host's hooks
  // (onGoal) run outside it; each utterance once, by its id, and none while the card is hidden.
  const heardRef = useRef(0)
  const takeHeard = useEffectEvent((text: string) => {
    if (!visible) return
    const open = view === 'goal' && (!dialogue.brief || dialogue.brief.chat === true)
    const said = heardGoal(text, open)
    if (said === null) return
    if (open) reply(said)
    else if (dialogue.brief?.chat && replying && !asksCare(said)) {
      // "Sloane, …" from the chip while a reply is on its way: the conversation opens as it stands, the words in its field.
      openGoal()
      setDraft(said)
    } else {
      openGoal()
      startGoal(said)
    }
  })
  useEffect(() => {
    if (!heard || heard.id === heardRef.current) return
    heardRef.current = heard.id
    takeHeard(heard.text)
  }, [heard])
  const copyBrief = () => {
    const md = dialogue.brief?.markdown
    if (!md) return
    const clip = typeof navigator === 'undefined' ? undefined : navigator.clipboard
    if (!clip?.writeText) { setCopied('shown'); return }
    clip.writeText(md).then(() => setCopied('yes'), () => setCopied('shown'))
  }
  // "The city now" (the town preview): the figures are read once here, at the tap, and stand still while the tiles are
  // up. The field lets go of the keyboard first, so a phone's keyboard drops; her line is said through the same voice.
  const [shown, setShown] = useState<CityShow | null>(null)
  const showCity = () => {
    if (!city) return
    inputRef.current?.blur()
    const show = cityShow(cityFigures(city))
    setShown(show)
    open('show')
    onSay?.(show.line)
  }

  // A profile that arrives after mount (a host that loads it late) answers the first question: welcome back.
  if (profile !== seenProfile) {
    setSeenProfile(profile)
    if (profile && !seenProfile && !given && view === 'ask') {
      setMood('back')
      open('greet')
    }
  }
  // Getting into or out of a car is movement: the card steps aside.
  if (driving !== seenDriving) {
    setSeenDriving(driving)
    if (view !== 'chip') settle()
  }
  // The tiles clear, and stay cleared, when her layer is hidden or the host stops offering them.
  if (view === 'show' && (!visible || !city || !shown)) settle()
  // A new line from the mentor opens the card, unless the player is mid-question or mid-goal (it waits its turn: the
  // next line comes with its own id). A nudge is never shown twice, and one the host takes back (Sloane is set to speak
  // only when asked) puts the card away.
  if (nudge && nudge.id !== seenNudge) {
    setSeenNudge(nudge.id)
    if (view === 'chip' || view === 'greet' || view === 'help' || view === 'nudge') open('nudge')
  } else if (view === 'nudge' && !nudge) settle()

  // Greetings settle into the chip; so does the name question for a controller player, who may have no
  // keyboard — unless they have started typing (typing into the field leaves the family unchanged), or have the
  // on-screen keys open to type it (04_Connect_Hardware/ScreenKeys.tsx: the pad is theirs while they stand open).
  const keys = useSyncExternalStore(keysView.subscribe, keysView.get, keysView.get)
  const padAsk = view === 'ask' && isPadFamily(family) && draft === '' && keys.mode !== 'open'
  useEffect(() => {
    if (!visible || (view !== 'greet' && view !== 'nudge' && !padAsk)) return
    const id = window.setTimeout(() => setView('chip'), view === 'nudge' ? Math.max(settleMs, SLOANE.nudgeMs * (settleMs / SLOANE.settleMs)) : settleMs)
    return () => window.clearTimeout(id)
  }, [visible, view, padAsk, family, epoch, settleMs])

  // First movement puts the card away: walking keys (not typed into a field) or a touch outside the card
  // (the stick, the look drag, a car button). Mouse clicks and drags are looking, not moving. Esc dismisses
  // (in the goal dialogue, it backs out one step). Space on one of the card's own buttons (a chip reached
  // with Tab) presses it, as Enter does; it is not a step.
  const onWindowKey = useEffectEvent((e: KeyboardEvent) => {
    // The tiles clear on a walking key or Esc even where another listener has taken the key's default (input.ts does
    // for the arrows and Space once a press has left their box holding the focus).
    if ((e.defaultPrevented && view !== 'show') || e.isComposing || isEditable(e.target)) return
    if (e.key === 'Escape') {
      if (view === 'ask') cancelAsk()
      else if (view === 'goal') backOut()
      else settle()
    } else if (MOVE_KEYS.has(e.code)) {
      const pressing = e.code === 'Space' && e.target instanceof HTMLButtonElement && cardRef.current?.contains(e.target)
      if (!pressing) settle()
    }
  })
  const onWindowPointer = useEffectEvent((e: PointerEvent) => {
    // The tiles have their own rule for a press outside them (CityTiles.tsx: none in their first moment, then a
    // finger or a mouse).
    if (view === 'show') return
    // A press on the on-screen keys is typing in the card's field, not a step away from it.
    if (e.pointerType === 'mouse' || cardRef.current?.contains(e.target as Node) || insideKeys(e.target)) return
    settle()
  })
  // Ground covered since the card opened (or came back into view) is movement whatever the input. A
  // half-typed name, goal or answer is never thrown away.
  const typing = (view === 'ask' || view === 'goal') && draft !== ''
  const travelFrom = useRef(Number.NaN)
  useEffect(() => { travelFrom.current = Number.NaN }, [visible, view, epoch])
  useEffect(() => {
    if (!visible || view === 'chip' || typing || travelled === undefined || !Number.isFinite(travelled)) return
    if (Number.isNaN(travelFrom.current)) travelFrom.current = travelled
    else if (travelled - travelFrom.current >= SLOANE.settleMetres) setView('chip')
  }, [visible, view, typing, travelled])

  const listening = visible && view !== 'chip'
  useEffect(() => {
    if (!listening) return
    const onKey = (e: KeyboardEvent) => onWindowKey(e)
    const onPointer = (e: PointerEvent) => onWindowPointer(e)
    window.addEventListener('keydown', onKey)
    window.addEventListener('pointerdown', onPointer, true)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('pointerdown', onPointer, true)
    }
  }, [listening])

  // Zero-click: the name field is focused as soon as the question shows, so typing just works — and so
  // is the goal field for each question. Not on touch unless asked for (an unrequested on-screen keyboard
  // would cover the city), and never taken from another field (the terminal). Only when the question
  // opens: a later input-family change must not pull the keyboard back from the game.
  const focusField = useEffectEvent(() => {
    const requested = focusNext.current
    focusNext.current = false
    if (family === 'touch' && !requested) return
    const el = inputRef.current
    const active = document.activeElement
    if (!el || (active && active !== el && isEditable(active))) return
    el.focus({ preventScroll: true })
  })
  const fielded = view === 'ask' || (view === 'goal' && (dialogue.brief === null || dialogue.brief.chat === true))
  // A wide card's lines scroll in a box of their own (data-card-body), kept from one view to the next: each new view or
  // question starts at its top, so her line is never left scrolled away above the goals.
  const bodyRef = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    bodyRef.current?.scrollTo({ top: 0 })
  }, [view, dialogue.step, dialogue.brief, dialogue.aside])
  useEffect(() => {
    if (visible && fielded) focusField()
  }, [visible, fielded, epoch])
  // Whether the card is up (any view but the chip), for the first walk's card; back to closed when this goes.
  const opened = visible && view !== 'chip'
  useEffect(() => {
    if (!onOpen) return
    onOpen(opened)
    return () => onOpen(false)
  }, [opened, onOpen])

  const compact = small || overlay
  const layout = !compact ? 'wide' : short ? 'short' : 'tall'
  // The chip under the minimap publishes its foot as --chip-bottom, and upright on foot the HUD's toasts start below
  // it rather than pass under it; sideways during the first walk the walk's card stands under it (CHIP_TOP.walk). A
  // ref callback (a new one when the top changes), cleaned up when the chip goes.
  const sideways = layout === 'short' && overlay && landscape
  const chipTop = layout === 'wide' || sideways ? null : CHIP_TOP[layout === 'tall' && driving ? 'driving' : 'foot']
  const walkTop = sideways && beside && !driving ? CHIP_TOP.walk : null
  const footOf = chipTop ?? walkTop
  const chipRef = useCallback((el: HTMLElement | null) => {
    if (!el || !footOf) return
    const root = document.documentElement.style
    // Its head too (--chip-head): on a phone held upright the first walk's open card stands above the chip, over the
    // HUD's header, where the band under it is too short (onboarding/FirstWalk.tsx AT.touch), and never over it.
    const publish = () => {
      root.setProperty('--chip-bottom', `calc(${footOf} + ${Math.round(el.offsetHeight)}px)`)
      root.setProperty('--chip-head', footOf)
    }
    publish()
    const watch = typeof ResizeObserver === 'function' ? new ResizeObserver(publish) : null
    watch?.observe(el)
    return () => {
      watch?.disconnect()
      root.removeProperty('--chip-bottom')
      root.removeProperty('--chip-head')
    }
  }, [footOf])

  if (!visible) return null
  if (view === 'show' && shown) return <CityTiles show={shown} place={layout === 'wide' && beside && roomy ? 'beside' : layout} touch={overlay} mark={<SloaneMark size={28} speaking />} boxRef={cardRef} onClear={settle} />

  // The chip is a panel of the brand's glass and the card a card of it (brand/tokens.css: noir-glass, noir-glass-card),
  // the same at noon and at midnight. On them: the dimmest titanium the glass carries for what is said aside, a hairline
  // between parts, the brand's one curve on the way in, the pale ring on whatever takes the keyboard without a control
  // class of its own, and a download's bar as a crimson line on a clear track.
  const muted = 'text-noir-titanium-300'
  const rule = 'border-noir-divider'
  const enter = 'transition-[opacity,translate] duration-[250ms] ease-noir starting:translate-y-2 starting:opacity-0 motion-reduce:transition-none'
  const ring = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-noir-crimson-tint'
  const track = 'overflow-hidden rounded-full bg-noir-control'
  const fill = 'rounded-full bg-noir-crimson'

  if (view === 'chip') {
    const pending = !name && !skipped
    const at = layout === 'wide' ? CHIP_AT.wide : chipTop ? CHIP_AT.compact : CHIP_AT.shortTouch
    // The pill (data-concierge-pill) is tucked away, still mounted and still taking heard lines, while a conversation's
    // panel stands where no band is clear of it (TalkLayer.tsx sets data-chip-tucked on <html>; index.css hides it).
    // The pill rests with the quiet screen (data-fade, index.css; idleFade.ts group `guide`): its slide in keeps its
    // quarter second (--fade-move), its opacity is the quiet screen's to ease.
    const pill = `noir-glass pointer-events-auto absolute ${at} flex items-center rounded-full text-[12px] [--fade-move:250ms] ${enter}`
    // shortTouch's other measures read --chip-top, so the walk's top replaces that, not `top`.
    const style: CSSProperties | undefined = chipTop ? { top: chipTop } : walkTop ? ({ '--chip-top': walkTop } as CSSProperties) : undefined
    // While the site's model is got the chip carries a hairline of its progress along its foot, drawn over the pill so
    // the chip keeps its size (the touch buttons below it keep their room) and its buttons are never rebuilt; its line
    // and its Stop are on the card, a tap away.
    const bar = getting && (
      <span role="progressbar" aria-label={stripLine(getting)} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent(getting)}
        className={`pointer-events-none absolute inset-x-4 bottom-0 block h-0.5 ${track}`} data-site-bar={getting.step}>
        <span className={`block h-full ${fill}`} style={{ width: `${percent(getting)}%` }} />
      </span>
    )
    const ask = (
      <>
        <SloaneMark size={24} />
        <span className="font-semibold">{SLOANE.name}</span>{' '}
        <span className={`truncate ${muted}`}>{compact ? 'Your name?' : 'What should I call you?'}</span>
      </>
    )
    // The pill's parts are controls with no fill or edge of their own at rest (the pill is the one glass), lit under a
    // pointer, rounded with the pill's ends; their sizes are the chip's measured ones (CHIP_AT, CHIP_TOP). The focus ring
    // sits inside each part: the pill has no padding, so a ring outside would fall on the city.
    // In a chip narrower than its words (CHIP_AT.compact at a large text size) the goal button gives way first, all but
    // alone (1,000 times the others' share), down to her mark (1.875 rem: its padding and the 24 px mark); only then do
    // Controls and Look narrow, into their own padding before their words, which clip rather than run over a neighbour.
    const part = 'noir-control border-0 bg-transparent hover:bg-noir-control-hover active:bg-noir-control-press focus-visible:-outline-offset-3'
    const buttons = (
      <>
        <button type="button" onClick={openGoal} className={`${part} flex min-w-[1.875rem] shrink-[1000] items-center gap-2 rounded-l-full py-1 pr-2.5 pl-1`} data-concierge="chip">
          <SloaneMark size={24} />
          <span className="truncate font-semibold">Tell {SLOANE.name} a goal</span>
        </button>
        <button type="button" onClick={() => open('help')} className={`${part} min-w-0 overflow-hidden border-l py-1.5 pr-3.5 pl-2.5 last-of-type:rounded-r-full ${rule} ${muted} hover:text-noir-titanium-100 active:text-noir-titanium-100`} data-concierge="chip-controls">
          Controls
        </button>
        {onLook && (
          <button type="button" onClick={onLook} className={`${part} min-w-0 overflow-hidden border-l py-1.5 pr-3.5 pl-2.5 last-of-type:rounded-r-full ${rule} ${muted} hover:text-noir-titanium-100 active:text-noir-titanium-100`} data-concierge="chip-look">
            Look
          </button>
        )}
      </>
    )
    return (
      <div className="ui-zoom pointer-events-none absolute inset-0 z-30 font-noir-text antialiased select-none">
        {pending ? (
          <button ref={chipRef} type="button" onClick={askForName} className={`${pill} ${ring} gap-2 py-1 pr-3.5 pl-1`} style={style} data-concierge="chip" data-fade="guide" data-concierge-pill>
            {ask}
            {bar}
          </button>
        ) : (
          <div ref={chipRef} className={pill} style={style} role="group" aria-label={`${SLOANE.name}, your concierge`} data-fade="guide" data-concierge-pill>
            {buttons}
            {bar}
          </div>
        )}
      </div>
    )
  }

  const tips = view === 'greet' || view === 'help' ? controlHints(family, driving, view === 'help' ? 'all' : 'tips', pageHand()) : []
  const { step, brief } = dialogue
  const phase = view !== 'goal' ? null : brief ? (brief.chat ? 'chat' : 'brief') : step ? 'why' : 'goal'
  const line: ReactNode =
    view === 'ask' ? say(`Hi, I’m ${SLOANE.name}, your concierge. I’ll get you set up — what should I call you?`)
    : view === 'goal' && step && dialogue.aside ? <>{say(dialogue.aside)} <span className="mt-1.5 block" data-waiting-question>{say(step.question)}</span></>
    : view === 'goal' ? say(
      step ? step.question
      : brief ? (brief.chat ? talkLine(talk) : worded?.brief === brief ? worded.text : brief.root)
      : 'What would you like the city to do? The time of day, the crowds, the traffic, how it runs, where to go — say it plainly.',
    )
    : view === 'help' ? (name ? <>{say('Here’s everything you can do,')} <bdi>{name}</bdi>.</> : say('Here’s everything you can do.'))
    : view === 'nudge' ? say(nudge?.text ?? '')
    : mood === 'new' ? <>Great to meet you, <bdi className="font-semibold">{name}</bdi>{say('. Your avatar is ready — let’s get you moving.')}</>
    : mood === 'renamed' ? <>{say('Got it — I’ll call you')} <bdi className="font-semibold">{name}</bdi> from now on. Your avatar is ready.</>
    : mood === 'back' ? <>Welcome back, <bdi className="font-semibold">{name}</bdi>. Your avatar is ready whenever you are.</>
    : say('No problem — you can tell me later. Here’s how to get around.')
  const wide = layout === 'wide'
  const at = wide ? WIDE_CARD_AT : `absolute ${layout === 'tall' ? (overlay ? CARD_AT.tallTouch : CARD_AT.tall) : !overlay ? CARD_AT.shortRaised : driving ? CARD_AT.shortDriving : CARD_AT.short}`
  const tight = layout === 'short'
  // Desktop: up to three columns of at least 10 rem (fewer in a card narrowed by a large text size, where three ran each
  // keycap over its neighbour's words). Phones: the full list in two columns, the three tips as a wrapping row (short).
  const list = layout === 'wide' ? 'grid grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] gap-x-4 gap-y-2' : view === 'help' ? 'grid grid-cols-2 gap-x-4 gap-y-2' : 'flex flex-wrap gap-x-4 gap-y-2'
  // A phone in landscape has ~180 px under the centre line: there the ORC Notice waits in the full list
  // (one tap on the chip) instead of lifting the first cards into the centre of view. So it does in a wide window short
  // at the text size's zoom (NOTICE_ROOM_REM), closing the list's lines and scrolling with them.
  const noticeInList = wide && !noticeRoom
  const notice = (!tight && !noticeInList) || view === 'help'
  const orc = ORC_AFTER === undefined ? ORC_NOTICE : <>{ORC_BEFORE}<span className="whitespace-nowrap">{ORC_REGISTRATION}</span>{ORC_AFTER}</>
  const gap = tight ? 'mt-2' : 'mt-3'
  // On the card: a field is a well with the pale ring when it takes the keyboard; the one filled crimson button of the
  // view (Continue, Send, Copy brief, the model on offer) and the plain button beside it (Skip, Cancel, Back, Done), which
  // keeps its narrow sides on a phone, where the field needs the room, but is never narrower than a finger; a quick reply
  // is a pill of clear glass, a finger tall; a link is the bright crimson, as tall and as wide as a finger needs with its
  // words at its left.
  const field = `noir-field min-w-0 flex-1 px-3 py-2 ${compact ? 'text-[16px]' : 'text-[14px]'}`
  const primary = 'noir-button-primary px-3.5 py-2'
  const second = `noir-button min-w-[var(--noir-hit)] shrink-0 py-2 text-[12px] ${compact ? 'px-1' : 'px-3'}`
  const chip = 'noir-control min-h-[var(--noir-hit)] rounded-full px-3 py-1.5 text-[12px] font-medium'
  const link = `min-h-[var(--noir-hit)] min-w-[var(--noir-hit)] text-left text-[12px] font-medium text-noir-crimson-bright underline-offset-2 hover:underline ${ring}`
  const done = brief ? brief.plan.filter((s) => dialogue.applied.includes(s.control)) : []
  const later = brief ? brief.plan.filter((s) => !dialogue.applied.includes(s.control)) : []
  // Why the app's own model couldn't start, said only with no model answering and while that model is what answers.
  const app = talk?.state === 'none' && appModel !== null && appModel.blamed() ? appModel : null
  // One filled button a view: while the conversation offers a model (the site's, or a file to choose) the offer is it,
  // and Send stands beside it as a plain button.
  const offered = talk?.state === 'none' && !getting && (!!site || (!!onPickModel && !noPageModel))
  // Whether the conversation shows anything over its field (the wait, the ways to a model, a reason): the field keeps
  // the card's usual gap under her line where it does not.
  const chatTop = replying || talk?.state === 'none' || talk?.state === 'slow' || talk?.state === 'failed' || talk?.state === 'held' || talk?.state === 'stopped'

  // A speaker layout: Sloane's mark beside their name and line, everything they offer under the line.
  const card = (
    <aside
      ref={cardRef}
      aria-label={`${SLOANE.name}, your concierge`}
      data-concierge={view}
      data-phase={phase ?? undefined}
      className={`noir-glass-card pointer-events-auto ${at} rounded-noir-panel ${tight ? 'px-4 py-3' : 'px-5 py-4'} ${enter}`}
    >
      <div className={wide ? 'flex min-h-0 gap-3' : 'flex gap-3'}>
        <SloaneMark size={tight ? 28 : 32} speaking />
        <div className={wide ? 'flex min-w-0 flex-1 flex-col' : 'min-w-0 flex-1'}>
          <div className="flex shrink-0 items-start gap-2 leading-tight">
            {/* That Sloane is software is said beside their name and never cut short: where a narrow card at a large text
                size has no room for it there, it takes the lines under the name. The dot before the pronouns stands in
                the gap, which the clip cuts off at the head of a line, so it never has a line to itself. */}
            <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 pt-px [clip-path:inset(-1rem_-100vw_-1rem_0)]">
              <span className="text-[14px] font-semibold tracking-tight">{SLOANE.name}</span>{' '}
              <span className={`contents text-[11px] ${muted}`} data-concierge-is><span>Software concierge</span> <span className="relative whitespace-nowrap"><span className="absolute -left-[0.35rem]">·</span> {self.pronouns === 'any' ? 'any pronouns' : self.pronouns}</span></span>
            </div>
            {view !== 'ask' && (
              <button
                type="button"
                onClick={settle}
                aria-label="Close"
                className="noir-control relative -my-1 -mr-2 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[15px] leading-none after:absolute after:-inset-2 after:content-['']"
              >
                ×
              </button>
            )}
          </div>
          {/* On a wide screen her card is a column whose head (Close) and field never scroll away: only the lines between
              them give way and scroll (WIDE_CARD_AT), in a box that holds its own positioned words too (a keycap's
              spoken name), so none of them makes the whole card scroll. Elsewhere this wrapper is not a box at all. */}
          <div ref={bodyRef} className={wide ? 'relative -mx-1 -mb-1 min-h-0 overflow-y-auto overscroll-contain px-1 pb-1' : 'contents'} data-card-body>
            {city && phase === 'goal' && !driving && (
              <div className="mt-2">
                <button type="button" onClick={showCity} className={chip} data-city-now>{CITY_WORDS.button}</button>
              </div>
            )}
            {talking && brief && (
              <p className={`mt-1 truncate text-[12px] leading-snug ${muted}`} data-you>
                <span className="sr-only">You said: </span>“<bdi>{brief.goal}</bdi>”
              </p>
            )}
            <p aria-live="polite" aria-busy={talking && talk?.state === 'waiting'} className="mt-1 text-[14px] leading-snug">{line}</p>
            {talking && talk?.state === 'waiting' && !talk.text && talk.phase && (
              <p className={`mt-0.5 text-[11px] leading-snug ${muted}`} data-model-phase>{phaseLine(talk.phase)}</p>
            )}

            {view === 'goal' && !brief && (
              <div role="group" aria-label={step ? 'Quick replies' : 'Goals to try'} className={`${gap} flex flex-wrap gap-1.5`} data-chips={step ? 'answers' : 'goals'}>
                {(step ? step.options : STARTERS).map((o) => (
                  <button key={o} type="button" onClick={() => reply(o)} className={chip} data-chip={step ? 'answer' : 'goal'}>
                    {o}
                  </button>
                ))}
              </div>
            )}

            {view === 'goal' && brief?.chat && (
              <div className={chatTop ? gap : undefined} data-chat={talk?.state ?? 'none'}>
                {replying && (
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    {!talk.text && <span className={`text-[12px] leading-tight ${muted}`}>{starting ? 'Starting the model… the first answer takes longer' : 'Thinking…'}</span>}
                    <button type="button" onClick={stopTalk} className={link} data-action="stop">Stop</button>
                  </div>
                )}
                {talk?.state === 'none' && (
                  <div data-no-model>
                    {getting ? (
                      <div data-site-model={getting.step}>
                        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                          <span className={`text-[12px] leading-tight tabular-nums ${muted}`}>{gettingLine(getting, from)}</span>
                          {getting.step === 'download' && <button type="button" onClick={stopGetting} className={link} aria-label={`Stop getting ${SLOANE.name}’s model`} data-action="stop-model">Stop</button>}
                        </div>
                        <div
                          role="progressbar"
                          aria-label={getting.step === 'download' ? (from === 'site' ? 'Downloading the model' : `Copying the model from ${copiedFrom(from)}`) : 'Keeping the model in this page'}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-valuenow={percent(getting)}
                          className={`mt-1.5 h-1 ${track}`}
                        >
                          <div className={`h-full ${fill}`} style={{ width: `${percent(getting)}%` }} />
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                        {site && (
                          <button type="button" onClick={getSite} className={primary} data-action="site-model">
                            {site.kept ? 'Use the model kept here' : `Get the model · ${site.size}`}
                          </button>
                        )}
                        {onPickModel && !noPageModel && (
                          <button type="button" onClick={onPickModel} className={site ? link : primary} data-action="model-file">
                            Choose a model file
                          </button>
                        )}
                        <button type="button" onClick={askAgain} className={link} data-action="ask-again">Ask again</button>
                      </div>
                    )}
                    {gotWhy && !getting && <p role="status" className={`mt-1.5 text-[11px] leading-snug break-words ${muted}`} data-site-why>{gotWhy}</p>}
                    <p className={`mt-2 text-[12px] leading-snug ${muted}`}>
                      {app ? `${appHint(app.why)} ` : site ? siteHint(site, from) : onPickModel && !noPageModel ? `${SMALL_MODEL_HINT} ` : noPageModel ? `This browser can’t run a model inside the page (${noPageModel}). ` : ''}
                      {(!app || app.servers) && (<>
                        Or start Ollama, LM Studio or a llama.cpp server on this computer and ask again
                        {serverNote(typeof window === 'undefined' ? '' : window.location.origin)}.
                      </>)}
                    </p>
                    {talk.why && (
                      <details className={`mt-1 text-[11px] leading-snug ${muted}`}>
                        <summary className={`cursor-pointer leading-[var(--noir-hit)] ${ring}`}>Where I looked</summary>
                        <span className="break-words">{talk.why}</span>
                      </details>
                    )}
                  </div>
                )}
                {(talk?.state === 'slow' || talk?.state === 'failed' || talk?.state === 'held' || talk?.state === 'stopped') && (
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    {talk.state !== 'held' && <button type="button" onClick={askAgain} className={link} data-action="ask-again">Ask again</button>}
                    {talk.why && <span className={`min-w-0 text-[11px] leading-snug break-words ${muted}`}>{talk.why}</span>}
                  </div>
                )}
              </div>
            )}

            {view === 'goal' && brief && !brief.chat && (
              <div className={gap} data-brief>
                {done.length > 0 && <PlanList title="Done" steps={done} ticked />}
                {later.length > 0 && <PlanList title="Plan" steps={later} ticked={false} />}
                {brief.unmapped.length > 0 && (
                  <ul className={`${done.length + later.length ? 'mt-2' : ''} flex flex-col gap-1`} data-unmapped>
                    {brief.unmapped.map((u) => (
                      <li key={u} className={`text-[12px] leading-tight ${muted}`}>{say(u)}</li>
                    ))}
                  </ul>
                )}
                {lanes && lanes.length > 0 && brief.plan.some((s) => s.control === 'dispatch') && (
                  <ul className="mt-2 flex flex-col gap-0.5" data-team aria-label="The team at work">
                    {lanes.slice(0, TEAM_ROWS).map((l) => (
                      <li key={l.tag} className={`flex items-baseline gap-2 text-[12px] leading-tight ${muted}`} data-lane={l.state}>
                        <span className="shrink-0 font-noir-mono text-[11px]">{l.tag}</span>
                        <span className="min-w-0 truncate">{l.state === 'isolated' ? 'isolated by the gate' : l.reading ?? 'reading the city'}</span>
                      </li>
                    ))}
                    {lanes.length > TEAM_ROWS && <li className={`text-[12px] leading-tight ${muted}`}>and {lanes.length - TEAM_ROWS} more</li>}
                  </ul>
                )}
                <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
                  <button type="button" onClick={copyBrief} className={primary} data-action="copy">
                    {copied === 'yes' ? 'Copied' : 'Copy brief'}
                  </button>
                  {brief.plan.some((s) => s.control === 'controls') && (
                    <button type="button" onClick={() => open('help')} className={link} data-action="controls">Show the controls</button>
                  )}
                  <button type="button" onClick={openGoal} className={link} data-action="again">Another goal</button>
                </div>
                {copied === 'shown' && (
                  <textarea
                    readOnly
                    autoFocus
                    value={brief.markdown}
                    aria-label="The brief, to copy by hand"
                    onFocus={(e) => e.currentTarget.select()}
                    className="noir-field mt-2 h-28 w-full resize-none px-3 py-2 font-noir-mono text-[11px] leading-snug"
                  />
                )}
              </div>
            )}

            {tips.length > 0 && (
              <ul className={`${gap} ${list}`}>
                {tips.map((h) => (
                  <li key={h.action} className="flex min-w-0 items-center gap-2">
                    <GlyphKey glyph={h.glyph} kind={h.kind} />{' '}
                    <span className="min-w-0 leading-tight">{h.label}</span>
                  </li>
                ))}
              </ul>
            )}

            {view === 'greet' && (
              <button type="button" onClick={openGoal} className={`${gap} block ${link}`} data-action="goal">
                {say('or tell me what you’d like the city to do')}
              </button>
            )}

            {view === 'nudge' && (
              <div className={`${gap} flex flex-wrap gap-x-4 gap-y-1`}>
                <button type="button" onClick={settle} className={link} data-action="later">
                  Got it
                </button>
                <button type="button" onClick={openGoal} className={link} data-action="goal">
                  Tell {SLOANE.name} a goal
                </button>
              </div>
            )}

            {view === 'help' && (
              <div className={`${gap} flex flex-wrap gap-x-4 gap-y-1`}>
                <button type="button" onClick={openGoal} className={link} data-action="goal">
                  Tell {SLOANE.name} a goal
                </button>
                <button type="button" onClick={askForName} className={link}>
                  {name ? 'Change my name' : `Tell ${SLOANE.name} your name`}
                </button>
                {onLook && (
                  <button type="button" onClick={onLook} className={link} data-action="look">
                    Change my look
                  </button>
                )}
                {onSelf && (
                  <button type="button" onClick={onSelf} className={link} data-action="self">
                    Change how {SLOANE.name} talks
                  </button>
                )}
                {onLanguage && (
                  <button type="button" onClick={onLanguage} className={link} data-action="language">
                    <LanguageGlyph />{tr('menu.language', { name: languageName() })}
                  </button>
                )}
              </div>
            )}

            {notice && noticeInList && (
              <p className={`mt-3.5 border-t pt-2.5 text-[11px] leading-snug ${rule} ${muted}`} data-notice="orc">
                {orc}
              </p>
            )}
          </div>

          {view === 'ask' && (
            <form onSubmit={submit} className={`${gap} flex shrink-0 items-center gap-2`}>
              <input
                ref={inputRef}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={onInputKey}
                maxLength={NAME_MAX}
                placeholder="Your name"
                aria-label="Your name"
                autoComplete="nickname"
                autoCapitalize="words"
                autoCorrect="off"
                spellCheck={false}
                enterKeyHint="done"
                dir="auto"
                className={field}
              />
              <button type="submit" className={`${primary} shrink-0`}>
                Continue{family === 'keyboard' && <span aria-hidden className="ml-1.5 font-normal">↵</span>}
              </button>
              <button type="button" onClick={cancelAsk} className={second}>
                {name ? 'Cancel' : 'Skip'}
              </button>
            </form>
          )}

          {view === 'goal' && !brief && (
            <form onSubmit={submitGoal} className="mt-2 flex shrink-0 items-center gap-2">
              <input
                ref={inputRef}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={onGoalKey}
                maxLength={GOAL_MAX}
                placeholder={step ? 'Or say it your own way' : compact ? 'Make it night…' : 'Make it night, or take me to the harbour'}
                aria-label={step ? 'Your answer' : 'Your goal'}
                autoComplete="off"
                autoCapitalize="sentences"
                spellCheck={false}
                enterKeyHint="send"
                dir="auto"
                className={field}
              />
              <button type="submit" className={`${primary} shrink-0`}>
                Continue{family === 'keyboard' && <span aria-hidden className="ml-1.5 font-normal">↵</span>}
              </button>
              <button type="button" onClick={backOut} className={second}>
                {step ? 'Back' : 'Cancel'}
              </button>
            </form>
          )}

          {view === 'goal' && brief?.chat && (
            <form onSubmit={submitGoal} className={`${chatTop ? 'mt-2' : gap} flex shrink-0 items-center gap-2`}>
              <input
                ref={inputRef}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={onGoalKey}
                maxLength={GOAL_MAX}
                placeholder={compact ? 'Say something…' : 'Say something, or ask for a change'}
                aria-label="Your words to Sloane"
                autoComplete="off"
                autoCapitalize="sentences"
                spellCheck={false}
                enterKeyHint="send"
                dir="auto"
                className={field}
              />
              {/* A disabled Send stops Enter too: it is live again the moment the words are ones that wait for nothing. */}
              <button type="submit" disabled={replying && !asksCare(draft)} className={`${offered ? 'noir-button px-3.5 py-2' : primary} shrink-0`}>
                Send{family === 'keyboard' && <span aria-hidden className="ml-1.5 font-normal">↵</span>}
              </button>
              <button type="button" onClick={backOut} className={second}>
                Done
              </button>
            </form>
          )}
        </div>
      </div>

      {getting && !(talking && talk?.state === 'none') && (
        <div className={`${tight ? 'mt-2 pt-2' : 'mt-3 pt-2.5'} flex shrink-0 items-center gap-3 border-t ${rule}`} data-site-strip={getting.step}>
          <span className={`min-w-0 shrink-0 text-[12px] leading-tight tabular-nums ${muted}`}>{gettingLine(getting, from)}</span>
          <span role="progressbar" aria-label={getting.step === 'download' ? (from === 'site' ? `Downloading ${SLOANE.name}’s model` : `Copying ${SLOANE.name}’s model from ${copiedFrom(from)}`) : `Keeping ${SLOANE.name}’s model in this page`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent(getting)}
            className={`block h-1 min-w-8 flex-1 ${track}`}>
            <span className={`block h-full ${fill}`} style={{ width: `${percent(getting)}%` }} />
          </span>
          {getting.step === 'download' && <button type="button" onClick={stopGetting} className={link} aria-label={`Stop getting ${SLOANE.name}’s model`} data-action="stop-model">Stop</button>}
        </div>
      )}

      {notice && !noticeInList && (
        <p className={`${tight ? 'mt-2 pt-2' : 'mt-3.5 pt-2.5'} ${wide ? 'min-h-[calc(2.75em_+_11px)] shrink-[1000] overflow-y-auto overscroll-contain' : ''} border-t text-[11px] leading-snug ${rule} ${muted}`} data-notice="orc">
          {orc}
        </p>
      )}
    </aside>
  )
  return (
    <div className="ui-zoom pointer-events-none absolute inset-0 z-30 font-noir-text text-[13px] antialiased">
      {/* Keyed: the chip's pill, a div in the same place, must never be this column reused, or it slides in from the
          column's translate (half its width off the left edge) as the card closes. */}
      {wide ? <div key="column" className={beside && roomy ? WIDE_BESIDE : WIDE_COLUMN}>{card}<div aria-hidden className={WIDE_SPACER} /></div> : card}
    </div>
  )
}

/** The brief's steps as the card shows them: ticked once the host has applied them, otherwise the plan.
 *  Labels only — the module paths stay in the copyable brief. */
function PlanList({ title, steps, ticked }: { title: string; steps: readonly PlanStep[]; ticked: boolean }) {
  // Each step is a well on the card. One done wears its tick in the palette's go, in a ring of it; one to come, an open
  // ring. No fill, so the tick still reads where high contrast turns every word on the glass white.
  const mark = ticked ? 'border border-noir-go text-noir-go' : 'border border-noir-titanium-300'
  return (
    <div className="mt-2 first:mt-0" data-plan={ticked ? 'done' : 'later'}>
      <div className="text-[11px] font-semibold tracking-wider text-noir-titanium-300 uppercase">{title}</div>
      <ul className="mt-1 flex flex-col gap-1">
        {steps.map((s) => (
          <li key={s.control} className="flex items-start gap-2 rounded-noir-control bg-noir-control px-2 py-1.5 leading-tight" data-step={s.control}>
            <span aria-hidden className={`mt-px inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${mark}`}>
              {ticked ? '✓' : ''}
            </span>
            <span className="sr-only">{ticked ? 'Done: ' : 'To do: '}</span>
            <span className="min-w-0">{s.label}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Beside the local-server hint: a page not served from this computer is answered by Ollama only once its origin is allowed. */
/** No site's model: nothing to subscribe to, and no job (useSyncExternalStore's stand-ins, the same functions every render). */
const NO_SUBSCRIBE = (): (() => void) => () => undefined
const NO_JOB = (): SiteJobState | null => null

/** The strip's short line, where the conversation does not show the full one: the chip and the card's other views. */
function stripLine(p: SiteModelProgress): string {
  return p.step === 'download' ? `${CONCIERGE_NAME}’s model · ${percent(p)}%` : `Keeping ${CONCIERGE_NAME}’s model · ${percent(p)}%`
}

/** How far getting the site's model has come, as a whole percent. */
function percent(p: SiteModelProgress): number {
  return p.total > 0 ? Math.min(100, Math.max(0, Math.floor((p.done / p.total) * 100))) : 0
}

/** Where a model that is copied rather than downloaded comes from, in words: the app beside it, or the launcher. */
function copiedFrom(from: SiteModelFrom): string {
  return from === 'launcher' ? 'the launcher' : 'the app'
}

/**
 * The line over the bar while the site's model is got: megabytes while it downloads (kilobytes for a file under one
 * megabyte, so a small one never reads "0 of 0 MB"), a percent while it is kept. The app's model and the launcher's
 * are copied, not downloaded: they are on this machine already.
 */
function gettingLine(p: SiteModelProgress, from: SiteModelFrom = 'site'): string {
  if (p.step === 'keep') return `Keeping it in this page · ${percent(p)}%`
  const verb = from === 'site' ? 'Downloading' : `Copying from ${copiedFrom(from)}`
  if (p.total <= 0) return `${verb}…`
  const [unit, name] = p.total >= 1024 ** 2 ? [1024 ** 2, 'MB'] : [1024, 'KB']
  return `${verb} · ${Math.floor(p.done / unit)} of ${Math.round(p.total / unit)} ${name}`
}

/** The hint under the site's model (or the app's, or the launcher's): what it is, where it comes from, and where it stays. */
function siteHint(site: SiteModelLine, from: SiteModelFrom = 'site'): string {
  if (site.kept) return `${site.title} is kept in this ${from === 'app' ? 'page' : 'browser'} already. `
  if (from === 'app') return `${site.title}, ${site.size}: it came with this app, and is checked against the copy the app was built for and kept in this page (Apache-2.0). `
  if (from === 'launcher') return `${site.title}, ${site.size}: it came with this package and is served by its launcher on this machine, checked against the copy this page was built for, and kept in this browser (Apache-2.0). `
  return `${site.title}, ${site.size}: downloaded once from this site, checked against the copy this page was built for, and kept in this browser (Apache-2.0). `
}

/** The hint where the app's own model could not start: its reason, never the model's name (nativeMind.ts takes it out). */
function appHint(why: string): string {
  return `The model inside this app couldn’t start: ${why.replace(/[.\s]+$/, '')}.`
}

function serverNote(origin: string): string {
  if (!/^https?:/.test(origin) || LOOPBACK_PAGE.test(origin)) return ''
  return ` (Ollama answers this page only with ${origin} in OLLAMA_ORIGINS)`
}

/** The card's line in plain words (the JSX above, without its markup), or '' for a view with nothing to say aloud. */
function spokenLine(view: View, mood: Mood, name: string, nudge: Nudge | null, dialogue: Pick<Dialogue, 'step' | 'brief' | 'aside'>): string {
  switch (view) {
    case 'ask': return `Hi, I’m ${SLOANE.name}, your concierge. I’ll get you set up. What should I call you?`
    case 'goal': return dialogue.step ? (dialogue.aside ? `${dialogue.aside} ${dialogue.step.question}` : dialogue.step.question) : dialogue.brief ? dialogue.brief.root : 'What would you like the city to do? Say it plainly.'
    case 'nudge': return nudge?.text ?? ''
    case 'greet':
      return mood === 'new' ? `Great to meet you, ${name}. Your avatar is ready. Let’s get you moving.`
        : mood === 'renamed' ? `Got it. I’ll call you ${name} from now on. Your avatar is ready.`
        : mood === 'back' ? `Welcome back, ${name}. Your avatar is ready whenever you are.`
        : 'No problem. You can tell me later. Here’s how to get around.'
    default: return ''
  }
}

/** Sloane's mark: an ink disc with their initial in titanium and a titanium hairline round it (crimson while they are talking). */
function SloaneMark({ size, speaking = false }: { size: number; speaking?: boolean }) {
  return (
    <span
      aria-hidden
      className={`inline-flex shrink-0 items-center justify-center rounded-full bg-noir-ink font-semibold tracking-tight text-noir-titanium-100 ring-1 ${speaking ? 'ring-noir-crimson' : 'ring-noir-titanium-300'}`}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.44) }}
    >
      S
    </span>
  )
}
