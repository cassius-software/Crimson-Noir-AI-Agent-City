// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It holds the words of the health and safety notice a person reads before every headset
 * session, the short form drawn inside the headset, and the statement of what the mode reads: the words and nothing
 * else. A warning has to name each hazard by itself (seizures, sickness, falls in a room nobody sees, loud sound,
 * breaks, children, that the mode is untried, and how to stop), and it has to reach whoever wears the headset, who may
 * not be the person who pressed Start; hence a page card and a short form, both of them every time. The words come
 * from the legal research done for this mode and for the whole city (2026-12-26 and 27); the record below says how.
 * That research is not legal advice and no lawyer has reviewed any of these words.
 * Why it is English only, here and not in src/lang: the translations in the catalogs are previews no fluent person has
 * checked, and a warning that says the wrong thing is worse than one in the wrong language. So the notice is shown in
 * English until a fluent person has checked a translation of it (headsetNotice.test.ts fails if these lines turn up
 * in a catalog).
 * Record of the text. Any change of wording takes a new HEADSET_NOTICE_VERSION and a new line here, so it can be said
 * of any build what it warned of.
 * Version 1, 2026-12-27. The title, the eight paragraphs and the buttons: as the mode's own research proposed, with
 * five things the city-wide research asks for added: stop when sight or awareness changes, falls and collisions by
 * name, the floor clear and the headset's boundary on, sitting down to drive, and loud sound (the World Health
 * Organization's and the International Telecommunication Union's 2025 standard on listening in video games, which is
 * voluntary, asks a game for a message about it). `reads`: the proposal had the
 * movements used "to draw the view" and no more, which the code does not bear out (the head also steers the walk and
 * points, and the hands walk and turn the body while no hand is drawn at all); the same research asks for what is read
 * and why, so the sentence names all three uses. `room` and the short form: written for this mode, from both.
 * The first paragraph may go only when someone has run the mode on a physical headset and written down what was done
 * and seen; it is then replaced by what was actually tried, never by a claim, and the short form's first line with it.
 * What may never be added: that the mode is ready, comfortable or safe, any frame rate, any claim of conformance to a
 * standard or a law, any maker's or product's name.
 * Pure: strings, and one choice between two of them.
 * What breaks if it is removed? The mode has no warning to show, and without one no session may be asked for.
 */

/**
 * Which text this build shows: a positive whole number, raised with every change of wording, and written on the card
 * itself (HeadsetNotice.tsx) so that a test or a report can name it. Nobody's agreement is remembered: the notice
 * comes up before every session, because the person who puts the headset on next may not be the one who read it last.
 */
export const HEADSET_NOTICE_VERSION = 1

/** The sentence that is true only of a headset that hides the room, and the one a see-through session takes for it. */
const ROOM_UNSEEN = 'You will not see the room, so you could trip, fall or hit something.'
const ROOM_SEEN = 'You could still trip, fall or hit something.'

/**
 * The notice as the page card shows it: `title`, the `paragraphs` in order, the two buttons (`start` asks for the
 * session inside its own press, `later` is its equal and leaves; no box ticked beforehand, no timer), and one tap
 * away `readsTitle` over `reads`, with `room` after it wherever a wearer may join a shared room.
 * `reads` is a promise about the code: every use of the movements is one of the three it names (the sound, the captions
 * and whoever looks back at the wearer go with the view), and nothing of the head's or the hands' pose is stored or
 * sent, nor anything worked out from it but the one thing `room` names. A recording counts as storing: under a headset
 * the camera's place is the wearer's own eye, height and lean and all, and a body that walks after the wearer's own
 * steps traces them, so while one runs the file gets the body's place and the body stands where the sticks left it
 * (engine.ts bodyOnRecord).
 * `room` is true only while a wearer's body sends a shared room exactly what a flat screen's does, at the same rate: as
 * read from the code on 2026-12-26 (engine.ts netMoveOf) the body's place, the body's own heading and not the head's,
 * and the velocity it walks with, which follows the head as it follows the view on a flat screen; at the wheel, the
 * car's. That velocity is the one thing worked out from where a wearer looks that goes further than the page, to a room
 * and into a recording's rows (the place, frame by frame), so the sentence names it. If the headset ever sends more, it
 * is false and must change with a new version.
 */
export const HEADSET_NOTICE: Readonly<{
  title: string
  paragraphs: readonly string[]
  start: string
  later: string
  readsTitle: string
  reads: string
  room: string
}> = Object.freeze({
  title: 'Before you put the headset on',
  paragraphs: Object.freeze([
    'This headset mode is experimental and has not been tested on a real headset. It may fail or feel uncomfortable.',
    'Flashing lights and patterns can cause seizures, even in people who have never had one. If you have epilepsy or have had a seizure, ask a doctor first. Stop at once if your sight or awareness changes.',
    'Moving in a headset can cause nausea, dizziness, headache or sore eyes. Stop as soon as you feel unwell. Do not drive a real car until you feel normal.',
    `${ROOM_UNSEEN} Clear the floor around you and keep your headset's boundary on, or sit down. Sit down to drive in the city.`,
    'Loud sound can harm your hearing. Set the volume low before you put the headset or headphones on.',
    'Take a break every 30 minutes.',
    "Not for children under 13, or under your headset's own age limit.",
    'To stop, take the headset off.',
  ]),
  start: 'I understand. Start',
  later: 'Not now',
  readsTitle: 'What the headset mode reads',
  reads: 'Your head and hand movements are used only on this device, to draw the view, to move you and to point. They are not saved or sent.',
  room: "In a shared room your character's place, facing and walk are sent, as they are from a flat screen. A walk by stick or pinch goes the way you look, so there, and in a recording you make, it shows the way you faced.",
})

/**
 * The short form, drawn in the world at the start of every session and whenever the wearer asks for it: at most four
 * lines of at most 48 characters, the room the plate that draws it was asked to give (xrPlate.ts); the test holds
 * these lines to it. It is for the wearer who did not read the page: it repeats the page's notice and does not stand
 * in for it (the age limit is named only on the page, and the break comes with its own line when it is due). The first
 * line says both halves of what must be said wherever the mode is named, that it is experimental and that no real
 * headset has run it: a wearer who saw no page has only this line to learn it from. The second is the gravest hazard.
 */
export const HEADSET_NOTICE_SHORT: readonly string[] = Object.freeze([
  'Experimental. Not tested on a real headset.',
  'Flashing lights can cause seizures.',
  'Feel unwell? Stop and take the headset off.',
  'Sit down, or keep the space around you clear.',
])

const SEE_THROUGH: readonly string[] = Object.freeze(HEADSET_NOTICE.paragraphs.map((p) => p.replace(ROOM_UNSEEN, ROOM_SEEN)))

/**
 * The notice's paragraphs for a session of this environment blend mode (an XRSession's `environmentBlendMode`). For a
 * see-through session, 'alpha-blend' or 'additive', one sentence changes: that the room is not seen, which would be
 * untrue there, goes, and what could happen in it stays. Everything else, 'opaque', an empty string or a word this file
 * has never heard of, gets the full text: where it is not known whether the room shows, the stronger warning is the
 * one to give. The same two frozen lists are handed out every time.
 * Hand in a see-through mode only when the room really shows. The city paints its own sky and ground over the whole
 * view in every mode (read from the code, never seen in a headset), so a wearer of an 'alpha-blend' session may see
 * no room at all, and before a session starts there is no blend mode to read: in both cases pass 'opaque'.
 */
export function noticeParagraphs(blend: string): readonly string[] {
  return blend === 'alpha-blend' || blend === 'additive' ? SEE_THROUGH : HEADSET_NOTICE.paragraphs
}
