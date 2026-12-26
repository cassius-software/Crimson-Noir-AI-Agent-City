# Crimson Noir OS 0.9.0

A small bare-metal system built to the Crimson Noir OS technical design document (v0.9.0). It boots from a USB stick or
in a virtual machine into a cinematic self-test, and then into a programmable terminal. Everything it may hold is
declared in one locked configuration file.

- **A swarm of 4,096 agents** lives in flat arrays (the Global Matrix). An agent is only an index into those arrays.
  One branch-free kernel updates them all, on the CPU in the bootable image and in WGSL on a GPU in the hosted runtime.
  Both produce the same bits.
- **Containment is arithmetic.**
  - An agent that asks for a privilege its role was never declared with loses its pointer; its row is zeroed on the
    next tick.
  - An agent that fails the same way at the same place too many times has its row flushed to zeros.
  - Memory writes can only land in the agent's own block.
- **The 5-Whys tutorial is the self-test.** A tutor in a business-casual server room asks five questions. Each is
  answered by a check that runs live on screen. The last is a sort of eight files by a fixed network, proved for
  every input. A failed check stops at a hardware-fault screen.
- **The Crimson Terminal** follows: a small Forth over the raw arrays, the kernels, the compute knobs and the locked
  configuration.

Proprietary: Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved. See [LICENSE](LICENSE).

## Screenshots

`tools/boot_test.py` captured these from the bootable disk image in QEMU with OVMF, at 1280x720. The scene is
rendered at 640x360 and scaled 2x.

| | |
|---|---|
| ![The intro: the tutor walks in; the content card](docs/screenshots/01-intro.png) | ![Why 1: the live memory march and the seal](docs/screenshots/02-memory.png) |
| ![Why 2: the scripted run matches the build's fingerprint](docs/screenshots/03-compute.png) | ![Why 3: the containment cage around the looper's trap](docs/screenshots/04-containment.png) |
| ![Why 4: the screen's read-back at the crash cart](docs/screenshots/05-display.png) | ![Why 5: the sort, a comparator mid-swap](docs/screenshots/06-sort.png) |
| ![Self-test passed](docs/screenshots/07-passed.png) | ![The Crimson Terminal: a session, the floor map, the swarm running ](docs/screenshots/09-terminal.png) |

## Quick start

```sh
sh tools/build-image.sh                    # target/image/crimson_noir_os.img and .iso (+ sha256 sums)
python3 tools/boot_test.py target/image/crimson_noir_os.img --wait "SELFTEST PASS" \
  --step "wait:TUTORIAL 6 PASSED" --step 'type:\n' --step "wait:TERMINAL READY" \
  --step 'type:golden\n' --step wait:MATCH --step 'type:halt\n' --step 'wait:POWER OFF' --step exit
sh tools/build-image.sh target/image-aarch64 aarch64-unknown-uefi   # the same for 64-bit Arm, in target/image-aarch64
python3 tools/boot_test.py target/image-aarch64/crimson_noir_os.img --arch aarch64 --wait "SELFTEST PASS"
sh tools/build-image.sh target/image-riscv64 riscv64gc-unknown-none-elf   # the same for 64-bit RISC-V
python3 tools/boot_test.py target/image-riscv64/crimson_noir_os.img --arch riscv64 --wait "SELFTEST PASS"
cargo run --release -- selftest            # the hosted runtime: CPU and GPU, compared word for word
cargo test --workspace                     # 85 tests (set NOIR_REQUIRE_GPU=1 to fail rather than skip without a GPU)
npm run smoke:bridge                       # from the repository root: the bridge against the real host (below)
```

**Requirements**

| Purpose | What you need |
|---|---|
| Build | Rust 1.88 or newer with the `x86_64-unknown-uefi` target (`aarch64-unknown-uefi` for Arm; `riscv64gc-unknown-none-elf` for RISC-V, which has no UEFI target of its own) |
| Make the media | `mtools`, `gdisk` (sgdisk) and `xorriso` |
| Boot test | `qemu-system-x86_64` and OVMF; for Arm, `qemu-system-aarch64` and AAVMF (Debian's `qemu-efi-aarch64`); for RISC-V, `qemu-system-riscv64` (Debian's `qemu-system-misc`) and edk2 (`qemu-efi-riscv64`) |
| Hosted GPU path | Any Vulkan, Metal or DX12 adapter; Mesa's lavapipe works, with no GPU at all |

**Releases**

Pushing a tag that matches `v*` or `stable-*` runs `.github/workflows/build-release.yml`, and the media land on the
tag's GitHub Release. The workflow:
1. builds with the pinned toolchain and every crate from `Cargo.lock`;
2. runs these tests, with the GPU on lavapipe;
3. bakes the image and the ISO;
4. boots both in QEMU with OVMF (the disk image through the tutorial and the terminal to a clean power-off);
5. attaches `crimson_noir_os.img`, `crimson_noir_os.iso`, `BOOTX64.EFI`, the configuration and `SHA256SUMS`.

The aarch64 and riscv64 media are not made by that workflow. The repository's build matrix builds them
(`npm run build:matrix`, targets `uefi-arm64` and `uefi-riscv64`, which bake once), and its workflow,
`.github/workflows/build-matrix.yml`, bakes them a second time from a clean build, compares the bytes, boots each
disk image in QEMU's `virt` machine for its architecture (AAVMF on Arm, edk2 over OpenSBI on RISC-V) through the
same steps, and the ISO to the self-test. On a `v*` tag (not `stable-*`) it attaches `BOOTAA64.EFI` and
`crimson_noir_os-aarch64.img`/`.iso`, and `BOOTRISCV64.EFI` and `crimson_noir_os-riscv64.img`/`.iso` (the build
matrix's names for them) to the tag's release.

The media are reproducible. Every timestamp is the commit's time, the disk's GUIDs and the FAT serial come from the
commit's hash, and the linker writes a hash of the output where it would stamp the build time (`.cargo/config.toml`:
`/Brepro`; without it two builds differed in exactly two timestamps, which is how `v1.0.0-stable-release` and
`stable-beta`, baked from one commit before this fix, came to carry EFI binaries that differ from each other by those
8 bytes). So the same commit, built with the same toolchain, gives the same bytes, and anyone can rebuild and compare
checksums; the release workflow bakes twice from a clean build and refuses a release whose two bakes differ.

A tag push runs the workflow as it is at the tagged commit, so such a tag must point at a commit that has the file.
Tags are pushed from the operator's machine with `publish.ps1` in the repository root.

A release can also be cut without pushing a tag at all. Once the workflow is on the default branch, "Run workflow"
(or the API) with a tag name that does not exist yet bakes the dispatched commit and makes the tag there, as part of
the release; a `title` and `notes` can be given for the new release:

```sh
gh workflow run build-release.yml --ref main -f tag=v1.0.0-stable-release -f title="Crimson Noir OS v1.0.0 Stable Release"
gh workflow run build-release.yml --ref main -f tag=stable-beta -f title="Stable Beta"
```

A dispatch for a tag that exists bakes that tag's commit. An existing release keeps its title and hand-written notes;
only the media's description under the marker is refreshed.

**Writing the media**

> Writing the image erases everything on the target drive. Check the device name twice (`lsblk` lists the drives), because
> a wrong name erases a different disk. Turn Secure Boot back on when you have finished.

- To make a bootable stick, write `crimson_noir_os.img` to it, for example
  `dd if=target/image/crimson_noir_os.img of=/dev/sdX bs=4M`, then boot it on a UEFI x86-64 machine with Secure Boot
  off. The image is unsigned. `crimson_noir_os-aarch64.img` is the same for a 64-bit Arm machine with UEFI firmware
  and ACPI, and `crimson_noir_os-riscv64.img` for a 64-bit RISC-V machine whose UEFI firmware offers a framebuffer
  (see Hardware support below).
- The ISO is hybrid, so it boots from a stick or as a virtual machine's CD.

## What is where

| Path | What it is |
|---|---|
| `containment.nix`, `containment.lock` | The declarative configuration (a strict Nix subset) and the SHA-256 of its canonical form |
| `containment.canonical` | That canonical form, byte for byte (`cargo run -- canonical`); a test holds it equal to the generator, and the host's tests hold its SHA-256 equal to the lock |
| `containment.seal` | The scripted run's ledger head, entry count and weights digest (`cargo run -- seal`): the host keeps for the fleet only the run with this seal; a test holds it equal to the run |
| `crates/noir_core` | The `no_std` + `alloc` core, shared by the image and the hosted runtime (48 unit tests, 21 property tests under tests/) |
| `boot/` (`crimson_boot`) | The UEFI application: its own UEFI bindings, GOP framebuffer, ExitBootServices, a sealed bump allocator, and per architecture (`arch/x86_64.rs`, `arch/aarch64.rs`, `arch/riscv64.rs`) the serial log, the clock, the image's own GDT/IDT, exception vectors or trap vector, and the keyboard (PS/2 on x86-64, the serial console on Arm and RISC-V, decoded in `arch/serial_keys.rs`). The riscv64 layer also carries the PE header that makes a bare-metal build a UEFI application, laid out with `boot/riscv64.ld`, since Rust has no riscv64 UEFI target |
| `src/`, `shaders/` | The hosted runtime (std, wgpu 30, bytemuck, log + env_logger, pollster) and the WGSL kernels; `wire.rs`, `ledger.rs` and `bridge.rs` are the bridge, which only this runtime has (16 tests, and 1 run against a live host) |
| `tools/` | `build-image.sh` makes the disk image and the ISO for any of the three targets; `boot_test.py` boots them in QEMU + OVMF (or AAVMF with `--arch aarch64`, or edk2 on the RISC-V `virt` machine with `--arch riscv64`), follows the serial log, types, and takes screenshots |

The core crate's modules:

| Module | What it does |
|---|---|
| `config.rs` | The configuration parser, validator, lock and generator |
| `matrix.rs` | The Global Matrix, the world, spawning and the scripted self-test run |
| `kernels.rs` | The branch-free hot path: the scalar reference tick, the SIMD tick (four agents a register), the relaxation and the sorting network's comparator |
| `lanes.rs` | The SIMD lane type the tick runs on: SSE2 registers on a hosted x86_64, plain lane loops in all three images (the x86-64 one builds with SSE off) |
| `sort.rs` | The bitonic network and its 0-1 proof |
| `render.rs` | The integer-only rasterizer |
| `scene.rs` | The room, built from the matrix |
| `tutorial.rs` | The 5-Whys film |
| `term.rs` | The terminal |
| `text.rs` | The 8x8 font |
| `system.rs` | The declared allocation |

## The declarative configuration

`containment.nix` declares everything the system may hold: the pool, the world, the memory arena, the loop limit,
the kernels' parameters, the display, the terminal's bounds, the roles and their privileges, and the crates the image
may link. `network = false` is the only value the validator accepts.

**At build time**, both build scripts:

1. parse the file and refuse anything outside the rules;
2. hash its canonical form and compare that with `containment.lock`;
3. run the self-test's scripted swarm on the build machine;
4. compile the result in as constant tables (`locked.rs`).

A changed file fails the build and prints the digest to pin once the change has been reviewed. The image's build
also checks `Cargo.lock`, so it links nothing outside the declared crates.

**At boot**, the image:

1. takes exactly `arenaBytes` from the firmware;
2. writes and reads back every word of it;
3. carves out the declared layout in order;
4. seals its allocator and checks the bytes handed out against the declaration;
5. reruns the scripted swarm, which must match the build machine's proof and fingerprint (`0x83765bab`).

## The kernels

`kernels.rs` and `lanes.rs` contain no `if`, `else`, `match`, `while`, `loop`, `return`, `&&`, `||` or `?`; a test
reads both files to make sure. Every decision is a 1/0 mask folded into arithmetic:
`NewState = CurrentState + (UpdateValue x Mask)`.

The tick runs four agents at a time (`kernels::tick_lanes`): every word of the four rows is a lane of one SIMD register
(`lanes.rs`; SSE2 instructions on x86_64, the hosted runtime and the CI runners; plain loops over four words on the
UEFI target, which is built with SSE off), with the scalar kernel (`agent_tick`) kept as the reference the lanes are
held to bit for bit: the determinism suite's pinned fingerprint, and a fuzz test that ticks adversarial matrices
(masks of all ones, positions that are not numbers, weights at the extremes) through both and compares every word.
The operations that have no exact packed form (the float clamp, `f32 as u32`, the integer division of the reward) are
done lane by lane with the scalar operation itself, so the lanes compute the scalar bits on every input. The Kani
harnesses prove the scalar kernel; the fuzz holds the lanes to it.

The three WGSL shaders are the same arithmetic, line for line, with the same lint (no `if`, `else`, `switch`, loops,
`&&` or `||`). naga validates them without a device.

`cargo run -- selftest` replays the scripted run on the GPU and compares:

- **The scripted run:** the final matrix, every word, and the proof.
- **The routing fields:** relaxed on both, compared cell by cell.
- **A sort of 1,048,576 keys:** the same order on both.

The tests also tick random matrices on both under random knobs, with random requests injected, comparing after
single ticks.

## The tutorial

| Why | The question | The live check |
|---|---|---|
| 1 | Memory | The arena's untouched part is written and read back on screen. A probe allocation is refused, so the seal holds. |
| 2 | Compute | The scripted run of 600 ticks for 4,096 agents is replayed on screen and matched against the factory's fingerprint. |
| 3 | Containment | The rogue's privilege request is dropped, then reaped. The looper is walled in and flushed. Both rows read back as zero. |
| 4 | Display | A test card is drawn on the real framebuffer and read back. |
| 5 | The sort | Eight files are sorted on a table by the 24-comparator bitonic network, one comparator at a time. Then all 256 inputs of zeros and ones are checked (the 0-1 principle). |

- **Skipping:** ESC skips the film, but every check still runs.
- **Failure:** a failed check stops at the fault screen. CPU exceptions and panics end there too, as does any
  allocation after the seal.
- **No allocation:** neither the tutorial nor the terminal allocates. Tests count allocations to prove it, and the
  hosted runtime runs their frames under a sealed allocator.

## The terminal

Type `help` for the basics and `words` for every word. Each line is compiled as one word and run, so loops and `IF`
work at the prompt.

```forth
: fact dup 1 > if dup 1- recurse * then ;   12 fact .
cap-spawn 5 ask 1 tick 5 agent        \ a privilege agent 5 was never declared: its pointer drops
golden                                \ rerun the scripted self-test now, against the build's proof
digest                                \ re-hash the locked configuration: "the lock holds"
map 42 mark go                        \ the floor map, agent 42 ringed, the swarm running at tickHz
```

**What it can reach**

- every array of the matrix: `@a`, `!a`, `#a`, `fill-a`, `count-a`;
- the kernels: `tick`, `route`, `respawn`, `world`, `golden`, and `flush` (zero one agent's block by hand);
- the compute knobs, within the validator's ranges: `loop-limit!`, `step!`, `learn!`, `explore!`, and `locked` to go
  back;
- the locked configuration, read-only: `cfg`, `digest`, `roles`, `params`.

**Its limits**

- `caps` and `role` are read-only.
- Positions are clamped to the floor, and station writes are range-checked.
- `alive`, `doomed` and `walls` are 1/0 masks: only 0 or 1 can be written (the kernels read bit 0 in any case).
- One line may take at most `stepBudget` steps. A tick costs one step per slot, and a pass of the routing relaxation
  costs an eighth of a step per cell of every field. This is the terminal's loop breaker.
- Rule 110, a universal cellular automaton, runs in it, so it is Turing complete within its declared memory.

## The bridge (hosted runtime only)

`CRIMSON_TOKEN=… cargo run -- bridge ws://127.0.0.1:8787` sends the learning of a run to the Phase 12 host
(`npm run serve:net` in the repository root) and brings verified learning back:

1. The self-test's scripted run is recorded as a weight ledger (`ledger.rs`). The kernel changes a weight two ways
   only, a learn when an agent whose role holds `learn` docks, and a wipe when a row is flushed or reaped, and both
   are recorded from outside the kernel, which is unchanged. Each entry is `[kind, tick, agent, station, reward]`,
   linked as SHA-256 of its canonical text and the hash before it. The ledger must fold to the matrix's weights
   exactly before anything leaves the process.
2. A session on the host's ledger door (`crimson.1`, beside the room's `onyx.4`), with a token the host's operator
   minted. Every message is sealed with HMAC-SHA256 under the token, numbered, and bounded. The host checks the
   configuration's canonical text against the digest the operator pinned (`containment.lock`), then replays the fold
   under the containment rules: only roles declared with `learn` learn, every reward is one the kernel can produce,
   every station exists, ticks never go back, the chain links, and the seal names the fold's own head, count and
   weights. It answers `verified`, or `refused` with the reason and a close.
3. The fleet sync: a second runtime, started fresh, fetches the verified weights, checks them itself (their digest,
   their range, and that only learning roles hold any) and adopts them. They must equal the first runtime's, bit for
   bit.

The client is std only (`wire.rs`: RFC 6455, SHA-1, base64, HMAC-SHA256, a bounded JSON reader), so the dependency
list is unchanged. A whole message must arrive within 10 s and carry at most 64 pings, a fetch takes at most one
weight per slot of the pool, and the host's own text is escaped before the terminal sees it (Phase 16). The host
answers whether it kept the run for the fleet (`containment.seal`). It speaks `ws://` to a literal loopback address and nothing else: it looks up no names and has no
TLS. Anything off this machine would reach the host through the operator's reverse proxy, as the room's players do.
`npm run smoke:bridge` runs it all against the real host and then has four tampered ledgers refused over the wire.

## Measured

QEMU 8 with OVMF, q35 machine, TCG (no hardware acceleration):

| Stage | Result |
|---|---|
| Boot checks pass (`SELFTEST PASS`) | 6.8 s |
| Arena march | 16 MiB in 123 ms |
| The film | about 14 frames a second at 1280x720 (rendered at 640x360, scaled 2x) |
| Tutorial passed | 76 s |
| `halt` | powers the machine off through the firmware's runtime services |

QEMU 8.2 with AAVMF (edk2 2024.02), `virt` machine, Cortex-A72, TCG, a 1024x768 ramfb screen; the log reads the
generic timer at 62 MHz there:

| Stage | Result |
|---|---|
| Boot checks pass (`SELFTEST PASS`) | about 7.5 s |
| The self-test's compute run (600 ticks of 4,096 agents) | 1.5 to 1.8 s over eight boots, fingerprint `0x83765bab` as on x86-64 |
| Tutorial passed | about 73 s |
| `halt` | powers the machine off through the firmware's runtime services |

On a desktop, with lavapipe as the GPU, `selftest` takes about 5 s in a debug build.

## Limits and corrections to the design document

These are stated plainly so nobody has to discover them.

**The GPU**

- wgpu does not run on bare metal. The bootable image runs the kernels on the CPU.
- WGSL runs in the hosted runtime, which proves that the GPU computes the same bits.

**Containment**

- "Provable ASI containment" is not something code can deliver.
- What is proved here is narrow: the invariants the tests check (the dropped pointer, the loop breaker, memory
  masking, the sealed allocator, the configuration lock) on this system's own agents, which are arithmetic and not
  intelligences.
- There is no hypervisor and no seL4 proof. "NixOS-style" and "seL4-style" describe the approach (declared, locked,
  least privilege), not those systems.

**Hardware support**

- On x86-64 the keyboard is PS/2 only; USB keyboards work where the firmware emulates PS/2, as QEMU and most PCs do.
- On aarch64 there is no PS/2 controller and the image has no USB stack, so the keyboard is the serial console: the
  UART the firmware's ACPI SPCR table names (a PL011 or an SBSA generic UART), read and written after
  ExitBootServices, where the arrow keys and Page Up/Down arrive as a terminal's escape sequences. A machine without
  that table boots, but has no log and no keyboard; one with device trees only (no ACPI) is the same.
- On riscv64 the keyboard is the serial console too, through the SBI console (the supervisor interface under the
  UEFI firmware: its Debug Console extension, or the older console calls), so it needs no table to find a UART. The
  image is built for a processor with floating point (`riscv64gc`) and needs a UEFI firmware that offers a
  framebuffer (GOP); many RISC-V boards' firmware offers none, and there the image stops with "no graphics output".
  Only edk2 has loaded it; U-Boot's UEFI loader is untried.
- The image has no network, by design, and its configuration refuses one (`network = false`). Only the hosted
  runtime's bridge speaks to anything, and only to this machine.
- Nothing here has been booted on physical hardware: the image is tested in QEMU with OVMF, the aarch64 image in
  QEMU's `virt` machine with AAVMF, and the riscv64 image in QEMU's RISC-V `virt` machine with edk2. The keyboard, the framebuffer and the firmware calls are the standard ones a PC
  (or an Arm server's UEFI and ACPI) provides, but no physical machine has confirmed them.
- The x86-64 image is soft-float, so the renderer is integer-only; the aarch64 image has NEON, the riscv64 image
  hardware floating point, and both draw the same integer frames.
- The firmware watchdog is turned off; the step budget is the only watchdog.

**Looks**

- The rendering is stylized low-poly, not photorealistic.
- "14A" is a content standard the text is written to: mild suspense, no violence. It is self-applied, not a rating
  from a film board.
- No code earns a regulatory approval.

**Trademarks**

- The terminal had another name until Phase 17. That name held a third-party trademark (a film franchise's), so it is
  the Crimson Terminal now, in the program, in these pages and in the screenshot gallery (`docs/ip-audit.md` at the
  repository's root has the detail).

**Licences**

- Crimson Noir OS is proprietary: copyright (c) 2026 Julian Cassius Subban, all rights reserved, under `LICENSE`
  (releases up to v1.0.1-stable-release were MIT OR Apache-2.0 and stay so). Every source file carries the header.
- The image contains no Linux kernel or other GPL code. It is a standalone UEFI program that links only `font8x8`
  (MIT) and `log` (MIT OR Apache-2.0); see `NOTICE.txt`.
- The hosted runtime's dependency closure is about 140 crates, all under permissive licences (MIT, Apache-2.0, Zlib,
  ISC, BSD-2-Clause, Unicode-3.0, Unlicense).
- The image is not signed for Secure Boot.

**Corrections to the document**

- Rust has no garbage collector, so "no GC pauses" is true of any Rust program, not something this design adds.
- The media events the document cites could not be verified, so nothing here depends on them.
