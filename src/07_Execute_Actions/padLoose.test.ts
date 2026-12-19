// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? The on-screen keys and the pad's menu read the browser's own pads where no city runs
 * (the console alone, a halted city), and a controller its browser has no map for used to be left out of that read:
 * it could not type a letter there. This holds padNav.ts loosePads to its rules: a pad with the standard mapping is
 * passed on as it is; a pad without it that has a stick and four buttons is read by position, in the standard shape,
 * from the read one of its first four buttons is first seen held, and that press does nothing more; a wheel or a
 * stick left on the desk is never read; a pad that goes away or is swapped for another starts again; and the keys'
 * own reader types with what comes out.
 * What breaks if it is removed? A player whose controller the browser does not map could be shown the keys in the
 * console and be unable to press one, and nothing would notice.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { loosePads, looseState } from './padNav.ts'
import { KeysPad } from '../04_Connect_Hardware/keysPad.ts'
import { PAD, parsePadId } from '../04_Connect_Hardware/gamepad.ts'
import type { GamepadLike } from '../04_Connect_Hardware/web-hardware.d.ts'

interface FakePad { id: string; index: number; connected: boolean; mapping: string; timestamp: number; axes: number[]; buttons: { pressed: boolean; touched: boolean; value: number }[] }

/** A pad as a browser lists it: `held` buttons down, the sticks at `axes`. */
function pad(over: Partial<FakePad> & { held?: number[]; count?: number } = {}): FakePad {
  const count = over.count ?? 14
  const held = over.held ?? []
  return {
    id: over.id ?? '54c-df2-Wireless Controller', index: over.index ?? 0, connected: over.connected ?? true, mapping: over.mapping ?? '', timestamp: 0,
    axes: over.axes ?? [0, 0, 0, 0, 0, 0],
    buttons: Array.from({ length: count }, (_, k) => ({ pressed: held.includes(k), touched: held.includes(k), value: held.includes(k) ? 1 : 0 })),
  }
}

const read = (pads: (FakePad | null)[], at: number, state = looseState()) => loosePads(pads as (GamepadLike | null)[], at, state)
/** Button `k` of `p` down or up, as a browser reports it (pressed and its value together). */
const set = (p: FakePad, k: number, on: boolean): void => { p.buttons[k].pressed = on; p.buttons[k].touched = on; p.buttons[k].value = on ? 1 : 0 }

test('a pad with the standard mapping is passed on as it is, from the first read', () => {
  const p = pad({ mapping: 'standard', id: 'A pad (STANDARD GAMEPAD Vendor: 045e Product: 028e)', count: 17 })
  const out = read([null, p as FakePad & { index: number }], 0)
  assert.equal(out.length, 1)
  assert.equal(out[0], p as unknown, 'the browser\'s own object: nothing is guessed about a pad the browser maps')
})

test('a pad the browser does not map is read by position once a face button wakes it, and that press does nothing more', () => {
  const state = looseState()
  const keys = new KeysPad()
  const p = pad()
  assert.deepEqual(read([p], 0, state), [], 'listed and connected, never pressed: not read')
  set(p, 9, true)
  assert.deepEqual(read([p], 16, state), [], 'a button past the first four wakes nothing (a wheel\'s paddle, a stick\'s hat)')
  set(p, 9, false)
  // The south button goes down: the read that first sees it passes the pad on, in the standard shape.
  set(p, 0, true)
  let out = read([p], 32, state)
  assert.equal(out.length, 1)
  const v = out[0] as unknown as GamepadLike
  assert.equal(v.mapping, 'standard')
  assert.equal(v.index, 0)
  assert.deepEqual(parsePadId(v.id), { vendor: 0x054c, product: 0x0df2 }, 'its own id: the legend names its buttons by its make')
  assert.equal(v.buttons.length, 17)
  assert.equal(v.buttons[PAD.south].pressed, true)
  assert.deepEqual([...keys.read(out, 32)], [], 'held when the pad first shows: the keys\' reader only learns it')
  set(p, 0, false)
  out = read([p], 48, state)
  assert.equal(out.length, 1, 'awake from then on, with nothing held')
  assert.deepEqual([...keys.read(out, 48)], [])
  // Now it types: south presses the highlighted key, east puts the keys away, the left stick steps.
  set(p, 0, true)
  assert.deepEqual(keys.read(read([p], 64, state), 64).map((a) => a.control), ['press'])
  set(p, 0, false)
  keys.read(read([p], 80, state), 80)
  set(p, 1, true)
  assert.deepEqual(keys.read(read([p], 96, state), 96).map((a) => a.control), ['close'])
  set(p, 1, false)
  keys.read(read([p], 112, state), 112)
  p.axes[0] = 1
  assert.deepEqual(keys.read(read([p], 128, state), 128).map((a) => a.control), ['right'], 'its stick, which rested centred when the pad woke')
})

test('a wheel, a throttle or a thing with no stick is never read, whatever is pressed on it', () => {
  const state = looseState()
  const wheel = pad({ id: 'A wheel', axes: [0.2], count: 12, held: [0, 1, 2, 3] })
  const fewButtons = pad({ id: 'Two buttons and a stick', index: 1, axes: [0, 0], count: 2, held: [0, 1] })
  assert.deepEqual(read([wheel, fewButtons], 0, state), [])
  assert.deepEqual(read([wheel, fewButtons], 16, state), [])
})

test('a pad that is not connected is left out, mapped or not', () => {
  const gone = pad({ mapping: 'standard', connected: false, count: 17 })
  const goneToo = pad({ index: 1, connected: false, held: [0] })
  assert.deepEqual(read([gone, goneToo, null], 0), [])
})

test('a pad that went away starts again, and so does another pad in its slot', () => {
  const state = looseState()
  const a = pad({ held: [0] })
  assert.equal(read([a], 0, state).length, 1)
  set(a, 0, false)
  assert.equal(read([a], 16, state).length, 1)
  // Unplugged, then back with nothing held: asleep again until a face button.
  assert.deepEqual(read([null], 32, state), [])
  assert.deepEqual(read([a], 48, state), [], 'the same pad, plugged in again')
  set(a, 2, true)
  assert.equal(read([a], 64, state).length, 1)
  set(a, 2, false)
  // Another pad takes the slot between two reads: it has not been woken.
  const b = pad({ id: '79-6-Another Pad' })
  assert.deepEqual(read([b], 80, state), [], 'a different pad in the same slot')
  set(b, 1, true)
  const out = read([b], 96, state)
  assert.equal(out.length, 1)
  assert.equal((out[0] as unknown as GamepadLike).id, '79-6-Another Pad')
})

test('mapped and unmapped pads side by side come out in the browser\'s order, each read its own way', () => {
  const state = looseState()
  const mapped = pad({ mapping: 'standard', id: 'A pad (STANDARD GAMEPAD Vendor: 045e Product: 028e)', index: 0, count: 17 })
  const unmapped = pad({ index: 1, held: [3] })
  const asleep = pad({ index: 2, id: '79-6-Another Pad' })
  const out = read([mapped, unmapped, asleep, null], 0, state)
  assert.equal(out.length, 2)
  assert.equal(out[0], mapped as unknown)
  assert.equal((out[1] as unknown as GamepadLike).index, 1)
  assert.equal(out[1].buttons[PAD.north]?.pressed, true)
})
