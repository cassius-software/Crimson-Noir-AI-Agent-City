# Nightglass: the product's own explicit GPU interface

Nightglass is how the console's apps, its language and its agents draw. It is an explicit, low-level interface: the
caller asks for an adapter and opens a device, allocates memory and binds buffers and images into it, writes shaders
in Nightglass's own binary form (Lens), builds pipelines from them, records command lists, orders work with barriers
and semaphores, submits to a queue and waits on fences. Nothing happens behind the caller's back, and every rule is
checked: a mistake is refused with a `Fault` that names the object and the rule, before any back end sees it.

The implementation is `src/07_Execute_Actions/terminal/nightglass/`, and its public face is `index.ts`: an app
imports from it and from no other file of the folder. Like the console's other layers the folder imports nothing
from outside itself, names no door to the host (nothing asynchronous, no clock, no randomness, no DOM) and is
deterministic; `airgap.test.ts` pins that. It is built for two back ends:

- **The reference renderer** (`soft.ts`, in the folder): every command run in TypeScript on the host, bit for bit the
  same on every machine. It is what the tests draw with, and it draws for a device whose browser offers no GPU.
- **The GPU back end** (`src/01_Initialize_World/`, outside the folder, beside the page's own GPU code): the same
  commands over the browser's WebGPU, with Lens lowered to WGSL by `wgsl.ts`. The browser job in CI draws the same
  scenes through both and compares them (see The GPU back end).

Where this text says less than the implementation had to decide, the decision is marked **pinned** and a test holds it.

## Names and origin

Nightglass, Lens and every identifier in the folder are the product's own. The design follows the general model that
explicit GPU interfaces share (adapters and devices, memory and resources, binding layouts, pipelines, recorded
command lists, barriers, fences and semaphores), written from that model and from the WebGPU and WGSL standards the
GPU back end runs on. No other interface's headers, specification text, identifiers, enumerant values or sample code
were used. The product claims no conformance to, or compatibility with, any other graphics interface.

## The folder

| Files | What they hold |
|---|---|
| `index.ts` | The public face: every name an app may import, and nothing else. |
| `api.ts`, `fault.ts`, `formats.ts` | The interface's types and the back end contract; `Fault` and its codes; the image formats and their texel arithmetic. |
| `instance.ts`, `device.ts`, `sync.ts` | The way in (`createInstance`), the device, and what every object shares: descriptor readers, lifetimes, fences and semaphores. |
| `memory.ts`, `resources.ts`, `bindings.ts`, `pipelines.ts`, `commands.ts`, `queue.ts` | Memory and binding into it; buffers, images, views and samplers; binding layouts, pools and sets; lenses and pipelines; recording; submission. |
| `order.ts` | The ordering checker (see Ordering). |
| `lens.ts`, `builder.ts`, `verify.ts`, `binary.ts`, `disasm.ts` | Lens: the form and the byte layout of blocks, the builder, the checker, the binary form, the listing. |
| `soft.ts`, `interp.ts`, `raster.ts`, `texture.ts`, `blend.ts` | The reference renderer: the back end, the shader interpreter, the rasteriser, the texture unit, and depth, blending and resolve. |
| `wgsl.ts` | The lowering of Lens to WGSL for the GPU back end: exact where this text pins a result, within a named tolerance where a GPU can only come close. |
| `fuzz.ts` | A seeded generator and the integer programs made from it, which `lowered.test.ts` runs on the interpreter and, lowered, on its WGSL evaluator, and the browser check's `fuzz-int` scene on the reference renderer and on a GPU. |
| `*.test.ts` | The tests; `harness.test.ts` is a fake back end the core's tests drive, and `scene.test.ts` draws whole scenes through `index.ts` as an app would. |

## Objects (`api.ts`)

| Object | Made by | What it is |
|---|---|---|
| `Instance` | `createInstance({ backends, app?, checks?, report? })` | The entry point; lists every back end's adapters, GPUs first. |
| `Adapter` | `instance.adapters()` | A device that can be opened: its kind, limits, features, memory heaps and kinds, queue groups. |
| `Device` | `instance.open(adapter, { features?, limits?, queues? })` | An opened adapter; creates everything else. |
| `Queue` | `device.queue(group, index)` | Runs submitted command lists in order. The reference renderer has one group of one queue (graphics, compute and copy). |
| `Memory` | `device.allocate({ size, kind })` | Bytes of one memory kind. Host-visible kinds are mapped with `map()`. |
| `Buffer`, `Image` | `device.createBuffer/createImage` | Unbacked until `device.bind(resource, memory, offset)`; `device.needs(resource)` says the size, alignment and kinds. |
| `View`, `Sampler` | `device.createView/createSampler` | How a shader sees an image (levels, layers, shape) and filters it. |
| `BindingLayout` | `device.createBindingLayout({ entries })` | The kinds of resource bound at each binding number of a set, and the stages that use them. |
| `PipelineLayout` | `device.createPipelineLayout({ sets, constants? })` | Up to three binding layouts and an inline-constant block. |
| `BindingPool`, `BindingSet` | `device.createBindingPool({ sets })`, `pool.allocate(layout)` | Sets of resources bound together; `set.write([...])` fills them. |
| `Lens` | `device.createLens(words or module)` | A checked shader: a private, frozen copy of what it was handed (the words copied and decoded, a module carried through the binary form), verified; no later change to the caller's object reaches it. |
| `RenderPipeline`, `ComputePipeline` | `device.createRenderPipeline/createComputePipeline` | Every fixed state of a draw or a dispatch. |
| `CommandArena`, `CommandList` | `device.createCommandArena()`, `arena.allocate()` | Recorded work. |
| `Fence`, `Semaphore` | `device.createFence/createSemaphore` | Host-side and device-side completion. |

The device and every object it creates have a `label`, `destroyed` and `destroy()`; destroying an object that queued
work still uses is refused while the instance checks (work a lost device dropped is no longer queued). Destroying the
device frees every object it made and whatever the back end kept for it.

Calls run one at a time (**pinned**): a Nightglass call made while another is still running, from a getter, a Proxy
trap or a `toString` of that call's arguments, is refused with code `state`, so nothing a caller's code does lands
between a call's checks and what it changes. The report callback, and the callbacks of a fence, run once the call
has let go, and may call Nightglass themselves. Each of them runs whatever an earlier one raised, and the first error
one raises is thrown once all have run (from that call, even one whose work is done). What a report raises replaces
its `Fault`, except for a refusal that the app's own code caught inside the call: that code already had the `Fault`,
and what its report raises goes nowhere. Only objects Nightglass made are taken: an `Object.create()` copy or a
Proxy of one is refused with code `invalid` before any of its code runs. A list is read once, its length and each
entry, and that copy is what is checked and used. Whatever a caller's argument raises reaches the caller as a
`Fault`, however it was made.

An image has one or four samples. A four-sample image is only an attachment (color or depth use, one level, one
layer, and `2d` views), of a format whose `multisample` column is true: never a 32-bit float or integer format, so no
resolve ever averages integers. A depth image is copied only into a buffer, at a buffer offset that is a multiple of 4.

### Memory

Four kinds, each on a heap (`adapter.kinds`, `adapter.heaps`):

| Kind | Heap | Holds | Host |
|---|---|---|---|
| `device` | device | any buffer | no |
| `images` | device | images | no |
| `upload` | host | buffers used only as `copy-src` | writes through `map()`, hands them over with `flush(offset, size)` |
| `readback` | host | buffers used only as `copy-dst` | takes the device's writes with `invalidate(offset, size)` after the writing work is done |

Host-visible memory is not coherent (**pinned**): bytes written into `map()` reach the device only at `flush`, and
bytes the device wrote reach `map()` only at `invalidate`. The reference renderer keeps a device copy and a host copy
(and the GPU back end does the same), so a forgotten flush or invalidate shows the same stale bytes on every
back end. A submission sees every flush made before it. `needs()` gives an alignment of 256 for buffers with
`uniform`, `storage` or `indirect` use and 4 otherwise, and of 256 for images; sizes round up to 4.

A resource bound over bytes that an earlier, destroyed resource used starts with contents the specification does not
pin; a resource bound over bytes no resource has used starts at zero (in host-visible memory, with what the host wrote
there and flushed). The reference renderer keeps the old bytes, which is one allowed outcome, and no test may rely on
it.

### Command lists

States: `initial` -> `begin()` -> `recording` -> `end()` -> `ready` -> submit -> `pending` -> done -> `ready` (or
`invalid` after a `once` list ran, or when an object it used changed or was destroyed). A list that is not `once`
may be submitted again each time it is `ready`. Binding state lasts until the next `beginPass` or `endPass`
(**pinned**): draws bind inside a pass, dispatches outside one, and a pass starts with the viewport and scissor
covering its attachments. Barriers, copies, updates and dispatches are outside passes. A viewport follows WebGPU's
rules: at most `imageSize` wide and tall, from -2 x `imageSize` to 2 x `imageSize` - 1 on each axis, and
0 <= near <= far <= 1. A clear colour is four finite numbers, and a float format must hold each channel it has
finitely (**pinned**): a channel that would round to an infinity (a magnitude of 65520 or more for a 16-bit float,
about 3.4028235677973366e38 or more for a 32-bit one) is refused with code `invalid`, as a GPU cannot be handed an
infinite clear value; the largest finite magnitudes are taken. One copy carries 1 to 1024 regions (`COPY_REGIONS` in `commands.ts`, **pinned**). Its
checks on buffer bytes sort and sweep, so they cost about n log n in its regions (and, for a copy into a buffer, in
the rows of regions whose byte spans meet), while image rectangles are compared pairwise under that cap. Two image
barriers of one barrier command never cover the same level of the same layer of one image; that check sorts the
layer ranges level by level, so it costs about n log n in the image barriers times the levels each covers.

The usage scope (**pinned**, checked when the command is recorded, whatever `checks` says): one pass, with its
attachments and every resource every draw in it sees, is one scope; so is each dispatch. A draw or dispatch sees
every binding of every set bound at an index of its pipeline layout (whatever stages the entry lists), its vertex,
index and indirect buffers. Within one scope a buffer (whole) or one level of one layer of an image is either only
read, or only written one way: as storage, or as an attachment (a read-only depth attachment counts as one). Two
storage bindings of one buffer may share a scope; a storage binding beside a uniform, vertex or indirect use of the
same buffer, or an image both attached and sampled, may not (code `invalid`). The work inside a scope has no order
a barrier could set, so no barrier fixes such a conflict: split the pass, or use another level or layer.

## Ordering

Work on a queue starts in order but may overlap, so a command that reads what an earlier command wrote must say so
with a barrier, as must a command that writes what an earlier one read or wrote, and a change of image layout.
`checks` (on unless the instance turns it off) simulates every submission on the device's timeline and refuses one
that leaves a hazard (code `hazard`) or uses an image in the wrong layout (code `layout`). Nothing of a refused
submission runs. With `checks` off the checker does not run and keeps no state.

The checker's model (**pinned**, in `order.ts`):

- It tracks each buffer as a whole and each image by level and layer. For each it keeps the last write (stage and
  access), the stages and accesses that write has been made visible to, the stages that read since, and for an image
  its layout. That state carries over from one submission to the next, and across queues, whether or not the
  earlier work is done: finishing work makes nothing visible.
- A read at (stage, access) is allowed when there is no write yet, or the last write was made visible to it.
  A write needs the same of the last write, and every read since must be ordered before its stage.
- A barrier whose `before` covers a write's stage and access makes the write visible to every (stage, access) of its
  `after`; one whose `before` covers a read's stage orders later work in its `after` stages after that read. `all`
  covers every stage; `any-read` and `any-write` cover every read access (`indirect-read`, `index-read`,
  `vertex-read`, `uniform-read`, `shader-read`, `color-read`, `depth-read`, `copy-read`, `host-read`) and every
  write access (`shader-write`, `color-write`, `depth-write`, `copy-write`, `host-write`). `top` and `bottom` cover
  no stage: they say "wait for nothing" and "nothing waits". Barriers do not chain: a `before` names the write or
  the read itself, and a barrier that only follows another barrier covers nothing.
- An image barrier whose `from` differs from its `to` moves a range from `from` (which must be its layout, or `blank`
  to throw the contents away) to `to`. Its `before` must cover the last write and every read since, and the move is
  then itself the last write, made at its `after` stages with no access and visible to `after`; a later barrier
  covers it when its `before` names one of those stages, or `all` (the one cover of a move whose `after` names only
  `top` or `bottom`). An image barrier whose `from` equals its `to` moves nothing: its layout is checked and it acts
  as a buffer barrier.
- A memory barrier acts on every resource; a buffer barrier acts on the whole buffer, whatever its range.
- Waiting on a semaphore makes every write made up to the submission that signalled it visible to every access of
  the waiting stages, and orders the reads made up to it before them; work after the signal is not covered. A
  semaphore must be signalled by an earlier submission before one waits on it, and each signal is waited on once.
- Host writes made and flushed before a submission are visible to it. `invalidate()` needs every submission that
  wrote the range done (its fence signalled), and the last write made visible to (`host`, `host-read`).
- Inside a pass, the attachments are touched once, when the pass begins. A resource written by one draw and written
  again by a later draw of the same pass is a hazard (a barrier cannot sit in a pass: split it); a write beside a read
  in one pass never reaches the checker, since the usage scope refuses it when it is recorded.
- A command never conflicts with itself. For each access of a command its layout is checked, then its hazard.

What each command touches:

| Command | Accesses |
|---|---|
| `beginPass` | colour attachments: `color`/`color-write`, and `color-read` when loaded with `keep`; resolve views `color`/`color-write`; depth: `depth`/`depth-read`, and `depth-write` unless read-only. Layouts `color`, `depth` (or `depth-read` when read-only). |
| draws | vertex buffers `vertex-input`/`vertex-read`; index buffer `vertex-input`/`index-read`; indirect buffer `indirect`/`indirect-read`; each bound binding at each of `vertex` and `fragment` its layout entry lists: uniform `uniform-read`, storage-read `shader-read`, storage `shader-read` and `shader-write`, image `shader-read` (layout `shader-read`, `general` or for depth `depth-read`), storage image `shader-write` (layout `general`), sampler nothing. |
| dispatches | the bound bindings whose entries list `compute`, at `compute`; an indirect buffer at `indirect`. |
| copies, `updateBuffer`, `zeroBuffer` | `copy`/`copy-read` on the source, `copy`/`copy-write` on the destination; image layouts `copy-src` or `general`, and `copy-dst` or `general`. |

## Lens: the shader form (`lens.ts`)

A Lens module is one shader stage with one entry: its workgroup size (compute), its input and output ports, the
resources it declares, and a body of instructions. Values are SSA: each instruction defines at most one id, defined
once and used only after, in its block or a block nested in it. Mutable state lives in variables (`var`, `get`,
`set`). Control flow is structured: `if` and `loop` hold blocks; `break` and `continue` leave the innermost loop;
`return` ends the invocation; `break`, `continue` and `return` end their block. Apps write modules with the builder
(`lens(stage)` in `builder.ts`), which types every value as it is made and refuses a mistake where it is made.

### Types

`f32`, `i32`, `u32`, `bool`; vectors of 2 to 4 of each (`f32x3`, `boolx2`, ...); and the square grids `m2`, `m3`,
`m4` of f32, stored as columns. Ports are numbers or vectors of numbers (no `bool`, no grid). Resource blocks hold
number types (no `bool`), fixed arrays, a final array without a length (storage only), and nested blocks; their byte
layout is `layoutBlock` (WGSL's host-shareable rules: scalars align 4, `x2` 8, `x3` and `x4` 16; grids as padded
columns; arrays at a stride of their element rounded to its alignment; in a uniform block, and in the inline
constants, as in WGSL's uniform address space, an array starts on a 16-byte boundary and needs a stride that is a
multiple of 16, and a nested block starts and ends on 16-byte boundaries). An app filling a buffer uses the same
function.

### Instructions and their typing

| Op | Operands | Result |
|---|---|---|
| `lit` | components `v` | any value type; f32 components finite and exactly representable; integers in range and never -0; bools 0 or 1 |
| `unary` | `neg` (f32, i32), `not` (bool), `bitnot` (i32, u32), `abs` (f32, i32, u32), `sign` (f32, i32), `floor ceil round trunc fract sqrt rsqrt exp exp2 log log2 sin cos tan asin acos atan saturate` (f32) | same type, per component |
| | `length` (f32 scalar or vector) -> f32; `normalize` (f32 vector) -> same; `any`, `all` (bool) -> bool; `transpose` (grid) -> grid | |
| `binary` | `add sub mul div rem` on numbers of one type, or a vector with a scalar of its kind on either side; `add sub` on two grids of one size; `mul` also grid x grid, grid x column vector, row vector x grid, grid x f32 | numbers: same type; grid x vector: vector |
| | `min max` (numbers, one type); `pow atan2 step` (f32, one type; `step(edge, x)`) | same type |
| | `and or xor` (integers or bools, one type); `shl shr` (integer, then u32 of the same width; the count is taken modulo 32; `shr` of i32 is arithmetic) | same type |
| | `eq ne` (one type, any kind); `lt le gt ge` (numbers, one type) | bools of the same width |
| | `land lor` (bools, one type) | same type |
| | `dot` (numeric vectors of one type) -> scalar; `cross` (f32x3) -> f32x3; `distance` (f32, one type) -> f32; `reflect` (f32 vectors) -> same | |
| `ternary` | `mix(a, b, t)` (f32; t of the type or f32); `clamp(x, lo, hi)` (numbers, one type); `smoothstep(lo, hi, x)` (f32, one type); `fma(a, b, c)` (f32, one type); `choose(cond, yes, no)` (cond bool or bools of the value's width; yes and no one type) | same type |
| `make` | scalars and vectors of one kind whose components add up to the width (or one scalar, repeated); a grid from its columns or from its n x n scalars, column by column | the vector or grid |
| `pick` | a vector and 1 to 4 lane numbers | the scalar or vector of those lanes |
| `lane` | a vector and an i32 or u32 value | the lane, the index clamped into the vector (**pinned**) |
| `column` | a grid and a constant index | the column |
| `cast` | a number or bool, or a vector of them | the same width of another kind: f32 to integer truncates toward zero and saturates (NaN gives 0); i32 and u32 keep their bits; bool to number is 1 or 0; number to bool is "not zero" |
| `bits` | f32, i32 or u32 (or vector) | the same bits as another of the three |
| `in`, `builtin` | a declared input slot; a builtin of the stage | the port's or builtin's type |
| `out`, `position` | a declared output slot and a value of its type; vertex only: an f32x4 clip position | (none) |
| `read`, `write` | a uniform, storage or constants resource and a path of constant field or element indices and value-held element indices (i32 or u32) | the leaf's type; `write` only to a writable storage block, never in the vertex stage |
| `sample` | a float image, a sampler, uv (f32x2), a layer for an array, and an explicit f32 `level`, or none (fragment only: the level from the screen-space rate of change) | f32x4 |
| `texel` | an image, an i32x2 or u32x2 position, a layer for an array, a level | f32x4, u32x4 or i32x4 by the image's kind; f32 for depth; zero outside the image, and at a level or layer outside the view (**pinned**) |
| `put` | a storage image, a position, and a value of its kind's x4 | (none); writes the view's one level and its first layer, nothing outside the image; fragment and compute only |
| `extent` | an image (a level for a sampled one) | u32x2: the size of that level of the view, the level clamped into the view's levels |
| `deriv` | `dx dy width` of an f32 value (fragment only) | same type |
| `var get set` | a variable of a value type (zero unless initialised); reads and writes of it | |
| `if loop break continue discard return` | `if` takes a bool | |

The checker (`verify`) also refuses (**pinned**): an empty block; `flat` on a port that is not passed between
stages (a vertex input or a fragment output), and an integer value passed between stages that is not `flat`; a
`cast` or `bits` to the kind it already has; a key a module object does not have, or one that holds `undefined`;
-0 in any whole-number field (an id, an index, a set or binding, a slot, a path step, a lane, a column, a length);
and a module whose blocks, each counted every time it is reached, hold more than `LENS_LIMITS.blockFields` fields.
The builder copies a block spec within that same bound, and its `finish()` also refuses a module whose binary form
would take more than `LENS_LIMITS.words` words.

The checker also holds a module's variables to `LENS_LIMITS.varBytes` (**pinned**): the bytes of a module's variables,
each counted at roundUp(align, size) of its type (4 for a scalar; 8, 16 and 16 for vectors of two, three and four; 16,
48 and 64 for m2, m3 and m4), at most 8064. Each `var` counts once, wherever it sits and however often it runs, and the
`var` that passes the bound is refused (`variables take N bytes; a module holds at most 8064`), by the builder where it
is made. WGSL caps a function's variables at 8192 bytes, and the GPU back end keeps 128 of them for its 32 loop
counters.

Semantics shared by every back end (**pinned**; the GPU back end keeps each exactly or within the tolerance its
ledger names, see The GPU back end):

- f32 arithmetic rounds to binary32 after each operation; i32 and u32 arithmetic wraps. Integer division by zero
  gives the dividend and the remainder 0; the most negative i32 divided by -1 gives itself (remainder 0). Float `rem`
  is `a - b * trunc(a / b)`. `round` rounds half to even. `fract(x)` is `x - floor(x)`. `min` and `max` give the
  other operand when one is NaN; `clamp(x, lo, hi)` is `min(max(x, lo), hi)` and `saturate` is `clamp(x, 0, 1)`;
  `step(edge, x)` is 1 when `edge <= x`, else 0; `sign` of NaN is 0.
- A value-held index into a fixed array is clamped into it; one into a storage block's final array is clamped into
  the elements the binding holds, and with none a read gives zero and a write does nothing. A value that would reach
  past the bytes a binding holds reads as zero and is not written.
- `discard` makes the invocation a helper: it runs on (so neighbours' rates of change stay right) but writes nothing,
  and its outputs are dropped.
- A `loop` leaves, as if by `break`, after 65,536 iterations of one entry. The reference renderer also stops a
  submission whose work passes its step budget (by default 2^30 steps across all its draws and dispatches: one per
  invocation started, one per instruction each invocation runs, one per loop iteration, one per sample point of each
  2 x 2 quad the rasteriser scans, covered or not, so 4 a quad or 16 with four samples (it scans every quad of each
  fan triangle's bounding box within the attachment, the scissor and the viewport, so a clipped triangle is charged
  once for each triangle of its fan), and one per restart index of an indexed strip) with a Fault of code `bound`;
  the work before the stop stays in memory, no fence is signalled, and the device is lost from then on (as a GPU's
  watchdog resets a device whose work runs too long). A back end refuses a submit either before any of its work
  runs, or by losing the device. A device lost after a submit was taken (a GPU's can be lost while the work runs)
  drops that submit: its fence is never signalled, and its lists and every object they used are let go (the lists
  ready again, the fence no longer waiting), so the fence can be reset and the objects and the device destroyed,
  checks or not.
- Implicit-level `sample` and `deriv` sit at the top level of the body, before any instruction that holds a `return`
  (the rate of change is measured across neighbouring pixels, which must all reach it).
- Outputs never written are zero; a vertex whose position is never written draws nothing.
- Transcendental functions are within the GPU's precision; the reference renderer computes them, and `length`,
  `normalize`, `pow` and `atan2`, in double precision and rounds once. `dot`, the grid products, `cross`, `reflect`,
  `distance`, `mix` (`a (1 - t) + b t`), `smoothstep` and float `rem` round after each step (`distance(a, b)` is
  `length` of the difference rounded to f32); `fma` is the exact `a b + c` rounded once. Subnormals are kept; NaN
  payloads are not, and which NaN an operation gives is not pinned.

### The binary form (`binary.ts`)

Little-endian 32-bit words, beginning with `LENS_MAGIC` and `LENS_VERSION`. `encode(module)` and `decode(words)`
are exact inverses for every valid module that fits in `LENS_LIMITS.words` words (`encode` refuses a larger one, and
so do `createLens` and the builder's `finish()`), and `decode` refuses anything malformed with a Fault of code `lens`
without reading past the words it was given. `decode` reads a private copy of the words, and `decode` and
`disassemble` raise nothing but a Fault of code `lens`, whatever they are handed. `decode` checks the form, not the
types: `verify` checks those, and `createLens` runs it on every module it is handed (on its private copy, as
`disassemble` lists only a checked private copy). The word layout is set out in the head comment of `binary.ts`.
Stages, value types, functions, builtins, formats, resource kinds, sample kinds and image shapes are numbered by
their place in the lists that name them (`STAGES`, `VALUE_TYPES`, `UNARY`, `BINARY`, `TERNARY`, `DERIVATIVES`,
`BUILTINS`, `FORMAT_NAMES`, `RESOURCE_KINDS`, `SAMPLE_KINDS` and `IMAGE_DIMS`, all in `lens.ts` but the formats), so
those lists only ever grow at their ends
(**pinned** by `binary.test.ts`).

## The reference renderer (`soft.ts`)

It runs every command on the host in submission order, at once (a fence signals when `submit` returns). Its
rasterisation rules (**pinned**; the browser check compares the GPU back end's results against them within the
ledger's tolerances, see The GPU back end):

- Clip space keeps w >= 2^-126, -w <= x <= w, -w <= y <= w and 0 <= z <= w (z unclipped with `depth.unclipped`).
  Polygons are clipped against those planes with attributes interpolated in clip space, and drawn as a fan.
- The viewport maps x and y from -1..1 to the viewport (y down), and z from 0..1 to near..far; depth is then clamped
  to the range between near and far.
- Positions snap to 1/256 of a pixel. A pixel is covered when its centre is inside the triangle, with the top-left
  rule on edges. Four-sample images test coverage at the standard positions (0.375, 0.125), (0.875, 0.375),
  (0.125, 0.625), (0.625, 0.875), shade once per pixel at its centre, and average into the resolve view.
- A triangle faces the viewer when its vertices run counter-clockwise as the image is seen (top row first) and
  `front` is `ccw`, or clockwise and `front` is `cw`. Triangle i of a strip uses vertices i, i+1, i+2 (i+1, i, i+2
  when i is odd); flat values come from vertex i.
- An indexed strip restarts, as WebGPU's always do, at index 0xFFFF (`u16` indices) or 0xFFFFFFFF (`u32`), compared
  before the base vertex is added: no triangle uses that position, and the strip begins again at the next one, its
  triangles counted from 0 there. A list, or a strip that is not indexed, never restarts.
- A vertex-rate attribute reads element first vertex + i, or index + base vertex for an indexed draw, not wrapped; an
  instance-rate attribute reads element first instance + instance. An attribute whose bytes lie outside its buffer,
  or whose element is negative, reads zero (an indexed draw can reach both): a stride-0 attribute with a negative
  element reads zero too, though its bytes lie inside the buffer.
- Attributes are interpolated with perspective correction; depth linearly in screen space. Fragments are shaded in
  2 x 2 quads so `deriv` and implicit-level `sample` can take differences across them (fine differences: within the
  row for x, within the column for y).
- The depth test compares the fragment's depth as the depth format stores it (clamped to 0..1, then 16-bit unorm or
  f32), so `equal` matches a surface drawn again; then blending (WebGPU's factors and operations; unorm colours
  clamped to 0..1 before blending; worked in double precision and rounded once to f32), then the write mask.
  Colour components a fragment output does not write read 0, and a missing alpha reads 1. Unorm writes round to
  nearest; sRGB formats encode on write and decode on read.
- Sampling: nearest and linear filters, clamp, repeat and mirror wrapping, mip selection by level with the sampler's
  `mip` filter (`nearest` takes level ceil(lod + 0.5) - 1), levels clamped to lodMin..lodMax and to the view. The
  layer rounds to the nearest (halves up). Only float images are sampled; integer and depth images are read with
  `texel`.
- The contents after an `any` load or store are undefined; this renderer keeps them, and no test may rely on that. Use
  `any` on depth and four-sample attachments that are not read again; a GPU back end keeps them in tile memory.
- Indirect numbers that the same direct command would have refused when recorded are skipped: the command draws or
  dispatches nothing. So is an indirect draw whose first instance is not 0, as WebGPU skips one without its optional
  `indirect-first-instance` feature; a direct draw keeps its first instance.

## The GPU back end

The GPU back end runs Nightglass's commands on the browser's WebGPU. It lives outside the folder, in
`src/01_Initialize_World/` beside the page's own GPU code, and keeps the reference renderer's contract: an app's calls
give the same results on both, exactly where this text pins a result, and within a named tolerance (the ledger below)
where a GPU can only come close. Today only the browser check draws with it; nothing in the page uses Nightglass yet.

| Files | What they hold |
|---|---|
| `nightglassGpu.ts` | The prepare step, the factory, and the device: memory, resources, binding sets, pipelines, submission and loss. |
| `nightglassPlan.ts`, `nightglassEncode.ts` | The planner, which turns a recorded list into WebGPU work once, with no GPU object made, and lays out each submit; the encoder, which replays a submit's plans on one command encoder. |
| `nightglassKernels.ts` | The two kernels that check indirect draws and dispatches on the GPU, written in Lens and lowered by `wgsl.ts`, and their mirror on the CPU. |
| `nightglassFake.node.ts` | A strict fake of WebGPU for the tests in Node: it refuses, as WebGPU does, every call the back end could get wrong, and keeps real bytes. |
| `nightglassScenes.ts`, `nightglassCompare.ts`, `nightglassCheck.ts` | The browser check: its scenes and corpus, its comparisons, and its page. |

### Handing it a device

The host makes the GPUDevice itself (WebGPU's default limits are enough; the browser check asks for
`float32-filterable` and `depth-clip-control` where the adapter has them) and hands it over in two steps:

- `prepareNightglassGpu(device, adapterInfo)` checks once per GPUDevice that it can carry Nightglass exactly, and
  answers `{ refused }` with words a card can show when it cannot, so the host stays on the reference renderer. P0:
  each WebGPU limit the reference renderer's limits rest on is at least what they need (the two offset alignments at
  most 256), and each need lies within WebGPU's defaults, so a device made with the default limits passes. P1: WGSL in
  the shapes the lowering prints compiles with no message and makes a pipeline (a position that may be left unwritten,
  a flat output, `front-facing`, an implicit-level sample and derivatives after a loop whose exit depends on the
  pixel). P2: a viewport reaching past its attachment is taken; a browser that keeps the old viewport rule is refused.
  P3: the stage interface at its two maxima, 16 values, and 15 with `front-facing`. P4: the two check kernels compile.
  P5 never refuses: it finds whether fine derivatives tell the pixels of a quad apart. The step also makes what every
  Nightglass device on that GPUDevice shares: the empty and the hidden group layouts, the empty group, and a zero
  block that is never written.
- `webgpuBackend(facts, options?)` is a `Backend` for `createInstance({ backends })`, with one adapter: named
  `WebGPU: <adapter>` (with `, coarse derivatives` after it when P5 found them coarse); of kind `software`,
  `integrated` or `gpu` by what the browser says of it; with the reference renderer's limits (`SOFT_LIMITS`, the same
  object); with the features the GPUDevice was created with (`float32-filter` for `float32-filterable`,
  `depth-unclipped` for `depth-clip-control`); with a device heap of 1 GiB and a host heap of 512 MiB unless
  `deviceHeap` and `hostHeap` say otherwise, the four memory kinds in the reference renderer's order, and one queue
  that draws, dispatches and copies. Its other options are `name`, `labels` (labels on GPU objects and debug groups),
  `holdLimitMs` (60 s by default), `onLost`, `clock` (what the hold reads time from) and `arithmetic` (`native`;
  `stepwise` is not lowered yet, and the lowering refuses it with code `device`).

Each `open` makes a Nightglass device of its own on the shared GPUDevice. A loss is that device's alone, and the back
end never destroys the GPUDevice; a loss of the GPUDevice itself loses every Nightglass device on it.

What the device does to keep the contract:

- Upload and readback memory never become GPU objects: as in the reference renderer, their bytes are a host copy and
  a device copy, so a forgotten `flush` or `invalidate` shows the same stale bytes. Each buffer in `device` memory,
  and each image, is a GPU buffer or texture of its own, which starts at zero. The heaps are budgets: `allocate`
  refuses past them with code `memory`.
- Every WebGPU call it makes sits inside a validation, out-of-memory and internal error scope. The core refused first,
  so a WebGPU error is a bug of the back end, and it loses the device (with a reason that starts `validation:`,
  `memory:` or `internal:`) rather than draw a wrong picture.
- A recorded list is planned once: a list submitted again is not planned again. Binding state is set lazily: a
  pipeline, group, vertex buffer or index buffer is set only right before a draw that reads it, and only when it
  changed. Each draw and dispatch binds its hidden block at group 3: 208 bytes holding the inline constants and, for
  an indexed draw, the vertex limits that make an attribute past its buffer read zero. A block of zeros, such as that
  of a draw with no constants and no limits, binds the shared zero block.
- A submit is one command encoder and one queue submit, after the queue writes of the uploads that can go first. It
  is either refused before any of its work reaches the queue (code `device`, and the device goes on) or, once a queue
  call has run, the device is lost. Pipelines compile asynchronously: a submit that names one not ready yet is held,
  with the host bytes it reads and the bind groups of its sets taken at once, and every later submit waits behind it;
  a hold longer than `holdLimitMs` loses the device.
- `done` comes once per submit, in submission order, from a promise callback outside any Nightglass call, after the
  submit's readback bytes have landed: copied into staging buffers on the GPU, then merged in command order, the bytes
  of each row only. A loss drops every submit taken and not done, so its fence never signals and the app can destroy
  what it used.

### The ledger

Every pinned rule is exact on the GPU, or approximated within a tolerance the browser check names, or not pinned at
all.

**Exact** (natively, or emulated by the lowering or the back end):

- Integers and casts: i32 and u32 wrap; division by zero gives the dividend and the remainder 0, and the most
  negative i32 divided by -1 gives itself; shift counts are taken modulo 32, and `shr` of i32 is arithmetic; `abs` of
  the most negative i32 is itself; comparisons and bit operations; f32 to i32 and u32 saturate, NaN giving 0; i32 and
  u32 keep their bits; a number to bool is "not zero" (NaN true); an integer to f32 rounds to nearest even.
- f32 rules that do not depend on precision: `min` and `max` give way to a NaN's partner, and the first operand wins a
  tie of signed zeros; `clamp` as `min(max())`, `lo > hi` included; `saturate` (NaN gives 0, -0 stays), `step` (NaN
  gives 0), `sign` (NaN and both zeros give +0); `round` takes halves to even; `floor`, `ceil`, `trunc`, `abs` and
  `neg`; `fract` as `x - floor(x)`; `bits`; the domain edges of the library functions and of `pow`. Each of these
  rules whose result depends on a NaN tests the bits, which no fast-math compiler can fold.
- Indexing and resources: `lane` and value-held fixed-array indices are clamped; a final array is clamped to the
  elements held, with none held reads give zero and writes do nothing, and reads past the binding give zero; `texel`
  reads zero outside the image, the level or the layer, `put` writes nothing outside, and `extent` clamps the level;
  storage images write the view's first level and first layer; a sampler takes a NaN coordinate as 0 and holds
  coordinates to +-2^24, its wrap modes apply, the layer is clamped, and the level is clamped to lodMin..lodMax with
  NaN reading lodMin.
- Control and stages: the loop cap of 65,536 iterations; `return` keeps the outputs written, and outputs never
  written are zero; `discard` makes a helper that runs on and writes nothing; derivatives and implicit sampling at the
  top level; a vertex attribute whose bytes lie outside its buffer, or whose element (index plus base vertex, not
  wrapped) is negative or, unless its stride is 0, at or past 2^32, reads zero; the vertex-index and instance-index
  builtins; flat values from the first vertex; strip order, and restarts (strips only, compared before the base
  vertex); facing and culling, in framebuffer coordinates; the viewport and its depth range.
- Draws and passes: indirect numbers a direct command would refuse are skipped, and so is a first instance other than
  0 and a `dispatch-indirect` past the device's `groups`; draws with zero counts draw nothing; binding state per list,
  cleared at `beginPass` and `endPass`; the constants start at zero, the blend constant transparent black, the
  viewport and scissor over the whole attachment; clears are pre-quantised (WebGPU is handed the value the reference
  renderer's stored bytes decode to), so unorm, 32-bit float, integer and depth clears store its bytes exactly, while
  an sRGB or 16-bit float clear goes through the GPU's own conversion and is held to A6; read-only depth.
- Memory: host-visible memory is not coherent, and the stale bytes look the same; a submission sees every flush made
  before it; copies (within one buffer, and within one level and layer of an image, included), `updateBuffer` and
  `zeroBuffer`; readback bytes after `done`, in command order, with the padding between rows untouched; fresh memory
  starts at zero.
- Calls: calls run one at a time, callbacks run outside calls, and `done` calls come in submission order; the limits
  are the reference renderer's.

**Approximated** (A1 to A26). Units are the format's own: 8-bit steps for unorm and sRGB formats, half-float steps
for 16-bit floats, and depth16 steps. The classes in backticks are the browser check's (see The browser check), and a
scene's tolerance is never wider than its row allows. The rows keep the design's numbers: A18 to A25 are differences
the browser check does not compare, and A23 and A24 pin nothing at all; they keep their rows for the difference the
GPU makes, and are listed again under **Not pinned** below.

| # | Pinned rule | Why the GPU differs | Tolerance in the browser check | Scenes |
|---|---|---|---|---|
| A1 | Rasterisation: coverage at pixel centres with the top-left rule, positions snapped to 1/256 of a pixel, clipping against w >= 2^-126 and the planes | The GPU's sub-pixel precision, tie rule and guard band | Exact on a grid scene, whose every edge lies at least 1/8 pixel from any pixel centre (a test measures each grid scene's shapes). Otherwise outliers only inside the edge mask, at most 1 % of the pixels (2 % with four samples) and 25 % of the mask. A fan drawn with additive 1/255 into r8 is compared at 0 units, so it covers every interior pixel exactly once | quads, facing, triangles, strips, vertex-reach, depth, blend, msaa, sampling, lod, texel-extent, storage, discard-deriv, constants, bindings, indirect, unwritten-position, limits |
| A2 | Interpolation: perspective-correct, worked in double precision and rounded once; the fragment position's z and 1/w | The GPU's interpolators | unorm8 +-1 unit (`u8:1`); f32 abs(g - r) <= max(2^-16 abs(r), 2^-20) (`f32:2^-16,2^-20`); a fine rate of change of values below 1, the difference of two, abs(g - r) <= 2^-15 (`f32:0,2^-15`). `msaa` squares an interpolated position's distance from the pixel's centre, which takes that error to at most 2^-21, far inside its `f16:2` (A5) | facing, triangles, msaa, discard-deriv |
| A3 | Depth: linear in screen space, mapped to near..far, clamped, stored at the format's precision | The GPU's depth arithmetic | depth32f within 2^-20 (`depth32:2^-20`); depth16 +-1 step (`depth16:1`); an `equal` redraw by another pipeline exact, as the lowering marks the position `@invariant` | facing, depth |
| A4 | Blending worked in double precision and rounded once, unorm colours clamped first | The GPU's blend unit (some phone GPUs blend 8-bit colour at half precision) | +-2 units for unorm and sRGB (`u8:2`), +-2 half-float steps for f16 (`f16:2`) | blend |
| A5 | The resolve averages the four samples | The implementation's rounding | +-2 units: `u8:2` for unorm and sRGB, `f16:2` for f16 | msaa |
| A6 | Writes: unorm rounds to nearest, sRGB encodes, f16 rounds to nearest even (attachments and `put`) | The GPU's conversion units | +-1 unit (`u8:1` for sRGB, `f16:1`); the other formats exact | clears, storage |
| A7 | Filtering: linear weights in double precision; sRGB decoded before filtering; a `nearest` mip takes level ceil(lod + 0.5) - 1 | The GPU's sub-texel weights (often 8 bits), its sRGB tables, its rounding at exact half levels | +-2 units (`u8:2`) at an explicit level, which the scene keeps off exact halves; addressing exact | sampling |
| A8 | The implicit level of detail, from fine rates of change | The GPU's own level arithmetic, often per quad | +-2 units (`u8:2`), and up to 1 % of the pixels within one level step (the levels coloured 16 units apart) | lod |
| A9 | f32 rounds after every operation, in chains of products and sums (`dot`, the grid products, `cross`, `reflect`, `mix`, float `rem`, and any `a * b + c` an app writes) | A compiler may contract `a * b + c` into one rounding, and reorder inside a builtin | `chain:k`: for k products summed, abs(g - r) <= (k + 1) 2^-23 times the sum of the terms' magnitudes; float `rem` at quotients away from whole numbers, as `chain:1` | alu |
| A10 | f32 division, and through it `smoothstep` and `normalize` | WGSL allows 2.5 ULP | Division within 3 ULP (`ulp:3`), at divisors inside [2^-126, 2^126]; `smoothstep` within 2^-20 (`abs:2^-20`); `normalize` within A12's bound | alu |
| A11 | `fma` rounds once | WGSL lets it round twice | `fma`: abs(g - r) <= ulp(r) + 2^-24 abs(a b) | alu |
| A12 | `sqrt`, `rsqrt`, `exp`, `exp2`, `log`, `log2`, `sin`, `cos`, `tan`, `asin`, `acos`, `atan`, `atan2`, `pow`, `length`, `normalize` and `distance` are worked in double precision and rounded once | The GPU's precision | `acc:<fn>`: within WGSL's f32 accuracy bound at those inputs (`WGSL_ACCURACY` in `nightglassCompare.ts`, transcribed from WGSL's table: for example `sin` and `cos` absolute 2^-11 on [-pi, pi], `exp` 3 + 2 abs(x) ULP, `log` 3 ULP outside [0.5, 2] and absolute 2^-21 inside, `atan` and `atan2` 4096 ULP, inherited bounds composed by interval arithmetic). Where WGSL bounds nothing (`sin` past pi, an `exp` that overflows) the word is not compared; the emulated domain edges are compared exactly | alu |
| A13 | Subnormals are kept | Several phone GPUs flush them to zero | `sub`: the reference's word, or the word of the same operation with its subnormal inputs flushed to zero, or a zero where either is subnormal | alu, fuzz-int |
| A14 | Comparisons with NaN are false, and `ne` true | A finite-math compiler may fold them; Chrome's WGSL compiler reads f32 `!=` as ordered, false beside a NaN (the browser check found it on SwiftShader) | Exact: the plain comparisons are WGSL's own, and the lowering prints f32 `ne` as `!(a == b)`, which gives IEEE's true. Exact on SwiftShader; no other device has run the check yet | alu |
| A15 | `unorm8x4` attributes read k/255 rounded to f32 | The GPU's attribute conversion | Within 1 f32 ULP of k/255 (`f32:2^-23,0`); `limits` rounds 255 times the value it reads back to k and compares that exactly | vertex-reach, indirect, limits |
| A16 | Fine derivatives: within the row for x, within the column for y | Some drivers compute fine ones as coarse | Exact on SwiftShader. P5 finds coarse ones, and the adapter's name says so | discard-deriv |
| A17 | A triangle with a vertex that wrote no position draws nothing | Emulated: a vertex lens that may leave its position unwritten starts it as NaN, and a live value at the lowest free location as 1 (0 once the position is written); the fragment stage discards where the live value is not exactly 0. Inexact only where an implementation turns a NaN position into a finite one and a pixel centre lies exactly where the unpositioned vertex's weight is 0, or when all 16 locations are taken (the NaN alone) | Outliers only inside the edge mask (`u8:0`, at most 1 %) | unwritten-position |
| A18 | The step budget: work past it stops with `bound`, and the device is lost | The back end counts no steps; work that runs too long is the browser's to stop, and its loss of the GPUDevice loses the device | Not compared; no scene comes near the budget, and the folder's own tests pin `bound` on the reference renderer | - |
| A19 | `allocate` and resource creation refuse with `memory` at once | WebGPU reports running out of memory later | The heaps refuse at once; WebGPU's own out-of-memory arrives as a loss whose reason starts `memory:`. Tested in Node on the fake | - |
| A20 | `lost()` names a loss from the first call after it | WebGPU reports a loss later | Submits made between a loss and its report are never done; `lost()` names the loss once it is reported. Tested in Node on the fake | - |
| A21 | An index list never restarts | WebGPU leaves a list's all-ones index to the implementation | Not compared: no scene puts 0xFFFF or 0xFFFFFFFF in a list | - |
| A22 | Host access to readback bytes while a submission that writes them is in flight | The reference renderer writes them during `submit`; the back end, just before `done` | Not compared: this text calls it a race. The scene checks the order of `done` only | memory |
| A23 | None: the contents of memory a destroyed resource used are not pinned (see **Not pinned** below) | GPU objects start at zero | Not pinned; no scene reads them | - |
| A24 | None: the contents after an `any` load or store are not pinned (see **Not pinned** below) | The back end clears on an `any` load and discards on an `any` store | Not pinned; not read | - |
| A25 | A triangle with a clip coordinate that is not finite | The GPU's clipper | Not compared; no scene makes one | - |
| A26 | The space an sRGB resolve averages in | Implementations differ | +-2 units; a partly covered edge pixel past that counts against A1's edge budget of 2 % | msaa |

**Not pinned** (nothing to match): the contents after an `any` load or store; the contents of memory a destroyed
resource used; NaN payloads; and what a draw gives with a binding set written again while its submit is pending, with
checks off (the back end encodes each set as it was at submit).

### Where WebGPU is stricter than the core

WebGPU refuses some calls, and some WGSL, that the core allows. The back end never makes one: it emulates the core's
rule, or refuses the command first. The strict fake refuses each of these WebGPU calls as WebGPU does, with a test
for each; the WGSL rows are held by the lowering's tests (the checker of `lowered.test.ts` refuses what WGSL refuses)
and by the corpus the browser check compiles, and the viewport row by P2.

| WebGPU refuses | The core allows | The back end |
|---|---|---|
| A copy from a buffer into itself | Disjoint regions of one buffer | Each region, in chunks of at most 4 MiB, through the submit's scratch region of a work page: into scratch, then out |
| A copy between images with one level and layer as both source and destination | Disjoint rectangles of one level and layer | Tile by tile, at most 1024 on a side, through a pooled scratch image of the image's own format |
| A copy of part of a level of a depth image | Any rectangle of a depth image copied into a buffer | Into readback memory: the level whole into staging, and the merge picks the rows out. Into a device buffer: the level whole into scratch, then each tile through a colour scratch image of the texel's bytes (`rg8` for depth16, `rgba8` for depth32f) |
| A `bytesPerRow` that is not a multiple of 256 | Any `rowBytes` for a region of one row | `bytesPerRow` left out for one row |
| A direct draw with a zero count whose range passes its buffer | Zero counts are not checked against buffers | The draw is dropped |
| A group, vertex buffer or index buffer set in a pass that conflicts in the usage scope, though no draw reads it | Only what draws see is in the scope | Lazy binding |
| An index of the pipeline layout with no group set | Sets no lens reads may stay unbound | Each pipeline gets its own layout: the sets its lenses read, the empty group at the other indices, and the hidden block at 3 |
| A 13th uniform buffer in a stage; a 9th dynamic one | `stageUniforms` 11; `dynamicUniforms` 8 | The hidden block is the 12th, and it is not dynamic |
| A storage binding smaller than one element of a WGSL array without a length | A binding that holds the fixed part of a block only | Such a block is lowered as raw `array<u32>` words |
| WGSL storage access that differs from the layout entry | A lens's read-only block on a `storage` entry | The access comes from the entry's kind, never from the lens |
| A strip index format that differs from the draw's | One strip pipeline for u16 and u32 indices | A `uint16` variant and a `uint32` one, made the first time a draw needs it; the restarts are then WebGPU's own |
| A buffer layout with no attributes and a stride, checked against the buffer | Nothing checks a buffer no attribute reads | A stride of 0 |
| A colour slot with a write mask and no shader output, or an output of another kind | An output a slot of mask 0 does not take | Each output shaped to its slot's kind and to four components; one that meets no attachment of its kind is left out |
| Read-only depth with load or store operations | Read-only depth with `keep` and `keep` | The operations left out |
| WGSL constant expressions that overflow, divide by zero, make a NaN or an infinity, or shift by 32 or more; the literal `-2147483648i` | Literal operands | Every literal is a `let`; an f32 that is not a whole number below 2^24, and the most negative i32, are `bitcast`s of u32 `let`s |
| WGSL's derivative uniformity check | Lens's own top-level rule | A fragment module with a derivative or an implicit-level sample starts with the directive that turns WGSL's check off |
| A function's variables past 8192 bytes | At most 8064 bytes of a module's variables (`varBytes`) | The lowering's 32 loop counters take the other 128 |
| A viewport past the attachment, in an older browser | WebGPU's current rule | P2 refuses such a browser |

Where browsers might read a WebGPU rule in two ways, the back end takes a form both readings accept: trailing empty
colour slots trimmed on both the pass and the pipeline, and attachments and storage images bound through views of
one level and one layer of dimension `2d`. Where the core already keeps WebGPU's rule (copy offsets, sizes and row
alignment; index and vertex offset alignment; binding offsets and sizes; depth images copied only into buffers; no
copies of four-sample images; formats kept by image copies; the formats that take four samples or storage use; no
writable storage in the vertex stage; min and max blends with the factor `one`; colour bytes per sample; attachments
of one level and one layer; `front-facing` counted among the 16 inter-stage values; workgroup sizes and counts), the
fake enforces it too, so the two stay aligned.

Where WebGPU is looser than the core, the back end and the lowering emulate the core's rule:

- **Indirect work.** Before a render pass with indirect draws, one compute pass runs the draw kernel over every
  indirect draw of the pass. It reads the app's numbers (through a binding of at most 128 MiB of the app's buffer) and
  writes checked ones into a slot page: the same numbers with the first instance 0, or zeros for a draw the reference
  renderer skips, which WebGPU accepts and draws nothing for. WebGPU then draws from the slot page, never from the
  app's buffer. An indirect dispatch is checked the same way by the dispatch kernel, right before it, and a count past
  `groups` gives zeros. The usage scope keeps the render pass from writing a buffer it draws from, so the kernels read
  what the draws would have read. The kernels are Lens modules, lowered like any app's; the tests run them on the
  reference renderer and hold them to `indirectVerdict()`, and it to the reference renderer's own skips.
- **Vertex attributes.** The vertex entry reads zero in place of an attribute the reference renderer reads none for,
  by the limits in the draw's hidden block.
- **Unwritten positions.** The NaN position and the live value at a free location (A17). A pipeline with no fragment
  lens whose vertex lens carries the live value gets an empty fragment stage to discard through.
- **Rules WGSL leaves open.** NaN, signed zeros, roundings and the library functions' edges are worked on the bits
  in the lowering (`wgsl.ts` says how), and f32 `ne` is printed as `!(a == b)` (A14).

One case is refused rather than emulated, on purpose: WebGPU refuses a draw or dispatch two of whose storage bindings,
in one shader stage, cover the same bytes of one buffer with either of them writable, or the same level and layer of
one image as storage images, while the core lets such bindings share a usage scope. A submit whose lists hold such a
draw or dispatch is refused before any of its work runs, with code `device` and words that say the WebGPU back end
does not support it yet. No scene asks for one.

### The browser check

`tools/browser/nightglass.mjs` runs every scene of `nightglassScenes.ts` twice: with the GPU back end in headless
Chrome on its software WebGPU adapter (SwiftShader), and with the reference renderer in a Node worker. It also
compiles the corpus (every pipeline the scenes make, a module per instruction family, the lowering's goldens, modules
at Lens's bounds, fuzzed modules and the two kernels), and any compiler message fails the check. CI's browser job runs
it on its first shard (`page-nightglass`); a scene may take 20 s, and the whole run 120 s. Each scene names in its
`rules` the pinned rules it exercises and its A-numbers, and compares under the classes of `nightglassCompare.ts`:

- A picture: every channel within its class, `exact` (the stored bits), `u8:k`, `f16:k`, `f32:rel,abs` (abs(g - r) <=
  max(rel abs(r), abs)), `depth16:k` or `depth32:abs`. The pixels outside it are the outliers. They must all lie
  inside the edge mask (the pixels whose 3 x 3 neighbourhood in the reference spans more than 4 times the class in
  some channel, grown by one pixel), and number at most the scene's edge budget of all the pixels (0 on a grid scene,
  so its coverage is exact; 1 %, or 2 % with four samples) and at most 25 % of the mask. `lod` also lets up to 1 % of
  the pixels differ by one level step.
- A word: `exact` (bitwise, so -0 and +0 differ), `nan` (any NaN), `ulp:k`, `abs:e`, `chain:k`, `fma`, `sub` and
  `acc:<fn>`, as the ledger gives them.
- Zero WebGPU errors: none in any scope and no uncaptured one. That is the evidence that the core refused first.

A part of a scene that needs a feature the adapter may lack is drawn only on a device that has it, into pictures of
its own. The page opens the device with every such feature the adapter offers, and the check leaves those pictures
out, and names them, only on an adapter that does not offer the feature: where the adapter offers it, they are
compared, so a page that did not open the device with it fails. The `depth` scene's two unclipped pictures need
`depth-unclipped`, which SwiftShader offers, so they are drawn and compared there.

One deferral is kept, on SwiftShader alone: `texel-extent` (`DEFERRED` in `nightglassCheck.ts`, with its evidence).
Through a view whose base level is above 0 and which holds more than one level, SwiftShader's `textureLoad` reads the
wrong level, and a plain WebGPU page with no Nightglass in it shows the same. It changes words 18 and 19 of the
scene's 82. The check holds those two to the reference's value or the known wrong one, and compares every other word
and picture of the scene as on any other adapter. The rule stays pinned exactly, the back end carries no workaround
for one software adapter, and the scene counts on every other adapter. So far the check has run only on SwiftShader:
no real GPU or phone has run it yet. `--serve` serves the same page to a phone's browser (the manual says how).

## Limits

The reference renderer reports limits within WebGPU's defaults, so a device opened with the default limits gives them,
and the GPU back end reports the same limits, so an app that runs on one runs on the other: images up to 8192
pixels and 256 layers, three binding sets of up to 16 bindings, 64 KiB uniform and 128 MiB storage bindings at 256-byte
offsets, 11 uniform bindings in a stage, 8 vertex buffers with 16 attributes and strides up to 2048 bytes, 16 values
between stages (a fragment lens that reads `front-facing` uses one of the `interStage` values, so its vertex lens passes
at most 15), 8 colour attachments taking at most 32 bytes per sample together (`colorBytes`, counted slot by slot by
`colorBytes()` in `formats.ts` with WebGPU's per-format costs and alignments: each format first rounds the count up to
its channel bytes, then adds its texel bytes, 8 for the four-channel 8-bit formats; a render pipeline's colour outputs
are held to it too), 128 bytes of inline constants, 256 invocations per workgroup (256 x 256 x 64 at most along each
axis), 65,535 workgroups per axis, 256 MiB buffers and allocations, 4096 allocations, 256-byte copy rows, and 64 KiB per
`updateBuffer`. Its two heaps hold 1 GiB each unless `softBackend({ heap })` says otherwise. Three limits are below
WebGPU's defaults: `sets`, 3 where WebGPU's is 4, as the back end keeps the fourth set for its own block; `bindings`, 16
where WebGPU's is 1000; and `stageUniforms`, 11 where WebGPU's is 12, as the back end keeps one uniform binding in each
stage for that block, which carries the inline constants. The others are WebGPU's defaults where WebGPU has the limit,
and Nightglass's own where it has none (the inline constants, allocations, copy rows and `updateBuffer`). A device may
ask for lower limits when it opens, except the two alignments (`offsetAlign`, `copyRowAlign`), which may only be raised
to a multiple of the adapter's. Lens's own bounds are `LENS_LIMITS`.

## Not yet

Slice 1, the core, Lens and the reference renderer, is done. Slice 2, the GPU back end and its browser check, is done
too, with the amendments above that let every back end keep the same rules (11 uniform bindings in a stage, the bytes
of a module's variables, `front-facing` among the inter-stage values, and the contents of memory a destroyed resource
used). Left open from it: stepwise arithmetic (planned to make A9 and A14 exact under any compiler), the draws whose
storage bindings WebGPU refuses as aliasing, and a run of the browser check on a real GPU and on phones. Next is slice
3: the host hands Nightglass the page's own device, surfaces give each console pane a ring of images presented by the
host, and the app kit is what every console app draws its interface with. Cube and 3D images, comparison samplers,
anisotropic filtering, lines and points, stencil, depth bias, timestamps and occlusion queries, workgroup memory and
atomics, and a text form of Lens with a language that compiles to it, come after.
