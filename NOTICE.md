# Notices

This file is the notice the ORC License requires, plus the credits and third-party notices for this
product. The build embeds it in `dist/index.html` (without the operator notes at its end), so the
notice travels with the product; the Concierge card also shows the ORC Notice as fine print.

## ORC Notice

> This product is licensed under the ORC License located at the Library of Congress at TX 9-307-067 and available online at various locations including www.azoralaw.com/orclicense and others. All warranties are disclaimed as set forth therein.

## Attribution

This product is based on the following Licensed Material:

- Pathfinder Player Core © 2023 Paizo Inc., Designed by Logan Bonner, Jason Bulmahn, Stephen
  Radney-MacFarland, and Mark Seifter. Authors: Alexander Augunas, Kate Baker, Logan Bonner, Jason
  Bulmahn, Carlos Cabrera, Calder CaDavid, James Case, Eleanor Ferron, Steven Hammond, Joan Hong,
  Vanessa Hoskins, James Jacobs, Jenny Jarzabski, Erik Keith, Dustin Knight, Lyz Liddell, Luis Loza,
  Patchen Mortimer, Dennis Muldoon, Stephen Radney-MacFarland, Mikhail Rekun, David N. Ross, Michael
  Sayre, Mark Seifter, Kendra Leigh Speedling, Mark Thompson, Clark Valentine, Andrew White, Landon
  Winkler, and Linda Zayas-Palmer.
- Pathfinder GM Core © 2023 Paizo Inc., Designed by Logan Bonner and Mark Seifter. Authors: Amirali Attar
  Olyaee, Logan Bonner, Creighton Broadhurst, Jason Bulmahn, James Case, Jesse Decker, Eleanor Ferron, Fabby
  Garza Marroquín, Jaym Gates, Matthew Goetz, James Jacobs, Brian R. James, Jenny Jarzabski, Dustin Knight,
  Jason LeMaitre, Lyz Liddell, Luis Loza, Ron Lundeen, Stephen Radney-MacFarland, David N. Ross, Michael Sayre,
  Mark Seifter, Owen K.C. Stephens, Amber Stewart, Clark Valentine, Landon Winkler, and Linda Zayas-Palmer.

If you use our Licensed Material in your own published works, please credit us as follows:

- Crimson Noir: Agent City © 2026 Julian Cassius Subban.

Naming the upstream work is attribution only, as Section III(b) of the ORC License requires. This
product is not affiliated with, sponsored or endorsed by Paizo Inc. or any other licensor (Section
II(d)(i)). Pathfinder is a trademark of Paizo Inc. and is used here only to identify the attributed
work; no upstream name, setting or text appears in the product.

## Licensed Material

The game mechanics in this product are Licensed Material under the ORC License, including but not
limited to:

- **Degrees of success** (`src/02_Define_The_Rules/degrees.ts`, mirrored in `crowd.wgsl`): four
  degrees (critical failure, failure, success, critical success); meeting a DC succeeds, beating it by
  10 is a critical success, missing it by 10 is a critical failure; a natural 20 raises and a natural 1
  lowers the result one degree; proficiency ranks (untrained, trained, expert, master, legendary);
  fortune and misfortune (roll twice, keep the higher or the lower die); exact outcome odds.
- **Checks this product adds on top** (Adapted Licensed Material, `civic.ts`, `traffic.ts`,
  `crowd.wgsl`): a pedestrian's yield save whose DC rises with the approaching vehicle's speed; a
  driver's perception check whose degree sets a reaction latency before a comfortable stop; a waiting
  pedestrian's walk-start check whose degree sets a start delay after the walk signal.
- **The three-law command ruling** (`laws.ts`): the ranking under which every vehicle command is
  vetted (protect people, then follow instructions, then preserve the vehicle), the stopping-envelope
  test and the standoff distance.
- **The operator's progression** (`src/02_Define_The_Rules/progression.ts`, kept by
  `src/07_Execute_Actions/progress.ts`): six attribute modifiers (strength, dexterity, constitution,
  intelligence, wisdom, charisma) and attribute boosts at levels 5, 10, 15 and 20, four to different
  attributes, a boost at +4 or more counting half; skill proficiency ranks with one skill increase a level,
  master from level 7 and legendary from level 15; levels 1 to 20 at 1,000 XP each; the level-based DC
  table and the easy adjustment (-2); hero points (at most three, one at the start of a session, spent to
  reroll a check); three actions and a reaction per six-second round; the treasure-by-level table, at ten
  credits to the gold piece, and fifteen gold pieces of starting wealth; item bonuses to skills (+1 from item
  level 3, +2 from 9, +3 from 17; of several bonuses of one type only the highest applies).
- **What the progression adds on top** (Adapted Licensed Material, the same files): eight skills of the
  city (computers, piloting, robotics, cyber security, swarm command, acoustics and voice, optics and
  cinema, architecture and commerce) and the attribute each adds; a check for each thing the operator does,
  paid by degree from a fixed table; the payout by level; a breadth bonus by how many different skills a
  cycle of checks has used; resolve, capped by constitution; a bad-luck guard that gives the check after
  three misses in a row fortune; a minute's rest before a skill earns again; civic credits and the unlocks
  they buy; a rest at a home the operator owns, whose item bonus follows the deed's level, is capped by the
  home's comfort (+1 from one kind of furniture standing there, +2 from three, +3 from five) and applies to every
  check for the next 30 rather than to one skill while an item is in use.
- **The 5-Whys intent engine** (`intent.ts`): the question-selection tables and the plan mapping are
  this product's own mechanics. The "5 Whys" questioning technique itself is a long-established, public
  root-cause method and is not claimed.

## Reserved Material

Reserved Material elements in this product include, but may not be limited to: the product name
Crimson Noir: Agent City and its short form Crimson Noir (set in `src/brand.ts`), and the terminal host name derived
from them; the product logo, a city skyline of five towers and a spire over one crimson line on an ink rounded square
(`MonolithLogo`, `MONOLITH_SVG`), at every size, as the favicon and as the app and home-screen icons; the product's trade dress, namely the frosted-glass
HUD, the boot splash, the Concierge card and the arrangement of their panels; the visual art of the city, its procedural
models, materials and textures; the product's sound design; and all elements designated as Reserved
Material under the ORC License.

## Expressly Designated Licensed Material

None. No Reserved Material of this product is designated as Licensed Material.

## Other credits

- **Three Laws.** The ranked safety kernel follows the Three Laws of Robotics that Isaac Asimov
  introduced in the short story "Runaround" (1942). The concept is credited to Isaac Asimov; the
  wording of the laws in this product is original and reproduces none of his text. This product is
  not affiliated with or endorsed by his estate.
- **Monk Skin Tone Scale.** Ten of the character customizer's skin tones (`mst-01` to `mst-10`,
  `src/03_Spawn_Agents/look.ts` and `crowd.ts`) are the Monk Skin Tone Scale developed by Dr. Ellis Monk and
  published by Google under the Creative Commons Attribution 4.0 International licence (CC BY 4.0). The ten
  colour values are used as published, unmodified; the
  scale is credited to Dr. Ellis Monk. This product is not affiliated with or endorsed by him or by Google.
- **Motion blur.** The cinema camera's shutter reconstructs motion blur with the tile-based filter published
  by Morgan McGuire, Padraic Hennessy, Michał Bukowski and Brian Osman ("A Reconstruction Filter for Plausible
  Motion Blur", I3D 2012) and the direction-aware gather of Jean-Philippe Guertin, Morgan McGuire and Derek
  Nowrouzezahrai ("A Fast and Stable Feature-Aware Motion Blur Filter", HPG 2014). The implementation is
  original; the algorithms are credited to their authors.

## Third-party software

The build bundles the following open-source packages. Each remains under its own license, not the
ORC License. The build embeds the full license text of every bundled package at the end of
`dist/index.html`; the same texts are in `node_modules/<package>/LICENSE`.

| Package | License | Copyright |
|---|---|---|
| react, react-dom, scheduler | MIT | Meta Platforms, Inc. and affiliates |
| three (three.js) | MIT | three.js authors |
| @dimforge/rapier3d-simd-compat (Rapier) | Apache-2.0 | Dimforge and the Rapier contributors |
| tailwindcss (generated CSS) | MIT | Tailwind Labs, Inc. |
| @wllama/wllama (wllama, the in-page model runtime) | MIT | Xuan Son Nguyen |
| onnxruntime-web (ONNX Runtime Web, the speech recogniser's runtime) | MIT | Microsoft Corporation |

**The in-page model runtime.** A page that carries the in-page model runtime carries it as `wllama.wasm`, the
WebAssembly module @wllama/wllama 3.8.1 publishes, unchanged (pinned in `third_party/wllama/3.8.1/`, with its sha256).
It is wllama's build of llama.cpp, build b11364-46ca246, and has these compiled into it, each under its own license:

- llama.cpp and ggml, with the parts of its server, mtmd and common code that wllama links (MIT, the ggml authors);
- nlohmann/json, which llama.cpp vendors (MIT, Niels Lohmann);
- stb_image, which llama.cpp vendors to decode images (MIT or public domain, Sean Barrett);
- miniaudio's audio decoders, which llama.cpp vendors (public domain or MIT No Attribution, David Reid);
- the SHA-256 code llama.cpp vendors (public domain, Igor Pavlov; its rotate-bits.h is MIT, William Casarin);
- Dawn's emdawnwebgpu, the WebGPU bindings (BSD-3-Clause, the Dawn & Tint Authors);
- the Emscripten runtime (MIT or the University of Illinois/NCSA license, the Emscripten authors);
- musl libc, as Emscripten bundles it (MIT, Rich Felker, et al.);
- LLVM libc++ and libc++abi, as Emscripten bundles them (Apache-2.0 WITH LLVM-exception, the LLVM project).

wllama's JavaScript also carries feature tests from wasm-feature-detect (Apache-2.0, Google Inc.). A page that carries
the runtime also carries the full text of each of these licenses at the end of `dist/index.html`, from
`third_party/wllama/3.8.1/NOTICE`.

**The speech recogniser's runtime.** The page carries the JavaScript of ONNX Runtime Web 1.31.1 inside its speech
worker (one self-contained script of the package, which has its sibling package `onnxruntime-common`, MIT, Microsoft
Corporation, compiled into it; none of the other packages it lists as dependencies is bundled), and that script
carries Emscripten's JavaScript support code (MIT or the University of Illinois/NCSA license, the Emscripten
authors). The npm package ships no licence file of its own, so the build embeds the text recorded for that exact
version in `third_party/onnxruntime-web/1.31.1/SCRIPT-LICENCE`: ONNX Runtime's own LICENSE at the same tag, then
Emscripten's. The runtime's WebAssembly module and the speech model are not in the page file.

**The speech pack the web copy serves and the apps carry.** The published web copy of the page serves a speech pack
beside it, in `speech/`, and the apps the project's workflows build carry the same pack inside them, in their page's own
`speech/` folder (`tools/build/matrix.mjs --speech`, `.github/workflows/windows-app.yml`): the Windows app (its
installer, its .msi and the bare .exe), the Linux app's .deb, .rpm and AppImage, the macOS app, the Android app (.apk)
and the iPhone and iPad app (.ipa). The pack is what lets the microphone understand what is said, on the person's own
device: ONNX Runtime's WebAssembly module (`ort-wasm-simd-threaded.wasm`, from the same package, unchanged) and
Moonshine Tiny, the English speech-to-text model by Useful Sensors, Inc. (`encoder_model.onnx`,
`decoder_model_merged.onnx` and its vocabulary, `tokens.json`), 41 MB in all. The page file (`dist/index.html`), an app
built without the pack (`npm run app:build`, or `tools/build/matrix.mjs` without `--speech`), the NixOS package and the
OS media carry no speech model. On the web copy the page downloads the pack from its own site while the microphone is
open (a mute stops a download under way). It does so by itself where the browser describes a connection that is not
mobile data, a data saver or a 2G link, and on a computer whose browser describes none; on mobile data, a data saver or
a 2G link, and on a phone or tablet whose browser does not say (Safari, Firefox), only once the visitor has pressed the
microphone themselves; it keeps the pack in that visitor's browser. An app downloads nothing: its page reads the pack
it carries, from its own folder, or through the app's shell where the page cannot fetch that folder, which lends it
those files and nothing else, read only. Either way the page checks every file's SHA-256 before it runs any, and runs
it in a worker that fetches nothing (its network is held to the page's own site and this machine): speech is turned
into words on the device, and no audio and no text of it leaves the device.
Moonshine Tiny is licensed under the MIT License, Copyright (c) 2025 Useful Sensors, Inc.; ONNX Runtime under the MIT
License, Copyright (c) Microsoft Corporation, with the third-party components compiled into its WebAssembly module
each under its own licence (among them Emscripten's runtime, musl libc and LLVM's libc++, libc++abi and compiler-rt).
They remain under their own licences, not under this product's licence: the licence texts and notices go with the pack
as `speech/MODEL-LICENSE`, `speech/MODEL-NOTICE`, `speech/RUNTIME-LICENSE`, `speech/RUNTIME-NOTICE`,
`speech/RUNTIME-ThirdPartyNotices.txt` and `speech/RUNTIME-EMSCRIPTEN-NOTICES.txt`, from
`third_party/moonshine-tiny-en/` and `third_party/onnxruntime-web/1.31.1/`, served beside it on the web copy and
carried inside every app's page with it. The installed apps (the Windows installer and .msi, the Linux packages and the
macOS app) also carry the same six texts beside the app, in `licenses/speech/` among its resources (on Linux,
`/usr/lib/Crimson Noir Agent City/licenses/speech/`; in the macOS app, `Contents/Resources/licenses/speech/`), from
`src-tauri/tauri.speech.conf.json`. The same vendor's Spanish model is under a licence that limits commercial use; it
is not used, fetched or served.

**The native model runner in the Linux and macOS apps.** The Linux app (its .deb, .rpm and AppImage) and the macOS
app (the universal .app, in its .dmg and its zip) run the model they carry in their own process: llama.cpp's model
library and ggml are compiled into the executable from the sources the Rust crate llama-cpp-sys-2 0.1.161 vendors
(llama-cpp-rs at commit e7af607e), with its bindings llama-cpp-2 (both MIT or Apache-2.0); in the macOS app's Apple
silicon slice ggml's Metal backend is compiled in too, with its shader sources embedded, and its Intel slice has no
Metal. llama.cpp and ggml are MIT, Copyright (c) 2023-2026 The ggml authors; the llamafile matrix multiplication
compiled with them is MIT, Copyright 2024 Mozilla Foundation, and their YaRN code is MIT, Copyright (c) 2023 Jeffrey
Quesnelle and Bowen Peng. They remain under their own licence, not under this product's licence: the full MIT License
text and a notice of what is compiled in are installed with the Linux app as
`/usr/share/doc/crimson-noir-agent-city/llama.cpp/LICENSE` and `NOTICE`, and held in the macOS app as
`Contents/Resources/licenses/llama.cpp/LICENSE` and `NOTICE`, from `third_party/llama.cpp/`. No other build of the
app compiles them.

**The model the web copy serves.** The page file, the bare Windows .exe and the OS media carry no language model. The
published web copy of the page serves one model beside it, Qwen3.5 0.8B (the file
`Qwen_Qwen3.5-0.8B-Q4_K_M.gguf`), which the page downloads from its own site, by itself once the city is on screen in
a browser that can run it and the visitor has said yes to it on the line that asks once (not on mobile data or data
saver, and not once the visitor has stopped it or said Not now), or when a visitor taps for it, and keeps in that
visitor's browser. The model is the Qwen team's, Copyright 2026 Alibaba Cloud, licensed under the Apache License 2.0;
the file is a GGUF conversion of its weights quantized to Q4_K_M by bartowski, served unchanged. It remains under its
own licence, not under this product's licence: the full text of the Apache License 2.0 with that copyright line, as
the Qwen team's own repository carries it, and a notice of where the file comes from, are served beside it as
`models/LICENSE` and `models/NOTICE`, from `third_party/qwen3.5-0.8b/`.

**The model the desktop apps carry.** The Windows app's installer and its .msi, the Linux app's .deb, .rpm and
AppImage, and the macOS app (its .dmg and its zipped .app) carry one model beside the app, Qwen3.5 2B (the file
`Qwen_Qwen3.5-2B-Q4_K_M.gguf`). The Windows app's page copies it into its own storage once the city is on screen, or
when the person taps for it; the Linux and macOS apps run it in their own process (the native model runner above).
The model is the Qwen team's, Copyright 2026 Alibaba Cloud, licensed under the Apache License 2.0; the file is a GGUF
conversion of its weights quantized to Q4_K_M by bartowski, shipped unchanged. It remains under its own licence, not
under this product's licence: the full text of the Apache License 2.0 with that copyright line, as the Qwen team's own
repository carries it, and a notice of where the file comes from, are installed beside it as
`models/LICENSE` and `models/NOTICE` in the app's folder (on Linux, `/usr/lib/Crimson Noir Agent City/models/`; in the
macOS app, `Contents/Resources/models/`), from
`third_party/qwen3.5-2b/`.

**The model the NixOS package carries.** The NixOS package (the flake's `nix run` and its NixOS module) carries the
same file: `tools/nix/model.nix` fetches it from Hugging Face at the pinned revision with Nix's fetchurl, which refuses
any other bytes, and keeps it in the Nix store beside the same `LICENSE` and `NOTICE` from
`third_party/qwen3.5-2b/`. The package's launcher serves that folder beside the page on this machine
(`127.0.0.1`) as `models/`, and the page copies the model into the browser profile's storage once the city is on screen,
or when the person taps for it. A configuration that sets `programs.crimson-noir-agent-city.model = false` builds the
package without it.

## Map data (the surveyed region)

Every build carries a region whose geometry is surveyed open data (walked with `?region=on`; the pilot build,
`npm run build:pilot`, opens on it): its buildings' footprints and heights, its streets' paths, classes, lanes and
directions of travel, and its shoreline. Every name in
it (the region, its streets and its water) is fictional, generated by the product. The data providers do not endorse
this product.

- Contains information licensed under the Open Government Licence – Ontario. (Ontario Road Network; Ontario Hydro
  Network.) https://www.ontario.ca/page/open-government-licence-ontario
- Contains information licensed under the Open Government Licence – Canada. (Statistics Canada, The Open Database of
  Buildings.) https://open.canada.ca/en/open-government-licence-canada
- Contains information licensed under the Open Government Licence – Toronto. (Building outlines, received through The
  Open Database of Buildings.)
  https://www.toronto.ca/city-government/data-research-maps/open-data/open-data-licence/

The map is not a survey, is not complete or current, and must not be used for navigation or for any purpose where
someone's safety depends on it.

## Third-party trademarks

Chrome, Android and Go (Google LLC), Edge, Windows, WebView2 and TypeScript (Microsoft Corporation), Brave (Brave
Software, Inc.), Safari, iPhone, iPad and Mac (Apple Inc.), PlayStation and DualSense (Sony Interactive
Entertainment Inc.), Bluetooth (Bluetooth SIG, Inc.), Rust (the Rust Foundation), Python (the Python
Software Foundation), Ollama (Ollama, Inc.), OpenAI (OpenAI and its affiliates), Qwen (Alibaba Cloud), Claude and
Anthropic (Anthropic, PBC), llama.cpp (its authors), ONNX Runtime (Microsoft Corporation), ONNX (the Linux
Foundation), Moonshine (Useful Sensors, Inc.) and Tauri (the Tauri Programme within The Commons
Conservancy) are trademarks of their respective owners. Linux® is the registered trademark of Linus Torvalds in the
U.S. and other countries. NixOS, Firefox, Hugging Face, LM Studio, vLLM, SGLang, Sparkplug, MQTT and Mali are names or
trademarks of their respective owners, and are named only to say what the product runs on, what it can talk to or where
a model comes from. The browsers, platforms, native shells and hardware are
named only to identify what the product runs on; the programming languages are named only as skills the city's
pedestrians have, so the operator can ask for them (`03_Spawn_Agents/skills.ts`); Ollama is named only to identify
the local model server API the operator's `ask` speaks, OpenAI only to identify the chat-completions wire format
it can speak instead (`ask api chat`), llama.cpp only to identify the local server that serves packaged models in
that format (`ask provider llamacpp`) and the engine compiled into the in-page model runtime (`ask provider inpage`)
and into the Linux and macOS apps' native model runner,
Claude and Anthropic only to identify the network model API the operator can choose with a key of their own
(`ask provider claude`, `09_Cognition/claudeApi.ts`), and Qwen3-VL only as the model `ask` asks the local server for
unless the operator chooses another (`09_Cognition/localCompute.ts`), and Qwen3.5 only as the models the web copy
serves beside its page and the Windows installer, the Linux packages, the macOS app and the NixOS package carry, for
the in-page runtime and the Linux and macOS apps' own runner (`09_Cognition/siteModel.ts`), and Qwen2.5 only as the
models the web copy served and the Windows app and the NixOS package carried before, which the page names to say
which copy kept earlier it replaces and forgets (`09_Cognition/siteModel.ts` RETIRED). No model server ships
with the product, and the page file, the bare Windows .exe and the OS media carry no language model: the operator's
server, a model file kept in their browser for the in-page runtime, or the file a desktop app carries, holds the model
under the model's own licence. The two language models the product offers are Qwen3.5 0.8B, which the web copy serves
beside its page and fetches by itself once the city is on screen and the visitor has said yes to it once, or when the
visitor taps for it
(`third_party/qwen3.5-0.8b/`, served beside it as `models/LICENSE` and `models/NOTICE`), and Qwen3.5 2B, which the
Windows installer, the Linux packages and the macOS app carry beside the app and the NixOS package's launcher serves
beside its page (`third_party/qwen3.5-2b/`, beside it as `models/LICENSE` and `models/NOTICE`); both Apache-2.0,
Copyright 2026 Alibaba Cloud, the files quantized by bartowski, each under its own licence. The network provider
answers only with the operator's own key, which stays in their browser. No speech synthesis engine and no voice
ships: the operator's `say` talks to a speech server the operator runs on the same machine
(`09_Cognition/localSpeech.ts`). The one speech recognition model the product offers is Moonshine Tiny (English), which
the web copy serves beside its page and the apps carry inside theirs, with ONNX Runtime's WebAssembly module, the
runtime that runs it (`third_party/moonshine-tiny-en/`, `third_party/onnxruntime-web/1.31.1/`; both MIT, each under its
own licence, their texts beside them in `speech/`); ONNX Runtime, ONNX and Moonshine are named only to say which
runtime and which model those are (`09_Cognition/speechPack.ts`). This product is not affiliated with or endorsed by
any of them.

## Operator notes

Not shipped: the build embeds only the text above this heading. Resolve every item before a public
release; each one is something the release engineering could not confirm.

### Operator must verify

1. **Copyright holder.** Resolved: the rights holder is Julian Cassius Subban, named in `LICENSE`, in the
   credit line above and in every source file's header (`tools/license/headers.mjs` checks them).
2. **Upstream attribution wording.** Section III(b)(i) of the ORC License asks for attribution "worded
   in any accurate and reasonable manner so requested by such parties". The Player Core credit line
   above was taken from secondary sources (the ORC notices published on pf2orc.d20pfsrd.com), not from
   the book. Check it against the ORC Notice printed in Pathfinder Player Core (Paizo, 2023) and use
   Paizo's requested wording exactly.
3. **Upstream scope.** The mechanics used are check resolution, proficiency ranks and fortune/
   misfortune (Player Core), and since the operator's progression (7 November 2026) attribute modifiers
   and boosts, skill increases, levels and XP, hero points and the three-action round (Player Core) and the
   level-based DCs, the easy adjustment and the treasure-by-level table (GM Core). The civic checks'
   DCs (`civic.ts`) are still original numbers. The GM Core credit line above was taken from the Archives of
   Nethys licence page (2e.aonprd.com/Licenses.aspx, read 7 November 2026), not from the book; check it
   against the ORC Notice printed in Pathfinder GM Core (Paizo, 2023), as item 2 asks for Player Core.
   Confirm no other ORC work was drawn on. If one was, add it to the attribution. The rest at home (November
   2026) uses the item-bonus ladder for skills (+1 from item level 3, +2 from 9, +3 from 17, highest of one
   type applies), which was not checked against either book: confirm which of the two prints it, and at those
   levels, before release.
4. **Licensing the code.** The ORC License grants no licence to software code (the ORC AxE, "Digital
   Applications of the ORC License"). `LICENSE` licenses the mechanics under ORC, keeps the core
   (`src/`, `crimson_noir_os/`, `native/`, `world/`, `brand/`) proprietary under
   `LICENSES/LicenseRef-CrimsonNoir-Proprietary.txt`, and opens the auxiliary tooling (`tools/`,
   `deploy/`, `.github/`, `docs/`) under MIT (`LICENSES/MIT.txt`). Have counsel review the
   combination. The same AxE section warns that assigning all rights in the code to a distributor, as
   some software publishers and stores require, would violate the ORC License: the product's new game
   mechanics must stay offered under it. Check any store or publishing agreement for such a clause.
5. **Notice placement.** The ORC Notice is on the Concierge card and embedded, with the full attribution,
   in `dist/index.html`. If the product is listed in a store or on a web page, repeat this notice in its
   credits or legal page ("in a reasonable manner based on the medium", Section III).
6. **Name clearance.** `BRAND.name` is Crimson Noir: Agent City (settled 2026-10-16). The notes below are
   preliminary web research on the earlier candidates, not a clearance search. Commission a full search (USPTO, CIPO, EUIPO; classes 9, 41 and 42) before
   filing or launching. When the name changes, update `src/brand.ts`, this file and `LICENSE`.
   `degrees.test.ts` fails if this file does not name the current `BRAND.name`.
7. **Logo clearance.** A city skyline in a dark rounded square is a common motif. Compare it with skyline
   and city-silhouette marks in games and software before registering. "Monolith" is only the internal
   component name, kept from the earlier triangle mark. Do not use it as a public name: MONOLITH is
   associated in games with Monolith Productions (Warner Bros. Games; the studio closed in 2025, but
   the mark may still be held) and Monolith Soft (Nintendo).
8. **"14A".** 14A is a Canadian provincial film classification, not a video-game rating (games in
   Canada carry ESRB ratings). Keep "14A" as an internal content guideline. Do not market the product
   as "14A-rated" unless it has been classified.
9. **Build-tool snippets.** The embedded third-party notices list every npm package whose modules are
   bundled, plus Tailwind CSS. Small runtime helpers that the build tools generate (Vite's
   module-preload polyfill, Rolldown's runtime helpers) are MIT-licensed and are not listed
   separately. Add Vite's and Rolldown's MIT notices if counsel wants them.
10. **Home-screen icon.** Only the SVG favicon is provided. iOS home-screen icons need a PNG
    `apple-touch-icon`. A PNG would have to be inlined as a data URI to keep the single-file build.
11. **Speech servers and voices.** `say` sends text to a speech server the operator installs and runs, over a
    loopback HTTP port. Nothing of any server is bundled or linked, so its licence does not reach this product's
    code. The server's own code, its model weights and each voice come under their own terms, which vary: some
    servers are GPL or AGPL, and some voices are non-commercial or require attribution. Check them before speech
    is used commercially, for example in a recording that is published. The same applies to `ask`'s model; the one
    model the product itself serves, on the web copy, is item 14.
12. **Personal data in the swarm's memory.** The memory keeps the operator's prompts, the start of each answer,
    and the text of everything said, in this browser's IndexedDB (`civic-simulation:swarm-memory`), on this
    machine only. Nothing is transmitted. `memory forget all` erases one city; clearing the site's data erases
    everything. If the product is deployed to other people's machines, say so in its privacy notice.

13. **The surveyed map (the pilot region and the whole-region build to come).** Geometry comes from open
    government data under the three Open Government Licences above; the names are generated. Before a public release:
    - **Attribution in the product.** Each licence has one condition: acknowledge the source with its attribution
      statement and, where possible, link to the licence. Both are in this notice, which the page carries as a comment
      nobody sees, and the statements are in the pack: show them on a credits screen in every build.
    - **No endorsement.** Nothing may suggest a government source endorses the product; keep official symbols and
      crests out.
    - **Landmarks and architecture.** Buildings are drawn as massing from their surveyed footprints, not as models of
      their architecture. A few are famous shapes (a civic square's curved towers, a domed stadium, the tallest
      towers). Have counsel decide which to vary, as fictional versions of real cities do, and whether reproducing
      public buildings' massing in a game is covered where the product is sold (in Canada, s. 32.2(1)(b) of the
      Copyright Act covers paintings, drawings, photographs and cinematographic works of architecture, and says
      nothing of games).
    - **The region's name.** "Harrowmere" is a placeholder, chosen only to pass the compiler's real-name check. Clear
      the final name like the brand.
    - **Copyright in the code.** Most of this codebase was written with an AI assistant under the operator's direction.
      Copyright protection for AI-assisted work is unsettled (the US Copyright Office's 2025 guidance protects only
      human-authored expression; Canada has no ruling). Ask counsel what records of human authorship to keep.

14. **The model the web copy serves.** The web copy on GitHub Pages serves Qwen3.5 0.8B beside its page
    (`src/09_Cognition/siteModel.ts` pins it; `third_party/qwen3.5-0.8b/` and `docs/ip-audit.md` section 1 record it;
    it is the model ladder's smallest rung, `q0.8b`): the Qwen team's weights, Apache-2.0, Copyright 2026 Alibaba
    Cloud, as a Q4_K_M GGUF file quantized by bartowski, fetched by the web workflow from Hugging Face at a pinned
    revision, checked against its size and SHA-256 and served unchanged, with the licence and a notice beside it. It
    replaces Qwen2.5 0.5B Instruct, which the web copy served before. The weights are not in this repository, in
    `dist/index.html`, in the Windows app or in any release build. Before a public release:
    - **The licence text.** `third_party/qwen3.5-0.8b/LICENSE` is the LICENSE file of Qwen's own repository
      (`Qwen/Qwen3.5-0.8B`, at the revision the model ladder names) byte for byte: the same file as
      `third_party/model-ladder/LICENSE` (CRLF line ends, git blob f938136e3adacfd92be087f6e113b5d6d97f678f), which
      `siteLadder.test.ts` holds equal, and which the `model-ladder` workflow compares with Hugging Face's. That
      workflow passed on its first run in CI, on 28 November 2026, so nothing is left to compare by hand.
    - **A third party's quantization.** The file served is bartowski's conversion of Qwen's weights (format and numeric
      precision changed), not Qwen's own file, and bartowski's repository names its licence as apache-2.0 without a
      licence file of its own. The NOTICE beside the model says so, as section 4(b) of the licence asks of a modified
      file. Confirm that this is enough, or serve Qwen's own GGUF file instead.
    - **Privacy and bandwidth.** The web copy downloads about 0.6 GB from its own site, by itself on a first visit
      once the visitor says yes to it, and once more for a visitor who kept the model served before (where they said
      yes once, also to later updates; a returning visitor who never did is asked), from a browser that can run the
      model (not on mobile data or data saver, and not once the visitor has stopped it or said Not now), or when a
      visitor taps for it, and nothing of the visitor's goes with the request. The line that asks names the model, its
      size, that it comes from this site and is kept in the browser, and that its later updates come too until a Stop;
      the yes is kept in the browser with those words and its time (`civic-simulation:sitemodel:consent:v1`), and the
      visitor's Stop on Sloane's card, of any download of it, takes it back. Say so in a privacy notice if the web
      copy gets one.
      GitHub Pages has a soft bandwidth limit of 100 GB a month, about 170 full downloads of the model, so about 170
      new visitors a month from such browsers (about 250 with the 0.5B before).
    - **The Windows installer's model.** The installer and the .msi carry Qwen3.5 2B (`third_party/qwen3.5-2b/`,
      pinned as `APP_MODEL` in the same file; the ladder's `q2b`) the same way: bartowski's Q4_K_M file, fetched at a
      pinned revision, checked and shipped unchanged with the Apache License 2.0 and a notice installed beside it. It
      replaces Qwen2.5 1.5B Instruct. Its LICENSE is the same official file byte for byte (`Qwen/Qwen3.5-2B` carries
      it), checked the same way; confirm the NOTICE is enough for a third party's quantization. Every installer
      download is about 1.4 GB from GitHub's release storage.
    - **The Linux packages' model.** The .deb, the .rpm and the AppImage carry the same file the same way
      (`build-matrix.yml`, the same pin and checks), installed under `/usr/lib/Crimson Noir Agent City/models/` with the
      same LICENSE and NOTICE, and the Linux app runs it in its own process with llama.cpp compiled in
      (`third_party/llama.cpp/`, its MIT text and a notice installed under
      `/usr/share/doc/crimson-noir-agent-city/llama.cpp/`). The same applies to the licence and the notice, and each
      package is about 1.5 GB on GitHub's release storage (estimated from the model's size; six files on a numbered
      release, six on the `current` pre-release).
    - **The macOS app's model.** The universal .app carries the same file the same way (`build-matrix.yml`'s macOS
      job, the same pin and checks), as `Contents/Resources/models/` with the same LICENSE and NOTICE, and runs it in
      its own process with llama.cpp compiled in (its MIT text and notice under
      `Contents/Resources/licenses/llama.cpp/`). The same applies to the licence and the notice. The .dmg and the
      zipped .app each hold the whole .app, so each is about 1.5 GB on GitHub's release storage (estimated; two files
      on a numbered release, two on the `current` pre-release), under GitHub's 2 GiB limit for one file, which
      `tools/build/macAudit.mjs package` checks before the upload.
    - **The NixOS package's model.** The same file again (`tools/nix/model.nix`, the same pin), fetched by each
      machine that builds the package straight from Hugging Face at the pinned revision (about 1.4 GB, once a
      machine), so the product does not redistribute it there; the Nix store keeps it beside the same LICENSE and
      NOTICE. The same applies to the licence and the notice. A binary cache that serves the built package would
      redistribute it: the file is its own store path, and the LICENSE and NOTICE sit in the package's model folder
      that links to it, so a cache serving the package's closure serves them together but could serve the file's path
      alone.

15. **The speech pack the web copy serves and the apps carry.** The web copy serves Moonshine Tiny (English) and ONNX
    Runtime's WebAssembly module beside its page, and every app the project's workflows build carries the same four
    files inside its page, with the six licence texts (`src/09_Cognition/speechPack.ts` pins the four files;
    `tools/build/matrix.mjs --speech` in `build-matrix.yml`, and `windows-app.yml`, build the apps with them;
    `third_party/moonshine-tiny-en/`, `third_party/onnxruntime-web/1.31.1/` and `docs/ip-audit.md` section 1 record
    them). The model's weights are not in this repository or in `dist/index.html`, but they are in every app those
    workflows build: every app on a numbered release, on the `current` pre-release and in each run's artifacts
    redistributes them, so each point below holds back a public release of the apps as well as of the web copy. Its
    vocabulary (`third_party/moonshine-tiny-en/tokens.json`) is committed, since the page reads words with it.
    Before a public release:
    - **The model's licence.** The LICENSE file of the vendor's npm package (`@moonshine-ai/moonshine-js` 0.1.29)
      says the code and the English-language model are under the MIT License; `third_party/moonshine-tiny-en/LICENSE`
      is that section of it. It was not compared with the model card in the vendor's Hugging Face repository
      (`UsefulSensors/moonshine`), which was not reachable from the container that wrote it. Compare it once.
    - **Where the files come from.** The two model files are taken from the vendor's npm package, not from its
      Hugging Face repository; whether they are byte for byte the files there was not checked. The vocabulary
      (`tokens.json`) is the word-piece table of the vendor's tokenizer file, from its PyPI package, written as a
      plain list. It is, as far as could be checked without Meta's own file, the 32,000-piece SentencePiece vocabulary
      of the LLaMA model family (the same size, the same special and byte pieces, and the same pieces at every id
      looked at); the vendor publishes it inside its MIT-licensed packages, and its first source was not traced. A
      list of word pieces is unlikely to be protected expression, and the product ships none of Meta's code or
      weights; ask counsel whether it counts among the materials of a Llama licence and needs that licence's notice.
    - **What the model was trained on** is the vendor's statement, not something this project verified. As with every
      model: its licence covers the weights, and says nothing about its training data.
    - **The runtime's notices.** `RUNTIME-ThirdPartyNotices.txt` is ONNX Runtime's own list for the project as a
      whole; which of those components are in the WebAssembly build was not audited. It does not list what the
      Emscripten compiler adds, so `RUNTIME-EMSCRIPTEN-NOTICES.txt` adds Emscripten's runtime, musl, libc++, libc++abi
      and compiler-rt, with texts taken from the Emscripten version ONNX Runtime's build script names by default at
      that tag (4.0.23); that Microsoft's release was built with exactly that version was not verified.
    - **Privacy and bandwidth.** The microphone opens when the city starts (the owner's decision) and the pack is
      then downloaded (41 MB, once a browser; not unasked on mobile data, a data saver or a 2G link, nor on a phone or
      tablet whose browser does not say what it is on; Safari may clear a site's storage after seven days without a
      visit, and the pack is then downloaded again). Speech is turned into words
      on the visitor's device and nothing of it is sent anywhere; say so in a privacy notice if the web copy gets one,
      and say that the microphone is used. Each new visitor's pack counts against GitHub Pages' soft limit of 100 GB
      a month, with the 0.6 GB model of item 14. An app opens the microphone at its first launch too (the owner's
      decision) and downloads nothing, since it carries the pack; every app download is larger by it (41 MB before
      compression; how much each app grows was not measured, and the macOS universal app may carry it twice), on
      GitHub's release storage for every app of a numbered release and of the `current` pre-release.
    - **What it can and cannot do.** A small English-only model: it mishears, more so with an accent, a far
      microphone or noise, and it understands no other language. What was checked is in the CHANGELOG entry that
      added it: a synthetic voice in one desktop Chromium on CI. A real microphone, a phone, Safari and Firefox were
      not checked by anyone, nor was the model in any app.

### Candidate names: trademark notes (AEGIS, ONYX, SENTIS)

The product's name was settled on 2026-10-16 as Crimson Noir: Agent City, and none of these names is shown in the
product any more; the notes are kept for counsel. Preliminary findings from web searches in September 2026. These
results were not checked against the USPTO, CIPO or EUIPO registers.

- **SENTIS: high risk.** Sentis is Unity Technologies' on-device neural-network inference package for
  games and apps (`com.unity.ai.inference`, displayed as "Sentis"). Unity filed UNITY SENTIS with the
  USPTO (serial 98079287, filed 2023-07-11) for class 9 software for computer games and interactive 3D
  worlds. This is the same market, for goods that would be sold side by side.
- **ONYX: medium to high risk (crowded field).** Onyx Path Publishing is a tabletop RPG publisher in the
  same hobby space as the ORC License. ONYX is Onyx Graphics' RIP software brand (class 9). ONYX was
  filed by Tsos Technologies (serial 98685416) for online gaming services. There are hobby game engines
  named Onyx, and "The Black Onyx" is a 1984 RPG. JPMorgan's former "Onyx" unit was renamed Kinexys in
  2024. A plain ONYX mark would be weak and hard to register or enforce for games. A compound mark
  would fare better.
- **AEGIS: medium to high risk, and off-brand.** AEGIS is Lockheed Martin's naval weapons system: a
  combat connotation that conflicts with the pacifist product. Games already use it: "AEGIS: Guardian
  of the Fleet" (1994), "Aegis" and "AEGIS 2186" on Steam, and the Aegis of the Immortal item in Dota 2.
  In software, Aegis Authenticator is a well-known open-source 2FA app.

Sources: docs.unity3d.com (Sentis manual and changelog), trademarks.justia.com (UNITY SENTIS 98079287),
uspto.report (ONYX 98685416), en.wikipedia.org (Onyx Path Publishing, The Black Onyx, Aegis Combat
System, AEGIS: Guardian of the Fleet, Monolith Productions), onyxgfx.com, store.steampowered.com,
getaegis.app, jpmorgan.com (Kinexys).
