// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the arithmetic of a wearer's ease in the experimental headset mode, kept apart from
 * the engine so that every line of it runs in a Node test. Four things live here: the settings a wearer may choose
 * (each from a short fixed list, kept between visits); the centre, which says where the head rig must stand so that
 * the wearer's head is over the body and faces the body's way (a recentre is one capture of it); the dip through black
 * that hides a view jump, held to the flash rule (see XR_FADE); and the break reminder's clock. Pure: it imports
 * nothing, reads no browser global, and is handed every clock and every store.
 *
 * Nothing here has been run on a physical headset. Where a comment names a study, the number is that study's as the
 * research brief for this mode recorded it; where it says "proposal", nobody has measured it.
 *
 * Privacy: a setting is a choice from a fixed list and may be stored. A head pose, a centre and a height are
 * measurements of a person: they pass through these functions as plain numbers and are never stored or sent from
 * here (saveComfort writes the nine listed choices and nothing else it is handed).
 * What breaks if it is removed? The head rig, the stick mapper and the wearer's menu have no settings to read, a
 * wearer who has stepped away from the middle of their room sits beside the driver's seat instead of on it, every
 * seat change jumps the view with nothing to hide it, and nothing holds a fade to the flash rule.
 */

// ---------------------------------------------------------------------------------------------------------------------
// The settings

/**
 * How the wearer plays: on their feet, or sitting down (a chair, a wheelchair, a bed); 'auto' lets the head rig tell
 * the two apart by how high the head is whenever it captures the centre (head.ts HEADSET_BODY.seatedBelow).
 */
export type XrPosture = 'auto' | 'standing' | 'seated'
/**
 * How much the controllers may pulse. Declared here as the literal union, and again in 04_Connect_Hardware/xrHaptics.ts,
 * on purpose: the hardware stage must not import from this stage, and two identical unions are one type to the checker.
 */
export type XrVibration = 'off' | 'alerts' | 'full'

/** A wearer's choices. Every field is one value from its list in XR_COMFORT_CHOICES; nothing here is measured. */
export interface XrComfort {
  /** Standing keeps the wearer's own eye height where the headset reports a floor; seated takes the body's; auto picks. */
  posture: XrPosture
  /** One snap turn, degrees. */
  snapDeg: 15 | 22.5 | 30 | 45
  /** Speed on foot with the stick pushed, m/s. */
  walk: 1 | 1.4 | 2
  /** Speed on foot with the run latched, m/s. */
  run: 2.8 | 5.2
  /** Dip to black on seat changes, recentres and at session start. */
  fade: boolean
  /** Dip to black on each snap turn. */
  snapFade: boolean
  /** Ease kerbs and steps instead of jumping the view. */
  ride: boolean
  /** How much the controllers may pulse. */
  vibration: XrVibration
  /** Minutes between break reminders; 0 = no reminder. */
  breakMin: 0 | 20 | 30 | 45
}

/**
 * What a new wearer gets, and why each value.
 *
 * - posture 'auto': a wearer on their feet keeps their own eye height, and one in a chair is given the body's. No study
 *   says that the second is right: it is done because the city's people stand, and somebody who sits would look up at
 *   all of them, and because the platform holder's guidance says not to take the device's height above the floor as a
 *   seated player's height. It has a price. People judge distances by the eye height their own body has, standing or
 *   sitting: with the virtual eye 50 cm below it a distance judged 4.04 m was judged 5.23 m, about 29% longer, 50 cm
 *   above it about 22% shorter, and for people who sat, 50 cm above, about 19% shorter (Leyrer et al. 2015, five
 *   experiments, n from 19 to 54). So a seated wearer who is lifted may judge distances short, and 'standing' in the
 *   menu gives them their own height back. The brief would rather ask than guess; this guesses, and one row of the menu
 *   settles it. In the one comparison read, sitting or standing made no difference to sickness and standing raised
 *   presence (Clifton and Palmisano 2020, n = 25).
 * - snapDeg 30: turning in snaps scored 29.8 against 48.1 for smooth turning on the Simulator Sickness Questionnaire
 *   (Farmani and Teather 2020, n = 28 between subjects, p = .026). That study snapped by 22.5 degrees, each snap under
 *   a fade, and dropped 30 and 45 in piloting as disorienting; the platform holder's guidance offers 30, 45 or 90. 30
 *   is what the city already did (04_Connect_Hardware/xrInput.ts XR_TURN.step), so it stays the default, and the
 *   study's 22.5 is on the list.
 * - walk 1.4 and run 2.8 m/s: in a headset city nausea rose with speed from 3 to 10 m/s and levelled off above that
 *   (So, Lo and Ho 2001, n = 96, 30 minutes; the slowest speed tried was 3.3 m/s, so it says nothing of 1.4 against
 *   2.0), and the platform holder's guidance gives walking as about 1.4 m/s and running as about 2.8.
 *   The realm's own speeds stay 2.0 and 5.2 (simProtocol.ts WALK and RUN: its cap is shared with the network's
 *   authoritative mirror), which is why footScale scales the stick and nothing here touches the realm.
 * - fade true: taking a seat brings a standing wearer's eye from their own height (say 1.7 m) down to between 1.02 and
 *   1.43 m in one frame, and into the car. The brief's proposal is to hide each such jump behind black for about a
 *   quarter of a second; the platform holder's guidance says "a quick fade-out" and gives no number, and no trial of
 *   it was read.
 * - snapFade false: a dip on every snap is a brightness change of the whole view. The platform holder's guidance
 *   suggests it and the study above had it; the legal memo for this mode warns against it (a full-field flash). So it
 *   is a choice, off until chosen, and XR_FADE limits how often it can happen.
 * - ride true: the platform holder's guidance is to keep the eye's height steady and to avoid vertical motion the
 *   wearer did not start. No controlled headset study of it was read.
 * - vibration 'full': a controller pulse on contact, added to the sight of it, raised rated presence (Gibbs et al.
 *   2022, n = 23, partial eta squared .38).
 * - breakMin 30: nausea was significant after 10 minutes and still rising at 30 (So, Lo and Ho 2001), and across 46
 *   experiments a mean 15.6% of participants dropped out from sickness (Saredakis et al. 2020). The 30 is the legal
 *   memo's (its requirement B6); the brief proposed 20. Neither is a figure a study fixes.
 */
export const XR_COMFORT_DEFAULTS: Readonly<XrComfort> = Object.freeze({
  posture: 'auto', snapDeg: 30, walk: 1.4, run: 2.8, fade: true, snapFade: false, ride: true, vibration: 'full', breakMin: 30,
})

/** Where the settings are kept between visits (a key of the page's own storage; the value is the nine choices as JSON). */
export const XR_COMFORT_KEY = 'civic-simulation:headset:v1'

/** The fields in the order the wearer's menu lists them. */
export const XR_COMFORT_FIELDS: readonly (keyof XrComfort)[] = Object.freeze<(keyof XrComfort)[]>([
  'posture', 'snapDeg', 'walk', 'run', 'fade', 'snapFade', 'ride', 'vibration', 'breakMin',
])

const list = <T>(...values: T[]): readonly T[] => Object.freeze(values)

/**
 * Every value each field may hold, in the order a press steps through them (nextComfort). Units are the fields':
 * snapDeg in degrees, walk and run in m/s, breakMin in minutes. A value that is not here is never kept, shown or used.
 */
export const XR_COMFORT_CHOICES: { readonly [K in keyof XrComfort]: readonly XrComfort[K][] } = Object.freeze({
  posture: list<XrPosture>('auto', 'standing', 'seated'),
  snapDeg: list<XrComfort['snapDeg']>(15, 22.5, 30, 45),
  walk: list<XrComfort['walk']>(1, 1.4, 2),
  run: list<XrComfort['run']>(2.8, 5.2),
  fade: list(true, false),
  snapFade: list(true, false),
  ride: list(true, false),
  vibration: list<XrVibration>('off', 'alerts', 'full'),
  breakMin: list<XrComfort['breakMin']>(0, 20, 30, 45),
})

/** The stored text is about 130 characters; anything much longer was not written here and is not parsed. */
const STORED_MAX_CHARS = 512

/** `value` if it is one of the field's choices (compared strictly, so '30' is not 30), else the field's default. */
function pick<K extends keyof XrComfort>(field: K, value: unknown): XrComfort[K] {
  const choices: readonly XrComfort[K][] = XR_COMFORT_CHOICES[field]
  const at = (choices as readonly unknown[]).indexOf(value)
  // The list's own member is returned, never the stranger's value (so a -0 comes back as the list's 0).
  return at < 0 ? XR_COMFORT_DEFAULTS[field] : choices[at]
}

function put<K extends keyof XrComfort>(into: XrComfort, field: K, value: unknown): void {
  into[field] = pick(field, value)
}

/**
 * Settings out of anything at all: every field is checked against its list and falls back to its default by itself.
 * Only the value's OWN properties are read, so nothing inherited counts, and a getter or a proxy that throws costs
 * only its own field. The answer is always a fresh plain record of exactly the nine fields: extra keys are dropped
 * here, which is also what keeps a measurement from ever riding along into storage.
 */
export function parseComfort(value: unknown): XrComfort {
  const out: XrComfort = { ...XR_COMFORT_DEFAULTS }
  try {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return out
  } catch {
    return out // a revoked proxy throws when asked whether it is an array
  }
  for (const field of XR_COMFORT_FIELDS) {
    try {
      if (Object.hasOwn(value, field)) put(out, field, (value as Record<string, unknown>)[field])
    } catch {
      // The default stands for this field; the others are still read.
    }
  }
  return out
}

/** The settings kept in `store`, or the defaults where there is no store, nothing kept, or anything odd. Never throws. */
export function loadComfort(store: { getItem(k: string): string | null } | null): XrComfort {
  try {
    const raw: unknown = store ? store.getItem(XR_COMFORT_KEY) : null
    if (typeof raw !== 'string' || raw.length === 0 || raw.length > STORED_MAX_CHARS) return parseComfort(null)
    return parseComfort(JSON.parse(raw))
  } catch {
    return parseComfort(null) // storage refused (a private window), or the text was not JSON
  }
}

/**
 * Keeps the settings in `store`. Never throws (no store, storage full or refused). What is written is
 * parseComfort(c): the nine choices and nothing else, whatever `c` carries.
 */
export function saveComfort(store: { setItem(k: string, v: string): void } | null, c: XrComfort): void {
  try {
    if (store) store.setItem(XR_COMFORT_KEY, JSON.stringify(parseComfort(c)))
  } catch {
    // The choice still holds for this visit; it is only not remembered.
  }
}

function step<K extends keyof XrComfort>(c: XrComfort, field: K): void {
  const choices: readonly XrComfort[K][] = XR_COMFORT_CHOICES[field]
  c[field] = choices[(choices.indexOf(c[field]) + 1) % choices.length]
}

/**
 * The settings with `field` moved to its next choice, wrapping to the first after the last: one press of a menu row.
 * A new record; `c` is not changed. A field name that is not one of the nine changes nothing.
 */
export function nextComfort(c: XrComfort, field: keyof XrComfort): XrComfort {
  const out = parseComfort(c)
  if (XR_COMFORT_FIELDS.includes(field)) step(out, field)
  return out
}

/** Each row's name on the wearer's menu. Plain English on purpose: see comfortText. */
const LABELS: Readonly<Record<keyof XrComfort, string>> = Object.freeze({
  posture: 'Posture',
  snapDeg: 'Snap turn',
  walk: 'Walking speed',
  run: 'Running speed',
  fade: 'Fade on view jumps',
  snapFade: 'Fade on snap turns',
  ride: 'Smooth kerbs and steps',
  vibration: 'Vibration',
  breakMin: 'Break reminder',
})
const POSTURE_WORDS: Readonly<Record<XrPosture, string>> = Object.freeze({ auto: 'Automatic', standing: 'Standing', seated: 'Seated' })
const WALK_WORDS: Readonly<Record<XrComfort['walk'], string>> = Object.freeze({ 1: 'Slow, 1.0 m/s', 1.4: 'Normal, 1.4 m/s', 2: 'Brisk, 2.0 m/s' })
const RUN_WORDS: Readonly<Record<XrComfort['run'], string>> = Object.freeze({ 2.8: 'Steady, 2.8 m/s', 5.2: 'Fast, 5.2 m/s' })
const VIBRATION_WORDS: Readonly<Record<XrVibration, string>> = Object.freeze({ off: 'Off', alerts: 'Alerts only', full: 'Full' })

/**
 * One menu row for a field: its name and its present value in words ('Snap turn', '30 degrees'). English literals,
 * as the HUD's words are; plain ASCII, so the row can be drawn with any font. A value that is not on the field's list
 * reads as the default, which is also what every other function here would use for it.
 */
export function comfortText(field: keyof XrComfort, c: XrComfort): { label: string; value: string } {
  const from: Partial<Record<keyof XrComfort, unknown>> = c ?? XR_COMFORT_DEFAULTS
  const label = LABELS[field] ?? ''
  switch (field) {
    case 'posture': return { label, value: POSTURE_WORDS[pick('posture', from.posture)] }
    case 'snapDeg': return { label, value: `${pick('snapDeg', from.snapDeg)} degrees` }
    case 'walk': return { label, value: WALK_WORDS[pick('walk', from.walk)] }
    case 'run': return { label, value: RUN_WORDS[pick('run', from.run)] }
    case 'fade':
    case 'snapFade':
    case 'ride': return { label, value: pick(field, from[field]) ? 'On' : 'Off' }
    case 'vibration': return { label, value: VIBRATION_WORDS[pick('vibration', from.vibration)] }
    case 'breakMin': {
      const minutes = pick('breakMin', from.breakMin)
      return { label, value: minutes === 0 ? 'Off' : `${minutes} minutes` }
    }
    default: return { label: '', value: '' }
  }
}

/**
 * What to multiply the walking stick by so that a full push moves the body at the wearer's chosen speed: the chosen
 * speed (walk, or run when `running`) over the realm's own speed for that gait (`walkCap`, `runCap`, m/s:
 * simProtocol.ts WALK and RUN). Always in (0, 1], so the headset can slow the body and can never make it faster than
 * the realm allows:
 *
 * - a chosen speed at or above the cap gives 1 (walk 2 against the realm's 2.0, or any cap below the choice);
 * - a cap that is zero, negative or not a finite number gives 1: there is nothing to scale against, and a division
 *   by it must not put NaN or Infinity on the stick;
 * - a speed in `c` that is not on its list counts as the default.
 *
 * The speed is meant to be fixed, not eased: steady visual motion gave less sickness than motion that kept changing
 * (Bonato et al. 2008), and the platform holder's guidance asks for fixed speeds with instant switching.
 */
export function footScale(c: XrComfort, running: boolean, walkCap: number, runCap: number): number {
  const from: Partial<Record<keyof XrComfort, unknown>> = c ?? XR_COMFORT_DEFAULTS
  const chosen = running ? pick('run', from.run) : pick('walk', from.walk)
  const cap = running ? runCap : walkCap
  if (!(cap > 0) || !Number.isFinite(cap)) return 1
  const scale = chosen / cap
  return scale < 1 ? scale : 1
}

// ---------------------------------------------------------------------------------------------------------------------
// The centre

/**
 * The head in the headset's own space (the rig's local space): metres, yaw in radians about +y in three's
 * convention, where 0 faces -z and a positive yaw turns to the left. A measurement: never stored, never sent.
 */
export interface XrLocalHead { x: number; y: number; z: number; yaw: number }

/**
 * What a recentre captured: the point of the headset's space that stands on the body (x, y, z, metres) and the facing
 * in that space that is the body's (yaw, radians). Kept for the session in memory only: it is derived from the head's
 * pose, so it is never stored and never sent.
 */
export interface XrCentre { x: number; y: number; z: number; yaw: number }

/** No centre captured: rigFor then places the rig exactly as the city did before there was one (on the base, turned the body's way). */
export const XR_NO_CENTRE: Readonly<XrCentre> = Object.freeze({ x: 0, y: 0, z: 0, yaw: 0 })

/**
 * How far the head may wander from the centre before a recentre is due, m, measured on the floor plane. A proposal,
 * not a measured figure. What it sits beside in the code: the wearer's own figure is folded away only while the eye
 * is within 0.8 m of that figure's head (03_Spawn_Agents/crowd.ts OWN_BODY.radius), and the body survey for this mode
 * works out that a wearer 0.6 m to the left of the driver's seat is outside the sedan.
 */
export const XR_STRAY_M = 0.75

/**
 * A capture of the centre from where the head is now.
 *
 * - The centre's place on the floor plane is the head's, so the body is under the head from now on.
 * - `eye` is the height the eyes should come to, m above the rig's floor (the base handed to rigFor), or null to
 *   keep the wearer's own height (the centre's y is then 0 and the headset's height is used as it comes). null is for
 *   a space with a floor only: one without starts the head at about 0, which would put the eyes at the feet.
 * - `facing` true also takes the head's yaw, so the way the wearer faces now becomes the body's way (a seat faces
 *   the windscreen); false keeps the yaw of `was`, so the view does not turn.
 *
 * A broken number holds the old value: a head place, height or yaw that is not finite leaves that part of `was` as
 * it stands (the same rule the head rig has for a broken pose). A new record; `was` is not changed.
 */
export function centreFrom(head: XrLocalHead, eye: number | null, facing: boolean, was: XrCentre = XR_NO_CENTRE): XrCentre {
  const placed = Number.isFinite(head.x) && Number.isFinite(head.z)
  const y = eye === null ? 0 : Number.isFinite(eye) && Number.isFinite(head.y) ? head.y - eye : was.y
  return {
    x: placed ? head.x : was.x,
    y,
    z: placed ? head.z : was.z,
    yaw: facing && Number.isFinite(head.yaw) ? head.yaw : was.yaw,
  }
}

/**
 * Where the rig stands and how it is turned so that the centre stands on (baseX, baseY, baseZ) turned `bodyYaw`:
 * rig = T(base) * Ry(bodyYaw - centre.yaw) * T(-centre), written into `out` as a position and a yaw for
 * rig.rotation.set(0, yaw, 0, 'YXZ'). So a head at the centre is over the base whatever the body's yaw (a snap turn
 * pivots about the wearer, not about the middle of their room), its height is base.y + head.y - centre.y, and a head
 * facing centre.yaw faces bodyYaw in the world. The yaw is not wrapped (the body's is not either).
 *
 * Allocation free: called every frame, with the same `out` each time, which is what a broken number falls back on
 * instead of blanking the view. A yaw that is not finite leaves the rig turned as `out` has it and still over the
 * body, which walks on (the head rig always held the two apart). A place that is not finite leaves all of `out` as it
 * was: the turn too, because the rig turned without its place would swing the head off the body.
 */
export function rigFor(baseX: number, baseY: number, baseZ: number, bodyYaw: number, centre: XrCentre, out: { x: number; y: number; z: number; yaw: number }): typeof out {
  const turn = bodyYaw - centre.yaw
  const yaw = Number.isFinite(turn) ? turn : out.yaw
  const c = Math.cos(yaw), s = Math.sin(yaw)
  // Ry(yaw) takes (x, z) to (x cos + z sin, z cos - x sin): the centre, turned, is taken off the base.
  const x = baseX - (centre.x * c + centre.z * s)
  const y = baseY - centre.y
  const z = baseZ - (centre.z * c - centre.x * s)
  if (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z)) {
    out.x = x; out.y = y; out.z = z; out.yaw = yaw
  }
  return out
}

/**
 * Inside this many degrees of straight up or straight down the head's forward has almost no flat part left, and a
 * yaw read from it is noise: at the edge of the cone the flat part is sin(12 degrees) = 0.21 of the forward, so a
 * wobble of one degree in the pose already reads as nearly five degrees of yaw, and it grows without bound inside.
 */
export const XR_FLAT_YAW_CONE_DEG = 12
const FLAT_MIN = Math.sin((XR_FLAT_YAW_CONE_DEG * Math.PI) / 180)

/**
 * The head's yaw, radians in [-pi, pi], from its orientation quaternion: the direction of the forward (-z turned by
 * the quaternion) laid flat on the floor plane, so roll never enters and pitch only shortens it. `fallback` is
 * returned instead when the forward is within XR_FLAT_YAW_CONE_DEG of vertical, or the quaternion is zero or not
 * finite; hand in the last good yaw so that a wearer looking at the sky or at their feet keeps their heading. (The
 * Euler yaw the rig read before swings there, and "forward" on the stick swung with it.) The quaternion need not be
 * of unit length.
 */
export function flatYaw(qx: number, qy: number, qz: number, qw: number, fallback: number): number {
  const n2 = qx * qx + qy * qy + qz * qz + qw * qw
  if (!(n2 > 0) || !Number.isFinite(n2)) return fallback
  // The forward is (-a, ., -b) / n2: a and b are the x and z parts of the quaternion's own +z axis, times n2.
  const a = 2 * (qx * qz + qw * qy)
  const b = qw * qw + qz * qz - qx * qx - qy * qy
  const min = FLAT_MIN * n2
  if (!(a * a + b * b >= min * min)) return fallback
  return Math.atan2(a, b)
}

/**
 * The head is more than `limit` m from the centre, measured on the floor plane (height does not count): time to
 * recentre under a dip. `limit` defaults to XR_STRAY_M; one that is not a positive finite number counts as the
 * default. A head or a centre that is not finite has not strayed: a broken pose must not start a recentre.
 */
export function strayed(head: XrLocalHead, centre: XrCentre, limit: number = XR_STRAY_M): boolean {
  const reach = limit > 0 && Number.isFinite(limit) ? limit : XR_STRAY_M
  const dx = head.x - centre.x, dz = head.z - centre.z
  const d2 = dx * dx + dz * dz
  return Number.isFinite(d2) && d2 > reach * reach
}

// ---------------------------------------------------------------------------------------------------------------------
// The fade and the break reminder

/**
 * The dip through black that hides a view jump: its times, all ms, and the flash rule it is held to.
 *
 * The rule (the legal memo's C1, from WCAG 2.3.1 and 2.3.2): in the headset nothing may flash more than three times
 * in any one second, where a flash is a pair of opposing changes in relative luminance of a tenth or more, and no
 * small-area exemption applies because the picture fills the wearer's view. One dip is exactly one such pair over
 * the whole view (to black, and back). So a darkening may begin only MORE than `minGapMs` after the last one began,
 * which leaves at most `perSecond` (1) of them in any one second and two of the three for whatever else in the scene
 * changes. Two is what the city needs: its amber beacon flashes twice a second by itself (counted from the shader's own
 * curve, fleetView.ts beaconPulse), so with dips as close together as this gap allows its patch of the view flashes
 * three times in the worst second, and with dips half a second apart, as this mode was first designed, it would be
 * four. What it costs: of two view jumps within a second, the second shows. The view is never tinted: black only (the
 * memo's C2 forbids any flashing in a saturated red).
 *
 * - `holdMs` 120, `inMs` 250: an ordinary dip stays black for 120 ms and eases clear over a quarter of a second. The
 *   quarter second is the research brief's proposal; the 120 ms is this file's, long enough for several frames to be
 *   drawn black around the frame that moves the view. Neither has been tried on a headset.
 * - `startHoldMs` 250, `startInMs` 500: the first frames of a session are its worst (pipelines for the two-eye
 *   picture are made then, and the very first frame came out black in a browser probe against a faked session, never
 *   on a headset), and the rendering study's suggestion is a fade from black over the first half second. Proposals
 *   too.
 * - `minGapMs` 1000 and `perSecond` 1 say the same thing twice, for the reader and for the test.
 * - `maxMs` 1000: no black lasts longer than this from when it began, however often it is lengthened, and no ease to
 *   clear does either. A wearer cannot look away from a black view, so there has to be an end to it that does not
 *   depend on the caller. A proposal: four times the longest black asked for above.
 */
export const XR_FADE: Readonly<{ holdMs: number; inMs: number; startHoldMs: number; startInMs: number; minGapMs: number; perSecond: number; maxMs: number }> = Object.freeze({
  holdMs: 120, inMs: 250, startHoldMs: 250, startInMs: 500, minGapMs: 1000, perSecond: 1, maxMs: 1000,
})

/** At or above this level (0 = clear, 1 = black) the view counts as black: at most a thousandth of the picture shows. */
export const XR_FADE_BLACK = 0.999

/**
 * A stamp up to this much older than the newest one seen is a late stamp, ms; an older one is a clock that was set
 * back. Longer than a frame's work should ever take, and short enough to be waited out in the dark. The flash rule does
 * not lean on it (XrFade.dip): a wrong guess here only makes one black shorter or longer than it was asked for.
 */
const LATE_MS = 1000

/** A time asked for, ms: the usual one instead of a negative or broken number, and never more than XR_FADE.maxMs. */
const span = (ms: number, usual: number): number => (ms >= 0 && Number.isFinite(ms) ? Math.min(ms, XR_FADE.maxMs) : usual)

/**
 * One dip at a time: black at once, held, then eased clear along a smoothstep. The level rises only in dip(), and then
 * straight to black; otherwise it only falls, whatever the clock does. Use one XrFade for the whole view: two would
 * each allow themselves a dip a second.
 *
 * The wearer is never left in the dark, as long as the clock goes forward and tick() is called. A black ends
 * XR_FADE.maxMs after it began, however long it was asked for and however often it was lengthened, and the ease is no
 * longer than that again. A caller that lengthened it that far (by asking on every frame of some state, say) then gets
 * no other until it has let minGapMs go by without asking, so the view comes back and stays. Even so, call dip() once,
 * on the event that moves the view and in the frame that moves it, so that this frame is drawn black.
 *
 * The clock is the caller's, ms: use ONE clock for dip() and tick(). Its stamps may still come out of order, because
 * the engine reads one clock in two ways: a frame's own time is older than what performance.now() says inside that
 * frame. So:
 *
 * - a stamp up to LATE_MS older than the newest one is late, and no time has passed;
 * - a stamp older than that is a clock that was set back: the dip goes on from there, neither backwards nor waiting
 *   for the old time to come round again;
 * - a long step forward (a page that slept) finishes the dip;
 * - a time that is not a finite number ends the dip and shows the view, because a view left black with no way back is
 *   worse than a jump that shows.
 */
export class XrFade {
  /** 0 = clear, 1 = black: what to draw over the view. Written by dip() and tick() only. */
  level = 0
  /** The newest stamp seen, ms: the fade's "now", which the three marks below are read against. */
  private now = Number.NEGATIVE_INFINITY
  /** When the last darkening began: the flash rule counts from here. */
  private darkAt = Number.NEGATIVE_INFINITY
  /** The same moment as it was stamped, which no clock set back moves. */
  private darkStamp = Number.NEGATIVE_INFINITY
  /** When its black ends and the ease to clear begins. */
  private clearAt = Number.NEGATIVE_INFINITY
  /** When a dip was last asked for, given or not. */
  private askedAt = Number.NEGATIVE_INFINITY
  /** The length of the ease to clear, ms. */
  private inMs = 0

  /**
   * Black now, held `holdMs`, then eased clear over `inMs` (each defaults to XR_FADE's; a negative or non-finite one
   * counts as the default, and neither is ever longer than XR_FADE.maxMs). True when the view is black as this
   * returns, so the caller may move the view in this same frame. Three cases:
   *
   * - clear, or easing clear, and more than XR_FADE.minGapMs since the last darkening began: a new dip, true;
   * - already black: the black is lengthened to cover this request too (it ends no sooner than it would have, no later
   *   than maxMs after it began, and the ease is the longer of the two), true. No new flash: the view was dark and
   *   stays dark;
   * - otherwise it is refused: false, and the view is as it was. That is the flash rule, or a black already lengthened
   *   to maxMs by a caller that has not stopped asking since. The caller moves the view unhidden, which is what
   *   happened before there was a fade.
   */
  dip(nowMs: number, holdMs: number = XR_FADE.holdMs, inMs: number = XR_FADE.inMs): boolean {
    if (!this.advance(nowMs)) return false
    const hold = span(holdMs, XR_FADE.holdMs), ease = span(inMs, XR_FADE.inMs), given = this.given
    this.askedAt = this.now
    if (!given) return false
    if (this.black) {
      this.clearAt = Math.max(this.clearAt, Math.min(this.now + hold, this.darkAt + XR_FADE.maxMs))
      this.inMs = Math.max(this.inMs, ease)
      this.level = 1
      return true
    }
    this.darkAt = this.now
    this.darkStamp = this.now
    this.clearAt = this.now + hold
    this.inMs = ease
    this.level = 1
    return true
  }

  /** Whether a dip asked for at `nowMs` would be given, and so hide a move of the view. */
  ready(nowMs: number): boolean {
    return this.advance(nowMs) && this.given
  }

  /** The three cases of dip, as of the newest stamp. */
  private get given(): boolean {
    if (this.black) return true
    // The gap must have passed twice over: in the time seen to go by, which a clock set back does not run up, and from
    // stamp to stamp, which stamps that go back and forth do not (their way forward is seen again each time).
    if (!(this.now - this.darkAt > XR_FADE.minGapMs && Math.abs(this.now - this.darkStamp) > XR_FADE.minGapMs)) return false
    const stillAsking = this.now - this.askedAt <= XR_FADE.minGapMs
    return !(stillAsking && this.clearAt - this.darkAt >= XR_FADE.maxMs)
  }

  /** The level to draw at `nowMs`: 1 while held, then 1 - smoothstep down to 0, then 0 until the next dip. */
  tick(nowMs: number): number {
    if (!this.advance(nowMs)) {
      this.clearAt = Number.NEGATIVE_INFINITY
      this.level = 0
    }
    return this.level
  }

  /** The view is black (level >= XR_FADE_BLACK): the moment to move it. */
  get black(): boolean {
    return this.level >= XR_FADE_BLACK
  }

  /** Brings `now` to `nowMs` and the level with it; false, with nothing touched, when that is not a finite number. */
  private advance(nowMs: number): boolean {
    if (!Number.isFinite(nowMs)) return false
    const back = this.now - nowMs
    if (back > LATE_MS) {
      // The clock was set back: every mark goes with it, so no time has passed and none is owed.
      this.darkAt -= back
      this.clearAt -= back
      this.askedAt -= back
    }
    if (back < 0 || back > LATE_MS) this.now = nowMs
    if (this.now >= this.clearAt) {
      const u = this.inMs > 0 ? Math.min((this.now - this.clearAt) / this.inMs, 1) : 1
      // Never upward here, not even by the last bit of a rounding.
      this.level = Math.min(this.level, 1 - u * u * (3 - 2 * u))
    }
    return true
  }
}

const MS_PER_MINUTE = 60_000

/**
 * The break reminder is due: `breakMin` minutes (XrComfort.breakMin; 0 or less = never) of the session have passed
 * since it was last shown. `sessionMs` is the time in this session so far and `lastShownMs` the session time at which
 * the reminder last came up in it, both ms. The caller stamps `lastShownMs` when it shows the reminder, decides how
 * long it stays up, and sets the stamp back to 0 when a session begins: a stamp of minute 30 left over from the last
 * session would silence this one's first reminder until minute 60, and nothing here can tell the two apart. Only a
 * stamp that cannot be one (zero, negative, not finite, or later than `sessionMs`) counts as "not shown yet", and the
 * count then runs from the session's start.
 */
export function breakDue(sessionMs: number, lastShownMs: number, breakMin: number): boolean {
  if (!Number.isFinite(sessionMs) || !(breakMin > 0) || !Number.isFinite(breakMin)) return false
  const since = lastShownMs > 0 && lastShownMs <= sessionMs ? lastShownMs : 0
  return sessionMs - since >= breakMin * MS_PER_MINUTE
}
