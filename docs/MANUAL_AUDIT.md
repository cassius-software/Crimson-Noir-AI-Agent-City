# The manual, checked against the code

This page records an audit of `MANUAL.md` (7,634 lines), `README.md` and the documents under `docs/` against the
repository, made on 2026-12-16 at main `876ad03`. It says what was run and what each run printed, what was found
wrong and corrected, which sections were read sentence by sentence, and what nothing here shows. It also describes
the check that came out of the audit and now runs with the suite, so the part a machine can keep true stays true.

The audit was asked for by a long plan pasted into the project that day. The plan was treated as input to verify,
not as orders: what it names that the repository does not have is listed near the end.

## The check that stays

```
node tools/verify/manual_refs.mjs             # one line per document; exits 1 on a name that leads nowhere
node tools/verify/manual_refs.mjs --sections  # the section table below, from the manual as it stands today
node --test src/manualRefs.test.ts            # the same check, eight tests, part of npm test
```

`tools/verify/manual_refs.mjs` reads thirteen documents (the manual, the README, this page and ten pages under
`docs/`) and holds four things:

1. **Every file a document names exists.** A backticked span or a line of a fenced block that names a file must lead
   to a tracked file: by its exact path, under `src/` or `tools/`, or as the end of a tracked path. A name with a
   source extension always counts as a file; a name with a data extension (`.json`, `.md`, `.png` and the like)
   counts only when it carries a folder. Six names are files a build makes and nobody commits; each is allowed by
   name with its reason (`GENERATED`), and the test fails if one of them becomes a tracked file or stops being used.
2. **Every `npm run` script a document names is in `package.json`.**
3. **Every address option in the manual's "URL options" section is read by a source file**, as the first argument of
   a call.
4. **Every console command in the `CORE` list of `terminal/commands.ts` is written up in the manual.**

What it does not do: it checks that names lead somewhere, not that sentences are true. A number, a behaviour, an
"always" or a "never" is held by the test named beside it in the tables below, or by nobody.

Other tests already read the manual for their own subject: `supportTable.test.ts` writes and checks the section
"What is proven on which platform" from `tools/verify/support.json`, and `compliance.test.ts`, `licenceGate.test.ts`,
`buildMatrix.test.ts`, `webApp.test.ts`, `nativeRunner.test.ts`, `zeroTrust.test.ts`, `progress.test.ts` and
`conduct.test.ts` each read it too.

## What was run

Node 22.23.5 and npm 10.9.9 in a Linux container, on main `876ad03` before any edit.

| Command | Exit | What it printed |
|---|---|---|
| `npm run lint` | 0 | 5 warnings, no error (three `react(only-export-components)`, two `no-useless-escape` in a test) |
| `npx tsc -b` | 0 | nothing |
| `npm test` | 1 | `# tests 5813`, `# pass 5786`, `# fail 15`, `# skipped 12`, 270 s |
| `npm run build` | 0 | `dist/index.html  12,932.01 kB │ gzip: 7,598.07 kB` |
| `npm run smoke:net` | 0 | `smoke: every crafted packet was refused instantly; the truth never moved` |
| `npm run smoke:bridge` | 0 | `bridge smoke: every check held` |
| `npm run verify` | 0 | `fvps_smt: every theorem proved` (15 theorems), 16 Kani harnesses each `proved`, `FVPS (all): every proof holds` |
| `node tools/license/headers.mjs check` | 0 | `license-headers: 936 files checked, 0 without their header` |

`npm run verify` needs three things a fresh machine lacks, and says so one by one before it exits 1: the Python
package `z3-solver`, the Rust target `wasm32-unknown-unknown`, and `cargo kani` at the version CI pins (0.68.0). The
row above is the run with all three installed; it took about 27 minutes, nearly all of it Kani.

### The fifteen failures

None comes from this audit's change, and all fifteen fail the same way in main's own CI (job `page` of the ci run on
`876ad03`). Each belongs to a pull request that was open on the day of the audit.

Ten tests of `terminal/lessons.test.ts` (3196, 3205, 3212 to 3217, 3220, 3221) and one of `terminal/oslayer.test.ts`
(4395) fail on one line of lesson 13, which pinned 67 programs in `/bin`; pull request #183 added `/bin/cns`. Pull
request #190 answers it.

```
not ok 3196 - every line a lesson asks for prints what the lesson says, alone and after every lesson before it, twice, with and without a city
  location: 'src/07_Execute_Actions/terminal/lessons.test.ts:88:1'
  error: |-
    the console alone, a fresh console, lesson 13 try 1: ls /bin | wc -l
    [out] 68
not ok 4395 - the console lessons run the same with the operating layer on: every line each lesson asks for gets its yes (the shell lessons' lines through the shell), and all are marked finished
  location: 'src/07_Execute_Actions/terminal/oslayer.test.ts:1395:1'
  error: |-
    lesson 13 try 1: ls /bin | wc -l
    not yet: that is the line, but it did not do what this lesson expects (tutorial hint says what it needs)
```

One test of `src/licenceGate.test.ts` (5638) fails: a merge left it with one assertion twice, the first expecting
six third-party directories and the second seven, and the repository has seven. The gate itself passes
(`node tools/license/gate.mjs` prints `0 wrong, 1 open`). The thread that works on the default model has the test.

```
not ok 5638 - the repository passes the gate: every crate, every name, every picture and third-party directory
  location: 'src/licenceGate.test.ts:43:1'
  error: '{"crates":550,"lockfiles":6,"texts":1008,"assets":36,"thirdParty":7}'
```

Three tests of `src/supportTable.test.ts` (5750, 5751, 5754) fail because the table's row for the browser step
quotes a line of `.github/workflows/ci.yml` that has since changed, and because `model-ladder.yml` is a new workflow
the table has not read. Pull request #188 answers both.

```
not ok 5750 - the support table holds: every proof it names is still in the repository, and every target the build matrix builds has a row
  location: 'src/supportTable.test.ts:49:1'
    +   'runs ci-browser, line 1 of by: no line of job browser in .github/workflows/ci.yml holds "sh tools/selfheal/checks.sh page-build page-browser ${{ matrix.shard == 2 && \'page-kernels\' || \'\' }}": the check was renamed, moved or removed, so read what shows this now and correct the row',
not ok 5754 - a "yes" rests on a workflow that runs for pull requests or on main
  location: 'src/supportTable.test.ts:407:1'
    a new workflow is read here by hand before the table rests on it
    +   'model-ladder.yml',
```

## What was wrong, and is corrected

| Where | What it said | What the code says | Now |
|---|---|---|---|
| `MANUAL.md`, quick start | `npm test` runs 1,316 tests | The suite declares 5,813 | The line names no count, since a count in a comment is stale after the next pull request |
| `README.md`, the action gate | twelve checks under four laws | `ring0Gate.ts` `CHECKS` has fifteen entries, and the manual already said fifteen | fifteen |
| `README.md`, post chain and "Not built" | no ambient occlusion is built | `postfx.ts` builds it for Ultra and Peak, and the manual's "Ambient occlusion" describes it | The post chain line says where it is built and where it is left out; the "Not built" list no longer names it |
| `docs/joint-bridge-spec.md` | the engine at *src/engine.ts* | There is no such file | `src/07_Execute_Actions/engine.ts` |

Noted and left as it is: the README gives the crowd shader's workgroup size as 128, which is true of the full kernel;
the narrow and lite kernels use 64, as the manual says.

Everything else the machine check read held: 459 files named by the manual and 309 by the eleven other documents
read on the day, 17 npm scripts, 40 address options and 56 console commands, with none that leads nowhere.

## The sections of the manual

One row per `##` section, as `--sections` printed it on the day. "Source files" are the files the section names;
"test files" are the tests that stand beside those sources, or that name a tool the section names; the last column
counts the tests those files declare. A row says where to look, not that every sentence of the section has a test.

| Section of MANUAL.md | Lines | Source files it names | Test files beside them | Tests those declare |
|---|---|---|---|---|
| Controls | 70–231 | 6 | 3 | 50 |
| URL options | 232–272 | 0 | 0 | 0 |
| The city | 273–677 | 18 | 13 | 213 |
| The surveyed map | 678–815 | 15 | 11 | 152 |
| Ghost view | 816–832 | 1 | 1 | 10 |
| Rain mode | 833–853 | 5 | 2 | 17 |
| Ghost-mode collision | 854–957 | 9 | 11 | 133 |
| First person | 958–980 | 2 | 1 | 13 |
| Headsets (WebXR) | 981–1073 | 2 | 2 | 52 |
| Split screen | 1074–1113 | 3 | 3 | 34 |
| Onboarding and the spatial HUD | 1114–1583 | 29 | 30 | 453 |
| The character customizer | 1584–1946 | 11 | 5 | 114 |
| The ethical kernel | 1947–2186 | 27 | 17 | 298 |
| Ring-0 console | 2187–2742 | 15 | 11 | 150 |
| The operator's progression | 2743–2798 | 4 | 4 | 69 |
| Talking to people | 2799–2959 | 5 | 3 | 83 |
| Recruitment | 2960–4350 | 57 | 54 | 1072 |
| The cinema camera | 4351–4398 | 2 | 1 | 25 |
| Golden-hour volumetrics | 4399–4406 | 0 | 0 | 0 |
| Hardware (Universal HAL) | 4407–4469 | 3 | 3 | 88 |
| Robots (the joint bridge) | 4470–4547 | 6 | 6 | 85 |
| Autoscaling | 4548–4738 | 2 | 3 | 114 |
| Spatial audio | 4739–4789 | 3 | 4 | 99 |
| Networking | 4790–5069 | 23 | 32 | 381 |
| Layout (causal order) | 5070–5094 | 181 | 111 | 1984 |
| Vehicles | 5095–5270 | 13 | 13 | 156 |
| The Windows app | 5271–5333 | 10 | 5 | 81 |
| The build matrix | 5334–5436 | 14 | 10 | 168 |
| The current build | 5437–5549 | 9 | 6 | 132 |
| On an iPhone (the web app) | 5550–5692 | 4 | 7 | 119 |
| On NixOS | 5693–5937 | 6 | 3 | 44 |
| When the city cannot start or stops | 5938–6088 | 11 | 14 | 207 |
| Constraints | 6089–6178 | 20 | 32 | 406 |
| Brand | 6179–6194 | 7 | 2 | 28 |
| Licensing | 6195–6289 | 9 | 10 | 186 |
| What is proven on which platform | 6290–7038 | 14 | 25 | 502 |
| Browser support and what is verified | 7039–7323 | 19 | 50 | 798 |
| Formal verification, self-healing CI and telemetry (Phase 18) | 7324–7403 | 13 | 9 | 123 |
| History | 7404–7635 | 26 | 28 | 372 |

234 different test files in all; a file named in two sections is counted in both rows. Two sections name no source
file: "URL options" (its options are held by the third check above) and "Golden-hour volumetrics" (one paragraph
that describes the effect and names no file).

## Three sections read sentence by sentence

These are the sections the collision work rests on. "Holds" means the constant or the rule was read in the source on
the day and a test that pins it was found and passed in the run above.

### Ghost-mode collision

| The manual says | Where the code holds it | The test that pins it |
|---|---|---|
| Street furniture is in the physics world as sensors, one compound per 80 m tile, a hundred for the city in place of 4,599 colliders | `physics.ts` | `physics.test.ts` |
| On foot you walk through a car, parked or rolling: your capsule and a chassis never pair | `collision.ts` `COLLISION.avatarThroughCars`, `AVATAR_GROUPS` | `vehiclePassThrough.test.ts` "the avatar on foot walks straight through a parked car", `sanctuary.test.ts` "a parked car: the avatar walks through it, never shielded, never nudged" |
| The Sanctuary turns you into a sensor when a moving car is about to reach you, or when you come within 0.3 m of one | `sanctuary.ts` `CLOSE = 0.3` | `sanctuary.test.ts` "a car pulling away shields a person once their centre is within 0.3 m of its footprint" |
| A moving car over a solid person is an impact to the audit; a parked car neither shields nor nudges | `ring0.ts` | `ring0.test.ts` "IMPACT: a solid person inside a moving footprint", `sanctuary.test.ts` "a car respawned on top of a standing person neither shields nor moves them" |
| Cars pass through cars: 10 m/s through a parked car, the same line within 0.05 m and speed within 0.05 m/s, lift under 0.02 m, and a wall still stops it | `collision.ts` `VEHICLE_CHASSIS_GROUPS`, `WHEEL_RAY_GROUPS` | `vehiclePassThrough.test.ts`, five tests |
| Six layers, one rule; `canCollide` answers −1 or 0 with no branch, the same either way round | `collision.ts` `LAYER`, `canCollide`, `COLLIDERS` | `collision.test.ts` "the one rule, branchless", "the words the realm builds with say what the rule says, pair by pair" |
| A wall stops a car inside 0.15 m at the speed cap, restitution 0, friction 0.4, no damage model anywhere | `collision.ts` `WALL_CONTACT` | `wallContact.test.ts`, `collision.test.ts` "wall contact: a dead stop and a slide on every chassis, no damage model anywhere" |
| One face, one contact: a box standing inside another is clipped | `physics.ts` `solidBoxes` | `solidBoxes.test.ts`, three tests |
| The code dissolve: 0.25 m reach, 0.35 s release, a clear core from 0.85 m to 2.2 m, view-only | `dissolve.ts` `DISSOLVE`, `codeDissolve.ts` `CODE_DISSOLVE` | `dissolve.test.ts`, `codeDissolve.test.ts` |
| The passage envelope: up over 0.12 s, held 0.2 s, down over 0.55 s | `contact.ts` | `contact.test.ts` |

All ten hold. What the section itself says is unverified stays so: how the dissolve and a wall contact look on a real
GPU.

### The ethical kernel (to "The physics realm")

| The manual says | Where the code holds it | The test that pins it |
|---|---|---|
| The envelope is `v·latency + v²/2a` plus a 1.5 m standoff | `laws.ts`, `civic.ts` `KERNEL` (standoff 1.5, sensing latency 0.1, emergency deceleration 7.5) | `laws.test.ts` "stopping distance: sensing latency plus v²/2d, never negative", "First Law, forward" |
| The car a person sits in passes through people; every scripted, AI-driven or empty car still stops | `laws.ts` (the seated source), `vehicles.ts` | `laws.test.ts` "the car a person is seated in is not held for people", `vehicles.test.ts`, `simCore.test.ts` "the crowd's reading stops a scripted car beside it and not theirs" |
| The GPU measures, for each car, the nearest pedestrian in its steering-bent corridor ahead and behind, where they stand, where their walk will have them, and round the corner an AI car's ring turns next | `crowd.wgsl` `corridorGap`, `vehicles.ts` `corridorDistance`, `tracks.ts` `turnAhead` | `crowdCompute.test.ts` "corridorGap matches a brute-force drive of the bicycle model", "the GPU corridor is the avatar corridor Fleet measures on the CPU", `wgslHost.test.ts` "a car is told of the person about to walk into its path", "a car whose route is known is told of the person standing round the corner it turns next" |
| A stale reading only brings a person nearer: the car's odometer, a 3 m/s walk and the 30 m range | `simCore.ts` | `simCore.test.ts` "a stale reading is aged on the realm clock", "aging, the walk term", "aging credits the distance a car actually drove" |
| A sensor silent for over a second vouches for nobody; a lost sensor halts the realm; a car moved by `recover` holds | `simCore.ts` `CROWD_STALE_S = 1.0` | `simCore.test.ts` "a sensor silent for over a second vouches for nobody", "a lost sensor halts the realm", "a car moved by recover vouches for nobody" |
| The Sanctuary flips a person Solid to Sensor, nudges aside and never through a wall; a car pulling away never nudges | `sanctuary.ts` | `sanctuary.test.ts`, 23 tests |
| Wheel rays ignore sensors, so a car never rides over anyone | `vehicles.ts` | `sanctuary.test.ts` "the wheels of a sedan must not roll over a shielded person" |
| Nobody steps into the path of a car that could not stop for them; a person who walks into a car is set back at its side; only a body closing on a person pushes them into a stagger, once; the car you sit in does not even do that | `crowd.wgsl` (the wait and the contact block of `simulate`) | `wgslHost.test.ts` "nobody steps into the path of a car that could not stop for them", "a touch is the car's doing only where its body closes on the person", "a car that passes through people ... pushes, staggers and turns back nobody", `crowdSoak.test.ts` "traffic: 48 cars on their rings and 500 people" |
| The pass outlives the seat until the car has stood 1.25 s with nobody within 0.6 m | `vehicles.ts` `PASSAGE_SETTLE`, `PASSAGE_CLEAR` | `vehicles.test.ts` "a car left parked goes on passing through people" |
| The audit: thirteen shapes a rig, ids from 1000, a panic over 100 m/s, a clamp over 50, a 1.85 m watched perimeter | `ring0.ts` `RING0`, `ragdollRealm.ts` `PERSON_ID_BASE` | `ring0.test.ts`, 30 tests |
| The action gate's fifteen checks under four laws | `ring0Gate.ts` `CHECKS` | `ring0Gate.test.ts` |
| A lane: 4,096 instructions a tick, 256 characters, 256 KiB, 32 frames | `noirscript/vm.ts` `LANE_LIMITS` | `lanes.test.ts`, `noirscript/vm.test.ts` |

All twelve hold as written. Two notes:

- **The safety nudge was real, and measured; the collision work that followed this audit removed it from the
  street.** Before that work, with 48 cars on their rings and 500 people (seed 11, one step of readback latency),
  6,000 ticks held 63 ticks in which a car's contact box pushed a pedestrian, in four episodes: a car turning right
  into a street someone was already crossing, a car creeping round a corner, a pedestrian walking into the flank of
  a passing car, and one brushing a standing car. In no tick was anyone's centre inside a chassis, and no Rapier body
  of a person can pair with a chassis at all. After it, sixteen runs of 6,000 ticks (twelve seeds; readings 0, 1 and 3
  steps old) hold no tick in which a car's body closes on a person inside their reach, no nudge counted by the
  shader and no stagger, with the distance walked and driven unchanged (54.7 km and 15.1 km on seed 11, before and
  after). The manual's sentences on sensing and on the nudge were rewritten with the change, the two rows above
  read them as they now stand, and `crowdSoak.test.ts` fails on a single push: run against the code before the
  change it counts 13 ticks of a car pushing someone in its first 1,800.
- "Verified First-Law stops land 1.71–1.97 m from the bumper" and "1.52 m from a car's centreline" are quoted in
  `ring0.test.ts` as measured values. They were not measured again here.

### Vehicles (to "The harbour ferries")

| The manual says | Where the code holds it | The test that pins it |
|---|---|---|
| Eleven kinds over two chassis classes, every silhouette inside its class's box plus the dissolve's reach | `car.ts` `VEHICLE_KINDS` (eleven entries) | `vehicleKinds.test.ts`, eight tests |
| Each class is proven against the First Law's stopping envelope | `vehicles.ts` | `vehicles.test.ts` "braking at KERNEL.maxBrake from 40 km/h stops inside the First Law envelope" |
| One car in four stands in a kerbside bay, 5.2 m from the centreline, 15 m or 25 m along a block side | `parking.ts` `BAYS` | `parking.test.ts`, five tests, the traffic for 1,800 ticks |
| Only a bay car can be entered; a car in traffic has a driver | `simCore.ts`, `garage.node.ts` | `parking.test.ts` "a player takes a bay car; beside a car in traffic the door is refused" |
| Right-turn rings with a 12.6 m slot, a stop line at every intersection | `tracks.ts` `TRACKS.car` (a car's length plus 8 m of headway) | `tracks.test.ts` |
| Every AI car is a follower on one ring, with the street driver's hazard episode | `trackDriver.ts`, `traffic.ts` | `trackDriver.test.ts` |
| Three train sets on a deck 9 m up with a 15 s dwell; drones, three planes, VTOLs and two ferries, none with a Rapier body | `tracks.ts` `TRACKS`, `trackFleet.ts` | `tracks.test.ts`, `collision.test.ts` "no surface rail" |
| Coast-down from 50 km/h is about 0.3 m/s² | `carRig.ts` | `vehicles.test.ts` "coast-down from 50 km/h decelerates plausibly" |

All eight hold.

## What the pasted plan named that is not here

Checked against main `876ad03`. Names in italics do not exist in the repository.

- The Sanctuary is `src/07_Execute_Actions/sanctuary.ts`, not a file of the rules folder.
- The model fit is `src/09_Cognition/modelFit.ts` and the guided vehicle is `src/05_Observe_Environment/agv.ts`; the
  plan put each in another folder.
- Sound is one file, `src/07_Execute_Actions/audio.ts`; there is no *audio* folder.
- There is no *docs/CLAUDE_PLAYBOOK.md*, no *docs/APP_REVIEW_DISCLOSURE.md*, no *tools/verify/license_audit.mjs* and
  no npm script *gate:all*. The licence gate that exists is `tools/license/gate.mjs`.
- There is no fixed "two frames of readback lag" to audit. A crowd reading carries its own age and is aged on the
  realm's clock before the Bouncer uses it (the kernel table above).
- Trains, drones, planes, VTOLs and ferries have no Rapier body, so there is no contact of theirs to remove.
- The plan asked for the microphone to start closed. `MIC_OPEN_BY_DEFAULT` in `microphone.ts` is `true` by the
  owner's decision of 2026-11-07, pinned by `microphone.test.ts` and `voiceWiring.test.ts`, and was not changed.
- The plan's persona, its scoring ritual and its playbook file were not adopted.

## What nothing here shows

- **The other thirty-six sections were not read sentence by sentence.** For them this audit holds only what the
  machine check holds: the names lead somewhere.
- **Nothing was run on a real device.** Every run above is Node or a headless build in a container. What is shown on
  which platform, and by which check, is the manual's own table, "What is proven on which platform".
- **The section table is a picture of one day.** Run `--sections` for today's.
