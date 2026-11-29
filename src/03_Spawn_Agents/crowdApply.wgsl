// Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved.
// SPDX-License-Identifier: LicenseRef-CrimsonNoir-Proprietary
// Proprietary core of Crimson Noir OS / Agent City. Not open source; licensed under the terms in LICENSE.
// Why does this file exist? A generated region's crowd lives in one street window that steps with the visitor
// (crowdSim.ts recenter): when it steps, the people it leaves outside must be set down inside it, out of the visitor's
// sight, and the people near the edge it left whose goal or workplace went with it must be given a goal still inside.
// The worker plans who and where on the CPU (from its readback); this pass writes the plan into the crowd's own
// buffers in one dispatch, before the step's binning, so nobody is ever held at the window's edge. It is its own module,
// not part of crowd.wgsl: the crowd kernels' texts stay the ones every GPU's remembered kernel was learnt under
// (crowdKernelMemory.ts), and a GPU that refuses this small pass keeps today's fixed window.
// What breaks if it is removed? The window cannot move, and nobody walks beyond the 640 m round the start.

// crowd.wgsl's Brain, field for field (a: goal.xy, own speed, retreat speed; b: tilt and bend velocities, crossing
// state, summons; c: retreat direction and timers; d: workday phase, room, leaving row, -).
struct Brain {
  a: vec4f,
  b: vec4f,
  c: vec4f,
  d: vec4f,
}

// One row of the plan (crowdCompute.ts writeRow): head = (agent, op, -, -), then what op 1 writes.
struct Row {
  head: vec4u,
  pos: vec4f,
  vel: vec4f,
  pose: vec4f,
  brain: Brain,
}

// count: rows to apply; agents: the crowd; absent: the room slots the window no longer holds (bit r); keep: the box
// (x0, z0, x1, z1) a goal must lie in to be kept.
struct Apply {
  count: u32,
  agents: u32,
  absent: u32,
  pad: u32,
  keep: vec4f,
}

const OP_PLACE: u32 = 1u;
const OP_REAIM: u32 = 2u;
// The workday's ENTER phase (crowd.wgsl WORK_ENTER): from it on, the legs run inside the room's lot.
const PHASE_INSIDE: f32 = 2.5;

@group(0) @binding(0) var<uniform> A: Apply;
@group(0) @binding(1) var<storage, read_write> pos: array<vec4f>;
@group(0) @binding(2) var<storage, read_write> vel: array<vec4f>;
@group(0) @binding(3) var<storage, read_write> pose: array<vec4f>;
@group(0) @binding(4) var<storage, read_write> brain: array<Brain>;
@group(0) @binding(5) var<storage, read> rows: array<Row>;

@compute @workgroup_size(64)
fn apply(@builtin(global_invocation_id) gid: vec3u) {
  if (gid.x >= A.count) { return; }
  let r = rows[gid.x];
  let i = r.head.x;
  // Never the visitor's own figure, never past the crowd.
  if (i == 0u || i >= A.agents) { return; }
  var b = brain[i];
  // Someone asked over, or walking with the operator, is the operator's: nobody moves them.
  if (b.b.w > 0.0) { return; }
  if (r.head.y == OP_PLACE) {
    // Set down where the plan says, standing, at the start of their day: their own pace kept.
    pos[i] = r.pos;
    vel[i] = r.vel;
    pose[i] = r.pose;
    var placed = r.brain;
    placed.a.z = b.a.z;
    brain[i] = placed;
    return;
  }
  if (r.head.y == OP_REAIM) {
    // On the street, a goal the window no longer holds; on a workday leg in a room's lot, a room it no longer holds:
    // the plan's corner instead, off duty, not mid-crossing. Where they stand and how they move are theirs. (Inside a
    // room the window still holds, the goal waits unread until they are out on the sidewalk again, with a fresh one.)
    let street = b.d.x < PHASE_INSIDE;
    let out = street && (any(b.a.xy < A.keep.xy) || any(b.a.xy > A.keep.zw));
    let gone = !street && ((A.absent >> min(u32(b.d.y), 31u)) & 1u) != 0u;
    if (out || gone) {
      b.a = vec4f(r.brain.a.xy, b.a.zw);
      b.b.z = 0.0;
      b.d = vec4f(0.0);
      brain[i] = b;
    }
  }
}
