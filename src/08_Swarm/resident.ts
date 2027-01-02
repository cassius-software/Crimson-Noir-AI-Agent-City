// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the one source of what the screen calls a person of the crowd while the town
 * preview is on (the link switch `?town=1`, 07_Execute_Actions/townPreview.ts): a name that stays, and a short line of
 * what they are doing now. It has four parts.
 * - The name. Two original lists of 64 one-word parts, a given one and a family one, make 4,096 pairs. A fixed
 *   whole-number formula (residentSlot) turns the crowd row into one pair: it is a one-to-one map of 0 to 4,095, so
 *   rows 1 to 4,095 each have a name of their own, the same on every visit and every device, and nothing is stored.
 *   From row 4,096 on the names come round again (the row number stays the true identity). The formula stirs the row's
 *   low bits, so a person's body (the row modulo four, 03_Spawn_Agents/look.ts) says nothing about their name.
 * - The right-now phrase. One plain phrase of at most NOW_MAX letters for each activity code the crowd writes
 *   (03_Spawn_Agents/skills.ts ACTIVITY), and a short name for each kind of indoor workplace
 *   (01_Initialize_World/interiors.ts WORKPLACE_KINDS), made only of words from the room's own name.
 * - The second line (nowLine): the person's skill, then the phrase, then the room for someone at work, held to
 *   NOW_LINE_MAX letters by leaving out the skill first and the room next.
 * - What is shown (shownAs): with the switch off, exactly the words of today (talkLines.ts TalkWho label, line and
 *   name). With it on, a passer-by and someone called over show their name; a hired agent keeps the roster name and
 *   line the player gave them, and someone called over keeps today's line under their name.
 * The record that says who a person is (TalkWho) is not changed: captions, a hired agent's voice, a model's prompt and
 * the console go on using the number form. Pure: no DOM, no engine, no clock, no randomness, and nothing here throws.
 * What breaks if it is removed? With the town preview on, the label, the Talk chip and the conversation panel have
 * no name to show and no line of what the person is doing; with it off nothing changes.
 */
import type { WorkplaceKind } from '../01_Initialize_World/interiors.ts'
import { ACTIVITY } from '../03_Spawn_Agents/skills.ts'
import type { TalkWho } from './talkLines.ts'

/**
 * The given parts: 64 given names in everyday use, from many languages, each one used for any gender somewhere it is
 * at home, so none is tied to a body (the same list serves every figure). Three to seven plain letters.
 */
export const RESIDENT_GIVEN: readonly string[] = Object.freeze([
  'Kiran', 'Casey', 'Yuki', 'Zawadi', 'Deniz', 'Quinn', 'Jamie', 'Wei',
  'Camille', 'Dayo', 'Hikaru', 'Simran', 'Rory', 'Thando', 'Minh', 'Sasha',
  'Jiwon', 'Lior', 'Andrea', 'Makoto', 'Tenzin', 'Hayden', 'Amal', 'Kelechi',
  'Nasim', 'Jyoti', 'Peyton', 'Derya', 'Haneul', 'Lilian', 'Lesedi', 'Kaoru',
  'Roshan', 'Finley', 'Phuong', 'Noam', 'Kalani', 'Ikram', 'Skyler', 'Jing',
  'Vanja', 'Karabo', 'Tatum', 'Chiaki', 'Bryn', 'Evren', 'Jocelyn', 'Uche',
  'Yuval', 'Wayan', 'Sonam', 'Misha', 'Ayanda', 'Dara', 'Haru', 'Reda',
  'Aubrey', 'Hyun', 'Tolu', 'Rene', 'Dian', 'Nagisa', 'Ilkay', 'Toni',
])
/**
 * The family parts: 64 words made up for this city, none in the given list: no family name in common use, no word of
 * a dictionary, no place, no brand. Four to eight plain letters. The two lists were chosen together: no two parts a
 * slip apart, and no full name whose two parts open or close on the same three letters (resident.test.ts holds both).
 * Changing either list renames the city's people.
 */
export const RESIDENT_FAMILY: readonly string[] = Object.freeze([
  'Dovrane', 'Eskarow', 'Meldane', 'Ostrell', 'Quarlow', 'Skelday', 'Wendrosk', 'Vindrell',
  'Weskell', 'Zellany', 'Ambrel', 'Bexlow', 'Crennow', 'Daskel', 'Emlorth', 'Merrisan',
  'Orlesk', 'Corrimer', 'Arvane', 'Feltrane', 'Colvesk', 'Hollisar', 'Pravell', 'Oskrin',
  'Jossamy', 'Avrick', 'Bardoun', 'Baltree', 'Stennick', 'Lindrow', 'Yendaris', 'Sembrick',
  'Halveth', 'Velmor', 'Brevany', 'Venzaro', 'Talviro', 'Jorvelo', 'Nolveta', 'Dulvan',
  'Hesmon', 'Jeldon', 'Trevlin', 'Yarmond', 'Fenbray', 'Jaskery', 'Lantrew', 'Rispeth',
  'Delforn', 'Orvindel', 'Selkin', 'Nordane', 'Ardovel', 'Imberlo', 'Lorrisay', 'Narvesk',
  'Nimbray', 'Holvary', 'Lumsary', 'Yelsarn', 'Estrick', 'Pirrowen', 'Tulmaro', 'Prindal',
])

/** How many parts each list holds, and how many names they make. */
export const RESIDENT_PARTS = 64
export const RESIDENT_NAMES = RESIDENT_PARTS * RESIDENT_PARTS
/** The longest a full name may be, in characters ('Given Family'). */
export const RESIDENT_NAME_MAX = 18

/**
 * The name slot of crowd row `row`, 0 to 4,095, or −1 for anything that is not a pedestrian's row (0 is the player's
 * own body; a fraction, a negative, not a number). Whole-number steps on 12 bits, each one-to-one (a shift-and-xor, a
 * multiplication by an odd number), so the whole is one-to-one on 0 to 4,095. The given part is the low 6 bits of the
 * slot and the family part the high 6.
 */
export function residentSlot(row: number): number {
  if (!(Number.isInteger(row) && row > 0)) return -1
  let v = row % RESIDENT_NAMES
  v ^= v >>> 6
  v = (v * 2749) & 4095
  v ^= v >>> 5
  v = (v * 3237) & 4095
  v ^= v >>> 7
  return v
}

/** The given name of crowd row `row`, or '' for anything that is not a pedestrian's row. */
export function residentGiven(row: number): string {
  const s = residentSlot(row)
  return s < 0 ? '' : RESIDENT_GIVEN[s & 63] ?? ''
}

/** The full name of crowd row `row` ('Given Family'), or '' for anything that is not a pedestrian's row. */
export function residentName(row: number): string {
  const s = residentSlot(row)
  if (s < 0) return ''
  const given = RESIDENT_GIVEN[s & 63], family = RESIDENT_FAMILY[s >>> 6]
  return given && family ? `${given} ${family}` : ''
}

/** The longest a right-now phrase may be, in characters. */
export const NOW_MAX = 16

/** What each activity code reads as, in plain words. 'Waiting to cross', 'Crossing' and 'At work' are the words the town tiles use. */
export const NOW_PHRASE: Readonly<Record<number, string>> = Object.freeze({
  [ACTIVITY.routine]: 'Out walking',
  [ACTIVITY.waiting]: 'Waiting to cross',
  [ACTIVITY.crossing]: 'Crossing',
  [ACTIVITY.steppingBack]: 'Stepping back',
  [ACTIVITY.coming]: 'Coming over',
  [ACTIVITY.interviewing]: 'Standing by',
  [ACTIVITY.working]: 'At work',
  [ACTIVITY.commuting]: 'To or from work',
})

/** The phrase for an activity code, or '' for a code this page does not know (−1 among them). */
export function nowPhrase(activity: number): string {
  return NOW_PHRASE[activity] ?? ''
}

/** The longest a room's short name may be, in characters. */
export const ROOM_SHORT_MAX = 16

/** A short name for each kind of workplace, made only of words from the room's own name (interiors.ts). */
export const ROOM_SHORT: Readonly<Record<WorkplaceKind, string>> = Object.freeze({
  roboticsLab: 'Robotics Lab',
  warehouse: 'Warehouse',
  serverVault: 'Server Vault',
  metroOps: 'Metro Dispatch',
  controlTower: 'Control Tower',
  kitchen: 'Prep Line',
  microFab: 'Micro-Fab',
  twinStudio: 'Twin Studio',
  fleetBay: 'Fleet Bay',
  greenhouse: 'Greenhouse',
  acousticsLab: 'Testing Chamber',
  responseCenter: 'Response Centre',
  clearingFloor: 'Clearing Floor',
  gaitLab: 'Gait Lab',
  microgrid: 'Microgrid Room',
  consoleDeck: 'Console Deck',
})

/** The short name of a workplace kind, or '' for none or one this page does not know. */
export function roomShort(kind: string | null | undefined): string {
  return typeof kind === 'string' && Object.hasOwn(ROOM_SHORT, kind) ? ROOM_SHORT[kind as WorkplaceKind] : ''
}

/**
 * What one person is measured doing, as the engine hands it over (07_Execute_Actions/talk.ts TalkHost.doing): the
 * ACTIVITY code of the page's own reading, and the kind of the workplace they stand in (null out of one).
 */
export interface ResidentDoing {
  readonly activity: number
  readonly room: string | null
}

/** The longest the second line may be, in characters. */
export const NOW_LINE_MAX = 32

/**
 * The second line for a person with `skill` doing `doing`, at most NOW_LINE_MAX characters. In order, the first that
 * fits: 'Rust · At work, Fleet Bay' (skill, phrase and room, for someone at a station in a room), 'At work, Fleet Bay'
 * (the room kept, the skill left out), 'Rust · Out walking' (skill and phrase), then the phrase alone. '' when
 * nothing is known of them (the caller then keeps today's line).
 */
export function nowLine(skill: string, doing: ResidentDoing | null | undefined): string {
  const phrase = doing ? nowPhrase(doing.activity) : ''
  if (!phrase) return ''
  const room = doing && doing.activity === ACTIVITY.working ? roomShort(doing.room) : ''
  const head = skill ? `${skill} · ` : ''
  const tries = room ? [`${head}${phrase}, ${room}`, `${phrase}, ${room}`, `${head}${phrase}`] : [`${head}${phrase}`]
  return tries.find((t) => t.length <= NOW_LINE_MAX) ?? phrase
}

/**
 * What the screen calls a person. `title` is the label's first line, the Talk chip's name, the panel's head and the
 * name in the HUD's message and the screen reader's lines. `line` is the line under it. `speaker` is who a line of the
 * transcript is by. `number` is the bridge to the number form captions and the console use ('No. 1234'), '' when the
 * title already is that form or a roster name.
 */
export interface ResidentShown {
  readonly title: string
  readonly line: string
  readonly speaker: string
  readonly number: string
}

/**
 * What the screen calls `who`. With `town` false: today's words exactly (label, line, name, no number). With it true:
 * a hired agent is unchanged; a passer-by or someone called over shows their name, with their given name in the
 * transcript and 'No. <row>' as the bridge; a passer-by's line is nowLine (today's line when nothing is known of
 * them), and someone called over keeps today's line ('with you', 'coming over').
 */
export function shownAs(who: TalkWho, town: boolean, doing: ResidentDoing | null | undefined): ResidentShown {
  const name = town && who.role !== 'crew' ? residentName(who.row) : ''
  if (!name) return Object.freeze({ title: who.label, line: who.line, speaker: who.name, number: '' })
  const line = who.role === 'stranger' ? nowLine(who.skill, doing) || who.line : who.line
  return Object.freeze({ title: name, line, speaker: residentGiven(who.row) || who.name, number: `No. ${who.row}` })
}
