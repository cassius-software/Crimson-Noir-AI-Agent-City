// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
/**
 * Why does this file exist? Where the microphone runs without an echo canceller (Android: microphone.ts
 * MIC_CONSTRAINTS_ANDROID, Microphone.echoOff) it hears the phone's own loudspeaker. Sloane's own voice is the
 * detector's to allow for (vad.ts learns her echo at each line's start) and the city's steady sound sinks into its
 * noise floor, but a sharp sound of the city (an engine revved, a crackle, a door, a chime, a ping) can read as a
 * voice and cut Sloane off (barge-in). This says when the city has just made such a sound, from the meter the city's
 * own sound already has at its exit, read in the band a phone's loudspeaker plays (audio.ts Soundscape.bandLevel():
 * the mean and the peak of what the output is given, after the limiter, above 450 Hz): `CityCover` keeps a slow floor
 * of that level (it falls at once to a lower reading and rises slowly, so the steady air and a held engine note become
 * the floor) and marks a sharp moment when a reading stands far enough over it; for COVER.holdMs after the last one,
 * and the output's own latency, the city is `covered`. While it is, App.tsx lets no barge-in stop Sloane. Nothing else
 * is changed: the detector and the page's ear are as on main (a sharp sound can still be read as words). So a held
 * barge-in leaves her talking, and the words that set it off are dropped if they end while she still speaks, as
 * anything said over her is. Pure: no timers, no browser objects; the caller hands in its clock (ms) and the readings,
 * and a Node test runs it.
 * What breaks if it is removed? On Android a revved engine, a chime or a ping can cut Sloane off.
 */

/**
 * The tuning, checked on the review's two recordings of the real exit of main's soundscape in a desktop Chromium
 * (recS1 10 min, recS2 8 min: a busy street on foot, four and five minutes at the wheel with eight kinds of vehicle, a
 * quiet side street; design note: mic-city-cover), read in the phone band (Soundscape.bandLevel) as the page reads it,
 * with main's detector (vad.ts) hearing them through modelled phone loudspeakers at 10 paths each: 517 false speech
 * starts in all, 93 left with these numbers.
 */
export const COVER = Object.freeze({
  /** How often the page reads the meter, ms: about one meter window (2,048 samples is 43 to 46 ms); the readings came 38 to 61 ms apart (p1 to p99). */
  pollMs: 50,
  /** How fast the floor may rise, dB a second (1.5 dB a reading): 15 put one quiet street over 10 % covered (10.2 %); 60 left 119 false starts. */
  rise: 30,
  /** How far a reading's mean must stand over the floor to be sharp, dB: 6 left 79 false starts and 10 left 115, at much the same share covered (within a point); 8 is the middle. */
  rmsOver: 8,
  /** How far a reading's peak must stand over the floor of peaks, dB: 4 covered 14 % of the quiet street and up to 6.5 % of the busy one; 6 left 111 false starts. */
  peakOver: 5,
  /**
   * How long a sharp moment covers, ms, before the output's own latency is added (CityCover.latencyMs): the first
   * reading after an onset came within 50 ms, so this holds through onset + 450 ms. It assumes the rest of the way, from
   * the loudspeaker through the room and the microphone's own input path to the detector's onset (43 ms; about 256 ms
   * while she speaks), takes at most about 200 ms while she speaks and 400 ms otherwise.
   */
  holdMs: 500,
  /** The most of the output's reported latency added to the hold, ms (so at most 800 in all): a browser that reports more (a wireless speaker) is held no longer, so the visitor is never held back for long. */
  latencyMaxMs: 300,
  /** A gap between readings longer than this starts the floor afresh, ms: after it the old floor says nothing of the city now (the recordings' longest gap was 122 ms). */
  gapMs: 1_000,
} as const)

/** A reading of the city's meter (Soundscape.bandLevel()): dB relative to full level, or null while nothing sounds. */
export type CityLevel = { readonly rms: number; readonly peak: number } | null

/** The cover: fed the meter's readings with the time they were taken, it says whether the city was just sharp. */
export class CityCover {
  /** The floor of the means and of the peaks, dB; NaN until the first reading. */
  floor = Number.NaN
  peakFloor = Number.NaN
  /** When the last reading came and when the last sharp moment was, ms (−Infinity: none). */
  #at = Number.NEGATIVE_INFINITY
  #sharp = Number.NEGATIVE_INFINITY
  #latency = 0
  readonly #o: typeof COVER

  constructor(o: Partial<typeof COVER> = {}) {
    this.#o = Object.freeze({ ...COVER, ...o })
  }

  /**
   * A reading taken at `now` (ms). Null (the sound off, not running, muted) covers nothing and leaves the floor as it
   * was. The first reading, and the first after a gap of COVER.gapMs, only sets the floor. Otherwise the floor rises
   * toward the reading by at most COVER.rise dB a second (never above it) and falls to it at once, and a reading whose
   * mean or peak stands COVER.rmsOver or COVER.peakOver over the floor before this reading is a sharp moment.
   */
  feed(now: number, level: CityLevel): void {
    if (level === null || typeof level !== 'object') return
    const rms = Number(level.rms), peak = Number(level.peak)
    if (!Number.isFinite(rms) || !Number.isFinite(peak) || !Number.isFinite(now)) return
    const o = this.#o
    const dt = now - this.#at
    if (!(dt >= 0) || dt > o.gapMs || Number.isNaN(this.floor) || Number.isNaN(this.peakFloor)) {
      this.floor = rms
      this.peakFloor = peak
      this.#at = now
      return
    }
    if (rms - this.floor >= o.rmsOver || peak - this.peakFloor >= o.peakOver) this.#sharp = now
    const up = (o.rise * dt) / 1000
    this.floor = rms < this.floor ? rms : Math.min(rms, this.floor + up)
    this.peakFloor = peak < this.peakFloor ? peak : Math.min(peak, this.peakFloor + up)
    this.#at = now
  }

  /**
   * The output's own latency, ms: how long after the meter reads a sound the loudspeaker plays it (Soundscape.latency,
   * the audio context's base and output latency, as the browser reports them). It is added to the hold, up to
   * COVER.latencyMaxMs; anything not a finite number over 0 counts as none.
   */
  get latencyMs(): number { return this.#latency }
  set latencyMs(ms: number) {
    this.#latency = typeof ms === 'number' && Number.isFinite(ms) && ms > 0 ? Math.min(ms, this.#o.latencyMaxMs) : 0
  }

  /** How long a sharp moment covers now, ms: COVER.holdMs and the output's latency (latencyMs). */
  get holdMs(): number { return this.#o.holdMs + this.#latency }

  /** Whether `now` (ms) is within the hold (holdMs) of the last sharp moment. */
  covered(now: number): boolean {
    return now - this.#sharp < this.holdMs
  }

  /** When the last sharp moment was (ms; −Infinity: none since the start or the last reset). */
  get sharpAt(): number { return this.#sharp }

  /** Forgets the floor and the cover (the poll stopped: the microphone closed, the page hidden). */
  reset(): void {
    this.floor = Number.NaN
    this.peakFloor = Number.NaN
    this.#at = Number.NEGATIVE_INFINITY
    this.#sharp = Number.NEGATIVE_INFINITY
  }
}
