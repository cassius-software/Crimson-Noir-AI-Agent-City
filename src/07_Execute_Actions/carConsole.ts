// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? It is the console's `car` command over the workshop (carBuild.ts, carShop.ts): the same
 * builds the Garage card edits, read and changed in words. It works on one body style at a time: the car at the
 * wheel's, or the one `car style` named. A slot is set by its name and an option's number or name; an option the
 * workshop sells and nobody bought is refused with its level and price, and `car buy` buys it through the one purse
 * every shop uses and fits it. A preset, a code, a drawn build or the reset is kept with what the workshop still
 * holds put back, the first line saying what, and `car buy` alone then buys what that build was waiting for. Every
 * description of a build carries its dyno sheet in one line (carDyno.ts), so a Performance part's worth is read where
 * it is fitted. Nothing here draws or saves: the host keeps the build (the page saves it and the city's view wears it).
 * What breaks if it is removed? The console has no `car` command, and a build can only be made on the card.
 */
import { VEHICLE_KINDS, type VehicleKind } from './car.ts'
import {
  BUILD_GROUPS, BUILD_PRESETS, BUILD_SLOTS, BUILD_SLOT_NAMES, STOCK, buildFromSeed, describeBuild, fitBuild, fits, formatBuildCode, optionByName, optionCount,
  optionName, optionsFor, parseBuildCode, slotByName, withBuildSlot, type Build, type BuildSlot,
} from './carBuild.ts'
import { dynoOf, kmh } from './carDyno.ts'
import { dynoStrip } from './carDynoChart.ts'
import { perfOf } from './carPerf.ts'
import { buyLines, fitOwned, heldBy, lineFor, ownsWith, quote, totalOf, whyNot, type CarLine } from './carShop.ts'
import { GATE, credits } from './storeCatalog.ts'
import type { Purse } from './shopkeeper.ts'

type KindId = VehicleKind['id']

/** A change the console asks of a build: one slot, a preset, a code, a drawn build (a NaN seed draws one) or the car as it came. */
export type CarChange =
  | { readonly kind: 'slot'; readonly slot: string; readonly value: string }
  | { readonly kind: 'preset'; readonly name: string }
  | { readonly kind: 'code'; readonly code: string }
  | { readonly kind: 'random'; readonly seed: number }
  | { readonly kind: 'reset' }

/** What the command needs of the page. */
export interface CarHost {
  /** The body style of the car at the wheel, or null on foot. */
  atWheel(): KindId | null
  /** The kept build of a body style (the car as it came where none is kept). */
  build(kind: KindId): Build
  /** Keeps `build` for `kind`: saved, and worn at once by that body style's car. */
  keep(kind: KindId, build: Build): void
  readonly purse: Purse
}

/** The `car` command's verbs, as the terminal's bridge names them (terminal/bridge.ts CarBridge). */
export interface CarConsole {
  show(style?: string): string[]
  style(name: string): string[]
  parts(slot?: string): string[]
  set(change: CarChange): string[]
  buy(slot?: string, value?: string): string[]
}

/** The words `car style` and `car show` take for a body style: its id or its name, in any case; null for neither. */
export function styleByName(word: string): KindId | null {
  const w = word.trim().toLowerCase()
  return VEHICLE_KINDS.find((k) => k.id === w || k.name.toLowerCase() === w)?.id ?? null
}

/** The body styles' ids, for a usage line and the completions. */
export const CAR_STYLES: readonly KindId[] = Object.freeze(VEHICLE_KINDS.map((k) => k.id))

const nameOf = (kind: KindId): string => VEHICLE_KINDS.find((k) => k.id === kind)?.name ?? kind
const names = (lines: readonly CarLine[]): string => lines.map((l) => l.name.toLowerCase()).join(', ')

/** The console's `car` over `host`. Every method may throw with the reason; the terminal prints it. */
export function createCarConsole(host: CarHost): CarConsole {
  // The body style `car style` named, or null: then the car at the wheel's, and on foot the saloon's.
  let chosen: KindId | null = null
  // The build the last preset, code or draw asked for, where the workshop still held some of it: what `car buy` buys.
  let wanted: { kind: KindId; build: Build } | null = null
  const owns = ownsWith(host.purse)
  const styleNow = (): KindId => chosen ?? host.atWheel() ?? 'sedan'
  const purseLine = (): string => `level ${host.purse.level()} · ${credits(host.purse.credits())}`

  const slotOf = (word: string): BuildSlot => {
    const s = slotByName(word)
    if (!s) throw new Error(`no slot named '${word}' (car parts lists them)`)
    return s
  }
  const optionOf = (kind: KindId, s: BuildSlot, word: string): number => {
    const v = optionByName(s, word)
    const label = BUILD_SLOTS[s].label.toLowerCase()
    if (v < 0) throw new Error(`${label} has no option '${word}' (car parts ${s} lists them)`)
    if (!fits(kind, s, v)) throw new Error(`a ${nameOf(kind).toLowerCase()} takes no ${optionName(s, v)} ${label} (car parts ${s} lists what fits)`)
    return v
  }
  // The build's dyno sheet in one line (carDyno.ts: the physics' own equations), before the code that closes every description.
  const dynoLine = (kind: KindId, b: Build): string => {
    const sheet = dynoOf({ kind, perf: perfOf(b, kind) }, 12)
    return `dyno ${dynoStrip(sheet)} · top ${kmh(sheet.topSpeed)}`
  }
  const described = (kind: KindId, b: Build): string[] => [`${nameOf(kind)}${host.atWheel() === kind ? ' (at the wheel)' : ''}`, ...describeBuild(b), dynoLine(kind, b), `code ${formatBuildCode(b)}`]

  return Object.freeze({
    show(style?: string): string[] {
      const kind = style === undefined ? styleNow() : styleByName(style)
      if (!kind) throw new Error(`no body style named '${style}': ${CAR_STYLES.join(', ')}`)
      return described(kind, host.build(kind))
    },

    style(name: string): string[] {
      if (name.trim().toLowerCase() === 'auto') {
        chosen = null
        return [`car: following the car at the wheel (now the ${nameOf(styleNow()).toLowerCase()})`]
      }
      const kind = styleByName(name)
      if (!kind) throw new Error(`no body style named '${name}': ${CAR_STYLES.join(', ')}, or auto`)
      chosen = kind
      return [`car: working on the ${nameOf(kind).toLowerCase()} (car style auto follows the car at the wheel again)`]
    },

    parts(slot?: string): string[] {
      const kind = styleNow()
      if (slot === undefined) {
        const lines = [`${nameOf(kind)} · ${purseLine()}`]
        for (const group of BUILD_GROUPS) {
          const slots = BUILD_SLOT_NAMES.filter((s) => BUILD_SLOTS[s].group === group && optionsFor(kind, s).length > 1)
          if (slots.length) lines.push(`${group}: ${slots.map((s) => `${s} (${optionsFor(kind, s).length})`).join(', ')}`)
        }
        lines.push('car parts <slot> lists a slot\'s options with their levels and prices')
        return lines
      }
      const s = slotOf(slot)
      const worn = host.build(kind)[s]
      const lines = [`${BUILD_SLOTS[s].label} · ${nameOf(kind)} · ${purseLine()}`]
      for (let v = 0; v < optionCount(s); v++) {
        const line = lineFor(s, v)
        const state = !fits(kind, s, v) ? 'does not fit this body'
          : !line ? 'free'
            : owns(line) ? 'owned'
              : `level ${line.level} · ${credits(line.price)}${quote(line, host.purse) === GATE.bought ? '' : ` · ${whyNot(line, quote(line, host.purse), host.purse.credits())}`}`
        lines.push(`${String(v).padStart(2)}  ${optionName(s, v).padEnd(22)} ${state}${v === worn ? '  (fitted)' : ''}`)
      }
      return lines
    },

    set(change: CarChange): string[] {
      const kind = styleNow()
      const kept = host.build(kind)
      if (change.kind === 'slot') {
        const s = slotOf(change.slot)
        const v = optionOf(kind, s, change.value)
        const line = lineFor(s, v)
        if (line && !owns(line)) throw new Error(`${line.name.toLowerCase()} is not yours yet: level ${line.level}, ${credits(line.price)} (car buy ${s} ${v})`)
        const next = withBuildSlot(kept, s, v, kind)
        if (!next) throw new Error(`${BUILD_SLOTS[s].label.toLowerCase()} cannot take that`)
        host.keep(kind, next)
        return described(kind, next)
      }
      let asked: Build | null
      if (change.kind === 'reset') asked = STOCK
      else if (change.kind === 'preset') {
        const w = change.name.trim().toLowerCase()
        asked = BUILD_PRESETS.find((p) => p.id === w || p.name.toLowerCase() === w)?.build ?? null
        if (!asked) throw new Error(`no preset named '${change.name}': ${BUILD_PRESETS.map((p) => p.id).join(', ')}`)
      } else if (change.kind === 'code') {
        asked = parseBuildCode(change.code)
        if (!asked) throw new Error('not a build code (CN- and groups of five letters and digits; one wrong character is caught)')
      } else {
        asked = buildFromSeed(Number.isFinite(change.seed) ? change.seed : Math.floor(Math.random() * 0x7fffffff), kind)
      }
      const fitted = fitBuild(asked, kind)
      const held = heldBy(fitted, owns)
      const next = fitOwned(fitted, kept, owns)
      wanted = held.length ? { kind, build: fitted } : null
      host.keep(kind, next)
      return held.length
        ? [`kept without what the workshop still holds (${credits(totalOf(held))}; car buy buys it): ${names(held)}`, ...described(kind, next)]
        : described(kind, next)
    },

    buy(slot?: string, value?: string): string[] {
      const kind = styleNow()
      if (slot === undefined) {
        if (!wanted || wanted.kind !== kind) throw new Error('nothing is waiting to be bought (car buy <slot> <n|name> buys one part)')
        const build = wanted.build
        const results = buyLines(heldBy(build, owns), host.purse)
        const next = fitOwned(build, host.build(kind), owns)
        if (heldBy(build, owns).length === 0) wanted = null
        host.keep(kind, next)
        return [...results.map((r) => r.message), ...described(kind, next)]
      }
      if (value === undefined) throw new Error('buy takes a slot and an option (car buy <slot> <n|name>)')
      const s = slotOf(slot)
      const v = optionOf(kind, s, value)
      const line = lineFor(s, v)
      if (!line) throw new Error(`${optionName(s, v)} ${BUILD_SLOTS[s].label.toLowerCase()} is free (car ${s} ${v} fits it)`)
      const [result] = buyLines([line], host.purse)
      if (result.verdict !== GATE.bought && result.verdict !== GATE.owned) throw new Error(`${result.message}`)
      const next = withBuildSlot(host.build(kind), s, v, kind) ?? host.build(kind)
      host.keep(kind, next)
      return [result.message, ...described(kind, next)]
    },
  })
}
