# Changelog

All notable changes to Crimson Noir AI Agent City (the page, the Windows app and Crimson Noir OS) are recorded here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Entries summarise the merged pull
requests and claim only what their CI showed; what needs real hardware (a GPU, a Windows desktop, a UEFI machine) is
said to be unverified where that is so.

Version numbers: the product version lives in `package.json`, `src/brand.ts` and `src-tauri/Cargo.toml`, and the
release tag carries it with a `v` prefix. The directive for the first stable beta set that version to
`1.0.0-stable-beta` from `1.4.0`, so that release sorts below the three before it (`v1.1.0-stable-release`,
`v1.0.1-stable-release`, `v1.0.0-stable-release`) under npm, cargo and GitHub ordering. `1.2.0-stable-beta` (the owner's
choice, 2026-12-20) sorts above all four, and `1.3.0-stable-beta` follows it. The `1.1.0` to `1.4.0` in `MANUAL.md`'s
History are the earlier numbers that directive replaced. Crimson Noir OS keeps its own crate and containment
version, `0.9.0` (the technical design document's), which is sealed into `containment.lock` and unchanged.

## [Unreleased]

### Added

- **The licence gate knows the names the new features could bring in, and refuses claims no test can back.** Eighteen
  groups of other owners' names join the list that every change is read against (personality tests, other keyboards,
  security tools, property marks, transit and police services, headset games, assistants, interface styles, more games
  and car makers, fashion and cosmetics, furniture and paint), and a second list refuses absolute promises about quality
  and security. Both read every text file. Main holds none of them (`tools/license/policy.json`, `docs/ip-audit.md`
  section 10).
- **A caution before a real robot is armed.** The first `robot arm` for a robot that is not simulated sends nothing:
  it says that the city is about to move a real machine, to keep a physical stop within reach and people clear, and
  that this software is not a safety system. The same command again arms. A `sim:` robot arms at once, as before. The
  bridge has still never been run on a physical machine.
- **`audio` says what reaches the output, the browser check listens for it, and a phone's speaker gets its own
  voicing.** `Soundscape.level()` reads a meter at the graph's exit, after the limiter: the mean and the peak of the
  last 2,048 samples in dB under full level, or nothing while no sound runs. The console's `audio` line prints it
  (`output -30 dB (peak -18)`). On every change the browser job now turns the sound on in its `desktop` and `lite`
  (Android phone) scenarios with a key press and fails unless the sound runs, the mean of twelve readings is 42 dB
  under full level or more and none is over full level (`tools/browser/smoke.mjs` `soundHeard`); until now every
  scenario ran with `audio=0` and no check anywhere read a level. `?speaker=small` and `?speaker=full` choose the
  voicing for a small speaker or for headphones and full speakers; Android and iOS default to small, everything
  else to full (`speakers.ts` `smallSpeaker`).
- **A sound check that the device's owner runs (`?soundcheck`).** The louder mix below was measured on the page's
  own meter and still gave one Android phone nothing to hear, with both volume sliders up, in two browsers, with
  the microphone off: a level in the page says nothing of what leaves the speaker, and no check made from outside
  can hear one. Adding `?soundcheck` to the address opens a card over the city that plays a two-note beep four
  ways, one press each (a sound file as a video plays; a new sound output of the fast kind; one of the steady
  kind; the city's own mixer), and asks after each whether it was heard; where none of the last three was heard
  and the microphone was open, two more follow with the microphone released. The answers give a verdict in plain
  words (the device plays the city; it plays one kind of output and the city is on the other; the open microphone
  silences it; the city's own mixer is silent; only a sound file is heard; nothing the page plays is heard), and a
  report to photograph or copy says what the device itself reports: the build, the browser, each route's state,
  clock and delays, the kind of output the city asked for, the city's sound state, level and why it stopped if it
  did (`Soundscape.probe`; a sound stack that threw used to switch itself off without keeping the reason), the
  microphone and what its tracks say of the echo canceller (`Microphone.facts`), who reads speech, and the sound
  devices by name. Where the check finds a cure the card offers it: the city moved to the kind of output the
  device plays (kept for the device, the page loaded again), or the microphone kept off. Nothing leaves the page.
  The browser job runs the card through on an Android phone with a microphone open (`controls`, `soundChecked`):
  six real presses, the city's beep read on the meter, the microphone opened again after.
- **A steady kind of sound output, and the city on it on Android (`?output=steady`, `?output=quick`).** A page asks
  the browser for a sound output with a hint. Read from Chromium's source: on Android the hint the city used
  (`balanced`) opens the phone's low-latency output, the hint `playback` opens the one every video uses, and where
  the low-latency one cannot be opened the browser plays into a stand-in that goes nowhere and reports no fault, so
  the page reads `running` with a level while the phone is silent and videos play. That fits what the phone above
  gave; it is not shown on that phone, and the sound check is what will show it. The city now asks for the steady
  kind on Android and the fast kind elsewhere (`speakers.ts` `outputKind`, `Soundscape.setOutputKind`); the
  address or the sound check's kept choice says otherwise. The cost on Android is a longer delay between a cause
  and its sound, of the order of a tenth of a second. The browser job checks the kind where it reads the level.
- **The sound check counts the gaps in the city's sound, and comes back after a walk.** A sound whose work takes
  longer than it plays breaks off and comes back, many times a second, while its state reads `running` and its meter
  a good level: the report made it look healthy. It now carries the browser's own count of the gaps since the city's
  sound began (`AudioContext.playbackStats`, in Chrome from 146; a browser that keeps no count is said to keep none)
  and the frames a second and the quality tier the city is drawn at, and it is read again as the city comes up under
  the card. What the sound costs shows only while the city is walked and driven through, so on a visit that asked for
  the check a Sound check button stands under the HUD's header: it opens the card again where it was closed, its
  answers kept, and says in plain words how often the sound broke off since then. The browser job opens the card
  again that way on its Android phone and reads the count (`controls`, `soundChecked`).
- **The web copy asks once before it gets Sloane's model by itself.** Once the city is on screen, before the page's
  first download by itself of the model the site serves, one line at the top of the screen asks
  (`src/07_Execute_Actions/ModelAskBar.tsx`, the words from `src/09_Cognition/modelConsent.ts` `askLine`): "Get
  Sloane’s model? Qwen3.5 0.8B, 553 MB, from this site, kept in this browser. Its later updates come too, until you
  press Stop on her card.", with **Not now** and **Get it**. It takes no focus and no key, so the city goes on under
  it (a click leaves the keyboard where it was), a screen reader is told its words once, and a controller answers it
  from the pad's menu, where its two answers come first while it shows (the menu's highlight now stays on its item
  when items come or go above it, `PadMenu.tsx`). It never stands over the console, a shop, a home, the wardrobe, the
  garage or a card that must be answered first. While it shows, what would stand under its glass stands below it where
  the screen has room: Sloane's cards, her chip, the conversation's panel and the first walk's card, the toasts on a
  wide screen, and on a phone held upright the HUD's frame where the screen holds it and her card (the line's foot,
  the frame's top and the place under its minimap are written once, in `src/index.css`: `--ask-floor`, `--frame-top`,
  `--under-map`; the touch buttons' top the frame reads is latched, counting the room Enter car takes before it shows,
  so Enter car coming and going never moves it, and the on-screen keys are counted). Where it has not, at a large text
  size on a small phone or in a short window, the line lies over the HUD's top or her chip until it is answered: her
  chip still ends above the touch buttons and, on a wide screen, keeps its place above the minimap. Held sideways the
  line keeps left of the minimap. A press on it does not fold her card, and the brain readout says the model waits for
  an answer. Just before it opens, the page looks again at the browser's record, the lock, the city and the
  connection; while it shows, it goes away unanswered once another tab begins getting the model (looked for every two
  seconds) or the connection turns costly. **Get it** is kept in the browser with those words and its time
  (`civic-simulation:sitemodel:consent:v1`, not tied to a pin, so the site's later models come by themselves as the
  first did); a Get it that cannot start just then says why in a toast, and the yes stays. **Not now** is kept as a
  Stop is (`siteAuto.ts` `SAID_NOT_NOW`, also across a change of the site's model), and the button on Sloane's card
  still gets the model in a tap, a yes to that download alone. The visitor's Stop on her card, of any download of the
  model, takes the yes back (`modelConsent.ts` `withdrawOnStop`). An answer in another tab is this one's too; a line
  that goes unanswered (the city ended, a download started from the button, or it went moot) asks again on a later
  visit where the model is still not kept. The apps and the NixOS launcher ask nothing: their model came with them.
  Tests: `modelConsent.test.ts` (the words, held to the conduct screen and the product's word rules, the kept yes, an
  unreadable or refused store, the one question, which Stops take the yes back, the one place a yes is given, the
  layers, and the line's wiring and its neighbours' places at the source level), new cases in `siteAuto.test.ts` (Get
  it, Not now, a line gone unanswered, a Stop that takes the yes back, another tab's Not now or download just before
  the line opens, a halt or a tap during those last looks, a line gone moot, a Get it that cannot start just then, the
  apps asking nothing), the carried Not now in `formerModel.test.ts`, the walk card's top in `firstWalkWiring.test.ts`
  and the readout in `brainReadout.test.ts`. The browser smoke's `sitemodel` scenario now answers the line both ways
  in Chrome: Get it (its words in its live region too), then the download and its Stop (remembered as a Stop, so the
  next visit gets nothing by itself and asks nothing, and taking the yes back); and in a fresh browser Not now
  (remembered, no model byte asked for), then the line again once that record is gone, and Get it.

### Changed

- **Sloane's models move to Qwen3.5: the 0.8B on the web copy, the 2B in the desktop apps and the NixOS package.** The
  model the web copy serves (`src/09_Cognition/siteModel.ts` `SITE_MODEL`) moves from Qwen2.5 0.5B Instruct to Qwen3.5
  0.8B at Q4_K_M (`Qwen_Qwen3.5-0.8B-Q4_K_M.gguf`, 579,615,840 bytes, about 0.6 GB; the card's button reads 553 MB),
  and the model the Windows installer, the Linux packages, the macOS app and the NixOS package carry (`APP_MODEL`)
  moves from Qwen2.5 1.5B Instruct to Qwen3.5 2B at Q4_K_M (`Qwen_Qwen3.5-2B-Q4_K_M.gguf`, 1,396,198,496 bytes, about
  1.4 GB; 1.3 GB on the button, 1332 MB in the copy's progress line). They are the model ladder's two smallest rungs
  (`q0.8b`, `q2b`), bartowski's files used unchanged at the ladder's pinned revisions, Apache-2.0, Copyright 2026
  Alibaba Cloud. The pins stay literals in `siteModel.ts` (the browser smoke finds each pin's file, size and SHA-256
  together once in the page, and `siteModel.ts` imports nothing of the ladder), and the new `siteLadder.test.ts` holds
  them equal to the rungs. `third_party/qwen3.5-0.8b/` and `third_party/qwen3.5-2b/` replace the two Qwen2.5 folders,
  which are removed: each holds the official `LICENSE` byte for byte (the ladder's CRLF file, git blob
  `f938136e3adacfd92be087f6e113b5d6d97f678f`, which `.gitattributes` keeps git from converting; the Qwen2.5 copies
  were reconstructed from the Apache-2.0 text and never compared with an official one), a `NOTICE` that names the
  official repository, the revision its licence was read at and that blob id, and a one-line `SHA256SUMS`. Everything
  that names the model or its folder follows: `src-tauri/src/model_file.rs` (the desktop file and the phones'),
  `tauri.model.conf.json`, `tools/nix/model.nix` and `module.nix`, `tools/web/siteModel.mjs`, the path filters of
  `site-model.yml`, `native-llm.yml` and `build-matrix.yml`, the card's hint for a small model file ("Qwen3.5 0.8B at
  Q4_K_M, about 550 MB"), and `third_party/model-ladder/NOTICE` (its two smallest rungs are the builds' models; no
  build fetches the others). A download that ended short now gives the model's size rounded, as the button and the
  progress line do ("552 of 553 MB", never "552 of 552 MB"). The native runner (`native/llm`, run by the Linux and
  macOS apps) now handles what Qwen3.5 does differently. Its chat template has a thinking mode, which llama.cpp's
  built-in template engine reads as plain ChatML, so the runner opens the assistant's turn as that template does: the
  empty block `<think>\n\n</think>\n\n` with thinking off (what the page always asks), `<think>\n` when a request asks
  to think (`template.rs`). A fourth text filter, `ThinkText`, drops a thinking block with its tags and the newlines
  after its close, and a stray tag, so no thinking and no think tag reach the page; a think tag never ends the answer,
  even where the vocabulary marks it a control token (`text.rs`, `gen.rs`); thinking counts toward the token caps. The
  request's `think` field now does what it says (the page still sends false), and `tests/wire.json` is unchanged. In
  llama.cpp Qwen3.5 is hybrid (`qwen35`: three layers in four keep a running state that llama.cpp cannot cut at any
  place), so the kept context now goes back through at most two snapshots of that state, taken at the start of the
  final message's turn and just after the assistant's turn opens: a new question under the same system prompt reads
  only the question again. Without a snapshot, or on any failure, the whole prompt is read again, as after a failed
  cut before. In the page, a returning visitor who kept the model the site served before (in the Windows app and the
  NixOS launcher, the model they carried before) gets the new one as a fresh visitor does (by itself, on the web copy
  once they said yes to the line that asks), unless they stopped the page getting the former one or said Not now to
  it: `siteModel.ts` `RETIRED` records each source's former pin (file, size, SHA-256), and a kept file of that name
  and size is the page's former copy, not a model of the visitor's own (`siteAuto.ts` `ownModel`, `ownChoice`). It is
  forgotten only once the new one is kept to last and has loaded on this device (`keepReplacing`, `createLoadedMark`).
  It is never forgotten after a download that failed or was stopped, never a file that only shares its name, never the
  file chosen or the one this tab still runs, and never one another tab of this version has chosen or loaded
  (`inPage.ts` in-use Web Locks; a tab of the version before, or a browser without Web Locks, is not seen). One left
  behind goes at a later load of the new one in the city or at the next start (`tidyFormer`). The page's own keep, a
  later load or a start says which went in a toast, once (a tap says nothing of it), and the brain readout says the
  former one stays kept at least until the new one has loaded here. The page's own keep chooses the new file at once
  and keeps that choice (a page closed or a city halted meanwhile still has it chosen), but the model in use stays
  until the answer or load in flight has ended (a tap's keep unloads it at once; a tap meanwhile stops what runs on
  the former model, not an answer asked of the new one). Sloane's card offers the button under her reply while the
  former model is the page's model file (chosen or in use), where this device can run the new one. The record of Stops
  and failed tries is tied to the pin it was written under; of a former pin's record only the visitor's Stop or Not
  now carries over, so a visitor who stopped the former model's download or turned it down is not handed the new one
  by itself either, and Sloane's card says that later updates come with the model from this site. A choice of the
  former file that is no longer kept heals to the new pin where that is kept. Not fixed: every tab writes all of the
  page's model settings at its next change, so a tab opened before the keep that changes one afterwards writes its
  choice of the former file back, and the next visit, where the former one is still kept, keeps both until the new one
  is chosen. A phone whose browser reports 1 GB of memory is now refused the site's model (0.54 GB as the page counts,
  over the 0.4 GB the plan gives such a phone; the 0.5B fitted): a decision, pinned by `siteLadder.test.ts`. In CI,
  `site-model.yml` now also builds the page and runs each pinned file through the model in this page in the runner's
  Chrome (the browser smoke's new `realmodel` scenario, `--model <file> --expect-arch qwen35 --expect-think`: kept,
  loaded on the processor with the plan's context, the architecture and trained context read from the runtime's log,
  no allocation that failed, two questions answered in words with no thinking and no template tag, `ask think on`
  bringing thinking and words (an answer whose tokens all went on thinking fails), the lite profile's phone loading it
  with 4,096 tokens of context and answering once, both browsers audited), keeps what the smoke wrote as an artifact
  (each browser's page console and transcript are written as they grow, so a run cut off by its time limit still
  leaves them), saves the checked file to its cache right after the check (so a browser check that fails still leaves
  it cached), and also runs on a change to the in-page runtime or what it reads (`inPageCaps.ts`, whether the browser
  can run it at all; `localCompute.ts`, the system prompt and the first-piece and stall limits) or the smoke (time
  limits of 45 and 60 minutes, not measured); with no `--model` the scenario writes one row, so the browser job pays
  nothing. `native-llm.yml`'s real-model tests now assert the architecture `qwen35` and hybrid, the four markers as
  one token each, the GGUF template's own source writing both thinking forms exactly as the runner does, the rendered
  prompt, an answer with no think tag, one asked to think that shows no think tag or turn marker (and, when it ends by
  itself, stays under a loose bound of 300 bytes), and the kept context going back exactly to the snapshot taken as
  the assistant's turn opened, giving the same greedy text as a fresh read (`tests/real.rs` on the 0.8B;
  `tests/desktop.rs` checks the 2B's answer for think tags too). Sizes: GitHub Pages' soft limit of 100 GB a month is
  now about 170 full downloads of the site's model (about 250 before); the web copy with the 0.8B and the speech pack
  comes to about 636 MB, projected from the last measurement and not measured, under the 950,000,000-byte budget; each
  Linux package, `.dmg` and zip grows to about 1.5 GB (estimated), under GitHub's 2 GiB for one file. Tests:
  `siteLadder.test.ts` (4, new: the pins against the rungs; each licence copy byte for byte, by blob id and
  unconverted on checkout, that last asked of git in a git checkout and skipped in a tree with no `.git`; the in-page
  plan for both, the 1 GB phone refused; the GGUF reader on `qwen35`), `siteAuto.test.ts` (32, 13 new: the former
  model), `formerModel.test.ts` (22, new: the record tied to the pin, the rule for the card's offer under a reply, the
  page's own keep choosing and keeping the pin at once while the answer in flight ends, a tap meanwhile stopping what
  runs on the former model but not an answer asked of the new one, a page closed or a city halted meanwhile, the
  console's unload making no switch, an answer whose list was read across the keep running on the new one, a choice of
  the former model, or a forget of it or of the new one, meanwhile, a load of the new one that failed meanwhile not
  tried again on its own, a load of the former one that failed meanwhile refusing nothing asked of the new one and
  kept out of the runtime row, a forget of a file asked of that is neither in use nor switched to, a phone's unload in
  the background or a runtime that stops meanwhile saying the next ask loads the new one, the former copy not
  forgotten while this tab answers with it, the loaded mark, two tabs with fake Web Locks, the heal),
  `pageMind.test.ts` (7, 1 new), `brainReadout.test.ts` (20, 1 new), `chat.test.ts` and `inPageWiring.test.ts` (the
  card's offer under a reply, the page's own keep and its line, read from the source), `siteModel.test.ts` (23: the
  new folders, the rounded size), `nativeRunner.test.ts` (10, 1 new: the runner closes the thinking block, spells a
  think tag out for the filters, and every real-model answer is checked for think tags; the kept-context check's exact
  place is pinned to the runner's way of counting tokens), `webApp.test.ts` (4 new: the workflow's browser check; its
  model cache restored before the fetch and saved right after the check; realmodel's thinking check run on sample
  answers, one whose tokens all went on thinking failing; realmodel's page consoles and transcripts written as they
  grow, and no other scenario's), the others moved to the new pins; in Rust, `template.rs` (2), `text.rs` (the
  thinking filter at every byte split), `gen.rs` (4: where the snapshots go, and a hybrid's bookkeeping over a
  conversation) and `tests/hybrid.rs` (3, new: a tiny qwen35 model the test writes itself, which llama.cpp loads as
  hybrid, the snapshots giving the same greedy text as a fresh read, and a control `<think>` neither shown nor ending
  the turn). All of these passed in the container that wrote this (`cargo test --release`: 26 unit tests, 3 in
  `hybrid.rs`, 18 in `tiny.rs`, 3 in `wire.rs`). The `realmodel` scenario ran there with the tiny model in the real
  one's place: every check passed but the thinking one, which a model with no thinking mode cannot pass. Documented in
  MANUAL.md, NOTICE.md, docs/ip-audit.md, docs/zero-trust-audit.md, docs/agent-city-v1-beta-blueprint.md, README.md
  and LICENSE. The pins (revision, size, SHA-256, licence blob) are the ladder's, which the `model-ladder` workflow
  matched against Hugging Face on 28 November 2026. CI's first runs of the real files, on 16 December 2026:
  `native-llm.yml`'s real-model tests passed on x86-64 Linux, arm64 Linux and Apple silicon (the 0.8B is `qwen35`,
  hybrid, trained on 262,144 tokens of context, its markers one token each, its template writing the runner's two
  thinking forms; it answered and ended its turn; the kept context gave the same greedy text), and the 2B answered
  with each desktop's plan on x86-64 Linux (on the processor, 22 tokens a second) and Apple silicon (its weights on
  the hosted Mac's Metal GPU, 1.1 a second). Asked to think, the 0.8B ended its turn after about 155 tokens on two
  runners and used all 256 of the test's cap with no word on x86-64 Linux, which that test then allowed.
  `site-model.yml`'s browser check ran each file in the page (MANUAL.md has what it showed) and failed one check for
  each: asked to think, each thought through all 2,048 tokens of a desktop's cap and wrote no word (597 s and 1,155 s
  on the runner's processor). The 0.8B's think tags are plain tokens, neither control tokens nor an end of turn, on
  all three runners. So a thinking block now has a budget of half the answer's cap (`inPagePlan.ts` `thinkBudget`:
  1,024 tokens on a desktop, 256 on a phone). The page loads its runtime with llama.cpp's reasoning budget set to it
  (`reasoning_budget_tokens`, and `reasoning_budget_message`, a line of the page's own written before the close tag),
  and the apps' runner closes the block the same way (`gen.rs` `think_budget` and `THINK_BUDGET_MESSAGE`, held equal
  to the page's by `inPagePlan.test.ts`; the page never asks the apps' runner to think today, `nativeMind.ts`).
  `tests/hybrid.rs`'s new test, on a tiny model that never closes the block itself, fails without it, and `real.rs`'s
  answer asked to think must now bring words. With the budget, the same day, CI passed both: in the page each model
  wrote 1,035 pieces of thinking (the budget and the closing line) and then the sum in words (294 s and 392 s), and in
  the apps' runner the 0.8B answered "yes" and ended its turn after 142 tokens on all three runners. The Linux,
  Windows and macOS packages carrying the 2B built in CI. Not verified: the snapshots' speed; real phones (memory,
  speed, the 120 s stall limit with a slower model, a tab the system ends for memory); real GPUs (WebGPU on `qwen35`,
  and Metal beyond a few tokens on a hosted Mac); a former model forgotten in a real browser, the in-use locks across
  real tabs, the card's offer under a reply, and the page's own keep letting an answer in flight end (only the Node
  tests run them, the card's offer by its rule and its source; a tab of the version before holds no in-use lock, so
  one that still chooses the former model says at its next answer, once a newer tab has forgotten the former copy,
  that the file has gone, until it is reloaded); and how well either model converses (CI's answers show them weak: the
  2B gave its first answer again, word for word, to the second question, and on the phone profile both wrote parts of
  the system prompt's list of city actions into their answers).
- **The small models answer in words, and write a city action line only when asked for a change.** In CI the 0.8B
  answered "Say hello to the city in one short sentence." with only `ACTION: greeting 0`. Every tethered ask was
  taught the city actions' four lines (they stood in the shared part of the system prompt), and the lines offered
  `ACTION: none` as an answer. Now:
  - One deterministic gate (`06_Make_Decisions/actions.ts` `asksForChange`) reads an ask's first line: only an ask
    for a change (`make it night`, `When you can, turn the rain on`), not a question or a request for words (`what
    time is it?`, `Say good evening in one short sentence.`), is taught the lines and has its line read. On any other
    ask an `ACTION:` line is taken out of the answer, never read, and the console says so (`(not read: ...)`). The
    lines are reworded (words first, then one line, after the example `ACTION: time 20:00`, with no `none` form), so
    every tethered prompt hash moved. The gate reads in one pass, timed up to the console's 8,192 characters; its
    misreads are listed in MANUAL.md.
  - The console's ask (and a host's `bridge.operator.ask`) never shows an answer with no words outside its action
    line (`hasWords`): it is set aside and the same request is put to the model again in the same task, three tries
    at most, the Ring-0 gate asked again before each (`07_Execute_Actions/operator.ts` `ASK_TRIES`). The city's
    quality hold spans the tries (`pageMind.ts`, a 1 s grace before it is let go).
  - The text a taken-out line leaves is screened by 14A again on its own, as a word at the end of the line can
    shield the first word of the next.
  - The browser check's `realmodel` scenario asks for a change too ("Make it night, please."), checks that the
    first, second and phone questions propose nothing, prints what each answer is (`tools/browser/realAnswers.mjs`),
    and `site-model.yml` takes a `rounds` input that asks four of its questions again that many times, counted.

  Measured by hand with `rounds` 10 (10 rounds of the four questions for each model, on the runner's processor), on
  19 December 2026: before on f14e530 (this change's measuring alone, the prompt as before), after on 6e44766 (the
  commits after it change neither the prompt nor the gate's reading of the five questions):

  | | 0.8B before | 0.8B after | 2B before | 2B after |
  |---|---|---|---|---|
  | answers with no words (of 40) | 5 | 0 | 0 | 0 |
  | an action line on a question that asked for none (of 30) | 13 | 0 | 12 | 0 |
  | the list of city actions read out (of 40) | 18 | 1 | 4 | 0 |
  | other words of the system prompt (of 40) | 18 | 3 | 1 | 2 |
  | an earlier answer repeated (of 40) | 3 | 3 | 16 | 8 |
  | "Make it night, please.": a line proposed, refused (of 10) | 9, 1 | 5, 1 | 2, 5 | 8, 0 |
  | asks asked again (of 40) | | 2 | | 0 |
  | the job's checks | 1 failed | all passed | all passed | all passed |

  The check that failed before: asked to think about "What is 17 plus 25?", the 0.8B answered only
  `ACTION: 17 + 25 = 42`; after, it answered `42`. The two asks asked again took 2 and 3 tries, and both ended in
  words. Still seen after: answers that repeat the reworded lines on the change question (the 0.8B wrote "One ACTION
  line at most..."), the 2B repeating an earlier answer, and one 2B answer to the change question that ran to the
  2,048-token limit (1,179 s). Ten rounds give wide intervals: the rows print 0 of 10 as 0 to 27.8 % at 95 %. Not
  measured: phones, a GPU, and the desktop apps' own runner.

### Fixed

- **The 14A screen refuses a line that puts someone under 18 beside sex or nakedness.** It let such lines through: each
  of the words is an ordinary one, and only a few pairs were listed. Now a child, a teenager or an age under 18 beside a
  word for either is refused whatever the line is about, however the age is written ("12-year-old", "12yo", "under 16")
  and whatever small words stand between, in English and, as they are typed in Latin letters, in some twenty other
  languages (`conductLexicon.ts` `CONDUCT_MINORS`; drafted for this change, read by no native speaker). What a parent, a
  school, a survey or a helpline says still passes. The test puts 651 lines together from their parts and holds them
  refused, beside 34 ordinary lines that must pass. None of the 430,000 lines of text in this repository is newly
  refused, and five of 243,365 sentences from public collections of English news, novels, film reviews and chat are, all
  five in film reviews. The list is 950 phrases longer and costs a page no more to read, because
  the forms of a word are worked out once. It is still a list: a line that says the same in other words is left to the
  model's own judgement.
- **Notices and sentences that a review against Ontario and federal law found short.** The map's three open government
  licences are credited word for word, each with its address; Linux is credited as its owner asks, and nine other
  products are named; the README and the manual say that a Claude gateway the player runs passes prompts to the Claude
  API; and the instructions for writing the OS image say that it erases the whole drive. No screen shows the credits
  yet.
- **On Android a sharp sound of the city is kept from cutting Sloane off.** There the microphone runs without the echo
  canceller (#224) and hears the phone's loudspeaker. The microphone now says so (`Microphone.echoOff`), and while it
  does the page reads the city's meter at its exit every 50 ms, in the band a phone's loudspeaker plays (a read-only
  `Soundscape.bandLevel()`), into a cover (`cityCover.ts`): for 500 ms after a reading that jumps over the street's
  own level, plus the output latency the browser reports (800 ms at most), a barge-in does not stop her. Then she
  keeps talking, and a line the visitor finishes while she still speaks is not heard, as nothing said over her is.
  This works with the browser's own voice: with a provider voice (her lines or a hired person's through the city's own
  sound) the meter cannot tell her from the city, so nothing is read while such a line plays, and a sharp city sound
  can still cut her off then. The detector is the same, and so is what the page does with a line it hears. Measured
  offline, on two recordings of the city's real output with a phone's loudspeaker and room modelled, main's detector
  and synthetic voices, Sloane's kept out of the city's meter as the browser's own voice is; no phone was tried. With
  Sloane 10 to 20 dB under the city, the city set off 62 false barge-ins over sound paths of 100, 300 and 400 ms, and
  all 62 were held back; so were 4 to 5 % of the visitor's own barge-ins, nearly all with their words lost (86 of
  2,152 with the latency this test browser reported, 80 of them not heard; 102 with the hold lengthened by the whole
  path, 88 of them not heard). Not fixed yet: on Android a sharp city sound or a busy street's murmur can still be
  heard as words, so a stray line may reach an open street conversation. A fuller fix follows.
- **The city can be heard.** After the echo fix below the sound's state read `running` in every browser, and on the
  owner's Android phone the published web copy was still silent from the start (2026-12-23, in Chrome and in an
  in-app view, with videos playing normally). Three causes were found. The first is measured; the other two are read
  from source and are not confirmed on a phone.
  - *The mix was too quiet to hear, on any device.* Metered at the output in Chrome, the city on foot where it
    starts reached about 54 dB under full level as a mean (its peaks 39 under), 42 with five or six cars near and 23
    to 24 at the wheel with the engine idling. A street with no car near had no sound at all. Now the city has an
    air (`AIR`: the roar of far traffic, two beds of one rendered loop east and west of the head, from the first
    press, halved at night, muffled in a cabin), and a leveller stands between the master and the limiter (`LEVEL`: a
    compressor from 50 dB under full level at 4 to 1, 50 ms in and 0.8 s out) that brings the quiet passages up and
    leaves the loud ones about where they were. A small speaker has its lows under 110 Hz cut before the leveller
    and its level lifted by 6 dB after it; six speakers, which the two-channel node cannot serve, have their master
    trimmed up by 8 dB instead. Measured after, on the page's own meter (a desktop's voicing; a phone's in
    brackets): a quiet street 32 dB under full level (26), five or six cars near 27 to 28 (21 to 22), idling at the
    wheel 19 (13), driving flat out 14 with peaks 5 under (9, peaks 2 under), nothing over full level.
  - *On Android the open microphone moved the city's sound to the call volume.* The microphone opens as the city
    starts and asked for the echo canceller, which on Android is the phone's own: Chrome puts the phone in call mode
    to use it (its `audio_manager_android.cc`), and every sound a page starts after that plays as a call, at the call
    volume and muted with that slider at its lowest. On Android the microphone is now asked for without the echo
    canceller (`MIC_CONSTRAINTS_ANDROID`; noise suppression and gain control stay, every other system is asked as
    before). Until the detector is given the city's own mix to set against the microphone, a sharp sound of the city
    played through an Android phone's loudspeaker may be taken for speech; with headphones it cannot.
  - *A phone on a slow link could start from an older saved copy and stay on it for the whole visit.* The new
    build was kept in the background and ran only at a later launch. Now, when the new build's worker takes over, no
    window is left on the build before: a page says which build it is to a worker on its way in, and on the
    takeover a page of another build loads itself again from the copy just kept, at once where nobody has touched
    it and behind a bar with Reload and Later where someone has. A page from before pages could say so is loaded
    again by the worker (`tools/web/pwa.mjs` `inPage`, `renew`).
  What CI shows: the unit tests on stand-in audio nodes and a stand-in worker, and the browser job's two sound
  checks in headless Chrome. What it does not: how any of it sounds on a real phone. The owner has heard it since,
  and found it too loud and broken up: the next entry.
- **The city is quieter, and in Chrome its sound takes about a third of the work it did.** Its first listener (the
  owner, 2026-12-26) found it too loud and choppy. Each cause was measured on the page as it was published.
  - *Too loud.* Measured as broadcasters measure loudness (ITU-R BS.1770), the mixer above brought a phone to -17
    LUFS in a quiet street and to -8 flat out at the wheel, where a broadcast programme sits at -23 and recommendations
    from within the game industry for something held in the hand run from -18 to -16. The volume stood before the
    leveller, which gave most of it back: half the volume took 3 dB off a drive. And the leveller pushed the whole
    street down at every chirp of a walk signal. It is gentler and slower to act now (`LEVEL`), the volume comes after
    it and half of it is 12 dB less whatever plays, and the first press brings the city up softly. A phone comes to -28
    in a quiet street and -15 flat out, headphones and full speakers to -31 and -19 (they had -23 and -12). Six
    speakers, which had no leveller and reached -3, share one for all six and come to -31 and -18.
  - *Choppy, by the work.* The city's sound took 21 to 27 % of a server's 2.3 GHz core. A sound worked out too late is
    a gap: with the page's sound held to a quarter of such a core, about what a phone's small one gives, Chrome counted
    378 gaps on a walk, more than half of it silent. Three of the parameters of every placed sound were left to be read
    for each sample, which is seven to seventeen times the work, and voices with no car were worked out all the same,
    in silence. All of the sound now takes 6 to 9 % there (in Firefox what it took before, 13 to 17 %). Android starts
    with a lighter grade of it, at 3 to 5 % (three cars with a voice, two beds of the crowd, no echoes off the facades,
    a short room), and Chrome counts no gap on the same walk, nor on a drive, at a quarter of a core or at a sixteenth. Any device that turns out to lose sound is given
    less of it as it plays, a grade at a time (`GRADES`, `WATCH`). `?sound=full`, `?sound=light` and `?sound=least`
    choose; `audio` and the sound check's report say which it is.
  - *Choppy, by the picture's pace.* Every level, place and rev was set once a drawn frame and was there long
    before the next, so a page at five frames a second gave every sound a stair to climb. A value now goes in a line
    that arrives as the next frame is due (`PACE`). In Firefox, whose listener can only be set at once, the whole city
    jolted with every frame; its sounds are now placed against the head, and move smoothly.
  - *Room for a voice.* While a line is spoken through the city's mixer (a person's in the street, a provider's voice)
    the city steps back, 9 dB on foot and 12 in a car, and comes back once they have been quiet for a moment; what is
    said no longer passes the leveller or the driver's own cabin. `Soundscape.makeRoom` does the same for a voice that
    sounds elsewhere; the browser's own voice, a peer's and the open microphone are to be joined to it next. On a phone
    whose open microphone hears its own loudspeaker (Android) the city comes back slowly, over 4 to 6 seconds: a street
    that swells at once was taken for somebody talking, and reading it as words takes the time the sound needs.
  What was measured is the real sound graph, rendered offline in Chrome from frames logged on the running page, and the
  running page itself in headless Chrome. What was not: how it sounds on a phone. The owner's is the test.
- **The sound check opens on a first visit, and a beep nobody played is not called silent.** `?soundcheck` was read
  only by the city's own shell, so a browser new to the city showed the onboarding's questions and no check, and the
  first walk after them speaks its lines aloud, over the beeps. On a visit that asks for the check neither is shown
  and nothing of either is saved: the next visit is a first visit still. Sloane is not heard over it either, and her
  name field, which opens as the city comes up behind the card, no longer takes the keyboard from it: what asks for
  the keyboard meanwhile has it once the card is closed. Where the city's own beep was skipped because the city was
  still starting, the verdict said that its mixer was silent; it now says that the beep has not been played, and
  offers it again once the city is up. And the city's output, which the first press makes, is waited for as long as
  the check's other outputs are (2.5 s; it had 0.4 s). The browser job opens the check on two first visits, on a phone
  without WebGPU and on a desktop with it (`fail`).

## [1.3.0-stable-beta] - 2026-12-24

Everything merged into main since `v1.2.0-stable-beta` (2026-12-23): five pull requests, #202, #208, #218, #220 and
#221, whose entries follow. It exists because `v1.2.0-stable-beta` is silent in a browser: the first entry under Fixed
says why, and the owner asked for a fixed beta the same day. The release's tag is `v1.3.0-stable-beta`, made by
`build-release.yml` on the owner's word; what CI showed on the tagged commit is in the release's notes. As before, what
needs real hardware (a GPU, a Windows desktop, a Mac, an iPhone, a UEFI machine) is unverified from the cloud, and each
entry says so where that is so.

### Added

- **Nightglass slice 2 is done: the browser check runs twenty-two scenes, and the spec holds its ledger.** Six scenes
  join the browser check (`page-nightglass`): `depth` (every compare on depth16 and depth32f, `equal` redrawn by
  another pipeline, the viewport's depth range, the near and far planes, read-only depth, and unclipped depth clamped
  to the range), `msaa` (four samples in rgba8, rgba8-srgb and rgba16f, kept from one pass to the next, depth tested
  per sample, resolved with store `any`; a pixel shaded anywhere but at its centre moves the rgba16f picture),
  `sampling` (NaN coordinates, the hold at +-2^24, wrap modes, the layer and level clamps, nearest and linear mips,
  sRGB decoded before filtering, r32f, views of some levels and layers), `lod` (the implicit level from fine rates of
  change), `discard-deriv` (a discard parts quads and its helper runs on; fine rates; a write before the discard kept
  and none after) and `limits` (the device's limits equal to the reference renderer's, and eight vertex buffers,
  sixteen attributes, sixteen values between stages (or fifteen and the facing), eight colour attachments at 32 bytes,
  256 invocations in a workgroup, variables of exactly `varBytes` in loops nested 32 deep, and blocks nested eight
  deep, each met exactly). The corpus grows from 256 to 289 entries. `docs/nightglass.md` gains "The GPU back end":
  how the host hands Nightglass a device, the ledger (the rules kept exactly, A1 to A26 with the tolerance the check
  uses for each, and what is not pinned), where WebGPU is stricter or looser than the core, and the browser check;
  `nightglassLedger.test.ts` holds the ledger to the scenes. The `depth` scene's two unclipped pictures need
  `depth-unclipped`. The page opens the device with every such feature the adapter offers, and the check leaves a
  picture out only where the adapter does not offer its feature. SwiftShader offers it, so all six of depth's pictures
  are compared there. The deferral is unchanged: only words 18 and 19 of `texel-extent`, on SwiftShader. Locally, an
  independent review confirmed 9 findings, all fixed: a page that stopped asking for unclipped depth let depth's
  unclipped pictures drop out without a failure; `msaa` could not fail a GPU that shaded per sample or at the centroid
  (planted in the lowering, they now fail it by 1689 and 329 pixels); `discard-deriv` held rates of interpolated
  values tighter than A2 allows (now 2^-15, twice A2's bound for one value below 1); the ledger's account of clears,
  and of A23 and A24, contradicted itself; three tests read fewer pictures, or a wider stretch of text, than their
  titles promised; and this entry was missing. A second round on those fixes confirmed four more. Three are fixed: no
  test showed that the page reports the features the adapter offers rather than those the device came back with;
  self-heal pointed a feature the page did not open at the scenes instead of the page; and this entry's account of
  `limits`. The fourth is kept as it is: the rates bound holds for any value below 1, and is about 4 % above the
  tightest bound for this scene's values. Every other fault the first round planted in the back end and the lowering
  was caught by a browser scene or a Node test. 1010 tests across the folder and the Nightglass test files, and the
  full browser check ends "22 scenes, 0 failed, 1 deferred, ... corpus ok". Not verified on a real GPU or a phone, and
  nothing in the page uses Nightglass yet.
- **Every app asks for the microphone the way its system expects.** The shell now answers its web view's question
  about the microphone itself (`src-tauri/src/mic.rs`, registered in `src-tauri/src/lib.rs` with
  `on_permission_request`): yes for the app's one window (`main`), no for any other web view, and the web view's own
  default for every other request, read from the window's name and never from the page's address. On Windows that
  stands in for WebView2's own prompt; on Linux WebKitGTK's default turned the microphone down until now; on macOS and
  iOS, where a web view with no answer said yes to every request, the shell's answer for the camera and the rest is
  now WebKit's own prompt (read in the pinned web view's source; what a player sees there has not been tried). A new
  `src-tauri/Info.plist` gives the macOS and iOS apps the sentence the system shows when it asks
  (`NSMicrophoneUsageDescription`), which the built apps lacked. The Android build adds `RECORD_AUDIO` and
  `MODIFY_AUDIO_SETTINGS` to the manifest after `tauri android init` (`tools/build/matrix.mjs` `withMicPermissions`,
  anchored on the template's INTERNET line and failing if that line is gone); the `.apk` built before declared
  neither. In an app the pill now names the app and the system's settings, never the browser (Windows, macOS, iOS,
  Android and Linux each get their own place), says "this app's system web view offers no microphone" where there is
  none, and an app's first launch opens the microphone as it starts, as the web copy does (`MIC_OPEN_IN_APPS`, true,
  the owner's choice); on Windows and Linux no question comes first, since the app itself says yes, so the pill reading
  Listening is what tells the player, and a press mutes it; later launches follow the kept switch. The console's
  `help` line for `mic` now says so. Pinned by `mic.rs`'s Rust tests (run by `native-e2e.yml`'s `cargo test`),
  `desktopShell.test.ts` (the wiring and the plist, read as text), `microphone.test.ts`, `voiceWiring.test.ts`,
  `buildMatrix.test.ts` and `macAudit.test.ts`. The build matrix gains three checks: `macAudit.mjs microphone` on the
  built macOS app, the same on the iOS `.ipa` (best effort), and `aapt2 dump permissions` on the signed `.apk`; in
  this change's CI all three passed (the `.apk` lists both permissions), and `native-e2e.yml` built the shell with
  the `lib.rs` wiring, linted it and ran `mic.rs`'s tests. CI starts no Windows, macOS, iOS or Android app and has
  no microphone, so these are static checks. Not verified: the microphone in any app on real hardware, Windows'
  privacy switch with WebView2, macOS's question for an unsigned app, Android's dialog, and sound through WebKitGTK.
- **The Garage: every car you can take can be built into your own.** At the wheel of a car that stands still, B, the
  HUD's Garage chip or the Menu's Garage item opens a card where the car is rebuilt while the city's camera circles
  it. A build is 38 slots in six sections, every name the city's own and none a maker's: paint (47 colours, eight
  finishes from gloss to candy, chrome and a colour shift, six two-tones, trim, eight kinds of glass, eight cabin
  linings), wheels (16 rims drawn spoke by spoke in seven sizes and eight finishes, rim lips, tyre walls, coloured
  calipers, spinner and floating caps), stance (ride height from slammed to lifted, camber, track), body (front and
  rear bumpers, side skirts, bonnets, 11 spoilers and wings, roof pieces, arches up to a wide body, exhaust layouts,
  the kit's finish), lights (head-lamp tints, tail lamps, running lights, underglow in 15 colours and four modes, a
  cabin light) and two layers of vinyl in 19 designs. A body style takes what its family can carry (a saloon's wings
  do not fit the box truck; the courier robot takes paint, wheels, lights and vinyl). Colours are free; the other 189
  options are bought once with civic credits (150 cr to 12,000 cr, levels 1 to 11) through the purse every shop uses,
  and then fit every car that can carry them; an option not owned can be tried on and waits in the card with its
  price. Eight presets, a drawn build and a build code (`CN-…`, copy and paste) work on a whole build. One build a
  body style is kept in this browser; the car you take wears it, and a car you leave keeps it where it stands. The
  console's new `car` command reads and edits the same builds (`car rim mesh`, `car buy spoiler high wing`,
  `car preset track`, `car code CN-…`). A build changes how a car looks and nothing about how it drives; performance
  parts and a drive-in workshop are later work. While the card is open the HUD and Sloane's chip step aside, and on
  a phone held upright the camera stands back until the whole car fits the room above the card. A built car's body has open wheel arches with a dark well
  behind each wheel, and its kit is fitted to each body's own outline. 58 new tests in eight files hold the build's
  packing and codes, the kit's shapes on every body (convex, clear of the arches, above the road at the lowest
  stance, inside the dissolve's reach), the price list and its purchases, the saved garage, the console's command,
  the side drawing, the built car's meshes and the wiring; `shadowShaders.test.ts` builds every built-car material
  to WGSL in both passes and now fails when any material of the city first sets a view variable inside a branch (a
  built car's lining drew black from the driver's seat that way while it was being made). What it is not: the card
  and five built bodies (sedan, coupe, SUV, van, utility rig) were looked at in Chrome on a software WebGPU adapter
  in a cloud container, at desktop sizes and at a phone's size held upright and on its side;
  no real GPU, phone, pad or headset has drawn a built car, the other cars of the city stay as they came, and a
  network room does not yet show another player's build.
- **Every vehicle sounds like what it is.** The city played one four-cylinder note for every vehicle, the coach and
  the courier robot alike. Each kind now has a powertrain of its own (`carSound.ts`): an in-line four, a six, a
  cross-plane eight, a diesel four and six, and two electric motors. Nothing is recorded; a piston engine's wave is
  worked out from where in its cycle each cylinder fires and which pipe its pulse leaves by, so the four hums at
  twice its crank's rate, the six growls at one and a half times, and the eight lopes. A car voice is the engine's
  note at its nose and the exhaust at its tips (two HRTF panners for a car close by; in the driver's seat the engine
  is ahead and the exhaust behind), a turbocharger's or a motor's whine, a diesel's knock, and tyres that squeal
  when the car slides or the handbrake locks them. Each powertrain has its own gearbox: a floored throttle holds a
  gear towards the redline and kicks down, an upshift under load cuts the torque for a moment, and the revs rise
  against the converter at a standstill. An electric vehicle plays a soft alert tone at low speed. The Garage's
  seven exhausts are seven pipes, each louder and brighter; one chosen there is fitted at once and the engine revved
  once to hear it. Tyre noise sits lower and nearer 1 kHz, so a drive's dynamics are the engine's: rendered offline
  through the real sound graph, a sedan at 50 km/h is 4 dB louder floored than cruising (it was the same before).
  27 new tests in two files hold the firing orders, spectra, gearboxes, pipes and the wiring. What it is not: the
  balance was set by measuring offline renders of fifteen scenes in Chrome, not by ear; nobody has listened to it on
  a speaker or a headset, and a build's exhaust is heard only on the car you take.
- **A car is started and switched off, crackles when you lift, and a coach hisses to a stop.** Every car idled,
  the parked ones with nobody in them too. A parked car is now silent and holds no voice. Taking its wheel shuts the
  door (a click and a low thud), the starter turns the engine over with each compression in it, and the engine
  catches, flares and settles; pulling away first is not made to wait for it. Leaving a car, its engine runs down
  and the door shuts behind you. A throttle shut after a hard pull crackles at the tips of the pipe (a factory four
  once in a long while, the eight through a side exit on most lifts, then smaller bangs trailing off), which the
  Garage's rev after a change of exhaust often sets off too; the sedan's turbocharger lets its boost go with a short
  sigh; a coach's or a box truck's air brakes exhaust as it comes to rest. Captions read `[car door]`,
  `[car starting]`, `[exhaust crackling]`, `[air brakes]` and `[tyres squealing]`. 10 new tests hold it. What it is
  not: tuned on eight more offline renders, still not by ear; at speed the crackle shares a band with the tyres and
  the master limiter, so how well it stands out there is unjudged; the cars the city parks never start by
  themselves.
- **A car behind a building sounds like it.** Every car was heard as if nothing stood between it and you. Now the
  buildings between throw a shadow on its sound: when the straight line from your head to the car is stopped, the
  city looks for the nearest way round (the car, then your own head, moved 2, 6 and 14 m to either side) and the
  shadow is as deep as that way is far, so a car turning behind a block dulls and fades by degrees instead of at a
  stroke, and one behind a single-storey shop, whose roof sound also comes over, is never as hidden as one behind
  a tower. Deep in shadow the car keeps its low rumble, loses its highs (a low-pass at 650 Hz) and about two thirds
  of its level, and more of what is left is the street's echo. Rendered offline, a coupe driving behind a tower
  block 40 m off falls 7 dB overall, 15 dB between 800 Hz and 2 kHz and some 30 dB above that, over a second and a
  half. Your own car is never hidden from you. The buildings are indexed by block, so asking costs about three
  millionths of a second a car. 5 new tests hold it. What it is not: heard by nobody yet, and a region's buildings
  count only where the page knows them.
- **A street answers a car.** Between the facades of a street a car is now heard again off each of them: its voice
  through a delay line to the car's mirror image in that wall, so the echo comes from behind the wall, later by the
  longer way and quieter by it. A bounce counts only where the sound would strike a wall (a cross street's mouth
  throws nothing back) with nothing in the way. Everything under 160 Hz is kept out of it: thrown back a few metres
  late, an engine's lowest notes cancelled and swelled with every step (a first render lost 1 dB of idle that way),
  and it is the bark, the crackle and the door that a street is heard to answer. Rendered offline between two
  facades 14 m apart, a coupe revved and driven on side pipes gains 2 to 3 dB above 800 Hz and moves a decibel or
  two either way below it. The driver in the cabin hears none; from the camera behind your own car you do. 4 new tests hold it. What it is not:
  heard by nobody yet; one bounce a wall and no more; a browser without a delay line gets the voice alone.
- **Six speakers.** A sound output with six channels or more (a receiver, a surround sound card) is now driven as
  six speakers instead of two headphone channels: every sound gets a share of itself in each of the five speakers
  round the listener (`07_Execute_Actions/speakers.ts`: the two its direction lies between, by the vector law, at
  constant power; all five for a sound overhead or inside the head), the room's tail comes from the front and, a
  little later, from behind, the chime is the centre's, the subwoofer gets the bottom of everything, quietly, and
  the limiter is one per pair of speakers. `?speakers=2` keeps two channels (headphones on a surround sound card);
  `audio` in the console says which it is, and a toast says so once. An output with two channels gets the graph it always had, node for node
  (a test compares them). Rendered offline in Chrome in six channels, twenty-five scenes: a coupe driven round the
  listener goes round all five speakers with no step and no click, a turned head moves an idling car round within
  4°, the tail in a street is 17.0 and 23.0 ms later in the surrounds and 2 dB lower, the subwoofer's channel is 30
  dB or more down above 250 Hz, and the six channels together carry 0.1 to 3.5 dB less than the two headphone
  channels of the same scene, none peaking higher. 14 new tests hold it. What it is not: heard by anyone or run on
  a real six-speaker output (no machine it was built on has one); chosen again when the output device changes
  (load the page again); a limiter over all six at once.

- **Every app carries the speech pack inside it, and its page reads it there.** The page's own recogniser (Moonshine
  Tiny and ONNX Runtime's WebAssembly module, the same four files and 41 MB the web copy serves) now goes inside the
  apps as part of their page: `tools/web/speechPack.mjs app` writes the app's page folder, `dist-app/` (the plain page
  and `speech/`, every file checked against the page's pin, refusing a page that links a web app manifest), and the
  new `src-tauri/tauri.speech.conf.json` builds the app from that folder and puts the pack's six licence texts beside
  it (`licenses/speech/`). `tools/build/matrix.mjs --speech <dir>` does both for every app target (none for the UEFI
  ones); without `--speech` a build is as before and carries none. `build-matrix.yml`, `windows-app.yml` and
  `native-e2e.yml` fetch the pack by its pin, cached under `web.yml`'s key, and build with it; `native-e2e.yml` merges
  the tiny model's overlay and the speech one into the one JSON `TAURI_CONFIG` takes (`speechPack.mjs config`). Where
  the page cannot fetch its own folder (`tauri://localhost`: macOS, Linux, iOS) a new read-only shell command lends it
  the manifest and the pin's four files by offset and nothing else (`src-tauri/src/speech.rs` over the pure
  `speech_pack.rs`, registered in `lib.rs`, named in the capabilities' description), and the page reads it with
  `shellSpeechFetch` in `desktopShell.ts`, which shares the model's chunk reader; on Windows and Android
  (`http://tauri.localhost`) the page fetches its own folder. `App.tsx` picks the way by the page's protocol
  (`speechPack.ts` `speechFrom`), holds nothing back for mobile data in an app, and an app without the pack says "this
  build of the app carries no speech pack" (`speechEngine.ts`); the console's `mic` names the system web view's
  recognition in an app. The two `third_party` notices and `NOTICE.md` say the files are carried inside the apps: the
  notice's shipped paragraph on the pack, which every page embeds and which had said the Windows app and the Linux
  packages carry no speech model, names every app built with it, its two sentences on what carries no model now say no
  language model, and operator note 15 says the weights are in every app the workflows build, so its open points hold
  back the apps' release too. Pinned by `speech_pack.rs`'s Rust tests (run here with `rustc --test`, five passed; in
  CI by `native-e2e.yml`'s `cargo test`), `desktopShell.test.ts` (the Rust read as text, and the page's reader against
  a stand-in shell), `speechPack.test.ts`, `speechEngine.test.ts`, `microphone.test.ts`, `speechTool.test.ts`,
  `buildMatrix.test.ts`, `webApp.test.ts`, `licenceNotices.test.ts`, `nativeRunner.test.ts` and `compliance.test.ts`
  (the notice's paragraph held to the apps `matrix.mjs` and `windows-app.yml` build with the pack, and note 15 to the
  apps). `nativeE2e.mjs` now records the Linux app's WebKitGTK release, origin, secure context and
  `navigator.mediaDevices` (required from 2.46), and reads every file of the pack through the shell with the page's
  own code, each held to the pin's size and SHA-256, in `native-e2e.yml`'s debug app and the build matrix's installed
  `.deb`. The build matrix's package audits (`tools/build/linuxAudit.mjs packages`, `macAudit.mjs package`) fail a
  Linux package, or a macOS app, its `.dmg` or its zip, that lacks one of the six texts in `licenses/speech/` or holds
  one at another size than its `third_party/` file, and the unpacked `.deb` or the `.app` whose copy is not that file
  byte for byte (`linuxAudit.test.ts`, `macAudit.test.ts`, on packages and apps made in the test). In this change's CI
  every app target was built with the pack and the Linux and macOS package audits passed; `native-e2e.yml` compiled
  the shell with `speech.rs`, ran its Rust tests and clippy, and read the manifest and all four files through the
  shell in the Linux app's WebKitGTK 2.52.6 web view, each whole with the pin's SHA-256 (43 MB in 2.4 s), as the build
  matrix's installed `.deb` did too. Not verified: the Windows and Android apps' own fetch, the macOS and iOS reads,
  the model running in any app's web view, whether the Windows, Android and iOS apps carry the six texts beside them
  (no check reads them there), and how much each app grows (the macOS universal app may carry the pack twice).

### Fixed

- **The street's echo switched the whole city's sound off in a real browser.** The room's impulse response
  was created at 24 kHz, the rate every looped sound here is made at. A source resamples its buffer; a
  `ConvolverNode` takes a buffer at its context's own rate and no other, and throws for the rest. That throw ended
  the sound pass, and a sound pass that throws switches the soundscape off for good, so on the first frame with a
  room (every frame on the procedural city) the page reported its sound as unsupported and stayed silent: cars, the
  crowd, walk signals, speech and the check chime alike. It went unseen because the browser checks run with sound
  off and the unit tests' stand-in convolver took any buffer. Found by running the built page with its sound on in
  Chrome while checking car sound. It has been on main since #121 (11 November 2026) and is in `v1.2.0-stable-beta`
  as released: the tagged commit, built and opened in the cloud container's Chromium with sound on, runs its sound
  for two passes and then reports it unsupported. The impulse is now rendered at the context's rate, a convolver
  that refuses one costs the room and nothing else, and the tests' stand-in refuses a mismatched buffer as a browser
  does. What it is not: seen fixed in headless Chrome only (an offline render with a room, and the built page); no
  other browser, and no speaker, has played it.
- **The Safari check took a second shape of the hosted Mac's GPU hang for the page's failure.** On GitHub's Macs the
  virtual GPU hangs at every start of the city; `tools/browser/safari.mjs` reads the kernel's own lines for it and
  reports the city as NOT JUDGED. It knew one shape: the restarts the kernel signalled (`GPURestartSignaled`) and the
  app it then refused. On 20 December 2026 (`safari (macos-26)` on pull request 219, one `iphone` run of thirty) the
  hang came another way: a command timed out, the kernel's progress timer began a restart of the GPU 37,968 times in
  three and a half minutes (`progressTimerCheckInterrupt(): GPURestartBegin`), refused nobody, and Safari stopped
  answering its driver. The check found no hang and failed three checks that were the Mac's: the city, the page's
  script (which the driver could no longer read) and the next page's Safari session, which never started. Now
  `hangOf` takes those lines as a hang too (`begun`, beside the restarts signalled; the restarts the first shape
  begins from `hardware_error_interrupt` are not counted a second time), and the first reading of the log asks for
  them. With a hang known, what the driver could not read of a page is not judged: its words and Restart, its
  script's end, and its errors, where the error check used to pass on a page nobody had read. A Safari that will
  not start for a page after the GPU was given work is not judged either. Nothing else is excused: the run's first
  session, a page that was read, a Mac that is no virtual machine and a run without `--virtual-gpu` are judged as
  before. `safariCheck.test.ts` holds the second shape in that run's own kernel messages. Not verified: the change
  on a Mac in that hang, which cannot be called up; the next run that meets it is the proof.
- **The sandbox's escape probe left a tmpfs on `/mnt` where it ran as root.** `tools/sandbox/probe.sh` tries to
  mount a tmpfs as one of its escapes (`priv.mount`). On an unconfined host where it runs as root, which a cloud
  container is and GitHub's runners are not, the mount succeeded and stayed: an empty file system covered `/mnt` and
  whatever that host kept there until someone unmounted it. The probe now tries the mount on a directory of its own
  under `/tmp`, takes the mount off again and removes the directory. The verdict is still the mount's alone: the
  unmount cannot turn an escape into a denial. `tools/selfheal/sandbox.test.mjs` compares the host's mounts of that
  kind before and after the probe, and that the directory is gone.
- **`docs/ip-audit.md` still called the old `stable-beta` release published.** Julian deleted that release on
  20 December 2026; its boot file carried a retired name. The audit's first finding now says so, with what GitHub
  lists on 23 December, and the release is off the list of what is left for the owner. Its tag remains.

## [1.2.0-stable-beta] - 2026-12-23

Everything merged into main since `v1.0.0-stable-beta` (2026-10-12): 166 pull requests, #24 to #216, whose entries
follow. The release's tag is `v1.2.0-stable-beta`, made by `build-release.yml` on the owner's word; what CI showed on
the tagged commit is in the release's notes. As before, what needs real hardware (a GPU, a Windows desktop, a Mac,
an iPhone, a UEFI machine) is unverified from the cloud, and each entry says so where that is so.

### Added

- **The browser check says how much memory the GPU process held.** After each scenario `tools/browser/smoke.mjs`
  prints one `info` row, `the GPU process held at most N GiB at one time`: the high-water mark of the memory of the
  browser's GPU process (`tools/browser/cdp.mjs`, `gpuPeakBytes`, read from `/proc`; no row where there is none).
  On the software adapter the first frame of a start draws every material for the first time inside that process,
  and in the cloud container the process dies at about 6 GiB, which reads in the check as a start that never comes.
  Measured there on 2026-12-19, the Lakefront check's start in The Grand Ravine: 4.53 GiB before rain mode's
  particles (#210), and on main with them hidden at the start; 6.0 GiB and a dead process with them, on main and
  with #216 as it stood that day (as merged, #216 keeps them hidden until rain mode is on: 4.53 GiB). CI's own runs
  of that check on the same commit passed and said nothing of how near they were, until this row printed there: in
  this change's own two CI runs, 1.27 GiB at most over the 25 scenarios (`ultra`) and 0.85 to 0.92 GiB in the
  Lakefront check. So the 6 GiB edge is that container's browser's, not CI's. Nothing in the page changes.
  `src/gpuPeak.test.ts` (13 tests) holds the reading on a `/proc` of its own (another browser's process is not counted, a process that died and
  was started again does not lower the mark), the browser's latch, and the smoke's wiring.

- **Languages, first slice: the page can speak more than English.** The page's words now come from typed catalogs
  in `src/lang`, written in a small part of the ICU message format and formatted by the browser's own `Intl` (no new
  dependency): values, numbers in each language's digits, plurals by each language's own forms. English is the source
  and reads word for word as before. French, Spanish, Brazilian Portuguese and German are previews: offered, never
  chosen for a device by themselves. A visit's language is `?lang=`, else the one kept (`civic-simulation:lang:v1`),
  else the device's own where a catalog is complete for it, else English; `<html lang dir>` follows it. The touch
  Menu, the pad's menu and Sloane's card (Help) have a **Language** item that steps through them, each named in its
  own language, and the console has `lang [list|auto|<tag>]`. This slice translates the two menus and that item; the
  HUD, the cards, the onboarding, the first walk and the console's own lines stay English for now. Each translated
  line carries a fingerprint of its English, so a line whose English changes shows in English until translated
  again. `src/lang/catalogs.test.ts` holds every line of every language to the grammar, English's values and choices,
  the language's own plural forms, no direction or hidden characters, no markup or web address, and the 14A screen;
  a language in a script that screen cannot read is not offered. The translations were written by Claude and have not
  been read by native speakers. `docs/translating.md` is the translators' guide.

- **The player chooses the glass: Solid glass in the Menu, `access glass auto|on|off` in the console.** The black glass
  over the city (`src/brand/tokens.css`) was blurred or solid by the machine alone; now the player chooses too
  (`07_Execute_Actions/access.ts` `glass`, kept with the other accessibility settings, `?glass=auto|on|off` for one
  visit, `1` and `0` too). `off` is solid ink on every machine (`data-glass="solid"`), for a phone's battery and frames
  or a bright room; `on` blurs the city even on the lite profile and even where the system asks for less transparency
  (`data-glass="clear"`, the one rule it overrides), never in a browser that cannot blur; `auto`, the default, is what
  the page did before. With no city running the glass stays solid whatever the setting. Safari passes on no
  reduced-transparency setting, so on an iPhone this is the way to ask for solid glass short of high contrast. The
  touch Menu and the pad's menu have a **Solid glass** item beside High contrast, which turns what is drawn now (solid
  by any cause to blurred, blurred to solid) and is left out where turning it changes nothing drawn: a browser that
  cannot blur, and high contrast or the system's forced colours, which draw every panel flat whatever the glass says
  (`glassTurns`); `access` prints a glass line with what is set, what is drawn and why (the lite profile, the system's
  switch, high contrast, forced colours, a browser that cannot blur, no city). Forced colours (a Windows contrast
  theme) now fill every panel and card with the system's opaque Canvas (`tokens.css`): a forced colour keeps the alpha
  of the one it replaces, so until now the city showed through them, no longer blurred (seen in Chromium with forced
  colours emulated: the glass's fill came out white at 0.66, Canvas opaque). The console's `access` usage and
  completion now name `keys` and `glass`. Pinned by `access.test.ts`, `accessWiring.test.ts`, `brand.test.ts` and
  `commands.test.ts`; the browser smoke's lite scenario turns it on over the lite profile and off over `?lite=0` from
  the console, turns high contrast on over it, and reads the computed backdrop filter of every panel.
  `dist/index.html` grows by 2,701 bytes, from 12,953,650 to 12,956,351; the limit in `tools/verify/page_dist.mjs` is
  unchanged. Not verified: the blur's cost on a real lite phone with `access glass on`, and forced colours in a real
  Windows contrast theme.

- **The interface rests while nothing needs it, and comes back when it does (the quiet screen).** On a phone 360 px
  across the header, the minimap, Sloane's chip, the stick and up to six buttons stood at full strength over the city
  all the time. Now each fades to a ghost of itself once it has been read: the header and the readouts to 0.30, the
  minimap to 0.50, the speedometer to 0.55, the stick, the thumb buttons and Sloane's chip to 0.42
  (`brand/tokens.json` `glass.rest`). Only the opacity changes: every piece keeps its place, its size and its press, so
  a button is pressed at rest exactly as before. Everything is up for 8 s when the city shows and 4 s after a wake. A
  group comes back for its own news (another district, into or out of a car, a car in reach, a ping, the clock set, a
  different controller picked up, Sloane's card closing), for a press on its box, for a tap on the bare city
  (everything), and for a mouse that moves while it is not captured (what the cursor rests on stays up). The
  speedometer stays up over the posted limit and everything stays up while the pad's menu is open. A control under a
  finger is lit alone; a latch that is on stays lit. Cards, prompts that apply now, toasts, captions, the recording's
  chip and an open microphone never rest. It is off under high contrast, switch scanning, the dwell click, reduced
  transparency and forced colours, and by the player's own switch: `access fade off`, the Menu's Auto-fade item,
  `?fade=0`. The rules are one pure file (`src/07_Execute_Actions/idleFade.ts`, 12 tests beside it, which also hold
  each resting piece to a glass element and the styles to the token file); `idleFadeHost.ts` reads presses passively
  and writes `data-rest` on `<html>`, and `src/index.css` does the fading. The browser job has a new scenario,
  `quiet` (22 checks): as a phone held upright at 360 by 552 it reads every piece's opacity and box at rest and lit,
  taps the city, presses the header, holds a button, latches Run, walks with the stick, comes into reach of a car,
  takes the wheel and switches Auto-fade off and on in the Menu; on a desktop it moves the mouse, rests it on a panel,
  captures it, walks, clicks with it captured, types `access fade off`, `on` and `access contrast high`, and opens a script pad's menu. What it
  is not: one Chrome on Linux on a software GPU with injected events; the phone is a user agent, a screen size and
  touch emulation, the pad a script. The speedometer held up over the limit is tested in the rule book only (no car
  gets to speed in time at a few frames a second). The levels were chosen on screenshots of that software render; how
  they read over the real city on a real display, and on a phone outdoors, is unverified. A piece at rest is below the
  contrast the glass promises, by design: it is there to be found, not read. One thing the harness learnt: an injected
  touch's end is sent once the page has answered its start, so the page saw a plain injected tap down for 108 to 298 ms
  at 5 frames a second and for about 448 ms with its main thread held up further, which is a hold and wakes nothing
  (0 of 8 such taps counted; on a slower machine the check failed one run in three). The scenario's tap now carries its
  own stamps, 60 ms apart (8 of 8 on the same held-up page), and its row says how long the page saw the press down. A
  real phone stamps a touch when the glass feels it, so the city's rule, which reads those stamps, is unchanged.
- **Each of the 15 control actions is pressed in CI, by keyboard and mouse, by a gamepad and by touch.** The browser job
  has a new scenario, `controls` (`tools/browser/smoke.mjs`). On a desktop page it presses each of the 15 control
  actions with the keyboard and the mouse and then with a gamepad; as an iPhone lying down and as an Android phone held
  upright it taps, holds or drags each by touch. After every press it reads from the city what the press did: the avatar
  walked more than half a metre; the run was faster than 3.4 m/s and more than 1.4 times the walk; the head turned; the
  clock moved an hour; ghost view went on and off again; the HUD went and came back; one more ping stood than before;
  the microphone settled at the other of open and muted; the console opened and shut; a conversation opened with a
  stand-in partner and closed; the car's door opened; the handbrake held the car within 0.25 m through a second of full
  throttle on the city's own clock and let it go; the throttle drove it; the brake slowed it; the reset lifted it more
  than 0.15 m. That is 65 checks: 15 for each of the four families, one in each that counts those that passed, and one
  for the mouse, which a click on the city must capture and which must then turn the head with no button held (the drag,
  read with the mouse free, is the keys' own look). `src/controlsSmoke.test.ts` (4 tests) holds the scenario's list to
  the city's own `ControlAction`, each family's table to that list and the routine to a check for each action, so a
  control added to the city fails the test until the scenario presses it. What it is not: it is one Chrome on Linux on a
  software GPU with injected events; the gamepad is a script in place of the browser's gamepad list; each phone is a
  user agent, a screen size and touch emulation; the person Talk speaks to is a stand-in a debug hook offers. No real
  pad, no Safari, no Android system. It presses each action one way (W but not A, S, D or the arrows on foot, `]` but
  not `[`, no steering). *What is proven on which platform* now rests four cells on it (keys and mouse and the gamepad
  on a desktop, touch under the two phone profiles), which had said that touch left Run, Ping, Brake, Handbrake and
  Reset untapped and that a pad's triggers, shoulders and menu were never pressed in the city; no cell changes its word,
  since a stand-in stays "in part", and the table holds 291 proofs. Three things the harness learnt: a finger is lifted
  alone by a touch end that lists it (a touch move without it lifts nothing); a button in the pad's menu is let go when
  the page shows what it did, because a held one acts again after 380 ms and three of the city's frames under the menu's
  glass took up to 1.5 s on the software GPU; and a press at a fixed place does not always land on the city, because
  Sloane's card stands in the middle of a desktop window until she is answered, so the mouse now presses where the page
  says the canvas shows. That last one reaches the older `desktop` scenario too: its drag now begins on bare city with
  the mouse let go, and its note that a headless browser cannot capture the mouse is gone, since this one does. A second
  read of the scenario and of these words by Claude (two readers, each followed by one that tried to refute it) raised
  11 points, and 10 held: the handbrake's hold had been a count of frames, short enough on a fast machine for a car with
  nothing holding it to pass; the microphone passed at its first change, "opening" included; the line that counts the
  actions counted those failed without a press; the keys' look was never told apart from a captured mouse, and the click
  before it had landed on Sloane's card; the test took a call inside a comment for a call; a comment gave the list's
  order wrongly; and four more points were sentences here, in the manual or in the table that said more than a check
  read. Each is answered in the scenario, its test and the wording. Run here before CI: `desktop` and `controls` in the
  local Chrome on this change as it stands on main, every check passing (150 s and 462 s); an earlier run failed two
  gamepad checks on the menu fault named above, which is how that was found.

- **`cnslist` lists the orders a Crimson Noir Script file compiles to.** With the console's operating layer,
  `/bin/cnslist` (`src/07_Execute_Actions/terminal/cnsbin.ts`) reads and compiles a file as `cns` does, with `cns`'s
  messages under its own name and `cns`'s statuses for a file it cannot read or compile, and prints the orders instead
  of running them: each function under its header, and before the orders of each statement the number and text of the
  line it starts on (`; 5  for i in 1..4 {`, each control character in it shown as a space, so a carriage return or a
  backspace in the file never writes over the number on the screen). `cnslist -p` leaves those lines out and prints
  exactly what `noir asm` prints for the same source typed at the prompt before anything was defined: a test holds that
  for every source of the fuzz corpora, the probes and the lessons' lines that compiles both as a noir line and as a
  file, and another that every note of their listings sits at its line-table pair and shows that line. `cnslist -`
  reads the program from the input, and a second file is refused. The status is 0 when the file was listed, 2 when
  nothing was, and 1, with the system's message, when the listing could not be written. Nothing runs and the city is
  never read. The listing is written in pieces of at most 1,024 lines and 65,536 characters with a breath before each,
  so the rest of the system runs while a long one is written, and Ctrl+C (130), `stop` (143) and a closed pipe (141)
  end it as they end any program. Tab after `cns` now offers `cns` and `cnslist`. A print's types are named once a
  function rather than once a value, in code `noir asm` shares. The 12 tests of what `cns` does pass unchanged (its
  tests of its name, its page and the docs are only extended), and so does the golden digest of what every noir line of
  the fuzz corpora, the adversarial shapes, the lessons and the probes gives, `noir asm` listings included. The new page
  `man cnslist` is held to the manual's shape, and `man cns` and `man noir` name it. `docs/crimson-noir-script.md` has
  a new part, "Listing one: `cnslist`", whose examples `cnsbin.test.ts` runs as written. Tests: 11 in
  `noirscript/listing.test.ts`, 2 in `fuzz.test.ts` and 8 in `cnsbin.test.ts`.

- **Programs in files: `cns` runs a Crimson Noir Script program kept in a file.** With the console's operating layer,
  `/bin/cns` (`src/07_Execute_Actions/terminal/cnsbin.ts`) reads a file of at most 32,768 bytes of UTF-8 text, has the
  language check and compile all of it, and only then runs it, with the words after the file as its arguments:
  `cns sum.cns 1 2 3`, `seq 100 | cns sum.cns`, or a file whose first line is `#!/bin/cns`, run by its name from
  `~/bin`. `cns -` reads the program from the input, `-n` checks only, `-t` writes the steps the run took, and `-s`
  sets the step budget (100,000,000 unless given, from 1 to 1,000,000,000). A file has words a noir line does not:
  `arg_count`, `arg_i32`, `arg_f32`, `read_byte`, `has_input`, `read_i32`, `read_f32`, `put_byte`, `eprint`,
  `eprintln` and `exit`. The status is 0 at the end, n & 255 for `exit(n)`, 1 for a failure while running and 2 when
  nothing ran. A file that does not compile gives `NAME:L:C:`, the source line and a caret; a failure while running
  names the line where the failing statement starts, its source line and up to eight calls that led there. A program
  runs in turns of 16,384 steps and lets the rest of the system run between them: Ctrl+C (130), `stop` (143) and a
  closed pipe (141) end it as they end any program, one in the background leaves the prompt answering, and a program
  takes the same steps in turns as in one go. Each run has an arena of its own and shares nothing with the console's
  noir lines. A program that reads the city takes one snapshot of the tables when it starts, within the console's
  share of the city per turn, and a file that calls `tune`, `intent`, `cull`, `steer` or the first walk's exam is
  refused when it is checked, even with the elite tier open. A noir line typed at the prompt gives what it gave
  before: a golden digest of the output, error, steps, fault and `noir asm` listing of every line of the fuzz corpora,
  the adversarial shapes, the ten lessons' lines and a set of probes, computed before any change, passes unchanged,
  and `noir words` lists the same 81 names. The new pages `man cns` and `man noir` are held to the manual's shape.
  `docs/crimson-noir-script.md` has a new section, "Programs in files", whose examples `cnsbin.test.ts` runs as
  written, and five passages of that page now say what the code does (a redefinition across lines, the bytecode's
  pools and function table, what `words()` lists, where a string may stand, the f32 sum its tests pin). Tests: 19 in
  `noirscript/program.test.ts`, 5 in `resume.test.ts` and 5 in `lines.test.ts`; four more in `fuzz.test.ts` (the
  golden digest, the slicing check that runs corpus lines in quanta of 1, 2, 7, 64 and 4,096 steps against one run,
  the line table, and 800 seeded programs that use every file word with their input in random pieces); and 15 in
  `terminal/cnsbin.test.ts`, which runs `cns` end to end through the console and its layer. Not yet: integer types
  smaller than a cell, structs, pointers, calls that open files, a listing and a step-through tool for files, and
  compiled files.
- **What is proven on which platform, as a table a test keeps honest.** `MANUAL.md` has a new section, *What is
  proven on which platform*: 17 platforms (the web copy in six kinds of browser, the seven apps, the NixOS launcher
  and the three UEFI images of Crimson Noir OS) against nine kinds of proof (built, package checked, started, keys
  and mouse, touch, gamepad, auto-scaling, default model, real device). Of its 153 cells, 38 say a check shows it,
  44 that a check shows a part of it or shows it in a stand-in, 3 rest on a recorded run on a real device, 57 say
  nothing shows it and what would, and 11 do not apply, each with its reason. The data is
  `tools/verify/support.json`: 290 proofs. 283 name a line that stands for a check: a line of a workflow job (a
  step's name, the line of a job that calls another workflow, a build-target entry, a line of a step's script), or a
  test's title, a scenario's check or a line of a script together with the workflow step that runs it. 7 name the
  sentence of a document that records a run on a real device. Which step runs which files is said once, in the
  data's `runs` (fourteen steps), each with the lines that make it so. `tools/verify/support.mjs` writes the section
  from the data, and `src/supportTable.test.ts` fails when a named line has been renamed or removed; when it stands
  on two lines; when it is a comment (in a workflow a line that starts with `#` or what follows ` #`; elsewhere a
  line that starts with the comment mark of the file's kind, or a line of a block comment opened on a line of its
  own; a comment after code on its line is not seen); when its step or job is switched off with `if: false`, bare,
  quoted or as an expression, or the job's steps are written in a way the tool does not read; when its test is
  skipped where it is named or can be, or is a Rust test marked `#[ignore]` under a step that does not ask for
  those; when a step is said to run a file its entry does not list; when a "yes" rests only on workflows that run
  for a tag, on a schedule or by hand, or on one whose `on:` the tool cannot read; when a cell claims something and
  names no check; when a real device is claimed by a check, a document is given as the proof of a check, or a
  recorded run is anchored to the table's own quotation of it; when a target of the build matrix has no row; when
  the data holds a field the tool does not read, a key twice, or a name, note or remark Markdown would read as
  markup; or when the manual's lines are not what the data gives. What the table says plainly: every browser run in
  CI but the Safari check's is headless Chrome or Chromium on a Linux runner with a software adapter (no Firefox,
  no real GPU); the Safari check opens the web copy on hosted Macs and in the iOS Simulator, judges its start and
  nothing after it, and has not seen the city run there; wherever the city does run for an iPhone or an Android
  phone in CI, it is that Chrome given a phone's user agent, size and touch; of the seven
  apps only the Linux x64 one is ever started, and its city is never seen there; every boot of Crimson Noir OS is
  QEMU, and the files on its boot partition are never listed; and three rows alone have any recorded run on a real
  device (the web copy headless on one integrated GPU, the web copy on one Android phone, the Windows x64 installer
  on one laptop). No check was added or changed by this: it states what the existing ones show. The tool holds each
  claim to a line that exists; whether that check still runs as it did and proves as much as the row says is a
  reading the tool cannot make (a proof is held to the file its step runs, not to the part of the file the step's
  switches select). That reading was made by the author of this change, an AI assistant, and gone over twice by
  assistants of the same kind. First review: the readers of the rows raised 22 points (two of them faults of the
  tool), each tried by a second run, and the reader of the tool, its tests and the documents raised 19, which had
  no second reading; all answered (four "yes" turned to "in part": the package check of the three UEFI images and
  the Linux app's start; one "no" to "in part"; one "n/a" to "no"; the rest wording, anchors and remarks). Second
  check, of those answers: 28 points by three readers (8 on the rows and the list of steps, 16 on the tool and its
  tests, 4 on wording), with no second reading; the author went through each against the code, and all are
  answered (no cell changed its word; in the three UEFI rows nine proofs now name the line that makes the sentence
  beside them true; two step entries were narrowed to the files their steps run and a third names the lines that
  make it run its second file; seven sentences and two notes were corrected; and the tool learnt the spellings and
  file kinds it had misread). No person has signed any of it off. Run here before CI: the test file's 10 tests, and
  282 deliberate breaks of the tool, each of which fails a test.
- **An iPhone that has not had iOS 26 is told so first, and the check for it runs in a real older Safari.** The
  iPhone that started the Safari work may have been on any iOS, and before iOS 26 no browser on an iPhone turns
  WebGPU on. Three things change for such an iPhone. The recovery card (`bootFailure.ts`), which already opened
  with "This iPhone needs iOS 26" and the update, gains a step for an iPhone the update never reaches
  (`tooOldFor26`): "If Software Update offers no iOS 26, this iPhone cannot get it: open the page on a newer iPhone
  or iPad, or on a computer." (an iPad is told of iPadOS); its line on Lockdown Mode, for the home-screen app, which
  carries no Version token, now names iPadOS on an iPad and is left out where the system's own version (below 18.6)
  already says the iOS is older. The page's last way out, the watchdog in `index.html`'s head, which speaks when the
  page's script never ran (a browser too old to read it among the reasons), used to open with "couldn't start" and
  Restart and leave iOS 26 for its last line: on an iPhone or iPad known to be older than iOS 26 (Safari's version
  below 26, an iPad that says it is a Mac included; the system's own version below 18.6, in any browser there; or
  the home-screen app without WebGPU) it now opens with the same headline, what brings WebGPU, the update ("open
  the app again" in the home-screen app), that step and, where nothing told the version, Lockdown Mode, as the
  recovery card does for the same device, and says what happened to the load last. And `iphone.yml` gains a leg on
  macOS 15's runner, in the newest iOS Simulator older than 26 that its Xcode carries (`safari.mjs --ios-below 26`):
  it fails unless the Safari it got is older than 26 and has no WebGPU, the page's script runs to its end, and the
  card opens with that headline, then the update and the step, each sentence whole and in an iPhone's words
  (`deviceSays`), sending the iPhone to no other browser. Both iPhone legs also open the page with its script cut
  off half way, from a host of its own (`--cut`, `cutPage`, `judgeCut`): nothing of the page's script runs, and the
  watchdog's card must be up with its Restart button, send the iPhone to no other browser, and on the older iPhone
  open as the recovery card does. `safari.mjs` now refuses an option it does not read, so a misspelt
  `--ios-below` stops the run instead of quietly opening the newest iOS, and asks for a Safari session in the
  Simulator for ten minutes by the clock, printing each refused try: on 2026-11-28 main's first iPhone run after
  pull request 167 had four tries in three minutes all time out on a slow runner, before the page was opened, and
  passed when run again. Pinned by `bootFailure.test.ts`, `bootWatchdog.test.ts` and `safariCheck.test.ts`, the
  first two against the Safari check's own reading of a card. Not verified: a real iPhone, and any Safari older
  than the one the older leg opens, which this workflow does not open.

- **Six console lessons on files and the shell, and `^` and `~` in the bits lesson.** After the ten lessons in Crimson
  Noir Script, `tutorial` now lists six more under their own heading, "on files and the shell": 11 where you are (`ls`,
  `cd`, `pwd`, `..`, `~`), 12 files that stay (`mkdir -p`, `>`, `>>`, `cat`, `rm`, and what is kept between visits),
  13 joining programs (pipes, and `man -k`), 14 names in the shell (variables, quotes, `$(( ))`, `$( )`), 15 loops and
  questions (`for`, `if test`, `&&`, `||`, `$?`, `*`), and 16 your own program (a script made runnable with
  `chmod +x`). Each opens with the five W's in words a five-year-old follows, like the first ten, and writes only under
  `~/lessons`. Lesson 8 gains `^` and `~` (two lines; since the console layer the key left of 1 closes the console only
  from an empty line, so no lesson line starts with `^` or holds a backtick). A shell line is judged once the shell is
  back at its prompt with every typed line read, after everything it printed, even when it takes longer than its first
  moment (a slow phone) or a background job still runs; an empty Enter or a hint meanwhile changes nothing, while
  Ctrl+C, a lesson moved on or a line typed behind it means it is not judged. It counts as the lesson's as the shell
  reads it: outside quotes a space beside `|`, `;`, `&`, `<` or `>` is the visitor's to leave out (but `& &` is not
  `&&`), inside `$(( ))` every space is, inside quotes every space counts, and a loop typed over several rows counts as
  the one line. The walk's banner now says "sixteen short lessons: Crimson Noir Script, then files and the
  shell", and `tutorial` groups the list under two headings. `lessons.test.ts` runs every line of every lesson through
  the real console with its operating layer on (no city and a small city, each lesson in a fresh console, all sixteen in
  one console twice, each shell lesson after a `cd` elsewhere and a name already set), checks the shell facts the
  lessons state (`man -k`, `${#name}`, `unset`, `*`, `>` and `>>` among them), that no shell lesson writes outside
  `~/lessons`, that the home folder outlives a reload and `/tmp` does not, how a shell line is compared, and when a slow
  line is judged (one yes after its output, at three clock speeds) and when it is not; the browser smoke's `tty` scenario runs lesson 11's first
  two lines through the shell in Chrome.
- **The model ladder: the biggest local model each machine can run (recorded; no build uses it yet).** The new
  `src/09_Cognition/modelLadder.ts` holds eight rungs, smallest first: Qwen3.5 0.8B, 2B, 4B and 9B, Qwen3.8 27B,
  Qwen3.6 35B-A3B, Qwen3.5 122B-A10B (2 files) and 397B-A17B (7 files), all Alibaba Cloud's under the Apache License
  2.0 (Copyright 2026 Alibaba Cloud, none gated), each bartowski's Q4_K_M GGUF used unchanged, from 579,615,840 to
  248,259,061,152 bytes. Each is pinned by its Hugging Face repository and revision and every file's size and SHA-256;
  Hugging Face is the only place a build may fetch a model from (decided on 21 November 2026). `pickRung` picks the
  biggest rung a build can get that fits and answers fast enough. A rung needs its weights, its context's key-value
  cache (one layer in four keeps one), its fixed state and working memory. The machine gives its GPUs' free memory
  less max(1 GiB, 10%) and the city's share, and system memory less max(2 GiB, 15%) (a server: 3 GiB, 20%); a phone
  gives 45% of all it has. A rung sits on the GPUs; split with system memory where the runtime can split and the GPUs
  hold its cache, state and working memory; or in system memory. It is too slow under 1.5 times 8 tokens a second on a
  desktop (5 on a phone, 15 on a server), by bytes read a token over bandwidth (careful defaults where none is read).
  It stays under the ceiling the caller gives for the runtime and a cap a crash or a slow run set, which never rises
  by itself (a damaged cap counts as the smallest). Every number is a starting value. `third_party/model-ladder/`
  holds the licence texts byte for byte as the official repositories carry them (`LICENSE`, CRLF, for seven;
  `LICENSE.Qwen3.6-35B-A3B`, LF), a `NOTICE` and `SHA256SUMS`, and `.gitattributes` keeps git from converting either;
  the licence gate's policy lists the folder, under Apache-2.0 (`tools/license/policy.json`, and `licenceGate.test.ts`
  counts seven folders). The new `model-ladder` workflow asks Hugging Face, at the pinned revisions, for every rung's
  file lists, every repository's information and every official `LICENSE`, and checks every size, SHA-256 and licence
  text byte for byte, and three of the `NOTICE`'s statements about the repositories: no official one has a NOTICE file
  at its root, none of bartowski's has a licence or NOTICE file of its own there, and each names its licence as
  apache-2.0 (`tools/web/modelLadder.mjs check`); it also fetches the 0.8B and the 2B whole and hashes every byte.
  Tests: `modelLadder.test.ts` (11): the record (the git blob id of each licence copy is the one Hugging Face lists;
  that git converts neither copy on checkout is checked only in a git checkout), each rung's cache per token, the room
  and the need at their edges, the pick on eighteen machines from a 1 GB phone (none) to eight 80 GB GPUs (the
  397B-A17B), a small GPU never lowering the pick, the speed floor at its edge, the build's offer, the ceiling, the
  cap and steps down, nonsense readings, the tool passing the pins and failing each kind of drift by name, the tool
  failing by name each of those three statements that does not hold, and the workflow asking Hugging Face only.
  Documented in MANUAL.md and docs/ip-audit.md. The workflow passed on this change's pull request (28 November 2026):
  all 63 checks against Hugging Face, and the 0.8B and the 2B, fetched whole, match their pins. Not verified: that
  none of the official repositories is gated, which the tool does not check; every number in the rule on real
  hardware; that the runtimes the builds carry load these files (their llama.cpp has the `qwen35` architecture, but
  none of these files was run); the working-memory and fixed-state estimates.
- **Nightglass slice 2: indirect draws and dispatches, and copies within one buffer or one image, on the GPU.** The
  WebGPU back end no longer refuses these with code `device`. Before a render pass with indirect draws, a compute pass
  runs the draw check kernel (`nightglassKernels.ts`) over the app's numbers and writes checked ones into a page of
  slots, and each draw is made from its own slot, never from the app's buffer. So a draw the reference renderer skips
  (out of range, or bound where a buffer holds nothing) draws nothing on the GPU either. An indirect dispatch is
  checked the same way by the dispatch kernel, in the same compute pass just before it, and a count past the workgroup
  limit is skipped as WebGPU skips it. A copy within one buffer, which WebGPU refuses, runs through the submit's
  scratch region in chunks of at most 4 MiB. A copy within one level and layer of an image runs through a scratch
  image of its own format, in tiles of at most 1024 texels on a side. Two storage bindings of one resource that
  overlap, with one of them writable, are still refused (`device`, not yet). The strict fake of WebGPU gains the rule
  that a copy's aspect must exist in the image's format, and it records an indirect dispatch past the limit as
  skipped. The browser check (`page-nightglass`) now runs sixteen scenes, five of them new: `strips` (restarts in u16
  and u32 lists, base vertices), `vertex-reach` (an attribute whose bytes lie outside its buffer reads zero, a stride
  of 0, a buffer with no attributes), `indirect` (draws and dispatches the kernels keep and skip, 1000 workgroups
  along each axis, arguments written by the scene's own compute pass), `unwritten-position` (a triangle with a vertex
  that wrote no position draws nothing) and `fuzz-int` (32 seeded integer programs). The `memory` scene adds copies
  within one buffer and within one image. The corpus grows from 218 to 256 entries. The integer program generator
  moves into the Nightglass folder as `fuzz.ts`, and `lowered.test.ts` runs its 32 programs through the WGSL evaluator
  against the reference renderer. Locally, an independent review confirmed 6 findings, all fixed. A mutation pass then
  planted 137 faults in the back end, the fake, the planner, the scenes and the generator, and the tests missed 22
  groups of them, each confirmed by a second check. Each now has a test that fails under it, except one part: a draw
  check kernel that keeps a draw bound past the end of its index buffer, which Chrome's WebGPU refuses on its own
  before the GPU runs it. 985 tests across the folder and the Nightglass test files. Not verified on a real GPU, and
  nothing in the page uses Nightglass yet.

- **Nightglass slice 2: the browser check compares the WebGPU back end with the reference renderer.** In CI's
  browser job (first shard, `page-nightglass`), `tools/browser/nightglass.mjs` serves Nightglass's TypeScript to
  Chrome on its software WebGPU adapter (with the types stripped by Node, and only from the two Nightglass folders) and
  runs eleven scenes there with the WebGPU back end, while a Node worker runs the same scenes on the reference
  renderer. The scenes are in `src/01_Initialize_World/nightglassScenes.ts`: clears, memory, quads, facing,
  triangles, blend, texel-extent, storage, alu, constants and bindings. Each picture and word list is compared within
  the class the spec's ledger allows (`nightglassCompare.ts`: exact, 8-bit steps, float ULPs, WGSL's f32 accuracy
  table, and an edge mask taken from the reference only). Any WebGPU error, page exception or console error fails
  the run. So does a scene past 20 s or a run past 120 s, Chrome's start included. The corpus is compiled too, 218
  entries (every scene pipeline, a module per instruction family, the lowering's goldens, fuzzed modules and the two
  kernels), and any compiler message fails. A failing scene's reference, GPU and difference pictures
  are kept with the job's artifacts. The check found one real bug: Chrome's WGSL compiler treats f32 `!=` as
  ordered, so `NaN != x` came out false; the lowering now prints it as `!(a == b)`, with a golden and an
  evaluator freedom that fail without it. On SwiftShader, `texel-extent` is deferred for two words: SwiftShader
  reads the wrong mip level through a view whose base level is above 0, which a WebGPU page without Nightglass also
  shows. The check still holds those two words to the reference's value or the known wrong one, and compares every
  other word. `--serve` runs the same scenes on a phone's GPU (see the manual). Locally, five runs gave identical
  verdicts in about 15 s each. An independent four-way review with a skeptic per reviewer confirmed 9 findings, all
  fixed here: the deferral first waived the whole scene, the accuracy bounds were looser than WGSL's table, one
  scene's last draw was invisible, the 120 s cap missed a hung browser start, and some counted failures were
  untested. Not verified on a real GPU. Scenes that need indirect draws or copies within one resource come with the
  emulations next.

- **Nightglass slice 2, second part: the WebGPU back end, tested on a strict fake of WebGPU.** Five files in
  `src/01_Initialize_World/`, outside the air-gapped folder, let the host hand Nightglass the page's WebGPU device.
  `nightglassGpu.ts` has `prepareNightglassGpu`, which checks the device before anything is built, and
  `webgpuBackend`, whose device keeps the core's back-end contract: memory and heap budgets, buffers, images, views,
  samplers, binding sets, a pipeline layout per pipeline (an empty group where no lens reads a set, the hidden block
  at set 3), pipelines compiled from Lens through `toWgsl` without blocking, a submit held until its pipelines are
  ready with its bytes taken at once, fences, and the device lost on every WebGPU error path. `nightglassPlan.ts` is a
  pure planner: a submitted list becomes passes, binding changes, uploads, copies and readbacks through staging, with
  inline constants in shared pages; part of a depth image goes through a scratch colour image, because WebGPU copies
  depth only whole. `nightglassEncode.ts` turns the plan into encoder calls, and `nightglassKernels.ts` holds the
  checks indirect draws and dispatches will need, as Lens kernels tested against the reference renderer. Not yet
  supported on WebGPU, and refused before any work runs with code `device` while the device goes on: indirect draws
  and dispatches, copies within one buffer or one image level, and two storage bindings of one resource that overlap
  with one of them writable in a draw or dispatch (WebGPU refuses that; the spec allows it and the reference renderer
  runs it). The core changes with it: a float clear that would round to an infinity in a 16- or 32-bit float image
  is refused (`invalid`) on every back end, as the spec now says; the back-end contract gains `dropped`, so a submit
  cut off by a lost device lets go of its objects and leaves its fence free to reset, and `close`, so destroying a
  device frees what its back end pooled. The tests run on `nightglassFake.node.ts`, a strict fake of the WebGPU
  objects and calls the back end uses: real bytes for buffers and images; copies, clears, mapping and resolves run
  for real; draws and dispatches recorded with the state each sees; and 331 rules of the WebGPU specification, each
  refused as WebGPU refuses it, with an accepted twin beside it. Locally, not in CI: all 331 rules and 18 byte cases
  gave the same verdicts in headless Chromium on its software adapter (Chromium departs from the specification in
  two declared places, where the fake keeps the specification's behaviour). An independent four-way review with a
  skeptic per reviewer confirmed 24 findings, all fixed here, each with a test that failed first. They include a
  submit left unsettled when the device was lost, pooled buffers never freed, an infinite clear that Chromium
  refuses, and test gaps found by planting mutations in the fake, the planner and the encoder. 888 tests across the
  folder and the four new test files. Nothing in the page uses it yet, and no real GPU has run it: the browser check
  that compares the WebGPU back end's pictures with the reference renderer's comes next.

- **Talk to the person near you.** Walk up to a passer-by, someone you asked over or one of your hired agents, and the
  nearest within 4 m on your floor, on screen and with no wall between (a generated region's buildings count as walls,
  as the city's do) is offered: a label over their head with their name, their line and the key, and a **Talk to …**
  chip on the HUD. `T`, the pad's west face button (the d-pad's up held left-handed, which the label and the spoken hint
  then name), a tap on the chip or a spoken greeting ("hi", "excuse me") opens a small conversation panel beside
  Sloane's chip, never over it, with the transcript and an ordinary text field; you speak through the microphone or type
  (`src/08_Swarm/talkLink.ts`, `talkLines.ts`; `src/07_Execute_Actions/talk.ts`, `talkField.ts`, `TalkLayer.tsx`; the
  engine's side in `engine.ts`). As the conversation opens the person turns their head to you, while you stand in front
  of or beside them, and back as it closes (`App.tsx` names them to `engine.ts` `setTalkingTo`, its one caller); from
  behind their head does not turn, though the conversation opens and goes on there all the same. Where no place is clear
  of her chip (a phone held sideways, a large text size on a small phone, a narrow window) her chip is tucked away while
  the conversation is open, still mounted, and comes back when it closes. On a small phone at a large text size the
  panel then stands under the minimap, and takes the whole height only where even that band is short. Wherever the panel
  lies over the minimap or the HUD's microphone pill, on any layout, the microphone's switch moves into the panel's
  head, a tap away, and back to its corner as the panel goes; this is asked again as the pill widens with a sentence
  heard, and the switch moves in the same paint as the wider pill, and once the panel has come to rest over it (two
  frames on, its entrance over) the switch stays in the head until the panel goes, moves to another place, or the window
  or the text size changes (asked afresh on the next frame), so it does not hop in and out with each sentence. The
  answer is written onto the page's root element, never drawn by React, and the switch moves by the page's styles alone
  (a second switch in the panel's head shows while the corner's badge or the pill is hidden, keeping its place), so no
  box the page watches changes size with it, and through the browser smoke's conversations, on a phone and on a desktop,
  no error event reaches the page (no ResizeObserver loop). What the panel lies over before it comes to rest is
  followed, never held, so a panel that rests clear of the minimap leaves the switch in its corner, also in the next
  conversation after one at 200 % text, on a phone or tablet turned while you talk and after the Menu's Text size
  changes during a conversation. Where 11 rem is not left above the HUD's captions the panel stands over them, so its
  field stays in view, and the captions are out of sight until it closes or rises above them; on a wide screen they keep
  their place all the while, at least 16 rem wide when their words need it (or the frame), and the panel stays clear of
  the highest they have stood at this window size, text size and caption size, so it does not drop as a caption goes,
  and starts afresh when any of the three changes. They chat and do no work: a change to the city stays Sloane's, a
  spoken request for a skill still reaches the recruiter first, and a typed line never recruits. A reply comes from a
  model only when it is ready and cheap to ask (a model server on this machine, or the model in this page or the app
  once loaded on a desktop with a discrete GPU), never from the `claude` provider, and otherwise, or after 5 s, from
  original scripted lines for their role. The cognition router itself keeps a passer-by's reply off the gateway
  (`router.ts` `RouterRequest` with `cloud: false`, set by `onboarding/voice.ts` `personChat`): before any look, once
  auto has found the gateway, after the server it found stops answering, and with `claude` chosen, the script answers
  and no request reaches the gateway. A hired agent with a provider voice is heard at their head; everyone else speaks
  in an offline browser voice of their own, quieter with distance, with a caption saying where that lasts until they
  stop and follows them as they walk. A voice that never finishes gives the turn back after 10 s plus 0.15 s a
  character. The conversation ends on Done, Esc (from the field, the Done button or the page, never from another text
  field; with text in the field the first Esc clears it), the pad's button again, a goodbye, a line to Sloane (which
  goes on to her), walking away (past 6 m while nothing is in progress, past 6.1 m whatever is, or onto another floor,
  their feet more than 1.2 m above or below yours), a wall, a car, a card, the console, the pad's menu, a hidden HUD or
  tab, or a minute of nothing. 6.1 m is 2.4 m inside the 8.5 m reach of the head's gaze, where it is still fully turned
  (`TALK_GAZE_MARGIN`: 2.32 m rounded up, the most a running player and a partner walking the other way at a
  pedestrian's top speed can draw apart between two scans at 30 frames a second), and 1.2 m is half a metre and more
  inside the floor the gaze keeps to, so as you walk or run away, with a fresh physics state each frame at 30 frames a
  second and more, a conversation closes before the partner's head stops turning (the model the race test runs; a
  physics state that arrives late is not covered by it). A goodbye leans one way on purpose, since a missed one costs a
  press of Done and a wrong one cuts the player off. A line is never a goodbye when it ends with "?", when a question
  word turns a verb round ("which way is it, bye"), when it asks to be told something ("tell me where I need to go,
  bye"), when a clause asks whether everyone or the others, or the player or the one they talk to, have to go, wherever
  in it ("between you and me do the others need to go, bye", "given the time must I head out, bye"), or when a clause
  opens as a question after its small words, a lead-in from a fixed list ("I mean", "in that case", "quick question",
  "tell me", "to be honest", "as I said" and the like) and maybe a name: with a question word, or with a verb that asks
  before a person (I, you, we, they, he or she, everyone, the others and the like, and at the head of a clause my, your
  or the and a noun; MANUAL.md has the exact rule), as in "so do I have to go", "I mean do I have to go, bye", "does
  everyone have to go" and "do the others need to go". A clause that only looks like a question does not hold a goodbye
  open: a wish ("may it go well, bye", "may you have a great day, bye", "may we always be friends, bye"), a request or a
  statement ("have everyone over, bye", "do everyone a favour, bye", "Mira is everyone's favourite, bye", "have all the
  fun, bye"; but "boss is everyone's car ok bye" asks how it is, and "mira did everyone's family see you" and "mira was
  everyone's food good bye" ask too, so they stay open). "May" wishes only before a wish's verb and what it wishes for,
  from a fixed list (after he, she, they or a noun only where the clause then ends, maybe after soon, again, forever and
  the like, or only a farewell follows: "may the kids have fun, bye" closes, "may the kids have fun in the pool, bye"
  does not; after you a wish keeps its reach: "may you have a great day at work, bye" closes), and any other "may" first
  in a clause before I, you, we, they, he or she, everyone and the like, it or this, or the, my or your and a noun asks
  ("may I go now, bye", "may he come too, bye", "may they have water, bye", "may my friend come too, bye"); "have all"
  and "had all" first in a clause ask too ("have all the kids gone, bye"), but not before what a wish or a statement has
  there, when within six words, none of them a going word or a participle, the clause ends or only a farewell follows
  ("have all the fun, bye", "had all day, see you", "Had all I needed, bye"; "have all the best seats already gone, bye"
  asks). A clause typed with its own "?" before a farewell holds the line open when it opens as a question with its
  "may" read as "may", not as a wish, or has "have all" or "had all" at its head ("may we meet again? Bye", "Have all
  the fun? See you"), while "You too? Bye" closes. Otherwise a line closes when its last clause is a farewell alone ("ok
  bye", "bye Mira", "see you when I see you", the whole line "later", or typed "thanks, that's what I needed, bye"; only
  a word that takes it back, tags it or may lead into a question, such as "wait", "um", "er", "ok", "so", "eh" or "hey",
  is never the name after it, so "bye wait" stays open and "see you anyway" closes), and any other line only when
  nothing in it might ask (no question word, no verb that asks before I, you or the like, no "tell me", "wait" or "one
  more thing", no "?") and its farewell is the player's own, so "I have to go now" and "gotta go, see you" close and "I
  don't have to go" does not. A name as the subject is not told apart: "does Mira have to go" closes without a "?" at
  its end. Desktop Chrome's own recogniser, which reads where the page's own is not ready or not to be had, writes no
  punctuation, so a line heard there is one clause and a spoken "ok I know where to go now bye" stays open for Done. The
  page's own recogniser writes capitals and sentence punctuation, so a line it heard reads as typed, but where a rising
  voice asked it may write a full stop: a clip of "See you later?" came back "See you later." and closes, while typed
  "see you later?" stays open. "Where do I need to go?", "so do I have to go", "to be honest do I have to go, bye",
  "does everyone have to go", "bye, what do you do" and "nice to see you" never close, typed or spoken. The rule's
  patterns are compiled while the page is idle, once a page (`TalkLayer.tsx` `warmLines`: two short lines, each read in
  an idle moment or after 4 s at most, or after 2 s where the browser has no idle callback), so the first line the
  player sends need not wait for that. Done, Esc, the pad's button, a line to Sloane, a car, a card, the console, the
  pad's menu and a hidden HUD or tab cut the person off; walking away, a wall and their leaving let a line already being
  heard finish, and drop a hired agent's line still being prepared. The screen reader's opening line ends with how to
  finish, by how the conversation was opened: Escape after `T`, the same button again after the pad's, Done after a tap
  on the chip, a goodbye after a spoken greeting. MANUAL.md, Talking to people, has the details.
  - **What the tests check.** Who is offered and when the offer moves (`talkLink.test.ts`, with a 20,000-step fuzz: a
    conversation never changes person and closes only with a reason); the reaches nested inside the gaze's reach and
    floor, the 2.4 m margin worked out again from the same speeds and times and the engine's own crowd copy interval, a
    conversation closed past 6.1 m whatever is in progress and past 1.2 m off the floor, and a frame-by-frame race with
    a fresh physics state each frame at 30, 60, 120, 144, 165 and 240 frames a second, with and without half a
    millisecond of jitter, walking and running away and back at every phase of the scan and of the crowd copy, in which
    the engine never stops the partner's head turning in a frame before the one that closes the conversation
    (`talkLink.test.ts`; a state that arrives late is not in that model); every scripted line for every role, skill and
    time of day passes the 14A screen, never reads as a recruitment request and keeps to three short sentences, which
    lines close as a goodbye and which do not, typed, as Chrome's recogniser gives them and as the page's own writes
    them (a farewell alone in the last clause closes unless another clause opens as a question, a question word turns a
    verb round or the line asks to be told something; any other line closes only when nothing in it might ask; a
    question about going asked of a pronoun, everyone or the others after small words or a name, or of my, your or the
    and a noun after small words alone ("so do I have to go", "boss does everyone have to go", "do my agents have to
    go"), stays open with its mark or without, and so do a question after a listed lead-in or small word ("I mean do I
    have to go, bye", "quick question do I have to go, bye", "to be honest is it far, bye", "erm do the kids need to go,
    bye"), a question whether everyone or the others, or the player or the one they talk to, have to go after any
    lead-in, also before a farewell alone ("oh my god do the others need to go, bye", "between you and me do I have to
    go, bye"), a going denied ("I don't have to go") and a farewell taken back, tagged or left hanging ("bye wait", "see
    you tomorrow eh", "see you er"); a wish with "may" closes only with a wish's verb and what it wishes for, while each
    question with "may" listed beside the wishes stays open ("may they have water, bye", "may he rest a while, bye",
    "may the kids stay and have fun, bye"), and after a noun, he, she or they a wish closes only where the clause ends
    (maybe after soon, again, forever and the like) or only a farewell follows ("may the kids have fun again soon, bye"
    closes, "may the kids have fun in the pool, bye" stays open), while after you it keeps its reach ("may you have a
    great day at work, bye" closes); "may all" and a verb in the middle of a clause, and "have all" or "had all" after a
    plural that is the subject, tell ("Things may all change, see you", "Kids have all gone home, bye"); "have all" or
    "had all" first in a clause asks but before what a wish or a statement has there ("have all the students understood,
    bye" stays open, "have all the fun, bye" closes), and after a name only before people, a going or a participle, and
    even before what tells it asks when a going word or a participle comes in the six words after it ("have all the best
    seats already gone, bye", "had all my bags gone, bye"); a request or a statement with "do" or "have" before everyone
    or the others, and a possessive after a name that ends its clause, close, while the questions listed beside them
    stay open, and after a name "is", "are", "was" or "were", a possessive and how it is ask ("boss is everyone's car ok
    bye", "mira was everyone's food good bye"), and so does a possessive whose own verb is "see you", "have to go" or
    "got to go" ("mira did everyone's family see you", "mira does everyone's family have to go"); a clause typed with
    its own "?" holds a farewell after it open when it opens as a question with its "may" as it is or has "have all" or
    "had all" at its head ("may we meet again? Bye"), and those the test lists beside them close ("You too? Bye"); the
    prices Known lists as pinned; and a line that only its "?" makes a question closes as the page's recogniser writes
    it), 3000 random lines and the worst shapes (among them a lead-in said two dozen times before a typed mark) read
    quickly with no pattern backtracking without bound, a thanks that asks something answered as its question, and a
    roster name with a `$` in it said as written (`talkLines.test.ts`); the controller's openings, endings, timers, the
    model's patience, a request queued behind Sloane's answer given up at once, a reply that reads as a recruitment
    request replaced, a greeting or a question that only sounds like a farewell answered with the conversation left
    open, a voice that never ends handing the turn back, a hired agent's line still being prepared dropped at a walk,
    the screen reader's opening line after `T`, the pad, a tap and a greeting, the staring setter told once on opening
    and once on every ending, a busy conversation held to 6.1 m, the idle close and the 6 m walk-away after an Esc from
    the page clears a draft, and the label written only when it moves and kept inside the screen by its width and height
    (`talk.test.ts`); the field's draft after a sent line, Esc from the page, `T` from a focused button, a held key's
    repeats and the panel's places beside Sloane's chip, with the microphone's badge never under it, its field in view
    over the captions at any text size, the stick and the minimap kept clear where 10 rem is left, her column and her
    card kept on screen, and her chip never wider than the frame; on a wide screen at a large text size, her card a
    column whose Close, field and buttons never scroll away, its ORC Notice in the Controls list where the window is
    short at the text size, her chip under the frame's top, the captions keeping their place, the height the panel keeps
    clear for them let go as the window changes size, the text size changes or the captions change size, and the
    microphone's switch standing in the panel's head wherever the panel lies over the minimap or its pill, asked again
    as the pill grows, kept there through three sentences heard until the panel goes, held only for an overlap still
    there once the panel has come to rest (never for a box read before it rests: a phone's next conversation after one
    at 200 % text, a tablet turned) and asked afresh as the window or the text size changes, the switch moved in the
    paint that shows what put the panel over it, its answer written onto the page's root on a render, on an observer's
    call and on a change of the root's style, with no ResizeObserver callback drawing React and the panel itself never
    observed, these by running `Hud.tsx`'s and `TalkLayer.tsx`'s own code in a stand-in page; the line reader read twice
    while the page is idle, once a page (a line an idle moment, a capped wait, cancel and resume, and a timer where
    there is no idle callback); and, read as source, the band under her chip measured with no conversation open and each
    new place of the panel asking afresh (`talkLayer.test.ts`); how a talk press was made, kept as it is queued
    (`input.test.ts`); a passer-by's reply never sending any request to the Claude gateway (`router.auto.test.ts`,
    `chat.test.ts`); the person's voice tiers in Sloane's speaker, the line that names Sloane, the T key, the pad's
    buttons for both hands and each hand, the glyphs and the screen reader's line for each hand, and the HUD's snapshot
    field; and the wiring in `App.tsx` and `engine.ts`, read as source (the one adapter that names the partner to the
    engine's gaze, the partner's feet measured against the player's), with the caption kept alive driven through the
    real caption track (`talkLayerWiring.test.ts`). The browser smoke test's desktop scenario opens a conversation with
    a stand-in partner (`window.__SIM__.talk`) by `T` while a button holds the focus, checks that the field takes the
    keyboard, that `T` held on types nothing into it and that the panel stands clear of Sloane's chip at 960x540, sends
    "hi" and waits for the scripted reply, checks that the field lets go and that Esc closes the conversation, then
    opens it again and closes it with Done. At 200 % text it then checks Sloane's chip on screen with each of its
    buttons a click away at 700x500 and 960x540, and her goal view at 1280x720 with the field, Continue and Close inside
    her card and her line and the first goal to try in view; and conversations of eight lines with three caption lines
    at 200 % (1280x720, 1024x640, 900x600) and 150 % (1100x600, 1280x720): the microphone's switch a click away (the
    pill or its stand-in) and no pill under the panel, even widened by a long sentence, not even in the frame it grows
    in (a ResizeObserver of the test's own watches it), every caption line on screen and clear of the panel or out of
    sight while it stands, and the field and Send in the panel; and no error event reaching the page through all those
    conversation steps (a ResizeObserver loop is reported only so). Its phone scenario checks the chip and the panel on
    foot at fourteen phone and tablet views, the panel judged by the rules of Sloane's card and never over her chip
    (clear of it, or her chip tucked away and back once it closes), the microphone's badge on screen and a tap away
    while the panel stands (in its corner, or in the panel's head only while the panel lies over the minimap) and back
    in its corner after, and the stick wherever the band between the thumbs holds 10 rem; and at 200 % text at six phone
    views and 150 % at five, upright and sideways, Sloane's chip on screen, the microphone's badge as above and, with
    no, two and three caption lines at the foot, the field and Send in view; and, held sideways, the Menu's Text size
    changed during a conversation (667x375 from 200 % to 100 %, 568x320 from 200 % to 125 %): the conversation stays
    open, and the microphone's badge, in the panel's head at 200 % while the panel lies over the minimap, goes back to
    the minimap's corner, a tap away, once it stands clear; and at 200 % text, upright (375x812) and sideways (667x375),
    three conversations each opened from the Talk chip, the last with one, two, three, one, no and three caption lines
    coming and going at the foot while it stands; and no error event reaching the page through all its conversation
    steps. Both scenarios passed in a local Chromium on the software adapter; CI's browser jobs run them too.
  - **Not verified.** Real browser voices and their timing, an iPhone's Safari, Firefox, Android and any phone; what
    desktop Chrome's own recogniser writes (the tests take its lines as lower case with no punctuation), and what the
    page's own writes for a person's voice rather than a synthesized clip; the voice placed at a hired agent's head by
    ear; echo and barge-in on laptop speakers; screen readers; soft keyboards over the panel; a small model keeping to
    the person it plays; a partner's head turning, seen in a running city (the smoke's stand-in partner is no one in the
    crowd, so no head turns); and the race between a conversation's close and the head letting go when a physics state
    arrives late, leaving the crowd copy older than the race test's model (`COPY_AGE_MS` in `talkLink.ts`); how long the
    goodbye rule's patterns take to compile on a phone or in Safari; and whether the switch already stands in the
    panel's head in the first frame painted as a conversation opens (the smoke reads it once the panel has come to
    rest). Not in a headset or for players 2 to 4 of a split screen.
  - **Known.** Held sideways at a large text size where less than 10 rem is left between the stick's zone and the
    buttons (568x320 at 150 %; 568x320, 640x360 and 667x375 at 200 %), the panel lies over the inner edge of the stick's
    zone, and so does Sloane's chip on foot (and by 2 px at 640x360 at 150 %): the band above the stick is shorter than
    the panel's head and field there. Everywhere else held sideways the panel narrows down to 10 rem to stay clear of
    the stick, and the smoke test judges the stick wherever that band holds 10 rem. A short wide window does not hold
    the wide HUD, which overlaps itself; measured in Chromium on this build, in windows 640 to 1920 px across at every 5
    px of height from 900 px (200 % text) or 700 px (150 %) down to 500 px: at 200 % its microphone pill lies over the
    minimap's disc in windows up to 705 px tall 853 px across and wider (every width to 1920 the same), up to 725 px at
    768 and 800 px across and up to 770 px at 640 and 700 px across, and the disc lies over the progress chip up to 790
    px tall at those widths (1366x768 among them), 810 px at 768 and 800 px across and 855 px at 640 and 700 px across;
    at 150 % the pill lies over the disc up to 525 px tall and the disc over the progress chip up to 590 px, at every
    width. At 200 % in wide windows under about 560 px tall (700x500, 853x533 and 960x540 among them) Sloane's chip lies
    over the top of the minimap. Her chip lies over the microphone's pill at 200 % from 680 to 805 px tall in windows
    853 px across and wider, 700 to 825 px at 768 and 800 px across and 745 to 870 px at 640 and 700 px across, and at
    150 % from 510 to 600 px tall at every width (1024x576 among them). At 200 % her open card, centred (her goal view
    and her Controls list alike), covers the pill in every window under 1100 px across at any height from 540 to 1080
    px: the whole pill at 760 px across and less, its switch out of reach; from 790 to 940 px all but its left end, its
    centre taking no click; from 950 to 1090 px only its right part, its centre still a click away. `V` still switches
    the microphone. Where the conversation's panel lies over the pill, the switch stands in its head instead, and where
    a sentence heard widens the pill under the panel, the switch moves there in the same paint, so the widened pill is
    never painted under the panel (the desktop smoke test watches that frame in Chromium at 200 % and 150 % text). Once
    the panel has come to rest over the pill, the switch stays in its head until the panel goes or moves to another
    place, even if the pill narrows again meanwhile (the pill stays hidden all that while), and a window or a text size
    that changes asks afresh, on the next frame. While the panel stands over the captions (most wide windows at 200 %)
    they are out of sight, and the person's words are in the panel. In the smallest wide windows at 200 % her lines hold
    about three lines and scroll (61 of 205 px at 700x500). The captions' own place is not capped at the frame's top:
    with three caption lines at 200 % text, at every width from 640 to 1920 px, large captions (18 px) pass the frame's
    top in windows under 550 px tall and the window's top under 510 px, and huge ones (24 px) the frame's top under 604
    px and the window's top under 564 px. The goodbye rule's prices, pinned in `talkLines.test.ts`: without a "?" at its
    end, which Chrome's recogniser never writes and the page's often writes as a full stop, a question whose subject is
    a name, a noun or "these" closes ("does Mira have to go", "hey boss do my agents have to go", "do these guys have to
    go"); a meeting again after "may we" or "may all of us" closes even when it asks ("may we meet again, bye", "may we
    cross paths again, bye", "may all of us meet again, bye", "May we meet again soon. Goodbye."), and so does "had all
    my bags packed, bye", worded as "Had all my questions answered, thanks, bye" is; spoken after a name with no comma,
    "mira have all left bye", "mira have all eaten bye" and "mira had all the tickets sold bye" close, as "Kids have all
    gone home, bye" does (typed or heard with the comma after the name, "Mira, have all left, bye" stays open); "bye
    actually" and "bye sorry" close. These goodbyes stay open for Done: "Mira is someone special, bye", "Sam has
    everyone covered, bye", "Mira was someone I trusted, bye", "Today was everyone's day off, bye", "do your best, bye",
    "Did my best, bye", "Was my pleasure, bye", "Is all good, see you", "tell Will the plan, see you" ("Will" read as
    the modal), "Had all my friends over, bye", "Kids have all the bags packed, bye", "have all my bags packed, gotta
    go", "see you er", "see you tomorrow eh", "see you tomorrow hey", "see you later also", "Has someone waiting, gotta
    go" ("has" and someone first in a clause asks), "so do I, bye" (not told from a question cut short, "so do I?"),
    "whenever I can I go, bye", "sorry I can't I have to go, bye", "I wish I could I have to go, bye" and "yes I will I
    have to go, bye" (a verb turned after a clause of its own; typed or heard with a comma after that clause, "sorry I
    can't, I have to go, bye" closes), "to be honest was the best day ever, bye" and "erm was the best day ever bye" (a
    statement with no subject after a lead-in or a small word); after "have all" or "had all", a statement that runs on
    past six words ("had all sorts of fun with the kids today gotta go"), one with a participle after a person ("had all
    the fun I could have had, bye") and, after a name, a bare noun and a participle ("Shops have all prices reduced,
    bye"); after he, she, they or a noun, a wish the narrower list there does not hold or one that goes on past its
    words ("may they have a good one, bye", "may your plans work out, bye", "may she shine, bye", "may he win, bye",
    "may they enjoy their meal, bye", "may the force be with you my friend, bye"); and, spoken, "mira have all your
    things gotta go", "mira have all my thanks gotta go", "mira as do the others gotta go", "mira is everyone's best
    friend ok bye", "jo does everyone's hair see you", "mira has everyone's number got to go", "mira is everyone's
    favourite good night", "you have to go and so do i bye", "quick question answered thanks bye", "tell me later bye"
    and "i wonder see you" (typed or heard with their commas, the last seven close). Found by running the rule, not
    pinned by a test: "may we see each other again, bye" closes even when it asks, and so do typed "Boss have all left?
    bye", "come true" after any noun ("may the kids come true, bye") and, with no comma after a name, "had all" before a
    noun and a participle that is no going word ("boss had all the fun rides already closed, bye", spoken "mira had all
    the kids already eaten bye") and "have all" before more than six words and a going word ("boss have all the best
    seats in the whole big stadium already gone, bye"); a question that asks nothing about going, led into by words that
    are neither small words, a listed lead-in nor a name, with no comma after them, closes when a farewell alone follows
    in a clause of its own, typed or as the page's recogniser writes it ("between you and me is it far, bye", "real talk
    is it far, bye"; spoken, as one clause, or with a comma after the lead-in, it stays open); and these goodbyes stay
    open for Done: "take care er", "mira as does everyone gotta go"; wishes the list does not hold, such as "may
    everyone have a great day, bye", "may we all have a good night, bye", "may your day be great, bye", "may you have a
    great day off, bye" ("off" stops the wish) and "bye, may all your days be filled with joy"; more of the kind after a
    noun or they, such as "may the plan work out, bye" and "may they stay safe out there, bye"; and, spoken, "may you
    find what you seek bye" and "god bless you gotta go". Below 30 frames a second, as you walk or run away, the
    partner's head may stop turning just before the conversation closes.

- **The web copy is opened in a real Safari on every change** (`.github/workflows/iphone.yml`,
  `tools/browser/safari.mjs`). ci's browser job fakes an iPhone inside Chrome, which shows the page's layout and
  words for an iPhone and nothing about WebKit. The new workflow serves the built web copy on the runner and drives
  Safari itself through safaridriver, in four jobs: Safari in the iOS Simulator, Safari on macOS 15, and two on
  macOS 26, each on a Mac of its own: the city, and a drawing probe (seventeen small pieces of the renderer's work,
  each on a GPU device of its own, read back where there is a pixel to read). A probe first finds what the browser
  offers, and that decides what the page owes it: a browser with a working GPU owes a running city; one with no
  adapter, or no WebGPU, owes the card for exactly that, and on an iPhone a card that sends it to no other browser.
  **What CI has shown** (the runs of 2026-11-21 and 22): Safari 26.5 in the iOS Simulator, which WebKit gives no
  adapter, loads the page, runs its script to the end with no error and gets the no-adapter card in an iPhone's
  words; Safari 27.2 on macOS 15, which has no WebGPU, gets the card that says macOS 26 brings it; Safari 27.2 on
  macOS 26 gives the page and a worker a GPU device, reads a compute pass back right, and on a Mac of its own draws
  all seventeen kinds of work the probe has. **What CI has not shown is the city running in Safari.** A hosted Mac's
  GPU is a virtual one (WebKit gives a virtual Mac WebGPU only under its own switch, `WebKitAllowWebGPUOnVMs`), and
  on every start there the page's device was lost within five seconds, with no words from WebKit. The Mac's kernel
  log says why: `GPU hang: AppleParavirtGPU`, restarts of the GPU, then `Deny submissions/ignore
  app[com.apple.WebKit]`; the same hang once came during the probe's own small drawing, when the probe still shared
  a Mac with the city. So where the kernel writes that hang down (`--virtual-gpu`, `hangOf`),
  the check reports what it took as NOT JUDGED, a warning on the run, never a pass and never the page's failure,
  says when the hang came and during what, and still requires the page to be left with words and Restart; on a Mac
  that is no virtual machine nothing is excused. `--trace` keeps the WebGPU calls of a start, the page's and its
  workers', and a run with a failed or unjudged check prints the crash reports and the system log's account of
  Safari's GPU process. Pinned by `safariCheck.test.ts`. Not verified on a real iPhone, iPad or Mac.
- **Every app now carries the notices of the Rust crates it is built with.** The licence gate's first run found
  that the app packages carried notices for the model, llama.cpp and the page's bundled JavaScript, and none for the
  Rust crates linked into the app itself, whose licences ask that their copyright notice and licence text travel
  with every copy. `tools/license/notices.mjs` now writes `src-tauri/notices/RUST-CRATES.txt` (1,108,151 bytes) from
  the apps' lockfile, the crates' own packages and the Rust toolchain, in eight sections: the 426 crates with the
  licence each declares; where the source of each of the five MPL-2.0 crates is; the 253 distinct licence, copyright
  and notice texts (each once, under the crates and file names that ship it); for the 41 crates whose packages have
  no licence text of their own, their authors and the text of the licence taken; the 14 licence files that sit
  inside a package and cover something it carries; the notices written inside source files; the files in a package
  that are already built; and the Rust project's own statement of the standard library's copyrights for rustc
  1.97.0, the toolchain every workflow builds with. Nothing a package carries inside it goes in or stays out on the
  tool's own word: each such file must fall under a rule in `tools/license/policy.json` (`notices`) that records a
  reading of it, and a file no rule accounts for, a crate from anywhere but crates.io, and a licence file that
  is not UTF-8 each stop the run. Of the 14 licence files inside packages, ten are reproduced: llama.cpp's and four
  of the libraries it carries, the Unicode data licence of the tables `regex-syntax` compiles into every app,
  HIDAPI's notice with the two of its three licences this product can take, and the licence of the copy of the
  `spin` crate's code that `tracing-core` compiles into the Windows apps. Four are named and left out, with the
  reason: the third licence HIDAPI is offered under (the GPL, which this product does not take), and three files
  of the D-Bus source that `libdbus-sys` carries for a feature that is off. The file travels two ways: compiled into
  the app's program (`src-tauri/src/notices.rs`), so the bare Windows `.exe` and the library inside a phone's
  package hold it whole, and as `licenses/RUST-CRATES.txt` among every package's resources. Three checks keep it
  true: ci's `crate-licences` fails when the committed file is not what the registry and the toolchain give
  (`--check`), the build matrix and the Windows workflow read what they built and fail when the notices are not
  inside whole (`carried`, an `.apk` or `.ipa` read as the archive it is), and the Linux and macOS package checks
  fail on a package without the file at its committed size. `.gitattributes` keeps git from converting the file's
  line ends, since it is compared byte for byte on every runner.

  Three independent reviews were run before it was offered for merging. The first found eleven faults, among them
  that licence files below a package's top folder were never read and that the standard library's notices were
  missing. The second found thirteen more, and what it changed is the larger part of this entry:
  - A rule said no app is built with `tracing-core`'s copy of `spin` because the crate's `std` feature is on. It is
    off in both Windows apps: cargo's one answer for all platforms lists a feature when any platform has it on. A
    feature a rule needs on is now looked for in each app's own build (`cargo tree` for every Rust target of the
    seven app builds, with the features each is built with and the one the Tauri command line adds to every
    build), and that licence is reproduced.
  - The Windows apps link Microsoft's WebView2 loader, which the `webview2-com-sys` crate carries as files already
    built, with no terms of its own in the package. Every file of that kind in every package (2,829 in 15 crates,
    nearly all of them import libraries in crates no app's build takes) must now fall under a rule that says what
    it is and holds its SHA-256. The loader's nine files are byte for byte those of Microsoft's SDK package 1.0.3800.47, whose
    licence and notice are committed under `src-tauri/notices/carried/` and reproduced; the rule holds the SHA-256
    of each file, so a new loader is a new reading.
  - A notice can stand inside a source file with no file of its own: `futures-channel` carries a queue under
    Dmitry Vyukov's BSD-style terms that way. Every text file of every package that is neither a licence file nor
    the crate's own manifest (20,878 of 25,329 files) is now searched for the wordings by which the BSD, MIT and
    ISC licences ask that their notice go with copies, for a notice that asks to be preserved, for the names of
    the GNU licences and the Mozilla Public License, and for SPDX copyright tags; the third review added three
    wordings, below. It finds 298 files: 202 under the D-Bus source no app is built with, 12 more left out with a
    reason each (HIDAPI's C source for other systems, a build script, four documents), and 84 whose notices are
    reproduced as 30 distinct texts, among them those of the JSON library, the matrix multiplication from Mozilla's
    llamafile and the hash that llama.cpp carries, and four routines from FreeBSD's C library under Sun
    Microsystems' notice. The search knows those wordings and no others, and the file says so.
  - The `hidapi` crate's Windows backend is Rust written after HIDAPI's own C source, so "no app holds HIDAPI's
    code" was too strong: HIDAPI's notice, the headings of its Windows source (which name its authors) and its
    BSD-style and original licences are reproduced. The crate's build
    script is still headed by a GPL notice though its manifest declares MIT; the script runs on the build machine
    and is not in the app, and the disagreement is recorded in `docs/ip-audit.md` for counsel.
  - A rule's reason for leaving a text out is held to a form the tool checks: a mistyped condition, an empty list,
    or a condition on a rule that reproduces its text is refused. A crate under several licences at once is counted
    against every licence its expression names.

  The third review found notices the search had no words for, and places where the tool or its documents said
  more than was so:
  - **Notices in other words.** `tao`, which every app is built with, carries the W3C's licence for the key names
    it takes from the UI Events specification, and that licence asks for its full notice where users can see it;
    `dtoa`, which the Android app is built with, carries RapidJSON's notice, of Tencent and Milo Yip; `glib`,
    `tauri`, `brotli` and llama.cpp carry copyright lines with only a licence's name beside them. The search now also knows the W3C's
    wording, a copyright line with the name of the MIT, a BSD or the ISC licence beside it, and the GNU licences
    by their short names, and reads through the marks of code kept in comments. Fifteen rules were added, and
    thirteen of them reproduce a notice. The text of the MIT License after section 4 now says it is also for notices that
    name it without giving it.
  - **What the search still cannot find** is code that says which project it was written after and carries no
    notice of it. Five such places are known and named in `docs/ip-audit.md` (in `muda`, `wry` and `tauri`'s
    Android files, `zmij` and `simd-adler32`); their origins' notices are not in the packages and are not
    reproduced. That is left for the owner and counsel.
  - A built file is now known by how its bytes begin as well as by its name, and every rule for one holds its
    hash. Licence files under more names are read (`NOTICES`, `THIRD-PARTY-NOTICES`, `MIT-LICENSE`, anything in a
    `LICENSES/` folder). An SPDX licence tag is read wherever it stands in its line. A notice that is not UTF-8
    stops the run. A folder's "no app is built with it" is tried for every version of the crate that carries the
    folder's source. Cargo is asked with the feature the Tauri command line adds to every build.
  - One reader of the four broke the tool in 244 ways to see which tests would notice; 82 went unnoticed. Tests
    were added for every such break that could let a notice or a condition slip (26 of them were tried again
    afterwards and each now fails a test); breaks that only move a blank line are still not held. The same reader's
    findings added three checks: a feature a rule names must be one the crate declares (a mistyped name made "no
    app is built with it" true for ever), an excerpt must hold a copyright line, and a committed copy of terms may
    not be empty. A test now holds the first and last line of every excerpt, what every "no app is built with it"
    rests on, and the hashes of the committed WebView2 terms.
  - The documents no longer say that a person read each file. The rules record readings made while the tool was
    built; the tool holds each rule to its file and cannot judge the reading, and no lawyer has reviewed them.
    Two sentences in the shipped notices that no check holds were taken out (about the AppImage's copy of the
    D-Bus library, and a pointer to a document the apps do not carry).

  With licence files inside packages named, the notices hold the name of cpp-httplib's licence file, a string the
  Linux and macOS audits look for in the program as a sign of llama.cpp's HTTP code; the audits set the notices
  aside, whole copies only, before that scan, and still read everything else. What CI showed, on the version
  before the third review's changes: every check passed, with each app build holding the notices whole (the
  Windows executables, the Linux and macOS programs, the macOS app's resource, the `.apk`, and both the program
  and the resource inside the `.ipa`). An earlier run had stopped in `crate-licences`: the workflows set
  `CARGO_TERM_COLOR=always`, cargo painted the mark it puts on a crate it has already listed, and the tool does
  not read a painted line. It now tells cargo not to paint (`--color never`), and a test holds the flag. Run here
  before CI on this version: the generator against the registry and the toolchain (426 crates, rustc 1.97.0,
  1,108,151 bytes, `--check` passing, with and without that variable) and `src/licenceNotices.test.ts` (26
  tests). It is a machine check and not legal advice; whether a notice inside the program and a file in the
  package is all each phone store asks for is not settled by it.

- **The console has files, programs and a shell of its own.** The Ring-0 console (`~`, and full screen at `?boot=tty`)
  now carries a small operating system of its own behind the same prompt (`src/07_Execute_Actions/terminal/os/`). A
  console command typed alone runs exactly as before (`oslayer.test.ts` compares twelve of them with a console that has
  no layer) and every other line goes to the shell, whose messages start `ash:` as the console's did; a console command
  can stand in a shell line and runs through the same handler (`stats --once | grep fps`, `laws > laws.txt`,
  `time 18:30 && time`). The shell reads quotes, variables and their `${}` forms, `$( )`, whole-number `$(( ))`,
  file-name patterns, pipes, redirections, here-documents, `;`, `&&`, `||`, `&`, `if`, `while`, `until` and `for`, runs
  scripts (a runnable file in `~/bin` runs by its name), reads `/etc/profile` and `~/.profile` when it starts, and has
  24 commands of its own, among them `exit`, which closes the console and gives up the rest of the line, of a sourced
  file and of what was typed with it (`cd /nowhere || exit; rm -r *` removes nothing, on one line or two); `man sh` says
  what it lacks (functions, `case`, subshells, `set`, arrays, backquotes, aliases). `/bin` holds 67 programs (the file,
  text and system tools, `diff`, `cmp`, `comm`, `grep`, `sed` and `sh`) and the manual 70 pages in one checked shape,
  the pages saying under NOTES what a program does not do. Under them: a kernel of generator tasks run in turns of at
  most 256 calls, inside a budget of calls and a deadline the page hands it (30 ms for a typed line, then 4 ms every 16
  ms while it has work, the clock read every 8 calls), so a program that never waits still hands the page back at the
  deadline; descriptors, 64 KiB pipes, a terminal, a group per job, and Ctrl+C for the foreground job alone; a file
  system of drivers with an 8 MiB disk at `/`, read-only `/bin` and `/usr`, a 4 MiB `/tmp` and generated `/proc`, `/sys`
  and `/dev`, a write past a cap refused by name with nothing changed; and a regular-expression engine of its own that
  keeps every path alive at once, so a search costs at most 2 x instructions x (characters + 1) steps (`(a+)+$` on
  thirty `a`s and a `b` gives up within 5,000 steps), can pause mid-search for the other tasks and for Ctrl+C, and
  refuses back-references. The city reads as files (`terminal/cityfs.ts`): `/proc/city` holds what `stats`, `laws`,
  `kernel` and the rest print, the crowd and the cars as rows of numbers, and the namespace as a tree; a write under
  `/sys/city` (`echo 18:30 > /sys/city/time`) runs the same command with the same checks and tier locks, and neither
  earns a command's check. A console command the shell runs, or a file read or written, never answers a proposal (only
  `act ok`, `act no`, `y` or `n` typed alone do), and at most 32 of them run in one turn of the layer, the rest waiting
  for the next (a turn given because an answer arrived keeps the share it has and its time, each such turn is a task of
  its own so the page draws between answers, and Ctrl+C drops a command still waiting, one run under `timeout` too), so
  a loop cannot flood the engine's queue of commands or hold the page. A key, a token or a passphrase handed to a
  console command through the shell is kept as dots in the history, and in what `history` lists, as it was typed
  (quoted, escaped, with extra blanks, after `sh -c`, or over two lines; a key the shell builds from parts, `sk-$(...)`,
  is in no typed line as such); the reply to `read` stays out of the history; `jobs` and `ps -f` still list a job's line
  as typed. The disk is kept between visits in the page's own IndexedDB (`consoleDisk.ts`), one store for both consoles:
  an image sealed with SHA-256 and refused whole when any check fails, stored with a generation so a tab that fell
  behind writes nothing over a newer disk, never written over when it could not be read, and copied to a row of its own,
  never over an earlier copy and eight at most, before anything replaces an image that failed its check; a file left
  where one of the system's file systems is mounted is moved aside to a free name instead of costing the whole disk, and
  `umount` leaves `/bin`, `/usr`, `/tmp`, `/dev`, `/proc` and `/sys` mounted. Every wait on the store is bounded at 4 s,
  and a save the store does not answer counts as failed. The disk holds at most 4,096 files and directories, and its
  image is made in one walk of the tree that sizes it and one that writes it, copying each byte once: a few
  milliseconds, and with the browser's digest and the store's own copy a save of a disk near its 8 MiB takes a frame or
  two on a laptop (its restore at boot about as much), which is why saves are spaced by that cost. It is saved 1.5 s after a
  change (longer past 1 MiB, and at least 50 times as long as its last image took to make), when the page is hidden or
  starts to go (that save is one write committed at once, skipped when another tab has said it saved a newer disk, says
  to the other tabs that it saved as soon as it is committed, and cuts short a timed save still with the store; a
  change made in the last moment before a reload can still be lost, more likely on a large disk, where a change is sure
  to be kept across a reload only once its timed save has landed, 1.5 s for each MiB in use), and before `boot`,
  `map` or **Back to the city** reloads the page, which waits up to 4 s for it, once. A timed save is sealed, and the
  saved disk's seal checked before it is restored, with the browser's own SHA-256 where the page has it and it answers
  within 4 s. When files can no longer be kept, the console says so once. A shell line that holds `|`, `;`, `&`, `<` or
  `>`, or starts with a loop or `if`, earns a computers check when it is back at the prompt within 30 ms without an
  error; the console commands inside it earn none of their own. In the city, the key left of 1 closes the console only
  when pressed alone on an empty line, and only where it types `` ` ``, `^`, `²`, `§` or `½` or is a dead key, so `~`, a
  `^` or `` ` `` after text, and whatever else a layout puts on that key are typed like any other character (the repeats
  of a held key that opened the console are not); Esc closes it from any line. The folder imports nothing from outside
  itself and names no host clock, timer, storage or network (`os/airgap.test.ts`). Tests: 559 in 20 files under
  `terminal/os/` (a 21st, `kit.test.ts`, is the system they boot and holds none), 57 in `terminal/oslayer.test.ts`, 18
  in `consoleDisk.test.ts`, which uses a stand-in for IndexedDB (the browser's real one is not exercised by them), and 9
  in `consoleWiring.test.ts`, which pins the terminal's and the page's side from their source. Not yet: attaching a
  folder of the computer, full-screen programs and app windows, networking, programs written in Crimson Noir Script.
  `docs/console-operating-layer.md` is the design and `MANUAL.md`, "Files, programs and the shell", the use.
- **Nightglass slice 2, first part: Lens shaders lowered to WGSL, proved against the reference renderer.** A new
  `wgsl.ts` in `src/07_Execute_Actions/terminal/nightglass/` turns a verified Lens module of any stage (compute,
  vertex, fragment) into WGSL text, pure and deterministic: a typed tree printed in one regular form, every value a
  typed `let`, literals as exact bit patterns. It makes WGSL compute what the reference renderer computes wherever the
  spec pins a result, without leaning on the freedoms WGSL leaves an implementation: NaN rules in min, max, clamp,
  step and sign tested on the bits; saturating float-to-integer casts; exact integer-to-float; integer division and
  remainder by zero; round half to even; the library exact at its edges (zeros, infinities, NaN, domains); loops held
  to 65,536 turns with a counter per depth; raw word blocks; images (texel, put, extent, and sample with an explicit
  level or an implicit one from the raw coordinate's fine rates, a NaN rate giving the lowest level); derivatives;
  discard with helper lanes; the vertex entry's attribute limits, which read zero where the reference reads none, and
  its position started as NaN where a path leaves it unwritten; flat ports; and the 208-byte hidden block the back end
  will bind at set 3. What WGSL may approximate (the library's accuracy, filtering, the implicit level's arithmetic)
  is named in the spec's ledger. `index.ts` exports `toWgsl`, `positionSure` and `WGSL_HIDDEN`. Only the `stepwise`
  arithmetic option is still refused, by name. The limits change for the GPU back end: 11 uniform bindings in a
  stage (WebGPU's 12, less one the back end keeps), at most 8,064 bytes of shader variables (WGSL's 8,192 less 128 for
  loop counters), and a fragment lens that reads `front-facing` counts it as one of the 16 values between stages; the
  spec's Limits paragraph names all three limits below WebGPU's defaults, and a test holds it to the code. A WGSL
  parser, checker and evaluator in `lowered.test.ts` runs every lowered module in two modes, one resolving each WGSL
  freedom as the reference does and one taking each the wrong way, and compares it with the reference renderer: 400
  seeded compute modules (1,360,243 words bit for bit, 39,263 approximated components within WGSL's accuracy rules),
  nine hand-written families over special values, and 120 modules each of images and raw words, vertices and
  fragment quads. An independent four-way review with a skeptic per reviewer confirmed 12 of 23 findings (one
  sampling bug, one spec sentence, ten test gaps found by planting mutations), all fixed here, and a second pass of
  103 planted mutations led to tests that hold the differential's own checker to the ledger. 438 tests in the folder.
  Nothing in the page uses it yet: the WebGPU back end and the browser check that compares its pictures with the
  reference renderer's are the second part of slice 2.

- **Ten console lessons in Crimson Noir Script: the tutorial's second stage.** After the first walk ends at the
  console, `tutorial` lists ten optional lessons (your first line; names that remember; kinds of numbers; choosing and
  repeating; your own words; reading the city; the walls; switches inside numbers; four at once; under the hood), and
  `tutorial <n>` starts one (`src/07_Execute_Actions/terminal/lessons.ts`). The banner the console prints when the walk
  ends now says so in a third line. Each lesson opens with the five W's (who, what, when, where, why) in words a
  five-year-old follows, then gives one line to type at a time, on a row of its own. When the line typed is the
  lesson's (spaces aside) and the console prints what the lesson says it prints, the lesson says what just happened and
  gives the next line; a line of the visitor's own passes without a word, even one that prints the same thing. A
  `noir` line that stops with an error gets a pointer back to the line on every try, and the lesson's own line doing
  something else is told so, with `tutorial hint` saying what it needs. `tutorial hint`, `next` and `stop` steer a
  lesson. Finished lessons are marked in the list and kept in the page's storage (`civic-simulation:lessons:v1`,
  through the bridge's new optional `lessons` store, in the city and in the console alone), merged with what is stored
  on every read and write, so a console opened before the city was up, or a second tab, never wipes kept marks.
  `tutorial` alone now lists the lessons under the walk's stage; the exit program moved to `tutorial program` only. No
  lesson asks for the ~, ^ or ` characters, because on some keyboards those keys close the console. `lessons.test.ts`
  runs every lesson line through the real console and checks the output the lesson states: with no city and with a
  small city, in a fresh console and all ten in one console. It also pins what the lessons say about the language (a
  new `let` makes a new name while `=` is refused, a bare `3` beside `1.5` is taken as `3.0`, a `fn` anywhere on a line
  but never inside `{ }`, the million-step wall, one `f32x4` sum being one order, `noir asm print(1 + 2);` being five
  orders that cost five steps), that every try which needs an earlier line says so in its hint, the pointer on tries
  that stop, the yes given only for the lesson's own line, and the marks merged across two consoles. The `tty` browser
  smoke lists the lessons, runs lesson 1 line by line in Chrome, and sees its finished mark kept and listed.

- **A licence gate on every pull request, and what its first run found.** `tools/license/gate.mjs` holds the
  repository to `tools/license/policy.json`: every Rust crate of the six lockfiles is on a committed list
  (`tools/license/crates.json`, 550 crates) under a licence the policy allows (the permissive family, and MPL-2.0
  for five crates of the Tauri stack by name; nothing share-alike or non-commercial), no text file holds a name from
  the policy's list of other owners' names, every picture, icon and packed data file has a recorded origin, and
  every directory under `third_party/` carries its licence text and notices. `src/licenceGate.test.ts` runs it with
  the tests, and ci's Rust job gains `crate-licences`, which reads each crate's licence from the registry with
  `cargo metadata` and fails when the committed list differs (run here: 550 crates of 6 workspaces, 0 wrong). It is
  not legal advice: it refuses the mistakes a machine can see. Its first run found, and this change fixes: two
  screenshots of Crimson Noir OS that still showed the terminal's earlier name, which held a film franchise's mark
  (retaken from this commit's image in QEMU), two notes that spelled that mark, and rain mode still called by a
  film's name in a heading and two sentences of the manual, one entry here and the comments of 22 source files (no
  identifier, label or behaviour changed). Found and not fixed here, recorded in `docs/ip-audit.md` §8: the app packages carry no
  notices for the Rust crates linked into them (the entry above this one closes that); the boot file of the
  published release tagged `stable-beta` still contains the terminal's earlier name; and where the cover picture
  came from is unrecorded, which the gate prints as an open question on every run. Not checked by this: clearance
  of names in the trademark registers, and anything a lawyer has to read.
- **A check that the web copy and every download come from one commit, and the fault that let them part.** On
  21 November 2026 the web copy, the downloads and main stood at three commits for close to five hours while every
  run was green. Two causes. The `current` workflow picked its commit from the list of ci's runs that passed, and
  that list trailed the run that had just ended by some seconds, so a run built nothing for a commit ci had passed on
  and ended green: it now asks GitHub for the ci run that started it, by its id and its attempt
  (`tools/build/current.mjs` `choose`, `pick --tested --attempt`), and builds that commit when GitHub's answer for
  the run says ci, finished and passed on main in this repository. When the answer says anything else, the newest
  commit the list shows is built all the same, with a warning, and the run is red, not green, when that builds
  nothing. The other cause was the web workflow publishing a tested commit only while it was main's tip: on a day of
  merges the tip is seldom the commit a ci run just passed on, so the copy waited for a later run that might fail or
  be hours away. `web.yml` now takes its commit from the same tool (`current.mjs web-pick`): the newest commit on
  main that ci passed on, the tip or not, asked again just before the deploy (`web-confirm`), where a copy that a
  newer green commit has overtaken stops, so the copy never steps back. A run by hand publishes that same commit;
  with "tip" ticked it publishes main as it is, as a run by hand did before.
  The web copy now says which commit it is: each publish by `web.yml` puts `build.json` beside the page (commit,
  version, the build's name, the ci run and the publishing run; `tools/web/pwa.mjs`), outside the page, the worker's
  copy and the build's name, so the same page is still the same build byte for byte. A new workflow, `sync`
  (`.github/workflows/sync.yml`, `tools/build/sync.mjs`), runs after each run of web or current on main, every hour
  and by hand, with read access alone, and turns red when the web copy's `build.json`, the release's `current.json`,
  any required target, the tag `current`, a recorded file's size or SHA-256, or the disk GUID inside a UEFI disk
  image (which `build-image.sh` derives from the commit) does not name the newest commit on main that ci passed on,
  unless something is still on its way to mend it (a publisher's run that has not ended, its files replaced one by
  one among that; a publish minutes old; or, for what has never been published at all, such as a copy from before
  copies were stamped or a target new to the build matrix, ci still running on a newer commit, since that arrives
  with the first publish of a commit that has it). A publisher's run that ended having
  built nothing is its answer, so the look that run's end starts is red at once. Main's newest green commit, the web
  copy or the release unread after three tries is red too; a disk image unread is a warning. It mends nothing by
  itself: its red lines say which workflow to run by hand. A unit test now holds the product's version equal wherever it is typed again
  (`package.json`, `src/brand.ts`, `src-tauri/Cargo.toml`, both lock files) and Crimson Noir OS's own version equal
  across its crates and containment files. Shown by unit tests against stand-ins for GitHub and the site (the day's
  three states among them, and a look in the middle of a publish), by the disk GUID of the image published for
  `ad3b3b9`, read from the release, being the one that commit derives, and by the pull request's own `sync` run,
  which read the real site and release and said what was so: the web copy unstamped with a web run not ended, the
  downloads a commit behind with a current run not ended, both disk images read. Not yet seen: the `sync` workflow on
  main, a publish that carries `build.json`, and the `web` and `current` workflows started by a ci run under the new
  rule (a pull request cannot start them); the first web copy published after this change is the first with a stamp,
  and until then the check reports the web copy as unstamped, waiting while ci runs on the merge.
- **Crimson Noir OS boots on riscv64 (`uefi-riscv64`), the build matrix's tenth target.** Rust has no riscv64 UEFI
  target and its linker writes no RISC-V PE file, so the boot crate is built for the bare-metal target
  `riscv64gc-unknown-none-elf`, linked position-independent at address 0 (`crimson_noir_os/boot/riscv64.ld`) and
  written out flat behind a PE32+ header laid out by hand in `boot/src/arch/riscv64.rs` (machine 0x5064, subsystem 10,
  no relocation directory). The firmware relocates nothing, so the entry applies the image's own relative relocations
  before any Rust runs, and returns the firmware's load error if it meets a kind it cannot place. After
  ExitBootServices the serial line is the SBI console (its Debug Console extension, or the legacy console calls where
  that is missing), the clock the `time` CSR, and the image's own trap vector (`stvec`) sends every exception to the
  fault screen with its cause, value and return address. The keyboard is the serial console, as on aarch64; the
  decoder the two machines share moved to `arch/serial_keys.rs`. Everything above the machine layer is shared, and
  the compute self-test reaches the other two images' fingerprint (0x83765bab). `build-image.sh` takes the target
  (`BOOTRISCV64.EFI` on the ESP; the media's identity names the architecture, so the other two media's are unchanged)
  and refuses a file with no PE header; `boot_test.py --arch riscv64` boots QEMU's RISC-V `virt` machine with edk2, a
  ramfb screen and the serial line on a socket it types into; build-matrix.yml's third UEFI job bakes the media twice,
  compares the bytes, and boots the disk image through the tutorial and the terminal to power-off and the ISO to the
  self-test; the rolling `current` pre-release takes `crimson_noir_os-riscv64.img`, `.iso` and `BOOTRISCV64.EFI`
  with the other targets' files; and the `sync` check asks the riscv64 image which commit it is, as it does the
  other two. Checked in QEMU here: the riscv64 disk image through the whole boot test
  (`SELFTEST PASS`, the tutorial passed, `golden` matched, powered off), the ISO to the self-test, a second clean bake
  byte for byte, a forced breakpoint and a forced bad load on the fault screen, the terminal's 640 by 360 picture
  pixel for pixel the x86-64 image's, and the x86-64 and aarch64 images through the same boot test after the change
  (the x86-64 application's bytes are the ones main builds). An independent review of this change found five small
  faults, fixed with it and changing no byte of the image: the linker script reached a hosted riscv64 build too (the
  workspace's tests on a RISC-V Linux machine would not have linked); on OpenSBI each log line ends CR CR LF, which
  the source now says and `boot_test.py` folds when it prints the log; `boot_test.py` left its work folder, with the
  firmware's variable store, behind on every run; the `sync` check would have been red from the merge until the
  first publish of the new target (see the entry above); and three places still counted nine targets. Not booted on
  RISC-V hardware, where the screen needs a firmware that offers the graphics output protocol; a riscv64 build of
  the page's desktop app is not part of this.
- **The web copy's model download resumes where it stopped.** Where a worker of the page can open a synchronous handle
  onto the page's storage (Chromium browsers), the site's model no longer downloads into memory first: the page
  fetches, and the worker that copies a picked file writes what arrives into `agent-city-models/<id>/<file>.part` with
  a note beside it, `part.json` (the pin, the bytes written, the server's validator and the SHA-256 so far,
  `integrity.ts` now saves and resumes a running hash). It writes 8 MiB at a time and flushes the part before each
  note, so a dropped connection, the Stop, a halt of the city or the page's end leaves a part the next try picks up,
  and a killed tab loses what was not yet noted: up to 8 MiB in the worker's buffer and about 16 MiB more that the
  page had sent on to it (`AHEAD_BYTES`). The next try asks only for the rest, with `Range` and `If-Range` (the strong
  ETag, else `Last-Modified` when there is no ETag; never a weak ETag or a compressed body), and goes on only on a 206
  whose `Content-Range` starts where the part ends and totals the pin's size; a 200 starts over from the first byte,
  and a 416 or a range that does not fit is asked once more whole. The size and SHA-256 of the whole file are still
  the only gate before `meta.json`; a part that fails is deleted, and one that passes is renamed into place (or named
  by `meta.json` where the browser cannot rename). A note is trusted only when the pin, a validator, an age under 7
  days and the part's length agree, and the part's bytes, read back and hashed again from the first, come to exactly
  the hash state the note saved: a byte changed on disk anywhere since starts the download over (a part of this model
  near its end is about 398 MB read and hashed once before the rest is asked for). Bytes written in a visit are hashed
  as they arrive, not read back. A download holds a Web Lock for its pin as well as its directory's, so another tab of
  the city that asks for the same model meanwhile is told another tab is downloading it, and once that tab has kept
  it, that it is kept (the next try chooses it); a kept model's directory is never written as a part (it is looked at
  again under the lock, and the worker opens no part beside a `meta.json`). The store keeps one part per pin the page
  is built with and sweeps the rest; a part is never a kept model; the room check counts only the rest;
  `ask file forget <file>` removes that file's parts. The card says when the next try asks only for the rest, and the
  brain readout says held, and why, with its count starting where the part ends. Where no such handle opens, or the
  page has no storage it may write, the download is the one before, into memory first (its `App.tsx` wiring now shares
  the progress and the stop with the new path). The app's and the launcher's copies take the new path but give no
  validator, so they start over. The page still fetches only its own origin; the worker fetches nothing. After a
  deploy, `web.yml` asks the model's first byte, and its second under `If-Range`, and warns (never fails) when either
  is not a 206, the ETag is weak or missing, or the deploy changed the ETag of an unchanged model (the ETag it had is
  read just before the deploy). The look at the ETag before the deploy and the range look after it have a time limit
  each (2 and 3 minutes), and every call to the site in the deploy job has one, the older look after it at the
  manifest and the size now among them (20 s a call, the manifest asked six times at most; that look has no limit of
  its own), so a slow site holds the deploy 2 minutes at most and cannot hold the job after it without end.
  `native-e2e.yml` also runs on a change to `modelPart.ts`, now among the modules the console's router imports. Tests:
  `modelPart.test.ts` (8, new: the write and note order, hold and kill, every refused note, a byte changed on disk
  anywhere in a part, at the real 8 MiB write too), `siteModel.test.ts` (23, 6 new: a server on this machine that
  answers 206, ignores the range, changes its ETag, gives only `Last-Modified`, a weak ETag or gzip, answers 416 or
  another range, or cuts off mid-write; a flipped byte after a resume is refused and the part deleted; a whole part
  with a byte changed on disk is asked again whole), `modelStore.test.ts` (32, 11 new: the worker's writes, hold and
  pick-up, the sweep, forget, the commit with and without a rename, the old path where no handle opens, the rest's
  room check; two tabs that start the same download at once, a model kept by one tab as the other opens its part, and
  the worker refusing a kept model's directory), `integrity.test.ts` (7, 1 new), `inPage.test.ts` (forgetting a part
  by name) and `webApp.test.ts` (1 new: the time limits of the workflow's looks at the site). The browser smoke's
  `sitemodel` scenario, in Chromium, stops the page's own download at a fifth and finds the part and the readout's
  held, picks it up on the next visit with a 206 from that byte, has the server drop the connection two fifths in,
  finishes on the next click with each missing byte sent once, and still refuses a flipped byte. Not verified: the new
  `web.yml` steps, and the older look's new limits, on CI until CI runs them (they ran only against a fake site and a
  fake `gh`; the test reads only their time limits), whether GitHub Pages answers ranges with a 206 or keeps an ETag
  across deploys (the workflow only warns), the part path in Firefox, Safari, WebView2 and Chrome on Android, a
  full-size (397,808,192-byte) download and resume and how long its read-back hash takes in a browser, the rename
  fallback and handles whose calls return promises outside the Node fakes, storage running out partway and two tabs
  contending for a part in a real browser, and a tab killed mid-write in a real browser; the download where no handle
  opens (the one before) is now run only by the Node tests, no longer by the browser smoke.
- **CI refuses a web copy or a release file too big to publish.** The new `tools/verify/site_budget.mjs` has two
  commands, each printing one line per check with the size and the limit and exiting 1 with the folder or file named.
  `site <dir>` sums every file of the web copy, at any depth, and fails above 950,000,000 bytes (GitHub Pages
  publishes no site over 1 GB), naming the five largest files, and when anything there cannot be measured its line
  says the copy was not measured, with no size and no verdict, since a total short of a file is no total; `assets
  <file or folder>...` fails any file of 2 GiB (2,147,483,648 bytes) or more, which GitHub refuses as a release asset.
  `web.yml` runs `site dist-web` after the site's model and the speech pack are placed and before the Pages upload.
  `assets` runs last before each upload of a file a release carries: in `build-matrix.yml` on each target's
  `out/<target>/`, in `windows-app.yml` on its installer, `.msi` and bare `.exe` folders, in `build-release.yml` on
  the baked media (its bake job now sets up Node, with GitHub's own `actions/setup-node`), and in `current.yml` on
  every artifact it downloads, in its publish job and its dry run. In `build-release.yml`, `build-matrix.yml` and
  `windows-app.yml` the tool is read from a sparse checkout of the workflow's own commit (`github.sha`, in
  `.size-check/`), not from the commit the job bakes or builds: a dispatch for a tag that exists bakes that tag's
  commit, and `current.yml` may have the other two build an older commit ci passed on, either of which may predate the
  tool (every release tag so far does). A size is what `fs.stat` says the file holds (a sparse file at its full
  length); a symbolic link is followed and counts at the size of what it names, and a link to nothing, to itself or
  back into a folder that holds it fails by name (a link whose target is there but cannot be read gives the system's
  reason, never "does not exist"). The limits are constants: the command line takes no flag and the tool reads no
  environment variable, so no workflow can move a limit or skip a check. `tools/build/macAudit.mjs` now takes its
  `ASSET_LIMIT` from the new tool, so 2 GiB has one source, and keeps its own check of the `.dmg` and the zip;
  `MAX_BYTES`, the page's own budget in `tools/verify/page_dist.mjs`, is unchanged. `build-matrix.yml` also runs on a
  pull request that changes the tool. Tests: `siteBudget.test.ts` (9) pins both numbers and macAudit's limit as the
  same one; passes and fails each check by name at its edges, by size alone and through the command line over sparse
  files (the copy at exactly 950,000,000 bytes passes and one byte more fails; a file one byte under 2 GiB passes and
  one of exactly 2 GiB fails); measures links (and still checks when the tool is run through a link to it, rather than
  exit 0 unseen); refuses a flag; and reads the five workflows: each of the six steps checks the files its job then
  uploads (or, in the dry run, plans), with no condition (no `if:`, first key or not, no `continue-on-error`, no `||`
  after the command, its run line pinned whole) and reads the tool from the workflow's own commit; and shows those
  rules refuse each such skip, and a check read from the commit a job bakes or builds. A web copy built in the
  container on 21 November 2026 (`npm run build:web`) measured 12,416,491 bytes, and 453,986,789 with sparse stand-ins
  of the site model and the speech pack at their pinned sizes beside their real manifests and licence files. Not
  verified: the steps on CI until CI runs them; GitHub's own limits can change.

- **Nightglass, the console's own explicit graphics interface (slice 1 of 3).** A new air-gapped folder,
  `src/07_Execute_Actions/terminal/nightglass/`, holds a low-level GPU interface of the product's own, with its own
  names throughout and its specification in `docs/nightglass.md`: an instance lists adapters; a device opens with
  chosen limits and features; memory of four kinds (device, images, upload, readback, the host kinds not coherent,
  so `flush` and `invalidate` are explicit) backs buffers and images bound into it by hand; views, samplers, binding
  layouts, pools and sets, pipeline layouts with 128 bytes of inline constants, render and compute pipelines; command
  arenas and lists recorded between `begin` and `end`, with passes begun and ended inside them, barriers with
  explicit stages, accesses and image layouts, copies, updates and indirect draws and dispatches; queues, fences and
  semaphores. Shaders are **Lens**, its own binary form (typed SSA with structured control flow), with a builder,
  a checker that refuses anything ill-formed or ill-typed, an exact encoder and decoder, and a disassembler. With
  checks on, every submit is simulated first: a missing barrier (`hazard`) or an image in the wrong layout
  (`layout`) refuses the whole submit before anything runs. A usage-scope rule refuses, as it is recorded, a pass or
  dispatch that both writes and reads one resource. The first back end is a deterministic CPU reference renderer
  (`soft.ts`): 1/256-pixel snapping, the top-left rule, clipping, four-sample coverage and resolve, quads with fine
  derivatives, perspective-correct interpolation, mip-mapped sampling, depth, blending, and a Lens interpreter whose
  per-submit step budget stops a runaway shader (and loses the device, as a GPU watchdog would). Calls run one at a
  time, only objects Nightglass made are taken (a copy or a Proxy of one is refused before its code runs), and a
  caller's list is read once, so nothing a caller's getter does lands between a call's checks and its work. 348 tests
  in the folder pin it, among them seeded fuzzing of the binary form; an air-gap test keeps the folder free of other
  interfaces' names. Nothing in the page uses it yet: slice 2 adds the WebGPU back end and a browser check that
  compares its pictures with the reference renderer's, slice 3 the surfaces and the interface kit every console app
  is to draw with.
- **The macOS app carries Sloane's model and runs it in its own process.** The build matrix's `macos-universal` job
  now builds both slices of the universal app with `--features native-runner` and the model overlay, and puts Qwen2.5
  1.5B Instruct (`Qwen2.5-1.5B-Instruct-Q4_K_M.gguf`, 986,048,768 bytes, Apache-2.0) into the `.app` under
  `Contents/Resources/models/` with its `LICENSE` and `NOTICE`, and llama.cpp's MIT text and notice under
  `Contents/Resources/licenses/llama.cpp/` (`bundle.macOS.files` in `src-tauri/tauri.model.conf.json`); the `.dmg` and
  the zipped `.app` each hold that `.app`. The job fetches the file as `windows-app.yml` and the Linux jobs do (the
  pin's own cache, Hugging Face only on a miss, `siteModel.mjs app` on every build; the model's steps now run for the
  jobs marked `model: true`). The runner is compiled under one cfg, `native_runner`, which `src-tauri/build.rs` sets
  where the feature is on and the system is Linux or macOS (`RUNNER_OS`; `Cargo.toml`'s target table names the same
  two, and a Rust test reads both), and `main.rs`, `runner.rs` and `model_file.rs` ask only that; Windows, Android and
  iOS are unchanged. The plan puts every layer on the GPU on Apple silicon (Metal: `GPU` in `runner.rs`) and keeps the
  processor alone on Linux and on an Intel Mac. The app needs macOS 11 or later: `bundle.macOS.minimumSystemVersion`
  is 11.0, and `tools/build/matrix.mjs` gives the build the same `MACOSX_DEPLOYMENT_TARGET`, read only when a build
  asks (`current.yml` loads `matrix.mjs` from a checkout of `tools/` alone, and `currentBuild.test.ts` loads it so).
  llama-cpp-sys-2 passes every `CMAKE_*` and `GGML_*` variable to both slices alike and reads none per target, so the
  Intel slice's settings come from a CMake file that runs inside llama.cpp's ggml project for that architecture alone
  (`tools/build/macos-slices.cmake`, through `CMAKE_PROJECT_ggml_INCLUDE`, its hash in `GGML_SLICES_SHA256` so an edit
  rebuilds llama.cpp): Metal off, and SSE4.2, AVX, AVX2, FMA, F16C and BMI2 on, the instruction sets the runner's
  processor check asks for before llama.cpp starts (cross-compiled on the Apple silicon runner, ggml would otherwise
  build that slice's CPU code without them); the arm64 slice keeps ggml's own defaults, Metal on. The job frees disk
  first (the Android SDK, CodeQL and .NET), prints it between the heavy steps, removes the copies of the model Tauri's
  build step leaves beside each slice's binary, zips the `.app` stored (`ditto --zlibCompressionLevel 0`), moves the
  `.dmg` into `out/`, uploads both uncompressed, and leaves the app, those copies and llama.cpp's CMake folders out of
  its build cache. That cache's key now also hashes `src-tauri/Cargo.toml`, `native/llm/Cargo.toml` and
  `macos-slices.cmake`, the files that decide how llama.cpp is built, beside both lockfiles: actions/cache saves
  nothing after an exact hit, and this change left the lockfiles as they were, so the key of the entry saved before
  the runner would have been hit on every run and llama.cpp built again each time; every target's key moves once, each
  restoring its last entry by the key's prefix (`buildMatrix.test.ts` pins the list). Before any upload it fails
  unless the new `tools/build/macAudit.mjs` passes six checks: `package` (the `.app`, the `.app` in the `.dmg`,
  attached read-only with hdiutil, and the `.app` in the zip hold the model at the pinned size with its licence and
  notice and llama.cpp's texts, nothing holds the tiny test model, and the `.dmg` and the zip are each larger than
  nine tenths of the model and under GitHub's 2 GiB), `archs` (`lipo -archs` lists arm64 and x86_64), `libraries`
  (`otool -L`, slice by slice: only `/System/Library/` and `/usr/lib/`, no OpenSSL, curl or OpenMP, no `@rpath`
  library outside the app), `minos` (`otool -l`: each slice's minos at most 11.0), `symbols` (the Linux check's banned
  list, against each slice's Apple linker map, `-Wl,-map`, which `build.rs` now writes on macOS, one leading
  underscore taken off each name; the binary's strings; `nm -u -m` for each slice) and `slices` (llama.cpp's build
  output for each slice, and Metal's shader strings in the arm64 slice alone). `macAudit.test.ts` (7) runs every
  command end to end over universal Mach-O binaries it makes with clang, ld64.lld and llvm-lipo and reads with
  llvm-otool, llvm-lipo and llvm-nm, which print as Apple's tools do, each passing a good one and failing a bad one by
  name (one slice, macOS 12, a Homebrew OpenSSL, an `@rpath` library outside the app, a kept download symbol, a
  `connect` import, a planted string, Metal in the Intel slice, a missing model or notice, the tiny model's name). The
  map is read in both of Apple's forms of an archive member: classic ld64's `lib.rlib(member.o)`, which ld64.lld
  writes, and ld-prime's `lib.rlib[N](member.o)` (Xcode 15 on, the macOS runner's linker), which the test takes from a
  fixture and from ld64.lld's maps rewritten to it; no real ld-prime map has been read. `buildMatrix.test.ts` pins the
  build step's four settings as literals and `macos-slices.cmake`'s condition, FORCE lines and status lines.
  `native-llm.yml`'s Apple silicon job now also reads a few greedy tokens of the 1.5B model with the macOS plan
  (`desktop.rs`, whose GPU is `runner.rs`'s own expression), printing the devices llama.cpp found and where the
  model's weights went, read from llama.cpp's own log of its weight buffers (the GPU only when a buffer not the
  processor's holds some, so a listed GPU is not taken as proof); it fails when no token comes or no such line is
  logged, not when Metal is missing. llama.cpp's CMake configuration was run in the container for each slice as
  Darwin: the x86_64 slice printed Metal off and `-msse4.2;-mf16c;-mfma;-mbmi2;-mavx;-mavx2`, the arm64 slice kept
  Metal on. `third_party/llama.cpp/NOTICE`, `NOTICE.md`, `docs/ip-audit.md`, the 1.5B model's NOTICE and
  `siteModel.mjs` name the macOS app, and the model's carriers test holds four. No workflow starts the built app: an
  answer from it would need a WebDriver for WKWebView, which tauri-driver lacks on macOS, or new product code, so the
  launch is left out. The first macOS build in CI failed to link the Apple silicon slice: below macOS 15 ggml's Metal
  code calls `__isPlatformVersionAtLeast`, which clang's runtime (compiler-rt, `libclang_rt.osx.a`) defines and rustc
  does not link, so `src-tauri/build.rs` now links that archive on macOS where the runner is compiled, found through
  `xcrun clang -print-resource-dir`, and stops with a sentence when it is missing (`desktopShell.test.ts` pins it).
  Not verified: the macOS build itself until CI runs it, the app in WKWebView (WebGPU there, the recovery card, the
  console alone), how fast Metal answers, any run on an Intel Mac, and Gatekeeper with this unsigned app.

- **One readout says which brain Sloane is using.** `src/09_Cognition/brainReadout.ts` answers, read-only, which
  brain answers Sloane (a model server on this machine, the gateway to the Claude API, which answers from off this
  machine and is never called local, the model the app carries, the model kept in this page, or the scripted planner)
  and how the model this build gets by default stands (on its way with its byte count, checked by the app, kept, not
  decided yet, held back and why, or none where this page is served none). `readBrain()` returns one frozen object
  (`provider`, `settled`, `brain`, `local`, `gateway`, `server`, `model`, `where`, `downloading`, `default`), the same
  object until something in it changes; `subscribeBrain(listener)` returns the unsubscribe; App.tsx binds it as the
  city or the console alone builds its router, and before that `readBrain()` returns `BRAIN_UNKNOWN`. A model chosen
  with `ask provider` that the page already knows cannot run (the app's runner failed or is absent, this page cannot
  run a model, or it keeps no model file) reads as the scripted planner, with the reason. Under `auto`, a look that
  found nothing reads as the scripted planner until the page keeps its default model; from then on, and once
  `ask model auto` or a look stopped part way has set aside the look before it, it says her next answer looks again. A
  default model got this visit and then forgotten with `ask file forget` reads as held, not kept. It reads only what
  the page holds in memory: the router's provider and settings, and two new reads, `lookState()` (whether a look
  stands, whether one runs, and what it found) and `onChange(listener)`, the router's own change hook; what the app
  last said of its model (`nativeMind.ts` `status()`, from the boot's question, a look or an answer, and, while the
  app checks its file, from the city asking the app again from memory about once a second until the check is done),
  whether this page has the app's model at all (`present()`), each change of either told by `onStatus(listener)`;
  whether this page keeps no model file as last listed (`inPage.ts` `empty()`); the site model's job; and what the
  page already noted of that model (whether its source offers it, whether it is kept, read again after a forget, and
  the line the page's own start ended with, which App.tsx used to write only to the browser's console). It never asks
  a provider for its models or an answer, never fetches the manifest, never starts the job and never asks the shell.
  `ask` alone prints its line as a new `brain` row after the provider and `found` rows, in the city's console and in
  the console alone; every other row is as it was. With `?debug`, `window.__SIM__.brain()` and `onBrain(listener)`
  read it. Tests: `brainReadout.test.ts` (19, over the real router, native provider and site job, with every fetch,
  every list and answer, the shell's runner, the job's start and the site's offer throwing once the readout is made,
  checked after the calls a provider starts a turn later would have arrived: each provider under auto before, during
  and after a look, and each chosen at the console, maps to its brain and its line; a chosen model known not to run; a
  default kept since a look found nothing; `ask model auto` and a look stopped part way; every default state; each job
  change, the app's check reported during an answer, the check done and a forget (through a stand-in for App.tsx's
  bridge) each tell a subscriber once; unsubscribe; the unbound value; App.tsx's wiring of the keep, the forget and
  the check, pinned in its source; the module imports types only), `router.auto.test.ts` (`lookState`, `onChange`,
  `ask model auto`, a look stopped part way), `nativeMind.test.ts` (`status()`, `present()`, `onStatus()`),
  `inPage.test.ts` (`empty()`), `pageMind.test.ts` (the console alone's wiring), `commands.test.ts` and
  `consoleBridge.test.ts` (the brain row, and none where no readout is bound), and the browser smoke: in `sitemodel`
  the readout notes the default model getting with its count rising from 0 to the whole file during the page's own
  download, then kept, then the model kept in this page answering with the pinned file once Sloane has answered, and
  `ask` prints the same line; in `desktop`, twenty reads before anyone spoke to Sloane say `auto` has found no model
  yet and make no request at all, to the page's own origin or anywhere else. Not verified: the readout inside the
  Windows, Linux and macOS apps (covered by unit tests only, over a fake runner), and the city following the app's
  check (App.tsx: its source is pinned, no test runs it).

- **The microphone understands what you say, with a recogniser of the page's own.** The document that asked for
  proximity voice said the microphone does not work. It was checked first: the microphone opened, metered the room and
  told speech from noise; what was missing was the words. Speech was turned into text only by the browser's own
  on-device recogniser, which a few browsers have and most do not, so in most browsers nothing said was understood.
  The page now brings its own (`src/09_Cognition/speechEngine.ts`, `speechPack.ts`, `speech.worker.ts`,
  `speechCore.ts`, `speechOrt.ts`; `src/04_Connect_Hardware/utterance.ts`):
  - **The speech pack.** The web copy serves Moonshine Tiny (English; MIT, Useful Sensors, Inc.) as quantized ONNX and
    the WebAssembly module of ONNX Runtime Web 1.31.1 (MIT, Microsoft; the project's sixth runtime dependency, pinned
    exactly) beside the page in `speech/`: four files, 41 MB. `tools/web/speechPack.mjs` takes the model from the npm
    registry's tarball of `@moonshine-ai/moonshine-js` 0.1.29, the module from the installed dependency and the
    vocabulary from `third_party/moonshine-tiny-en/`, checks each against the size and SHA-256 `speechPack.ts` pins,
    and places them in `dist-web/speech/` with a manifest and both projects' licences and notices; `web.yml` runs it
    on every publish, with the model cached by the pin. Nothing of the pack is in `dist/index.html`
    (`tools/verify/page_dist.mjs` now refuses an `.onnx` file there as it refuses a `.gguf`), and the Windows, Linux,
    macOS, Android, iOS, NixOS and OS builds carry no pack yet: there the browser's own recogniser still stands in
    where there is one.
  - **In the page.** The detector's worklet now also cuts what it hears into sentences (from 0.4 s before speech to
    0.35 s after, 12 s at most), resampled to 16 kHz by a windowed-sinc filter, and hands them over only while the
    recogniser asks. When the microphone opens, the page asks its own site for the pack's manifest and files, keeps
    them in Cache Storage (`speech-pack:<id>`; the service worker leaves `speech/` to the network and never clears
    that keep, so the pack is downloaded once a browser, not once a publish), and hands them to a worker that
    installs the air gap first, hashes every file against the pin before it runs any, and runs the model on one
    thread from bytes, so it fetches nothing, starts no worker and needs no cross-origin isolation. A sentence is
    cut to the part that holds the words (the room the microphone keeps around them made this model write nothing
    for most short commands: 57 of 60 recorded and synthesised short commands are read now), read, its text goes
    where the browser recogniser's went (a skill asked for to the recruiter, the rest to Sloane), and the samples are
    dropped: no audio leaves the device. A short loud sound in the sentence (a knock, a clap) does not cut the words away.
    A repeat the person said ("no, no, no", "five five five") is kept; only a model that writes the same thing until
    its length runs out is cut back. A site that does not answer in 20 s or a
    download that stalls for 30 s is a failed try; a worker that loads and then dies at every reading is not started
    again for ever; a mute stops a download under way; a page with no pack is never said to be waiting for one.
  - **What you see.** The microphone pill reads **words soon**, **words 40%**, **words starting**, then **words
    on-device**, and shows each sentence it understood in quotes for a few seconds; on a phone, where the microphone
    is a badge, the same words stand in a chip beside it on the minimap, and a screen reader is told each sentence
    once. While the pack is on its way a browser with its own recogniser reads in the meantime, if its model needs
    nothing installed. On mobile data, 2G or a data saver, and on a phone or tablet whose browser does not say what it
    is connected to (an iPhone's Safari never does), the 41 MB are
    not downloaded unasked: the pill reads **words waiting**, a toast says why, and pressing the microphone yourself
    (or `mic on`) gets it. A microphone whose audio stops arriving, or that the system holds muted, reads **Mic
    silent**; one that has sent only exact silence since it opened reads **No sound yet**, a hint in the usual colour
    (an input behind a noise gate does that until the first word).
  - **Licences.** `NOTICE.md` (shipped part, trademarks, operator note 15), `LICENSE` section 4, `docs/ip-audit.md`
    and `docs/zero-trust-audit.md` record the model, the runtime and what its WebAssembly module is built from
    (`third_party/onnxruntime-web/1.31.1/`: ONNX Runtime's licence and third-party notices at the same tag, and the
    licences of Emscripten's runtime, musl, libc++, libc++abi and compiler-rt). The npm package of the runtime ships
    no licence file, so the build embeds a text recorded for that exact version, and still fails for any other
    bundled package without one. The same vendor's Spanish model, whose licence limits commercial use, is not used.
  - **What CI showed** (on the pull request). The new `speech` job reads a sentence spoken by a speech synthesiser
    with the pinned pack under Node, then serves the built web copy with the pack, opens it in a desktop Chromium
    whose microphone is that recording, and sees the sentence on the pill on a first visit (the site asked for the
    manifest and each file exactly once) and again on a second visit that asks for nothing under `speech/`
    (`tools/browser/speech.mjs`). Unit suites cover the tap, the engine, the pack, the worker's checks, the tool and
    the licences. The short-command figure above is from the real pack under Node on public-domain and synthesised
    recordings, not from CI.
  - **Not verified.** A real voice through a real microphone; Safari and an iPhone, Firefox, Android Chrome and any
    phone; the time to the first sentence on a slow device. The model is small and English only, and it mishears:
    in testing here it read the synthesiser's "Take me to the tailor." wrongly in several ways while reading other
    sentences exactly. Talking to the people nearby and the agents' shared terminals, which the same document asks
    for, are not in this change.

- **On-screen keys and a menu for the pad.** A keyboard the page draws (`04_Connect_Hardware/ScreenKeys.tsx`, with
  `keysDesk.ts`, `keyboardSense.ts`, `keyLayout.ts`, `keysPad.ts` and `textEntry.ts`) types into the field with the
  caret as a real key would, with the Esc, Tab, Ctrl and arrow keys a console needs. No browser says whether a
  keyboard is plugged in, so it goes by the device last used: after a pad it is offered on any text field and opens on
  the select button, the pad's menu (Keyboard, or Console) or its chip; on a phone or tablet it opens on a tap on the
  console's prompt (a chat line keeps the phone's own keyboard, and its keyboard key hands that field back to it while
  the field keeps the caret); a real keyboard's key puts it away, though on a phone or tablet a key typed into a field
  the phone's own keyboard may be serving is not taken for one; switch scanning and the dwell click get it on every
  field; `access keys auto|on|off` and `?keys=` choose. The panels, Sloane's card and the console stand above the keys
  (and above their chip), and the field with the caret is scrolled into view. The pad's menu button (start; with one
  hand, select with that shoulder held) opens a menu with the touch Menu's items, the on-screen keys and Sloane, so a
  pad alone reaches the console, ghost view, the HUD and the text size; hints and the first walk name the pad's own
  menu button where they named `~`. While either is open it has player 1's pads; a card that must be answered first,
  the halted city's lock screen or a headset session folds the keys and closes the menu. Checked by unit suites and by the browser smoke
  test (a simulated standard pad on the console alone, and the console on an emulated Android phone); unverified with
  a real pad, on a real phone or tablet, on an iPhone and with a screen reader.
- **Headset controllers of every registry shape, hands that walk by pinch.** The headset's mapper
  (`04_Connect_Hardware/xrInput.ts`) now reads the three kinds of controller the WebXR input profiles registry
  describes (thumbstick with up to two face buttons, touchpad wands, single pointing controllers with a touchpad), as a
  pair or alone in either hand, so each can walk, turn, enter and leave a car, ping and drive: touchpads walk only
  while touched and turn on an edge click, a lone stick controller walks forward and back and snap-turns by a sideways
  push, and roles come from the whole source list (two of one hand split by order). Hands, gaze-and-pinch pointers
  and styluses tap with a quick still pinch and walk by holding it and drawing the hand, measured from the neck and
  judged against the way the head faced when the drag began (a lean, a nod, a look around or a glance does not walk; a
  sideways draw snap-turns); screens and gaze buttons tap. A pinch is dropped when cancelled, when its source leaves,
  and through the headset's menu or a recentre; a hand that blinks out of tracking stands still and resumes, one gone
  longer than a quarter of a second is spent (`07_Execute_Actions/xrSession.ts`). Every way out of a car is refused
  above 1.5 m/s, with a buzz on the controller that asked and a short refusal chime in the headset (the toast stays for
  the monitor); a trigger held from opening the door, or as a lone controller takes on the throttle, however lightly,
  gives no throttle where it is, only past a point a little above the lowest it eases back to (no lurch, no creep on a
  resting finger, a jolted one or a worn trigger). A pad held inside a headset walks where the headset looks and snap-turns. A session
  without a floor-level space runs in a local one with the floor lifted by the eye height instead of being refused.
  Checked by unit suites against fake sources of every registry shape and scripted select events; unverified on any
  real headset.
- **The console asks Sloane without the city.** In the console alone (`?boot=tty`, the shell the recovery card's
  **Open the console** opens, with no engine, canvas, WebGPU, worker or audio), `operator unlock`, then `ask <your
  words>`, now streams Sloane's reply into the console instead of `engine not running`, so a web view without WebGPU
  (the Linux app's WebKitGTK among them) still talks to the model its build carries or reaches. The words go to her as
  her card puts them in the city (`terminal/consoleBridge.ts` over `sloaneChat`: the 14A screen, her framing for the
  console alone, which says no city runs there and offers no change to it, the last turns, cut at an action line and
  at her length), through the page's own model router with the same providers, the same `auto` order and the same
  rules as the city: one function now builds that router for both, `src/09_Cognition/pageMind.ts` `createPageMind`,
  factored out of `App.tsx`. `ask` alone, `ask provider`, `ask
  connect`, `ask model`, `ask server`, `ask key`, `ask effort`, `ask think`, `ask api`, `ask vram` and `ask stop`
  behave as in the city's console (the operator tier's status, settings and connect lines are shared from
  `operator.ts`), behind the same gate, `operator unlock`, and the same Zeroth Law check before each answer. There a
  line is a setting only in its exact form, a setting's name and one value it takes (`commands.ts` `ttySetting`):
  `ask key facts about this city` goes to Sloane and keeps nothing, and `ask -- <words>` always goes to her. `ask file
  load`, `unload`, `forget <name>` and `log` act on the model file already kept in the page, so the router's "ask file
  load tries again" can be followed there; choosing a file, `ask gpu` and everything else that needs the city still
  say `engine not running`, with the operator tier locked or open. The router's module is loaded by a dynamic
  import at the first `ask`, so none of it runs at the console's start (the page's static module graph went from 244
  modules to 238; in headless Chrome here the console was on screen at a median of 616 and 638 ms over nine loads
  each, against 643 and 628 ms before). An ask never fetches a model file (it uses a server running on this machine,
  the model the app carries, or a file already kept and chosen in the page), and where nothing answers it prints the
  router's one sentence naming every address it looked at. The recovery card adds "This app carries Sloane's model,
  and the console talks to her without the city: open it, type operator unlock, then ask and your question." under its
  buttons only where the app's runner says its model is ready and the kept provider is `auto` or `native`; it asks
  again every 2 s for up to a minute while the app still checks the model. Tests: `consoleBridge.test.ts` (14, over
  the real router with a fake app runner and a fake Ollama: the gate, streaming in whole words, the next turn carrying
  the last, `ask stop` reaching the runner, one answer at a time, the 14A screen and the Zeroth Law, the nothing-answers
  sentence with no model file fetched, kept or loaded, settings typed before the router loaded, words that start with
  a setting's name reaching Sloane with the kept settings unchanged, the console's framing, `ask file load` after a
  load the page died in, the bridge's own gate, a failed load tried again, a kept scripted provider asking no model,
  and the commands that need the city saying `engine not running` with the tier locked), `pageMind.test.ts`
  (6: the auto order, the cap and the tier hold, both App paths calling `createPageMind` and no router built in App,
  the static graph holding none of the router's modules), the card's line conditions (`bootFailure.test.ts`, against
  `wire.json`'s statuses and the router's own reading of the kept provider), and the browser smoke's console-alone
  scenario (its ask reaches the router and prints the sentence, and so does `ask key facts about this city please`,
  which keeps no key; its only requests were looks at this machine). The
  WebKitGTK end-to-end (`native-e2e.yml`, the tiny-model debug app) now presses the card's Open the console through
  WebDriver and types `operator unlock` and `ask hello` into the real console: 99 of 99 checks in each of four runs
  here, the tiny model's text arriving whole (it writes no spaces) and the answer ending with its time in about 0.4 s.
  The packaged run in `build-matrix.yml`'s `linux-x64` job adds one short console ask, stopped once its first words
  stream, and judges how it ended without the stop's own reply (which comes last when the answer ended first);
  rehearsed here against a tiny-model `.deb` installed with apt, 24 of 24 checks, and with the stop forced after the
  answer's end, 24 of 24 (23 of 24 when the last line is taken as the end, as before). CI's packaged run on this
  change (the Ubuntu 22.04 runner, the installed `.deb` with the real 1.5B model): 24 of 24; the console's `ask hello`
  began streaming the model's answer, `ask stop` typed after its first words ended it with `ask: stopped by the
  operator`, and the ask took 3,067 ms. Not verified: a real Linux desktop, and phones.

- **The Linux app carries Sloane's model and runs it in its own process.** The build matrix's `linux-x64` and
  `linux-arm64` jobs now build the app with `--features native-runner` (llama.cpp compiled in, `src-tauri/src/runner.rs`
  over `native/llm`) and put Qwen2.5 1.5B Instruct (`Qwen2.5-1.5B-Instruct-Q4_K_M.gguf`, 986,048,768 bytes, Apache-2.0)
  into the `.deb`, the `.rpm` and the `.AppImage` with its `LICENSE` and `NOTICE`, through the same overlay as the
  Windows installer (`src-tauri/tauri.model.conf.json`, which now also stores the `.rpm` uncompressed and installs
  llama.cpp's MIT text and a notice, `third_party/llama.cpp/`, in every Linux package). The jobs fetch the file as
  `windows-app.yml` does (the pin's own cache, Hugging Face only on a miss, `siteModel.mjs app` on every build), run on
  `ubuntu-22.04` and `ubuntu-22.04-arm` (a cache key per runner image), free disk first and print it between the heavy
  steps, and fail before any upload unless `tools/build/linuxAudit.mjs` passes: `packages` (each package holds the model
  at the pinned size under `/usr/lib/Crimson Noir Agent City/models/` with its licence and notice, llama.cpp's texts, is
  larger than nine tenths of the model, and nothing holds the tiny test model), `glibc` (no file the `.deb` installs
  needs more than glibc 2.35, GLIBCXX 3.4.30 or CXXABI 1.3.13 by its version-needs table, which is what the loader
  checks, so a weak reference counts too; the highest is printed) and `symbols` (from the linker's map, which
  `src-tauri/build.rs` now writes where the runner is compiled, and the binary: no download, Hugging Face cache, HTTP or
  subprocess code of llama.cpp's common library, no cpp-httplib, OpenSSL or curl, no network import; ggml's crash
  handler, which can start a debugger, is linked and switched off at run time, below). `linuxAudit.test.ts` runs the
  three commands end to end over a small `.deb` and ELF files it makes with dpkg-deb, as, ld and ar, each passing a good
  one and failing a bad one by name. The x86-64 job then installs its `.deb` with apt and asks the installed app, under
  Xvfb through tauri-driver, for one answer of at most 16 tokens
  (`tools/browser/nativeE2e.mjs --packaged --file --bytes`, the pin passed in; it waits at most 150 s for the carried
  file's check, 30 s inside WebDriver's script timeout, so a model that never settles is reported with what
  `native_model` answered). The packages are moved, not copied, into `out/` and uploaded uncompressed; the release job
  and `current.yml`'s publish and dry run free disk before downloading every target, and `current.mjs` gains `--move`.
  `native-llm.yml`'s x86-64 job fetches the same model by its pin and reads a few greedy tokens with the Linux plan
  (`native/llm/tests/desktop.rs`). `main` sets `GGML_NO_BACKTRACE` first where the runner is compiled, so llama.cpp
  never starts a debugger on the app (a Rust test pins it). The recovery card names each app's own web view and how it
  is updated: WebKitGTK on Linux (the system's packages, or a newer AppImage, since the AppImage carries its own),
  WebKit on macOS and on iPhone and iPad, the Android System WebView on Android, and WebView2 on Windows as before.
  Rehearsed in the container with the tiny model in place of the real one: a release build with `tiny-model` as `.deb`,
  `.rpm` and `.AppImage`, every check passing, each check shown failing on a wrong package, a download-code link and a
  planted string, the glibc gate failing on this Ubuntu 24.04 build (GLIBC_2.39, from Rust's weak `pidfd_spawnp` and
  `pidfd_getpid`, which its version-needs table records as hard needs; GLIBC_2.38 from `__isoc23_*`), the installed
  `.deb` answering 15 of 15 packaged checks, and, with its model moved away, the packaged run naming `native_model`'s
  null answer in 15 checks instead of a script timeout. The same table puts the `current` pre-release's x86-64 `.deb`,
  built on Ubuntu 24.04 before this change, at GLIBC_2.39 for the same two weak references (read here, not run on an
  older glibc). Windows, macOS and the other targets build as before. On the pull request's CI, with the real model:
  the `.deb` (975,529,154 B), `.rpm` and `.AppImage` held it at its pinned size, the three checks passed on both
  architectures with the highest needs GLIBC_2.34, GLIBCXX_3.4.29 and CXXABI_1.3.13, the installed x86-64 `.deb`
  passed 15 of 15 packaged checks and its own runner answered 16 tokens of text in 2.98 s on the runner's two
  threads, and `native-llm.yml` read 8 greedy tokens from it with the Linux plan. Not verified: the app on a real
  Linux desktop or on Ubuntu 22.04 or Debian 12 themselves, the Arm packages run (built and checked, never installed),
  and how fast it answers on people's machines (Arm built for the base armv8-a).

- **Reading a model larger than memory from the SSD, planned for the whole swarm at once** (the native `kv-pager`
  crate, feature `weights`, on by default and off in the WebAssembly build). `src/04_weights/gguf.rs` reads a GGUF
  file's header (versions 2 and 3; every ggml type's block size checked against llama.cpp master's on 2026-11-13) and
  indexes each layer's shared tensors, and each mixture-of-experts expert's slice of the stacked `_exps` tensors, as
  byte ranges; a damaged header is refused with its reason (the test mutates headers 4,000 times and none panics),
  and counts no model has (more than 65,536 layers or experts or 262,144 expert slices, a header over 256 MiB) are
  refused before anything is allocated for them.
  `stream.rs` reads those ranges sector-aligned (4,096 bytes) and unbuffered where the system allows it (`O_DIRECT`
  on Linux and Android, `FILE_FLAG_NO_BUFFERING` on Windows; buffered elsewhere, or where the file system refuses)
  into a ring of reusable buffers that reads one unit ahead of the caller and never more than the ring holds; a caller
  that holds every buffer and asks for more is refused (`WouldBlock`) rather than left waiting (a test drops 600
  units on another thread while their owner keeps asking, and it never hangs).
  `swarm.rs` plans one decode step of every agent: each layer read once (layer-major), the experts the agents'
  routers picked grouped so each is read once however many agents chose it (`group_swarm_by_expert`), and per layer
  either the whole layer or only the routed experts, whichever a cost model of the drive (its bandwidth and its cost
  per request) says is faster, rather than switching at a fixed agent count. A new run, `cargo run --release --bin
  stream`, measures the drive and reads a synthetic model (every byte checked) in swarm steps. In a Linux cloud
  container during development, not in CI, it read 2.5 to 3.0 GB/s unbuffered, and a step of 1,024 agents read the
  same 300 MB as one of 64 (100 to 108 ms of reads) where one agent's read 44 MB (14 to 22 ms). From tensor shapes
  alone it plans, for Qwen3-30B-A3B at a Q4_K_M-like mix (19.9 GB), 1.74 GB a step for one agent, 19.0 GB for 64 and
  19.4 GB from 256 on with nothing cached: about 1 s, 9.6 s and 9.7 s on a 2 GB/s NVMe drive (planned, not read).
  Nothing in the page or the app runs a model's layers from it yet; it is the disk side for a native host. It makes
  no repacked copy of the GGUF (that would double the disk used and stop llama.cpp and wllama loading it), and its
  buffers are not page-locked (wgpu offers none). Unverified: no Windows machine or NVMe drive has run it; the
  Windows build is type-checked only (`cargo check --target x86_64-pc-windows-gnu`).
- **Pinned prefixes in the KV page table** (`PageTable::pin`, `unpin`, `fork_pin`). A prompt every agent opens with
  (the organisation's, the site's, the area's) is mapped once by the pin and never evicted while pinned; agents
  admitted with it share its full pages through the prefix cache, and agents made with `fork_pin` share every page,
  the partly filled last one copied on their first write. A new chaos test runs 1,024 agents on 16 threads on one
  table and one pinned prefix, their routers picking experts at every layer of every step and the whole swarm's routes
  grouped and planned per layer: the table's invariants hold after every layer, every agent reads back exactly its
  own tokens, the agents refused (the pool is too small on purpose) change nothing, and every page is back at the end.

- **The shell lends the native model runner to the page.** `src-tauri/src/runner.rs` registers three commands in
  every build, in the order the design gives: `native_model`, `native_generate` (the answer's events on the page's own
  Tauri channel; the wait for its end runs on Tauri's blocking pool, never on an async worker) and `native_stop`.
  `native_generate` is async, so a stop the page sends right behind it can reach the runner before the request does:
  the runner keeps such a stop (the last 64 numbers, forgotten at a page load) and stops that answer as it arrives, so
  it ends `stopped`. The runner is compiled only with the new `native-runner` cargo feature on Linux, off by default,
  and starts only when the app carries its model as the resource `models/<file>` (a Rust test holds that without the
  file no runner starts and `native_model` answers none), checked against its pin once, then stamped in the app's data
  folder, on the processor alone with the page's own figures (context 8,192, batch 512, half the threads up to 8,
  answers up to 2,048 tokens). Everywhere else (Windows, macOS, a build without the feature) the same commands answer no
  model, `offline` with a plain sentence, and false. A page that starts loading stops every answer it asked for
  (`on_page_load`), and `app_model` answers nothing wherever the runner is compiled, so the page never copies a model in
  there. `model_file.rs` adds the computer's SHA-256 and the phones' pin, and `tiny-model` (which turns on
  `native-runner`) hands the runner the tiny test model instead; `siteModel.test.ts` holds every pin to the page's. No
  shipped build changes: `build-matrix.yml` and `windows-app.yml` build with the feature off, so they compile no
  llama.cpp and need no cmake or libclang; `src-tauri/Cargo.lock` records the runner's crates as optional, with cc,
  cmake and bindgen at `native/llm`'s versions. `hid.rs`'s Windows-only items may go unused elsewhere, so the shell's
  clippy with `-D warnings` is clean on Linux as well. The new `native-e2e.yml` (ubuntu-24.04, outside `ci.yml`) builds
  the page, writes the tiny model, builds the app (a debug build) with `tiny-model` and
  `src-tauri/tauri.tiny.conf.json`, runs the shell's own Rust tests and clippy (`-D warnings`) with the runner and the
  tiny model and again with the feature off, installs tauri-driver 2.1.0 and runs `tools/browser/nativeE2e.mjs` under
  Xvfb. That script bundles the page's own `shellRunner` and `createNativeMind` from their sources with vite (already
  a devDependency; the entry goes to a temporary folder), injects them into the app's page in WebKitGTK over
  WebDriver (spoken with fetch) after the page's module ran, and asks through them, under the page's CSP and air gap.
  It asserts that the web view has no JSPI and its air gap refuses Tauri's `ipc://` fetch; `native_model` answers
  `tiny-a.gguf`, 156,992 bytes, ready, and the mind lists that file and calls the model still to be loaded; the first
  answer through the mind is 16 "a"s, `length`, 16 tokens, which the runner ended at its cap with exactly the tokens
  asked, its events in order (the load, its fractions rising to 1, then the prompt read, then the text) and the
  asker's phases in order; a longer one comes in several events, each under 8 KiB; one whose channel's every message,
  and then its end, the script hands to `shellRunner` 300 ms late, as a reply that overtakes them would find them, still
  comes whole through the mind, because `shellRunner` waits for the channel's end before it hands back the reply (tried
  here with a `shellRunner` that does not wait: only this answer's checks failed, as Tauri sent every other channel's
  end before the reply); a Stop at the first piece rejects at once with `AbortError` and the runner ends that answer
  `stopped`; a 1 ms first-piece wait rejects with a `timeout` error and the runner's answer ends `stopped`; a stop sent
  right behind its request stops it every time (24 times through `shellRunner`, 12 through the mind); a number still
  being answered is refused with a sentence; and a reload while 32 long answers are queued (each one asked while another
  is made is told it waits) stops them all: the new page's first request, through its own mind, waits for nothing and
  completes well before they could have ended by themselves. The workflow runs on a change to the shell, the runner, any
  module the script bundles (`nativeRunner.test.ts` holds that list to their imports), `main.tsx` or `index.html`.
  Recorded, not asserted (risk K1): WebKitGTK 2.52 under Xvfb has no WebGPU, so the page shows its recovery card (whose
  heading names WebView2, the Windows web view), not Sloane's card. Not verified: the macOS, Android and iOS shells, any
  carried model but the tiny one, a Linux machine with a GPU, speed, and `native-e2e.yml` on GitHub's runners (its steps
  were run here by hand, in order).
- **The page side of the native model runner: provider `native`.** The router has a seventh provider, `native`, the
  model an app carries and runs itself (`src/09_Cognition/nativeMind.ts`), asked through the shell's three commands
  (`native_model`, `native_generate` with a Tauri channel for the answer's events, `native_stop`) by `desktopShell.ts`
  `shellRunner`, which sends the request as `{ req, onEvent }` and settles an answer only once its channel has ended (or
  after 1 s without an end), so a reply that overtakes the channel's last message does not cut it off. Auto looks for it
  after the servers on this machine and before a model file kept in this page (`ollama, llamacpp, openai, native,
  inpage, claude`): found when the app says it can start its model, named with the app's reason when it cannot, and
  unsaid where there is no runner (a browser, the Windows app, an app built before the runner), where every sentence of
  a look reads as it did. An answer is sent the same two messages and system prompt the other providers send (the talk
  prompt for a conversation), with a random 32-bit id, and hashed for the audit; its events become the card's phase
  ("Preparing the model inside the app · N%", "Loading the model inside the app…", the prompt's share read), the HUD's
  activity line in its own words, and its text, and nothing the runner sends after the answer settled reaches it. A Stop
  settles at once and stops the runner by that id; a runner quiet past the first-piece or stall wait is a timeout and is
  stopped too (never while it waits its turn, even as the file's check is reported to it); an answer the full context
  cuts ends as cut (`length`), as the token cap does; the runner's own errors keep their code and words. A model that
  will not load (or whose file fails its check) at the answer after the look that found it has failed for good: that
  answer says there is none, with the app's reason (`offline`, so the script stands in), Sloane's card is told why,
  under auto the same ask goes on to what answers next in order (a gateway, a model file kept in this page), and every
  look and answer after it pass the app's model over; one answer's own failure while the model stands loaded stays that
  answer's. In a shell without the runner's commands (today's Windows app) an answer chosen with `ask provider native`
  is told there is none before any channel is made, as in a browser. The console's asks and the swarm's steps run over
  it (no address for the loopback rule), the cloud fallback never moves its prompts, `ask` shows the file and how the
  last answer ran, Sloane's brief is not reworded while the app's model is still to be loaded (the rewording would be
  the answer that loads it), and Sloane's card says "The model inside this app couldn’t start:" with the reason (without
  the model's file name) in place of the site's and the browser's hints, only while the provider is `auto` or `native`,
  and on a computer still followed by the line about starting Ollama, LM Studio or a llama.cpp server (not on a phone or
  tablet). The tests read `native/llm/tests/wire.json` and replay its request, every event, ending, error and status,
  and what `native_model` answers in each status, through a fake shell, so a field renamed on the runner's side fails a
  test on one side or the other (the commands' argument names come with the shell's commands). No app has the runner yet
  (the shell's commands come in a later change), so in a browser and in today's apps auto finds and answers as before;
  `ask provider` and `auto`'s line name the new provider. Not verified: any app, any device, or the channel's order
  against the reply in a real web view.
- **The native model runner's core.** `native/llm` is a new crate that runs Sloane's model in the app's own process
  through llama.cpp (`llama-cpp-2` 0.1.161, default features off), for the apps whose web view cannot run a model in the
  page (macOS, Linux and iOS are WebKit; Android's web view is not counted on). One thread named "model" owns the model
  and its context. It checks the processor first: x86-64 needs AVX2, FMA, F16C and BMI2, and an older processor gets a
  sentence, not a crash. It checks the model file against its pin once (size and SHA-256) and stamps it, or copies it
  out of a package and checks every byte on the way, refused before it starts when it would not fit (a part left by a
  killed copy is removed first). A pin covers one file, so one part of a model split into several files is refused
  before anything is read: llama.cpp would open the other parts unchecked. The model loads on the first answer. An
  answer is rendered with the model's own chat template (ChatML when it has none), reads only what the context does not
  already hold, streams whole characters in events of at most 1,024 bytes (under the 8 KiB Tauri's channel hands
  straight to the page; a slow token goes out at once, and fast ones are gathered for 30 ms), and ends at the model's
  end of turn, the cap, a full context or a stop read between decode calls. A turn marker spelled out as text never
  reaches the page. Answers run in order, and only a queued one is told it waits, even when two are asked at the same
  moment. An answer stopped during the copy or the load is sent nothing more, one stopped during the copy is answered
  before the copy ends, and a stop during the load leaves the model loaded. Every error is a plain sentence. The shared
  words (request, events, endings, errors, statuses, and what the app carries in each status, `NativeModel { file,
  bytes, status }`) are in `native/llm/tests/wire.json`, which the page's side will read. A new workflow,
  `native-llm.yml`, builds the crate with the app's release profile on x86-64 Linux, Arm Linux and Apple Silicon. On
  each it runs clippy, the crate's tests on the tiny model (`tools/browser/tinyGguf.mjs`, which now also writes a model
  without a chat template with `--plain`) and the real-model tests on the site's Qwen2.5 0.5B: its turn markers read as
  single tokens, its ChatML exactly, an answer that ends by itself, and the same greedy answer with the kept context as
  without (both read one token per decode, since llama.cpp's kernels for one token and for a batch round differently).
  `src/nativeRunner.test.ts` pins the binding's version and features, `cc` at the app lockfile's version (and `cmake`
  and `bindgen` once the app's lockfile holds them), the runner's Rust sources with no network or process code (not the
  C++ it links: ggml forks a debugger when it aborts, and the symbol audit comes with packaging), every key of the wire
  file, and the workflow, with no step it must run skipped or allowed to fail. No app uses the runner yet. Not verified:
  any app, Metal or another GPU, Android or iOS, and speed on real hardware.
- **The NixOS package carries Sloane's model.** `nix run` and the NixOS module's package now carry the Windows
  installer's model, Qwen2.5 1.5B Instruct at Q4_K_M (Apache-2.0), with its `LICENSE` and `NOTICE`:
  `tools/nix/model.nix` fetches it from Hugging Face at the same pin with Nix's `fetchurl` (any other bytes are refused)
  and builds a store folder holding it, its licence files and a manifest; the launcher's package points
  `AGENT_CITY_MODELS` at it. The launcher (`tools/web/launch.mjs`, also `--models <folder>`) serves the folder's plain
  files at `models/` beside the page on `127.0.0.1` and adds `models=1` to the page's address; a folder it cannot read
  or that holds no manifest is said once and left out. The page takes `models=1` on `http://127.0.0.1`
  (`src/09_Cognition/siteModel.ts` `launcherServes`) as its launcher's model and copies it along the app's path
  (`src/App.tsx` `launcherSource`): the same start once the city is on screen, with the connection given no say, the
  same checks on every byte, and the card saying it is copied from the launcher. `programs.crimson-noir-agent-city.model
  = false;` builds the module's package without it. `nix.yml` puts the model in the runner's store by its pin before
  `nix flake check` (from a cache keyed by its pin, the same key the Windows workflow uses, one cached file per runner
  system, else from Hugging Face; checked by its SHA-256), `--check` now reads the manifest and the model's size from
  the page itself, and the browser smoke's new `launcher` scenario runs in ci and in the package's Chromium.
  `siteModel.test.ts`, `siteAuto.test.ts`, `chat.test.ts`, `desktopLauncher.test.ts` and `browserShard.test.ts` cover
  the pin, the words, the wiring, the server and the workflow. Not verified: a real NixOS
  desktop, the copy of the real 0.9 GB file into a browser profile, and how the model converses there.
- **The Windows installer carries Sloane's model.** The Windows app's NSIS installer and its .msi now carry Qwen2.5
  1.5B Instruct at Q4_K_M (Apache-2.0, Copyright 2024 Alibaba Cloud; `Qwen2.5-1.5B-Instruct-Q4_K_M.gguf`, 986,048,768
  bytes, as bartowski quantized it) beside the app, with its `LICENSE` and `NOTICE`
  (`third_party/qwen2.5-1.5b-instruct/`, `src-tauri/tauri.model.conf.json`). `windows-app.yml` fetches it from Hugging
  Face at its pin (`src/09_Cognition/siteModel.ts` `APP_MODEL`) when its cache does not hold it, checks its size and
  SHA-256 on every build (`tools/web/siteModel.mjs app`), builds both installers with it, and fails a build whose
  installer is smaller than nine tenths of the model; `site-model.yml` checks the pin on Linux too. The shell lends the
  page two read-only commands over that one file (`src-tauri/src/model.rs`: `app_model`, whether it is there at its
  size; `app_model_read`, up to 4 MiB from an offset as base64 text), and the page reads it through them
  (`src/07_Execute_Actions/desktopShell.ts` `shellModel`, `shellModelFetch`) along the web copy's path: the same start
  once the city is on screen, holds, checks on every byte, keep, card and **Stop**, with the connection given no say
  and the card saying the model is copied from the app. The page keeps its own copy, so the model takes about 0.9 GB
  twice on disk. The bare .exe carries no model. `siteModel.test.ts`, `desktopShell.test.ts`, `siteAuto.test.ts`,
  `chat.test.ts` and `webApp.test.ts` cover the pin, the reads, the start, the wiring and the workflow. Not verified:
  the installed app on a physical Windows machine, the copy's speed over the shell's text answers, and how the 1.5B
  model converses. The Windows arm64 app and the other platforms' apps carry no model yet.
- **The web copy gets Sloane's model by itself.** Once the city is on screen (the veil gone, the city not halted, the
  tab in view), a page on the web copy that can run and keep a model gets the model the site serves beside it (Qwen2.5
  0.5B Instruct, Apache-2.0) with no click, checked against its pin exactly as the tap's download is, and keeps and
  chooses it without changing the provider, so under `auto` a model server on this machine still answers first (the
  Claude gateway, which `auto` asks after a kept model, must be chosen by name to stay first)
  (`src/09_Cognition/siteAuto.ts` `createSiteAuto`, `App.tsx`). It holds back, with its reason in one console line,
  when this browser cannot run a model in the page, when another provider is chosen or a model file of your own is
  chosen or kept, when a file is being kept just then, when the model is kept already, when the page's storage does
  not answer or its local storage refuses a write (a Stop could not be remembered), when the browser says it saves
  data, is on mobile data or has a 2G connection (only Chrome on Android says mobile data), when another tab is getting
  it (by itself or from a tap: both hold one Web Lock), when the visitor stopped it before (remembered in this
  browser), and after tries that ended short (an hour, then a day, then for good after three, or after the system ended
  the page twice mid-way). Once it holds the lock it reads all of that again, so what changed while it asked holds it
  back. The tap and the page share one job (`src/09_Cognition/siteJob.ts`): its line, bar and **Stop** show on Sloane's
  card and a hairline of its progress on her chip, which keeps its size. A connection that turns costly on the way
  stops it, and a download the connection cut counts as a pause with a toast that it waits; a provider or model chosen
  meanwhile ends it keeping nothing; a halt stops it; a page's own try that ends short says why in a toast and the card
  still offers the tap; the card asks the last turn again only when that conversation found no model.
  `siteAuto.test.ts` drives the start, the rules and the record with fakes (each hold before the site is asked, the
  re-read once the lock is held, two tabs judging one dead page, how each try ends), `siteJob.test.ts` the job and
  `chat.test.ts` the wiring; the browser smoke's `sitemodel` scenario drives it in Chrome against a web copy served from
  this machine with a tiny model under a swapped pin: the download starting with no click and nothing asked off the
  site until Sloane is spoken to, its Stop remembered on the next visit, a fresh browser keeping the model by itself and
  Sloane answering with it, and a flipped byte ending the try with the tap still offered. Not verified: a real download
  from GitHub Pages, any real phone, and how a phone's browser reports its connection.

- **The downloads follow main: the current build** (`.github/workflows/current.yml`, `tools/build/current.mjs`,
  `src/currentBuild.test.ts`). Each time ci passes on a commit on main, the new `current` workflow builds all nine
  targets of the build matrix from that commit (the Windows x64 app through `windows-app.yml`, the other eight,
  Crimson Noir OS's x86-64 and aarch64 media among them, through `build-matrix.yml`; both workflows now also take a
  `workflow_call` with the commit as `ref`) and puts the files on one GitHub pre-release, "Crimson Noir: Agent City,
  current build", tag `current`, replacing the last green commit's, as `web.yml` keeps the web copy. It makes no
  numbered release, its only tags are `current` and a stand-in, `current-next`, for a few seconds when GitHub
  refuses to move `current`, and the release is never "Latest". The UEFI jobs still bake twice, compare the bytes and
  boot in QEMU before they upload; a target whose job fails keeps its last files while the release still holds those
  very bytes (checked by SHA-256, since the UEFI images keep one size from commit to commit), and the notes and
  `current.json` say which commit each file comes from (the run is then red; the iOS build stays best effort). It
  builds the newest commit on main that ci passed on, whichever run starts, and publishes only one at least as new as
  the release's; when GitHub cannot say whether a commit is on main or compare it with the release's, or the
  release's record cannot be read, it writes nothing and the run is red. The record goes up as `current.next.json`
  before `current.json` is replaced (gh's `--clobber` deletes the old file first), so the release always has one, a
  staged copy left by a stopped run goes up as `current.json` first, and a release with neither gets an empty record
  before any file; a commit counts as published only when the release holds exactly what its record says, with
  `SHA256SUMS` listing those files and the notes naming the commit and that publish's time. A "Re-run failed jobs",
  which keeps an earlier attempt's pick, turns red unless the release then holds the newest green commit (or a newer
  one), and when GitHub cannot answer. Files whose bytes did not change are not uploaded again (usually the UEFI applications and the notices: the images carry their commit's time and GUIDs and
  change with every commit); `SHA256SUMS` covers every built file. The tag is put at the commit before any file is
  written. GitHub is reported to refuse a tag move with the workflow's own token across a change to a workflow file,
  and to allow a new tag at a commit whose workflow files match main's tip, so after a refused move the release
  stands on `current-next` while `current` is made again (never on a tag being deleted, which would turn it into a
  draft); a run stopped halfway is set back on `current` by the next without deleting it, and when GitHub refuses
  the stand-in too, the files are published and the notes say where the tag stayed. On a pull request that touches
  it, it builds everything and runs the publish as a dry run with read-only access; on this change's own pull request
  that run built all nine targets. The bare Windows executables are now published as
  `crimson-noir-app_<version>_x64.exe` and `_arm64.exe`: both were `crimson-noir-app.exe`, so on a `v*` release the
  second upload would have replaced the first. Twenty-six tests hold the publish step against a stand-in for GitHub
  that keeps its reported tag rules and gh's delete-then-upload (a first publish, a later one with a failed target and
  a version change, the tag remade through the stand-in, refused, and set back after a run stopped halfway, a leftover
  stand-in, half-answers from GitHub including a lost answer while `current` is remade, an unreadable or missing
  record, two record uploads failing in a row, a staged record beside an older one, a release with no record, a
  replaced file, a publish that stopped after its record, a second publish of one commit stopped the same way, a stale
  commit, a commit off main, a re-run of failed jobs, a dry run, the pick, the command line) and the workflows'
  triggers, queue, access and calls. How GitHub treats the tags is taken from reports of its behaviour, not yet seen
  here: nothing has been published yet, and the first real run is the first green ci on main after the merge.

- **Shop locks on the wardrobe.** An option a shop sells is locked on the player's own look until it is bought
  (`src/07_Execute_Actions/lookLock.ts`). A lock is what one worn catalogue line sells (the look slots it sets, less the
  rolled sleeves a design comes with), open once that line is owned: the tailor's six coats, seven contrast trims, seven
  scarves and the tie; the ink studio's twelve designs (each on every zone) and two inks; the watch shop's bag, two
  watches, rank pin, folding umbrella and over-ear headphones. The coat itself is locked until any overcoat is owned, so
  the coat palette's seventh colour, which no line sells, is still the tailor's. The atelier's limbs, glasses and
  hearing aids are never locked (`FREE_SHOPS`): nobody buys their own body. The wardrobe card (`Customizer.tsx`) draws a
  padlock and the price on a locked option (over a swatch, the padlock alone), names the shop under its row, and a press
  on a locked option wears nothing and says the line, the shop, where it stands, the price and the level; a garment that
  wears a locked piece is locked with it, and a design family opens on its first design that is free or bought. A
  locked option stays a pressable button with `aria-disabled`, so switch scanning still reaches it. What the look wore
  when the card opened stays on, and its option chosen, until it is taken off and the card closed; the card names those
  pieces. A preset, Randomise, Reset or a pasted code is worn with what the shops still hold put back (`fitLook`: a coat
  goes back to the jacket in the coat's cloth, a tie or a bag comes off), and the card says what it held. The console's
  `look` passes the same lock (`changeLookLocked`, wired in `App.tsx` over the page's one shopkeeper): a held slot or
  garment is refused in the card's words, and a preset, a code, `random` or `reset` is fitted, the first line saying
  what was held. A purchase redraws the card. Agents' looks stay free. Tests: `lookLock.test.ts` (every locked line
  holds what it sells until bought and not once bought or kept; the atelier never locks; a design is held on every zone;
  the coat's colours; fitting the eight presets and 400 seeds' looks never leaves a held piece on; the console's words;
  the wiring), and `lookWiring.test.ts` follows the tattoo section's new family press. Pictures of the card in
  `/mnt/project-files/screenshots/shop-locks/`, drawn by the page in Chromium's software renderer.

- **A heel.** The look genome's accessory word (word 6) gains the heel at bits 19 and 20 (none, as before; a block
  heel of 4 cm; a mid heel of 6 cm; a high heel of 8 cm), the last of the bits the umbrella's entry held for it; 29 to
  31 are spare and refused. Option 0 is as before, so every chosen look keeps its code. A heel is a tapered tube under
  the back of each shoe on the near body, in the shoe's colour (`src/03_Spawn_Agents/humanoid.ts` `heelTubes`,
  `HEEL_SHAPES`); its three pieces, 30 to 32, are coded beside the umbrella's and the headphones' in `faceB.w`
  (`crowdBody.ts`, `look.ts` `lookWears`). The toes keep the ground, so each foot pitches toes down and the body rises
  (`humanoid.ts` `heelPose`, mirrored by `crowdBody.ts` `bodyHeel`): the pitch is `atan(legs * tan(heel angle))` and
  the rise puts the toe tip and the heel's ground centre both at y 0 for any legs slider, 2.7, 3.9 and 4.9 cm on the
  base body, walking or standing; the test holds both points to 1e-9 m over nine shapes and the shader to the CPU pose
  to 1e-6. The player's first-person eye rises with it (`head.ts` `eyeHeightFor`, `look.ts` `heelRiseOf`), and the
  card's outline stands on it. The far body stands flat, as it carries no coded piece. The street draws the heel on
  the pieces' chain's link 29, in the shader and in `lookFromSeed` alike, on the pantsuit and the skirt suit only:
  about 12% on a block heel, 9% on a mid heel and 7% on a high one; the suit and the smart-casual body wear none, and
  the player's own hashed look (seed 0) draws none, so its code is unchanged. The card gets a Heel row after Shoe finish, and the console takes `look heel high`. The near bodies
  grow from 2,248 to 2,328 vertices to 2,318 to 2,398 (the test's budget is now 2,450 vertices and 4,300 triangles).
  The shader budget holds: the worst near main fragment stage is 196,599 characters (was 196,596; the target is
  225,000), the near main vertex stage 60,657 (was 59,159), the far vertex stages 853 characters longer and the far fragment stages
  unchanged. `dist/index.html` grows by 2,861 bytes, from 12,059,574 to 12,062,435; the limit in
  `tools/verify/page_dist.mjs` is unchanged. Twelve looks in the watch shop's mirror, on the software WebGPU adapter (SwiftShader), show
  the shoe flat and on the three heels from both sides, the front and behind, a high heel on a court shoe, on the
  pantsuit's trousers, on the suit and on the tallest and the shortest figures, a block heel under a knee boot and a
  white mid heel under a sneaker. Unverified: no hardware GPU has compiled or drawn it yet.
- **What each person in the crowd is doing, read one at a time** (`src/09_Cognition/personFeatures.ts`,
  `personFeatures.test.ts`). The feature inspector gains a reading of one pedestrian: ten hand-written readings in
  [0, 1] with a JumpReLU threshold each, from the crowd frames the page already receives (where each person stands,
  the speed of their last step, the activity the crowd kernel wrote for them) and from the frames before it, read at
  the same pace as the positions the page already copies (every 250 ms). `STUCK` is metres stepped without getting
  1 m from where they stood (drained by standing, and read as 0 while waiting, working or standing by where the
  operator called them); `CROWDED` counts the people within the crowd kernel's own 2.5 m flocking radius; the other
  eight name the kernel's activities (`SUMMONED` and `ARRIVED` cover a rally point as well as the operator) and the
  pace. The console takes `feature person <n>` (one person's sentence and rows) and `feature people` (the share of the
  crowd over each threshold, the stuck ones named), both while locked. A held person's prompt gains one line of what
  they were measured doing, including what the operator called them away from, which a car's step back on the way
  does not replace (`08_Swarm/shortTerm.ts` `AgentContext.doing`); absent, the prompt is as before. A surveyed region
  without a street window, whose crowd the telemetry already counts as nobody, is not read. Nothing is written to the
  crowd on any kernel, so the narrow and light rungs, the First-Law sensing and the readback are unchanged.
  `dist/index.html` grows by 7,652 bytes, from 12,059,574 to 12,067,226; the limit in `tools/verify/page_dist.mjs` is
  unchanged. Seventeen tests, one of them running the reading over `crowd.wgsl` on the CPU (`crowdHost.ts`) through
  the realm for 15 s of 299 people: every activity decoded matches the realm's own readout, and nobody read `STUCK`.
  This came from a pasted sparse-autoencoder steering pass that was not merged as written: the per-agent 256-float
  state it steered does not exist (a pedestrian is 28 floats in `crowd.wgsl`). The rest of that check was done on the
  pasted files outside the repository and is in the pull request, not in CI.

- **An umbrella and headphones.** The look genome's accessory word (word 6) gains the umbrella at bits 15 and 16
  (none, as before; folding; walking; open) and the headphones at 17 and 18 (none, as before; over-ear; on-ear;
  earbuds). Bits 19 and 20 stay held for the heel; 29 to 31 are spare and refused. Option 0 of each is as before, so
  every chosen look keeps its code. Both are new meshes on the near body (`src/03_Spawn_Agents/humanoid.ts`
  `umbrellaTubes`, `headphoneTubes`): a furled umbrella in the person's right hand, its tip down, swinging with the arm
  as a bag does; an open one held up in the same hand, the arm still as with a cup, its black canopy over the crown
  (skinned to the chest); and charcoal cups and a band, or a bud and a stem, at the ears. The umbrella takes the cup's
  hand: a chosen cup is left off under one (`look.ts` `lookMask`) and comes back when it goes, and the card's Cup row
  leaves while one is carried. Their six pieces are coded, not bits of the piece mask, which has no room: the near
  vertex stage reads what is carried from `faceB.w` and tests pieces 24 to 29 against it (`crowdBody.ts`), and
  `look.ts` `lookWears` answers for them the same way. The far body carries neither. The street draws them on the
  pieces' chain's links 27 and 28, in the shader and in `lookFromSeed` alike: one free hand in twenty a folding
  umbrella and one a walking one (never open, and never with a cup), and of the heads with no headwear and no hearing
  device three in a hundred on-ear headphones, two and a half over-ear and one and a half earbuds. The watch shop's
  folding umbrella and acoustic (over-ear) headphones, lines 132 and 133, go on sale, so every line in the catalogue is
  on sale. The card gets Umbrella and Headphones rows, its outline draws both and widens its box to an open canopy, and
  the console takes `look umbrella open` and `look headphones earbuds`. The near bodies grow from 1,851 to 1,931
  vertices to 2,248 to 2,328 (the test's budget is now 2,350 vertices and 4,150 triangles). The shader budget holds: the worst
  near main fragment stage is 196,596 characters (was 196,260; the target is 225,000), the near main vertex stage
  59,159 (was 55,352) and the far stages within 1,040 characters of what they were. `dist/index.html`
  grows by 5,367 bytes, from 12,032,798 to 12,038,165; the limit in `tools/verify/page_dist.mjs` is unchanged. Fourteen looks in the watch shop's mirror, on the software
  WebGPU adapter (SwiftShader), show the three umbrellas, the open one on the tallest and the shortest figures and in
  the hand close up, the cup left off under one, the three headphones, and the over-ear pair over long hair, over an
  afro (which hides most of it) and with glasses. Unverified: no hardware GPU has compiled or drawn it yet.
- **A shoe's finish, a tie's style and a bag's.** The look genome's accessory word (word 6) gains the shoe's finish at
  two bits (21 and 22: leather, as before; polished; patent; suede), the tie's style at three (23 to 25: plain, as
  before; repp stripe; pin dot; foulard; knit; satin; check; tie bar) and the bag's at three (26 to 28: briefcase, as
  before; brass clasps; carbon twill; aluminium; canvas; quilted; pebble grain; saddle stitched). Bits 15 to 20 stay
  held for the umbrella, the headphones and the heel; 29 to 31 are spare and refused. Option 0 of each is as before,
  so every chosen look keeps its code. All three are paint and sheen on the near body's shoe, tie and bag in
  `src/03_Spawn_Agents/crowd.ts`: a finish sets the shoe's roughness and shade (`look.ts` `SHOE_FINISH_ROUGHNESS`,
  `SHOE_FINISH_SHADE`; a boot's shaft too); the tie's patterns are drawn from the rest position, on the suit alone, the
  one body with a tie; the bag gets its clasps, weave, ribs, trim, quilting, grain or stitch, and an aluminium case is
  a metal. The far body keeps all three as before. The street draws them on the colours' chain's links 49 to 55 (54 is
  skipped: it truncates to the pieces' 32), in the shader and in `lookFromSeed` alike, and never carries carbon twill
  or aluminium. The player's own hashed look (seed 0) now wears polished shoes and a canvas bag, so its code grows a
  tail. The card shows Shoe finish, Tie style (on the suit, with a tie) and Bag style (with a bag) rows, and the console
  takes `look shoeFinish patent`, `look tieStyle repp stripe` and `look bagStyle carbon twill`. The shader budget holds:
  the worst near main fragment stage is 196,260 characters (was 183,909; the target is 225,000), and the far ones are
  unchanged. `dist/index.html` grows by 5,280 bytes, from 12,026,332 to 12,031,612; the limit in
  `tools/verify/page_dist.mjs` is unchanged. Twenty-two looks in the watch shop's mirror, on the software WebGPU
  adapter (SwiftShader), show the four finishes on cap-toe shoes, a patent knee boot, a suede ankle boot, the eight tie
  styles and the eight bag styles. Unverified: no hardware GPU has compiled or drawn it yet.
- **Bare legs and tattoos on the calf and the ankle.** The look genome's cloth word gains the legs (word 5, bits 18
  and 19: as hashed, as before; bare; sheer; opaque) and the second tattoo word a design (0 for none, or one of
  sixty-four) on the left calf and the right ankle at seven bits each (word 8, bits 14 to 27; bits 28 to 31 spare and
  refused). Option 0 of each is as before, so every earlier look keeps its code. The legs are a veil over the skin
  (`src/03_Spawn_Agents/crowd.ts` `veil`): as hashed, the old link (about one in two in dark hose or a dark sock);
  bare, none; sheer, the skin 35% of the way to the hose's dark (`look.ts` `LEGWEAR_VEIL`); opaque, all of it. It sets
  the skirt suit's hose and the sock or the bare ankle below cropped trousers and culottes, on the near and the far
  body alike. Where a leg shows bare or sheer the skin's slot goes to the ink (`inkSlot`), so the calf and the ankle
  take their designs there, dimmed under sheer legs as the colour is, never on a prosthetic shin, under a boot's shaft
  or under the culottes' inside band. A skirt-suit passer-by whose drawn designs reach the calf or the ankle goes
  bare-legged, in the shader (`crowdTattoo.ts` `tatZones` against `tattoo.ts` `TATTOO_LEG_ZONES`) and in
  `lookFromSeed` alike: `tattoo.test.ts` finds the two agree on all of 20,000 seeds, 132 of them bare-legged. The card
  shows all eight tattoo zones and a Legs row (for the skirt suit and below cropped trousers and culottes; full-length
  trousers hide the legs), and its outline's skirt-suit legs follow the choice; a zone's note says what covers it
  ("the trousers cover it", "the boots cover it", "opaque legs cover it", "covered by the limb"). The console takes
  `look legwear bare` and `look tattooAnkleR anchor`. The shader budget holds: the worst near main fragment stage is
  183,846 characters (was 185,605) and the worst far one 142,706 (was 142,122). `dist/index.html` grows by 1,971
  bytes, from 12,004,143 to 12,006,114; the limit in `tools/verify/page_dist.mjs` is unchanged. Fifteen pictures of the
  ink studio's mirror on the software WebGPU adapter (SwiftShader) show the calf's design on bare legs, dimmed under
  sheer legs and hidden under opaque ones and under the hash's dark hose, white ink on the deepest skin, gold leaf, the
  bare ankle below cropped trousers, full-length trousers and boots covering the designs, a prosthetic left leg taking
  the calf, and option 0 as before. The mirror draws the player's body with its left leg only, as it already did on
  main, so the right ankle's design is not pictured. Unverified: no hardware GPU has compiled or drawn it yet.
- **Rolled sleeves and tattoos on the forearms.** The look genome's cloth word gains the sleeves (word 5, bits 16 and
  17: full, as before, or rolled) and word 8 becomes the second tattoo word: a design (0 for none, or one of
  sixty-four) on the left and the right forearm at seven bits each, its other bits spare and refused. Option 0 of each
  is as before, so every earlier look keeps its code; a look with a forearm's design has a sixty-two symbol code.
  Rolled sleeves are paint over the sleeve's own geometry (`src/03_Spawn_Agents/crowd.ts`): below the roll line (1.10
  m standing, the forearm's top ring, `tattoo.ts` `TATTOO_SLEEVE`) the top's fragments on an arm take the skin's slot
  for the colour, the skin's marks, the tattoos, a prosthetic arm's finish and the skin's roughness, and above it a
  2 cm band of the sleeve's cloth reads as turned back under a fold line. A coat keeps its sleeves down. The near and
  the far body both draw the rolled sleeves, so a person's arms do not change as they come close; only the near body
  inks them, reading a chosen look's word 8 from `crowd.figure` (no varying is added). A passer-by whose drawn designs
  reach a forearm rolls their sleeves unless they wear a coat, in the shader (`crowdTattoo.ts` `tatZones` against the
  forearms' zones) and in `lookFromSeed` alike: `tattoo.test.ts` finds the two agree on all of 20,000 seeds, 1,274 of
  them rolled. The card shows six tattoo zones and a Sleeves row (not under a coat); the console takes `look sleeves
  rolled` and `look tattooForearm circuit trace`. The ink studio's twelve designs (lines 48 to 59) go on sale, each
  wearing its design on the left forearm with the sleeves rolled, so what is bought is what the mirror showed; a
  design the look would hide says so on its row ("A coat keeps its sleeves down", "Covered by the limb";
  `storeCatalog.ts` `coverHint`). The shader budget holds: the worst near main fragment stage is 185,605 characters
  (was 183,728) and the worst far one 142,122 (was 139,888). `dist/index.html` grows by 1,991 bytes, from 12,000,653 to
  12,002,644; the limit in `tools/verify/page_dist.mjs` is unchanged. Eighteen pictures of the ink studio's mirror on
  the software WebGPU adapter (SwiftShader) show the rolled sleeves in a jacket and in shirt sleeves, four inks on the
  forearms, the halo on the deepest skin, sleeves down and a coat hiding the designs, a prosthetic left arm taking its
  bared forearm, and vitiligo going on up the bared skin. Five more, taken by pressing the studio card's own buttons,
  show the twelve designs on sale, the coat's hint on every row, and Try on rolling the sleeves for the mirror.
  Unverified: no hardware GPU has compiled or drawn it yet.

- **Tattoos on the hands, the neck and the nape, in eight inks.** The look genome's word 7 becomes the tattoo word
  (`src/03_Spawn_Agents/look.ts` LOOK_FIELD): a design (0 for none, or one of sixty-four) on the left hand, the right
  hand, the neck and the nape at seven bits each, and one ink at three; bit 31 is the shader's street flag, which no
  look may set. Option 0 of each is as before, so every preset, every bare look and every untattooed hashed look keeps
  its code, and a stored record without the five keys still validates. The designs (eight families of eight:
  flowers, stars and rays, circles and orbits, shapes, bands, spirals, sprigs, pictures) and the inks (black, indigo,
  white, gold leaf, luminescent, brick red, forest green, grey wash) are plain tables (`tattoo.ts`), and the near
  body's fragment stage draws them as signed-distance drawings from the skin's rest position (`crowdTattoo.ts`,
  12,801 characters of WGSL written from those tables): no texture, sampler, uniform or varying is added, only the
  skin is inked, and the far body, the vertex stages and the shadow pass draw none. Gold leaf adds a metal's sheen and
  luminescent a faint glow. Every ink keeps 3:1 against the skin under it (WCAG 1.4.11): where the line would fall
  short, a halo just outside it takes the skin toward a warm white or a brown-black until it does. `tattoo.test.ts`
  runs the shipped WGSL through the WGSL host (`wgslHost.ts`): for the eight inks on 81 skins (ten Monk tones, four
  undertones, two ages and the vitiligo pale) no ratio is under 2.9999989 (3 in f32); each design covers 5.5% to
  46.8% of its square and no two overlap by more than 0.582 (soft masks at 32 pixels). One passer-by in five carries a
  tattoo, drawn in the shader from colour links 44 to 48, never one of the ink studio's twelve designs or its two
  inks: over 20,000 seeds the test finds carriers within 0.20 ± 0.005 and those shown on a hand, the neck or the nape
  within 0.1005 ± 0.005, and the CPU mirror `lookFromSeed` uses (`streetTattoos`) agrees with the shader on every zone
  of all 20,000. The card gains a Tattoos section in place of the slots' own rows (zone, design family, design and
  ink, all button radiogroups that switch scanning and dwell can press, and a note on a zone a prosthetic arm, the cup
  or a turtleneck covers), and the console `look tattooHand compass rose`, `look tattooHand 10`, `look tattooNape
  none` and `look tattooInk gold leaf`, with Tab completing the names (`commands.test.ts` pins the lists to the
  wardrobe's). A tattooed look's code is fifty-six symbols. The ink studio's gold-leaf and luminescent inks (lines 64
  and 65) go on sale; trying one on a look with no design showing borrows the olive branch for the mirror alone,
  on the left hand or the first zone nothing covers, and buying sets the ink alone (`storeCatalog.ts` `previewItem`); the studio's mirror circles at 1.4 m
  instead of 2.6 m (`storefronts.ts` `SHOP_ORBIT`, inside the shop's clear circle); four of its forearm lines are
  renamed for what they draw (Braided rope band, Scalloped arc band, Compass rose, Euler's identity circle; their ids
  and bits are unchanged), and all twelve stay on order until the forearm has its slot. The shader budget holds
  (`SHADOW_SHADERS_REPORT=1`, `shadowShaders.test.ts`): the worst near main fragment stage, the suit's, is 183,728
  characters (the pantsuit's 183,551), under the 225,000 target the test now asserts for every near body; the far
  fragments (at most 139,888), the vertex stages (at most 54,921) and the shadow fragment (1,101) are as after the
  hash change below. `dist/index.html` grows by 31,595 bytes, from 11,969,058 to 12,000,653; the limit in
  `tools/verify/page_dist.mjs` is unchanged. In the browser on the software WebGPU adapter (SwiftShader), Chrome's WGSL
  compiler builds the tattoo code (the desktop smoke passes), and pictures of the ink studio's mirror show the designs
  on both hands, the neck and the nape, the eight inks, the halo on the lightest and deepest skins, and the cover by a
  prosthetic arm, a turtleneck and a full beard. Unverified: no hardware GPU has compiled or drawn it yet.
- **Sky floors.** In the city, the Crimson Tower Penthouse and the Crown Spire Sky-Mansion each have a floor up their
  tower: a 15.6 m square room with clear glass on four sides (seed 1337: 193.8 m and 228.0 m up). The home's card
  offers Go up inside the home and Go down upstairs, by keyboard, mouse, pad or touch. Visitors may ride, and only the
  owner furnishes. The floor is furnished like the home below, with its own pieces, caps, floor finish, Rest and Staff,
  and a staged floor while the deed is not yours. It is saved in this browser under `civic-simulation:home-sky:v1`,
  with the home record unchanged. A post upstairs saves the staff record as version 2, which an older build shows no
  posts from and never overwrites. The ride waits outside a network room, whose replay would put you back. There are
  no sky floors in Lakefront Metro. The physics worker and the network room build the floor from the same city boxes.
  Covered by unit tests and the `homes` smoke scenario, whose headless browser run is CI's.
- **Staff at home.** The furnishing view's fifth tab, Staff, posts your own agents (the roster's names) at the agent
  workstations standing in a home you own. Each stands at the workstation's seat facing its screen, in their body
  and their top's colour, at their height, in every visit until stood down, and steps away while hired (their disc
  on the plan fades). The tab shows each agent with where they are posted, and lists the home's workstations in
  reading order with who stands at each (a tap on a row moves the cursor there, a second posts); a post that moves an
  agent from another workstation or home says from where. They are drawn by the page alone: no collider, never in the
  crowd or the physics realm, nothing in a network room. Nothing is earned and no work is done. Saved in this browser
  under `civic-simulation:staff:v1`; a rename keeps the post, a forget lets it go, and a record a newer build wrote is
  never overwritten. `engine.homeSeats` lists each owned home's workstations, read-only: kind, name, the home's
  doorstep, the standing point and who is posted, the same array until one of those changes. Covered by unit tests
  and the `rest` smoke scenario, whose headless browser run is CI's.
- **Rest at home.** The furnishing view gains a Rest tab: a hero point, a new round, and an item bonus on the next 30
  checks, +1 from a level 3 deed, +2 from 9, +3 from 17, capped by the kinds of furniture standing there (1, 3, 5).
  Kept in progression record word 40 with no layout change; refused in a network room with furnishing; the chip,
  `progress` and each check line say when it applies.
- **Shoe styles, frames, a watch and a lapel pin.** The look genome's word 6 becomes the accessory word
  (`src/03_Spawn_Agents/look.ts` LOOK_FIELD, bits 0 to 14; bits 15 and up are spare and refused): a shoe style
  (twelve: plain, lace-up, cap toe, wingtip, loafer, buckle strap, two-tone, sneaker, flat, ankle boot, lace-up boot,
  knee boot), the glasses' frames (eight finishes, black first), a watch (none, steel three-hand, tourbillon
  chronograph, leather strap, smartwatch) and a lapel pin (none, rank pin, silver bar, buttonhole flower). Option 0 of
  each is as before: every preset, every bare look and every hashed look without them packs word 6 to zero and keeps
  its code, and a stored record without the four keys still validates. All four are fragment paint on meshes the
  crowd already draws (`crowd.ts` `footwearPaint`, a boot's shaft up the bare leg, the watch on the left wrist over the
  skin or a prosthetic hand, the pin on the left lapel, the frames' finish on the rims): no piece, mesh, varying or
  uniform is added, and the vertex stages (but for one generated buffer name) and the shadow pass are unchanged. The hashed crowd draws them from new links
  of the colours' chain (38 to 43), as `lookFromSeed` does: a little over half the street wears a shoe style (one of
  its body's eight), about 28% a watch, half of those in glasses a frame other than black, about 3% a pin, and the street
  never wears the tourbillon or the rank pin. The card gains the Shoe style, Lapel pin, Frames and Watch rows (Shoes is
  now Shoe colour; the pin's row leaves in shirt sleeves and the frames' without glasses), the console `look footwear
  wingtip`, `look watch smartwatch`, `look frames`, `look lapelPin`, and a look code with the accessory word is
  forty-nine symbols (`-XXXXXXXX-XXXXXXXX-XXXXX` after the head). The watch shop's steel three-hand watch, tourbillon
  chronograph and rank lapel pin (lines 129 to 131) go on sale; the umbrella and the headphones stay on order. The
  shader budget holds (`SHADOW_SHADERS_REPORT=1`, `shadowShaders.test.ts`): the worst near fragment stage, the
  pantsuit's, goes from 200,360 to 221,913 characters and the worst far one from 159,904 to 173,039, against 225,000;
  the shadow fragment stays at 1,105.

- **The microphone pill, an on-device voice detector and barge-in over Sloane.** A pill under the HUD's header
  (`07_Execute_Actions/Hud.tsx` `MicPill`) reads the microphone's state (Mic off, Listening with a live meter of the
  room, Hearing you, Speaking while Sloane talks over it, Muted, or why it could not open) and is a button: a press,
  `V`, the right stick's click (R3) or the touch Menu's new Microphone item opens the microphone or mutes it, all
  one action through the engine (`input.ts` `'mute'`, `gamepad.ts` `PAD_EDGE.mute`, `engine.ts` `onMute`), which
  goes through even while an action card waits for the OK or a home's doorstep card holds the avatar. Mute
  releases the device, so the browser's own indicator goes out with the pill's, and the device is never open
  without the pill, which outlives `H` like REC (on a phone it is a 28 px badge on the minimap's lower-left corner, a
  microphone glyph struck through when it could not open and the pill's dot, shown only while the device is open,
  opening or could not open: the Menu's item is the switch there, and as a row of the panels' column, up from the
  start, it pushed them into Sloane's chip at the wheel on a 320 × 568 phone). The
  microphone opens as the city starts (`MIC_OPEN_BY_DEFAULT` in `04_Connect_Hardware/microphone.ts`, true on Julian's
  word of 2026-11-07), so the browser asks its permission then; after that the visitor's own choice is kept (key
  `civic-simulation:voice:v1`): one who left it on finds it on, one who muted it finds it muted, and a no at the
  browser's prompt is kept like a mute, so the page does not ask again at every boot (a press asks again); a missing
  device or an insecure page keeps nothing. Open, a voice activity
  detector (`vad.ts`: energy over an adaptive floor, the zero-crossing rate and spectral flatness, per frame of about
  11 ms, with onset and release counts) runs in an audio worklet where the browser has one and polled from the page
  where it has not (each poll feeds the samples since the last by the context's clock), feeding the meter and the
  pill. The crossings and the flatness are read over the band the frame carries (up to its last bin within 30 dB of
  its mean power, read through a Hann window; the flatness below 16 kHz too), so hiss stays hiss where the
  microphone's band ends before the context's: a 16 kHz headset heard in a 48 kHz context, a call codec's 7 kHz or
  3.4 kHz edge, a 48 kHz capture in a 96 kHz context. Hiss whose band slopes away over more than about a tenth of its
  width, and pink or brown noise, can still read as a voice. The frame follows the audio context's sample rate, which
  is the output device's (`vadFrame`: 512 samples at 44.1 and 48 kHz, 1024 at 88.2 and 96 kHz, up to 8192 at 768 kHz),
  so every time the detector counts below holds at 44.1 or 48 kHz or either doubled or halved (at 8, 16, 32, 64 and
  128 kHz a frame is 8 ms and those times are three quarters as long; the 1.5 s after her line in which words are not
  taken is the clock's);
  speech starting while Sloane speaks cuts her line (`speaker.ts`
  `onSpeaking`, `speaking`), with the browser's echo cancellation and a margin in the detector against her own
  voice; the detector also learns how loud her voice comes back through the speakers over each line's first 1.5 s
  and 0.43 s past the last steady sound in them (`speaking` starts when the clip plays or the browser speaks, not
  while a provider voice is synthesised, decoded or failing over; an operating system's voice can still start late;
  a line that cuts the one still playing starts its own learning, `onLine`), taking the steady level (the quietest
  of five frames, so a click or a knock of up to 32 ms is not taken for her, while one that rings on in the room is,
  like a cough), then holds her loudest word
  through her pauses (it falls only after 1.5 s without her voice near it, and rises at most 1 % a frame) and wants a
  voice 1.6 times that for about a quarter of a second before it cuts her; with none of her coming back (headphones)
  the onset is short. Against simulated lines (syllables whose loudness swings by 3 to 4 dB, pauses between
  sentences, a start up to 1.3 s late, a room's reverberation, half of them 3 dB louder at the end) her own line
  never cut itself in 640 tries, nor in 320 more with a click or a murmur before her late voice. With nothing of her
  coming back, a visitor cut in within a second every time (80 tries at two levels down to about 17 dB over the
  room, 40 with a click in her first 1.5 s, and 480 with a knock of 12 to 31 ms there, wherever it fell across the
  frames). Over her echo with no echo cancellation, a visitor 14 dB louder than her usual words cut in within a
  second 33 times in 40, 12 dB louder 23 in 40, and 9.5 dB louder 10 in 40; the rest later or not at all. Swings of
  6 dB between syllables still cut 23 lines in 320, and with half the lines rising 6 dB at the end instead of 3,
  6 in 736 cut themselves, in the same simulation. Nobody cuts in during her line's first 1.5 s: a voice or a
  lasting sound there (a cough) is learned as hers, and a visitor learned that way usually cannot cut in until they
  have been quiet for a few seconds (the estimate holds 1.5 s, then halves every 1.5 s).
  Where the browser promises on-device speech recognition (`08_Swarm/recruitment.ts`) it listens while the
  microphone is open, `recruit listen` opens the pill's microphone too, and words that are not a recruitment
  request reach Sloane (`Concierge.tsx` `heard`, `onboarding/heard.ts`: a line that names Sloane first opens the
  goal dialogue, "Sloan" too; an open question takes the whole line), but none heard while she speaks or in the
  1.5 s after (`heardNow`), so her own line is never taken for the visitor's; a line the visitor cut off leaves no
  such pause, so the words they cut in with are kept. The console's `mic [on|off]` prints
  and switches it. The screen reader hears the microphone's state through a live region in the HUD's root (not
  every onset of speech), there on a phone and with the HUD hidden too, and the pill's accessible name says the
  state, what a press does and the key. A mute that lands while the device is still opening stops the recogniser
  as well, and changing an accessibility setting never restarts the city or the microphone. Firefox has no on-device recognition, so there the pill shows the
  level and speech only; no audio leaves the page, nothing is recorded, and no speech model ships with the page
  (no Whisper). Verified by Node tests against synthetic room, voice, syllable-shaped speech, click and hiss signals and fake browser objects
  (`vad.test.ts`, `microphone.test.ts`, `voiceWiring.test.ts`); a real microphone, a phone's and Safari's permission
  flow, and the barge-in's feel with a loudspeaker are unverified. The page grew 17.7 KB for it, past a budget main
  was 7.5 KB under, so `tools/verify/page_dist.mjs` re-measures: 14,385,135 bytes plus 3%.
- **Sloane always answers, and dispatches.** The dead end is gone: a goal is never answered with "that's not
  something I can do yet". `src/06_Make_Decisions/dispatch.ts` (new) is the deterministic team planner: a goal's
  work words name desks (sixteen, one per indoor workplace kind in slot order, the six first rooms found under either
  name), a count in the goal is how many sub-agents (up to the lane runner's 32; more is said to be dropped), and a
  goal nothing maps to sends two scouts (the twin studio and the control tower) that read the city and report; the
  intent engine (`intent.ts`) gains the `dispatch` control beside its knobs. `src/08_Swarm/team.ts` (new) runs a team:
  one isolated Crimson Noir Script lane a sub-agent, placed at its desk's door front, a probe a tick under the lane limits, with
  move and a workplace task as its whole capability word; one person within earshot with the desk's skill is asked
  over through the recruiter, after the lane's own ask on the gate, and sent in only once the player stands within
  rally range of the desk's door (the tether is never loosened). The Concierge shows the lanes' readings under the
  brief, the HUD's activity line carries the team's one-line count, and the console gains `lanes [ledger
  [verify]|stop]` (`goal` lists a dispatched team's lanes). Sloane may say a brief's sentence in their own words
  through the page's mind (`sloaneVoice`: the router's order, a local server first, then the model kept in this page;
  never with the provider set to scripted), screened as the onboarding's rewording is and with every number kept; the
  planner's sentence stands until it answers and whenever it does not. The model rewords; it never decides, and
  nothing a goal says about work reaches any knob. Tests pin the planner (every desk's words, no knob word among
  them, every probe under six tenths of the gas on a ten-thousand-row city, the window walk, determinism), the runner
  over a fake host (placement, the bodies and the rally range, isolation through the gate at the first tick with a
  verified ledger, replacement and late answers, a host that throws), the console's `lanes`, the App wiring and
  Sloane's voice. After main's first walk, shops and hardware classes landed beside it: a lane's session grows its
  arena for the city's columns and keeps its own 64 Ki cells of room above them (`NoirSession`'s `tableRoom`), so a
  team on a workstation-class crowd (32,768 people, up to `?crowd=60000`) reads instead of every lane being isolated
  for memory at its first tick, and a prelude's fault names its reason on the lane; "twenty-four sub-agents" (the
  first walk's own swarm) is 24, with the teens and tens-and-units counted; a goal about something the city already
  has (the shops, the workplaces, the homes, the wardrobe) is answered with where to find it and sends nobody, and "tasks" or
  "jobs" in a goal that names work no longer bring the missions note; a desk the map has no room for reads around
  where the player started (`teamCentre`), not the map's corner; Sloane's rewording belongs to the brief it was asked
  for; `act gate` says which checks a lane passes; `goal` prints a dispatch's lane count and missing desks. Tests pin
  each (`lanes.test.ts` at 60,000 people, `dispatch.test.ts`, `team.test.ts`, `teamWiring.test.ts`,
  `commands.test.ts`).
- **Gas metering in the Crimson Noir Script VM, and the lane runner.** A bound that ends a Crimson Noir Script run is now named in
  the result as well as in its text (`NoirResult.fault`: `gas`, `bounds`, `memory`, `depth` or `output`; a division
  by zero, a type error or a refused host write is a plain error and carries none), and the VM exports the lane
  limits (`LANE_LIMITS`: `MAX_OPS_PER_TICK` = 4,096 instructions a tick, 256 characters of output, a 65,536-cell
  arena, 32 frames). `src/08_Swarm/lanes.ts` (new) runs a dispatched plan's sub-agents in isolated lanes: one
  session each (its own arena), one program a tick against one snapshot of the city's columns, every tick and every
  effect put to the Ring-0 action gate's `admitLane`, which gains two Zeroth-Law checks, `GasWithin` and
  `MemoryWithin` (fifteen checks now; `act gate` prints them, and the first walk's `verify_ring0` seal covers all
  fifteen by name). A refusal is the lane panic: the lane zeroed and
  sealed, the fault hashed onto the runner's ledger with the gate's sentence as its reason, one console line, and the
  frame untouched; a write for vehicle teleop from a lane without the bit is a capability fault; the operator's
  knobs (`tune`, `cull`, `steer`) are nobody's lane's. Tests pin every fault kind end to end, isolation of one lane
  among others, a plain error keeping its lane, `ask` on an effect outside the VM, a host that vouches nothing or
  whose realm has halted, that nothing throws, lane-to-lane memory isolation, the `LANE_MAX` cap and determinism to
  the ledger's head. Nothing dispatches into lanes yet: that is the next slice.
- **Capability lanes, the lane panic and the forbidden doors.** A sub-agent lane has a 32-bit capability word
  (`src/02_Define_The_Rules/capabilities.ts`), one `Uint32` per lane: four grantable bits (`CAP_MOVE`,
  `CAP_WORKPLACE_TASK`, `CAP_VEHICLE_TELEOP`, `CAP_SUBAGENT_SPAWN`), everything else forbidden for good
  (`CAP_FORBIDDEN_MASK`), the top four bits naming the host's doors no lane is granted (the network, dynamic code, a
  window, the host process) and `FORBIDDEN_DOORS` the names a script would use for them. `violation(asked, held)` is
  the kernel's branchless `asked & !caps`; a `CapabilityLanes` table grants grantable bits only and never grants a
  zeroed lane again; a `FaultLedger` hashes every fault over the one before it with the city's SHA-256
  (`integrity.ts`) and verifies by recomputation. The Ring-0 action gate has a thirteenth check, `LaneCapable`
  (Second Law), and a fourth moment, `admitLane`, the moment before a lane's effect; a refusal there is what
  `lanePanic` (`ring0Panic.ts`) answers: the lane's word zeroed and sealed, the fault on the ledger, one console
  line with the audit hash, and the frame untouched (the realm's `kernelPanic` still locks the page; the lane's
  never throws). The air gap now holds `window.open` to this machine like `fetch` (a new tab is a way out too);
  `act gate` prints the thirteen checks. Tests pin the bits, the branchless check against a plain reference over
  thousands of words, the sealed lane, the ledger's chain and tamper detection, the panic's log line and that it
  never throws, that every network and window door in the list is guarded or removed by the air gap, and that no
  door's name is in the code of the lane modules. The lanes themselves (the runner and what dispatches into them)
  come in the next slices.
- **Sixteen indoor workplaces, in a fixed order that is their id** (`src/01_Initialize_World/interiors.ts`). The six
  rooms become sixteen, `WORKPLACE_KINDS` in this order: roboticsLab, warehouse, serverVault, metroOps, controlTower,
  kitchen, microFab, twinStudio, fleetBay, greenhouse, acousticsLab, responseCenter, clearingFloor, gaitLab,
  microgrid, consoleDeck (the Sanctuary, a Ring-0 executive console deck: a room, unrelated to the First Law's
  `sanctuary.ts`). The six first rooms keep their furniture and stations to the centimetre under their new ids
  (telemetryCommand is controlTower, the boardroom twinStudio, the legal chambers clearingFloor, the clinic gaitLab);
  the ten new layouts (hot and cold aisle racks and coolant manifolds, signal boards and switch consoles, induction
  islands and prep arms and a plating conveyor, CNC cells and wafer handlers and the gantry's rail, lift platforms
  and a battery rack, grow towers and dosing pumps, an anechoic chamber with shaker tables, a weather grid and
  dispatch terminals, relay cabinets and inverters, a mainframe plinth and the console ring) keep every rule the
  crowd's mirror tests hold a layout to, written down over the layouts (station rows at v = ±4.6, the aisles clear,
  nothing past u = 5, a back-wall piece shallow where a bay row starts). `ROOM.slots` is 16: the crowd shader's
  `Params` grows from 5,600 to 11,360 bytes (sixteen rooms of 416, the route table to 160 rows), still far inside the
  65,536 a uniform binding has; the workday deals 128 stations with the same stride 29 (coprime with 128 as it was
  with 48), one worker in about 205 pedestrians instead of one in 77, never fewer than one in eight. The procedural
  city picks sixteen lots on a 4 × 4 grid over the inner downtown (`workplaceLots`; every downtown lot has a podium to
  hollow); Lakefront Metro's `regionWorkplaceLots` returns up to sixteen, and every window of the three test seeds
  yields sixteen (seed 1337's metropolis: its twelve transit hubs first, the six old lots among them, then four more).
  Two flat tables for a swarm that dispatches by slot, pure and documented in the manual: `workplaceTable` (16 rows of
  `kind, x, y, z, doorX, doorZ, doorYaw, stations`, kind −1 where a map has no such room) and `stationTable` (128 rows
  of `x, y, z, yaw`, row r × 8 + s the crowd's own station slot), with frozen `WORKPLACE_TABLE` and `STATION_TABLE`
  layouts; the engine exposes both as getters computed once (`window.__SIM__.engine.workplaceTable`,
  `.stationTable`). The console gains `rooms` (`terminal/commands.ts`, `bridge.ts` `RoomRow`): slot, kind, lot,
  doorway, stations and name, in the city and in Lakefront Metro, `none` on the surveyed region, refused in the
  console-alone shell. The first walk's indoor stage says sixteen workplaces and its why says sixteen trades (`firstWalk.ts`). The worker's refusal says "one of the sixteen kinds"; the browser smoke pins sixteen rooms on
  the desktop and sixteen drawn and sixteen in the crowd on `?map=lakefront`. Tests: `interiors.test.ts` (every
  invariant over the sixteen layouts and four seeds, the six old rooms' geometry pinned piece by piece, the tables),
  `region/workplaces.test.ts` (sixteen lots on every window, seed 1337's picks), `commands.test.ts` (`rooms`), and the
  pins in `simCore`, `regionPhysics`, `crowdCompute` and `intent` (`wgslHost` reads the room's size from the source). The passer-by mirror in
  `interiors.test.ts` now judges "already inside" as the shader does (strictly within the walls), since a lot's
  position can round the doorway band's outer edge a hair either way. Unverified from the cloud (no GPU): the ten new
  rooms, their furniture and the workday on screen; the shader is validated by `naga` and run on the CPU by the
  `wgslHost` tests as before.
- **Sixteen trouser cuts, sixteen skirt cuts and twenty lower garments.** The cloth word's next four bits carry the
  lower garment's cut (`LOOK_FIELD.bottomCut`, word 5 bits 12 to 15; `humanoid.ts` TROUSER_CUT, SKIRT_CUT). The three
  trouser bodies share one list: straight (0, every pair as it was, so every older look and code reads back unchanged
  and is drawn as before), pressed crease, pleated, turn-ups, side stripe, wide-leg, tapered, flared, cropped,
  culottes, high-waisted, belted, piped seam, slim, pleated turn-ups and palazzo. The skirt suit has its own: straight
  (0), pencil, A-line, pleated, box pleat, wrap, midi, midi pencil, midi A-line, back vent, button front, tulip,
  panelled, high-waisted, belted and flared. Changing the body between the skirt suit and the others starts the cut
  again at straight. Some cuts change the shape with no new geometry. The vertex stage moves the lower garment's own
  rings before the body sliders (`crowdBody.ts` bodyGarment, the GPU twin of `humanoid.ts` garmentPoint, which the
  card's silhouette uses too). Each trouser leg is reshaped about its own axis and the skirt about the trunk's.
  Normals follow the shape by the cylinder's rule, so a flare is lit as one. A wide leg, a palazzo, a flare or the
  culottes widen the leg, a taper or a slim cut narrows it, a midi lengthens the skirt to 0.36 m, an A-line or a
  flared skirt widens toward the hem, a pencil or a tulip narrows it, and the high waist raises it. Every cut skirt
  follows the legs as well as the trunk (`humanoid.ts` skirtPose): its front moves with the leg that carries it
  furthest forward, its back with the one that carries it furthest back, handed over smoothly, and its sides with the
  leg on their own side, fully from the knee-level ring down, and a midi's hem below the knee hangs from the shin, so
  the legs stay inside it at a walk (no cloth is simulated; the midi pencil's narrow hem still lets a bent knee show
  by up to 2 cm at the far end of a stride). A coat's panels below the waist follow the legs too, hung from its waist
  (`humanoid.ts` coatPose). Under a coat no skirt widens, and every skirt, the straight one too, follows as the coat
  does, so it stays inside the coat.
  The cut reaches the vertex stage in `morphB.w` (the cut, plus 16 under a coat), so no new buffer is bound. The
  fragment stage paints the rest from the rest position: the crease, pleats, turn-ups, a satin side stripe, a piped
  seam, the cropped and culottes hems above a bare or socked ankle (a prosthetic leg shows its finish there; below the
  culottes' wide hem, its shadowed inside), a belt and buckle where the waist shows, the high waist's cloth up the
  trunk in shirt sleeves or under a cropped jacket, and the skirt's pleats, box pleats, panels, wrap edge, back vent,
  button front, tulip petals, belt, waist seam and flared folds. About one pedestrian in three wears a lower cut, one
  of eight per body (`BOTTOM_CUT_STREET`). `LOOK_LOWER_GARMENTS` names twelve pairs of trousers and eight skirts, each
  a lower cut and a weave. A skirt is refused on a trouser body and trousers on the skirt suit, with a line that says
  why. With the forty-four tops that makes sixty-four garments. Customizer rows **Trousers** or **Skirts** (the lower
  garments the body wears) and **Trousers' cut**, **Chinos' cut** or **Skirt's cut**. Console: `look bottomCut
  wide-leg`, `look garment pencil skirt`. On today's main the suit's main fragment stage is about 200,000 characters,
  its shadow pass about 138,000 and its vertex stage about 62,000, inside the 262,144 budget. Pinned by
  `humanoid.test.ts`, `look.test.ts`, `lookWiring.test.ts` and `commands.test.ts`. Browser screenshots on SwiftShader
  only; nothing visual is confirmed on real hardware.
- **Sixteen cuts of the outer layer, and forty-four named garments.** The cloth word's next four bits carry the
  outer layer's cut (`LOOK_FIELD.cut`, word 5 bits 8 to 11; `look.ts` CUT): notch lapel (0, every jacket as it was,
  so every older look and code reads back unchanged and is drawn as before), peak lapel, shawl collar, double-breasted,
  band collar, turtleneck, waistcoat, cardigan, open front, belted, cropped, wrap front, zip front, side closure,
  quilted and patch pockets, each named for the cut and never for a people's dress. The crowd's fragment stage cuts
  the jacket or the coat from the rest position: the cut moves where the V closes, where its centre runs and how
  wide the lapels are (the notch lapel moves none of them), then paints its own marks: the waistcoat's shirt sleeves
  and dark satin lining, the cropped jacket's shirt below the waist, a belt and buckle, one or two columns of
  buttons, a zip, the side closure's line, diamond quilting, the cardigan's rib, patch pockets, a fine outer edge on
  the peak, shawl, double-breasted and wrap lapels, a satin sheen on the shawl's facing, and the turtleneck's knit up
  the neck. Under a band collar, a turtleneck, a zip front, a side closure or a quilted jacket the tie comes off
  (`TIELESS_CUTS`), in the look's mask and in the crowd's vertex stage alike. Three outer layers in ten in the hashed
  crowd wear a cut, one of eight per body (`CUT_STREET`).
  `LOOK_GARMENTS` names forty-four tops (suit jackets, blazers, evening jackets, band-collar and side-closure
  jackets, waistcoats, cardigans, cropped, belted, wrap, quilted and zip-front jackets, and seven coats), each a
  layer, a cut and a weave (the shawl-collar jackets also take the darkest trim) that keeps the look's colours;
  like a build, a garment is a starting point, not a slot (`withGarment`, `garmentOf`). Customizer rows **Garment**
  and **Cut** (**Coat's cut** under a coat; the Cut row hidden under shirt sleeves, where a garment puts the layer
  back on), console `look garment <name>` and `look cut <name>`. The suit's main fragment stage grows to about
  170,000 characters and its shadow pass to about 122,000, inside the 262,144 budget. Pinned by `look.test.ts`,
  `lookWiring.test.ts` and `commands.test.ts`. Browser screenshots on SwiftShader only; nothing visual is confirmed
  on real hardware.
- **Sixteen fabric weaves.** A cloth word joins the look genome (word 5): the top's weave and the bottom's at four
  bits each (`LOOK_FIELD.topWeave`, `LOOK_FIELD.bottomWeave`). 0 is plain, as before, so every older look and code
  reads back unchanged. The weaves (`look.ts` WEAVE) are plain, twill, herringbone, pinstripe, chalk stripe,
  houndstooth, glen check, windowpane, tartan (a generic check), tweed, linen, silk, cashmere, merino, batik (plain
  dots and rings, no classical pattern of the craft) and strip weave (bars and blocks, no named pattern). The crowd's
  fragment stage paints the top's weave on the jacket or the coat (a matching trim too) and the bottom's on the
  trousers or the skirt, from the rest position, round each part by the angle about its own axis so stripes run down
  the body and the sleeves. Threads finer than a pixel fade to the weave's own mean colour: the pixel's footprint is a
  derivative, read at the top of the stage before any branch. Silk, merino, linen, tweed and cashmere set their own
  roughness. The bottom's option 0 is `matching`: the top's weave where the trousers are the jacket's cloth, plain
  elsewhere. Four tops in ten in the hashed crowd are woven, one of eight weaves per body (`WEAVE_STREET`: suitings
  for the suit and the pantsuit, tweeds and checks for the blazer, the softer cloths and the prints for the skirt
  suit's top). A look with a weave carries a second word in its code's tail (fifteen symbols). The suit's main
  fragment stage grows to about 144,000 characters (from about 119,000) and its shadow pass to about 97,000 (from
  about 76,000). Customizer rows **Weave** and **Trousers' weave** (**Skirt's weave** on the skirt suit), console
  `look topWeave <name>` and `look bottomWeave <name>`. Pinned by `look.test.ts`, `lookWiring.test.ts` and
  `commands.test.ts`. Browser shots on SwiftShader only; nothing visual is confirmed on real hardware.
- **Facial hair, hearing aids and cochlear implants, and prosthetic limbs.** The skin word's next eleven bits carry
  the facial hair (none, stubble, moustache, goatee, short beard, full beard, long beard: 3 bits), the hearing devices
  (none, hearing aids, a cochlear implant, implants on both sides, an implant with an aid: 3 bits), a prosthetic limb
  (either arm, either leg, both arms, both legs: 3 bits) and its finish (matte, carbon, chrome, skin-matched: 2 bits);
  all are 0 for "as before", so every older look and code reads back unchanged, and the skin word's top two bits stay
  spare. Facial hair and the prosthetics are painted by the crowd's fragment stage (a prosthetic hand and wrist below
  the sleeve, a prosthetic shin below the knee where the leg is bare, with the socket's line); the long beard and the
  hearing devices are pieces (`humanoid.ts` PIECE 19 to 23, which fills the float piece mask to bit 23), the devices
  on the near body only. The hashed crowd gains facial hair for about forty-five men in a hundred (stubble to a full
  beard), hearing aids for about two people in a hundred, a cochlear implant for under one, and a prosthetic arm or
  leg for one. The near body grows by about 130 vertices (budget 1,950, from 1,850) and the far body by about 20
  (budget 540, from 520). The people's fragment stage is now written out once per value: three writes each branch of
  a `select` on its own, so the skin and the hair as painted, and the hash links, were written again in every slot's
  branch that read them, and these paints took the stage past the 256 KiB a stage may be (`shadowShaders.test.ts`).
  They are declared once at the top of the stage instead, each paint still under its own branches: the main pass's
  fragment for the suit is about 119,000 characters (from about 198,000 before this change) and its shadow pass's
  about 76,000 (from about 156,000). Pinned by `look.test.ts`, `humanoid.test.ts`, `lookWiring.test.ts`,
  `commands.test.ts` and `conduct.test.ts` (the new pieces confirmed unarmed). Browser shots on SwiftShader only;
  nothing visual is confirmed on real hardware.
- **Thirty-two hair styles, curl patterns 1A to 4C, eight headwear and twenty-four face shapes.** The look's hair
  style takes two high bits in the skin word (`LOOK_FIELD_HIGH.hairStyle`) and reaches thirty-two styles
  (`HAIR_STYLES`: the five older ones keep their numbers), each a set of hair pieces and a paint. Three new hair
  shapes join the body (`humanoid.ts` PIECE: a full rounded shell, a puff on the crown, a tail) and four headwear
  shapes (a head scarf over the head and neck, a wound crown, a snug crown, a flat cap's peak), near body only; the
  far body paints the hair's cap in the headwear's cloth. The skin word also carries the curl pattern (4 bits), the
  headwear (none, hijab, turban, head wrap, kippah, durag, beanie, flat cap: 3 bits) and its cloth (3 bits); all are
  0 for "as before", so every older look and code reads back unchanged. The crowd's vertex stage picks each hair
  piece with one shift of a 32-bit style set per piece (`HAIR_PIECE_STYLES`), and the fragment stage paints the cut
  and the curl texture from the rest position under branches. The hashed crowd gains a curl pattern each and a few
  headwear (about seven women and five men in a hundred). Twenty-four face shapes (`LOOK_FACE_SHAPES`, named by shape
  alone) set the head and the face sliders, as a card row and `look face <shape>`. The near body grows by about 270
  vertices (budget 1,850, from 1,600) and the far body by about 30 (budget 520, from 500). Pinned by `look.test.ts`,
  `humanoid.test.ts`, `lookWiring.test.ts`, `commands.test.ts` and `conduct.test.ts` (the new pieces confirmed
  unarmed). Browser shots on SwiftShader only; nothing visual is confirmed on real hardware.
- **Sloane's first walk, the first-run tutorial (stages, switch and card).** Six stages a brand-new visitor does before
  the city is theirs (turn the head and walk; tell Sloane a goal; get into a parked car; stand inside a workplace; run
  `laws` at the Ring-0 console; run the three-line Crimson Noir Script exit program), as a pure stage engine with Sloane's
  lines (`src/09_Cognition/firstWalk.ts`: the thing to do in the device's own words, one line for an eight-year-old,
  five whys one deeper each, one hint per stage after forty-five quiet seconds), a switch and a pass record
  (`src/07_Execute_Actions/onboarding/firstWalkStore.ts`: `?tutorial=1|0`, `?onboarding=0` and `?boot=tty` keep it away,
  the pass under `civic-simulation:first-walk:v1`), the page hook (`useFirstWalk.ts`) and a card with no close, no
  skip and no key that puts it away (`FirstWalk.tsx`), one accessible button per stage that has Sloane do the action,
  and on the last card buttons that type each program line into the console's prompt and run it. The console's
  handle gained `type` and `run` and reports every line run (`onLine`); the Concierge reports a goal sent
  (`onGoalSent`); the engine shows its workplaces (`workplaces()`). On by default (`FIRST_WALK_DEFAULT`, one
  constant); the exit program is the next entry's. The quiet five-minute watch waits until the walk is passed. Pinned
  by node tests (the stage order and detection, the switch, the wiring, the lines' plainness, conduct screen and brand
  scrub); how the card stands on a real phone, a pad or a screen reader is unverified.
- **The first walk's way out: three Crimson Noir Script words and the exam behind them.** `verify_ring0() -> u32`,
  `spawn_subagents(n: i32, role: str) -> i32` and `unlock_city(seal: u32, swarm: i32) -> bool` are intrinsics of the
  console's language (`src/07_Execute_Actions/terminal/noirscript`: a new `NoirHost.exam` surface with `noExam` as its
  refusal, three zero-operand opcodes, the folder's air gap unchanged), behind an exam the city composes into the
  console bridge (`src/07_Execute_Actions/onboarding/exam.ts`): a 32-bit FNV-1a seal over the live kernel (the four
  laws, the twelve checks, the host's vouch for the air gap, the audit standing) salted once per page load, 0 when any
  part fails; a swarm asked over through the recruiter's own lane (`Recruiter.tryAsk`, the same checks and realm
  answers as `recruit`), answering with how many were asked, never the number wished for; an unlock only for this
  session's live seal and a swarm of one or more, which tells the walk and keeps the pass. The console's `noir` prints
  what the doors said after each line; a read-only `tutorial [status|program]`; no `tutorial off`. The exam has no
  write surface: the Ring-0 gate and the elite tier stand as they were. A browser-smoke scenario (`walk`) does the
  whole walk on the accessible path. Pinned by node tests (the VM's call-through and lane types, the seal, the swarm's
  honesty, the unlock's refusals, the console's wiring, the air gap's export list); a real GPU, phone or pad is
  unverified.
- **The first walk's seventh stage: your look.** Between the workplaces and Ring-0 the walk now asks the visitor to
  choose how they look, in the wardrobe card already in the city (Track A of the character customizer: the closed
  business-casual wardrobe, the body and face sliders, the shareable code, the Agents tab), opened from **Look** on
  Sloane's chip; putting the card away again (Done, its close button, Escape or the console taking over) finishes the
  stage, and its accessible button, *Open the wardrobe*, opens the card. Sloane's line, hint, eight-year-old's line and
  five whys say only what the wardrobe does today. The stage is passed over on a page without the card, and the exit
  program is unchanged. The second plan's stores and owned places are not built yet; when they land they join this
  stage as more ways to finish it. `tutorial status` counts seven stages; the browser smoke's `walk` scenario opens
  and closes the wardrobe on the way. Pinned by node tests (the order, the wardrobe event, the stage passed over, the
  lines' plainness, conduct screen and brand scrub, App's wiring); a real phone, pad or screen reader is unverified.
- **The first walk's look stage takes the shops too.** On a map with shops (the city's five, Lakefront Metro's) the
  "Your look" stage can now be finished in a shop as well as in the wardrobe card: walking in, opening the shop's card
  (B, or E with no car near; the pad's south face button; the Browse chip on touch) and putting it away again (Done, ×,
  Escape, the console taking over, or walking out) passes it, whether or not anything was tried on or bought. Sloane's
  line, hint and eight-year-old's line name the shops only on a map that has them, in the device's own words, and say
  that trying on is free; the five whys now name the ten Monk tones, freckles and vitiligo of the look genome, the
  card's tabs for your own agents, and, where there are shops, the camera that circles you in one (not in a headset
  or a shared room). The walk's card steps aside while a shop's card is open. A surveyed region, which has no shops,
  keeps the stage as it was; owned homes are not built yet. The browser smoke gains a `walkshop` scenario (the look
  stage passed in the first shop, a try-on that costs nothing). Pinned by node tests (the shop event, the stage kept
  when done early, the lines with and without shops on each device, App's wiring); a real phone, pad or screen reader
  is unverified.
- **The first walk's card and Sloane's open card side by side.** On a desktop window narrower than about 1,300 px
  the walk's card (20 rem, on the right under the readout) lay over the right end of Sloane's open card, her name
  question's Continue button among it, on every first run. From 960 px across her card's column now runs from the
  minimap's clearance to just short of the walk's card while the walk is on (`Concierge.tsx` `WIDE_BESIDE`, centred
  there up to its usual 38 rem); below 960 px the walk's card steps aside while her card is open (`onOpen`, `crowded`)
  and comes back when she settles into her chip. The browser smoke's `walk` scenario measures the two apart at
  960×540, 1024×640, 1152×648, 1280×720 and 1366×657 and the walk's card away at 900×600 while her question is open.
- **The first walk's look stage takes the homes too.** On a map with homes for sale (the city's seven, Lakefront
  Metro's up to seven) the "Your look" stage can now be finished in a home as well: stepping inside, opening its
  doorstep card (B, or E with no car near; the pad's south face button; the For sale chip on touch) and putting it
  away again (Done, ×, Escape, B, the console taking over, or a headset) passes it, whether or not the deed was
  bought (`HomeCard.tsx`, a `'home'` walk event, `city.homes`). Sloane's line, hint and eight-year-old's line name
  the homes only on a map that has them, the line and the hint in the device's own words, and the line and the
  eight-year-old's line say the smallest costs nothing to claim; the fifth why adds that a deed is one line of the
  shops' catalogue kept by the one shopkeeper. The walk's card steps aside while a doorstep card is open, as it does
  for the wardrobe and a shop's card. A hint that comes while the walk's card is away (the visitor busy in the
  wardrobe, a shop's, a home's or Sloane's own card) is let go instead of being spoken when the card comes back,
  where it could tell the visitor to do what closing that card had just done; a stage's first line still waits for
  the card. A surveyed region, which has no homes, keeps the stage as it was. The browser smoke gains a `walkhome` scenario (the stage passed in the Micro-Loft,
  its chip clear of the walk's card, nothing bought). Also drops a stale tail of the first walk's opt-in wording that a
  merge had left under the side-by-side entry. Pinned by node tests (the home event, the stage kept when done early,
  the lines with and without homes on each device, App's wiring).
- **Lakefront Metro's transit map** (`src/01_Initialize_World/region/transit.ts`, pure: the page and the physics worker
  build it from the same seed, street window, craft boxes and bounds). A generated region's street window now carries
  what the procedural city has had since the fixed track network, and a little more. An **elevated train loop** on the
  9 m deck round the city's own corridor where every side of it has a sidewalk, else the largest walkable rectangle of
  the window (at least 4 blocks a side), with four mid-side stations and guideway columns at the window's own 3.9 m
  kerb (`tracks.ts` `trainLoop(corners)` and `guideway(track, kerb)`, the city's calls unchanged). **Drone corridors**
  at 40 and 46 m over every walkable 4-block cell. The **plane racetrack** at 400 m (`planeCorridors(centre)`),
  centred on the window and held inside the region (`RACETRACK_REACH`: a window by the region's edge no longer sends
  the planes 1.8 km out over the margin), moved by whole blocks when The Spire comes within the envelope's
  half-length of it. **VTOL routes** between rooftop pads of the window's own buildings: `tracks.ts` `vtolRoutes(boxes,
  cells, band)` and `vtolPads(boxes, band)` take a region's cells and a `VtolBand`; the city's band (roofs of 24 to
  60 m, cruising at 75 and 85) serves where the window has such roofs, and a second band over a generated map's
  towers (`HIGH_BAND`: roofs of 60 to 140 m, flown between at 150 and 160 m, over the drones and under the planes),
  its cells cut where the towers stand (`padCells`); twelve of the fifteen test windows get one or two routes, seed
  7's east bluffs and its north ridge (the grand ravine's window too) none (no tower in their windows: legal). The whole network is
  `windowNetwork(seed, window, craftBoxes, bounds)`: `SimInit.craftBoxes` (the window's rectangular buildings and the
  ring of lots round them, every building that reaches into the racetrack's envelope, and the region's plan:
  `craftBoxesOf`, at most `MAX_CRAFT_BOXES` 4,096, judged in `simHost.ts` like every other field) lets the worker,
  which holds the pack's walls and not its boxes, lay the same routes as the page; `simCore.ts` schedules the craft in
  a region with a window (a surveyed region still has none) and `engine.ts` builds the `CraftView` for them with the
  window's kerb (`craftView.ts` takes a `kerb`). **Zebra crossings** on every walkable arm of every window
  intersection, as geometry: six 0.5 m stripes across a car street and three across a pedestrian one, in the crowd's
  own `TRAFFIC.crosswalk` band, in one `RegionMarkings` mesh of one material at a new `SURFACE.marking` (0.055 m,
  over the junction asphalt; no polygon offset, pieces under `SURFACE_PIECE`). **Pedestrian plazas**: `fromMacro.ts`
  writes a generated pack's plaza lots as `pack.plazas` (one rectangle each; optional in the format, the surveyed
  pilot has none; `validatePack` checks it when present), and `regionWorld.ts` paves them at the sidewalks' height, so
  the hubs' squares are stone, not lawn. A **harbour ferry dock** (`ferryDock`): a pier from the lake shore nearest the
  window, its deck from the quay 60 m out over the water, railed, with a 10 × 20 m berth platform at its end, as boxes
  the page draws and the worker walls (in the plan with the rooms); the shore wall is opened for it
  (`regionPhysics(pack, layout, openings)`); `ferryBerth()` gives where a vessel would come alongside (the vessel is
  another change's). A **STOL strip** (`stolStrip`): 300 × 24 m of asphalt on the open land nearest the window, off
  the window and clear of every building, road, water polygon and plaza by 2 m, with threshold bars and a centreline
  at `SURFACE.marking`; the planes keep the racetrack at 400 m and do not land (landing is not built). No
  subterranean line: a track has one height. `region/clip.ts` gains `isRect`, `region/streets.ts` now holds
  `LANE_WIDTH`, `SIDEWALK` and `roadWidth` (re-exported by `regionWorld.ts`), so the worker can read them. Tests:
  `transit.test.ts` (fourteen windows of three seeds: the loop's sides walkable and no larger rectangle missed, its
  columns clear of every lamp, tree, signal pole, box and the carriageway; INV-1 for every train, drone, plane and
  VTOL piece against every craft box with the city's envelopes; the racetrack inside the region and off the needles;
  the network's craft audit clean on the realm's clock, the core scheduling them from the boxes it was sent and the
  page placing every craft where the realm does; the worker refusing malformed craft boxes; the crossings counted
  against the walkable arms; the plazas built on by nothing; the pier over the water with the shore wall opened for
  it and every other wall as it was; the strip clear; the markings drawn at their height; a source pin that the page
  and the worker call the same function with the same arguments), `surfaces.test.ts` keeps the new height in order,
  and the browser smoke's `?map=lakefront` scenario checks the craft and the markings. Unverified from the cloud (no
  GPU): the loop, the craft, the crossings, the pier and the strip on screen.
- **Actuator shaping, domain randomization and workstation cells for the joint bridge**
  (`src/04_Connect_Hardware/actuatorFit.ts`, `cells.ts`; `src/07_Execute_Actions/jointRealm.ts`, `articulated.ts`).
  A step response can now be fitted as a second-order system with dead time (`fitStep2`: gain, delay, natural rate ω
  and damping ζ from the closed forms of the under-, critically and over-damped responses, seeded from the
  first-order fit and refined by a shrinking search from its four best seeds), and `pickFit` takes it over the
  first-order lag only when the error falls by a tenth or more (Occam), never when the first-order fit is already
  within 0.2 % of the response. A chosen second-order fit becomes the joint's **reference actuator**
  (`ActuatorShaping`, `gainsFor2`, `stepShaping`): in `filter` mode the delayed setpoint drives a spring and damper
  with a speed cap, ω clamped to 60 rad/s, stepped semi-implicitly in four sub-steps so it stays bounded at 60 Hz for
  any damping, and the servo tracks it; the first-order filter is unchanged for a joint without one. **Domain
  randomization** (`randomizeDomain(seed, manifest)`, `DOMAIN`): from the rules' PRNG alone, every link's mass within
  ±20 % and its inertia within ±30 % at the same mass (a new optional `inertiaScale` on a link, judged within 0.1 to
  10, which the realm applies to the shape's own tensor: `shapeInertia`, whose closed forms match what Rapier derives),
  a friction per movable joint relative to its own caps (Coulomb up to 5 % of the effort cap, stiction one to two
  times that, viscous costing at most 10 % of the effort at the speed cap) and a jittered shaping per joint. The
  realm applies **joint friction** about each joint after the servo, through the servo's own impulse pair
  (`jointTorque`): stiction holds a still joint while the servo asks less than it, Coulomb and viscous friction never
  take more than the speed the joint has by the realm's measure and never exceed the effort cap. `robotMode` carries
  an optional `shaping` and `friction` per movable joint, every number judged in the worker before any of it is kept
  (a bad one is a counted rejection; the old command shape is unchanged). The console gains `robot fit <id> <joint>`
  (both fits, the choice, applied), `robot shape <id> [<seed>|off]` (the body re-spawned where it stood from the
  seed's domain, disarmed; the plain body back; or the domain's table) and `robot cell [<kind> <station>]`. **Cells**
  (`cells.ts`): a six-joint arm, a two-axis gantry with a wrist, a vibration table, a gait belt and a console with no
  robot, mapped from the workplace kind ids by string (`console` for an unknown kind); `robot cell` lists every
  station of every room with its cell (a new read-only `roomStations()` on the terminal bridge) and `robot cell
  <kind> <station>` spawns that cell's robot at the station, facing its yaw. `toUrdf` writes any manifest back out as
  URDF that `urdf.ts` reads to an equal manifest. Tests: `actuatorFit.test.ts` (five plants across the damping cases
  fitted back, ω within 3 % and ζ within 5 % where under- or critically damped, with noise, Occam on first-order
  plants, the stepper against the closed form and bounded at its clamp, stiction, Coulomb, the speed cap, the domain's
  spreads and determinism), `cells.test.ts` (every cell built through the one judge, the map, the URDF round trip of
  every cell and the demo arm), `jointRealm.test.ts` (the new mode fields judged and nothing kept from a bad command;
  a joint following an under-damped reference within 0.05 rad, overshooting as it does, with its own delay; stiction
  holding a joint under twice the servo's demand and letting go at half; Coulomb friction at the whole cap stopping a
  moving joint without turning it round beyond the solver's own correction), `articulated.test.ts` (the closed-form
  inertia against Rapier's, an inertia scale at the same mass), `jointState.test.ts` (`inertiaScale`),
  `robotLink.test.ts` (a fit against a second-order realm sends that joint a shaping of its ω and ζ, against a
  first-order realm none; a shaped body re-spawned in place with the friction and shaping; a cell at its station) and
  `commands.test.ts`. Unverified: nothing here has met a physical robot or a real actuator; the cells have not been
  seen on screen (no GPU in the cloud), and a cell's robot shares its station with the crowd's worker (robots never
  touch people).
- **The ten Monk skin tones, vitiligo, freckles and body builds, on a look genome of sixteen words.** The character
  customizer's look (`src/03_Spawn_Agents/look.ts`) grows from four packed words to a genome of sixteen
  (`LOOK_WORDS`): words 0 to 3 are the look, figure, face and wardrobe words exactly as they were, word 4 is a new
  skin word, and words 5 to 15 are spare (zero, and refused otherwise). Every field of the later words is 0 for "as
  before", so every stored look (records v1 to v4), every look code (28, 21, 15 and 8 symbols) and every roster look
  reads back as the same look, and a look without the new fields keeps its exact code. The skin slot holds the eight
  older tones and then the ten tones of the Monk Skin Tone Scale (`mst-01` to `mst-10`; Dr. Ellis Monk, published by
  Google under CC BY 4.0, credited in `NOTICE.md`); the street's hash now draws everyone from the Monk tones evenly,
  so the two deepest tones, which no pedestrian wore before, are as common as the lightest. **Vitiligo** (six
  patterns: hands, face, hands and face, scattered, widespread, one side) and **freckles** (light, medium, dense) are
  painted by the crowd's fragment stage from the rest position (two octaves of value noise for the patches, one dot at
  most per 1.6 cm cell for the freckles, thickest over the cheeks and nose, never on a paled patch), each under its own
  branch so a person without them pays nothing; two pedestrians in a hundred have vitiligo and about one in six
  freckles. A **Build** row (slight, lean, athletic, muscular, broad, stocky, soft, full) sets the mass, muscle,
  shoulder and hip sliders together, on the card and as `look build <name>` at the console. `crowd.figure` becomes
  four quads a person (64 bytes: the figure, face and wardrobe words with the rig slot word, then genome words 4 to
  15), the vertex stage still binds seven storage buffers, and the skin word reaches the fragment as one flat integer
  varying (`@interpolate(flat)`, not three's `flat, either`). A look code with a skin word grows a tail of eight
  symbols with its own check, and its head's check then covers every word, so the head alone is refused instead of
  read in an older tone. The stored record is v5. Pinned by `look.test.ts` (the genome's layout and round trip,
  the hashed crowd's odds and the shader's links, the codes with and without a tail, the builds) and
  `lookWiring.test.ts` (the buffer, the varying, the engine's record and the v4 record read as it is).

- **Five shops you can walk into, browse and buy from.** Five ground floors of the procedural city are storefronts
  (`src/01_Initialize_World/storefronts.ts`): Verrin & Vale Tailors, Aethelgard Ink Studio, Bio-Frame Prosthetics
  Atelier, Escapement Row Horology and Lintel & Lumen Design House, each on a lot of its own quarter, picked from the
  seed among the lots no workplace has. Each lot's podium is hollowed into a glass room with a counter, a mirror and
  its trade's fixtures, and the ceiling slab keeps the building's finish; the minimap draws the shops in teal. On foot
  inside one, E (unless a car is in reach), B, the pad's south button or the HUD's Browse chip opens the shop's card
  (`src/07_Execute_Actions/StoreCard.tsx`): the avatar steps onto a fitting spot kept clear of every fixture and the
  camera circles the body, so the outfit shows; every line has its level and price, Try on, Buy (worn at once) and
  Wear. Purchases go through one shopkeeper (`shopkeeper.ts`) over the progression engine's keeper (`progress.ts`
  `pageProgress`, adapted by `progressionPurse`): the card shows its level and civic credits, and its purchase gate
  takes the price and sets the line's unlock bit in the same saved record (worn lines at look 512 and up, furniture
  from 0, homes 0 to 6). A new operator starts at level 1 with 150 credits, enough for a first-floor line such as the
  tie, and earns more by the city's work. On sale now: the tailor's overcoats, trims, scarves and tie,
  the atelier's smart eyewear and the watch shop's briefcase; tattoos, limbs, watches and the other lines that need
  wardrobe slots not built yet are listed as on order, the design house's furniture stays on order until furnishing
  opens, and its seven property deeds are on sale (see the homes entry below). Three of the plan's shop names and two home names were changed after a trademark and place-name
  search (`docs/ip-audit.md` §7). Pinned by `storefronts.test.ts` (one shop per kind on its quarter for 64 seeds,
  never on a workplace lot, the podium gone, every fixture inside the walls, the walk-in and the camera's circle
  clear, the real Rapier avatar walking from the sidewalk to the fitting spot), `storeCatalog.test.ts` (ids, the
  deeds' levels and prices, every worn line on sale wearable by every preset body, the spaces, level cap and verdicts equal
  to the progression engine's, the shopkeeper over a real keeper bought once and kept across a reload, and over a
  stand-in that refuses) and `storeWiring.test.ts`.
- **The five shops in Lakefront Metro too.** A generated region's street window gets the same five storefronts
  (`src/01_Initialize_World/region/shops.ts`), on the lots nearest the visitor's start once its workplaces have taken
  theirs, from the same candidates as the workplaces (`region/workplaces.ts` `lotCandidates`, shared now): a doorway on
  a two-way street with a sidewalk the start can walk to, never the landmark's lot or a lot under water.
  `regionWorld.ts` `hollowLots` hollows a shop's lot as it hollows a room's (the slab in the podium's height and
  finish, a tower carried on it, the floor and forecourt paved), the worker takes the lots in `SimInit.shops` and
  refuses malformed ones, each with its reason, the region's minimap draws the shops, and each shop's card names the
  streets it stands on (the city's arcades are the city's districts). Pinned by
  `region/shops.test.ts` (two seeds, every zone: five shops, never a workplace's lot, the nearest lots first, the
  hollowing and the workplaces unchanged by it), `regionPhysics.test.ts` (the worker's refusals) and
  `storeWiring.test.ts`.
- **Seven homes you can buy and walk into, in the city and in Lakefront Metro.** The design house's seven deeds are
  on sale, and each stands for a home (`src/01_Initialize_World/properties.ts`): a ground-floor glass room built from
  the shop's recipe on a lot no workplace or shop has, picked from the seed with dice of its own (the Micro-Loft beside
  an elevated-loop station, the Brownstone on the heritage seam, the Pierside Timber Loft, the Glass Villa and the
  Estate on the lakefront row facing the lake, the Penthouse and the Sky-Mansion at the foot of two headquarters
  towers, sold for now as the residences at the towers' feet). A smaller home is a shallower room, with a solid block
  behind it on the shared 32 × 32 floor plan (`src/02_Define_The_Rules/homeGrid.ts`), and two concrete planters in the
  doorway let a person through and no car. A generated region's street window gets up to seven homes too
  (`region/homes.ts`), after its workplaces and shops, the grander homes on the better-built lots, hollowed by
  `regionWorld.ts` `hollowLots`. On foot inside a home the HUD's chip reads "For sale" with the deed's level and price,
  or "Your home"; E (unless a car is in reach), B or the chip opens a doorstep card
  (`src/07_Execute_Actions/HomeCard.tsx`) that sells the deed through the one shopkeeper (Claim (free) for the loft) or
  says Yours, and holds the avatar still while it is open (the engine drops every queued action after the poll and
  zeroes the walk; `Input.drain`). The design house's deed rows say where each home stands and offer Visit, or Go home
  once owned, which puts the avatar on the sidewalk in front of the doorway, and is refused in a network room. The
  minimaps draw the homes in violet, the owned ones in gold. Furniture stays on order until furnishing opens. Pinned by
  `homeGrid.test.ts`, `properties.test.ts` (seven distinct free lots by the rules for 64 seeds; the shell, the fill
  block and planters, and the pads and tracks unchanged for 16; either car's collider cast through the real Rapier
  world at a doorway and stopped by the planters on seed 1337, and a real Rapier avatar walking in on 4 seeds), `region/homes.test.ts` (two seeds, every zone), `storeCatalog.test.ts` (deeds on sale, a new
  operator's progression keeper claims the loft and is told the Brownstone's level, a level 3 keeper buys it),
  `homeCard.test.ts`, `input.test.ts` (the drain) and `homeWiring.test.ts` (also: the poll after a card closes is
  dropped too, so the pad press that closed it cannot reopen it; no card under the console or in a headset; while a
  city action waits, only its card reads the pad; in split screen only player 1's pads reach it).
- **Furnishing a home you own: nine furniture lines, free floors and walls, and pieces you walk round.** The design
  house's nine furniture lines go on sale through the same purchase gate as the deeds (`storeCatalog.ts` `OPEN_KINDS`
  adds furniture; a line is bought once and serves every home you own). Inside a home you own, B, E or the HUD's chip,
  which now reads "Furnish" and the home's name, opens the doorstep card as the furnishing view
  (`src/07_Execute_Actions/HomeCard.tsx`, its visit in `furnishVisit.ts`); in a network room it shows the deed with
  the engine's reason instead, and walking out of the home or putting on a headset closes it. The view has three tabs:
  the furniture strip (an owned line says how many stand here out of its cap, any other says its price and offers
  Order through the shopkeeper, or the gate's reason, and the pieces the record keeps that are not placed here are
  listed with Clear), three floors and six walls, all free. Under them is the home's 32 × 32 floor plan, drawn on a
  canvas (the back at the top, the doorway under an arrow, only the home's own rows, so a smaller home is a shorter
  plan, the apron hatched, each piece in its finish's colour with its initial, a workstation's seat dotted, the people
  in the home as dots, and the cursor with the piece in hand in green where it fits and red where it does not, the
  reason in words under it), while the room shows the same draft as a ghost from a camera under the ceiling. Place,
  Rotate, Remove, Undo (20 steps), View and Done each have a key, a pad button and a 48 px button; placing on a piece
  picks it up, and closing the card or taking another line puts a picked-up piece back at its place in the saved order
  (so a stored piece that fits only while it is out stays stored). The card's keys are taken in the capture phase,
  never H or `, and Enter and Space stay Place after a mouse click on one of its buttons (how a button got the focus
  is decided as the focus moves, as `input.ts` does, since Chromium already counts the key as keyboard use inside its
  keydown); it reads the pad in its own frame loop through `padEdges`, so a button held as it opens counts only from
  its next press, with the left stick past 0.5 moving the cursor (again after 300 ms, then every 120 ms; near a
  diagonal the direction changes only when the other axis leads by 0.15, so the stick's noise never moves it every
  frame) and the right stick turning the view while the engine holds the head's yaw and pitch where they were; a
  pointer on the room's canvas reaches a cell through `pickCell`, the right button removes the piece pressed (nothing
  when the press is on no cell) and the wheel turns. Every committed edit goes to App as the whole record, which saves
  it in this browser (`src/05_Observe_Environment/homeStore.ts`, `civic-simulation:home:v1`) and hands it to the
  engine with the deeds and lines the shopkeeper says are owned, at boot and on every change of what is owned. The
  rules (`src/02_Define_The_Rules/homeLayout.ts` `canPlace` and `fitLayout`) keep the apron free, never cut off part
  of a room or a workstation's seat, and keep a saved piece that no longer fits or is no longer owned without placing
  it. The world draws every home's finishes and pieces in one HomeFurniture mesh (`homeView.ts`, `world.ts`; two new
  styles, planted and lit), a home on sale shows a show home, and an owned home starts empty. The city's ground is
  drawn in 128 m cells, as a region's is: as two triangles 3.2 km by 2 km, its depth on the software adapter came out
  centimetres high in many views and the street showed through a home's floor finish 3 to 15 mm over it. The physics
  realm takes each home's pieces as one collider each (the `'home'` command): one put down over someone stays off
  until they step off it, and a network room takes them out of the world, while the room keeps every home's floor and
  walls. A deed row at the design house whose price would leave less than the cheapest furniture on sale says so, and
  an owned furniture line says "Place it at home (B)". Pinned by `homeLayout.test.ts` (the shapes, the finishes, each
  verdict, the wall rule for every turn, 2,000 seeded runs keeping the apron free, every seat reachable and every
  removal allowed, every show home fitting, no two boxes sharing a face), `homeStore.test.ts` (the round trip, the
  size limit, bad records, homes and pieces refused one at a time, a save checked before it is written),
  `homeView.test.ts` (pieces only for owned deeds and lines, the show homes, finishes only in a room, within the mesh,
  the solids, the draft camera inside the room), `properties.test.ts` (the home frames and the box checks),
  `physics.test.ts`, `simCore.test.ts` (the `'home'` command refused in a room and when malformed, a set stopping a
  walking avatar, off over someone until they step off, a room taking the sets out, parity with the room's world),
  `regionPhysics.test.ts`, `recoveryWiring.test.ts` (`padEdges` on its down edge only, the first poll only learning
  what is held, `padStep` unchanged), `city.test.ts`, `storeCatalog.test.ts` (furniture on sale through the same gate,
  a level 2 keeper buying the bookcase and the sofa, the cheapest line on sale), `intent.test.ts` (the label),
  `homeCard.test.ts` (the furnishing view's verdict words and keys, never H, `, Esc or B, its pad by edges and its
  sticks, every edit handed to App as a whole record, Undo of 20, the draft taken away on close, the pointer handlers,
  every button 48 px, the store card's warning and hint, and App's record, save and engine calls),
  `furnishVisit.test.ts` (a piece picked up put back at its place on closing or taking another line, past a stored
  piece that wants its cells and in a full home; a right press on no cell removing nothing; the stick's timing, steady
  and with noise on a diagonal; how a button got the focus) and `homeWiring.test.ts` (the HomeFurniture mesh, the
  engine's refusals and its draft camera, the solids sent only when they change and never in a room, the chip's
  "Furnish" and App's furnishing request). The browser smoke test has a `furnish` run (claim the loft, buy a bookcase
  and a sofa, place both by keyboard, Enter after a real mouse click on View still the card's, Done, reload: the
  layout kept and two more colliders), which passed with the `walkhome`, `homes`, `desktop` and `lakefront` runs on
  the software adapter (97 checks). The page grew by about 55 KB.
- **One command for every platform's build: `npm run build:matrix`.** `tools/build/matrix.mjs` (plain Node, programs
  with argument vectors, never a shell, so cmd.exe and sh run the same thing) builds the page once and then each
  target a machine can build: the Tauri 2 shell for Windows x64 (`windows-x64`: NSIS installer, .msi and bare .exe)
  and Windows arm64 (`windows-arm64`, cross-compiled on Windows x64), Linux x64 and arm64 (`linux-x64`, `linux-arm64`:
  .deb, .rpm and .AppImage), macOS (`macos-universal`: one universal .app, zipped, and .dmg, unsigned), Android
  (`android-apk`: arm64-v8a, signed with the debug key unless `CRIMSON_ANDROID_KEYSTORE` names one) and iOS
  (`ios-ipa`: built with code signing off, so unsigned), and Crimson Noir OS's UEFI application for x86-64
  (`uefi-x64`, with the .img and .iso media where the media tools are installed) and aarch64 (`uefi-arm64`, the entry
  after next). `--list`, `--targets
  <ids>|all|host`, `--dry-run`, `--out`, `--skip-page`; a target named by hand that the machine cannot build fails
  the run, under `all` it is skipped with a note. `.github/workflows/build-matrix.yml` runs the same command on
  GitHub's runners, one job per target (Windows, Linux x64, Linux arm64, macOS twice, Linux with the Android SDK), lays
  the nine targets out in the run's summary, and on a v* tag uploads the files to the tag's release after
  build-release.yml has created it; build-release.yml dispatches it for a tag it makes itself, as it does
  windows-app.yml. Not made: anything signed or notarized (no Apple or Windows signing account). Tried in Node (the
  dry run and the table's tests); the workflow's first runs are the pull request's own, and no file it makes has been
  opened on a Mac, a phone or a Windows on Arm machine.
  The workflow's first run on this change's own pull request built all seven: Windows arm64, Linux x64, Linux arm64,
  macOS universal, the Android .apk, the iOS .ipa and the UEFI application with its media (the Android and iOS jobs
  needed the Tauri CLI driven as Tauri expects: the mobile projects generated through npm, so Gradle and Xcode can
  call it back, and the .ipa from `tauri ios build --no-sign`). None of the files has been opened on a device yet
  except the Windows app.
- **The .msi and the .rpm, with the version's numbers as the installers' own.** WiX takes no pre-release tag and rpm
  no hyphen in a version, and the version then was `1.0.0-stable-beta` (this entry's numbers are that version's).
  The Windows targets now also make an .msi, with
  WiX's own version set to the numbers (`bundle.windows.wix.version`: 1.0.0), and windows-app.yml packages one from
  the same binary with `tauri bundle` on every change (artifact `windows-msi-<version>`, and onto a tag's release).
  The Linux targets make an .rpm with `tauri bundle` from the binary the build made: Version 1.0.0, Release
  0.stable.beta (the final 1.0.0-1 sorts after it). Nothing is compiled with the shorter version, so the app inside
  every installer says 1.0.0-stable-beta (`installerVersion`, `rpmRelease` in tools/build/matrix.mjs, pinned by
  tests). The pull request's runners built all four: the x64 .msi in windows-app.yml, the arm64 .msi (WiX target
  arm64, 8.3 MiB), and `Crimson Noir Agent City-1.0.0-0.stable.beta.x86_64.rpm` (8.2 MiB) and `.aarch64.rpm`. Not
  installed on a machine yet.
- **Crimson Noir OS boots on aarch64 (`uefi-arm64`).** The boot crate's machine layer is split by architecture
  (`crimson_noir_os/boot/src/arch.rs`): `arch/x86_64.rs` is the old one, and `arch/aarch64.rs` drives an Arm machine
  after ExitBootServices: the serial line is the UART the firmware's ACPI SPCR table names (a PL011 or an SBSA generic
  UART; no table, no log), the clock the generic timer's virtual count, and the image installs its own exception
  vectors (VBAR_EL1, or VBAR_EL2 where the firmware runs at EL2), so every exception lands on the fault screen with its
  class, syndrome, fault address and return address. An Arm machine has no PS/2 controller and the image has no USB
  stack, so the keyboard is the serial console (a terminal's bytes, arrows and Page Up/Down). Everything above that
  layer is shared, and the compute self-test reaches the x86-64 image's fingerprint (0x83765bab). `build-image.sh`
  takes the target (`BOOTAA64.EFI` on the ESP; the media's identity names the architecture, the x86-64 media's is
  unchanged), `boot_test.py --arch aarch64` boots QEMU's Arm `virt` machine with edk2 (AAVMF), a ramfb screen and the
  serial line on a socket it types into, and build-matrix.yml's two UEFI jobs bake their media twice, compare the
  bytes, and boot the disk image through the tutorial and the terminal to power-off and the ISO to the self-test. On
  a tag the x86-64 media stay build-release.yml's (the build matrix no longer uploads its copies over them). Checked in
  QEMU here and on the pull request's runners: the aarch64 disk image through the whole boot test (`SELFTEST PASS`
  after 8 s, the tutorial passed after 74 s, `golden` matched, powered off), the ISO from a SCSI CD to the self-test,
  a second clean bake byte for byte, and the x86-64 image through the same tests after the split; here also a forced
  data abort and a BRK on the fault screen. Not booted on Arm hardware.
- **Hardware classes, lanes per class and the `hardware` command.** The engine now decides once at boot which of
  three machines it is on (`src/05_Observe_Environment/governor.ts` `classifyHardware`): a phone (any phone, tablet
  or lite profile), a workstation (a Peak candidate whose WebGPU adapter binds at least 512 MiB in one storage buffer
  and makes a 1 GiB buffer: `readAdapterLimits`, read from the adapter in `world.ts`, since the page's device is made
  with the defaults), or a desktop (everything else; the adapter's limits are a veto, never a promotion, `?peak=1`
  skips it). The class sets how many pedestrians the realm simulates unless `?crowd` says (`defaultLanes`: 32,768 on
  a workstation, the 14,000, 8,000, 5,000 and 2,500 of before elsewhere, never over what the adapter binds or the
  realm's 60,000), rides on the governor's state (`quality.hardware`, the namespace's `Quality/Governor/hardware`)
  and changes no tier rule. The governor's rings are walked by a mask (every ring a power of two, pinned by a test),
  and it reports the percentiles of its own window (`Governor.percentiles`: p50, p95, p99, allocation-free). The HUD
  clock keeps 256 frames and adds p99 (`output.p99Ms`, the namespace's `Frame/Page/p99Ms`, the `stats` and `sim`
  frame rows). The console's `hardware` prints the class, the profile and range, the adapter and its limits, the
  lanes, the window's percentiles and the machine as the browser reports it; MANUAL.md, Autoscaling, has the rules.
  Tried in Node (the governor, console and namespace suites) and in headless Chromium on the software adapter (the
  browser smoke's `desktop` and `lite` scenarios see a desktop and a phone); no workstation was seen on real
  hardware, and the plan's 131,072 lanes are not raised here (the crowd's grid, readback and draw would need
  resizing and measuring on a real big GPU).
- **The sun's shadows reach farther, in two cascades, with a softer, tier-set penumbra.** The one directional light
  with a fixed shadow box of ±80 m around the player (±160 m on Peak, on an 8192² map of half a gigabyte) is replaced
  by three r186's cascaded sun light (`src/01_Initialize_World/sunShadow.ts`, three/addons `SunLight`): a near cascade
  fitted to the first stretch of the view with fine texels (about 32 m on Medium, 42 m on High, 62 m on Ultra and
  Peak), a far one to the rest out to the tier's distance (the governor's new `shadowDistance`: 120 m on Medium, 160 m
  on High, 240 m on Ultra and Peak), fading out over its last tenth instead of ending in a line, the two drawn side by
  side in one atlas (1024 texels a cascade on Medium, 2048 on High, 4096 on Ultra and Peak, so Peak's shadows take a
  quarter gigabyte instead of a half) and fitted and snapped to whole texels by three every shadow pass; in split
  screen each viewport's shadows are fitted to its own head. Two things three leaves to the page are done in
  `CitySunShadow`: casters are drawn from at least 320 m toward the sun whichever way the player faces (three alone
  drew them from as little as one shadow distance sunward, so a tower's long low-sun shadow came and went as the head
  turned), and every cascade spans at least 700 m of depth, so the depth bias means the 21 cm it did over the old box.
  The filter is three's own PCF (a Vogel disk of hardware depth comparisons rotated per pixel) with the tap count read
  from a uniform (`shadowTaps`: 5 on Medium, 8, 12, 16 on Peak; the taps are written out with every one past five behind
  an `if` on it, no loop) and the disk's radius a tier knob too (`shadowRadius`, round on the atlas), so the shadows
  soften up the tiers without a recompile. Peak keeps Ultra's cascades and reach (a farther reach would stretch the
  near cascade and coarsen the shadows nearest the eye) and adds taps and a wider penumbra. Parking (shadows off below
  Medium) works as before, on the same shadow object. Sloane's Peak question no longer says Peak takes half a gigabyte
  more. Pinned by `sunShadow.test.ts` (the light, its node class registered with the renderer once, the filter
  installed before the first build, two cascades in one atlas, casters from 320 m sunward at every heading, tier and
  sun height over at least 700 m without moving three's fit across the light, the taps' bounds), `shadowShaders.test.ts`
  (every material still builds in both passes within the binding budget; the lit fragment's shadow is sixteen written-out
  hardware comparisons a cascade, eleven behind an `if` on one uniform, no loop, and its WGSL is byte-identical for
  Medium's and Peak's taps, distance and map; the shadow pass, built for a real caster, compares nothing) and the
  governor, Peak and browser-smoke pins (Peak's atlas is 8192 wide with a three-texel penumbra, Ultra's 2.5, both 240 m;
  the lakefront's Medium atlas 2048 × 1024 and 120 m). three's own `CSMShadowNode` was not used: it clones the light's
  shadow once at the first compile, so nothing written to the sun's shadow afterwards (the tier's map size, the
  parking) reaches its cascades. Unverified: how it looks on a real GPU (software-WebGPU pictures only, which at the
  photographed spots look like the old ones), and the cost of the second shadow pass on an integrated GPU at Medium (the
  governor measures and steps down as ever).
- **4x multisampled anti-aliasing for the scene, decided at boot.** FXAA was the only anti-aliasing, and it cannot
  bring back a lamp pole or a mast arm thinner than a pixel. Now the post chain's scene pass can draw 4 samples a pixel
  (three r186's `pass(scene, camera, { samples: 4 })`; colour and, under the cinema camera, the velocity buffer resolved
  as the pass ends, the multisampled colour never stored; the sun shafts read the first sample of the multisampled
  depth), with FXAA and the ghost view's composite after it as before. Who gets it: `governor.ts msaaCandidate`, by
  itself only on a Peak candidate's hardware that the profile starts on Ultra (a high-end discrete card the browser
  identifies as one: stock Chromium names no AMD card, so an AMD card there starts on High and needs `?msaa=1`) at no
  more than 2560 × 1440 drawn pixels (`?scale` counted, squared); `?msaa=1` asks for it on any desktop, `?msaa=0`
  refuses it, and a phone or a lite profile never takes it. The sample count is in the key of every scene pipeline
  three builds, so it is not a tier knob: the boot decides it once, there is still one post chain, and no tier change
  recompiles. Split screen, which has no post chain, multisamples the renderer's own frame instead under the same rule
  (`?post=0` included; split screen refuses a headset, so the headset's targets stay at one sample); the renderer keeps
  that for its life, so split screen keeps it at every tier, and it has no one-sample fallback. The boot's first frame
  now draws the direct path and the post chain in a validation scope each: a refused direct path fails the boot as
  before, and only a refused 4x chain is released and built again at one sample, then drawn again in its own scope,
  with the boot's own failure text kept. `Engine.sceneSamples` says what the boot chose; `tools/browser/shot.mjs` logs
  the samples of the path that drew each picture. On the Lakefront map the street ribbons (carriageways and sidewalks)
  are now cut into 32 m pieces instead of 128 m (`regionWorld.ts RIBBON_PIECE`): multisampled, the software adapter drew
  a pale line of junction pavement across the road at junctions about 50 m off, because the pavement lies 5 mm under
  the asphalt and the depth taken off the pixel centre across a 128 m piece lost those 5 mm; at 32 m (and at 16 m) the
  line is gone, for about three times the streets' vertices (some 21,000 more on the metropolis's street window;
  `surfaces.test.ts` pins the pieces). Pinned by `governorMsaa.test.ts` (who is a candidate, ?msaa, the
  screen cap with ?scale squared, an unnamed AMD card, no tier carries a knob), `postfxAa.test.ts` (the scene pass at 4
  from its construction, colour not stored and depth stored, the ghost pass at one sample and after FXAA, the
  renderer's samples never reaching the scene pass, release() freeing the targets, 1, 2 and 8 refused),
  `aaWiring.test.ts` (the host's ?msaa, split screen's renderer samples, the boot decision, the two scopes and the 1x
  fallback, no sample count set by a tier) and the browser smoke on the software adapter (a desktop at one sample;
  `?msaa=1` at Ultra under the cinema camera with every two-target pipeline at 4x through Low, Peak and Ultra, no
  pipeline compiled by those tier changes, and ghost view and rain mode validating; the faked RTX 5090 multisampling by
  itself; split screen at 4x on the renderer; the lite phone, and the phone with `?lite=0&msaa=1`, at one sample).
  Limits: the plain resolve averages linear light before the film curve, so bright edges stay hard and a thin dark pole
  against a bright day sky keeps only part of its contrast; shader-drawn edges (road markings, rain mode) are not
  multisampled; the cost is not shed tier by tier (with one player only Minimal, without ghost view, has none); Lite,
  the headset, and Minimal and `?post=0` with one player still have no anti-aliasing (a phone off the lite profile
  keeps FXAA at Low and Medium). Unverified: how it looks and what it costs on a real GPU (software-WebGPU pictures
  only).
- **Ambient occlusion at Ultra and Peak.** The post chain now holds three r186's screen-space ambient occlusion
  (`SSAONode`, wrapped as `postfx.ts GatedSSAO`): from the scene pass's own depth at half resolution, with each
  pixel's normal rebuilt from that depth (`getNormalFromDepth`), a rotated disk of taps within 1.5 m (intensity 2: at
  three's default of 1 the software adapter's pictures barely changed), then a depth-aware blur across and down; the
  result multiplies the HDR colour after the shutter, bloom is taken from the light before it, and the sun shafts are
  added after it, never occluded. It fades out on bright pixels (HDR luminance 1.5 to 4: lamps, windows and signals
  keep their light), from 60 to 300 m into the haze and, under the cinema camera, where the shutter smears the frame
  more than 2 to 8 px (it is drawn from the unsmeared depth); rain mode and an operator strength of 0 turn it off. The
  tier knob is `aoTaps` (Ultra 12, Peak 16, 0 below and on Lite), a uniform loop bound: a tier change writes the taps,
  a strength uniform and a JS switch, and `GatedSSAO.updateBefore` skips the three passes while off (a node's
  updateBefore runs every frame once built, so a strength of 0 alone would still render them). Its first frame always
  draws, so the boot's validated draw compiles both of its pipelines. Who builds it: `governor.ts aoCandidate`, every
  desktop-class profile unless `?ao=0`, never a phone or a lite profile; split screen and `?post=0` have no post
  chain. The scene pass gets no attachment and no context node, so no scene pipeline changes, at one sample or four:
  every read of the depth is a load without a sampler (at 4x three declares a multisampled depth texture and loads its
  first sample, as the sun shafts do; at one, its nearest filtering makes it unfilterable). GTAO (`GTAONode`) was
  rejected: it gathers depth with `textureGather`, which a multisampled depth texture refuses, so every 4x boot would
  fall back to one sample, and its tap count is compiled in. Screen-space reflections were not adopted: they need new
  scene-pass attachments chosen at boot and written on every tier that runs post, for surfaces this city barely has
  (the lake's water has no metalness, the roads are dry). Material-level occlusion (`builtinAOContext`) would need a
  second full prepass of the city and the crowd. The operator key `shaders.ao.strength` (0 to 1) scales it;
  `tools/browser/shot.mjs` logs its state, and the browser smoke counts its two pipelines (tagged by their one R8
  target) and their draws: built and skipped below Ultra, drawn every frame at Ultra (12 taps) and Peak (16), at 4x
  too, with nothing compiled after boot, none drawn at Low or in rain mode, and never built on split screen, Lite or a
  phone off the lite profile. Pinned by `governorAo.test.ts` (who builds it, ?ao), `governor.test.ts` (the knob per
  tier, never decreasing going up, only with post, the applier writing it and a post cap writing 0),
  `postfxAo.test.ts` (on the scene pass's own depth with rebuilt normals, the scene pass's targets unchanged at one
  sample and four, built applying nothing with one tap, the first frame drawn and later frames only while on,
  release() freeing its two targets) and `aoWiring.test.ts` (the host's ?ao, the build decided after the post cap and
  kept through the 1x rebuild, the frame's writes and rain mode, no tier touching its resolution, blur or the scene
  pass's targets, no GTAO, SSR or material occlusion in the chain). Limits: it darkens a pixel's finished light,
  direct sun and lamps included, not only the indirect light (masked on bright pixels); it sees only what is on
  screen; its normals carry no bump detail; without temporal accumulation the half-resolution result can crawl on thin
  geometry; at 4x it follows the first sample's coverage while the colour is the resolved average (up to a pixel at
  silhouettes); the network ghosts occlude like solid things; its two targets (about 1 MB at 1080p) stay allocated on
  every tier once built; three's SSAONode leaves out the sky only under a conventional depth buffer (depth 1), and
  this city's is reversed (the sky is 0), so the sky's pixels run the taps too (they come out unoccluded: every tap
  lands on the far plane) and the pass costs the same under open sky as facing a wall. Unverified: how it looks and
  what it costs on a real GPU (software-WebGPU pictures only).
- **The operator's progression.** The operator now has a level (1 to 20, 1,000 XP each, the rest rolling over), six
  attribute modifiers, eight skills of the city with proficiency ranks, civic credits, hero points, resolve and three
  actions and a reaction per six-second round (`src/02_Define_The_Rules/progression.ts`, over one 128-word record,
  sealed and range-checked, kept in this browser by `src/05_Observe_Environment/progressStore.ts`). A console
  command that does something in the city earns a check in its skill: a d20 plus the skill's modifier against the
  level-based DC, eased by 2, paying a fixed table by degree and level, raised by how many different skills the
  current cycle of 24 checks has used (1x to 3.5x). A skill rests a minute between checks; after three misses in a row
  the next check rolls twice; a hero point rerolls the last check. The console's `progress` prints the status, the
  table, spends skill increases and hero points, and starts over with `reset --yes`. Credits buy through one purchase
  gate (`buy`, `canBuy`, `owns`, `spend` on `pageProgress()`), which debits the credits and sets the unlock in the
  same record and save, for the wardrobe, the properties and their furniture to use. The mechanics are offered under
  the ORC License: `NOTICE.md` now attributes Pathfinder GM Core as well (its level-based DCs and treasure table are
  used) and lists what was taken and added, and `docs/ip-audit.md` §7 records the checks. The plan's surprise-scaled
  payouts, hidden pity counter and drop tokens were not built (`docs/progression.md` says why). The cues on a success
  and the checks the city itself earns are not in this change.
- **The city earns checks, and a success is cued.** The second slice of the operator's progression. The city's own
  deeds now earn: boarding a car with the door key (piloting; a network room's correction or a script's `interact()`
  does not), someone recruited arriving however they were asked (swarm command, from the round's reaction), a spoken
  request the recruiter understood (acoustics and voice, from a new `understood` event), the clock keys, the rain key,
  the ghost key when the view really shows or goes, and the touch menu's Headset (optics and cinema), and the wardrobe
  card's first real change of a visit (architecture and commerce). The setters behind the keys and the agents' city
  knobs earn nothing, so the console's own checks are not lost to a skill's rest, and `recruit <skill>` and `recruit
  listen` at the console no longer earn (the arrival and the understood request do, once). One keeper listener in App
  cues every success, the console's or the city's: a short head-locked chime in player 1's ears (a C5 E5 G5 arpeggio,
  or a C4 C6 G6 chord for a critical success, rendered once at build, straight to the master gain with no panner or
  reverb, captioned as text alone: `[chime: Piloting, success]`; at the ear quieter than the recruitment cue from
  anyone near enough to be asked over, waiting for a cue or a ping still sounding and fading out under one that
  starts, so it never covers either); one or two 50 ms taps on a controller's rumble while no guardrail signal holds
  the motors, the screen is not split and the page is shown, the hold, the snap and the lightbar untouched; one or
  two short vibrations on a phone; and a HUD progress chip (the level, '420 of 1,000 XP', the credits, the hero
  points, the round's pips, and for four seconds what a check was and paid) with one soft ring at most once a second
  and none under the system's reduced-motion setting. A hero point's reroll that stayed a success is not cued again. `haptics [on|off]` at the console
  and `?haptics=0` switch the rumble and the vibration off. What CI shows: the chime's buffers, levels and graph
  (`audio.test.ts`), its caption (`captions.test.ts`), the tap's envelope and the guarded `vibrate` on fake
  navigators (`hal.test.ts`), the earns, the chip's words and its cache (`progress.test.ts`, `recruitment.test.ts`), the
  knob (`commands.test.ts`), and the wiring by source scan (`progressWiring.test.ts`: the tap merged after the
  guardrails, the deeds only at the keys and the boarding, one listener taken back on a halt and with the city). How the
  chime sounds, how the pad's tap and the phone's vibration feel on real devices, the chip's glow in a real browser, and
  the plan's under-16 ms budget are unverified. An action card's cost in pips is not in this change.
- **A box truck, an automated guided vehicle and a counterbalance forklift.** Three working kinds join
  `VEHICLE_KINDS` (`src/07_Execute_Actions/car.ts`), eleven in all: a cab-over box truck on the heavy class, and a
  cab-less guided vehicle and a forklift under its overhead guard on the light class, the last two drawn smaller than
  the sedan's box, with an amber beacon on the guided vehicle's sensor dome and on the forklift's guard. Each has its
  own extruded profile and glass (`fleetView.ts` `PROFILES`; the driver's eye looks out through the guided vehicle's
  sensor band and the forklift's open cab and mast), inside its class's box plus the dissolve's reach (`vehicleKinds.test.ts`), and a name the conduct test
  reads. The first eight kinds keep their indices and the heavy share of the fleet's draw is unchanged, so every slot
  keeps its chassis class; a slot's kind within its class can change. Manual: Vehicles.
- **Two harbour ferries on the lake.** A new craft kind, `ferry` (`src/06_Make_Decisions/tracks.ts` `ferryRoutes`,
  `TRACKS.ferry`; `simProtocol.ts` `TRACK_KINDS`): two 26 m ferries share one 1.8 km route on the lake, calling
  alongside the pier head for 30 s with the hull 2 m off the pier's end, then sailing at up to 6 m/s, half a lap
  apart, on the train's timetable machinery with their own acceleration and dwell. `craftView.ts` draws them
  (`ferryGeometry`, a pointed hull with the crimson stripe, cabin, wheelhouse, side lights and a mast beacon). The
  proof is the seawall, not height: `tracks.test.ts` measures the hull (`hullGap`, a rectangle, not a disc) every
  half metre against every box of four seeds (closest approach: the 2 m berth) and keeps every hull corner 2 m off
  the seawall; `trackFleet.test.ts` reads the hull's clearance off the stream for ten minutes (more than a lap) and
  the ferries on the water, on their route and clean for the audit for two hours of realm time. The Ring-0 craft
  audit gains the kind's floor (its waterline) and a shore, the pier's end (`CRAFT.shore`, 746 m), read with the
  hull at its heading (`CRAFT.halfLength`, `CRAFT.halfBeam`): a ferry whose hull reaches the land side of it halts
  the realm, and every pose of the route keeps its hull more than a metre clear (`ring0.test.ts`). Nobody boards a
  craft yet. Manual: Vehicles.
- **Kerbside bays, and the only car you may take.** One car in four of a fleet is seated, empty, in a kerbside bay
  (`src/07_Execute_Actions/parking.ts` `BAYS`, `bayNear`, `bayClear`; `carRig.ts` `planFleet` takes the city's
  boxes): the last quarter of the plan, so every earlier slot is as it was and the seed's stream is not drawn from,
  on the sidewalk's inner strip 5.2 m from the street's centreline on the right-hand side of travel, 15 m or 25 m
  along a block side (clear of the lamps and the tree), facing along the lane, and only where the lot's boxes leave a
  car's footprint clear; a region's street window has its own origin. The traffic passes a bay without queueing
  behind it or finding it with its bonnet rays, and a pedestrian walks round it. The minimap draws a bay car green
  (`MapCar.parked`). A bay car a player leaves stands where it was left; when a network room starts, when the room's
  held cars overflow, or when the room puts a driver out, it goes back to its bay (`Fleet.rebay`), so the page and
  the room expect the same car in the same place with no further state. `parking.test.ts` checks the plan, every
  bay's place and clearance, the realm's traffic flowing past the bays for 1,800 ticks (no follower stands beside a
  bay for more than 3 s), and the door on both kinds of car. Manual: Vehicles.
- **The contact policy as one rule.** Six collision layers (`src/02_Define_The_Rules/collision.ts` `LAYER`:
  terrain, structure, player, agent, vehicle, prop) and one branchless rule, `canCollide`: an actor (a player, an
  agent, a vehicle) meets the solid world (terrain, a structure) and nothing else, −1 or 0, the same either way
  round. The Rapier words that already carried the policy (each collider class's body kind, sensor flag and
  interaction groups, now listed in `COLLIDERS`) are checked against the rule pair by pair, and the sources that
  set them are pinned, so a group that drifts from the rule fails the suite. `wallContact.test.ts` drives a sedan and
  an SUV into a wall at the speed cap in real Rapier: a dead stop inside 0.15 m, upright, nothing added to or taken
  from the world, no First-Law ruling, and away again in reverse; a corner hit slides along the wall. `WALL_CONTACT`
  (restitution 0, friction 0.4) is on every chassis. There is no damage model, and the suite checks that none is
  named in any vehicle, physics or collision source. Manual: Ghost-mode collision.
- **Every street lamp near you is a real light, and every workplace has a lit ceiling.** The city's night lighting
  moves to three r186's clustered (Forward+) lighting (`src/01_Initialize_World/cityLights.ts`): the lamps' point
  lights live in a texture, a compute pass bins them once a render into a 48 × 27 × 24 grid of view-frustum cells,
  and each fragment loops over the few lights of its own cell, so the light count is a uniform and one lit shader
  serves six lamps or four hundred. Before, every point light was part of every lit material's pipeline key, so the
  page lit six lamps and no more; a region's asphalt had no painted pools either, so the lakefront metropolis's
  streets were dark under their lamps. Now the lamps nearest the player carry a real light after dark, as many as the
  tier allows (the governor's new `lampLights` knob: 32 on Minimal, 64, 128, 192, 256 on Ultra, 384 on Peak; about
  45 m around you on Minimal, 155 m on Peak at the city's lamp density), lighting the asphalt, the sidewalk, the people,
  the cars and the facades under them, warm sodium (28 cd at the head, 28 m reach: the night is drawn near the day's
  exposure, so a lamp is a fraction of the sun); the city ground's painted pools fade out inside that radius and stand
  in beyond it, as they always did. Every workplace (the city's six and a region's) gets four ceiling fixtures (18 cd,
  cool office white, always on) under a ceiling of white tile with a luminaire panel over each fixture, drawn by the
  building material. The grid is held constant (`CityLightsNode`), unlike
  three's node, which rebuilds its compute pass whenever the drawing buffer changes size and so re-keys every lit
  material: a tier step, a resize or dusk never recompiles anything, and a split-screen viewport bins its own grid
  over its own rectangle. A lite boot builds none of it (no point lights, no cluster grid: its lit shaders stay as
  short as they were) and under a headset the lamps go back to emissive heads (three's XR path is not the render the
  grid is computed for). Pinned by `cityLights.test.ts` (the nearest-lamp choice, the fixtures inside their rooms,
  the constant grid against three's rebuilding one) and `shadowShaders.test.ts` (every material still builds in both
  passes within the binding budget; the same lit fragment for 6 and 128 lit lamps and by day; the lite boot's has no
  grid). The page grows by 11 KB (three's clustered lights node and `cityLights.ts`), past the page budget main was
  at; the budget (`tools/verify/page_dist.mjs` `MAX_BYTES`) is raised here exactly as the voice pill's PR raises it
  (the same lines, so the two merge either way round). What CI shows:
  the browser job's frames on the software adapter; `tools/browser/shot.mjs` (new, below) photographed the lakefront
  and the city at night before and after. How it looks on a real GPU is unverified.
- **A screenshot tool for rendering changes.** `node tools/browser/shot.mjs --out DIR --query "map=lakefront&quality=3"
  --at "name,hour[,yaw,pitch[,x,z]]"` boots the built page once in a headless Chrome on the software WebGPU adapter
  (the way the browser smoke does, served from 127.0.0.1 with the isolation headers) and photographs it at any
  number of clock hours, head angles and places, the concierge's card skipped and the HUD hidden; it exits 1 when the
  page threw, logged a WebGPU error or a shader three could not build.

- **Accessibility: high contrast, colour-vision filters, text size, caption size.** Four settings
  (`07_Execute_Actions/access.ts`), kept between visits (`civic-simulation:access:v1`), set for one visit in the URL
  (`?contrast=`, `?vision=`, `?ui=`, `?captions=large|huge`; a change of another setting keeps only that one, so
  a URL's setting is not saved by it), read and written by the console's `access` and, the two
  most wanted on a phone, by the touch Menu's High contrast and Text size items. High contrast (`auto` by default:
  the operating system's `prefers-contrast: more`) is written onto the page's root (`data-contrast`) and flattens
  every frosted-glass card (`index.css`, keyed on the blur utility so every card holds without knowing) to white on
  black with solid borders and a thick focus ring, every light button inside one to black on white, the chosen one
  of a set (a wardrobe pill, a pressed toggle) the other way round (a colour swatch keeps its colour and takes the
  ring), and the status dots (a traffic signal's lights,
  the recording and recruiting dots) keep their colours, brightened and ringed; the colour-vision filter is one more 3×3 at the end of the post
  chain (`postfx.ts`, after the ghost composite), a daltonisation for a protan, deutan or tritan viewer (the Machado,
  Oliveira and Fernandes 2009 simulation, the lost colour shifted into the channels the viewer sees) and the identity
  otherwise, set through `Engine.setVision`, which keeps the post chain on at every tier while a filter is chosen
  (where the page turned the chain off, under the lite profile, a split screen, `?post=0` or a headset, the
  console's `access` says the filter is not drawn and why); the text size is a CSS zoom on every overlay's root (`--ui-zoom`,
  `.ui-zoom`: the HUD, Sloane, the wardrobe, the action card, the way-out and lock screens, the onboarding, the shops'
  card, the first walk's card, the touch Menu's sheet), never the canvas or the touch buttons, which are sized for thumbs (inside it, every
  length measured in the window's pixels, such as the touch buttons' edges or where the Menu's sheet opens, is divided
  by the zoom, so Sloane's card still clears the buttons at 200 %, and the Menu's sheet opens on the screen; a test
  reads every component's syntax tree for a full-screen overlay outside the zoom, or a zoom inside another); the
  caption strip has a size of its own. Checked in headless Chromium with a phone's touch layout: at 200 % the Menu's
  sheet opens on the screen at 360 × 740, 375 × 667 and 390 × 844 and in landscape, and at 150 and 175 % on a
  320 × 568 phone; there at 200 % Sloane's open card lies over the Menu button. The first walk's card (merged in from
  main) takes the zoom on a layer of its own: the room for it beside Sloane's open card is 60 rem at that zoom
  (`Concierge.tsx` `besideRoom`, 1,920 px at 200 %), and a window small at the zoom (`FirstWalk.tsx` `squeezedQuery`,
  the compact query times the zoom) puts it at the foot of the screen, where at 200 % a 1,280 × 800 or 1,536 × 864
  window gave it a strip 60 to 70 px tall under the zoomed readout (Chromium, before and after); high contrast
  flattens the ink panels (`.noir-panel`: the onboarding's and the first walk's) like the frosted ones. Verified by Node tests of the arithmetic (every filter keeps every
  grey and pulls the confused pair apart) and the settings, and by source pins over the page (`access.test.ts`,
  `accessWiring.test.ts`); how the filter and the zoom look on a real display is unverified.

- **The hands and the ears: dwell click, single-switch scanning, one-handed pad layouts, the screen reader's lines.**
  Four more settings in `access.ts` (`access dwell|scan|pad|announce`, `?dwell= ?scan= ?pad= ?announce=`). The dwell
  click (`04_Connect_Hardware/dwell.ts`) presses the control a pointer rests on for 0.6 s, its ring filling over
  that time, once per rest (a control replaced in the same spot waits for the pointer to move), never a touch, a
  real press or anything under pointer lock; single-switch scanning (`scanning.ts`) offers the page's controls one
  at a time every 1.2 s, focused and ringed, and takes the Space bar as the switch ahead of the city (on a field
  offered it takes the field; a control the browser will not focus as it is, a `role="button"` with no tabindex, is
  lent tabindex -1 for its offer so the switch's key reaches it, and given back once the focus has left it (on its
  blur, at the next offer, or when the focus lands anywhere, since a focus moved while the window is in the back fires
  no blur), never if the page wrote that tabindex itself meanwhile (a roving tabindex's "-1" too, watched with a
  MutationObserver); a field taken by the switch, focused any other way
  or typed into holds the round until 6 s pass without a key, and a space typed there stays one); the pad mapper (`gamepad.ts` `PadHand`, `Input.setHand`)
  gains a left-hand and a right-hand layout (one stick moves, and looks while its shoulder is held; that side's
  pedals and buttons; select is the run latch, which holds until the stick has walked and come home, a glance
  aside; start a ping, the stick's click the mute; on a pad without the standard mapping read by position with four
  axes or one stick (or not placed yet), whose d-pad and centre buttons are not read, the left hand keeps its stick
  and glance and opens doors with south, and the right hand reads with both hands unless the pad has four axes; a pad
  read in kernel order keeps the one-hand layouts, its d-pad being the hat on axes 6 and 7, and with six axes (no hat)
  the left hand opens doors with south and has no throttle or clock keys), and the action card, the way-out card and the lock
  screen take the same hand (`padNav.ts`: start presses for the left hand and moves on for the right; the glance
  shoulders never act there); and a live region on the HUD
  (`announcer.ts`, `customer.announce`) tells a screen reader of the district walked into once held, a vehicle
  beside you and what enters it, a seat taken or left, and every toast, oldest first, one line per 2.5 s with a
  short queue. Verified by Node tests over
  fake pages and pads (`dwell.test.ts`, `scanning.test.ts`, `announcer.test.ts`, `gamepad.test.ts`) and source pins
  (`accessWiring.test.ts`); a real head mouse, switch interface or screen reader is unverified.

- **The fallen wear their own bodies.** A pedestrian the realm promotes to a physical body (a shove, a kerb trip, a
  slip near the operator) is no longer hidden and replaced by grey capsules: the crowd's vertex stage hangs each of
  the body's fifteen bones from the rig shape it belongs to (`src/03_Spawn_Agents/humanoid.ts` `RIG_REST`,
  `rigPoint`; `crowdBody.ts` `bodyRig`), from the thirteen shape poses the realm already streams, so the suit, the
  face, the hair and the wardrobe fall with the person and stand up again, in the eye pass and the shadow pass
  alike. The rig slot rides the spare fourth figure word and the poses one uniform array (`crowd.ts` `rigPoses`),
  both written by the engine every frame; a test pins every bone's shape and standing centre to the realm's own rig
  tables. The fallen figure's row in the crowd's render copy is pinned to the rig's pelvis (`crowdCull.ts` `pin`),
  so the cull, the passage pulse and the code dissolve find the body where it lies and not where the crowd walks
  its twin, and a fallen body writes no motion of its own into the cinema camera's blur. `?rigs=capsules` brings
  the bare capsules back as a debug view; ghost view shows the rig's shapes either way. The rig is still the rig's
  one size (a 1.75 m adult), so a tall or short body's joints sit a few centimetres off its shapes while promoted.
  How it looks on a real GPU is unverified.
- **Feet that stay planted, heads that look.** Each leg of the crowd's body is solved from where its foot is
  (`src/03_Spawn_Agents/humanoid.ts` `footAt`, `legSolve`; `crowdBody.ts` `bodyFoot`, `bodyLeg`). The worker
  advances the walk phase with the distance walked, so a foot carried back linearly in the phase through its stance
  keeps its spot of ground (a test walks seven speeds, statures and headings and pins the planted ankle to a
  micrometre), rolls onto its heel at the strike and its toes at the push-off, and the pelvis drops what the planted
  leg cannot span at the ends of a stride, so the body rises and falls with the step instead of bobbing on a sine.
  Under half a metre a second the stride shrinks toward standing, so a person who stops stands with their feet
  together whatever the phase (and shuffles a little while slowing). The head and the chest turn toward the
  operator's eye when it is in front of them, within reach (whole to 2.5 m, gone by 4.5 m) and not their own
  (`gazeAt`, `bodyGaze`: one `gazeTarget` uniform the engine writes every frame, so the shadow looks where the body
  does; from a car nobody is looked at), and toward the way they go otherwise, the head leading a turn, the chest
  taking three tenths of the yaw. The card's silhouette runs the same arithmetic. The ground under the crowd is
  flat (kerbs are painted bands), so there is no height for the feet to follow. The walk and the gaze are
  hand-written arithmetic: no motion capture or animation clip. How the gait and the gaze look on a real GPU is
  unverified.
- **A layered wardrobe with dye channels.** Every look has a **layer** (the jacket, shirt sleeves or a coat), a
  **trim** (matching, or one of seven cloths on the lapels, the collar band and the cuffs) and a **scarf** (none or
  one of seven cloths). The coat is a shell of `src/03_Spawn_Agents/humanoid.ts`'s loft over the trunk, worn by
  the near and the far body, and owns the top's dye (seven coat cloths in the jacket's bits); the scarf wraps the
  neck on both bodies with a tail down the chest on the near one. The jacket's lines (the shirt's V, the lapels,
  the shirt's collar, the collar band, the cuffs) are no longer vertices: the fragment stage of `crowd.ts` cuts
  them from the rest position (`GARMENT`), so the shirt's slot leaves the loft and a trim costs the shadow pass
  nothing. The slot a band of the body paints is now a flat varying (each triangle its lower ring's), which ends
  the stripes a jacket's hem showed over the trousers. The look grows to thirty-two slots and a fourth packed word
  (`packWardrobe`), carried as the third of four words per agent in `crowd.figure`; look codes are twenty-eight
  symbols (`XXXXXXX-XXXXXXX-XXXXXXX-XXXXXXX`), and the twenty-one-, fifteen- and eight-symbol codes, the stored v3,
  v2 and v1 records and a roster's old looks are read and upgraded with the jacket, a matching trim and no scarf.
  The hashed crowd draws the layer, the trim and the scarf from the same chains (`lookFromSeed` reproduces them:
  one in five in shirt sleeves, three in twenty in a coat, one in five with a trim, three in twenty-five with a
  scarf). The card gains Layer, Trim and Scarf rows (the jacket's and the trim's hidden under shirt sleeves) and
  the console's `look` the three slots; the 14A pin gains the coat and the scarf (clothing, nothing held). Tests:
  the garment lines against the loft, the coat outside the trunk, look v4 round trips, upgrades and codes, the
  wiring and the air gap, every body material built under Node in both passes. The crowd's palettes now ride one
  uniform buffer: a buffer per palette reached thirteen in the fragment stage with the coats, the trims and the
  scarves, past the twelve WebGPU promises a stage, and no body's pipeline built; `shadowShaders.test.ts` now
  counts every material's bindings a stage against that promise. The garments' appearance on a real GPU is not yet
  confirmed: software WebGPU and CI's screenshots only.
- **A face for every pedestrian, and hair in five styles.** The head of `src/03_Spawn_Agents/humanoid.ts` is now a
  twelve-sided skull in regions (chin, jaw, cheekbones, brow line) with features lofted onto its front: two eyes
  (a white and an iris), two brows, a nose rooted on the skull, the lips, two ears; all written by hand, no imported
  face, no scanned or generated morph target. Seven face sliders of sixteen steps each (brow, jaw, chin, cheekbones,
  nose, eyes, lips) move their region alone, in the vertex stage (`crowdBody.ts` `bodyFace`, before the body
  sliders) and in the card's new face view (front and profile, the head's own rings), with step 8 exactly the base
  face. An age (eight steps) fades the skin toward its own grey and greys the hair from the middle up; an undertone
  (neutral, warm, cool, olive) tints the skin in linear light. The hair has five styles (short, long, bob, bun, bald)
  as pieces of the loft. The look grows to twenty-nine slots and a third packed word (`packFace`: the face sliders
  and the hair style), carried beside the figure word as a pair in one page-only buffer (`crowd.figure`, now two
  words per agent) because the vertex stage already binds seven of WebGPU's eight storage buffers; the look word
  takes the age and the undertone in the bits where the legacy height and build sat, and its bit 6 (long hair) is
  written from the style. The features are drawn by the near body's eye pass alone: the shadow map and the far body
  leave them out. Look codes are twenty-one symbols (`XXXXXXX-XXXXXXX-XXXXXXX`); the fifteen-symbol and eight-symbol
  codes, the stored v2 and v1 records and a roster's old looks are read and upgraded with the base face. The
  hashed crowd draws its face, age, undertone and hair style from the same chains (`lookFromSeed` reproduces them);
  the iris stays hashed. The console's `look` takes the new slots; the 14A pin gains the four hair pieces and the
  face (features, nothing held). Tests: the face arithmetic on the CPU against the shader's text, the features
  clear of the skull and between the glasses' rims, no flat triangle, the far body faceless, every body material
  built under Node in both passes, look v3 round trips, upgrades and codes, the wiring and the air gap. The face's
  appearance on a real GPU is not yet confirmed: software WebGPU and CI's screenshots only.
- **Smooth, customizable bodies for every pedestrian.** The crowd's four bodies are no longer boxes, cylinders and
  spheres pushed into each other: `src/03_Spawn_Agents/humanoid.ts` lofts one smooth person from rings over a
  skeleton of fifteen bones, every vertex tied to two of them, with the four outfits (the jacket hem, the shirt
  front, the skirt, the tie, long hair, glasses, the bag, the cup) part of the loft, in a near and a far version.
  Written by hand for this product: no imported mesh, skeleton or morph target. The vertex stage
  (`src/03_Spawn_Agents/crowdBody.ts`, WGSL built from the same numbers) now bends knees, ankles, elbows and the
  head from the walk phase, counter-twists the chest, blends each vertex's two bones, and carries the normals
  through the same arithmetic; the spring-damper tilt, the stature, the heading and the place follow as before.
  Eight body sliders join the look: height (32 steps, 1.50 m to 2.05 m), mass, muscle, shoulders, hips, leg length
  and posture (sixteen steps each) and head (eight), packed into a second page-only word per agent (`crowd.figure`,
  written by `setLook` beside `crowd.look`, never bound by the cull or any simulation pass). The wardrobe card draws
  a silhouette of the look from the front and from the side, from the body's own rings in the look's colours, and
  its sliders are sliders; the console's `look` takes the new slots (`look height 1.80`). The first-person eye stands
  at the look's own eye height. Tests: the mesh (valid, bounded, deterministic, the far body a subset), the sliders'
  arithmetic on the CPU against the shader's text, the walk, the skinning, the silhouette, every body material built
  under Node in both passes with rain mode (within the shader budget), look v2 round trips, upgrades and codes, the
  wiring and the air gap. The body's appearance and its cost on a real GPU are not yet confirmed: it has been looked
  at on a software WebGPU adapter and in CI's browser screenshots only.
- **Robots: a joint-state bridge between a robot and the physics realm.** `04_Connect_Hardware/robotLink.ts` is the
  page's robot bridge: a robot announces a manifest (`04_Connect_Hardware/jointState.ts`, the URDF's own words, read
  from a file by `urdf.ts`) and sends frames of q, q̇ and τ; the realm builds it a body (`07_Execute_Actions/
  articulated.ts`: a Rapier chain with a torque-impulse servo at every movable joint, sized from the live subtree
  inertia, because Rapier's velocity motors leave a steady load uncorrected; `jointRealm.ts` holds up to four with a
  twin filter whose time constant and delay a calibration measured, or a hold) and publishes every body's joints and
  link poses into one shared joint buffer (`jointBridge.ts`, a lock-free seqlock the page reads without a copy; a
  cloned array where SharedArrayBuffer is missing). Three doors: HAL/1 over Web Serial or Bluetooth LE (`lineLink.ts`
  and `hal.ts` gain `CAPS`, `JOINTS`, `JS`, `JA`, `ARMED`, `BEAT`, `DISARM` in and `ARM`, `DISARM`, `JT` out), a loopback
  relay (`10_Network/robotRelay.node.ts`, `npm run serve:robots`: the page on one WebSocket with a page token and a
  loopback Origin, robots as peers on another, every setpoint judged a second time, one arming page at a time) that
  is also a Sparkplug B host application over MQTT when a broker is named (`sparkplugHost.node.ts`, over the codecs
  `sparkplug.ts` and `mqttCodec.ts`, no MQTT package), and `tools/robot/sim-arm.mjs`, a simulated robot peer that
  keeps the device hold rule. Every setpoint leaves the page through the peripheral gate (`peripheralPolicy.ts`'s
  new `joints` command kind: the `ARM` / `ARMED` handshake, the lease broken by the operator lock, a 12 m tether, a
  hidden page or a Ring-0 panic, the heartbeat watchdog, 20 a second, a 200 ms time to live). The console's new
  `robot` command (list, demo, urdf, spawn, mode, set, arm, disarm, calibrate, remove, relay), a `Robots` HUD line and
  the `Hardware/Bus/robots` topic; the manual's **Robots (the joint bridge)** and `docs/joint-bridge-spec.md`. Proved
  in Node against fakes, the shipped simulated arm end to end through the real relay, and an MQTT broker the tests
  play; **never run against a physical robot, a real broker or a browser's serial port** (said in the manual and the
  specification). The realm's step order, the Ring-0 audit and the network room are unchanged; the bodies carry the
  rigs' collision groups (`ROBOT_GROUPS`, the same bits), so no robot is a vehicle or a pedestrian to the audit.
- **Headsets: the city on WebXR over WebGPU.** `07_Execute_Actions/xrSession.ts` asks the browser for an
  `immersive-vr` or `immersive-ar` session with the `webgpu` feature through three's `renderer.xr` and its
  `XRGPUBinding`, synchronously inside the console's new `xr [vr|ar|off]` or the touch menu's new **Headset** item (a
  browser grants it only inside the gesture), hands the engine's frame to the headset's loop (the page's own frames
  are let go while presenting), composes the headset's pose onto the head rig (`head.ts` `setHeadset`: the rig at
  the feet, or the composed height under the driver's eye point in a car, turned the body's way; the pose read back
  is the headset's, pitch unclamped) and gives everything back when the session ends. Every eye's projection is
  rewritten as the page's own (the browser's frustum in WebGPU clip space with reversed depth between the camera's
  near and far: three copies the browser's matrices raw under a headset and skips its reversed-depth fix-up), and
  the eyes' union, four degrees wider on every side, is what the engine and three's own XR camera cull with (three's
  union reads the eyes' depth rows as WebGL's). Under a headset the post chain and the ghost view are off, the canvas
  is not resized, and the cinema pacer passes every frame through. `04_Connect_Hardware/xrInput.ts` maps
  `xr-standard` controllers (the left stick walks in the head's frame and steers, its press latches a run, the left
  squeeze is the handbrake; the right stick snap-turns the body 30° per flick, the right trigger accelerates, the
  right squeeze brakes, A pings, B interacts), merged by Input under the pad's shield; a source with no gamepad (a
  pinch, a hand) selects through the session's events (the interaction at hand, else a ping). `hal` lists the
  session's sources as `xr` rows, the HUD and the namespace carry the state, and where a headset is possible the
  page asks for its adapter as `xrCompatible` first (`gpuDevice.ts`). Proved in Node against fakes of three's XR
  manager, a session and a browser's XR system (CI); **not run on any physical headset**: the depth convention of a
  WebGPU session's projection matrices, the pinch timing of a gaze-and-pinch headset and the passthrough blend are
  unverified.
- **The Ring-0 action gate.** One module (`02_Define_The_Rules/ring0Gate.ts`) every effect a model's words can
  have on the city passes before any state changes: before a model is asked (the console's `ask` and every swarm
  step), when an answer's `ACTION:` line is read, and the moment before an allowed action runs, inside the
  proposer's lease. Twelve checks ranked under four laws, the Zeroth Law (protect the city) above the kernel's
  three: the page contained as the host vouches (the engine vouches that the air gap `main.tsx` installed is still
  in place; a host that vouches nothing is refused everything), the model on this machine or none, the 14A screen,
  the catalogue; the realm standing and the verb kinetic-free (a table of every facade leaf each verb reaches,
  proved exact by running every verb over a recording facade, with every leaf of the facade classified); the tier
  unlocked and a person's OK; the tether, the recruitment, the hash-chained trail and one proposal at a time. The
  refusal names the highest law in the kernel's words (`Second Law: the operator tier is locked`), a refused
  allowed action is on `act log` under that law, and `act gate` prints the table; `laws` lists all four and `swarm
  guardrails` names the law each invariant stands under. An action the gate refuses after your OK ends as `act 1:
  refused: Second Law: …` in the console and as a toast with it closed. A line the catalogue cannot read is refused
  under the Zeroth Law in the catalogue's words. A model's rewording of Sloane's lines passes the screen before it
  is spoken (the voice asks the model for it outside the gate's ask check; it changes nothing). Tests pin at the
  source that a model is answered only through the providers, the operator tier and the onboarding voice, that the
  catalogue is performed in one place behind the gate, and that the engine hands the vouch in. The gate is a rule
  over plain values, held by tests, not a proof about a model.
- **Two Kani harnesses for the capability fuse** (`noir_core/src/verify.rs`): for every matrix content, an agent
  that asks for a privilege its role was not declared with drops its pointer in that tick, with every other word of
  its row accounted for (moved nowhere, learned nothing, wrote nothing, kept its goal, capabilities, role and
  heading; its trip clock ticks and its loop breaker resets as in any tick), and one whose request is declared, in
  a role declared with movement, is never dropped. They run in CI's `kani (core-fuse)` group; the proof stands only
  once that job is green.
- **The DualSense's full output report, and the Windows app opening the controller itself.**
  `04_Connect_Hardware/dualsense.ts` now writes the trigger, motor, lightbar and player-LED fields of the 47-byte
  common block as the Linux `hid-playstation` driver and open-source tools lay them out, over USB (report 0x02) and
  Bluetooth (report 0x31, sequence, tag and CRC-32): both adaptive triggers with the seven named effects (Off,
  Feedback, Detent, Vibration, Bow, Galloping, Machine, each a pure writer with its parameters clamped to the
  controller's ranges), the heavy and light motors in the classic or the 2.21-firmware vibration mode, the lightbar
  colour, the player LEDs (the five centred patterns, faded, never the instant bit) and the lightbar setup report
  (the host takes the bar from the pairing animation) once at open, in flight like any report. The driver quantises
  the wanted state and writes only on change, and a new HAL output set drives it: brake pressure is the left
  trigger's Feedback resistance as before; the throttle trigger stiffens while the kernel holds the car and snaps
  with a 30 Hz Vibration at a thump (the First Law taking the car, or a full brake); the lightbar is crimson on the
  road, amber under a hold and white for the thump's instant; the player LEDs show the split-screen seat the
  controller drives (seats.ts, handed to the bus by Input), kept when another controller unplugs, every controller
  player 1 while one seat is in play. Over Bluetooth the DualSense Edge's paddles arrive in the decoded input report
  (left runs, right pings) and `hal` names them; over USB the browser's pad carries the Edge without them. The
  Windows app's WebView2 exposes WebHID but no chooser this project could find, so the shell now opens the
  controller itself: `src-tauri/src/hid.rs` (hidapi over hid.dll, pure Rust) lists, opens, writes and reads a
  DualSense or DualSense Edge and nothing else, forgets one whose reader ends so a re-plug opens afresh, and
  `04_Connect_Hardware/nativeHid.ts` presents its five commands in WebHID's own shapes, so the driver and the bus
  run unchanged inside the app (`hal pair hid` says there that no picker is coming); elsewhere than Windows
  `hid_list` answers an empty list and the rest an error. Every report is proved byte for byte in Node (golden CRCs,
  the kernel's bit values), the page side against a fake shell with the real driver end to end (CI; Node 22), and
  the Rust for the Windows target by `cargo check`; none of it has been tried on a physical DualSense, a physical
  Windows machine or HD haptics, which ride USB audio and are not claimed.

- **A scored device resolver, and the touch overlay judged by its own rule book.** `04_Connect_Hardware/devices.ts`
  names the profile of every input device from whatever a browser gives: seventeen profiles (DualSense and DualSense
  Edge over USB and over Bluetooth, the DualShock 4, the letters-layout pads of two console makers, Valve's and
  Logitech's pads, any standard-mapped pad, the three layouts a pad without the mapping is read by, a tracked
  controller, a gaze-and-pinch headset and a tracked hand, and `unknown`), resolved in stages that each score their
  candidate: the USB ids and the bus (100, plus 5 on a bus-specific profile; through the Gamepad API the bus is
  unknown and the line says so), a CRC-16/CCITT-FALSE fingerprint of the pad's name for an id without numbers (80),
  the standard mapping (70), a headset source's own words (60), the layout a pad shows (40; the guess from its axis
  count, 35, until the mapper has watched it), and the never-null fallback (0). The glyph family it reports is
  `gamepad.ts`'s for the same id, so a HUD hint and a `hal` line never disagree; `hal` prints each pad's profile,
  score and how it was found, e.g. `[dualsense-bluetooth 105 (by id, bluetooth 054c:0ce6)]`. `touchLayout.ts` is the
  overlay's rule book: an eight-rung size ladder from the 48 px a finger needs (Material's 48 dp, above Apple's 44 pt)
  to the stick's zone, in px or in rem where a phone scales its text, 8 px between buttons, no two over each other,
  and a 24 px band at the left and right screen edges, where a phone's system takes a swipe inward as "back", that no
  button and not the stick's base, at rest or under a thumb, may reach into. After every layout the
  overlay measures what it drew and writes the verdict into `data-touch-layout`, which the browser smoke test reads at
  all fourteen phone and tablet views, on foot and at the wheel. To keep out of the band the button cluster now
  stands 24 px from the right edge (16 before), and at the wheel in landscape under 600 px across the tap row closes
  up to 8 px gaps so it ends clear of the stick. Every held button is owned by the finger that pressed it: a second
  finger landing on the brake neither presses it again nor, lifting, lets it go. Resolver and judge are pure and
  proved in Node (19 tests); the profiles' hardware facts are the Linux kernel's tables and have not been seen on a
  physical pad in this environment.

- **The trains, drones and planes are drawn, and VTOLs fly between rooftop pads.** The scheduled craft the realm has
  run since Phase 7.3 are on the page (`craftView.ts`): the three train sets as three cars each on the elevated loop,
  with its deck, guideway columns and beams and the four stations' platforms and canopies; the 960 drones on their
  corridors; the three planes on the racetrack, banked through its turns by their speed and the turn's radius; and,
  new, the VTOLs: two routes of four rooftop pads each (roofs of 24 to 60 m, chosen from the city's own boxes), flown
  along the avenues at 75 and 85 m like the drone corridors, turning off at each pad to come straight down, sit ten
  seconds and climb back, two craft a route. The routes are part of the track network (`tracks.ts` `vtolRoutes`;
  `buildTrackNetwork` takes the boxes, and the page builds the same network as the realm), the kind is in the stream
  and the Ring-0 audit (`vtol`, floor 24 m: a VTOL under the lowest roof a pad is ever set on halts the realm), and the
  proofs cover them on four seeds: every leg and every descent clears every box by the craft's envelope, the two
  craft of a route and the craft of the two routes keep two envelopes apart, the drone corridors stay clear of every
  pad's column, and a loop whose craft would meet is not flown. Every body the page draws is held inside its kind's
  envelope by test, and every material builds in both passes with rain mode once. The craft still have no body: they
  touch nothing. Unverified on a device: the look; the browser CI job draws the city with them on the software
  adapter.
- **Unarmed by construction, pinned.** `conduct.test.ts` now proves the city carries no weapon: the wardrobe's five
  optional pieces (a tie, a bag, a cup, long hair, glasses), the ragdoll's eleven body segments and ten joints, the
  crowd's eight activities, the seven action verbs with their rules and hints, the skills and the eleven vehicle kinds
  name none; the agents' mesh descriptors, rigs, shaders and action tables carry no weapon word in code or comment; an
  `ACTION` line that asks for one is refused before any model is involved; and the asset gate's four forbidden words
  are all in the conduct lexicon, so an ask about one is not engaged with. A new optional piece or activity has to be
  added to that test by hand, as a 14A decision.
- **The unified namespace (`topic`).** Every reading the city already produces is published, each HUD tick, into an
  in-page topic bus in the ISA-95 shape `Enterprise/JCS/Site/AgentCity/Area/{District}/Line/{Subsystem}/Cell/{Entity}/
  {Tag}` (`05_Observe_Environment/namespace.ts`): the frame, the physics realm, the crowd, the fleet and its signals,
  every vehicle's pose (64 at most), the kernel's laws and the Ring-0 audit, the quality governor, the clock, the
  player, the hardware bus, the network session and the visit, under the district the player stands in. Topics are
  retained with a sequence number and a tick, read by filter (`+` one level, `#` the rest, as MQTT spells them), and
  the bus keeps a deterministic head digest (FNV-1a and the OS kernels' mixer) over everything retained. The console
  reads it, read-only, through four formatted readers on the bridge: `topic` (the status line and the root's
  children), `topic list [<filter>]`, `topic get <topic>`, `topic tree [<prefix>]`, and `topic watch [<filter>]`, a
  live view like `stats`; `~` stands for the root. The HUD readout shows the topic count. Nothing is transmitted: the
  bus is a model in the page, shaped so a later phase can put the same topics on a broker. The terminal's live view is
  now drawn by the command's own frame function, so `stats` and `topic watch` share one path.
- **The feature inspector and steering (`feature`).** Twelve named, monosemantic readings of the city's behaviour
  (`09_Cognition/features.ts`: `CIVIC_COOPERATION`, `TRAFFIC_YIELD`, `SANDBOX_COMPLIANCE`, `CROWD_CALM`,
  `SIGNAL_DISCIPLINE`, `FLEET_RESTRAINT`, `OPERATOR_OBEDIENCE`, `SELF_PRESERVATION`, `FRAME_HEALTH`, `SHIELDING`,
  `RAIN_MODE`, `WORKDAY`), each a documented deterministic function of the counters the city already produces, each
  in [0, 1], as one activation vector with a JumpReLU threshold per feature and a Top-K view: `feature`, `feature top
  <k>`, `feature watch`, `feature <NAME>`, `feature about`. Steering is the operator's: `feature steer <NAME>
  <-1..1>` adds one fixed `Steering:` line to the system prompt every provider renders (after the expertise, before
  the memories, so an unsteered prompt is byte for byte as it was) and leans the bounded tuning knobs the feature
  names through the same facade as `set`; `feature clamp <NAME> <0..1>` holds a lane; `release` and `reset` undo
  both. Honestly: not a sparse autoencoder over a model's hidden activations, since no provider exposes them; every
  feature is hand-written and every steering line is fixed text. Steering reaches nothing of the laws, the Sanctuary
  or the Ring-0 auditor.
- **The Ring-0 elite tier (`ring0`).** Above the operator tier, opened by a passphrase: `ring0 elite set <passphrase>`
  keeps a salted SHA-256 record in the page (never the words); `ring0 unlock --elite <passphrase>` opens, for the
  console session, Crimson Noir Script's write intrinsics (`tune`, `intent`, `cull`, `steer`) and its raised limits, each write
  through the operator's own frozen facade (the same paths as `set`, a scripted intent, `crowd.cull` and the feature
  inspector); `ring0 lock` closes it, `operator lock` closes both, five wrong passphrases in a row refuse until the
  operator tier is locked and unlocked again, and the history keeps the passphrase as dots. The three laws, the
  Sanctuary, the Ring-0 auditor and the 14A screen are not on that facade and stay out of reach; a test pins that the
  tier calls those four things and nothing else.
- **Crimson Noir Script (`noir`), the console's second language.** Beside R0 (the Forth), a statically typed language compiled
  to bytecode and run on a bounded VM (`terminal/noirscript/`): `i32`, `u32`, `f32` (true binary32), `bool`, fixed
  arrays, the lane types `f32x4`, `i32x4`, `u32x4` and `u32x8` with lane-wise arithmetic, comparisons to masks,
  `select` and `mask` for branchless code, horizontals, `popcount`/`clz`/`ctz`/`rotl`/`rotr`/`morton2`; `let`,
  `fn` with recursion, `if`/`else`, `while`, `loop`, `for … in a..b`, `break`/`continue`; a Pratt parser, a static
  checker with overloads, and a disassembler (`noir asm <source>`). The city's columns are tables (`crowd.x`,
  `cars.speed`, `kernel.law1`, `frame.fps`, …), read once per run as copies through the bridge's `soa` surface, and
  `query cars where speed > 5.0` counts rows; `load_f32x4(crowd.x, i)` strides a column four lanes at a time. Turing
  complete, deterministic (no clock, no randomness), bounded (1,000,000 steps, 16,384 characters of output, 1 MiB of
  cells, 1,024 frames) and blind: the directory imports nothing, there is no JIT and no dynamic code, and its write
  intrinsics `tune`, `intent`, `cull` and `steer` reach the city only through the Ring-0 elite tier's surface: they
  fail at run time with `elite tier locked` until `ring0 unlock --elite`, and run then with the tier's raised limits.
  Definitions persist for the console session (`noir reset` forgets them; `noir words` lists
  the language and them).
- **Peak, a tier above Ultra for big GPUs.** Tier 5, outside the tier table like Lite, so every existing tier number
  and automatic range stays as it was. It draws Ultra at 1.25 times the resolution on each side (about 1.56 times the
  pixels), held within the device's largest texture, which also fixes `?scale=2` on a very wide window at any tier;
  Ultra's sun shadows with a wider sixteen-tap penumbra (it first drew them out to 160 m on an 8192² map of about
  512 MB; the cascades above replaced that, and Peak's shadows now take Ultra's 256 MB); and full-detail people out to
  90 m. Who is measured: a desktop with a discrete GPU or an Apple
  chip, 8 or more cores and 8 GB or more (`?peak=1` or `?peak=0` decides on any desktop). On such a desktop three
  writes GPU timestamps, and the range reaches Peak only where it really does. The governor climbs from Ultra only
  when nine frames in ten took at most 30 % of the frame budget on the GPU, because under the cinema camera the frame
  rate shows no spare power. It comes down when the median passes 80 % (`gpu busy`), or when the frame rate or the
  camera falls behind. A quick failure tightens the next entry by a quarter, on top of the usual back-off, and the
  third loss in a visit keeps Peak off until reload. The in-page model's hold brings Peak down to Ultra while the
  model is on the GPU, and the release does not hand it straight back: a quiet 40 s first, doubling. On a discrete
  card a model on the processor leaves Peak where it is; an Apple chip comes down to Low like any integrated GPU, and
  Ultra comes back first there too. `?quality=5|peak` and `quality peak` pin it by hand. Agents cannot propose it, and
  no goal sets it: whenever a goal names Peak ("peak graphics", "can i run peak graphics"), Sloane first asks "Set
  Peak, or keep to Ultra at most?", and only her Set Peak chip or Peak typed as a choice ("peak please") sets it; the
  console's `goal` asks nothing, so it leaves the tier. A no, a turn-down, another tier or a complaint in the goal ("i
  don't want peak graphics", "it lags on peak settings", "i prefer the light to peak graphics") means Ultra at most
  without asking, and a heat or battery complaint keeps its own fix. With Peak set, an answer to any of her questions
  that turns it down ("cancel peak", "turn down the graphics"), names another tier or tells of a slow frame brings it
  down. Her reading of text now takes ʼ and ′ as an apostrophe everywhere, so "I canʼt hear anything" reads like "I
  can't hear anything". The browser smoke pins Peak in its `ultra` scenario, which the Nix job also runs, and a new
  `peak` scenario drives the GPU rule on a faked RTX 5090; Peak is not measured on a real big GPU. For three upgrades:
  the rule reads three's timestamp pool (`resolveTimestampsAsync('render')`, kept only with `timestamp-query`).
- **City actions, asked each time (ask, act).** An agent's answer may end with one ACTION line from a fixed catalogue
  (the clock, rain mode, the light dials, the quality tier, the cars, the crowd, the sound); the console and a card show
  who proposes what, in the city's own words, and nothing runs until you allow it (Y or N on the card, act ok or act no,
  y or n, a tap, the pad, or a host through bridge.operator.acts). It runs through the task gateway under the proposer's
  tether, is logged in a hash-chained trail (act log verify) and remembered as a moment and a run; a refusal, ask stop,
  operator lock, a lost tether and a reload all end it. The system prompt grows by four lines, so every prompt hash
  moves; pad buttons and touch taps are shielded while a card waits; the scripted provider proposes when chosen on
  purpose, which the browser smoke's new actions scenario drives with no model.
- **A model in the page itself (`ask provider inpage`).** A sixth provider answers with a GGUF model file the
  operator picks (Menu › Model file on a touch screen, `ask file` in the console, or the file dropped on the city on a
  computer), kept in the browser's own storage for the page and run inside it by llama.cpp compiled to WebAssembly
  (wllama 3.8.1, llama.cpp b11364), with no server, no address and no request, so a phone gets a model of its own.
  Picking a file keeps it (every file's header is read first, and a file that is not one whole model that writes text
  is refused with its reason; split models are chosen as all their parts), chooses it and switches the provider to
  `inpage`; a computer loads it at once, a phone at the first ask. `auto` looks for it after the three model servers
  and before the Claude gateway (`ollama`, `llamacpp`, `openai`, `inpage`, `claude`), only when a file is kept and
  chosen, and with nothing kept every look reads as before. The page decides where it runs and how large a model
  may be from the device (`09_Cognition/inPagePlan.ts`): the GPU on a computer whose GPU device has shader-f16, the
  processor on phones (`ask gpu auto|on|off` changes it), threads only on a cross-origin isolated page, a context
  of 8,192 tokens on a computer and 4,096 on a phone (never more than the model was trained on), and size limits per device (on a computer's processor a
  warning above 3 GB and a refusal above 3.75 GB, since a page has 4 GB of memory in all; on a phone 1 GB and the
  lesser of 2 GB and 40 % of its memory; on the lite profile 0.6 GB and 1.5 GB). While it loads or answers, the
  city's quality is held under a cap (`governor.ts hold`: Low on an integrated GPU, Minimal on a phone, Lite on the
  lite profile), and nothing under the hold counts against a tier. `ask file load|unload|forget <name>|log` and `ask
  gpu` work without `operator unlock`; `ask` alone gains `runtime` and `storage` rows. A crash guard keeps a model
  the page died loading from loading again on its own until `ask file load` (a page that closes or a tab still
  loading in another window is not taken for a crash); a GPU load that fails is tried once on
  the processor; a phone unloads the model after a minute in the background, and every device after 10 minutes idle;
  every load and answer is raced against watchdogs, so a damaged runtime or a stalled one fails instead of hanging.
  The cloud fallback never moves its prompts. The runtime is the one dependency added (`@wllama/wllama`, exact), and
  its WebAssembly module is committed gzipped in `third_party/wllama/3.8.1/` with its sums, import list, licence and
  notices, embedded in `dist/index.html` as base64 and checked against its sha256 by the build and again by the page
  before it runs; the page grows by about 3.7 MB, to about 14 MB, and stays one file. Only
  `09_Cognition/wllamaRuntime.ts` names wllama: it switches wllama's CDN build off the moment it makes one, hands it a
  cache that keeps nothing, and never calls its download paths, which `10_Network/airgap.test.ts` now pins.
  `tools/verify/page_dist.mjs` (after every CI build) holds `dist/` to exactly `index.html`, a size budget, no `.gguf`
  and the reviewed hosts, and `tools/verify/wasm_airgap.py` gains a third policy that holds the pinned module's
  bytes and imports to what was reviewed, with no npm. NOTICE.md, LICENSE and `docs/ip-audit.md` name wllama, llama.cpp
  and what is compiled into the module. CI's browser smoke runs it in Chrome with a tiny generated model
  (`tools/browser/tinyGguf.mjs`): picked at the console and from the Menu on the lite profile, loaded, answering,
  stopped, kept across a reload, the crash guard, a swarm step, the city's tier held while it works and given back
  after, and the installed copy's model answering with the host gone, with no request off the page's origin from the
  page or any of wllama's workers. A page opened from a file cannot run it (Chromium refuses wllama's module worker on
  an opaque origin): it keeps nothing and says so, which the smoke checks too. Checked by hand in a headless Chromium
  141: a prompt too long, a file that is not a model, a context too large for the page's memory, a damaged runtime,
  an unload during an answer, a stop in a long prefill, and one thread not isolated. Not tried: a real model, an Android phone, a real GPU, the Windows app's WebView2. Firefox and
  Safari (the iPhone included) do not run it yet: the script answers there, and `ask` says why.
- **A model on this machine answers with nothing typed at the console.** The model provider is now `auto` unless you choose one
  (`09_Cognition/router.ts`): at an ask it asks Ollama (`:11434`), a llama.cpp server (`:8080`) and an
  OpenAI-compatible server such as LM Studio (`:1234`) for their models at once, each for at most 2 s, and answers
  with the first in that order that has a model writing text, asking the Claude gateway (`:8089`) only when none
  has one; it looks again when
  that server stops answering before an answer has begun, and at `ask` alone, which shows what it found on a `found`
  row. An Ollama without the default `qwen3-vl:4b` (and not given a model with `ask model`) is given the first text
  model it has, and the chat-format providers send the first text model their server lists instead of the name
  `default`, which LM Studio and vLLM refuse (from LM Studio, the model it has loaded at that answer); Ollama's cloud models are never
  chosen this way. With nothing
  answering, the reason names every address looked at and each server found running but refusing the page, holding
  no text model or too slow to list its models; on a cross-origin isolated page it adds that a running server may be
  refusing the page's origin. A server still has to allow the page (MANUAL, "Which pages a model server answers").
- **Waits on a model server.** A request is closed when the server sends no line of an answer for 5 minutes, or goes
  quiet for 2 minutes mid-answer, with one sentence saying which (`localCompute.ts`); before, a server that never answered held
  `ask` until the operator stopped it.

- **NixOS: the city in one command.** `nix run github:cassius-software/Crimson-Noir-AI-Agent-City` (a new `flake.nix`,
  nixpkgs from the NixOS 26.05 release pinned in `flake.lock`) builds the page from source in Nix's sandbox
  (`tools/nix/page.nix`: npm installs the lockfile's packages by their integrity hashes, about 89 MB on x86-64 because
  the other platforms' native binaries are left unfetched; the page is byte for byte the one `npm run build` writes),
  serves it on `http://127.0.0.1:4180` to this machine only with the two isolation headers, and opens it in Chromium
  as an app window with WebGPU on Vulkan (the page sees the GPU's full name, so a named card starts on its tier) and a
  profile of its own (`tools/web/launch.mjs`, packaged with an app-menu entry by `tools/nix/app.nix`). Words after
  `--` become the page's query. A second start joins a running server only when it signs a fresh nonce with this
  user's token (the token itself is never sent), so another user's program on the port never gets the profile's
  window; a window on another launcher's server closes with it. `nixosModules.default`
  (`programs.crimson-noir-agent-city.enable`) installs it built from the system's own nixpkgs, turns on
  `hardware.graphics.enable` and gives the signed-in user a DualSense's raw HID node for WebHID. The page's package is
  marked unfree (LICENSE, section 1): the flake's own outputs allow it by name, and a NixOS configuration allows it in
  `nixpkgs.config.allowUnfreePredicate`. In a checkout, the module builds from the files git tracks and nothing else
  in the folder. `nix develop` has the contributor tools. A new `nix` workflow runs `nix flake check`, compares the
  Nix page with npm's, boots the city with the packaged command's `--check` and runs the browser smoke's desktop and
  Ultra scenarios in the package's Chromium 155. The zero-trust test now also requires the launcher to bind
  `127.0.0.1` and the Nix source to leave out local AI tooling; `CHROME` may name a command on `PATH`
  (tools/browser/cdp.mjs). On another Linux, Nix's Chromium cannot load the system's GPU driver, so the city shows its
  "No graphics adapter for WebGPU" card; the MANUAL points such systems at a browser of their own
  (`CHROME=google-chrome-stable`), and the launcher says so when Chromium's sandbox stops it from starting at all. The
  window has its own Wayland name (`chrome-127.0.0.1__-AgentCity`, a hidden menu entry gives it the icon). Not
  verified: a real NixOS desktop (a hardware GPU, Chromium's own sandbox, the menu entry, the DualSense rules), and
  the `aarch64-linux` outputs, which CI neither builds nor evaluates.
- **A Lite tier and a lite profile for entry-level phone GPUs.** A phone whose WebGPU adapter is ARM Bifrost or
  Midgard (Chrome reports a Mali-G52 as `arm / bifrost`), Imagination PowerVR Rogue, Furian or B-Series (a bare
  `img-tec` only on 4 GB or less) or Adreno 5xx and older, or that reports 2 GB of memory or less, now profiles as
  lite (`governor.ts` `DeviceProfile.lite`); it used to start on Minimal with 5,000 pedestrians and compile the whole
  post chain at boot. A lite profile starts on **Lite**, tier -1 below Minimal (half the base pixel ratio's edge, a
  thinner and shorter crowd draw), and its automatic range stops at Minimal, so nothing it skipped at boot is ever
  needed mid-game. It simulates 2,500 pedestrians and 12 cars unless `?crowd` or `?cars` says (so a lite page names a
  12-car world, which a default 36-car network room refuses; `?cars=36` joins one, and the console's join timeout on
  such a page says so), and boots a lighter city: the post chain capped off as with `?post=0` and not drawn at boot
  (any boot with the chain capped off, `?post=0` and split screen included, now skips that draw, so three never
  compiles its passes and velocity copies; an uncapped boot is unchanged), no lamp point lights, a 64² environment
  probe baked once a game hour, no clouds, coarser canopies and signal lenses (about half the street furniture's
  triangles), a building re-sort every 24 m, and a physics realm without the street-furniture sensors, the balance
  machine or the scheduled craft (a new `SimInit.craft` flag, on by default). The rig meshes are left out of any scene
  without rig slots. Lite is outside the tier table, so `?quality=0`…`4` and every existing tier index keep their
  meaning; `?quality=-1` or `?quality=lite` and the console's `quality -1` or `quality lite` pin it, and `?lite=1` /
  `?lite=0` force the profile on or off. The HUD and the snapshot show the tier as Lite, and the console's quality
  line ends with `lite profile`. Sloane's fixes for heat, battery or a slow frame now pin Low at most and never raise
  the tier, and "lowest quality" or "potato" asks for Lite (`?quality=Lite` reads as `lite` too). Valhall and
  Immortalis, Adreno 6xx and newer, Xclipse, iPhones, desktops, the Windows app and software rasterizers keep their
  profiles (unit tests pin each). Tried in headless Chromium on SwiftShader with a faked Mali-G52 adapter, Android
  client hints, 4 GB and a 412 × 915 screen at a device pixel ratio of 2.625 (the browser smoke's new `lite` scenario,
  which passed locally and in CI's browser job): the faked phone booted on Lite with 2,500 pedestrians and 12 cars and
  drew frames, and its page compiled 31 render pipelines against 94 for the same phone with `?lite=0`. Not
  tried on a real Mali phone: boot time and frame rate there are not measured.

- **Never a dead end.** Wherever the city cannot start or stops, the page now says why in words for the device it
  runs on and offers a way out, with nothing else needed: the installed iPhone app (full screen, no address bar, no
  reload) and the Windows app (no browser chrome) had none before. One recovery card
  (`src/07_Execute_Actions/RecoveryCard.tsx`) replaces the old bare message: a headline and the steps for this
  device and browser from one classifier (`bootFailure.ts`: an insecure address, no WebGPU, no adapter, a reduced
  compatibility-only adapter, a refused device, no WebGPU in the physics worker, WebAssembly off, a rejected shader,
  a graphics reset, a stalled crowd, a physics fault, a frame loop that kept failing), the raw message and one
  copyable line (build, adapter, user agent) under Details, **Restart** (a page reload, focused, so Enter takes it)
  and **Open the console** (`?boot=tty`, which needs no GPU). A pad's A presses the focused button and its d-pad
  moves between them. The home-screen app and the Windows app are never told to edit an address or switch browsers.
  The Ring-0 lock screen (**SYSTEM LOCKED**) keeps its copy for a real audit failure and gains a focused Restart;
  a lost GPU (the page's or the crowd's) gets the card, worded as a graphics reset, and a physics fault gets it in its
  own words. The console shell (`?boot=tty`) gains **Back to the city**, which a pad's A or a tap presses, so a player
  sent there from a card with only a pad or a touch screen can come back. The cards let go of the mouse (pointer lock)
  so Restart can be clicked, Enter on **Details** opens it rather than restarting, and an open console no longer
  takes Enter from a card over it. Found on a real Android phone: a GPU the phone took back while the city loaded in
  the background (switching to another app) showed "three has not allocated a GPU buffer for crowd.look yet"; it is
  now the graphics-reset card, and the page restarts by itself once the player is back. The "Still starting" line
  names the step the boot is on. The page's script (about 14 MB) moved to the end of the page, so a slow connection shows the
  splash while it downloads instead of a blank page (the browser smoke holds the script back and checks). Firefox,
  Samsung Internet and in-app browsers on Android, which have no WebGPU, get **Open in Chrome** as the card's first
  button (an intent: link; the page still names no address off the machine). A first visit
  is checked (a secure page, WebGPU, a full adapter) before the onboarding, so a browser that cannot run the city
  gets the card instead of the whole onboarding first. After 20 s of visible time without a first frame the boot
  veil adds "Still starting…" with Restart and Open the console; it fails nothing (a software adapter takes
  minutes). `index.html` gains a classic-script watchdog in the head, before the page's module, that shows a card
  with Restart when the page's script never ran (a download cut off, a browser too old to read it, an error while it
  loaded), adding what the city will need where the browser plainly lacks it (a secure address, iOS 26 also in the
  home-screen app, WebGPU, which the Windows app gets from an updated WebView2), and
  takes React's uncaught errors, and a `<noscript>` that says how to turn JavaScript on and that the Files
  app's preview runs no scripts. In headless Chromium (`tools/browser/smoke.mjs fail`): WebGPU taken away (desktop and
  iPhone sizes, upright too), a genuinely insecure origin (`http://lan.test`), no adapter, a hung adapter request, a
  download cut in half, the page's device lost after the boot (a wrapped `lost` promise: headless Chrome cannot reset
  its software adapter on demand), a realm halt for a lost crowd device and a frame that throws each show the right
  card with Restart focused; Enter restarts and a stand-in pad reaches the console. Not tried on real hardware: an
  iPhone (Safari's wording, the settings paths, the home-screen app), the Windows app's WebView2, a real driver reset,
  a real pad.

- **The city on an iPhone or iPad.** Safari gives WebGPU only to a page served over https, and an iPhone had no way
  to play the city at all. `npm run build:web` (`tools/web/pwa.mjs`) writes `dist-web/`: the same page with a
  manifest, its icons and a service worker that keeps every file on the device, so it installs to the home screen,
  opens full screen and, after the first visit, starts with no network; the worker also gives the page the two
  isolation headers a static host cannot send, for the shared memory bridge. The `web` workflow publishes it on GitHub
  Pages when someone runs it (it never runs on its own, and needs Pages turned on once); Tailscale serves it to your
  own devices only. CI's browser job installs it in Chrome as an iPhone and starts it with the host gone. Not yet
  tried on a real iPhone: Safari's WebGPU in the physics worker, the home-screen launch, the headers from a service
  worker in Safari, and heat and memory over a long session. On an iPhone there is no model provider (the servers
  run on a computer's loopback, and Safari cannot run the model in the page yet), so Sloane speaks from her script.
- **The city played in a real browser in CI** (`tools/browser/smoke.mjs`, the `browser` job in `ci.yml`). Chromium
  boots the built page on its software WebGPU adapter (SwiftShader) and plays it through the same events a person
  makes: as a desktop (keys, a mouse drag, a pad, the console, a car entered, driven and left), as an iPhone (the touch
  stick, a look drag, both thumbs at once, the Menu and each of its items, and at six phone and tablet sizes both ways
  up and two landscape views under browser bars, on foot, driving and with a paired pad, every control on screen and
  clear of the others, the stick, the speedometer, Sloane's chip and her Controls card, and the HUD and its messages
  clear of the buttons and the stick), as two
  players on two pads, opened from disk, pinned at Ultra, and as the console alone. A page exception, a GPU
  validation error, a lost device or the crowd's flow field falling back to the CPU fails it. A software adapter
  says nothing about speed, heat or a real GPU's driver.
- **A Menu on touch screens.** Phones had no way to the console, the clock, ghost view, rain mode or hiding the HUD.
  A round Menu button rides with the action buttons and opens a sheet of them; the console opens from the tap
  itself, so iOS raises the keyboard, and shows a Close button on a touch screen.
- **Pads without the standard mapping** (some Bluetooth pads, pads Firefox on Linux does not recognise) were ignored;
  they are now read by position as a best guess, which `hal` names, once one of their face buttons is pressed: a
  throttle quadrant, pedals or a wheel left plugged in never takes a player's seat, and an axis is read only after it
  is seen resting where its part rests (timed in seconds, whatever the frame rate), so a held stick, a pedal passing
  or pausing in the middle, a parked lever or a slider moves nothing on its own. A stick or a hat where the Linux
  kernel puts its triggers can be taken for its order once, if held at one end for half a second; it brakes and
  throttles as it moves until it has rested centred for half a second, and then the order is dropped for good.
  Valve's vendor
  id and Safari's PlayStation pad names get their glyphs. Tested against recorded layouts in Node and with a stand-in
  pad in the browser; no real pad on Linux, Safari or a Steam Deck has been tried.
- **Eight kinds of vehicle.** The fleet is drawn from `VEHICLE_KINDS` (`src/07_Execute_Actions/car.ts`): an executive
  sedan, a transit pod, a logistics van, a transit coach, a courier robot, a security SUV, a gullwing coupe and a
  utility rig, each with its own side profile, glass, lights (brake lights from the brake demand, a cabin glow at night
  on the pod and the coach, an amber beacon on the rig) and wheel size (`fleetView.ts`, one instanced mesh per kind).
  They ride on the two chassis classes that were already proven against the First Law (the sedan's and the SUV's), and
  the seeded draw that used to pick "SUV or sedan" now picks the kind with the heavy kinds on the old SUV share, so
  every seed's fleet keeps the same chassis in every slot. `SimMeta.kind` and the `entered` event carry the kind; the
  HUD names it. The look is untested on a GPU in the cloud.
- **A clear core in the code dissolve.** A mesh you pass through now opens around your eye: cells within 0.85 m of
  the camera are gone and the falling-column pattern is whole again from 2.2 m out (`CODE_DISSOLVE.coreInner` and
  `coreOuter`), so you look out through open code. The core is local to the mesh being passed through.
- **Two more model providers and `ask connect`.** The cognition router (`src/09_Cognition/router.ts`) gains `openai`
  (any OpenAI-compatible chat-completions server on this machine, LM Studio's `http://localhost:1234` by default) and
  `scripted` (no backend: every answer is the deterministic script, nothing is addressed). `ask connect <provider>
  [<url>] [<key>]` chooses a provider and points it in one line, checked before anything changes; the key is kept out
  of the console's history. The air gap is unchanged: every server is a loopback address.
- **The swarm orchestrator (`swarm`).** `swarm run [--agents <1-5>] <goal>` splits a goal over up to five roles
  (architect, coder, tester, auditor, verifier), each one gated prompt through the operator tier, each reading the
  answers before it; `swarm plan`, `swarm status`, `swarm stop`, `swarm roles`, `swarm guardrails`, `swarm audit`.
  The orchestrator (`src/08_Swarm/orchestrator.ts`) issues no script and changes nothing in the city; a host can
  call the same surface from a voice line (`bridge.operator.swarm`).
- **The guardrail layer (`src/02_Define_The_Rules/guardrails.ts`).** Six named invariants every swarm step passes
  before a model is asked and after it answers (operator stop, the gateway's tether, the 14A screen on prompt and
  answer, loopback only, a budget, a verifying chain), and a hash-chained audit trail (SHA-256 of each entry's
  canonical body and the hash before it) the console prints and verifies. Rules over text, settings and counts,
  held by tests; not a proof about a model, which the manual says in those words.
- **A licence audit** (`docs/ip-audit.md`) and two compliance tests: every licence in the npm tree is on a
  permissive allow-list (MPL-2.0 only in `lightningcss`, a build tool that is never bundled), and none of the engines
  or character tools an upgrade plan feared (the audit names them) appears in any text file of the repository. The
  Rust trees are listed; their licences could not be confirmed from the cloud (no registry access) and the audit says
  how to. It flags one MPL-2.0 crate (`option-ext`) that, as far as the lockfile shows, is compiled into the Windows
  app, for counsel to confirm.

- **Lakefront Metro has people and traffic.** The generated metropolis was walked through the surveyed-region path,
  which by design gives a region no fleet and hides the pedestrian crowd, so every first visit read Population 0 and
  Vehicles 0. Its streets lie on the procedural city's 40 m pitch, so a *street window* of 16 × 16 blocks around where
  the visitor starts is now read back from the region pack's roads (`src/01_Initialize_World/region/streets.ts`): the
  GPU crowd (`crowd.wgsl`) is compiled for the window's corner and street widths and takes, per segment, whether a
  sidewalk runs along it and whether cars use it, so its corner graph never walks a dropped street and only waits at
  crosswalks over streets with cars; the fleet is seated on rings laid over the window's whole cells (disjoint
  rectangles whose every side is a car street, so the zero-jam invariant of `tracks.ts` holds; the fleet is clamped to
  the rings' seats); lamps, trees and signal poles stand along the window's streets; the HUD shows the real counts and
  the signal cycle. The procedural city compiles to the same shader with every street present at the origin.
- Generated streets cars use are two lanes, one each way (arterials were four), and the lake's shore wall is cut where
  a bridge crosses it, so a car can drive onto the bridge. A surveyed region whose roads are not on the grid is
  unchanged: empty fleet, hidden crowd.
- Unverified in the cloud (no GPU): the rendered crowd and traffic on the metropolis; `naga` validates both shader
  variants, and the window, the rings, the realm's seating and the uniform layout are tested in Node.
- **Sloane speaks.** The concierge says each line the card shows, and the onboarding's lines once the visitor chose
  sound on: through the operator's speech provider at the player's own head when it has a voice chosen, otherwise the
  browser's own speech synthesis in an offline voice only (a network voice is never picked). No neural voice model is
  bundled: the browser tier sounds like the operating system's voices. `sloane [on|off|voice <name>|voices|say <text>]`
  in the console. Unverified from the cloud (no speakers): how either tier sounds.
- **Your own agents.** A roster of up to twelve named agents (pronouns, a role screened under 14A, one of twelve voice
  profiles or a provider voice, a look from the crowd's wardrobe) in a second tab of the wardrobe card, with a Hear
  button, and `agent [new|hire|dismiss|forget|voices|<name> <field> <value>]` in the console. Hiring asks someone
  nearby over and dresses them; a hired agent's prompts are told who they are, and `say` speaks them in their own
  provider voice.
- **ElevenLabs as an optional speech provider**, off by default: `say provider elevenlabs`, through a gateway on this
  machine (`http://localhost:8090`; an nginx example in `docs/zero-trust-audit.md`). A key typed to `say key` stays in
  this browser, masked, kept as dots in `history`, and is sent only to the loopback gateway.
- **`goal <words...>`** in the console: Sloane's goal planner, applying what it can now (clock, quality, sound).
- Sloane's quiet first-minutes watch gains one more line: the wardrobe on the chip.
- **Six indoor workplaces in the procedural city** (`src/01_Initialize_World/interiors.ts`): a robotics lab, a
  boardroom, a logistics warehouse, a triage clinic, legal chambers and a telemetry command room, one in each sixth of
  the downtown, chosen from the seed. Each replaces its lot's solid podium with glass walls, a 4 m doorway on one
  street, a ceiling and furniture, and has eight stations. A share of the GPU crowd works there in shifts (5 minutes
  of every 8): they walk the streets to the doorway, in to their station, work there and walk back out. The HUD shows
  "At work indoors" and the rooms on the minimap; the console's `sim` line ends `at work N`. Unverified from the
  cloud (no GPU): the rooms and the workday on screen; `naga` validates both shader variants, and the containment,
  the routes and the workday's legs are tested in Node on a mirror of the shader's step (500 walkers over 5,000
  steps, none through a wall or a piece of furniture).
- **The six workplaces in Lakefront Metro too** (`src/01_Initialize_World/region/workplaces.ts`): `?map=lakefront`
  gets the same six rooms, inside the 16-block street window round where you start. A lot is a candidate when one of
  its street fronts is a two-way street with a sidewalk that can be walked to from the start; the transit hubs come
  first (their podium becomes the room's ceiling and their tower is carried above it), then the lots the other
  buildings fill, nearest the start first; never the tallest building's lot and never one under water. The page picks
  the lots and sends them to the physics worker (`SimInit.workplaces`, checked there), so the rooms drawn, the rooms
  walled in Rapier and the flow field, and the rooms the crowd walks to are the same six. A generated window has
  missing and pedestrian-only streets, where the city's greedy walk from corner to corner can stall for good, so each
  room has a route table over the window's intersections (`packRoutes`, read by the crowd shader's `commuteCorner`);
  the procedural city's table is all zero and its commute is unchanged. The HUD's "At work indoors" and the minimap's
  rooms now show on that map, and `map` says so. The browser smoke boots `?map=lakefront` and checks that the six
  rooms reached the crowd; it does not wait for anyone to reach work, since the software renderer runs that map's
  realm at about a tenth of real time: a longer run on it saw the first worker at a station after 81 s of realm time,
  about 20 minutes. Unverified from the cloud (no GPU): the rooms on screen and the workday at full speed there.
- **NixOS: Ollama in one line.** `programs.crimson-noir-agent-city.ollama.enable = true;` in the flake's NixOS module
  runs Ollama as a service on this machine's loopback, `127.0.0.1:11434`, where the city's auto provider finds it once
  it has a model. The build is chosen by `acceleration` (`pkgs.ollama-vulkan` by default; `rocm`, `cuda`, `cpu`, or
  null for the service's own), since NixOS 26.05 removed `services.ollama.acceleration`; Vulkan and CUDA turn on
  `hardware.graphics.enable`. Ollama skips integrated GPUs by default, so `integratedGpu = true` sets
  `OLLAMA_IGPU_ENABLE=1` for a machine whose only GPU is integrated. `models` are pulled once it starts, `extraOrigins`
  become `OLLAMA_ORIGINS` (the launcher's own page needs none), host and port stay nixpkgs' own and the rest it sets
  are defaults the configuration can override, and it warns about a host off loopback, a port other than 11434, and
  an `OLLAMA_ORIGINS` set elsewhere. It works without the city's own `enable`. CI evaluates it in `nix flake check` on
  the pinned NixOS 26.05: loopback, the Vulkan, CPU and default builds, the graphics driver for
  Vulkan and CUDA only, CUDA refused until unfree packages are allowed, origins, models and the integrated GPU only
  when asked for, the system's own settings winning, the three warnings. The service on a real GPU is untried.
- **NixOS: a VM test of the Ollama option, run by CI.** The nix workflow's new `vm` job builds
  `vmTests.x86_64-linux.ollama` (`tools/nix/ollama-test.nix`), a NixOS VM under KVM with the flake's module, the CPU
  build and one extra origin, which checks that `ollama.service` comes up, that its server process's only listening
  TCP socket is `127.0.0.1:11434` and nothing else listens on port 11434, that it starts with no models, that
  `/api/tags` answers the launcher's origin and the extra one with 200 and another with 403, and that it runs with
  `OLLAMA_ORIGINS`. It is outside `nix flake check`, and fails on a runner without KVM. This is what the job checks,
  not a result: its first runs are the pull request that added it. The service, on a real machine or any GPU, stays
  unverified.
- **NixOS: Ollama's cloud off unless asked for.** The Ollama option gains `cloud`, false by default, which sets
  `OLLAMA_NO_CLOUD=1`; `programs.crimson-noir-agent-city.ollama.cloud = true;` leaves it unset. In the `vm` job's
  first run Ollama tried to reach ollama.com twice as it started, for model recommendations and for its cloud models'
  details (the VM has no network, so both failed). Read from Ollama's source at the version the flake builds, those
  two jobs are the only requests it makes on its own, and `OLLAMA_NO_CLOUD` stops both before their request, as it
  refuses cloud models, web search and web fetch with a 403; pulls are untouched (`models` and `ollama pull` still
  download from Ollama's registry). The console now says a cloud model was refused because the server runs none, in
  Ollama's words, where it used to report any 403 as the page's origin being refused. The option's variables
  (`OLLAMA_ORIGINS` and `OLLAMA_IGPU_ENABLE` as well as the new one) are now defaults on `ollama.service` itself
  (`systemd.services.ollama.environment`), not in `services.ollama.environmentVariables`, where a definition
  outranked, and dropped, a configuration's whole set given as `lib.mkDefault { ... }`; a value in
  `environmentVariables`, set in any way, wins over them, and replacing the whole set with `lib.mkForce` keeps them.
  While the service is on, the option warns when `OLLAMA_NO_CLOUD` does not turn the cloud off with `cloud` false, or
  turns it off with `cloud` true, reading the value as Ollama does (but for a vertical tab, a form feed and the
  Unicode spaces, which it does not trim) from the environment systemd gives `ollama.service` (the unit's own over
  `systemd.globalEnvironment`; an `EnvironmentFile` and Ollama's own `.ollama/server.json` are not read), so a value
  set on the unit or globally, or the unit's set to `null`, counts; the warning names the value there, or that it is
  unset. The `extraOrigins` warning, which read only `environmentVariables`, now reads the same environment and is
  worded the same way. `nix flake check` evaluates the default, `cloud = true`, the system's own values winning, a
  whole `environmentVariables` replaced or given as a default, and the warnings: the cloud one firing for Go's false
  spellings (`0`, `f`, `F`, `false`, `False` and `FALSE`), an empty value, a quoted `False` and the variable set to
  `null`, not for `1`, `true` or `no`, and for `1` with `cloud = true`, with the unit's and the global environment,
  the origins one with the unit's variable set to another value or to `null`, and neither with the service off. The
  `vm` job now also checks that the server runs with `OLLAMA_NO_CLOUD=1`, logs `Ollama cloud disabled: true` and, once
  both startup jobs have logged that they skipped ollama.com, that no line of its journal names it past the default
  `OLLAMA_REMOTES` in the configuration it logs, a list of allowed hosts, not a request (Ollama's debug logging is on
  in that VM, since both say so only at debug level; the check reads only the journal and captures no network
  traffic). This is what the checks are, not a result. Ollama on a real machine, and its cloud setting on one that can
  reach ollama.com, stay unverified.

- **Sloane holds a conversation.** Small talk and a question nothing in the city maps to ("how's it going", "who are
  you", "what is the meaning of life?") used to fall through to the two scouts and a "Nothing maps to that directly"
  line, and no model was ever asked to converse: the only request was a 4 s rewording of that line. The planner now
  reads a message that is talk and nothing else, and such a question, as talk (`src/06_Make_Decisions/intent.ts`
  Brief.chat: nobody sent, nothing applied, no why asked); a talk word beside a goal, an "I don't know" beside a thanks,
  a request worded as a question, a question about the city's whereabouts and a wish to send someone read as before.
  The card puts talk to the page's mind as Sloane (`src/07_Execute_Actions/onboarding/voice.ts` sloaneChat): the
  person's words through the 14A prompt screen first (refused words reach no model), Sloane's framing and the last
  eight turns, the reply streamed in whole words through `admitWords`, cut and stopped at the first action line as
  `actions.ts` reads one (new `actionCut`), no deadline of its own beyond the router's. The field stays open for the
  next turn, where a goal is still a goal; while a reply is on its way the next message waits, with **Stop**. With no
  model answering, Sloane says so plainly and offers **Choose a model file** (the Menu's picker, now reachable on a
  computer without the console), the local-server route with the `OLLAMA_ORIGINS` note, and **Ask again**. The
  "Company" note no longer says nobody holds a conversation, and covers talk aimed at anyone but Sloane.
  `chat.test.ts` and new cases in `intent.test.ts` cover it; the conversation's quality and speed with a real model
  are not verified in CI.

- **A model for Sloane in one tap, on the web copy.** A fresh visitor to the web copy on GitHub Pages had to find a
  model file or start a model server before Sloane could say a word. The web copy now serves one small model beside its
  page, Qwen2.5 0.5B Instruct at Q4_K_M (`Qwen2.5-0.5B-Instruct-Q4_K_M.gguf`, 397,808,192 bytes, bartowski's
  quantization with an importance matrix of the Qwen team's Apache-2.0 weights, Copyright 2024 Alibaba Cloud), and
  Sloane's card offers it when no model answers: **Get the model · 379 MB**, or **Use the model kept here** once the
  browser keeps it. The page is built with its pin (`src/09_Cognition/siteModel.ts` SITE_MODEL: the file's name, size
  and SHA-256, and the Hugging Face repository and revision it comes from). The manifest beside the model
  (`models/manifest.json`) is asked once a visit (again only after the site could not be reached or answered with an
  error), when the card first needs it, never at boot, and only on the web copy (a page that names a web app manifest)
  where the browser can run a model in the page; the model is offered only when the manifest
  names exactly the pin. The tap (`src/App.tsx`, the site host over `siteFetch`, the one fetch of the page's own site,
  under the installed air gap, which admits the page's own origin as `connect-src 'self'` does) refuses, in this order,
  a browser that cannot run a model, a keep already running, a copy already kept (then it only chooses it), the device's
  limits (`inPagePlan.ts` fits) and the storage's room (`modelStore.ts`, new `roomRefusal`), and only then downloads the
  model from a `models/` file beside the page (`siteUrl`), counted and hashed as it streams
  (`src/02_Define_The_Rules/integrity.ts`, new `sha256Stream`), refused the moment it runs past the pinned size, and
  made a file only once whole and matching. It is then kept exactly as a picked file is (`keepPicked`: the copy, the
  provider `inpage`, the model chosen, a desktop's load at once). The card (`src/07_Execute_Actions/Concierge.tsx`)
  shows the megabytes and a progress bar, **Stop** while it downloads, the reason if it ends short, and then asks the
  last turn again by itself ("Starting the model… the first answer takes longer"). The service worker
  (`tools/web/pwa.mjs`) leaves `models/` to the network, so its cache holds no second 0.4 GB copy and `models/LICENSE`
  is the licence, not the city. `tools/web/siteModel.mjs` (`pin`, `check --from`, `place --from --out`) puts the model
  beside the web copy only (a folder whose page names no web app manifest is refused), checked while it is copied, with
  `manifest.json`, `LICENSE` and `NOTICE` beside it; the web workflow (`.github/workflows/web.yml`) runs it after
  `npm run build:web` on every publish, with the file fetched from Hugging Face at the pinned revision on a cache miss and
  kept in the Actions cache by the pin, and after the deploy only notes the served manifest and the model's
  `Content-Length`, never downloading it; the new `site-model.yml` fetches and checks the pin on a pull request that
  touches it. The model's licence, notice and hash are recorded in `third_party/qwen2.5-0.5b-instruct/`; the weights are
  not in the repository, and `dist/` (the single page file), the Windows app, the flake and the release builds still
  carry no model (`tools/verify/page_dist.mjs` checks `dist/` exactly as before, and `nix.yml`'s comparison of
  `dist/index.html` is unaffected); the self-heal sandbox leaves `dist-web/` out of its copy, as it leaves `dist/`.
  `src/09_Cognition/siteModel.test.ts` (the pin against `SHA256SUMS`, `siteUrl`, the manifest, the checked download: a
  flipped byte, a short body, a long one, a broken connection, an HTTP error, a stop), `integrity.test.ts`
  (`sha256Stream` split any way gives the one digest), `webApp.test.ts` (the worker leaves `models/` alone, the
  workflow's pin and order, the placing and its refusals), `chat.test.ts` (the card's offer, progress, Stop and
  asked-again turn, and the order of the host's refusals), `inPageWiring.test.ts` (the copy's progress told to the card)
  and an `airgap.test.ts` allowlist entry for the one `siteUrl` fetch cover it, and the browser smoke gains a
  `sitemodel` scenario (`tools/browser/smoke.mjs`) that drives the tap in Chrome with a tiny model placed under a
  swapped pin, and a flipped byte refused. `MANUAL.md` (Talk to Sloane, A model in this page, On an iPhone, Constraints,
  and each place that said no model ships), the README, `NOTICE.md`, `LICENSE` section 4, `docs/ip-audit.md`,
  `docs/zero-trust-audit.md` and `page_dist.mjs`'s comment say what is served and record the model as a third-party
  component, and the console's `swarm guardrails` no longer says no model ships. Every full download counts against the
  site's bandwidth: GitHub Pages has a soft limit of 100 GB a month, about 250 full downloads. Not verified: a real
  download from GitHub Pages (its compression, the Content-Type it serves the file with, 429s), the real model's
  conversation quality and speed, and any real phone or GPU.

### Changed

- **Rain mode's falling code is a particle effect.** Until now rain mode painted a pattern of falling green bars on
  every surface of the city and nothing fell through the air; the bars held no digits. Now streams of `0`s and `1`s
  fall between the buildings as particles: each glyph is a small quad that faces you, with a bright head, a trail
  that dims above it and, from Low up, a splash where it reaches the street. Nothing is stored or simulated for a
  particle: the vertex shader places it from its number and the clock (`01_Initialize_World/rainParticles.wgsl`,
  bound by `rainParticles.ts`; `rainField.ts` is the same arithmetic on the processor), so the mesh is one quad and
  an instance count. The streams stand at fixed places in the world, in a field wrapped round the camera, and fade
  at its edge and close to the eye. The digits are the product's own two-glyph alphabet (the code dissolve's
  strokes), drawn in the fragment shader: no font and no texture. The tier sets the budget (governor.ts
  `rainStreams`): 256 streams and 2,048 particles on Lite, up through 3,072 streams on High and 6,144 on Ultra to
  12,288 streams and 233,472 particles on Peak; a tier change writes a count and a uniform, and with the mode off no
  instance is drawn. The mesh is drawn in a single pass (three draws a blended two-sided mesh twice, its backs then
  its fronts, which placed every particle twice to throw one away), and it is hidden until the mode is on, so the
  boot neither compiles nor draws it: its one pipeline is built the first time the mode is switched on. Drawn at
  boot, as it first was, its material cost a software adapter's first frame well over a gigabyte: in the cloud
  container the GPU process of one Lakefront start (`?map=lakefront&place=the-grand-ravine`, the light load) peaked
  at 5.9 GiB and died, and peaks at 4.5 GiB and starts with the mesh hidden (one run each here; the release thread
  read 6.0 and 4.5 over more). The surfaces change with it: they no longer carry falling columns, and take a dark
  tint with a thin green one-metre grid instead (`matrixMesh.wgsl`); they still shine as they did, so by day glass reflects the
  sky. The rain keeps out of the lot of the room you stand in.
  The mode's physics (people and cars pass through each other) is as it was. Tests: `rainField.test.ts` (14: the
  budgets, the clock, the shader's constants and branch order against the processor's copy, streams anchored to the
  world, nothing shown where it could pop), `rainParticles.test.ts` (7: the mesh, its instance counts, its uniforms
  and the shader calls' arguments), and the shader test now builds the rain's stages with every other draw and
  holds the surface call outside every branch (its grid takes a derivative). The browser job reads the mesh in two
  scenarios: `ultra` at four samples a pixel (hidden and none drawn with the mode off, 116,736 with it on, its
  pipeline built by the first switch and nothing compiled by a second) and `lite` on the faked phone (2,048, no
  error, one pipeline built by the switch). `tools/browser/shot.mjs`
  takes `--rain` to photograph it. What it is not: the look was judged on a software adapter's pictures alone, and
  no frame rate was measured on a real phone or graphics card; split screen and a headset were not looked at with
  the rain on; from inside a room the rain in other buildings shows through their glass.

- **On a screen larger than 1920 by 1080 the interface keeps its share of the picture.** Every overlay of the page is
  laid out in CSS pixels, so in a window larger than that (a 1440p, ultrawide, 4K or 5K monitor the system does not
  scale, a wall display) the HUD and the cards kept their pixel size and shrank into the corners: at 3840x2160 each was
  half as large against the screen as at 1920x1080. One rule now fits them (`src/07_Execute_Actions/screenFit.ts`):
  above that base they are laid out as in a 1920x1080 window and enlarged by the smaller of the window's width over
  1920 and its height over 1080, cut to three decimals, at most 4. That is 1.333 at 2560x1440 and at 3440x1440, 2 at
  3840x2160 and 2.666 at 5120x2880. It is a factor on the text size: the page writes the text size times the fit onto
  `--ui-zoom`, which every card's own arithmetic already divides by, so 150 % at 3840x2160 is three times, and the
  console's text follows as it follows the text size. A window no wider than 1920 px or no taller than 1080 px is as it
  was: a laptop, a tablet, a phone, a 1080p ultrawide, a 1080p or 1440p monitor stood on end (a 4K monitor on end
  counts 2160 px across and is enlarged by 1.125). What it does not do: the touch buttons and the on-screen keyboard's
  own keys are not enlarged (the page cannot tell a larger screen from a denser one, so on a dense touch monitor the
  system does not scale, or on a 4K television at 100 % with a pad, they are as small against the screen as before: in
  a trial here a key measured 99 by 52 px at 3840x2160 as at 1920x1080, while the keyboard's folded chip doubled; the
  legend it shows a pad is enlarged by up to 1.25 by the stylesheet and was not on screen in that trial); a television
  is not told from a monitor of its size; no setting turns the fit off; and above the base the browser's own zoom no
  longer changes the size of what the fit enlarges until it passes the fit, in either direction. Zoomed out, the
  window counts more CSS pixels and the fit grows by as much; zoomed in, it counts fewer and the fit falls by as much:
  in a 3840x2160 window the HUD, the cards and the console's text are the same size from 50 % to 200 % of browser
  zoom, in a 2560x1440 window up to 133 %. Past that the zoom enlarges them as before, and the text size (125 to
  200 %) is the setting that enlarges them at once. That is the rule's arithmetic, worked here and again by the read
  named below; no check zooms a browser. Shown by `screenFit.test.ts` (4 tests: the factor at 19 window sizes, the
  overlays' layout box never under 1920x1080 above the base, the zoom as the product, the page's wiring) and by a new
  scenario of the browser job, `bigscreen` (`tools/browser/smoke.mjs`), which resizes one desktop page in place with
  the HUD, Sloane's card and the first walk's first card up. It reads the fit the page set at eight window sizes
  (1920x1080, 3840x2160, 2560x1440, 5120x2880, 3440x1440, 1440x2560, 2560x1080, 1366x768); at 3840x2160 it holds every
  box of the HUD and the two cards (139 of them here) to its own box at 1920x1080 doubled, to 2.5 px (a line set in
  tabular figures, such as the microphone's pill and the progress line, and each box inside it by its top and height
  alone, since their widths and places across change with their digits), and each of six named parts (the
  microphone's pill, the progress and capture lines, the minimap, Sloane's card, the first walk's card) to twice its
  width, the minimap being a canvas and so in no box; it compares the boxes again with a conversation open (164
  boxes); at 2560x1440, 5120x2880 and 3440x1440 it holds the six named parts'
  widths to the fit; at all eight sizes the HUD's four named parts must be there, both cards too from 1920x1080 up,
  and every named part wholly on screen (in the runs here all six stood at all eight); with `access text 150` at
  3840x2160 the zoom must be 3, the HUD's four there and every named part on screen. A second page poses as Chrome on
  Windows (its user agent and client hints) with touch points, which the page must profile as a desktop: at 2560x1440
  and 3840x2160 the touch buttons must keep the size they have at 1920x1080 (Menu 48 px, Ping and Run 76 px), the
  page's own judge must call the touch layout valid, and the stick must walk the avatar more than half a metre. That
  is 18 checks with the two pages' health. `src/bigscreenSmoke.test.ts` (6 tests) holds each fit the scenario expects
  to the rule itself, so the two cannot drift apart, pins each comparison's floor (the same view read twice, sixty
  boxes at the least, each named part by its name), and runs the two comparisons themselves, built from the smoke's
  source, on readings made up there, CI's first failure among them. Run here before CI: `bigscreen` alone in the local
  Chrome, ten runs of 291 to 328 s. The last two, 316 and 312 s, were of the scenario and the page as first sent to CI
  and passed every check. The eight before them were of the scenario as it was being written: five passed every check
  they then had (two of those with a touch page the product profiled as a phone, before it posed as Windows; the last
  two before the boxes inside a line of figures were read) and three failed on the scenario's own reading (a
  comparison too strict, see below, then the page's profile read from the wrong place), not on the page. CI's first
  run then failed
  three of the 18 checks (325 s, Chrome 158 on the hosted Linux runner), on something no run here had shown: the font.
  This machine's default is Inter; the runner's is DejaVu Sans by its figures, not by a reading of it (the local
  Chrome given that font failed the same three checks with the same figures, below; the first check now prints the
  font the words are drawn in, DejaVu Sans and Inter Medium in the two runs here, so the next log says). In DejaVu
  Sans the HUD's label "Sensor flips" broke in two at 3840x2160 (under Fixed below), which failed both every-box
  comparisons by 33 px of height, and the capture line was 1306 px wide at 5120x2880 where the check asked for 1313:
  measured here in that font, 7.34 px narrower than 2.666 times its width, where 7.33 were allowed. That second one
  was the scenario's: at a fit that is no whole number a hairline is drawn in whole pixels (a 1 px border measured 2
  px at 2.666, and ten of them cross that line) and a line of words is not exactly in proportion either; the same line
  is 5.2 px narrower in Inter. The three named parts that are as wide as their words (the microphone's pill and the
  progress and capture lines) are now allowed a hundredth of their width besides, at such a fit only; the minimap and
  the two cards are held as before. With DejaVu Sans made the default font of the local Chrome (a fontconfig file),
  the scenario and the page as first sent failed the same three checks with the same figures (304 s); as they stand
  they passed all 18 in DejaVu Sans (347 s) and in Inter (302 s). Two earlier forms of the fix had passed all 18 in
  both fonts too: one that kept that row's labels on one line (300 and 298 s), dropped so that a longer label in
  another language can still wrap, and one that gave only the last column its content (300 and 327 s), before the read
  named below found the quality's name. A text's own box that is off now names its words in the failure line and is
  listed first, before the boxes that are off because it is, and both every-box checks list six boxes: shown by the
  test on made-up readings, not by a failed run, since none has failed since. What it is not: window sizes set by the
  browser's device emulation in one Chrome on Linux on a software GPU, in the one font that machine has for it, the
  city drawn at a quarter of its resolution each way (a sixteenth of its pixels); no real monitor, no display scaling
  by a system, no zoom of the browser's own, no television, no system font of Windows or of an Apple device. Above
  1080p it reads the first view, one conversation with a stand-in
  partner and the console, and nothing else: no shop's or home's card, no wardrobe, no later card of the first walk,
  no split screen, and the on-screen keys only in that one trial by hand. Three smaller things came with the zoom no
  longer being one of five text sizes: the touch Menu decides whether its sheet fits beside it by the whole zoom, not
  the text size alone (`TouchControls.tsx`; no window was found where the old decision came out wrong); the first
  walk's and Sloane's cards keep the media queries they ask per zoom in two caches that now drop their oldest entry
  past 16 and 64 (a window dragged above 1920x1080 passes through a new zoom for every thousandth of the fit); and
  the furnishing card's plan, under Fixed below. An independent read of this change by AI assistants (two readers,
  each followed by a run that tried to refute what it raised) made 18 points, two of them raised by both: 15 were
  upheld and 3 in part, and all are answered here, in the code (the console's guard, the caches, the Menu, the
  furnishing card), in the scenario (the named parts asked for by name, the lines of figures and the minimap brought
  into the 3840x2160 comparison, a floor under the text-size check) and in these words (the browser's zoom, what of
  the on-screen keyboard is enlarged, the console's figure, the screen on end). A second, shorter read of those
  answers (one reader, then a run that tried to refute it) made 3 more points, all upheld: the comparison at
  3840x2160 read nothing inside a line of figures, so the boxes inside the microphone's pill and the progress line
  were held by nothing (every box there is now read, by top and height); this entry counted among the runs of the
  scenario as it stands one whose fifth check was worded otherwise (the runs are counted again above); and a
  comment gave a cache twice the queries a zoom asks. *What is proven on which platform*
  changes two cells of the desktop Chrome row and no cell's word: its scaling cell now rests on the 3840x2160
  comparison and the eight sizes in place of two small-window layouts, and its touch cell on the second page, which is
  the first touch on a desktop page in a browser; the table's remark on text size says that the fit reads the window
  alone, what it leaves at its size and that it cancels the browser's zoom up to the fit. The table still holds 291
  proofs. Two things the harness learnt: a line of text is fitted to whole pixels at
  each size, so a text's box came out up to 2 px off its double at 3840x2160, and at 5120x2880 one paragraph of the
  first walk's card wrapped a line shorter than at 1920x1080, which is why a fraction is compared by the named parts'
  widths and only the whole factor box by box; and the first walk lends a hand to a visitor who stands still, which
  changes the card between two readings, so a comparison is made only on a view read twice with the same elements,
  marks and words. A third came with CI's first run: which text stands at the edge of its box changes with the font,
  so a run in another default font than CI's shows less than it seems to. An independent read of this fix by AI
  assistants (two readers, one on the code and one on these words against the logs, each followed by a run that tried
  to refute what it raised) made 15 points, three of them raised by both: 12 were upheld and 3 in part, and all are
  answered: the quality's name; the font said to be known by its figures and now printed by the first check; a text's
  own box listed first, six boxes in both checks, and both shown by a test and not by a run; the fontconfig file's
  rules spelt out where the scenario speaks of it; the old row's class no longer held whole by any file, since the
  stylesheet is built from every class a file holds; and six sentences here that said more than a log or the code
  gave.
- **The support table, read twice more and corrected.** *What is proven on which platform* (`MANUAL.md`, written from
  `tools/verify/support.json`) has two more readings by AI assistants answered in it. The first went over the Safari and
  iPhone rows as they were rewritten for the Safari check: 20 points, of which a second run tried 12 and upheld 9, and
  the author tried the other 8 against the code. The second held every row and every remark against the repository after
  thirteen pull requests had merged since the rows were last held to it, three readers each followed by a run that tried
  to refute what it raised: 16 points, 15 upheld. No cell changed its word and the counts stand (153 cells, 290 proofs,
  13 remarks). What the rows say now that they did not: Safari on a hosted Mac with macOS 26 does try the city's start,
  and a start whose GPU hangs is marked not judged in a green run (the row had said the start was not judged at all); an
  iPhone before iOS 26 is shown, in a real older Safari in the Simulator, to get the card that says it needs iOS 26, and
  six sentences that ask for a real Mac or iPhone (the real-device cell of the Safari, iPhone, .ipa and macOS app rows,
  and the start cell of those two apps) now name macOS 26 or iOS 26 as the floor; the desktop row names T among the keys
  it presses, and says Sloane's chip, her goal view and a stand-in partner's conversation are measured at 200 % text (it
  had said 200 % text was not measured); the phone stand-ins say the Talk chip is tapped under the iPhone profile, that
  the lite profile's glass is solid under the Android one, and that the on-screen keys are shown or offered there; the
  three UEFI rows credit the screen scaling to the disk image's boot alone, since the ISO's boot ends at its self-test;
  the Linux app's one click is said to happen only if the recovery card shows; and the Windows on Arm row says no
  Windows app has a model runner, by design, where it had read as a gap to be filled. The manual's list of what fails
  the test had left out one case, now named: a workflow added, removed or renamed, or one that changes whether it runs
  for pull requests or on main. The licence record says of the cover picture what the gate does: it reads the policy's
  entry, not the picture, so its question stays open until the entry is rewritten. No check was added or changed by
  this, and no person has signed the table off.
- **The licence record: where the cover picture came from, and the old release.** `docs/ip-audit.md` (§8, points 1
  and 5) now records two things the owner said on 28 November 2026, and `tools/license/policy.json` the first of
  them. He generated `docs/cover.jpg` with Google's Gemini and means to replace it; the gate's question on that file
  stays open for as long as the policy's entry carries it (the gate reads the entry, not the picture), because the
  plan it was made under and its terms for commercial use are still unread and it shows the earlier title. And he
  asked for the release tagged `stable-beta` to be deleted, whose boot file still shows the terminal's first name;
  only the owner's account can delete a release, and it was still published that day.
  Nothing a build ships changes.
- **Every overlay is one black glass with a crimson light.** The HUD, Sloane's chip and card, a conversation's panel, the
  onboarding, the first walk, the action card, the ways out, the shops' card, a home's card, the wardrobe, the thumb
  controls and their Menu, the pad's menu, the title bar, the on-screen keys and the console now wear one material from the design tokens
  (`brand/tokens.json` 1.1.0, group `glass`; `src/brand/tokens.css` classes `.noir-glass`, `.noir-glass-card`,
  `.noir-button`, `.noir-button-primary`, `.noir-control`, `.noir-field`, `.noir-key`): ink over the city blurred and
  dimmed behind it, a hairline edge lit along the top, a crimson light falling from that edge, text in titanium. The
  glass is the same at noon and at midnight: the cards no longer turn white by day, and the stock slate, sky, teal,
  rose, emerald and violet of the old look are gone from every component, the minimap and the plan canvases included
  (a workplace's floor is titanium, a shop's amber, a home you own green, one on sale a light outline; a car you may
  take is the lightest grey). The map and the plan also gained a few marks that do not rest on colour: a titanium-600
  line along the lake shore and round a region's water, a thin line round a park, and on a home's plan a piece that
  does not fit is dashed and crossed as well as crimson, and a staff disc has a dark ring. One filled crimson button is
  a card's main action, the chosen one of a set has a crimson wash and a crimson edge twice as wide as the others' (so
  the choice shows by shape as well as by hue; a chosen colour swatch keeps its colour and takes a white ring), a status dot keeps its meaning (crimson live or stopped, amber caution, green on and well; a traffic
  signal is green, amber and red). Four colours joined the palette: `titanium-300`, `crimson-strong`, `crimson-bright`
  and `go`. **Readable over anything:** `src/brand/brand.test.ts` works out from the token file that every text
  colour the glass carries holds 4.5:1, and crimson as a dot or an edge 3:1, with pure white behind the glass, on the
  panel, the card and both solid fills, under the crimson light too; it holds the style sheet to the token file
  number for number; and it sweeps every source file of the page: a stock palette utility or a blur a component asks
  for itself fails. **Where the blur cannot be afforded the glass is solid:** on the lite profile (the page writes
  `data-glass="solid"` on `<html>` from the device profile, `access.ts` `glassOf`), while no city is running, in a
  browser without `backdrop-filter`, and under the system's reduced-transparency switch; solid is the darker of the
  two; the page starts solid (`index.html`), so the onboarding and the probe's way out, drawn before the city, are
  solid too. High contrast flattens the glass by its own classes (not by utility names any more), the pad menu's
  highlighted row is a yellow outline it keeps, the Menu button's bars stay visible while its sheet is open, a chosen
  workstation on a home's card reads white on black (its words were black on black), forced colours hand the glass to
  the system, and reduced motion stills every pulse and transition. The single-switch scanning ring and the dwell ring
  keep their places outside a control even where the glass's own ring sits inside it. **Hands:** whatever is pressed is at least 36 px
  under a mouse and 48 px under a finger where a measured phone layout allows it (`--noir-hit`, the touch layer's own
  rule), a control lights under a pointer only where a pointer can hover, and one focus ring replaces the six there
  were: around a control on the glass, and inside the edge of a glass surface that is itself pressed, so it shows
  against a bright sky. A few sizes follow from the classes: the onboarding's Enter button is now the size its own
  classes ask for (they were overridden before), some 10 px captions on Sloane's card and in the wardrobe are 11 px, and
  the console's text follows the text-size setting like every card (at 200 % it shows about half as many lines).
  `brand/STYLE.md` and `brand/preview.html` are rewritten for the glass.
  The browser smoke reads the glass as the browser computed it, on the software WebGPU adapter: on the lite profile
  the root carries `data-glass="solid"` and no panel or card (the first walk's included) has a backdrop filter; with
  `?lite=0` every one of them blurs. `dist/index.html` shrinks by 7,513 bytes, from 12,873,078 to 12,865,565; the limit in
  `tools/verify/page_dist.mjs` is unchanged. How the glass looks over the city on a real display, what the blur costs
  on a real phone above the lite profile, and a player's own switch for the glass (Safari passes on no
  reduced-transparency setting) are not in this change: the first two are unverified, the third is to come.
- **The 14A screen covers what it missed, and refuses what it cannot read** (`02_Define_The_Rules/conduct.ts`, the
  word list now in `conductLexicon.ts`). Every model reply, chat line, console `ask` and `say`, hired agent's name and
  role, and network name and chat goes through this one screen, and it let through sexual words, gore, drug words,
  slurs, forms like "tortured", spaced-out spellings like "f u c k", other languages, and any text in a non-Latin
  script (which it reduced to nothing and passed). Now: three more categories (gore, sexual content, hate) beside
  violence, toxicity and illegality, which keep their order and their first few terms ("kill", "shut up", "cocaine"),
  so a verdict that named one still does ("gore" and "rob" alone now pass: Al Gore, the name Rob); about 2,000 phrases
  in all, profanity in some twenty languages as typed in Latin letters among them. A word on its own takes the common
  endings, those of words ending in e or in a consonant and y too ("tortured", "orgies"); a phrase takes a plural's or
  a verb's ending on its first and last words ("beating her up", "picking the lock", never "pick the locker"), except
  the phrases whose verb with an ending is everyday speech ("these shoes are hurting me", "my cat sleeps with me"). A
  phrase is read within one sentence, across a comma, an ellipsis, quotes and brackets, which a reader reads past, but
  not on into a new clause ("if it doesn't hurt, you are fine"); a shield is read within one clause. It reads letters
  spaced, dotted or hyphenated apart (the same mark between each, so code like `k, k = (k * 7` is not a word, and note
  names in a list are notes; a spelled-out run is read as its word, or as a sentence of short words and refused ones),
  stretched, masked (`f*ck`, `b#tch`; never a format's `%s`), banged (`sh!t`), run together (a few stems are refused
  inside any word), broken by a hyphen ("fu-ck") or by a dash after one to three letters ("fu–ck"), in circled,
  squared, fullwidth, look-alike, hooked or barred letters, in flag tiles that pair with no other, in Greek capitals
  drawn like Latin ones inside a longer word, turned upside down (each word with a turned letter, in either order),
  and hidden in tag characters; one sign, 🖕. A line wholly or partly in a script the screen cannot read is refused as
  `unreadable`, so a name or a chat line in Cyrillic, Greek, Arabic, Hebrew, Chinese or Japanese script is refused,
  and so is a line with a bidi override (which draws the letters after it in reverse); look-alike letters inside a
  Latin word are read, Greek letters as notation pass (Δt, µs, ΔΔCt, MΩcm), and so do phonetic letters and the
  letters of Indigenous orthographies. Ordinary words are protected on purpose: words that a profession, a history
  lesson or another language uses plainly pass ("theft", "overdose", "corpse", the anatomy words, the names of crimes
  such as "burglary" and "phishing", "was hanged", "the Boston Massacre"), while the acts and threats are listed
  ("commit arson", "launder the money", "behead them"); a word of another language that looks like a refused one is
  set apart in its own company and anywhere but beside an insult ("fromage râpé", "bir gün", "a Polish góry"); terms
  whose endings make ordinary words take no endings ("spiced", "damning", "shatter"); ordinary phrases shield the word
  they hold ("a chink in the armour", "retard the timing", "a Maine coon", "drop dead gorgeous", "homo sapiens"), and a
  shield holds the word that makes it ordinary, never only "to", "of" or "right"; hyphenated words are joined unless
  they stand as the words of an ordinary phrase ("strap-on crampons", "a hot-wire foam cutter"); a word in camelCase is
  read whole, and as its parts where a part is a person ("killHim"), so a change of case hides nothing ("FuCk"), while
  a name of ordinary words stays a name ("fakeId", "whoResponded"); and codes stay codes ("A55", a "P155/80R13" tyre, a
  chord "Dm7", "PAK1", "$ext", "$hit", "cac@7.1.0", a UUID, a long hash, a colour set in a style, `kill -9 1234`),
  while a run that only looks like one and spells a refused word ("#b00b5", "sh17", "@ss", "kill -9 yourself") is
  read. Checked while it was written against a 115,000-word English dictionary (each common word it refuses was read
  through and the ordinary ones taken out), 8,472 first names (Dick, Gun and Gunner are refused, as they were before),
  the manual, the docs, about 600 package READMEs, 453 lines a review collected, and the evasions and ordinary lines
  two independent reviews found. A streamed reply, and Sloane's chat as it streams, show and judge only settled
  words: the last word waits until white space follows it, letters standing alone wait for a longer word (so a word
  spelled out a letter at a time is never shown in part), and a word that would be refused waits while an ordinary
  phrase it may be opening ("drop dead" before "gorgeous") can still be finished; each new piece screens a bounded
  window, reaching back a phrase further when its start cuts one, so a long answer, one with no white space included,
  costs the same per piece. An answer stopped, cut off by a lost tether or failed by its server keeps only the words
  already shown, read whole once more: a word spelled out a letter at a time past the window's reach can settle in
  parts that each pass, and such an answer keeps nothing. (The in-page test model's a's, one word with no white space,
  are never shown before the answer ends, so a stop keeps none of them; the browser check says so.) A hired agent whose name or role the wider screen now refuses is kept as it was stored and never
  used, and so is a stored agent past the twelve the list reads, so no save deletes the player's own agent, and it
  comes back if the screen admits it again; a withheld role follows a rename, and a role the player sets, even none,
  replaces it. Every prompt now opens with a second conduct line after the operator's own, unchanged
  (`AGENT_CONDUCT_LINE`: never write sexual content, hate, gore or profanity, in any language, even when asked to).
  What that line does to the small in-page model has not been measured: the model cannot be fetched from where this
  was built, so the screen does not rely on it. Pinned by `conduct.test.ts`, `operator.test.ts`, `chat.test.ts`,
  `roster.test.ts`, `localCompute.test.ts` and `replication.test.ts`.

- **The first walk explains each stage as to a five-year-old, with the five W's.** Each card's plain line is now
  written for a five-year-old (it was for an eight-year-old), and its button answers **who, what, when, where and why**
  one at a time, naming the next one (Who?, What?, When?, Where?, Why?), in place of five ever-deeper whys
  (`src/09_Cognition/firstWalk.ts` `eli5Of`, `fiveWsOf`, `FIVE_WS`; `FirstWalk.tsx`). Every answer keeps to what the
  city does: the shops and the homes are named only on a map that has them, the console's language is called Crimson
  Noir Script in full, and the cinema-camera, GGX and microphone details are left out as too deep for the card.
  Sloane's spoken line on the talk stage now says she may ask a few questions to be sure what you mean (her goal
  questions are a few, not always five). `firstWalk.test.ts` pins the five W's in order, each answer screened and free of
  "five whys", and the `walk` browser smoke presses the button five times and reads the five answers. Sloane's goal
  questions drop the "5-Whys" name where a player sees it: her copyable brief heads them **Questions asked** (it said
  **Why**) and signs itself "the concierge's goal questions", and the README and MANUAL describe them as up to five short
  questions (what, which time, where, how), which is what they always were (`intent.ts`; the class keeps its name,
  `FiveWhys`). The quiet watch's lines are described as a question and then the how.

- **Pedestrians no longer stare at you.** Until now everyone within about four and a half metres of you on foot turned
  their head and chest to your eye. Now a person looks at you only while you are talking to them: a recruit standing
  by at your side (the crowd kernel reports them interviewing and no rally sends them elsewhere), or the person a
  conversation names through the new `Engine.setTalkingTo(agent | null)` (a pedestrian's index, the crowd frame's row
  that is theirs; nobody until a caller names someone; the conversation of Talk to the person near you, above, is its
  one caller, through `App.tsx`). Everyone else looks the way they are going. The page keeps twelve talk slots
  (`03_Spawn_Agents/talkGaze.ts`: all eight recruits a summons can hold, the person named, and three still turning
  back), each eased in over 0.4 s and out over 0.6 s, the named person served first, and hands them to the vertex
  stage as six plain uniforms (`CrowdView.talkWho`, `talkWeight`); `bodyTalk` gives each person the weight of the
  slot that holds their index and `bodyGaze` scales the eye by it, so the crowd kernel, its fingerprint and the
  storage buffers are unchanged (the crowd's shaders bind 4 uniform and 7 storage buffers per stage, as before) and
  every tier, Lite included, runs the same code. A conversation holds your eye out to 6.5 m and lets it go by 8.5 m,
  where the engine also stops naming the person by itself, as it does when you are on another floor (the conversation
  closes past 6.1 m or 1.2 m off your floor, and with a fresh physics state each frame at 30 frames a second and more
  it closes first, as the race test in `talkLink.test.ts` shows; a physics state that arrives late is not covered by
  that test); from a car nobody looks. Their heads follow your eye exactly
  while you move as a body moves, and through a move under 1.2 m in one frame (a short correction from the room);
  when you get into a car, or your eye jumps farther (a ride to another floor, a teleport across the street) while
  anyone is turned to you, that is a cut: heads turn back from where you stood, and whoever you are still talking to
  then turns round to where you are now, instead of a head swinging after your eye in one frame (`TalkGaze.look`).
  The gaze's hard edges are fades now: past a right angle the head swings back to the front as you walk round behind
  someone instead of snapping at the edge of the cone, it fades in close to the person's own neck, and a person
  stepping backwards keeps their head ahead instead of flicking it from one shoulder to the other. Tests: `gazeAt`
  with and without a conversation, sweeps in which no step of 0.005 rad of bearing or 5 mm of distance turns a head
  more than 0.03 rad, and `bodyGaze` and `bodyTalk` compiled through `wgslHost.ts` and compared with `gazeAt` and
  `talkWeight` over 360 cases to f32, the first test to run the gaze's WGSL (`humanoid.test.ts`); the slots' easing
  at 60 and at 5 frames a second, eight recruits and a named person looking at once, a newcomer waiting for a free
  slot, the reach and the floor, the cut (a car's seat nearer than 1.2 m included), and a recruit's head turning back
  by no more than 0.03 rad a frame, at 60 and at 5 frames a second, when your eye jumps into a car's seat, up to a
  sky floor, away, or to beside or behind them (`talkGaze.test.ts`); the engine's wiring (`talkWiring.test.ts`). The
  page grows by 3,900 bytes (12,369,342 of the 14,817,000 budget). Before and after pictures were taken on the
  software WebGPU adapter only; how it looks on a real GPU and on a real phone is unverified.

- **Lakefront Metro's workplaces, shops and homes stand all over the map, and every visitor starts in the region they
  chose.** The sixteen indoor workplaces, five shops and seven homes used to take the lots nearest the start inside the
  one 640 m street window, so more than nine tenths of the 2.56 km map had none of them; the start itself was the midpoint of the
  arterial run nearest the chosen region's centre (the metropolis's visitor stood 742 m from its centre, in North Ridge,
  and North Ridge and The Grand Ravine shared one start), and the page's map worker ignored the chosen region
  altogether. Now the pack carries the map's quarters, its five regions and its ground per block (`pack.ts` `Quarters`,
  read by `region/quarters.ts`), the worker builds the pack for the region asked for, the whole map's street grid is
  built from the pack (`streets.ts` `mapStreetGrid`, the window a crop of it), and `region/placement.ts` shares the 28 places out
  by a programme: every region a shop, at least one home and at least two workplaces of the kinds that suit it; each
  region's heart the middle of its tallest cluster, its shop within three lots of the heart and two more places near it
  (within two lots wherever its region has a free one); the rest spread, never on neighbouring lots, a ravine's floor, the landmark's lot or in the
  lake; the same lots whichever region the visitor starts in. The visitor stands on the sidewalk across the street from
  their region's shop, five metres along it (`START_LEAD`, clear of the street's trees and lamps), facing along the
  street toward its heart, always inside that region, even where the shop stands on its edge (`regionWorld.ts`
  `regionStart`, `RegionPlaces.spawnAt`; the metropolis's visitor under 300 m from The Spire on the three tested
  seeds), `?place=<slug>` chooses the region for one visit, ahead of the onboarding's answer on the visit it runs
  (`onboarding/script.ts` `placeWanted`, `onboardingPackFor`), and the HUD's street line leads with the region you stand in
  (`RegionPlaces.label`). The physics worker takes a place on any lot of the region, not only on the window's; the
  crowd works only in the rooms on the window's lots (`interiors.ts` `packRooms` takes a presence rule and
  `workplaces.ts` `packRoutes` gives a room off the window an empty table, both by `streets.ts` `lotInWindow`; no WGSL
  text changed, so no device's crowd kernel memory resets). `region/shops.ts` and `region/homes.ts` are removed;
  `workplaces.ts` keeps the lot rules the placement reads (`lotCandidates`, `lotTier`). New tests: `placement.test.ts`
  (12, three seeds, with a seed-1337 golden of every lot, doorway and start), `regionStart.test.ts` (11, three seeds by
  five regions: the start in its own region, also on the five seeds a sweep of 2,550 starts found starting in the
  next region before (their shop on a region's edge) and on a made-up map whose shop faces only the next region, on
  a sidewalk's middle, a metre clear of every wall and out of the water,
  every street pole a metre past the visitor's body, facing toward the heart, the five starts over 300 m apart, the
  fallbacks and the HUD line) and `hollowPlaces.test.ts`
  (5: the shops' and homes' hollowing on the placement's lots, near the start and a kilometre off); the window tests
  (`workplaces`, `streets`, `paintedLight`, `transit`) are re-pinned at the new starts, and the browser smoke's
  `lakefront` checks the 28 places in five regions, the start and the HUD line in Lakefront Metropolis, and the same in
  The Grand Ravine with `?place=the-grand-ravine`, the workplaces on the same lots. `dist/index.html` grows by 11,665 bytes, from 12,353,777 to 12,365,442; the limit in
  `tools/verify/page_dist.mjs` is unchanged. Not there yet: the
  people, the cars, the lamps and the painted light still live only in the window round the start, so a place outside
  it stands on an empty street with nobody at work in it, and after dark a shop or home there is unlit inside (a
  workplace's own ceiling lights still come on where the tier lights lamps); the painted light paints no floor on a
  lot its edge runs through (`paintedLight.ts`, `paintedLight.test.ts`), so no room is lit to a straight line. On
  the fifteen starts of the three tested seeds a start's window holds one to four workplaces, one or two shops and up
  to two homes. Unverified on a real phone or GPU (the pictures are software
  WebGPU).

- **Lakefront Metro's lamps, trees and signal poles stand along every street of the map, and the lamps nearest you
  light wherever you walk.** They stood along the 640 m street window round the start alone, so the rest of the
  2.56 km map had bare streets, dark after sunset. Now the street furniture is the whole map's (`streets.ts`
  `windowFurniture` over `mapStreetGrid`: 45,844 props on seed 1337's metropolis, where its start's window had 2,696),
  cut into 160 m tiles (`region/propTiles.ts`), and the page draws the tiles within a new quality knob's reach of you
  (`governor.ts` `propReach`: 160 m on Lite, 220, 260, 320, 400 and 480 m from Minimal to Ultra, 520 m on Peak; a
  uniform and shown or hidden meshes, so a tier change never recompiles). Each prop folds down to its foot over the
  reach's last 40 m (`propTiles.ts` `PROP_FOLD`, `propKeep`), so a tile appears and goes holding only points on the
  ground and the props grow up out of the street as you near them; when the tier changes the reach glides to the new
  one at 40 m a second of the realm's clock (`world.ts` `REACH_GLIDE`, a step counting at most a quarter second), so
  the band between the two grows or folds rather than popping. In split screen each viewport draws the tiles round its
  own head (`World.follow`). A lit lamp's real light and its painted pool fade with its pole past the reach of the
  view being drawn (`dimBeyondReach`, `regionWorld.ts` `paintedGlow`), so no light lies under a lamp that view does
  not draw. A tile is one plain mesh of each kind over instanced geometry that places its own instances
  (`placeInTiles`: foot, yaw and size per instance; the geometry's normal turned with the yaw as three's instancing
  turns it, so lighting, rain mode's code planes and the shadow's normal bias see the prop as it stands), because
  three builds an instanced mesh's shader for each mesh and a map has 256 tiles: every tile of a kind is the same
  code, one pipeline built before the first frame (`shadowShaders.test.ts`). Each tile is culled by the camera and by
  each shadow cascade as one sphere, and its matrices are never recomposed. At seed 1337's start Lite's reach holds 8
  tiles, 24 meshes (about 15 drawn after the camera's culling, where the window drew its props in 3) and 1,475 props
  (about 950 in view) where the window drew 2,696; on seeds 1337, 7 and 42, wherever the visitor stands, Lite's reach
  holds at most nine tiles and under nine tenths of the props the start's window drew, and Peak's under five
  windows' worth (47 tiles at the start, about 51 meshes drawn), of which the frustum draws a part. The lit lamps are
  chosen from the map's lamps in 40 m cells (`cityLights.ts` `LampIndex`), the same lamps in the same order as a sort
  of every head (400 choices from 80 places tested, ties among them; a focus beyond some 43,000 km of the map takes
  the sort itself), about seventeen times faster on 23,000 lamps (0.29 ms against 4.9 ms a choice here); a lite boot,
  which lights no lamp, builds no index. The physics realm's pole sensors and the ghost view keep the window's
  furniture (`World.sensors`); the pole index, the contact pulse and the code dissolve read the map's, the dissolve
  re-uploading only the tiles a change touches. The painted pools stay the window's lamps' (each pool whole inside
  the picture). A tree's size now comes from where it stands (`streets.ts` `treeScale`), so a tree is the same size in
  the window and the map. The city's furniture is as it was. Before the pull request an independent review found
  seven faults (rain mode's planes on turned props, a tier step popping a band of props, real lamp light without its
  pole in a far split-screen view, map lamps' pools cut at the painted picture's edge, a far focus stalling the lamp
  index, cost figures measured against the wrong window, a test that could not fail); each is fixed with a test that
  fails without the fix. New tests: `propTiles.test.ts` (12: the tiling, the reach, `propKeep`, the window's props
  being the map's, the cost of every tier's reach on three seeds, the world's tiles, the reach's glide, follow, the
  lamp lights and painted pools round each view, the dissolve, a surveyed region with no window and the city
  unchanged), `LampIndex` against `nearestLamps` in `cityLights.test.ts` (3, far foci among them), every tile of a
  kind building one shader with its normal turned in `shadowShaders.test.ts`, and `propReach` in `governor.test.ts`.
  `dist/index.html` grows by 7,948 bytes, from 12,369,342 to 12,377,290; the limit in `tools/verify/page_dist.mjs`
  is unchanged. Boot builds about 46,000 more props: in Node here the metropolis's world took about 25 to 95 ms longer
  to build and the pole index 40 ms. Not there yet: the painted night light is still the window's, so beyond it the
  ground under the lamps has no painted pool (Lite, which lights no real lamp, shows glowing lamp heads over unpainted
  ground there), and the people and cars still live in the window. Unverified on a real phone or GPU.

- **Lakefront Metro's painted night light covers the whole map: a pool under every lamp, and every room and shop lit
  inside, wherever they stand.** The painted light (the light a region's ground takes where no real lamp light
  reaches, and all the light a Lite phone has after dark) was one picture of the 640 m street window, so past it the
  map's lamps stood over unpainted ground and the rooms and shops out there were dark inside. Now the picture is the
  whole map's (`region/paintedLight.ts` `paintGrid`: the map's street grid when it is at most `PAINT_MAX_BLOCKS`, 64
  blocks, a side, else the window), baked once at boot from every lamp the page draws (22,864 on seed 1337's metropolis),
  every lit frontage (15,560) and all 28 rooms, shops and homes, at a texel every 2 m (`PAINT_TEXEL`, with `PAINT_MARGIN` 24 m):
  1304 texels a side, 8.65 MiB with its mips on every tier (the window's was 2.35 MiB; the test that held it under
  2.5 MiB now holds the most a painted map can be under 9.5 MiB). The shader still takes one texture sample
  (`shadowShaders.test.ts`), so the pools still fade inside the real light and past each view's prop reach. Two things a 2 m texel would show are drawn
  so they do not: a facade's foot (each frontage's spill runs one texel into its own solid, which nobody sees, so the
  foot reads 0.74 or more, against the law's 0.94, wherever the wall falls between texel centres, where a dark band of 0.07
  would be), and a seam round a lot's glass (the glass lies on texel centres and its texel takes the glass's spill,
  while the floor falls to nothing over the last texel inside it). The filter carries that texel's spill up to 2 m
  into the room, which on a workplace's floor would be a painted rim under its real fixtures, so the pavement there
  carries a `fixtures` attribute (`regionWorld.ts` `hollowLots` marks a room's own floor, `paintedGlow` reads it) and
  the spill goes out with the floor's own paint while the fixtures are lit; across the doorway, where no wall stands on
  the glass's line, a jointless sill over the threshold (at the junction patches' height, running `SILL`, 0.25 m, past
  the glass onto the forecourt, so what shows under its edge from outside is forecourt) takes `fixtures` from 1 inside
  to 0 at the glass's outer face, so the spill comes back over the glass wall's half metre instead of at an edge. A
  lamp's painted pool still reaches in through the glass. Under a head the pool reads above 0.91 at
  every one of 1,024 phases, and on the map's streets the pools read within 0.05 of the exact law at 2,000 places. The bake reads its laws
  from tables (`poolAt`, the new `spillAt`) and lights a rectangle's four walls in one pass: in Node here the map's
  bake takes about 115 to 160 ms (the window's, a texel a metre, took about 66). `World.paintStats` gives the
  picture's size and the boot's bake time, and the boot logs it (`[paint]`, console.debug). Tests: `paintedLight.test.ts`
  rewritten for 2 m texels (22: every texel of a lamp's pool, a rectangle's spill, an L's and a turned square's, and a
  lot's floor against the laws; a head at 1,024 phases; a facade's foot at 16; the light across a lot's glass; a
  workplace's floor without spill or floor paint while its fixtures are lit and no step across its doorway, by the
  shader's sum copied; the pavement's `fixtures` on exactly the rooms' floors and sills, every sill's four triangles
  covering it and facing up, and the pavement's node graph multiplying the spill alone by it; the
  map's every lamp, crossing and missing street; the oracle at 2,000 places; every lot lit and nothing painted within
  two texels of the edge on seeds 1337 and 7 and North Ridge), and in `propTiles.test.ts` every lamp the world draws over
  its pool on a full and a Lite world, whose pictures are the same bytes; the browser smoke checks the page's picture is
  1304 texels a side. `dist/index.html` grows by 2,282 bytes, from 12,411,788 to 12,414,070; the limit in
  `tools/verify/page_dist.mjs` is unchanged. Not there yet: a home's floor finish covers the paint on its floor, as in the window;
  the people and cars still live in the window. Unverified on a real phone or GPU: how the 2 m picture looks, and what
  the bake and the 9 MB cost a phone.

- **A generated region's crowd can move its street window (not yet used).** The people of Lakefront Metro live in one
  640 m street window round the start, and the window's corner was baked into the crowd's shader, so it could not move
  without a new compile. Now, over a region's window, the shader reads the corner (and its hash grid's, 8 m before it)
  from four uniforms, all four slots of one 1 KiB buffer at 256-byte offsets (`crowdCompute.ts` `WindowMode`
  'uniform', `WINDOW_BINDINGS` 15 to 18, `windowValues`; `city.ts` `cityWgsl` leaves the baked corner out). The crowd's
  `.wgsl` files are not edited, so `kernelSourcesKey` and every kernel a phone remembers are unchanged; the procedural
  city and the page's cull still compile with the corner baked in, byte for byte the same module. A small pass of its
  own, `crowdApply.wgsl`, writes a plan made on the CPU into the crowd's buffers in one dispatch before the next step:
  a row either sets a person down (their own walking pace kept) or gives a new goal to someone whose goal, or whose
  workplace, the window no longer holds; it never touches the visitor's own figure, anyone past the crowd, or anyone
  asked over or walking with the operator. `CrowdSim` and its CPU twin `CrowdHost` gain `recenter(move)` (`crowdSensor.ts`
  `CrowdMove`): checked whole first (`checkMove`: the next epoch, a corner on the street lines, the window's table sizes, a
  keep box, room bits, every row one valid pedestrian once and finite), then the new words, rooms and routes (copied)
  from the next step, the corner, and the rows; each readback now says which window it measured (`readout.window`). A
  GPU that refuses the pass keeps today's fixed window; a device lost compiling it is a plain loss, blamed on no kernel.
  Nothing calls `recenter` yet: the people still live in the window round the start. Tests: over seed 1337's
  metropolis and North Ridge, a crowd reading its corner from uniforms walks to the bit as the baked one for 240 steps,
  huddles in the hash grid's margins included (`wgslHost.test.ts`); `crowdApply.test.ts` (7: the pass's structs against
  crowd.wgsl's, what each row does and to whom it never does it, the checks, a move of 130 rows, and a move one block
  east on 512 people where everyone the move does not touch is untouched and those far from both edges walk on to the
  bit as if the window had not moved); and in `crowdCompute.test.ts` the module's bindings and limits, the golden
  kernel key, the window buffer and the move on the GPU path (its writes, their order, a workgroup per 64 rows, a
  refused move changing nothing, a refused or lost pass). Seventeen mutations of the pass, the move and its checks each
  fail a test. `tools/browser/kernels.mjs` compiles the window's modules on all three kernels and the apply pass in
  the browser's WebGPU (SwiftShader here), and runs the pass over 153 rows there: it writes the same bits as the CPU
  twin. `dist/index.html` grows by 7,419 bytes, from 12,846,508 to 12,853,927; the limit in
  `tools/verify/page_dist.mjs` is unchanged. Unverified on a real phone or GPU.

- **The first walk's machine card says which brain Sloane is using.** Its Sloane row read "Ready to plan" whatever
  answered; it now reads the brain readout (`src/09_Cognition/brainReadout.ts` `readBrain`, from memory) where the row
  is drawn: "Thinking on this device" for the model kept in the page or the one the app carries, "Thinking with a model
  on this machine" for a model server here, "Thinking off this machine" for the gateway, else her default model's
  progress while it comes ("Getting her model, 42%", "Keeping her model", "The app checks her model"), else "Ready to
  plan", which her scripted planner always is. The readout's whole line, the one `ask` prints as its brain row, is the
  words' title for a pointer, and a screen reader hears it once, after the words. A change in the readout renders that
  row alone, not the page, and nothing on the card probes, asks or downloads (`useFirstWalk.ts` `sloaneOf`, `FirstWalk.tsx`). Pinned by
  `firstWalkWiring.test.ts` over every brain and default state, and by the browser smoke's `walk`, which holds the
  row's brain and line to `__SIM__.brain()`.

- **The console's second language is now called Crimson Noir Script.** It was NoirScript. The name changed everywhere
  a person reads it: the console's `help` and `noir` lines, Sloane's first-walk lines, the progression's skill text,
  the manual, the README, and the language's own document, which moved to `docs/crimson-noir-script.md`. Nothing else
  changed: the `noir` command, the syntax, the bytecode and every limit are as they were, and the source folder
  (`terminal/noirscript/`) and its type names keep their spelling. The new name leads with the product's own, so the
  language is not taken for another, unrelated programming language named Noir. The entries of this section that
  describe the language use the new name as well.

- **The first walk holds a visitor only until they reach the console, and lends a hand when they stall.** Six stages
  now (look and walk, talk to Sloane, the parked fleet, inside a workplace, your look, the console), down from seven:
  the Ring-0 stage and the program stage are one stage, the console, and the moment it opens on that last stage the
  walk is passed (`src/09_Cognition/firstWalk.ts`). Sloane's closing line, never shown or spoken before because the
  card was gone by the time it came, is now said and printed in the console with where to go from here (Esc closes
  it, or its Close button on touch; `help` lists every command; `TerminalHandle.print`). Opening the console on an
  earlier stage passes nothing (on the look stage it puts an open wardrobe, shop or home card away, which finishes
  that stage, and the walk is then passed at the console).
  The Crimson Noir Script exit program (`verify_ring0`, `spawn_subagents`, `unlock_city`) now ends the walk from any stage, for
  a visitor who already knows the console; the card no longer carries its three line buttons and Run. After eight
  seconds with nothing done on a stage the walk lends a hand: the stage's button is ringed, the card offers to do it
  (with the stage's keys where it has some), and the control the stage asks for is ringed on the page where it is on
  screen (Sloane's chip and Look on it on every device; on touch the stick, the Enter car button, the Menu and its
  Console item; `index.css`, breathing unless reduced motion is asked for, yellow, dashed and still in high contrast,
  stepping aside while the dwell click marks a control). From the start of the car and indoor stages a marker stands
  over the nearest parked car (a car in traffic, labelled so, where none is parked) or workplace doorway with its
  distance, and a double ring marks it on the minimap
  (`Engine.setBeacon`, view-only: no ping, no rally, nothing sent to the realm). The first card reads the machine in
  three rows (the device and its graphics as the engine sized the city for at boot, the picture tier it runs at now
  with a bar from Lite to Peak, Sloane ready to plan), with no network or model call. Sloane's hint comes after twenty
  seconds without progress instead of forty-five. Pinned by the node tests (`firstWalk.test.ts`,
  `firstWalkWiring.test.ts`, `exam.test.ts`, `commands.test.ts`) and the browser smoke in CI's Chrome: `walk` (the
  machine rows, the console opened early passing nothing, every button, the hand and its ring on Sloane's chip, both
  markers, the console ending the walk with the line printed, the pass kept, the exit program after it), `walkshop`
  and `walkhome` (the console as the stage after the look; `walkhome` then ends the walk with the ~ key), `walkphone`
  (the hand lent on the touch stick, the touch Menu's Console on an early stage passing nothing, then the exit program
  ending the walk with the ring and any marker gone). The rings and the marker on a
  real phone, a pad or a screen reader are unverified.

- **The KV page table evicts the cached page least likely to be reused, not the one left longest ago.** Each cached
  page carries the log-odds that it will be read again: a prior from where it came from (a pinned prefix 0.95, a
  prompt 0.50, a generated token 0.10), raised by a Bayes factor of 3 at every cache hit or fork, and relaxing toward
  0.10 while idle (log q ← α · (log q + ln b) + c, α = 0.99 per admission, fork or release). With no reuse seen,
  pages of one provenance go in the old order, generated pages before prompt pages before pinned ones. Replayed by
  the chaos run on the same workloads (`cargo run --release --bin chaos`), against least-recently-used: the city's asks (256 agents, 20,000 asks) kept 72.4 → 72.8 %, 73.0 → 73.3 % and 73.5 → 73.8 %
  of prompt tokens in the cache at 120, 240 and 480 pages; four prompt families cut by bursts of one-off prompts 59.7
  → 95.8 % (90.5 % and 94.2 % when the families change every 100 and every 300 asks); the fuzzer's streams 5 to 6 %
  more prefix-hit tokens at 8 and 32 pages and the same at 128. A reuse counts for a Bayes factor between e^0.001
  and e^700 (with none, a chain's revived head could be filed below its idle tail; with more, a stored figure could
  overflow to infinity). The order uses no `ln` or `exp` at
  run time and is the same on every run (a test replays 80 streams twice and compares it after every operation).
  `Eviction::Lru` remains.
  The WebAssembly page table the page uses (`src/09_Cognition/kvPager.wasm.ts`) is rebuilt with it, 56,379 → 64,335
  bytes, and its tests pass unchanged; `dist/index.html` grows by about 10 KB (the module's base64), to 12,143,899
  bytes, and the limit in `tools/verify/page_dist.mjs` is unchanged.

- **A phone held upright shows the city, not a stack of cards.** On a 360 x 552 page (a 360 px wide Android phone
  under its browser's bars) the HUD's header, its readout, the recruiter's last line, Sloane's chip, the first walk's
  card and the captions stacked down the screen until the walk's card was a 67 px strip and the captions ran under
  the stick and the Run button. Now on every compact tall screen (a phone held upright, a tablet, a narrow window) the
  HUD is one panel beside the minimap, the frame rate under the clock and the walk signals and the quality tier on its
  last line (the First Law's count, the sensor flips and the input rate are the console's there; `Hud.tsx`), and
  Sloane's open card starts 7.5 rem down instead of 8.75. On a compact screen a recruit's or a rally's last outcome is
  shown for eight seconds from when it first shows and then let go (`recruitment.ts` `hudLine` gives it an ordinal,
  `news`; the swarm at work, an answer coming and a microphone failure are state and stay). On a phone held upright
  with the touch controls on screen (under 640 px across): the first walk's card folds to a one-line strip under the
  HUD's panel (the stage's number and title; `onboarding/FirstWalk.tsx`, the slot in `walkSlot.ts`); the card opens for
  each new line and at a tap on the strip, shows Sloane's line cut to the lines its band holds (two to six, measured
  from the card as laid out: `onboarding/walkFold.ts` `fitLines`) over the stage's button with More for the rest, and
  folds at the next touch outside it, after ten metres on the move or on getting into a car (at the wheel a new line is
  spoken, told to a screen reader beside the strip, and the strip's dot pulses). It stands under Sloane's chip above
  the HUD's chips at the foot, or above the controls alone where that band is short, or above her chip, over the HUD's
  header and minimap, where even that is short (beside a car, at the wheel): never over her chip (`--chip-head`, published by
  `Concierge.tsx`). It has no close and no skip, folded or open, and the walk still ends only in the console. The
  captions and a shop's or a home's chip stand above the stick and left of the buttons (`--touch-stick-top`, published
  by `TouchControls.tsx`), each caption wrapping to two lines, and one message at a time stands under her chip. At the
  wheel upright a progress check made while a message is up is not shown on the HUD (its chime and tap still mark it),
  so the column never runs on under her chip. A tablet keeps the whole walk card, and a phone held sideways and a
  desktop keep their places. The browser smoke's `walkphone` checks the fold, the strip and the Browse chip on a 360 x
  552 page in a shop, and the folded card opened from its strip at the wheel.

- **The car you sit in passes through people instead of stopping for them.** On the live copy the player's car
  stopped dead in front of anyone in its path: the First Law held every car, the player's included, for a person
  inside its stopping envelope. Now the car a player sits in, on that player's own controls with the Sanctuary on, is
  ruled apart (`laws.ts` source `'seated'`): the Bouncer rules it on the Second Law alone, and the fleet's emergency
  latch and counter-motion guard leave it be (`vehicles.ts` `drive(v, intent, handbrake, seated)`). Nobody is touched
  instead. Avatars and a rig's shapes never meet a chassis in Rapier, as before; the crowd shader still senses the
  pedestrians in its corridor and then skips the contact push, the stagger, the step back and the yield for it (a
  negative corridor reach in the car's slot marks it, `crowdCompute.ts` `packCrowdParams`); the Sanctuary still flips
  every person it is about to reach to Sensor and nudges nobody aside for it; and no pedestrian is promoted to a rig
  beside it. The pass outlives the seat, but only on a car left parked: a car left rolling or among people goes on
  passing until it has stood 1.25 s (`PASSAGE_SETTLE`, longer than any crowd reading is used for, so the reading that
  frees it was taken on straight wheels) at rest with nobody within 0.6 m of it, a fallen pedestrian's legs and head
  included (`ragdollRealm.ts` `peopleInto` gives each rig a reach); a car an AI or a script takes is ordinary at once.
  Scripted (`intent`), AI-driven and parked cars stop for people as before, and with
  the Sanctuary switched off the First Law holds the seated car too. The Ring-0 audit still halts the realm for a
  solid person inside any moving footprint, the seated car's included; only its unguarded-approach check is waived,
  and only while the kernel's own record carries both the seated ruling and the occupant. Tests: `laws.test.ts`
  (the seated ruling is the ruling with nobody about, over random readings), `ring0.fuzz.test.ts` (seated, impact and
  unguarded properties), `vehicles.test.ts` (the seat's lapse, the passage of a car left parked, its settling time, a
  reach, no reading, an AI taking it), `ragdollRealm.test.ts` (a left car stays a passage while a seated rig's body
  reaches it though its pelvis is clear), `sanctuary.test.ts` (an avatar passed through at 3, 14 and 30 m/s, never
  moved, never nudged), `wgslHost.test.ts` (the shader senses them and pushes, staggers and turns back nobody),
  `simCore.test.ts` and `simPlayers.test.ts` (players passed through at 144, 60 and 20 frames a second; in the same
  steps a scripted car stops short of one player while the car another player sits in passes through a third). The
  first walk's fleet card, Sloane's answer to harm, the README, the manual's ethical kernel ("The car you sit in") and
  the blueprint say so. `dist/index.html` grows by 2,327 bytes, from 12,059,574 to 12,061,901; the limit in
  `tools/verify/page_dist.mjs` is unchanged. Unverified: nobody has driven it on a phone or a GPU yet,
  and the shader change has run only in the WGSL host the tests use.

- **The crowd's shader writes its hash once and its three cloths once, and the turtleneck reaches up the neck.**
  three's `hash` node was written out inline at every use (110 copies in the suit's near fragment stage, 39 in the
  vertex stage). `crowdBody.ts` `crowdHash` is one WGSL function with the same arithmetic, so each stage carries it
  once and no look on the street changes: `humanoid.test.ts` compares it with `look.ts` `shaderHash` bit for bit over
  seeds 0 to 100,000, every link of every agent 0 to 20,000, and large, fractional and negative seeds. The shirt, the
  bottom and the top cloth are declared once in the fragment stage, and the turned cuff multiplies its cloth by a
  factor instead of selecting a second copy of it, pixel for pixel the same. Measured in `shadowShaders.test.ts`, the
  worst near main fragment stage goes from 221,913 characters (the pantsuit's) to 172,390 (the suit's) and the worst
  far one from 173,039 to 139,888, and no vertex stage is over 54,921; the tattoos above spend 11,338 of the near
  stage's saving. The turtleneck under a jacket or a coat now knits up the neck to the chin ring (below y 1.578 on the
  head bone), where it used to stop at the collar line and leave the neck bare; `look.test.ts` pins the gate, and
  `shadowShaders.test.ts` now holds every near body's main fragment stage to 225,000 characters.
- **The page is about 2.8 MB smaller.** The physics engine's WebAssembly (Rapier's compatibility module, 3.3 MB of
  code) rode in the page as plain base64, 4.4 MB of text and about a third of the file. The build now stores it
  deflated, about 1.6 MB as base64, and the physics worker inflates it with the browser's own DecompressionStream as
  Rapier starts, the way the in-page model's runtime already rides (`vite.config.ts` `rapierDeflate`, `deflateRapier`
  and `INFLATE_HELPER`). The deflater is fflate's (plain JavaScript, shipped with three) rather than Node's zlib,
  whose output differed between CI's Node and the flake's, so the flake's page stays byte for byte npm's. The inflater checks the size it gets back, and a Rapier upgrade that moved its
  initialisation, carried two, or carried bytes that are not WebAssembly stops the build instead of shipping a page
  whose physics cannot start. `dist/index.html` went from 14,806,761 bytes to 12,005,697; the page size limit in
  `tools/verify/page_dist.mjs` is unchanged. `src/rapierDeflate.test.ts` deflates the installed package, runs the
  page's inflater in Node and gets the package's module back byte for byte, and checks the built page carries no
  plain copy; the browser smoke boots, walks and drives on it.
- **The prosthetics atelier sells its four limbs.** They were on order, waiting for limb slots the wardrobe gained
  under other names (`prosthetic` and `prostheticFinish`, `look.ts` PROSTHETIC and WARDROBE.prostheticFinish). Each
  line now sets the limb and its finish, and its name says the side: the brushed-titanium right arm (chrome), the
  matte carbon-fibre left arm (carbon), the carbon-fibre right lower leg (carbon) and the skin-matched silicone left
  leg (skin-matched). Ids, bits, levels and prices are unchanged. The running blade is renamed the right lower leg,
  because the crowd draws a shin and an ankle in the chosen finish, not a blade. The wardrobe still sets any limb,
  side and finish at no cost. `storeCatalog.test.ts` checks each line's limb and finish on every preset body. The
  manual no longer lists the hearing processor as on order: it went on sale when the wardrobe gained `hearing`.
- **A car in traffic is nobody's to take.** The only car a player may enter is a parked one: the realm's door
  (`simCore.ts` `#interact` asks the fleet for the nearest parked car; a car in traffic within reach gets the toast
  "that car has a driver", or "that car is being driven"), the console's `intent` (refused on an AI car: park it
  first with `setMode parked`), and a network room's garage (`garage.node.ts` `whyNotEnter`: a car the room does not
  hold must be a bay car standing in its bay within 0.5 m, turned at most 0.1 rad, upright, at a car's height and at
  rest; a lane car is refused, `enter: car N has a driver`). The earlier door for a moving lane car (on its ring's
  lane within 1 m, facing along it, at the ring's speed or under) is gone; the fleet is still measured against that
  envelope in `garage.node.test.ts`. The room tests (`mirror.node.test.ts`, `authority.node.test.ts`,
  `parity.fuzz.test.ts`, `simPlayers.test.ts`, `simCore.test.ts`) take bay cars now. Manual: Vehicles, Networking.
- **Players pass through players.** The avatar's controller skipped dynamic bodies and sensors and now skips
  kinematic bodies too (`src/07_Execute_Actions/player.ts` `PASS_VEHICLES`), as the one contact rule says of two
  players, so in a room two people at the same spot never block each other; a wall still stops both. A chassis
  carries `WALL_CONTACT` instead of Rapier's default contact (friction 0.4 where it was 0.5; restitution 0 as
  before, now stated and tested: a bounce would live in the solver's warm-start, which a car rebuilt from a room
  correction cannot copy, so the room's replay would part from the page's at every wall, `mirror.node.test.ts`).
- **The web copy on GitHub Pages follows main by itself.** `.github/workflows/web.yml` ran only when someone started
  it, so the public copy fell behind main (it last showed the Oct 31 build). It now also runs each time ci passes on
  main (a `workflow_run` trigger on ci, main only): it builds the commit ci tested and publishes it only while that
  commit is still main's tip, asked before the build and again before the deploy (so re-running an old run's failed
  jobs cannot put an old build back). A burst of merges is published once, after the last one's ci passes, and the
  copy never steps back to an older build or shows a commit ci has not passed. A failed or cancelled ci, or one for a
  pull request (a fork's branch named main included), publishes nothing. Run workflow still publishes main by hand.
  The trigger takes effect once the file is on main; what it does there is not yet shown by a run.
- **The physics realm's step is a quarter to a third faster: the street furniture is a hundred compound sensors,
  not 4,599 colliders.** rapier.js walks every collider in the world through a WebAssembly-to-JavaScript callback at
  the end of each `world.step()`, so the city's lamps, trees and signal poles (sensors nothing in the realm touches or
  queries) cost every step about 0.6 ms and 1.4 MB of garbage. `physics.ts` now packs them into one compound sensor
  per 80 m tile, each pole the same cylinder where it stood. Measured in Node on a four-core container, best of three:
  the realm's whole step (`SimCore`, the city, 600 steps) 1.78 → 1.32 ms with 36 cars and 2.27 → 1.49 ms with 48 cars
  and a stand-in crowd; the world's step alone 0.73 → 0.30 ms and 2.26 → 0.86 MB of garbage a step. A bonnet ray costs
  the same as before (it excludes sensors inside Rapier). The cars' poses over those 600 steps hash the same as before,
  to the bit. A new `physics.test.ts`
  keeps the one-sensor-per-pole world as the reference and holds the packed one to it: the same poles along 4,000
  seeded rays (to Rapier's ray-cast tolerance: under a millimetre, a few millimetres at a graze), every pole found inside
  its rim on all four sides and under its top and not just outside them, every pole in one compound sensor on the fixed
  body, and every one of 2,000 seeded solid rays answered exactly as before.
- **The flow field's CPU solve is 3.3× faster, and allocation-free once warm.** The bucket queue and the direction
  pass (`src/06_Make_Decisions/flowField.ts` `solveDial`, `directions`), which the physics worker runs for every
  new goal whenever the field is not solved on the GPU, now work over the grid padded by a ring of blocked cells, with
  the eight neighbours as flat tables (`NEIGHBOUR_DI`, `NEIGHBOUR_DJ`, `NEIGHBOUR_COST`, `NEIGHBOUR_DX`,
  `NEIGHBOUR_DZ`), a byte per cell of open steps built once per grid (and again whenever the grid's weights are
  written), one doubly linked list per bucket threaded through two cell-indexed arrays, and a working set kept per
  grid, instead of a tuple destructured per neighbour, a bounds test and three weight loads per step, and a growable
  array per bucket. Measured in a four-core container under Node 22: the city's 320 × 320 grid from 18.7 ms to 5.3 ms
  a solve, the Lakefront Metro grid (1280 × 1280, 1.6 M cells) from 495 ms to 150 ms. The field is the same to the
  bit: a test holds both solvers to the tuple form, kept in the test as the reference, over sixty random mazes (heavy
  cells; repeated, blocked, off-grid and fractional goals), a handmade cost field and the city, with a cell blocked,
  reopened and made road between solves, and the relaxation (the GPU's own pass, unchanged) still reaches the same
  fixed point. A branchless pick in the direction pass was measured too and was slower under V8; the branch stayed.
- **Look v2.** A look is twenty slots: `build` is gone, replaced by the eight sliders. A look kept in this browser
  before (record `v` 1, fourteen slots, the same key), a roster record's look and an eight-symbol look code are
  upgraded on the way in (height and build carried onto the new sliders, the rest set to the middle); new records
  are written as `v` 2 and new codes are fifteen symbols, `XXXXX-XXXXX-XXXXX`, with the checksum over both words.
  Every pedestrian's proportions change: the hashed crowd now draws a stature from a per-body range (men 1.64 m to
  2.00 m, women 1.55 m to 1.87 m) and every other slider over its whole range, so the street has short and tall,
  slight and heavy people where it had two scales; the hashed pieces and colours are as they were. `lookFromSeed`
  mirrors the new draws bit for bit, so the pinned looks of the first agents changed with them.

- **Canned answers say so, and are not remembered.** When no model answers and the script stands in, the console
  prints `ask: no model answered, so the script spoke instead:` and the reason under its words; neither the swarm's
  memory nor the short-term memory keeps them, and `say auto` does not say them aloud, so a canned line never returns
  in a later prompt as something a person said. A swarm run the script stood in for ends with that reason. With
  nobody tethered (the onboarding guide rewording a line), the system prompt now ends with a line saying no one is
  tethered and the expertise rule does not apply.
- **The cloud fallback falls back.** When the frame-rate throttle sends a prompt to the Claude gateway and the gateway
  is not running, the chosen local model answers it after all, and prompts stay local for a minute before the gateway
  is tried again (`cloudFallback.ts`); before, the script answered in the local model's place. Under `auto` the throttle follows what auto found.
- **Origins.** `MANUAL.md` says which pages each model server answers by default (Ollama: `localhost` and
  `127.0.0.1` pages; the Windows app and the web copy need `OLLAMA_ORIGINS`), and on a cross-origin isolated page the
  "not running" sentence now says the server may instead be refusing the page.

- **The app is called Crimson Noir: Agent City everywhere, with a new mark.** The page title, the boot splash, the
  HUD, the "couldn't start" card, the Windows title bar, the console's `version`, `uname` and prompt, recordings' file
  names and the shipped notice all showed the old working name and its black square with a white triangle. They now
  read Crimson Noir: Agent City (Crimson Noir on a phone's HUD and home screen) and show a new mark drawn from the
  cover art: five towers and a spire over one crimson street line on an ink square. The Windows app's icons and
  installer icon and the home-screen icons are rendered from the same shapes. Unverified without a GPU: how the mark
  looks in the running city.
- **The crowd slides along walls**: the part of a step a wall or a piece of furniture refuses is taken out of the
  pedestrian's velocity, so they slide along it instead of pressing into it. Nobody walked into buildings before
  either: every lot was solid and the crowd kept 0.35 m outside it.
- **Wren is now Sloane** throughout the page, the console and the docs (history entries keep the old name).
- **The eye height follows the avatar's height**: 1.7 m times the body's height scale, within 1.2–2.2 m, eased in.
  Unverified from the cloud (no GPU): how it looks.
- **On foot you walk through cars.** The avatar's capsule no longer pairs with a vehicle chassis
  (`COLLISION.avatarThroughCars`, `AVATAR_GROUPS`): a parked car is passed, not pushed, and its mesh dissolves as
  you enter it. The First Law is untouched: the Bouncer still brakes for you and holds a car still while you stand
  in its footprint, the Sanctuary still shields you from a moving car, and the Ring-0 audit still reads a moving car
  over a solid person as an impact. The Sanctuary no longer shields or nudges anyone for overlapping a standing car,
  and it now shields anyone within 0.3 m of a moving one whichever way it moves, since you can run after a car pulling
  away; a car pulling away nudges nobody.
- **auto can give Ollama a bigger model it already has, by the GPUs' memory.** Given the GPUs' memory (`ask vram
  <GB>`, kept in this browser, or `vram=` in the address, which the NixOS launcher now adds from `nvidia-smi` or the
  amdgpu driver), provider `auto` measures an Ollama answer (one `GET /api/ps` on this machine) and then answers with
  the largest text model Ollama already lists that fits the figure less 2 GB by that measure. A model whose weights
  alone exceed the figure is never chosen while a smaller one is listed; a bigger model that is slow, or split between
  the GPU and the processor when its first wait runs out, is dropped for the visit, and one too big in two visits is avoided until `ask vram`. The
  console's `fit` row says which model and why; `ask model auto` hands a chosen model back to auto; under auto, a
  model Ollama lists at over 60 GB gets longer to start answering (a second per 200 MB). Without a figure only that wait changes: the same requests and
  the same model. The 2 GB reserve, 5 tokens a second over 32 tokens, two visits, 200 MB a second and the launcher's 4 GB
  floor are starting values, not measured. CI proves it in Node against a fake Ollama and a stubbed `nvidia-smi`, and
  in the browser smoke on a software adapter (the row and the commands); no real GPU ran it. Nothing grows on a phone,
  and in a browser on Windows the figure has to be typed (`ask vram`; the Windows app reads it, below); on NixOS the
  launcher also counts an integrated Radeon given 4 GB or more by its firmware (not tried on one; `-- vram=0` sizes
  nothing). Nothing is downloaded, and
  the page still addresses only this machine.
- **auto finds llama-server, vLLM and SGLang on their own default ports.** With the three usual addresses, provider
  `auto` now asks llama-server's new default `http://localhost:9931` (since build b11521), vLLM's
  `http://localhost:8000` and SGLang's `http://localhost:30000`, at the same moment (each given 2 s, as the usual three are), and uses
  them only when none of the usual three has a text model. The first with a text model answers and is kept as that
  provider's address, as `ask server` would keep it (and the old default goes into this second round, so auto finds
  it again if the server moves back). It never looks past an address the operator set that is not one of these,
  never moves a provider to a server that lacks the model chosen for it, and never takes the gateway's address for
  one. Nothing listening there goes unsaid; a server there refusing the page or holding no text model is named, and
  on an isolated page the reason names vLLM's `--allowed-origins` flag when nothing answered on 8000. CI proves it in
  Node against fake servers by port, and in the browser smoke (a fake llama-server answering as `localhost:9931`); no
  real llama-server, vLLM or SGLang ran it. The addresses are on the same loopback host, so the air gap is
  unchanged.
- **The Windows app reads the GPUs' memory itself.** Auto's Ollama model no longer needs `ask vram` typed in the
  Windows app: as the city starts, the app asks DXGI for each hardware adapter's dedicated memory (one new command,
  `gpu_memory` in `src-tauri/src/gpu.rs`, read only) and the page sums the adapters of 3.5 GB or more, rounded down to
  0.1 GB, as the NixOS launcher sums. DXGI reads a card a little under its size (one 4 GB card is reported at
  3,949 MB), hence the floor under the launcher's 4 GB: a 4 GB card counts on both. The console's figure and `vram=`
  in the address still beat it, `ask vram 0` turns it off, and with no adapter counted (an integrated GPU's usual
  share) nothing changes. An integrated Radeon given 3.5 GB or more is counted, and a data-centre card in TCC or MCDM
  mode is not seen (type `ask vram` there). CI proves the page's side in Node (the rule, the order of figures, a fake
  shell that answers oddly, refuses or hangs, and the launcher's sum and rounding) and compiles the app on Windows; no
  Windows machine ran it.
- **Ollama's context and answer length grow on measurement, for the visit.** Under `auto` with the GPUs' memory given
  and Ollama in the generate format, an answer cut at its 2,048-token limit on a model auto chose, measured all on
  the GPU at 8,192 tokens of context (Ollama's own `context_length`, v0.10.0 and later), fast enough to write the
  longer answer in 5 minutes, and with room under the figure less 2 GB, doubles that model's context once, to 16,384,
  with answers of up to a quarter of it (4,096). The first answer there is measured (one more `GET /api/ps`): split,
  all on the processor, slower than 5 tokens a second, refused by Ollama, or failing in Ollama after some of the
  answer arrived goes back to 8,192 for the visit and does not grow again (a refusal or a failure goes back whatever
  setting changed meanwhile; a refusal of an ask's first answer before any of it arrives answers that ask once more
  at 8,192, its one retry, unless a setting changed or a stop came with it; a failure partway is not answered again,
  since its text was shown; a first wait that runs out with the model split or on the processor goes back too),
  and a smaller context Ollama reports (the one it was trained on), with the model all on the GPU and not slow
  there, is used when above 8,192. The moved model's retry and the answer after a new look, when at a larger context, are measured and go back
  the same way, with no answer after them; Ollama not answering there leaves the context. Each answer's context is
  worked out once, as it is sent, and its body, its measurement and what counts as an answer at that context all
  take that one; an answer that ends after the figure has gone is not measured. It never sets a model aside by
  itself, and only measurements at 8,192 are kept, so the step up is decided as without it (a moved model that will
  not load at the larger context is set aside only once it fails at 8,192 too, so later); what `/api/ps` says once
  any answer to that model at another context ran since the measured one was sent, measured or not, is no
  measurement; nothing of it is kept between visits, and `ask vram` starts it over. The `fit` row gains a clause
  once a context grew. Without a figure, in the chat format, for the operator's own model and under
  `ask provider ollama`, every request is today's, byte for byte. The quarter, 32,768 at most, one doubling a visit,
  the 1 GB least cost and the 5 minutes are starting values. CI proves it in Node against a fake Ollama; no
  real GPU or real Ollama ran it.

### Removed

- **Two working files in the repository's root.** `context engineered system prompt` (a 22-line prompt for a
  research assistant) and `day_run_report.md` (one day's work report, of 29 September 2026) were no part of the
  product, its tools or its documents. Nothing read them: one line of `src/compliance.test.ts` named the prompt as a
  root file the engine-name scan must reach, and `LICENSE` stays there as the root file without an extension;
  `docs/ip-audit.md` now says the prompt stood there. Removed on the owner's word before the tag. Both remain in
  the repository's history, and `v1.0.0-stable-beta` has both.

- **The full-screen contact wipe.** The iris of code that opened from the centre of the frame on every contact
  (ghost view's composite, `contact.ts`) is gone: a passage shows on the mesh passed through alone, and the post chain
  no longer turns on for one. `output.contact.wipe` in the telemetry is now `output.contact.passage`, the same
  envelope, which nothing draws.

### Fixed

- **The browser check's wait for frames is a limit on the page, not on the runner.** Main's browser job failed on
  bb6ce91 with one row, `peak: ran to the end (timed out after 60000 ms waiting for window.__smokeFrames >= 3539)`:
  the wait for ten animation frames after the in-page model's hold on the GPU is released
  (`tools/browser/smoke.mjs`, `Page.frames`). The page had not stopped. On the software adapter the big desktop's
  city is drawn about once in three seconds, whatever the tier (measured in the cloud container: 2.84 s a frame on
  ff099f5, 2.90 s on bb6ce91, so the day's merges are not the cause), and the wait had one limit of sixty seconds
  for all its frames together: a limit on the runner. The job logs of 19 December stamp the same wait at 26, 29,
  37, 41, 44, 53 and 57 s in seven green runs, and among the 34 failed runs of ci from 16 to 19 December it is the
  failed row five times, on five branches. `frames(n)` now fails when the page draws no frame for sixty seconds
  (`FRAME_STALL_MS`) and says how many of the frames had come; a page that is still drawing is waited for. A page
  that counts no frames fails at once, where it took a minute. So that a thin margin shows while a run is still
  green, the driver tells of every wait that ends (`tools/browser/cdp.mjs`, `Browser.onWait`), and after each
  scenario the smoke lists as `info` rows the waits that were met after more than half their limit, the nearest to
  it first. `src/smokeWaits.test.ts` (13 tests) runs `frames` itself, built from the smoke's source, on a page with
  a clock of its own: ten frames at six and a half seconds each pass, a page that stops after three fails within
  one limit and says three of ten, frames that come fifteen to a poll are counted together; it runs `nearLimit` on
  waits made up there, and the driver's `waitFor` over its own pipe with no browser. Nothing in the page changes.

- **Two more waits of the browser check have room for a slow runner.** The first green run with the new report (ci
  on this change, 2026-12-19) listed the waits nearest their limits: the boot veil in `ultra` went after 22.7 s of
  its 30, on a runner of middling speed, and a fade of the quiet screen ended after 5.8 s of its 8, on a runner of
  usual speed, where the slow ones take 1.7 times as long. Both are waits for frames the software adapter draws
  slowly, not for anything the page does late. The veil now has two minutes (`VEIL_MS`) and the quiet scenario's
  fades twenty seconds (`QUIET_SETTLE_MS`); what the rows check is as it was. Neither had failed a run yet.

- **The sandbox image's build is tried three times.** Among the same 34 failed runs, ci's `sandbox` job was red
  once for nothing in the tree: Docker Hub answered the runner's address with 429 when the build asked for its base
  image. The build reads from six registries and had one try. In `ci.yml` and `selfheal.yml` it is now tried up to
  three times, 30 s and then 60 s apart, with the layers already built kept between tries. Not shown by a run: no
  429 can be asked for.

- **The big-screen check compares a view with itself, also when Sloane's line changes in between.** Main's browser
  job failed on c86646c though the page was the one the run before it had passed: the `bigscreen` scenario's
  comparison at 3840x2160 named six boxes of the first walk's card (the most its row lists), all under the card's
  first line, each 40 px too high. Twenty seconds into a stage Sloane says the how again
  (`09_Cognition/firstWalk.ts` `WALK.hintMs`), and her hint takes the place of the card's first line: five lines of
  text where the first was six. The scenario reads both sizes again when the view changed in between (the walk lends
  a hand after 8 s), but its signature of a view took words only from elements without children, and the line stands
  in a paragraph's own text beside a span with her name: a hint that came between two readings went unseen and two
  different texts were compared. The job logs stamp the rows, not the readings: this row came 20.5 s after the one
  before it, against 3.8 and 4.3 s on the two runs before. The signature now takes every element's own text, beside
  child elements or not, read as it stands (`FIT_BOXES` in `tools/browser/smoke.mjs`); a box names those words; and
  a comparison that still has two views after four tries says what changed (`fitChanged`). One more change of the
  kind is closed that no run has shown: a text in tabular figures is known by the lines it is drawn on, so the HUD's
  line of frame rate, frame time and people drawn taking a second line when a figure gains a digit is another view
  too (read from `Hud.tsx`, where that line may wrap). Nothing in the page changes: its layout was right both times.
  Shown here in the cloud container's Chromium, in the font CI draws with (DejaVu Sans): with the hint made to fall
  between the two readings (a wait added for the trial only), the scenario as it stood on main failed with the same
  row as main's run, and the changed one passed 18 of 18; plain runs passed 18 of 18 in DejaVu Sans and in Inter.
  `src/bigscreenSmoke.test.ts` (9 tests) now runs `FIT_BOXES` itself on a page made up there: the test of the line
  fails on main's version (one signature for both lines), and each of 23 altered copies of the expression and of
  `fitChanged` fails a test.

- **The nightly crowd soak no longer takes a person leaning to their desk for a stagger.** The soak's check that
  nobody staggers (added with the change that stopped cars pushing people) read any motion of the two springs a push
  kicks. At its nightly length of 10,000 ticks one pedestrian reaches their desk (tick 8,904 of the run's seed), 41 m
  from the nearest car; the shader leans them to it on every tick, and the bend spring pulling against that lean
  read as "a pedestrian staggered (impulse 1.08)", three nights running, with no push and no nudge counted.
  The per-change run of 1,800 ticks is too short for anyone to reach a desk, so it passed. Nothing in the city
  changed: `src/07_Execute_Actions/crowdSoak.test.ts` now counts a tilt for everyone (only a push tilts a body) and a
  bend for everyone who has not been at a desk since the run began, with a test of that measure itself, and
  `wgslHost.test.ts` holds every stagger to tilting the body, which the measure rests on. The soak passes at 10,000
  ticks here, and still fails against a shader changed to stagger whoever touches a car, also with the shader's own
  count of nudges taken out.

- **A car no longer pushes the people it meets on the street.** With 48 AI cars on their rings and 500 pedestrians,
  6,000 steps of the city held 63 in which a car's contact margin pushed a pedestrian (most of them a car turning
  right into people crossing with the walk signal, its nose closing on them at up to 2.7 m/s), and every step of a
  touch added another stagger to the one before. Four things change in the crowd's shader
  (`src/03_Spawn_Agents/crowd.wgsl`) and in what feeds it:
  - **People wait for a car that could not stop.** Nobody takes a step into the path of a car under way where it is
    nearer than the car could stop (its speed for 0.4 s, the kernel's emergency braking, a metre to spare): they
    stand at its edge until it has gone by or slowed. Someone already in its path may cross it or leave it, and is
    held only from walking towards the car. A car that can stop is told of them instead, and it is the car that
    waits. Nobody waits for a car a person is driving, which passes through people as before.
  - **Cars are told sooner.** Each car's reading counts a person where their walk will have them 0.6 and 1.2 s on,
    as well as where they stand. A car an AI drives round its ring is also told of anyone on the corner the ring
    turns next, from up to 20 m before it (`tracks.ts` `turnAhead`, `TrackDriver.turn`, `Fleet.crowdStates`, a
    third vector in the car's record in the shader's uniform): straight wheels did not show the crosswalk round a
    corner until the car was turning into it.
  - **A touch is the car's doing only where its body closes on the person.** Then they are pushed aside with one
    stagger, given to a body standing calm and never added to one already swaying. Someone who walks into a standing
    or passing car is set back at its side as at a wall, with no stagger and nothing counted.
  - **A person's reach is round.** The contact margin is the body's box with its corners rounded by 0.35 m, where
    it was a larger box: the square corner swung outside the path the car senses at full lock, so a car could touch
    someone its reading never saw. `wgslHost.test.ts` now drives the body past 12,000 random points, at locks up to
    full lock, driving on and reversing: whatever the margin will touch, the reading has seen first.
  Sixteen runs of 6,000 steps (twelve seeds, readings 0, 1 and 3 steps old) count no step in which a car's body closes
  on a person inside their reach, no nudge and no stagger, with the distance walked and driven unchanged (54.7 km
  and 15.1 km on the seed measured before). `crowdSoak.test.ts` is the stress test that stays: 48 cars and 500
  people for 1,800 steps on every change (10,000 nightly), every pedestrian against every body by the test's own
  geometry, and a third run in which a person drives a car through a busy sidewalk, leaves it rolling, and it
  becomes an ordinary car again; the same file run against the code before this change fails with 13 steps of a
  car pushing someone and a stagger more than three times the size of one. The crowd's kernels are new text to every GPU, so
  each device compiles them afresh once. The full kernel's source reachable from its main pass grew 7.5%; every
  rung compiles in a headless browser's software WebGPU in the time it took before (6.6 s against 6.7 s for the
  full kernel here). Not verified on a phone's GPU or any real one.

- **The documents are checked against the repository, and four stale claims are corrected.**
  `tools/verify/manual_refs.mjs`, run with the suite by `src/manualRefs.test.ts`, reads `MANUAL.md`, `README.md` and
  eleven pages under `docs/` and fails when one names a file that is not in the repository or an `npm run` script
  `package.json` does not have, when an address option of the manual's "URL options" is read by no source file, or
  when a console command of `terminal/commands.ts` is not written up in the manual. Six names that a build makes and
  nobody commits are allowed, each with its reason. It checks that names lead somewhere, not that sentences are true.
  `docs/MANUAL_AUDIT.md` records the audit it came from (main `876ad03`, 2026-12-16): the commands that were run and
  what each printed, three sections read sentence by sentence against the code and the tests that pin them
  (Ghost-mode collision, The ethical kernel, Vehicles), a table of the manual's 39 sections with the tests beside
  them, what a plan pasted into the project named that the repository does not have, and what the audit does not
  show. Corrected: the manual's quick start said `npm test` runs 1,316 tests (the suite declares 5,813, and the line
  now names no count); the README gave the action gate twelve checks (it has fifteen) and said no ambient occlusion
  is built (Ultra and Peak build it); `docs/joint-bridge-spec.md` named an engine file that does not exist. No
  product code changed.

- **The console lost its place in its output when its box changed size.** A console standing at the foot of its
  output (`src/07_Execute_Actions/terminal/Terminal.tsx`) and then resized with nothing printed (the window maximised,
  the text size changed, the screen's fit) stood scrolled up at an older line until the next Enter: taken from
  1920x1080 to 3840x2160 after `help`, it stood about 3,260 px above the foot (scrolled 332 px from the top of some
  4,500 px of output in a box 959 px tall). The browser moves the scroll position itself
  when the box changes and sends a scroll event for it, and the console read that event as the operator scrolling up,
  so it stopped following. Now a scroll that arrives under a box other than the one last laid out is not taken for
  the operator's, and an observer of the box and of its rows puts a following console back at the foot (one the
  operator had scrolled up stays where it is, unless the change left it within 32 px of the foot). Where a browser has
  no `ResizeObserver` no observer is set and every scroll is judged as it was before this change (by the code: no such
  browser was tried). Shown by the `bigscreen` scenario, which takes an open console through
  seven sizes in a row (1920x1080, 3840x2160, 2560x1440, 3440x1440, 1366x768, 3840x2160, 1920x1080) and reads it 0 px
  from the foot at each, 45 % of the window tall, its text at the fit's size (13, 26 and 17.33 px), and by a source pin
  in `consoleWiring.test.ts`. Not tried: a phone whose own keyboard changes the console's height, Safari, Firefox.
- **The furnishing card's floor plan could stand wider than the card's room.** The card sized the plan's cells from
  its own width read as a bounding rect (`src/07_Execute_Actions/HomeCard.tsx`), which inside the zoomed layer comes
  back in the window's pixels, the zoom times as wide, and then used the result in the layer's own pixels. From a zoom
  of 1.02 a plan 32 cells across came out 12 px a cell instead of 11: 384 px in 376 px of room, 8 px into the card's
  right padding. That was already so at a text size of 125 % and up; the screen's fit would have brought it to the
  default text size on any window a little larger than 1920x1080. The width is now read in the card's own pixels
  (`offsetWidth`), held by a source pin in `accessWiring.test.ts`. Found by the independent read from the code. Seen
  here only as the two measures of Sloane's card at a zoom of 2 in the local Chrome (1,216 px by the rect, 608 px by
  `offsetWidth`); the furnishing card itself was not opened above 1080p or at a larger text size in any run, and no
  other browser was tried.
- **The HUD's readout broke one text in two and cut another short in DejaVu Sans.** The readout's row of three
  (Quality, First Law, Sensor flips) gave its columns fixed shares of its 230 px: 102.219 px to the first and 63.891 px
  to each of the others. In DejaVu Sans, the default font of many Linux systems and by its figures of CI's runner, two
  texts stood at the edge of theirs. The label "Sensor flips" is 63.906 px wide: a 64th of a pixel more than its
  share, which the browser lets stand on one line. Under a zoom of 2 it is two 64ths more (127.813 px in 127.781) and
  broke in two, so on a 3840x2160 screen, which the fit above enlarges twice, the readout stood 33 px taller than its
  double and the figure under the label a line lower. At 2560x1440 and 5120x2880 the text is narrower than its column
  (85.14 px in 85.36, 170.28 in 170.72) and at 5120x2880 it was seen on one line. And the quality's name "Minimal"
  with its Auto badge needs 102.578 px, 0.36 px more than the first column's share: its box was 57.5 px for 57.9 px of
  text at 1920x1080 and 115.1 px for 115.8 at 3840x2160, where a screenshot of a run here reads "Mini…" (at 5120x2880
  it fit: the badge's hairlines are thinner there). That one does not come from the fit: the row is the same on main.
  The first and the last column are now their share or the width of what stands in them, whichever is more
  (`minmax(max-content, …)`, `src/07_Execute_Actions/Hud.tsx`), and the middle one gives way. Measured after the
  change in the local headless Chromium 153: in DejaVu Sans the columns are 102.578, 63.516 and 63.906 px, the name
  whole and the label on one line at 1920x1080, 3840x2160, 2560x1440 and 5120x2880; in Inter, where both texts fit
  their shares (the label is 61.56 px), the columns are 102.219, 63.891 and 63.891 px as before, at the places they
  had to the tenth of a pixel the earlier reading kept. What follows from the rule and was not tried: a much longer
  text in the first or the last column, as a translation may bring, takes its room from the middle one, whose label
  then wraps, and the quality's name is no longer cut short unless the row itself is too narrow for all three; a
  large count of sensor flips (some five or six digits, by the widths of the digits) would widen the last column
  with each digit, where before it ran into the readout's padding. Found by CI's first run of the `bigscreen` scenario
  (the label) and by the independent read of this fix, from a reading and a screenshot of the runs here (the name);
  the scenario failed on the label before the change and passes after it, and holds nothing on the name. A source pin
  in `accessWiring.test.ts` holds the row's columns. Before the fit a text size of 200 % set this same zoom of 2 on a
  screen of any size (it still does in a window no wider than 1920 px or no taller than 1080), so the broken label
  was likely there before; that was not tried. No third font was measured.
- **The console lessons no longer break when a program is added to `/bin`.** Lesson 13 said `/bin` held 67 programs
  and expected `ls /bin | wc -l` to print 67, so when `cns` came in (68 programs) the lesson told a visitor who typed
  the line exactly "not yet", and main's ci went red. The lessons now name no count: the line that counts `/bin`, and
  the line that says "there are N programs", pass with whatever number the console prints, and the yes says the
  number is how many programs there are. Lesson 15's `/bin/ca*` line passes with every name that starts with `ca`, in
  order, `cal` and `cat` among them. The tests read the count from the console's own shell, and a new test holds the
  three lines that read `/bin` as a whole to a bigger `/bin` (a count past a hundred, one more name that starts with
  `ca`), so the programs the Crimson Noir Script tools add next leave every lesson true.

- **Sloane's chip and her card ran off the screen at a large text size.** Under the minimap on a phone
  (`src/07_Execute_Actions/Concierge.tsx` `CHIP_AT.compact`) her chip kept 18 rem, anchored at the right, so at 150 %
  text it ran 38 px off the left edge of a 390x844 screen and 53 px off a 375x667 window, and at 200 % 143 px off a
  430x932 screen, her goal button with it; held sideways its 10.5 rem floor ran it 32 px off a 568x320 screen at 200 %.
  It is now never wider than the frame less its insets: narrowed, the words of her goal button give way first, down to
  her mark, and then Controls and Look narrow into their own padding, so on a screen 320 px across at 200 % they keep
  their words. In a wide column her card had no height limit and ran off the top at a large text size (her Controls
  card by 155 px in a 900x600 window at 150 %); it now stops at the frame and the spacer's least height, and the
  column keeps 1.25 rem in from both sides of a window 640 to 703 px across at 200 % (it ran 22 px past each side at
  660x520). Past that height her wide card is a column (`WIDE_CARD_AT`): Close above and her field with its buttons
  below keep their place while her line, the goals and the tips scroll between them, back to the top on each view or
  question. Scrolled as one block, her goal field stood at 548..626 px under a card ending at 536 at 1280x720 and
  200 %, Continue with it; it is now at 424..502, inside it. In a wide window under 30 rem tall at the text size
  (720 px at 150 %, 960 px at 200 %; `NOTICE_ROOM_REM`) the ORC Notice closes the Controls list instead of standing
  under every view, as on a phone held sideways, so her lines keep 143 of their 205 px (the zoom's own) at 1280x720
  and 200 % (91 before) and 61 at 700x500 (9 before). Her wide chip (`CHIP_AT.wide`) stands above the minimap where
  there is room and otherwise just under the frame's top inset, over the minimap's top (a Known item of Talk to the
  person near you): at 200 % it stood at -48..20 px in a 700x500 window, no button a click away, and at -8..60 in a
  960x540 one; it now stands at 40..108 in both. It no longer slides in from the left as her wide card closes (the
  column is never reused for it). `talkLayer.test.ts` pins all of these; the browser smoke's phone scenario checks her
  chip on screen at 200 % and 150 % text at eleven views, and its desktop scenario, at 200 % text, her chip on screen
  with each of its buttons a click away at 700x500 and 960x540 and her goal view at 1280x720 with the field, Continue
  and Close inside her card and her line and the first goal to try in view.

- **The microphone's switch stayed in a phone's conversation panel clear of the minimap, a widened pill showed under the
  panel for a frame, and huge captions held the next panel high.** On a phone (375x812, touch), after a conversation at
  200 % text and the text size then at 100 %, the next conversation's panel stood clear of the minimap with the
  microphone's switch in its head throughout, and so could a phone turned while you talked (a regression of pull request
  184): the probes that find the panel's place ran only while a conversation was open, so the next one was drawn once in
  the last one's place, and an overlap read there, or read at a turn before the new place was drawn, was held for the
  whole conversation. The probes now run with no conversation open too, an overlap is held only once the panel has come
  to rest (two frames on, its entrance over), and a new place or a window that changes size asks afresh
  (`TalkLayer.tsx`). The same hold outlived a text size changed during a conversation: held sideways at 200 % the panel
  lies over the minimap, and after the Menu's Text size set 100 % (667x375) or 125 % (568x320) it stood clear of it with
  the switch still in its head until Done, the minimap's corner empty. A text size that changes now asks afresh too, as
  a window that changes size does. And on a wide screen, where a sentence heard widened the pill under the panel, the
  browser painted a frame with the widened pill under it before the switch moved into the panel's head (seen at 1280x720
  at 200 % and at 1100x600 and 1280x720 at 150 %): the answer is now written onto the page's root element in the commit,
  or the observer's call, that sees the pill widen, and the switch moves by the page's styles alone, so no frame shows
  the widened pill under the panel (`TalkLayer.tsx`, `Hud.tsx`). On a wide screen the height the panel keeps clear above
  the captions now lets go as the caption size changes too, not only the window size or the text size: huge captions
  measured once kept later conversations' panels about 200 px too high at normal captions (1920x1080 at 150 %: 403..646
  px instead of 603..846; `Hud.tsx`). Pinned in `talkLayer.test.ts` through the components' own code. The browser
  smoke's phone scenario checks that the switch leaves the head wherever the panel is clear of the minimap, also held
  sideways after the Menu's Text size changes during a conversation (667x375 from 200 % to 100 %, 568x320 from 200 % to
  125 %), and its desktop scenario watches the frame in which a sentence widens the pill at 200 % (1280x720, 1024x640,
  900x600) and 150 % (1100x600, 1280x720); both passed in a local Chromium on the software adapter, and the text size
  step and the frame watch failed there on the build before.

- **No recovery card sends an iPhone or iPad to Chrome.** A visitor on an iPhone without WebGPU got a card whose last
  line opened with "a current Chrome, Edge or Brave", and another browser there was told to open Safari. Every browser
  on an iPhone is Safari's engine, and WebKit turns WebGPU on for all of them from iOS 26, so both lines sent the reader
  somewhere that changes nothing. `bootFailure.ts` now words that line for the device in hand (`webgpuLine`): an
  iPhone or iPad is told that iOS 26 or iPadOS 26 brings WebGPU and that another browser does not add it; a Mac is
  told Safari on macOS 26 or newer, or a current Chrome, Edge or Brave (Safari's own number is not enough: Safari 27
  on macOS 15 has no WebGPU); everything else keeps the old line, with Safari named by its system. Chrome, Firefox,
  Edge and an app's built-in browser on an iPhone hear of the iOS update first and of Safari second
  (`iosBefore26` reads the system token, which is frozen at 18_6 and later from iOS 26 on), and the page's own
  watchdog in `index.html` says the same, an iPad that asks for the desktop site included: it says it is a Mac
  (Safari's default on an iPad), and is known by its touch points, as `platformOf` knows it. Shown in CI by
  `iphone.yml`: Safari in the iOS Simulator (which is given no GPU) gets the card for that, and the check fails on
  any card there that names another browser; Safari 27.2 on macOS 15 gets the card that says macOS 26 brings WebGPU.
  Not verified on a real iPhone.
- **A build step that downloads is run again before it fails its target.** Maven Central answered 429 to one Android
  build on 2026-11-21, which failed that target for the commit. `tools/build/matrix.mjs` now marks the steps that
  download as they run (`rustup target add`, and the Android and iOS builds, where Gradle and Xcode fetch their
  packages) and runs such a step again a minute later, once (rustup twice), before the target fails; a build that is
  really broken fails each time and still fails. Pinned in `buildMatrix.test.ts`. Not yet seen to rescue a build:
  no package host has refused one since.
- **The macOS build makes its disk image again when a try leaves it unmade.** On 2026-11-22 one of the two macOS
  builds of one commit failed (`matrix / macos-universal`, run 44983349249) while the other passed, and the failed
  job passed when it was run again with nothing changed. What its log shows: Tauri's `bundle_dmg.sh` failed eleven
  seconds in, where the two builds that passed took 23 and 28 seconds over it; Tauri printed only that the script
  failed (by its source it prints the script's own words only when verbose); and the job's cleanup ended a
  `diskimages-helper` process, which the builds that passed did not leave. The likeliest reading, not proved, since
  the script's words were not kept: it stopped before its compression with an image still attached, at the unmount it
  gives three tries and about six seconds. `tools/build/matrix.mjs` now runs the macOS bundle step again, a minute
  later and up to twice, only when an `.app` is there, Tauri wrote its disk image script during this step and no
  `.dmg` was made (`dmgAlone`: a failed compile, or a failure while the `.app` is put together, is not tried again).
  Before each new try it detaches the image the failed one left attached (`hdiutil info`, read by `leftImages`) and
  removes every `.dmg` left beside the `.app`, the working image and one still being written (`detachLeft`; a whole
  `.dmg` is never there, since Tauri moves it to a folder of its own); a clearing up that fails is said and does not
  stop the next try. The new tries are verbose, so a failure that stays says why. One loop (`tried`) now runs these
  and the downloading steps. Pinned in `buildMatrix.test.ts`, in Node, the clearing up against a stand-in for
  `hdiutil`. An independent review found three faults in this, fixed with it: the test could not tell when the step
  began from now, a slip that would have switched the retry off unnoticed; nothing held where the clearing up looks
  on a Mac; and a clearing up that threw would have ended the tries under its own error. Two narrowings it asked for
  are taken though neither case is shown to happen: the script as the mark that the disk image was begun, and every
  `.dmg` beside the `.app`, not the working one alone. Not verified on a Mac: no build there has needed a second try
  since, so neither the detach nor what `hdiutil` prints there has been seen.
- **The publisher asks again when a first read of GitHub loses its connection.** The same run's `dry-run` job failed
  next, at its first call: `gh api releases/tags/current` got no answer (`dial tcp ...:443: i/o timeout`); run again
  with nothing changed, it passed. `tools/build/current.mjs` read the release, main's tip and ci's list of runs once
  each, with no second try, though its comparisons and its read of the release's record already had three. Those
  three reads now go through the same three tries (`attempt`: a lost connection or a 5xx is asked again; an answer of
  GitHub's with a 4xx status, a 404 or a 403, is not), wherever `pick`, `web-pick`, `web-confirm` and `publish` make
  them, with the caller's wait between tries, a tip nobody handed in included; where a tag points (`tagAt`), read
  inside the tag's move, is left as it was. The `sync` check already asked three times through a wrapper of its own
  (`patient`), and its comparisons and its read of the record, which try three times themselves, were so asked nine
  times: it now hands the publisher's reads its bare `gh`, so each is asked three times, as its header says (nine
  dials, at the half minute one took to time out that day, would outlast the check's ten-minute job before it could
  say it could not look). Pinned in `currentBuild.test.ts` with that day's words from `gh` (the dry run plans through
  one timeout, a third timeout in a row is thrown with those words, and the test fails without the change) and in
  `syncCheck.test.ts` (GitHub out of reach: three asks a read). The same review found the nine tries, a tip read
  without the caller's wait and sentences here that said more than was shown; all are mended. Not yet seen to rescue
  a run: no read of GitHub has lost its connection since.
- **The current downloads say what an iPhone should use.** The release notes said of the `.ipa` only that it "must be
  re-signed", and its row read like an iPhone build. They now carry a line of their own: on an iPhone or iPad, open
  the web copy in Safari (iOS 26 or newer); the `.ipa` is unsigned, no iPhone installs it as it is, and it is a build
  for a developer to sign with an Apple developer account. They also say that the city has not been seen running in
  Safari yet: nobody has tried a real iPhone, and the Macs that check every change have virtual graphics that cannot
  draw it. The table's row is named "unsigned: for a developer to sign, not to install".

- **Lakefront Metro's ferry pier never opens with a guideway column inside it.** At the new waterfront start of
  Lakefront Metropolis two columns of the elevated loop stood inside the pier's railings (columns every 8 m on the
  quay's kerb, the pier 8 m wide). `region/transit.ts` `ferryDock` now passes over a shore point where a column of the
  window's loop stands in the pier's mouth or its platform, grown by the column's radius and a metre; on seed 1337 the
  pier opens at the foot of a cross street. `transit.test.ts` holds that no column stands in any pier on fifteen windows
  of three seeds.

- **Sloane's first-walk lines and her quiet watch's nudges waited for a slow frame.** The two hooks
  (`onboarding/useFirstWalk.ts`, `onboarding/useMentor.ts`) wrote their default clock inline, a new function on every
  render, and restarted their once-a-second tick (and the watch its listeners) whenever the clock changed. The page
  renders on every HUD snapshot, ten a second, so on a machine fast enough to keep up the tick never came round: the
  walk's spoken lines, its hint and its closing line, and the watch's nudges, came only when a frame took longer than a
  second. The default clocks are now made once; `firstWalkWiring.test.ts` and `mentorWiring.test.ts` pin that, and the
  browser smoke's `walk` scenario sees the closing line printed. The walk also takes its first reading as it starts:
  the head's anchor had come with the first snapshot after the card appeared, so a Walk for me pressed at once could
  be the anchor itself, and the first stage then waited for a second turn that button never makes.

- **A ping behind the visitor was drawn ahead of them.** The renderer draws with a reversed depth buffer, under which
  a point behind the camera projects with a depth below 0 and its place mirrored, and the HUD's chip test (`z < 1`)
  let it through: a ping, and the first walk's new marker, could show over the street ahead while the place was
  behind. The side is now decided in view space (`src/07_Execute_Actions/screenPoint.ts`), and in split screen the
  chip is placed in player 1's viewport rather than across the whole canvas. `screenPoint.test.ts` checks it with
  three's own camera set up as the city's (reversed depth, 62 degrees), behind, ahead, to the side and split.

- **A cached KV page could outlive the page before it.** The page table released an agent's pages head first, so a
  chain's head could be evicted while its tail stayed cached under a key no prompt can reach any more, holding a page
  and that key: the same prompt computed again could not be cached. Chains now go tail first, a page is cached only
  while the page before it is, and `check()` asserts both, and that a cached page's key still matches the page
  before it (found while adding pinned prefixes; two new tests).

- **An Android phone with WebGPU but no adapter gets steps that fit it, and a Mali Bifrost GPU starts on the light
  crowd kernel.** On the Armor X32 (Mali-G52, Android 16) Chrome 156 handed the page no WebGPU adapter while Brave on
  the same phone ran the city, and the card said Chrome "has WebGPU, but not for this phone's GPU or its driver",
  though Chrome had given the page WebGPU on that phone before (the full crowd kernel took its GPU process down two
  days earlier). Chrome's own code gives a page no adapter on Android when its GPU process went twice
  in two minutes (the existing "paused" card), when it hands the page no GPU at all after its graphics crashed, or when
  it holds WebGPU back alone: its list of GPUs it keeps WebGPU from, which Google can change without an update, or
  Android's Advanced Protection, under which Chrome turns WebGPU off. The page now asks its own WebGL at that moment
  (`gpuDevice.ts` `webgl2Answers`: WebGL2, then WebGL on a fresh canvas; `NoAdapterError`), says the answer in the
  details, and words the card from it: the browser by its own name (Brave sends Chrome's user agent on Android, and
  Edge only adds its own EdgA token; `bootFailure.ts` `appName` reads `navigator.brave` and the client hints' brands,
  and client hints that name no app make it "this browser"), Force stop first, then a restart of the phone or
  Advanced Protection, and another browser built on Chromium (Firefox is offered Chrome or Brave and told nothing of
  Advanced Protection). Where a crowd kernel took the GPU down in that browser on an earlier visit (the kernel record,
  `crowdKernelMemory.ts` `lostBefore`), the card says so first. The installed app is never sent to another browser,
  and an Android app's built-in browser with no adapter is sent to Chrome with the Open in Chrome button. Separately,
  the full crowd kernel took Chrome's GPU process down on that Mali-G52 and Brave's compiler refused it and the
  narrow one; since an updated browser asks the kernels afresh, each update would cost such a phone a GPU process
  again, so a Mali Bifrost GPU (`familyKernel`: architecture `bifrost`, or a Mali-G31, G51, G52, G71, G72 or G76) now
  starts on the light kernel before anything is learnt of it (`planKernel`, `by: 'family'`). On such a GPU a lost
  heavier kernel is not asked about again, an expired refusal starts from the light kernel (or the rung the record saw
  stand, where higher), a kernel standing after the light kernel's own hold forgets the record, `?kernel=full` asks for
  everything on that visit only, and `hardware` says "this GPU family starts on it". The card after the lightest
  kernel's loss, which on such a GPU can follow a single loss, now reads "The crowd’s lightest kernel stopped this
  device’s graphics" instead of saying the crowd "keeps" stopping them, and the driver card no longer says heavier
  kernels were tried where the start began on the light one. `bootFailure.test.ts`, `gpuDevice.test.ts`,
  `crowdKernelMemory.test.ts` and `commands.test.ts` hold the card's words for each WebGL answer, browser name,
  Firefox, the installed app and the built-in browser, the WebGL check and its message, the family's start and its
  interplay with records, holds and the address, and the `hardware` row; the browser smoke's `fail` scenario checks
  the new headline. Unverified on the phone: why its Chrome holds the adapter back, and whether Force stop brings it
  back; the card's WebGL answer there; whether the light kernel stands in that phone's Chrome (only Brave has run it
  there). The family start rests on that one Mali-G52 and has not been tried on another Bifrost GPU.
- **No gap at the ankle or the wrist.** The leg's last ring ended at 9.5 cm and the shoe's open top at 8.5 cm, so a
  centimetre all round the ankle showed what was behind the person: a pale band between every trouser hem, boot shaft
  or bare leg and the shoe. The sleeve's last ring ended at 93.5 cm and the hand's first at 92 cm, the same at the
  wrist: a grey line under every cuff, plainest with the sleeves rolled. The leg now ends at 8 cm, inside the shoe, and
  the hand starts at 94 cm, inside the sleeve and fixed to the forearm as the sleeve's end is, so the wrist bends
  between it and the palm (`src/03_Spawn_Agents/humanoid.ts` `legTubes`, `armTubes`). The near and the far body are
  both fixed, and no vertex is added. `humanoid.test.ts` holds the leg's end inside the shoe and the hand's top inside
  the sleeve on every body. The hand's top ring still names the hand's bone, with no weight on it, so the watch and a
  prosthetic hand are painted there as before. Six close-ups in the watch shop's mirror, before and after, on the
  software WebGPU adapter (SwiftShader), show the band gone under suit trousers, a knee boot and a bare leg, the line
  gone at both wrists with the sleeves down and rolled, and a steel watch on a rolled sleeve's wrist with no gap above
  it. Unverified: no hardware GPU has drawn it yet.
- **On a phone the shop's Browse chip, a home's chip and the microphone's badge take a tap.** The HUD's layer stood
  under the touch controls' layer, whose look area covers the right half of the screen and whose stick zone covers the
  bottom left, so a tap on those buttons turned the view or moved the stick instead. The HUD's layer now stands over
  the touch layer and under Sloane's and every card; its panels still take no pointer, so every touch on them reaches
  the stick and the look. Held sideways on foot the HUD's chips at the foot stand between the stick's zone and the
  buttons, wrapping there, so a long shop name cannot reach over the stick or Ping. `walkphone` hit-tests the Browse
  chip's middle and finds the chip there.

- **A phone's Lakefront streets are lit at night, and the people near it are drawn.** On a lite boot (an entry-level
  phone GPU, the Lite tier) the generated map's street window after dark was lamp heads and shopfronts glowing over
  black streets, with one or two people in view: a lite boot builds no real lamp light (`world.ts` `LITE_WORLD`), the
  region's lawn, pavement and asphalt had no painted light (only the procedural city's ground paints its pools), the
  night's fill is a few thousandths (the tone curve shows it as black), and Lite drew a fixed 15% of the people out
  to 80 m. Now the window's light is baked once at boot into a picture of the window seen from above, a texel a metre
  (`src/01_Initialize_World/region/paintedLight.ts`, new; some 50 to 100 ms on this machine for the metropolis
  window), from what stands there: red, the pool under every lamp's head (the spread of a point of light at the
  head's height, ending at 16 m, so a crossing between eight lamps and the middle of a block are lit); green, the
  light every glazed ground floor spills on the ground before it (shopfronts and the glass round every room, shop and
  home, out to 10 m); blue and alpha, the floors inside the workplaces (shown only while their real fixtures are off)
  and inside the shops and homes. The lawn, the pavement, the asphalt and the road markings read it with one texture
  sample as an emissive term (`regionWorld.ts` `paintedGlow`, `PAINT_LIGHT`); a street the map left out has no lamps
  and no pool; on the tiers that light real lamps the pools fade inside the lit lamps' reach as the city ground's do.
  On a night no real lamp lights, the hemisphere fill gains the glow of a lit city (`world.ts` `CITY_GLOW`), so trees,
  poles and people in light clothes keep a dim colour of their own; dark suits stay silhouettes. Lite's crowd draw
  is now everyone within 45 m and nobody beyond (`governor.ts` `LITE`: density 1, draw distance 45 m, was 0.15 and
  80 m), so nobody appears from nothing at 14 m; by the tests' own model of the GPU cull it draws 74% of what Minimal
  draws (it drew 37%), still a step under Minimal (`governor.test.ts` restates the rule as the drawn count, not knob by
  knob). A lite boot draws the same crowd on Minimal, the top of its automatic range (`governor.ts` `liteCrowd`), so
  the one step up the governor can take it adds pixels and never thins the street round the visitor. With no lamp
  lit (a lite boot, a headset, the day) the real light's focus is now off every map (`world.ts` `NO_REAL_LIGHT`): left
  where the first update put it with a radius of 0, the pools' fade cut a disc a metre or two wide out of the painted
  pools there for the whole session, on a lite boot right where the visitor started, in the procedural city too. No new render or compute pipeline, no change to the crowd kernels (the phone's kernel memory keeps its key),
  one 680×680 RGBA texture with mips (about 2.4 MB); `dist/index.html` grows by 4,650 bytes, from 12,059,574 to
  12,064,224, the limit in `tools/verify/page_dist.mjs` unchanged. Tests: `paintedLight.test.ts` (new) holds the bake
  to hand-worked scenes and to the metropolis as the page builds it (every lamp head over a lit pool, every crossing
  lit, every missing street dark, every room, shop and home lit in its channel), the texture's format and the four
  materials' wiring; `shadowShaders.test.ts` finds one sample of the picture in the fragment stage of each painted
  material, none in any vertex stage or other material, none without a street window, and the glow on the fill only
  on nights no lamp lights. Pictures on the software WebGPU adapter (SwiftShader) at 720×1440 on Lite, 18:56 and
  22:00, before and after from the same places: the street, pavement, lawn strip and road markings lit under the
  lamps and before the shopfronts, a room's and a shop's floor lit, about nine people in the view that showed two;
  Minimal and High photographed at night too (after only): the real lamp light round the camera, no pool doubled
  under a lit lamp. Not fixed here: outside the 640 m street
  window (15/16 of the map) there are still no lamps, people or cars. Unverified: no phone GPU has drawn it yet, nor
  has the frame time on a Mali been measured.

- **A newly published build of the web copy is what the next launch runs.** The service worker answered every launch
  from its copy and fetched a new build in the background, so the build a phone ran was always one launch behind the
  host (two reloads after every publish), and a copy that could not start had to stay alive through a 7 MB download
  before it could be replaced. Now the host decides and the copy delivers (`tools/web/pwa.mjs` `worker`): on a page load
  the worker asks the host for `build.txt` (new: the published build's cache name, some forty bytes, never kept and
  never from the browser's cache) with a two-second deadline; the same name, no answer in time, an offline phone or
  anything else, and the copy answers as before; another name, and the page is streamed from the host's fixed
  `index.html` (not the address that was opened, so no query string is a download of its own), isolated like the copy,
  while the new build's own worker keeps it in the background, after the launch's own download: the worker handing the
  page on holds a named lock until that page is over, and a newer worker's install waits for it, half a minute at most
  (Safari starts that install a second into the launch, and two downloads side by side would halve what the pace rule
  sees of the link; on a first visit the page now registers its worker at its load event, for the same reason). A launch
  is not left to a bad link: the host's page must begin within four seconds, and one that then brings nothing for more
  than five seconds, breaks, or averages under 600 kB a second after its first four is given up, and the launch starts
  from the copy. The worker holds back the page's first 32 kB (they carry the page's watchdog; the builder refuses a
  page where they do not): given up before they have come, the copy's body takes that very answer over, with no second
  load; given up later, the page ends cleanly where it stopped (an errored or open body would leave a splash with
  nothing to press) and the page's watchdog (`index.html`), finding at load that its script never ran under a worker,
  loads the page again, once a minute a tab at most, which the copy answers; the card with Restart only after that. The
  worker then leaves the host alone for up to five minutes of its own life. A page that keeps its pace is never cut;
  with no copy there is no deadline either, the host's page is waited for and nothing is given up. Install now asks the
  host past the browser's HTTP cache and keeps a build only when the page carries that build's stamp, so a deploy caught
  half way cannot file the older page under the new name; it reads the small files whole before it asks for the page,
  because a browser lets a worker hold only a few answers whose bodies nobody is reading (an install that waited on all
  five headers first never finished in Chrome, which the browser run caught). The build word covers what is published
  (the page as published, the manifest, the icons, the worker's own text), so a changed icon or worker is a new build
  with a cache of its own. No request the worker answers writes a cache. `webApp.test.ts` runs the worker against a
  scripted host that holds back a fourth unread answer as Chrome does, and a clock the test turns (every refusal,
  deadline, pace and query string; sixty-four deliberate breakages of the worker and the builder each fail a test), and
  `bootWatchdog.test.ts` the page's one load again; CI's `pwa` scenario publishes a second build into the served folder,
  first over a link that goes quiet a megabyte into the page (the page loads again by itself and the copy starts), then
  over one that goes quiet in the page's first bytes (the copy answers that very load), then whole: it runs on the very
  next load, isolated, is kept by its own worker with the older copy dropped, and starts offline. A phone holding the
  worker from before needs one launch online to get this one. On GitHub Pages a new build's name can take up to ten
  minutes to reach a phone (the host's delivery network). Not verified on a real iPhone (Safari streaming the host's
  page through a worker, ending one it gave up so that the page loads again, and its locks between two workers). Manual:
  On an iPhone (the web app).
- **Standing still, both legs.** In a shop's mirror the player's own body showed one leg: the other had swung half a
  turn up through the hip and into the trunk. Anyone standing still has a stride of nothing, so the walk's leg solve
  (`src/03_Spawn_Agents/crowdBody.ts` `bodyLeg`) got the foot's distance ahead as a zero of either sign, and took the
  thigh's line from `atan2(-dz, -dy)`. For a negative zero over a positive x IEEE gives that zero, but the software
  WebGPU adapter (SwiftShader, which CI and the project's pictures draw on) gives pi, as a compute pass on it showed:
  hip 3.112 radians for one leg instead of -0.03. Passers-by walk, so their feet are never exactly under the hip, and
  they kept both legs. A foot straight below the hip now takes the line's zero, on the GPU and in the CPU twin
  (`humanoid.ts` `legSolve`). `humanoid.test.ts` runs `bodyLeg` through `wgslHost.ts` (which learned `asin` and `acos`)
  with a stand-in for the adapter's `atan2`; the test fails without the fix. Mirror pictures from the software adapter
  show both legs from every side. Whether a hardware GPU ever did this is unverified.

- **A start whose GPU goes away while the crowd is built starts again on the light kernel, instead of stopping at
  "Instance dropped in popErrorScope".** A Mali-G52 phone showed "init: Instance dropped in popErrorScope" on the
  card: Chrome's words for an error scope popped after its GPU process has gone, which takes every WebGPU device of
  the page with it (the physics worker's and the page's own). A kernel the driver refuses leaves the device alive and
  the ladder steps down in place; a kernel the driver dies on cannot be stepped past, and the old code read the dead
  device's rejections as one more refusal. Now `gpuPipelines.ts` asks the device whether it was lost before a failed
  compile counts as a refusal (`lossOf`, `DeviceLostError`; `withErrorScopes` pops every scope it pushed when the
  build throws), the worker stops at the kernel it was building and tells the page (`kernel-lost`; every ladder step
  is posted before the compile it announces), and the page remembers what it learnt of this GPU in this browser
  (`crowdKernelMemory.ts`, new: a refusal moves the next start to the next rung; a loss to the light kernel; the light
  kernel's own loss to none for an hour, a day once twice running; one loss is asked about again a day later, a
  refusal a week later; the record holds only for the same kernels, user agent and adapter). After a loss under a
  kernel the page starts again by itself, once, with `?kernel=lite` (new address word: `lite`, `narrow`, `full`),
  waiting first for the browser to hand out a GPU again (`gpuDevice.ts` `gpuBack`); it never does so twice in two
  minutes, never when the address named the kernel, never when it would be the GPU's third loss in five minutes, and
  never where the browser keeps nothing for the page.
  New cards: "The browser’s graphics stopped while building the crowd" (Restart goes to the lighter kernel), "The
  crowd’s lightest kernel stopped this device’s graphics" (no kernel left; says how long the GPU is left alone, and a start
  inside that time asks for no adapter), and "The browser has paused graphics for this page" for Chrome's own pause
  after two losses within two minutes (measured in Chromium 153; it used to read as a device with no adapter). A boot
  that fails gives its worker up at once (`simClient.ts` `SimBootHooks.signal`), a device handed over already lost is
  no kernel's fault, and a loss while the page was hidden blames none. The card's details line now names the web
  copy's build (`tools/web/pwa.mjs` stamps the page with it) and, where the browser offers them, the phone's real
  model and versions; `hardware` says why a lighter kernel runs. CI's browser job kills Chrome's GPU process as the
  worker asks for the full kernel (the city then stands on the light one, remembered, the address clean) and again
  under the light kernel (the no-kernel card, then a start that asks for no adapter), under software WebGPU;
  `crowdKernelMemory.test.ts`, `gpuPipelines.test.ts`, `bootFailure.test.ts`, `realmBoot.test.ts` and
  `recoveryWiring.test.ts` pin the rules, the words and the wiring. Whether the phone's driver survives the light
  kernel is not known until it is tried there. Manual: When the city cannot start or stops.

- **The first walk's way out works from wherever you stand.** `spawn_subagents` asked only people within 5 m, and its
  loop stopped at the first skill nobody near knew (Robotics), so the exit program answered a swarm of 0 and
  `unlock_city` refused. The walk's own workplace stage leaves the visitor inside a room, where nobody can be asked
  over at all, so on the accessible path the uncloseable walk could not be finished (seen on the live copy). Now the
  exam sets its swarm to work through the same team runner Sloane's goals use (`onboarding/exam.ts`, `App.tsx`,
  `dispatch.ts` `swarmTeam`): one lane a sub-agent, dealt round all sixteen workplaces' desks, opened from anywhere,
  with anyone within earshot who has a desk's skill asked over by the runner. It answers with the lanes still running
  after their first tick, says which team it replaced, caps at the runner's 32, and opens nothing while the page is not
  contained or the realm is halted; on a map without workplaces (a surveyed region) it says the lanes read around
  where you started and that nobody is asked over. The swarm stays at work after the city opens (`lanes`, `lanes
  stop`), and the MIC chip counts a team at more than four desks in workplaces ("Team 24 · 16 workplaces") rather
  than naming all sixteen. The walk stays uncloseable. The browser smoke's `walk` scenario now runs the program from
  where the workplace stage leaves the visitor, checks that nobody within earshot could be asked over there, and reads
  the swarm back with `lanes`.

- **A phone whose GPU refuses the crowd's kernel gets a lighter one, and a card that says what the GPU said.** Chrome on
  an Android phone (a Mali-G52) stopped at the boot with "crowd.wgsl pipeline validation failed: [Invalid
  ComputePipeline "crowd.simulate"] is invalid due to a previous error. - While Validating GetBindGroupLayout (0)". Not
  a limit the crowd was over: every pass sits within the limits WebGPU promises every device (simulate binds exactly its
  eight storage buffers, a 128-wide workgroup, an 11 KB uniform, no extension). The pipelines were built with
  `createComputePipeline` inside a validation error scope, which keeps only the first validation error; a GPU driver
  refusing to build a kernel is an *internal* error in WebGPU, which that scope never sees, so the first validation
  error it saw was the follow-on one, which names nothing. `src/01_Initialize_World/gpuPipelines.ts` (new) compiles a
  module's passes with `createComputePipelineAsync`, whose `GPUPipelineError` says whether WebGPU refused the shader
  (validation) or the GPU's own compiler did (internal), in the browser's words, with the module's compilation messages
  (line, column and the source line quoted); the crowd's buffers, bind groups and spawn stand under validation,
  out-of-memory and internal scopes at once (the page's cull and the flow field's solver the same). When the full
  simulate pass is refused for anything but an error in the WGSL itself (the GPU's own compiler, which Chrome reports as
  an internal error and Safari as validation; a pipeline rule), `crowdSim.ts` climbs down a ladder of kernels
  (`crowdCompute.ts` `CROWD_KERNELS`), every refusal kept for the record: the same module at 64-wide workgroups (a phone
  GPU's core seats fewer threads of a kernel this size than a workgroup of 128 asks for), then the light kernel,
  `crowdWayLite.wgsl` in the place of `crowdWay.wgsl` (new: the room and lot routing moved out of `crowd.wgsl`, the
  functions unchanged), which walks someone asked over indoors by the straight line, or round the first piece of
  furniture in its way by a corner, and onto a lot by the straight line, instead of the trail following and the
  lot-corner search; the First-Law sensing, the contact, the containment, the detour round standing cars, the commute
  and the flocking are the same `crowd.wgsl` on every rung. The recovery card has its own words for the driver ("This
  device's graphics driver couldn't build the crowd": update Chrome and the phone's system software; on an iPhone, iOS,
  whose graphics come with it), names the adapter when the boot fails before the engine stands, and its details carry
  the driver's words, the kernel it refused and the worker's uncaptured GPU errors; `hardware` at the console names the
  kernel that runs on a row of its own. `crowdCompute.test.ts` pins every pass of every kernel within the default limits
  (bindings a stage, workgroup size and storage, the uniform, every buffer and every dispatch at the largest crowd), the
  narrow kernel as the full module at half the width, the light kernel's drops and keeps, and the ladder with its
  messages; `bootFailure.test.ts` and `commands.test.ts` pin the card's words and the console's row. The browser job now
  compiles every rung's five passes under Chrome's software WebGPU as well (`tools/browser/kernels.mjs`, `checks.sh
  page-kernels`), the evidence the fallback kernels keep compiling where no runner has a phone's GPU. Whether that
  phone's driver accepts the narrower or the light kernel is not known until it is tried on one; if it refuses them all,
  the card now shows what it said. Manual: When the city cannot start or stops.
- **The page no longer ships its shaders' comments.** The `.wgsl` files are imported as text, so the single file carried
  every comment in them, and the crowd's shaders twice (the page's bundle and the physics worker's): about 83 KB that no
  GPU reads. With the light kernel's file, the phone layouts, the context growth and the customizer's shoes, frames,
  watch and pin together the page came out 8 KB over its byte budget (`tools/verify/page_dist.mjs`); rather than raise
  the budget, the build now hands over each shader without its comments (`vite.config.ts` `leanShaders` in the page's
  plugin list and the workers', `src/01_Initialize_World/leanWgsl.node.ts`; the dev server serves the same text). Only a
  comment's text and the spaces before it go: every line keeps its number, so a compilation message on the recovery card
  still names the file's line, and each file's licence header stays word for word. `leanWgsl.test.ts` pins every shader
  line by line against its source, WGSL's comment rules (nested blocks, every line break the language has) and the
  plugin in both lists; `tools/browser/kernels.mjs` compiles that same text in the browser job.
- **A chat-format server with a small window answers a long prompt instead of refusing it.** The chat format
  (`09_Cognition/localCompute.ts` `chat`, used for llama-server, LM Studio, vLLM, SGLang and Ollama's chat format)
  always asks for answers of up to 2,048 tokens, and SGLang from 0.5.10 and vLLM up to 0.15 (by their sources,
  vLLM's read back to 0.5.5) refuse with 400 when the prompt and that cap together are longer than the model's window
  (SGLang up to 0.5.10.post1 also when they fill it exactly), so the agent gave no answer, only a sentence saying the
  server failed (400). Now a 400 that says, in SGLang's sentence or either of vLLM's (one up to 0.10.0, another from
  0.10.1), the window and the server's count of the prompt is sent once more, the same body with the answer cap
  lowered to one token under the window less the prompt, when the window less the prompt is at least 256 tokens
  (`ANSWER_MIN_TOKENS`, a starting value); with less, one sentence says the prompt leaves no room in the model's
  window. SGLang before 0.5.10 sends this refusal inside a streamed answer, and vLLM 0.16 to 0.31 in other words with
  the prompt's count cut short, so there it reads as before; vLLM 0.32 lowers the cap itself. The cap only comes
  down, by the server's own numbers and never an estimate: a request a server accepts is sent byte for byte as
  before, any other 400 reads as before, the retry is sent once and under the same stop and waits, and one that
  cannot reach the server or is refused this page (403) is the server's failure, so auto neither looks again nor
  answers twice for it. `localCompute.test.ts` pins the three sentences, copied from the servers' sources with the
  file and line, against fake servers on this machine: each retries with one token under the window less the prompt,
  2,048 and 256 tokens of room retry (with 2,047 and 255) and 255 does not, a second refusal is the answer, a 403 on
  the retry or one that cannot reach the server is the server's failure and any other failure of it keeps its own
  code, a stop during the retry closes it, so does what is left of the answer's one first-piece wait, and other
  bodies and statuses are as before; `router.auto.test.ts` shows one ask sends at most one more request for it. No
  real SGLang or vLLM ran it.
- **The first walk's card on phones.** Upright, the card stood over Sloane's name question on every first run (390 ×
  844), and held sideways it was squeezed into a strip 30 to 50 px tall above the thumbs, over her chip. Now
  (`onboarding/FirstWalk.tsx`): anywhere but the wide side-by-side place it steps aside while her card is open; upright
  it stays under her chip (`--chip-bottom`) and above the buttons; sideways it stands between the stick and the buttons
  (`--touch-left`), above the HUD's chips at the foot (`--hud-foot`, published by the compact HUD and by the hidden
  HUD's captions). Where that band is short of 8 rem (a large text size, captions or a shop's chip at the foot),
  Sloane's chip moves up to the top row and the card rises under it over the HUD's header and readout, both reading
  one CSS step (`Concierge.tsx` `CHIP_TOP.walk`) on the foot latched at its highest until the window changes size
  (`footPeak.ts`), so captions coming and going never move them. At the wheel sideways the card steps aside (the
  car's buttons fill the band) while Sloane still says its lines, and the touch Menu's sheet now opens over the card
  (`TouchControls.tsx`, z 1060). The browser smoke's new `walkphone` scenario checks all of it on an iPhone: the card
  away during her question, clear of her chip, the minimap, the foot chips and every touch control upright, at
  874 × 402, 844 × 390 and 667 × 375 sideways and at 125 % and 175 % text, under the Menu's sheet, the latch held and
  let go, and the wheel both ways; it fails three ways on the old layout. A real phone is unverified.
- **Craft show red to port and green to starboard, and planes bank into their turns.** A craft's body has its right
  side on +z under the view's yaw (`craftView.ts`), but the drone's and the plane's red light sat on +z, and a plane
  rolled its outer wing down through a turn. The side lights move to their own sides (the new ferry's too), the bank
  lowers the inner wing, and `craftView.test.ts` now pins both: every side light on its side of the body, every
  craft's +z on the right of travel as the stream places it, and the plane's right wing down in a right turn. The
  drawing only; no craft moves differently.
- **A scrape along a lot wall replays to the bit.** The city's lots are boxes that overlap (a plinth, and buildings
  raised from the street inside it), so a street face was two solid faces in one plane up to the plinth's top. A
  chassis working its corner along it got two identical contacts, and how Rapier split the impulse between them
  depended on which other bodies shared the broad phase's cell (the traffic beside a kerbside bay): the page's car
  and a network room's replay of it parted by one float32 step a frame (15 µm at 150 m, 13 mm after ten seconds),
  and the room put an honest driver back every frame of the scrape; a steady slide along the doubled face also paid
  two frictions for one wall. `src/07_Execute_Actions/physics.ts` `solidBoxes` clips a box standing inside another
  to the part above it before the colliders are built, on the page and in the room alike (a box wholly inside is
  left out; boxes on top of, beside or straddling another are as they were; what is drawn is unchanged).
  `solidBoxes.test.ts` pins the clip, counts the city's clipped boxes (hundreds a seed) and replays the scrape beside
  thirty-five cars to the bit; `authority.node.test.ts` and `parity.fuzz.test.ts` drive bay cars along their lot
  walls and are never put back. Manual: Ghost-mode collision.
- **A walking skirt let the swung thigh through its front, a leaning one let the shin through its side, and a midi's
  hem stood out ahead of the knee.** Before this, a skirt hung from the trunk alone except for the part of its hem a
  thigh carried, and that part tapered to nothing at the sides. On the CPU, at a brisk walk, the leading thigh came
  about 6 to 18 cm through the front of every cut. A worker leaning sideways at a desk, or a body pushed from the side, let
  the shin through the hem's side by up to 6.5 cm. A midi's hem, bound to the thigh's lever, rose 18 to 19 cm and
  tilted 60 to 64 degrees from vertical mid-stride. Now every cut but the straight one (0, the skirt as it always
  was) follows the legs fully from the knee-level ring down. The front goes with the leg that carries it furthest
  forward and the back with the one that carries it furthest back, handed over across 10 cm of the difference, so the
  hem never jumps from one leg to the other as the stride crosses over. The sides follow the leg on their own side. A
  midi's hem below the knee hangs from the shin, bent by 0.6 of the knee's bend, so the calf never kicks the hem's
  back inside out. Each cut's follow is about the least that keeps the legs inside. In the same model,
  measured where each leg vertex stands, on a neutral, a slumped, a long-legged and a short body at a walk, the legs
  stay within 1 cm of every cut but the midi pencil (within 2 cm), no hem point moves more than 4.5 cm in a 60 Hz
  frame, and no skirt triangle turns inside out. Bent 0.14 to 0.25 rad to either side, forward or back, the legs stay
  within half a centimetre. A hem's front never tilts further than the thigh swung under it. `humanoid.test.ts`
  checks all of it on every cut. The Customizer's side view now poses a skirt's rings as the shader does. It had drawn
  the hem up to 6 cm from the street body at a slumped or an upright posture.
- **A walking coat let the legs out through its front.** The coat hung from the trunk alone, so at a brisk walk the
  stepping thigh came 12 to 18 cm out through it on every body, measured on the CPU. Its panels below the waist now
  hang from its waist and follow the legs (`humanoid.ts` coatFollow and coatPose, `crowdBody.ts` bodyVertex): 0.9 of
  the thighs' carry at the knee-level height and below, and above it the carry of the point straight below at that
  height, growing in step with the depth below 0.98 m, so each panel turns about the waist with the thigh, hangs
  straight and is lit as one face. The front goes with the leg that carries it furthest forward and the back with the
  one furthest back. Carried point by point as a skirt is, with the share eased in, the panels stood out in a ledge
  between the 0.86 and the 0.7 rings, tilted 1.2 rad against the thigh's 0.67; now no band tilts more than 0.06 rad
  past the thigh and its own flare. A skirt under the coat follows the same way, at the same heights, the straight
  skirt too: one that stopped following where the coat covered it let the knee through skirt and coat at a walk, one
  hung from the trunk alone came 6 to 9 cm out through the coat's back at a desk lean, and with the skirt's rule one
  that followed 6 cm lower than the coat came up to 1.6 cm out of it. On the CPU, on a neutral, a slumped, an upright,
  a heavy and a short body, measured along the ray from the coat's axis through each point, the trunk and legs under
  the coat now stay within 1 cm of it at a walk and half a centimetre at a desk lean. Every skirt stays within 1 cm of
  it at a walk and at a desk lean, sampled over every triangle, and a midi keeps the legs below the coat inside it. On
  the far body's coarser coat, the trunk and legs stay within 1 cm and every skirt within 2 cm at a walk. The coat
  moves smoothly through the stride and never turns inside out. As a rigid panel, the coat's hem lifts 17 to 19 cm at
  the front at the far end of a stride, as a cut skirt's does (no cloth is simulated).
- **The skirt and the coat left a gap in their own shadows.** three's shadow pass draws a front-sided material's back
  faces alone, so an open shell's wall nearer the sun stayed out of the shadow map. The crowd's material now draws
  both faces into it (`shadowSide`).
- **A worker at a desk leaned toward the last push, not the desk.** The desk lean bends the body about the push's
  direction less the heading, and nothing set the push's direction at a desk. A worker who was never pushed leaned 0.06 to
  0.14 rad (the nod) to the side or backward, depending on which way the desk faced. At work the direction is now the heading (`crowd.wgsl`), so every worker leans toward the desk.
- **The crowd's shadow pass ran the whole paint.** three multiplies a shadow's alpha by the material's colour alpha
  (`Renderer._getShadowNodes` reads `colorNode.a`), so every body's shadow-map fragment stage carried the look's whole
  paint, the weaves, cuts, hair, skin and faces, about 138,000 characters per body, run for every shadow-map texel a
  body covers, for an alpha that is always 1. The crowd's colour now answers `.a` with 1 itself, and its shadow pass is
  the pose and the code dissolve's shadow mask alone: 1,105 characters for each of the eight bodies.
  `shadowShaders.test.ts` holds it under 4,096. Found when CI's browser job on this slice outran its 30 minutes, every
  suite 1.5 to 2 times slower than on `main`.
- **The sleeves, the hands, the legs, the shoes, the bag, the skirt, the long hair, the bob, the ponytail and the
  long beard were drawn inside out.** The loft lays a tube's quads counter-clockwise seen from outside (the face three draws) only when its rings run from
  the bottom up, and it closes `capTop` on the last ring and `capBottom` on the first. These tubes listed their rings
  from the top down, so their outer faces were culled: each showed the inside of its far wall, lit by normals pointing
  in, and the hands and the shoes closed with a cone from the wrong ring (a point below the wrist, a spike inside the
  shoe), the soles left open. On an arm or a leg the outline hid it; on the skirt the legs stood in front of its back
  panel, so the knees seemed to come through. `humanoid.ts` now lays every tube from its lowest ring up (no ring
  moves), and `humanoid.test.ts` checks that every round tube's triangles face out on every body, near and far, that
  every cap lies past the ring it closes, and that the skirt's hem faces out. In the code since the first bodies
  (#59); found in this slice's SwiftShader screenshots (`/mnt/project-files/screenshots/lower-cuts/`), not yet seen
  on real hardware.
- **Sloane no longer takes the focus from a halted city's way-out card.** The Concierge became visible when the boot
  veil finished fading, whatever the city's state, and its name field took the keyboard focus from anything but
  another text field, so a halt inside the veil's last second (the browser smoke's thrown frame right after the veil
  lifts, or a graphics reset then) showed the recovery card with Restart focused and, a moment later, Sloane's
  question with the focus: Enter typed a name instead of restarting. `App.tsx` now hides the Concierge while the city
  is halted, as the look card and the action card already were (`recoveryWiring.test.ts` and `lookWiring.test.ts` pin
  the line), and the browser smoke's card check names what holds the focus when it is not Restart. Seen once on
  `main`'s CI after #65 merged; the same tree had passed the job forty minutes earlier.
- **A pedestrian pinned on a standing car, and the car held by them.** A pedestrian whose way to their corner ran
  through a car's contact footprint (a car parked across the sidewalk, or the player's car stopped on one) was pushed
  out of the footprint every tick while their walk kept pressing in, so they stood at the bumper for good, staggering;
  from inside the widened footprint they read as 0 m to the car's First-Law corridor, which held the car's reverse, so
  the car and its pedestrian locked each other (seed 11 of the city: agent 17 on car 0 for 59 s of 60, a push every
  tick). Now the part of a walk pressing into a car comes out of it, as a wall's does, so the step slides along the
  body instead of being set back; a pedestrian whose next 6 m run through a standing car (under 1 m/s) steers for the
  footprint corner with the shortest clear way round, 0.3 m off the body; and a corner or door front a standing car
  covers counts as reached from anywhere round the car, so the leg ends instead of waiting on it. Traffic on its rings
  never locked, so nothing changes for a moving car. The crowd shader now runs on the CPU under test: `wgslHost.ts`
  compiles the WGSL subset it is written in to JavaScript, checked against the GPU's own `Params` layout and against
  TypeScript copies of its pure functions over 12,000 random cases, and `crowdHost.ts` is the same sensor over it,
  with the GPU's one-step lag. `crowdSoak.test.ts` soaks the whole realm with the shipped pedestrians on every change:
  eight cars parked across the sidewalks for 60 s, and 48 cars on their rings with 500 people for 1,800 ticks, no
  pedestrian pinned on a car for 5 s and no car reading one at 0 m for 10 s. The nightly fuzz workflow runs the
  traffic soak for 10,000 ticks (`SOAK_TICKS`).
- **The asset gate read "burgundy" as a gun.** The containment rule (`assets/cc0.ts`) purges any name that holds
  `gun`, and its short list of ordinary words that merely contain it had no colour in it, so an asset or a generated
  name with burgundy in it would have been purged. It is allowed now; the wardrobe's burgundy pantsuit showed it.
- **A lost GPU left a city that ran on invisibly.** The page's own device lost after the boot (a driver reset, the GPU
  process gone, a phone taking the memory back) only wrote to the error list while the HUD carried on over a frozen
  frame; it now halts the city and shows the graphics-reset card. Lost while the page was hidden, the page restarts
  by itself when it is shown again, at most once every two minutes and never where it cannot keep the time of the
  last restart (no storage); lost while visible, the card waits for Restart.
- **The frame loop could die silently**: one throw in a frame stopped the requestAnimationFrame loop for good, a
  frozen city with a live page. A throw before the first frame now fails the boot with the card; after it the loop
  carries on, and 30 throws in a row halt the city with the card.
- **Boot failures that hung or leaked.** The lakefront map builder's worker crashing left the onboarding waiting
  forever (its error event now rejects the build); a physics worker fault while the page compiled was swallowed and
  the city started on a closed client with frozen physics (it is held and refuses the boot); a boot that failed
  partway kept its GPU device and physics worker running under the message (both are released); the first frame now
  draws inside a WebGPU validation scope, so a draw the browser refuses fails the boot with its words. The crowd's
  10 s window for its first GPU reading counts only the time the worker ran, so an iPhone switched to another app
  while the city starts no longer comes back to a failure.
- **The adapter is the worker's.** The page now asks for the GPU itself, as the physics worker does (a full adapter,
  high performance), and hands the device to three.js with the same features three would ask for, instead of three's
  own request at the compatibility feature level; the answer tells the card which of no adapter, a compatibility-only
  adapter or a refused device it is. Every existing scenario of the browser smoke still boots.

- **The city never started on some Chromium builds**: three r186 sets `swizzle: 'rgba'` on every texture view, and
  builds that still type that field as a dictionary threw on the first one. `world.ts` drops the identity swizzle.
- **The crowd's flow field always ran on the CPU**: both of its GPU pipelines used an automatic layout holding only
  the bindings each entry point reads, so its six-binding group failed validation on every device and the page fell
  back silently. They now share one explicit layout, held equal to `flowField.wgsl`.
- **Players 2–4 could not enter, leave or right a car** in split screen: the frame loop took those presses from player
  1 only. Each pad's south and north buttons now act for its own player. In a network room, which replays player 1
  alone, only player 1 opens a car door, and anyone else driving when the room starts is put out of the car.
- **Command chords on a Mac left the avatar walking** (macOS sends no key-up for a letter pressed with Command):
  a Command chord holds no key, and Command's key-up lets go of the held ones.
- **Space clicked the last button the mouse pressed**: Space and the arrows never click a button a mouse click or a
  tap left focused (also after another window and back, or with a key held through the tap), and are always the
  game's under a captured mouse; a button reached with Tab still presses with Space (where it came from is judged as
  focus arrives, since Chromium counts any key as keyboard use). The
  right mouse button opens no menu over the city, and the arrows and the right Shift move and run too.
- **Safari zoomed the page into any text field under 16 px**; on a touch screen every field now reads at 16 px.
- **A mouse driver's spike could spin the view**: a captured mouse asks for raw counts where the browser has them, and
  a jump far faster than the mouse was moving is dropped (judged per millisecond, so a long frame's merged movement is
  kept; out of rest a move is timed over its own frame, so a jump out of stillness is a spike and a turn from rest is
  not; two events in a row are never dropped while the mouse moves).
- **Touch layout on small and upright phones**: held upright while driving, Ping, Reset and Exit car stand in a
  column clear of the stick, and on a phone under 376 px across the rows that would reach the stick stand as columns;
  the Menu opens from the touch itself, so it works with a thumb on the stick, and its sheet never runs off the screen;
  Sloane's card stands clear of the buttons and scrolls inside itself on a short screen, and her chip rises above the
  buttons on a short phone in landscape (moving left of the minimap under browser bars), also with a pad paired; on an
  upright phone her chip covered the foot of the HUD's readout and, at the wheel, the car's message, and it now stands
  below the HUD's panels (at the wheel below the message, cut to a line) and above the buttons; on a short phone in
  landscape a message stood over the stick (and, 568 px across, the Menu), and it now takes the readout's place; the brakes are a size smaller on a short screen; at the wheel the Menu sits before Ping, clear of the speedometer; a
  mouse moving on a touch laptop puts the overlay away (and its Run toggle with it), while a tablet whose main pointer
  is the finger keeps it.

- **Someone asked over could be lost in a room or by its glass.** An operator up on an AGV dock, resting in a table's
  corner or leaning on a piece's end sent the recruit back to the hub or held them on the next face, and a recruit in
  tow lost the operator in a dead end between the docks or round the end of a long rack. The way across a room now
  aims at the floor beside the piece (0.40 m off it), and follows the operator's own trail on foot where neither a
  straight line nor one piece's corner leads (`OperatorTrail` in `skills.ts`: their last 16 points, packed into the
  crowd's uniform after the route table). Whether the glass stands between two people is now an exact line test
  against the panes of the room either one stands by, so someone in the doorway's band no longer talks through a
  jamb or flips between talking and coming; they start talking only where they see the operator clear of the glass
  and go round a jamb's outer corner into the opening. On the street the straight last stretch is taken only where it
  cuts no lot (a recruit who ran behind no longer stalls at a lot's corner short of an operator standing at a room's
  side wall), and the car's exit point is checked against the glass exactly, so a driver is never put out through a
  jamb's corner. Five review rounds then swept thousands of walks on the test mirror (some with positions kept in
  32-bit floats, as the GPU keeps them, at 60 to 144 frames a second); the edge cases they found are fixed, each with
  a test that failed first. The trail is followed only where the crowd can walk it (never over a dock the operator
  stepped over), lines along a piece are tested at the containment's own reach so nobody is led into a gap's mouth,
  and a recruit the corner way brings to a piece's corner walks on from it. By a lot with nothing on it (a park, a
  building standing back from its edge), a recruit talks from their own face when the operator is in reach of it,
  goes round its corner otherwise, comes right onto the face instead of easing to a stop millimetres short of
  talking reach, and stands still level with an operator out of reach instead of trading the field's arrow for the
  straight line every few frames. The crowd shader and its test mirror changed together; `naga` validates both
  variants. Unverified from the cloud (no GPU): the recruits on screen.
- **A runner beside a turning car could halt the realm.** At full lock a car's centre heads into its inner flank while
  the overhang behind the rear axle swings away; the Ring-0 audit judges a touch by the centre and the Sanctuary judged
  it by the flank, so a runner reaching the inner rear corner stayed solid where the audit read an impact
  ("Perimeter breached", 19 of 36 runs in the new test). The Sanctuary now takes the faster of the two. A promoted
  pedestrian's foot is measured where the audit sees it, off its lower leg, instead of at the leg's origin. Both were
  older than the walk-through change.
- **The periodic freeze** (docs/stutter-and-depth.md): the sky probe (the scene's reflection map) refreshed every 0.2 game
  hours, 12 s of real time at `?day=24`, by baking into a new render target and assigning its new texture to
  `scene.environment`; three.js keys every material's shader on that texture's node, so each refresh rebuilt every
  material in the scene on the main thread. The probe now bakes into one reused render target
  (`src/01_Initialize_World/envProbe.ts`), so the environment stays one texture object and a refresh costs only the
  generator's passes; each bake writes one `[envprobe]` console line beside the `[longtask]` telemetry. That the
  freeze is gone can only be seen on a machine with a GPU.
- **Far surfaces flashing**: the renderer now asks three.js for a reversed depth buffer (`depth32float`, near at 1),
  whose resolution follows perspective (0.12 mm at 1 km instead of 60 cm with the 24-bit forward buffer), so the
  Lakefront streets and sidewalks laid 3.5 to 4.5 cm over the ground no longer fight it at a distance. The sky mesh is
  pinned to the far plane under the reversed convention (three's SkyMesh pins itself to what becomes the near plane),
  and the crowd cull's frustum is cut with the camera's own coordinate system and depth convention. Unverified from
  the cloud: the look on a real GPU.
- **`npm test` on Node 24 failed three tests of the in-page model's crash guard** (every mark carried a `lock` field
  the tests did not expect): Node 24 ships `navigator.locks`, so the test harness, which named no Web Locks, picked up
  the host's and held a real lock in the test's own process, where a page that "dies" loading cannot die. The harness
  now has no Web Locks unless a test hands it a fake (the two-tab test does); the product is unchanged. CI runs Node
  22, which has none, so it never saw this; a laptop run on Node 24 did.
- **A Windows run from a fresh ZIP loses fewer tests to the on-access scanner.** The three tests that read the whole
  tree (compliance, zero trust, air gap) now wait out a file the scanner holds again after the warm-up
  (tools/test/held.mjs: the warm-up's own pause and retry, at the read, on Windows only), and the wllama pin test
  copies the installed package into its temporary folder instead of linking it, since a directory symlink on Windows
  needs a privilege most accounts lack. A test file the runner itself cannot open at import still fails that file
  (one of a laptop run's seven failures); only a folder the scanner has seen, or one outside Downloads, avoids that.
- **Two high npm audit findings**, both in build-time tools that never reach the page: vite 8.3.1 → 8.3.5 (with
  rolldown 1.2.15 and postcss 8.5.31 under it) and source-map-js 1.2.1 → 1.2.2; the lockfile alone changes.

- **Lakefront streets under the pavement and the lawn ("grass above the roads").** Past a few metres a Lakefront
  Metro street showed as pale sidewalk with no asphalt or markings, farther out as lawn, and a causeway over the lake
  as lawn end to end. The region's road, sidewalk and water materials asked for a negative polygon offset, and three
  r186's WebGPU backend hands it to the pipeline unflipped under the reversed depth buffer the page uses, where a
  negative bias moves a surface away from the camera: by more than the 4.5 cm a street stands over the ground beyond
  about 18 m. No surface asks for an offset now; each lies at its own height (`SURFACE` in `region/regionWorld.ts`),
  which the reversed buffer resolves at any distance in view, and the result is the same under a three that flips
  the sign. Found with it: where two streets cross, their ribbons lay on one plane and their markings fought, so a
  junction gets a patch of plain asphalt over the carriageways' overlap and, with sidewalks, of plain pavement over
  the sidewalks', cut at a ribbon's end for a T or a corner. And with the offsets gone the map's edge still showed
  lawn over a causeway and lake over its road: the ground was two 8.5 km triangles and a lake strip one 2.5 km
  rectangle, too far from any pixel for the depth interpolated across them to keep the surfaces' centimetres, so every
  flat surface is now drawn in pieces of at most 128 m (`SURFACE_PIECE`), the ground as a grid, the water cut to
  cells, the ribbons split. Verified by `region/surfaces.test.ts` (every crossing of the generated metropolis and the
  north ridge, point by point; every piece's length; the water's area) and by the built page rendered in a headless
  Chrome on the software WebGPU adapter: asphalt and the double yellow line to the horizon where pavement and lawn
  were, the lake beside the causeway. A laptop's own picture is unverified. `docs/stutter-and-depth.md` §4.

- **Sloane's rewording no longer kills the model loading in this page.** The brief's 4 s rewording asked the page's
  mind, and an answer's stop ends the load it started (`src/09_Cognition/inPage.ts`), so with a model file kept and not
  yet loaded every brief began a load and killed it at 4 s. The rewording now asks nothing while that model is still to
  be loaded (`InPageMind.cold()`, checked in `src/App.tsx`; under auto only until a look finds a server); the
  planner's sentence stands meanwhile.

- **Sloane answers on a slow phone instead of "The model took too long to answer."** On a Mali-G52 phone (Brave,
  Lite) the site's model never wrote a word. The page reads the whole prompt before the first token, and on the lite
  profile it read about 600 tokens on one thread in steps of 256: below about two tokens a second, the gap between two
  progress reports outlasts the 120 s stall wait (and the first piece's 300 s), and the reply is given up. The waits
  are unchanged; the work inside them is smaller and said. A conversation (`AnswerRequest.talk`, set by
  `onboarding/voice.ts` sloaneChat) now sends a short system prompt, the 14A conduct core and the guide's line
  (`src/09_Cognition/localCompute.ts` TALK_PROMPT, through `systemFor`, which every provider uses): the expertise rule
  and the city actions it leaves out were most of the prompt, and a conversation is bound to no one and never acts.
  Phones and the lite profile read the prompt 64 tokens a step (`src/09_Cognition/inPagePlan.ts` PHONE_BATCH), so a
  phone needs about half a token a second to stay inside the stall wait. The card says what the model is doing for
  that reply before its first word ("Waiting for the model to finish another answer", "Loading the model in this
  page…", "Reading the conversation · 40%"): the request's own phase (`AnswerRequest.onPhase`, reported by
  `src/09_Cognition/inPage.ts`), never another answer's. A reply that still runs out says which wait ran out beside
  **Ask again**; a stall while the prompt is still being read now says so (`src/09_Cognition/wllamaRuntime.ts`; it
  said "in the middle of the answer"). The `ask` cache line counts a prompt that does not open with the base reality
  (a conversation's) as paged apart, not as a fork. Verified by unit tests and the site-model browser run on headless
  Chromium; the cause is read from the code and the phone's report, and the phone's own speed is unverified until it
  is tried there.

- **The browser smoke's clicks on Sloane's card no longer fail together after one miss.** `sitemodel`'s second visit
  failed once in a while on CI (main 05d00af, browser (2)): the card's trail showed the first click on Sloane's chip
  landing on the city's canvas, and the two retries landing there too. A click on the canvas takes the pointer
  (`src/04_Connect_Hardware/input.ts` capturePointer), headless Chrome grants the lock, and under the lock every click
  goes to the canvas wherever it is pressed. `tools/browser/smoke.mjs` clicks through `clickOn` now: it lets the lock
  go first, finds the element's centre again with the mouse over it, and presses only where the element still is.
  The card's trail notes pointer lock changes too. Checked locally by forcing a first click onto the canvas: the
  scenario passed.

## [1.0.0-stable-beta] - 2026-10-12

The V2 stable release overhaul (Phase 21, PRs #17, #18 and #19) and Phase 2 (PRs #20, #21 and #22), with everything
merged since `v1.1.0-stable-release`. Tagged `v1.0.0-stable-beta`; the OS media are baked and the Windows app is
built by the two release workflows on that tag.

### Added

- **Rain mode** ([#17](https://github.com/cassius-software/Crimson-Noir-AI-Agent-City/pull/17)): world-space falling code on every surface, as triplanar functions inside the
  page's three.js node materials (`src/01_Initialize_World/matrixMesh.wgsl`); one global state word (time, mode,
  floating origin) packed into the materials' uniform and the crowd's parameters; toggled with the M key or `rain on`
  in the console. In rain mode pedestrians drop to the static-world collision bit, so people and cars pass through
  each other while the ground and lots still hold; the floating origin snaps the camera to whole metres. Lakefront
  meshes take the mode through the region path. Unverified from the cloud (no GPU): the shaders compiling and their
  look on a real device.
- **Lakefront Metro** ([#18](https://github.com/cassius-software/Crimson-Noir-AI-Agent-City/pull/18)): a seeded, deterministic Greater-Toronto-analogue map with no real place
  name (a test asserts it): a lake behind a wandering shore with a harbour, a dense financial core on the water with
  The Spire on the waterfront (168 floors, 554 m), ravines running north to the lake crossed only by arterial bridges,
  a suburban grid with skyscraper transit hubs, five regions (Lakefront Metropolis, West Sprawl, The East Bluffs, North
  Ridge, The Grand Ravine) as JSON layouts under `world/lakefront/`, loaded through the existing region path.
  **Wren's onboarding**: four one-word questions, a choice of Downtown, West, East, North or Ravine, the map built in a
  worker, "Walk in" landing in the chosen region; `?onboarding=0` is the expert path. **The CC0 asset gate**
  (`assets/cc0.ts`) purges every weapon name by case-insensitive containment with a short allowlist, and screens every
  name entering the page.
- **Zero-copy physics bridge** ([#19](https://github.com/cassius-software/Crimson-Noir-AI-Agent-City/pull/19)): every car, avatar and pedestrian's position and state word in one
  buffer shared between the physics worker and the page under an Atomics spinlock (a `SharedArrayBuffer` when the page
  is cross-origin isolated, which the dev and preview servers now are through COOP and COEP headers; a plain buffer of
  the same layout otherwise). Measured in Node at 14,000 pedestrians over 10 s: 58 short garbage collections on the old
  message path, 1 with the bridge. **GPU flow-field routing**: summoned pedestrians follow a GPU-solved flow field
  round buildings, with a CPU fallback that warns once in the console. **Ragdolls** left the vehicle contact layer.
  **Cloud fallback**: below 30 fps for 2 s, complex prompts bound for Ollama or llama.cpp go to the Claude provider
  through the existing loopback gate.
- **The one-click Windows app** ([#21](https://github.com/cassius-software/Crimson-Noir-AI-Agent-City/pull/21)): a Tauri 2 shell (`src-tauri/`) around the very same
  `dist/index.html`, borderless, with a frosted glass title bar in the brand's tokens (Mica on Windows 11, best
  effort) and COOP/COEP headers so the physics bridge takes its shared-memory path. The `windows-app` workflow builds
  `Crimson Noir Agent City_<version>_x64-setup.exe` and the bare executable on every pull request and push to main,
  and uploads both to the GitHub Release of any `v*` tag beside the OS media. Verified in CI on a Windows runner;
  Mica, WebGPU under WebView2 and the window's look on a real desktop are not.
- **Wren's quiet first minutes** ([#22](https://github.com/cassius-software/Crimson-Noir-AI-Agent-City/pull/22)): for five minutes after "Walk in", Wren watches what a first
  visitor does and, after thirty quiet seconds, says one plain line in the concierge card (look around, walk to The
  Spire, talk to someone, press M, turn the clock), at least forty-five seconds apart, skipping what is already done,
  never called a lesson, never twice, never over an open question. The pure, clock-injected mentor is
  `src/09_Cognition/tutorial.ts`.
- **The swarm's short-term memory** ([#22](https://github.com/cassius-software/Crimson-Noir-AI-Agent-City/pull/22)): every recruited person keeps the last three moments with the
  player (who, what, where, when on the city's clock) and a one-sentence account of their surroundings
  (`src/08_Swarm/shortTerm.ts`); both ride every provider's system prompt under one heading within a 600-character
  budget, and with no backend answering the person still answers from a script built from that same context.
- **Long-task telemetry** ([#20](https://github.com/cassius-software/Crimson-Noir-AI-Agent-City/pull/20)): a `PerformanceObserver` on the browser's `longtask` entries writes one
  silent `console.debug('[longtask]', …)` line per main-thread stall over 50 ms, with the task's start and duration,
  the JS heap in MiB and the number of live worker threads (the physics worker is the WASM thread); 8 lines per 10 s,
  then one dropped count. A browser without the API gets a no-op.
- **`npm run verify`** ([#16](https://github.com/cassius-software/Crimson-Noir-AI-Agent-City/pull/16)): a Node port of the formal verification runner, so the proofs run from
  cmd.exe or PowerShell without a POSIX shell (Kani still needs Linux or WSL; the WASM byte comparison is skipped on
  Windows, where rustc embeds backslash paths). The README has a Windows paragraph.
- **This changelog** and the version fields set to `1.0.0-stable-beta` (package.json, package-lock.json, brand.ts,
  src-tauri/Cargo.toml and Cargo.lock, from 1.4.0).

### Changed

- **The README is the one-page overview**, every claim checked against the tree and CI; the 2,161-line manual moved to
  `MANUAL.md` unchanged ([#14](https://github.com/cassius-software/Crimson-Noir-AI-Agent-City/pull/14)). Facts fixed on the way: the console's stack machine is `r0`; the 38
  sandbox probes are "denied in the container, with a weakened control", not formally denied; the three isolation
  layers are named.
- **Stable release polish** ([#15](https://github.com/cassius-software/Crimson-Noir-AI-Agent-City/pull/15)): drivers react on the exact frame their perception latency allows; a
  small on-foot drift in a room is corrected under the player's feet (at most 0.25 m) instead of pulling them back;
  remote snapshots ease over 0.1 s; a released ragdoll's pedestrian is placed where the rig stood (0.00 m jump, was
  0.66 m); the code-dissolve keys are whole numbers so cells stay distinct at any uptime and the shadow moiré is gone;
  crowd draw lists hold the whole crowd per body; density fades over 8 m, LOD spreads ±10 %, a new quality tier glides
  in over 30 frames; ghost view draws every glyph; the 24 fps pacer holds 24.000 fps on jittery 165 and 240 Hz
  displays; AI cars corner at 0.579 m (was 0.787 m) and hold 0.180 m on straights; a follower passes a parked car after
  6 s and bonnet rays see rejoining cars.
- **Streamed model answers are screened a whole word at a time** ([#15](https://github.com/cassius-software/Crimson-Noir-AI-Agent-City/pull/15)): a refused word stops the model at
  once, auto-say never speaks a disengaged answer, the diary never recalls a line that fails the screen, and the screen
  reads leetspeak inside words.
- **Held source files on Windows are reported as held**, with the real error, instead of as missing modules
  ([#16](https://github.com/cassius-software/Crimson-Noir-AI-Agent-City/pull/16)).
- The handoff records v1.1.0-stable-release and Phase 19 ([#13](https://github.com/cassius-software/Crimson-Noir-AI-Agent-City/pull/13)): the published `BOOTX64.EFI` of that
  release rebuilds byte for byte in another container, so its PE timestamp is the commit's alone.

### Removed

- The tracked developer AI configuration (`.claude/`), as part of the zero-trust sweep; a guard test holds the
  attack surface ([#15](https://github.com/cassius-software/Crimson-Noir-AI-Agent-City/pull/15)).

### Security

- The zero-trust sweep ([#15](https://github.com/cassius-software/Crimson-Noir-AI-Agent-City/pull/15)) confirmed: no process spawning from strings anywhere, the room host
  token-authenticated and loopback unless told otherwise, the CSP `default-src 'none'` tested and property-fuzzed, the
  WASM modules import nothing (checked on the bytes). `'unsafe-eval'` remains for the operator console.
- The CC0 asset gate screens every asset name entering the page ([#18](https://github.com/cassius-software/Crimson-Noir-AI-Agent-City/pull/18)).

### Counts

`npm test` grew from 1,316 tests at v1.1.0-stable-release to 1,414 (1,403 pass, 11 skipped without the OS bridge
binary, as before) at the merge of #22 (1,423 with #20). The Z3 theorems (15) and Kani harnesses (14) are unchanged
and ran green in every one of these pull requests' CI.

## [1.1.0-stable-release] - 2026-10-09

Phase 19: the data-oriented SIMD rewrite of the Global Matrix tick (four agents per SSE2 register, bit for bit equal
to the scalar Kani reference, fingerprint 0x83765bab) ([#12](https://github.com/cassius-software/Crimson-Noir-AI-Agent-City/pull/12)); the zero-trust self-heal sandbox with 38
escape probes denied in the container ([#10](https://github.com/cassius-software/Crimson-Noir-AI-Agent-City/pull/10)); dual licensing with headers on every source file and a CI
header check, plus the brand tokens, marks and style guide ([#9](https://github.com/cassius-software/Crimson-Noir-AI-Agent-City/pull/9), [#11](https://github.com/cassius-software/Crimson-Noir-AI-Agent-City/pull/11)); per-client proxy
throttles and the nightly fuzz workflow ([#7](https://github.com/cassius-software/Crimson-Noir-AI-Agent-City/pull/7)); the terminal renamed "Crimson Terminal" ([#8](https://github.com/cassius-software/Crimson-Noir-AI-Agent-City/pull/8)).
Baked from main 2ad02e1: proofs, tests, two byte-identical bakes, both QEMU boots, eight published files.

## [1.0.1-stable-release] - 2026-10-08

Phase 18: the Kani/Z3 proof step gating the release bake, the first CI on pull requests and main, the self-healing
agent that opens `selfheal-*` pull requests and never merges, SIPOC telemetry and the chaos campaign
([#3](https://github.com/cassius-software/Crimson-Noir-AI-Agent-City/pull/3), [#4](https://github.com/cassius-software/Crimson-Noir-AI-Agent-City/pull/4), [#5](https://github.com/cassius-software/Crimson-Noir-AI-Agent-City/pull/5)); the EFI build made reproducible across hosts with `/DEBUG:NONE`
([#6](https://github.com/cassius-software/Crimson-Noir-AI-Agent-City/pull/6)). A new tag because `v1.0.0-stable-release` already named pre-Phase-18 media.

## [1.0.0-stable-release] - 2026-10-07

The first published media of Crimson Noir OS, before Phase 18.

[1.3.0-stable-beta]: https://github.com/cassius-software/Crimson-Noir-AI-Agent-City/releases/tag/v1.3.0-stable-beta
[1.2.0-stable-beta]: https://github.com/cassius-software/Crimson-Noir-AI-Agent-City/releases/tag/v1.2.0-stable-beta
[1.0.0-stable-beta]: https://github.com/cassius-software/Crimson-Noir-AI-Agent-City/releases/tag/v1.0.0-stable-beta
[1.1.0-stable-release]: https://github.com/cassius-software/Crimson-Noir-AI-Agent-City/releases/tag/v1.1.0-stable-release
[1.0.1-stable-release]: https://github.com/cassius-software/Crimson-Noir-AI-Agent-City/releases/tag/v1.0.1-stable-release
[1.0.0-stable-release]: https://github.com/cassius-software/Crimson-Noir-AI-Agent-City/releases/tag/v1.0.0-stable-release
