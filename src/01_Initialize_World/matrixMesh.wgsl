// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
// Why does this file exist? Rain mode's surface: what the city's meshes look like while the code falls. The falling
// code itself is not here: it is particles in the air (rainParticles.wgsl), and a surface that also crawled with
// columns would drown them. So a surface in rain mode goes dark and quiet: a little of its own colour, a green tint,
// and a thin green grid drawn ON it in world space, a metre a cell, by triplanar mapping (a roof and a street take
// their cells from (x, z), a wall facing x from (z, y), any other wall from (x, y)), so the city reads as a drawing of
// itself and the rain reads against it. It replaces nothing of the ghost view (07_Execute_Actions/ghost.ts), which is
// a screen-space pass over the finished frame and so recedes the sky with the city; this shader never touches the
// sky, because the sky's mesh never takes it.
// It is one WGSL function that three's node materials call from their colour graph (matrixMode.ts applyMatrixMode
// binds it with wgslFn): the fragment pipeline, its vertex output and its bind groups are three's own, so
// `world_position`, `normal` and `base_color` arrive as arguments where a hand-written pipeline would read them
// from a VertexOutput struct and a texture, and `global_state` is the one vec4 uniform matrixMode.ts packs for every
// pipeline that takes rain mode (this one, rainParticles.wgsl and 03_Spawn_Agents/crowd.wgsl Params.global):
// x = time (s), y = rain mode (1 on, 0 off), z and w = the floating origin (x, z), metres.
// The floating origin: the grid is a fract() of the world position, and a kilometre from the world's origin an f32
// fract of that has lost three digits, a hundred kilometres out five. So the host anchors an origin near the camera,
// snapped to whole metres (matrixMode.ts floatingOrigin), and the cells are computed relative to it: a whole number of
// cells away, so the grid is the same wherever the camera stands and never slides as the origin moves.
// The lines are a pixel and a half wide at any distance (fwidth), and fade out where a cell is only a few pixels
// across, so a far facade is a calm dark face and never a shimmer; the same fade drops the false line fwidth would
// draw where two of the three planes meet at a building's corner.
// What breaks if it is removed? Rain mode has no surface: the materials' graphs reference a function that does
// not exist, and the page fails to compile its shaders.

// The surface in rain mode: rgb = the dim base, the tint and the grid's glow (emissive, scene-referred), a = 1; or,
// with rain mode off, rgb = base_color untouched and a = 0, so the host knows nothing was changed.
fn matrixSurface(world_position: vec3<f32>, normal: vec3<f32>, base_color: vec3<f32>, global_state: vec4<f32>) -> vec4<f32> {
    if (global_state.y < 0.5) { return vec4<f32>(base_color, 0.0); }

    let origin = global_state.zw;
    var grid_at: vec2<f32>;
    var origin_at: vec2<f32>;
    if (abs(normal.y) > 0.5) {
        grid_at = vec2<f32>(world_position.x, world_position.z);
        origin_at = vec2<f32>(origin.x, origin.y);
    } else if (abs(normal.x) > 0.5) {
        grid_at = vec2<f32>(world_position.z, world_position.y);
        origin_at = vec2<f32>(origin.y, 0.0);
    } else {
        grid_at = vec2<f32>(world_position.x, world_position.y);
        origin_at = vec2<f32>(origin.x, 0.0);
    }

    // Camera-relative: the fract below sees small numbers. A metre a cell, the origin a whole number of them away.
    let grid_uv = grid_at - origin_at;
    let to_line = 0.5 - abs(fract(grid_uv) - 0.5);
    let pixel = max(fwidth(grid_uv), vec2<f32>(0.00001));
    let lines = 1.0 - smoothstep(vec2<f32>(0.0), pixel * 1.5, to_line);
    let calm = 1.0 - smoothstep(0.08, 0.3, max(pixel.x, pixel.y));
    let grid = max(lines.x, lines.y) * calm;
    let final_color = vec3<f32>(0.0, 0.014, 0.005) + vec3<f32>(0.008, 0.11, 0.036) * grid;

    return vec4<f32>(final_color + (base_color * 0.05), 1.0);
}
