// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
// Why does this file exist? Rain mode's falling code, as particles: every instance of one quad is a glyph of a
// stream or a bit of a splash, placed here in the vertex stage from nothing but its instance index, the rain's clock
// and the eye (rainField.ts says what a stream, a window and a budget are, and computes the same particle on the
// processor: rainGlyphAt is this file's rainGlyph branch for branch, and the constants below are rainField.ts RAIN).
// No buffer holds a particle and no compute pass moves one, so the rain costs the processor nothing a frame and its
// budget is a uniform: a tier draws more or fewer instances of the same pipeline.
// Three functions reach three's node materials (rainParticles.ts binds them with wgslFn): rainHash, which carries
// the rest of this file's helpers behind it as one include; rainGlyphPlace, a vertex of a glyph's quad, turned to
// face the eye round the upright axis so a digit always stands; and rainGlyphInk, what the fragment stage draws it
// with (x = light, y = the head's white, z = the digit, w = how much of it shows).
// `global_state` is rain mode's one word (globalState.ts): with its y under 0.5 every quad folds onto the eye and
// nothing is rasterised. `clock.x` is the rain's own time, wrapped on the processor (rainField.ts rainClock).
// `budget` = (streams, glyphs of a trail, bits of a splash, the field's side in metres); `shelter` = a room's centre
// (x, z) and half its size each way, which the rain keeps out of while the eye is in it (z = 0: no room).
// What breaks if it is removed? Rain mode has no rain: rainParticles.ts imports a file that is not there.

fn rainHash(n: u32) -> u32 {
    var x = n * 747796405u + 2891336453u;
    x = ((x >> ((x >> 28u) + 4u)) ^ x) * 277803737u;
    return (x >> 22u) ^ x;
}

// The hash as a number in [0, 1): its top 24 bits, every one of which an f32 holds.
fn rainUnit(n: u32) -> f32 {
    return f32(rainHash(n) >> 8u) * (1.0 / 16777216.0);
}

const RAIN_CELL: f32 = 0.4;
const RAIN_GLYPH_WIDTH: f32 = 0.2176;
const RAIN_GLYPH_HEIGHT: f32 = 0.34;
const RAIN_PERIOD: f32 = 96.0;
const RAIN_SPEED_MIN: f32 = 6.0;
const RAIN_SPEED_MAX: f32 = 18.0;
const RAIN_EDGE: f32 = 0.25;
const RAIN_NEAR_0: f32 = 0.9;
const RAIN_NEAR_1: f32 = 2.2;
const RAIN_FLOOR: f32 = 0.0;
const RAIN_BELOW: f32 = 12.0;
const RAIN_FADE_LOW: f32 = 2.0;
const RAIN_FADE_HIGH: f32 = 5.0;
const RAIN_SHORT: f32 = 0.45;
const RAIN_GAMMA: f32 = 1.5;
const RAIN_LEAD_0: f32 = 0.6;
const RAIN_LEAD_1: f32 = 1.6;
const RAIN_GROW: f32 = 0.3;
const RAIN_FLIP: f32 = 1.5;
const RAIN_SPLASH_OUT_0: f32 = 0.5;
const RAIN_SPLASH_OUT_1: f32 = 1.5;
const RAIN_SPLASH_UP_0: f32 = 1.6;
const RAIN_SPLASH_UP_1: f32 = 3.0;
const RAIN_GRAVITY: f32 = 9.8;
const RAIN_SPLASH_SIZE: f32 = 0.55;

// One particle: where its middle is, how large it is drawn (0: nothing) and its ink.
struct RainGlyph {
    centre: vec3<f32>,
    size: f32,
    ink: vec4<f32>,
}

fn rainGlyph(index: u32, eye: vec3<f32>, global_state: vec4<f32>, clock: vec4<f32>, budget: vec4<f32>, shelter: vec4<f32>) -> RainGlyph {
    // Not drawn until something below says otherwise: the quad folded onto the eye, behind the near plane.
    var g: RainGlyph;
    g.centre = eye;
    g.size = 0.0;
    g.ink = vec4<f32>(0.0);

    let streams = u32(budget.x);
    let trail = u32(budget.y);
    let slots = trail + u32(budget.z);
    let side = budget.w;
    if (global_state.y < 0.5 || slots == 0u || side <= 0.0) { return g; }
    let stream = index / slots;
    let slot = index - stream * slots;
    if (stream >= streams) { return g; }
    let key = stream * 8u;

    // Where the stream stands: the copy of it nearest the eye, in a field that repeats every `side` metres.
    let home = vec2<f32>(rainUnit(key), rainUnit(key + 1u)) * side;
    let rel = (fract((home - eye.xz) / side + 0.5) - 0.5) * side;
    let at = eye.xz + rel;
    if (shelter.z > 0.0 && abs(at.x - shelter.x) < shelter.z && abs(at.y - shelter.y) < shelter.w) { return g; }
    let radius = side * 0.5;
    let edge = 1.0 - smoothstep(radius * (1.0 - RAIN_EDGE), radius, length(rel));
    if (edge <= 0.0) { return g; }

    // The window: on the street it stands on the street, high up it follows the eye. The stream's heads are a period
    // apart all the way up; the one inside the window is the one drawn.
    let low = max(RAIN_FLOOR, eye.y - RAIN_BELOW);
    let bottom = (low - RAIN_FADE_LOW) / RAIN_CELL - f32(trail);
    let speed = floor(mix(RAIN_SPEED_MIN, RAIN_SPEED_MAX + 1.0, rainUnit(key + 2u)));
    let fall = rainUnit(key + 3u) * RAIN_PERIOD - speed * clock.x;
    let head = bottom + (fall - bottom) - floor((fall - bottom) / RAIN_PERIOD) * RAIN_PERIOD;
    let head_cell = floor(head);

    if (slot < trail) {
        // A glyph of the trail: it stands still in its cell; the head's passing lights it and its age fades it.
        let own = max(3.0, floor(f32(trail) * mix(RAIN_SHORT, 1.0, rainUnit(key + 4u)) + 0.5));
        let behind = f32(slot);
        if (behind >= own) { return g; }
        let cell = head_cell + behind;
        let age = cell + 1.0 - head;
        let y = (cell + 0.5) * RAIN_CELL;
        let top = (bottom + RAIN_PERIOD) * RAIN_CELL;
        let up = smoothstep(low - RAIN_FADE_LOW, low, y) * (1.0 - smoothstep(top - RAIN_FADE_HIGH, top, y));
        let centre = vec3<f32>(at.x, y, at.y);
        let near = smoothstep(RAIN_NEAR_0, RAIN_NEAR_1, distance(centre, eye));
        let fade = edge * up * near;
        if (fade <= 0.0) { return g; }
        let light = pow(clamp(1.0 - (age - 1.0) / (own - 1.0), 0.0, 1.0), RAIN_GAMMA);
        let lead = 1.0 - smoothstep(RAIN_LEAD_0, RAIN_LEAD_1, age);
        let cell_key = rainHash(key + 5u) + bitcast<u32>(i32(cell)) * 2246822519u;
        let roll = u32(floor(clock.x * RAIN_FLIP + rainUnit(cell_key) * 8.0));
        let digit = f32(rainHash(cell_key + roll * 3266489917u) & 1u);
        g.centre = centre;
        g.size = smoothstep(0.0, RAIN_GROW, age);
        g.ink = vec4<f32>(light, lead, digit, fade);
        return g;
    }

    // A bit of the splash: only while the window stands on the street, from the moment the head passes street level;
    // it leaves the stream's foot, rises and falls back.
    if (low > RAIN_FLOOR) { return g; }
    let since = (RAIN_FLOOR / RAIN_CELL - head) / speed;
    if (since <= 0.0) { return g; }
    let bit_key = rainHash(key + 6u) + (slot - trail) * 4u;
    let turn = rainUnit(bit_key) * 6.283185307179586;
    let spread = mix(RAIN_SPLASH_OUT_0, RAIN_SPLASH_OUT_1, rainUnit(bit_key + 1u));
    let rise = mix(RAIN_SPLASH_UP_0, RAIN_SPLASH_UP_1, rainUnit(bit_key + 2u));
    let life = 2.0 * rise / RAIN_GRAVITY;
    if (since >= life) { return g; }
    let centre = vec3<f32>(
        at.x + cos(turn) * spread * since,
        RAIN_FLOOR + rise * since - 0.5 * RAIN_GRAVITY * since * since + 0.5 * RAIN_GLYPH_HEIGHT * RAIN_SPLASH_SIZE,
        at.y + sin(turn) * spread * since);
    let near = smoothstep(RAIN_NEAR_0, RAIN_NEAR_1, distance(centre, eye));
    let fade = edge * near;
    if (fade <= 0.0) { return g; }
    let left = 1.0 - since / life;
    g.centre = centre;
    g.size = RAIN_SPLASH_SIZE;
    g.ink = vec4<f32>(left, left * left, f32(rainHash(bit_key + 3u) & 1u), fade);
    return g;
}

// A vertex of a particle's quad. `corner` is the quad's own corner, from (−0.5, −0.5) to (0.5, 0.5).
fn rainGlyphPlace(index: u32, corner: vec2<f32>, eye: vec3<f32>, global_state: vec4<f32>, clock: vec4<f32>, budget: vec4<f32>, shelter: vec4<f32>) -> vec3<f32> {
    let g = rainGlyph(index, eye, global_state, clock, budget, shelter);
    // Upright, and turned round the upright axis to face the eye: `right` is the eye's own right, level.
    let to_eye = eye.xz - g.centre.xz;
    let facing = to_eye / max(length(to_eye), 0.0001);
    let right = vec3<f32>(facing.y, 0.0, -facing.x);
    let reach = corner * vec2<f32>(RAIN_GLYPH_WIDTH, RAIN_GLYPH_HEIGHT) * g.size;
    return g.centre + right * reach.x + vec3<f32>(0.0, reach.y, 0.0);
}

// What the fragment stage draws the particle with: x = light, y = the head's white, z = the digit, w = how much shows.
fn rainGlyphInk(index: u32, eye: vec3<f32>, global_state: vec4<f32>, clock: vec4<f32>, budget: vec4<f32>, shelter: vec4<f32>) -> vec4<f32> {
    let g = rainGlyph(index, eye, global_state, clock, budget, shelter);
    return g.ink;
}
