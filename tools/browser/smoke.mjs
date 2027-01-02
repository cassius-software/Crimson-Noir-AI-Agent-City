#!/usr/bin/env node
// Copyright (c) 2026 Julian Cassius Subban
// SPDX-License-Identifier: MIT
// Auxiliary tooling of Crimson Noir OS / Agent City, open source under the MIT License (LICENSES/MIT.txt).
/**
 * Why does this file exist? It is the browser smoke test of the built page (`npm run smoke:browser`): the 3D city booted
 * in a real Chrome or Chromium on the software WebGPU adapter (cdp.mjs SOFTWARE_WEBGPU), driven through the same input
 * events a person makes, on each kind of device the page has to work on:
 * - desktop: the procedural city's sixteen indoor workplaces handed to its crowd, keyboard walking, a mouse drag turning
 *   the head, a gamepad (a standard-mapping pad stood in for the real one) walking and turning, the Ring-0 console
 *   opened with the tilde key and answering, typing in it never moving the avatar, ~ and a ` after text typed in it and
 *   the key alone on an empty line closing it, ghost view and rain mode toggled from their keys, someone to talk to (a
 *   stand-in partner, window.__SIM__.talk) shown by the HUD's Talk chip, the T key opening the conversation with its
 *   field taking the keyboard even from a focused button, T's repeats typing nothing there, its panel clear of Sloane's
 *   chip, "hi" typed and sent with Enter answered in the transcript by the scripted provider chosen on purpose, Esc
 *   then closing it, and Done closing it again, no error event reaching the window through the conversation's steps (a
 *   ResizeObserver loop is reported only so); an agent's nature set at the console and by its dials on the wardrobe
 *   card, and Sloane's own tab beside it: each dial changing what the sample says at the press, "who are you?" on
 *   Sloane's card answered in the words the tab showed, "how old are you?" answered over a question that waits, "be
 *   yourself again" undoing it and the console agreeing; and a car entered, driven and left; and the software adapter
 *   left as every device that is not a Peak candidate is: its range stops at Ultra, three writes no GPU timestamps, and
 *   there is no Peak rule; nor is it a multisampling candidate: one sample a pixel everywhere (FXAA alone); its ambient
 *   occlusion built and drawn once at boot (its two pipelines), then skipped below Ultra; and the sound, turned on at
 *   the console, heard: it runs, and what reaches the output is loud enough (soundHeard: the page's own meter, not the
 *   word "running");
 * - phone: an iPhone's user agent, screen and touch (no mouse, no keyboard): the virtual stick walking, a drag on the
 *   right half turning the head, both thumbs at once, the Run and Ping buttons, and the menu that reaches what a
 *   keyboard reaches (the console, the clock, ghost view, rain mode, hiding the HUD), also with a thumb on the stick;
 *   on foot and at the wheel, at six phone and tablet sizes both ways up, every control on screen and clear of the
 *   others, the stick, the speedometer, Sloane's chip and her Controls card, the chip clear of the stick and the
 *   minimap, and the Menu's sheet inside the screen; on foot at each of those views the HUD's Talk chip clear of them
 *   all, a tap on it opening the conversation, and its panel judged as her card is and never over her chip (tucked away
 *   while the panel stands where no band is clear of it, and back once it closes), the microphone's badge a tap away
 *   while it stands, its field and Send in view, also at 200 % and 150 % text with two and three caption lines at the
 *   foot; conversations opened from the Talk chip at 200 % text upright (375x812) and sideways (667x375), one with
 *   captions coming and going at the foot, and no error event reaching the window through any of those conversations
 *   (a ResizeObserver loop is reported only so); a car entered from its button and, held upright while driving, Ping,
 *   Reset and Exit car clear of the stick, every text field reads at 16 px, and a mouse moving over a touch-first
 *   screen leaves the touch overlay where it is;
 * - controls: each of the fifteen control actions the city names (07_Execute_Actions/glyphs.ts ControlAction) pressed
 *   from each input family, and what the press did read back from the city: the keyboard and mouse (the look both with
 *   the mouse captured by a click on the city and as a drag), a gamepad, touch on an iPhone lying down and touch on an
 *   Android phone held upright; a family that leaves one action without its effect fails by that action's name; then
 *   the sound check run through on that phone, its microphone open (soundChecked), and brought back by the HUD's chip;
 * - bigscreen: a window larger than 1920 by 1080 (07_Execute_Actions/screenFit.ts), where the interface is laid out as
 *   at 1920 by 1080 and enlarged: one desktop page resized through eight sizes (a laptop's 1366 by 768 to 5120 by
 *   2880, an ultrawide, a screen stood on end), the fit the page set at each, every box of the HUD, Sloane's card,
 *   the first walk's card and a conversation at 3840 by 2160 against its own box at 1920 by 1080 (a line set in
 *   tabular figures by top and height), the named parts' widths there and at the other sizes above the base, every
 *   named part on screen, the console's place, height and text, and the text size on top; then a desktop's touch
 *   screen that large, whose touch buttons keep their size and whose stick walks;
 * - split: two players (?players=2) on two pads, one of them without the standard mapping: that pad moves nobody until
 *   a face button wakes it, then walks player 1, and player 2's own pad enters and leaves a car of their own; then
 *   ?msaa=1 split in two, both views drawn 4 samples a pixel on the renderer's own frame (the post chain is off, and
 *   with it the ambient occlusion: never built);
 * - file: dist/index.html opened from disk, the way the README says to play, with no server and so no cross-origin
 *   isolation (the bridge's private-buffer path); the model in this page cannot run there (Chromium refuses the
 *   runtime's module worker on a page whose origin is opaque), so `ask file` opens no picker and keeps nothing, and
 *   the runtime row says why;
 * - ultra: the top tier of the table pinned, so the shadowed, post and volumetric pipelines are compiled once and must
 *   validate; then Peak pinned above it for a few frames (Ultra's sun shadows, 240 m on the 8192-wide atlas of two 4096
 *   cascades, with Peak's wider sixteen-tap penumbra, 1.25 times the pixel ratio, detailed bodies to 90 m, the HUD
 *   reading Peak) and Ultra back after, with its penumbra and pixels, the ambient occlusion drawn every frame at twelve
 *   taps (sixteen at Peak); then Ultra again with ?msaa=1 under the cinema camera: the scene pass's colour and velocity
 *   at 4 samples (the sun shafts and the ambient occlusion reading its multisampled depth), nothing of it compiled at
 *   one sample through Low, Peak and Ultra, the occlusion skipped at Low and in rain mode and never compiled again, and
 *   ghost view and rain mode validating over it, rain mode's particles hidden until it is on and drawn only while it
 *   is (the tier's budget of them, their pipelines built by the first switch and by no later one); the Nix job runs
 *   this one too;
 * - peak: a big desktop faked in full (16 threads, 8 GB, a WebGPU adapter reading 'nvidia / blackwell / NVIDIA GeForce
 *   RTX 5090'), at ?fps=1 without the camera so only Peak's GPU rule can move the tier, with three's timing resolve
 *   replaced, before the page's first frame, by one that counts and gives nothing. It starts on Ultra, never above,
 *   with no GPU reading, its scene pass multisampled without being asked (msaaCandidate) and its ambient occlusion
 *   running at Ultra's twelve taps. Where SwiftShader's device has timestamp-query (recorded), the range reaches Peak, the engine
 *   resolves timings for the governor on Ultra, auto keeps a pinned Peak, the in-page model's hold on the GPU brings it
 *   down to Ultra and the release keeps Ultra, and GPU readings fed over the limit bring it down by itself (gpu busy)
 *   with its shadow distance and pixels. Where it has none, the range stops at Ultra, nothing is resolved, and auto from a
 *   pinned Peak lands on Ultra. SwiftShader still draws it: this proves the path from the profile to the GPU rule and
 *   back, not a big card's speed;
 * - lite: the weakest phone the city serves, faked in full (an entry-level Android handset in Chrome: its user agent and
 *   client hints, 412 × 915 at a device pixel ratio of 2.625, touch, 4 GB, and a WebGPU adapter reading 'arm / bifrost'
 *   like a Mali-G52), loaded without the light load's crowd, cars and scale, so the device profile decides them: the
 *   Lite tier, 2,500 pedestrians, 12 cars, frames drawn, the post chain never compiled and nothing multisampled
 *   and no ambient occlusion built (with ?lite=0, the post chain compiled, and ?msaa=1 still refused to a phone, which
 *   never builds the occlusion either), and the page's glass solid: nothing blurs the city behind a panel (with
 *   ?lite=0 the glass blurs). Rain mode switched on builds its particles then and drops the lite budget of them
 *   (2,048, no splash) with no error, and none once it is off. SwiftShader still draws
 *   it: this proves the path from the profile to the boot, not a Mali's speed. A model file picked from the Menu's
 *   Model file loads on the processor with the lite profile's row (4,096 tokens of context, at most two threads),
 *   the city's automatic tier (set to Minimal first) lowered to Lite while it loads and Minimal back after; an agent's
 *   nature and Sloane's tab on the wardrobe card by touch at 360 px across and at 200 % text, every button whole and as
 *   tall as a finger needs; the console the Menu opens has its prompt served by the on-screen keys, the phone's own keyboard kept down; the
 *   sound heard as on the desktop, voiced for a small speaker;
 * - inpage: the model kept in this page (09_Cognition/inPage.ts over wllama), cross-origin isolated and asked for two
 *   threads, with the tiny model tools/browser/tinyGguf.mjs writes (it answers "aaaa…" until its token limit):
 *   `ask file` through the console's own Enter and the browser's file picker, `ask gpu off`, someone who knows Design
 *   recruited from the crowd and asked, the city's automatic tier (set above the cap first) lowered to the cap while the
 *   model works and the tier from before back after, `ask stop` in the middle of an answer and the next answer whole
 *   (its reason, its token count and the hash of its prompt), the file still kept after a reload, the crash guard
 *   (the script stands in, `ask file load` clears it), a swarm step, and `ask gpu on` (whether the answer came from
 *   the GPU or the processor is recorded). The whole scenario is
 *   audited: every request from the page and from every worker it started (wllama's and its threads' among them)
 *   stays in blob:, data: or the page's own origin, no socket is opened, no security message is logged, and every
 *   worker the browser created was attached. Last, a worker the page makes from a blob is refused a fetch off this
 *   machine by the page's own policy (a CSP violation, not a failed name lookup);
 * - actions: a city action an agent proposes at the end of an answer (06_Make_Decisions/actions.ts, 07_Execute_Actions/
 *   acts.ts), driven with no model by the scripted provider chosen on purpose, with one tether (someone who knows
 *   Design): `ask design: make it night` proposes `set the clock to 22:00`, shown in the console with who proposes it,
 *   and waits (the clock unchanged); with the console closed the card takes focus on Refuse and the real Y key allows
 *   it, once (the clock, the HUD and the toast agree); the console opened again holds the card's decision and the done
 *   line, printed while it was closed; `n` refuses the next proposal and nothing changes; `ask stop` withdraws a
 *   waiting one; `operator lock` withdraws one and nothing waits past it, `act` reads while locked and `act ok` is
 *   refused; last, the proposer let go (`recruit dismiss`) ends a waiting proposal in the gateway's words (Aborted,
 *   Spatial Tether Lost), and `act log verify` shows every proposal, decision and end in a chain of 11 entries that
 *   verifies from genesis;
 * - tty: the console alone (?boot=tty), which must not touch WebGPU at all, and whose `ask` (after `operator unlock`)
 *   reaches the page's router: with nothing answering on this machine it prints the router's one sentence, and every
 *   request it made was a look at this machine, none for a model file; the console lessons (tutorial lists them,
 *   lesson 1 run line by line, its finished mark kept and listed); then the on-screen keys from a pad (none shown
 *   before a pad is used; Select raises them on the prompt, A types, the d-pad steps, X deletes, a click types, RT is
 *   Enter, B folds them to the chip, and a real keyboard's key puts them away);
 * - pwa: the installable copy a phone plays (tools/web/pwa.mjs, built from dist/ into a temporary folder) served as a
 *   static host serves it, to an iPhone: the manifest read through the page's policy, the icons, the service worker
 *   installed, the second load cross-origin isolated by the worker and costing the host only its build word, a model
 *   file kept from the Menu on that second visit, a second build published: first over a link that goes quiet a
 *   megabyte into its page (the page loads again by itself, once, and the copy answers) and one that goes quiet in
 *   its first bytes (the copy takes that very answer over), then over a whole link, run by the very next load
 *   (isolated, then kept by its own worker, which leaves the page that said it is that build as it was, the older
 *   copy dropped); a third build taking over under that page made to say nothing of its build, as an older copy
 *   says nothing: the worker loads it again; and the city started from the phone's copy of the newest build with
 *   the host gone, the kept model still answering;
 * - sitemodel: the model the web copy serves beside the page, got by the page itself and by the one tap (09_Cognition/
 *   siteModel.ts, siteAuto.ts, siteJob.ts, App.tsx's siteHost and siteAuto, Concierge.tsx): the web copy built from
 *   dist/index.html with the page's pin (SITE_MODEL's file name, size and SHA-256) swapped for the tiny model's and the
 *   tiny model placed beside it by tools/web/siteModel.mjs, as the web workflow places the real one, served as a static
 *   host serves it (a strong ETag, Range honoured with If-Range), to a desktop. A fresh visit with the model's answer
 *   held a fifth of the way: once the city is on screen the page asks for the manifest and the model with no click,
 *   Sloane's card shows its progress and its Stop, and the Stop keeps no model, only the part that arrived (part.json
 *   beside it), says held in the brain readout, and is remembered. On the next visit "how's it going" typed into
 *   Sloane's goal field finds no model, and the card offers Get the model with its size, the page having asked this
 *   site for the manifest alone (the Stop held it back); a click picks the part up (Range from where it stopped,
 *   If-Range its ETag, a 206, the readout's first count there) and this site drops the connection two fifths of the
 *   way in: the card says the download stopped and the part holds what arrived; the next click asks for the rest only,
 *   keeps it in the page's storage under its own name and asks the turn again by itself, and the model answers it
 *   (CHAT_MAX a's); after the Stop this site sent each byte the part lacked once; the toast says it is loaded, `ask`
 *   says the inpage provider answers with it, kept and chosen, and the service worker's cache holds nothing under
 *   models/. The visit is audited as inpage's is: every request stays in blob:, data: or the page's own origin (but for
 *   Sloane's look for a model server on this machine), no socket is opened and no security message logged. Then a fresh
 *   browser gets it by itself whole: kept, said in a toast, loaded, and answering Sloane with the provider left at
 *   auto. Then, in a fresh browser, the model with one byte flipped: the page's own try says in a toast that its
 *   SHA-256 differs and keeps nothing (no model, and no part), the card says why and offers the button, and with the
 *   right file back the same button keeps it;
 * - launcher: the model the NixOS package's launcher serves beside its page (tools/web/launch.mjs, tools/nix/model.nix,
 *   App.tsx launcherSource): the launcher's own server, a model folder laid out as the package lays it, the page with
 *   APP_MODEL's pin swapped for the tiny model's. Opened without models=1 it asks nothing under models/; opened with it,
 *   as the launcher opens it, it asks for the manifest and the model once each with no click, and keeps and loads it;
 * - walk: the first walk (?tutorial=1) end to end on its accessible path: the machine rows (Sloane's as the brain
 *   readout has her), the card's five W's answered one at a time, the console opened early
 *   passing nothing, the lent hand and its rings, the markers, the look stage through the wardrobe card, the console
 *   ending the walk with Sloane's line printed, then the three Crimson Noir Script lines finding the city open; with Sloane's
 *   name question beside the walk's card at five desktop sizes and the walk's card stepping aside for it under 960 px;
 * - walkshop: the first walk's look stage through a shop instead: Sloane names the shops, the Browse chip is clear of
 *   the walk's card, a try-on costs nothing, and the shop's card put away passes the stage;
 * - walkhome: the same stage through a home: Sloane names the homes in the keyboard's words, the home's chip is clear of
 *   the walk's card, B opens the doorstep card and the walk's card steps aside, nothing is bought, and Esc puts the
 *   card away and passes the stage; the ~ key then ends the walk at the console;
 * - walkphone: the first walk on an iPhone: the walk's card steps aside while Sloane asks the name, then stands clear of
 *   her chip, the minimap and every touch control held upright, between the thumbs held sideways at three phone
 *   sizes (above a shop's Browse chip), under her chip moved up to the top row where that band is short (125 % in the
 *   shop, 175 %), under the touch Menu's sheet; on an Android phone's page held upright (360 x 552, the browser's bars
 *   taken) the card folds to its strip under the HUD's header at a touch on the look area and opens from it at a tap,
 *   clear of her chip and every control, the HUD's chips at the foot stand above the stick and left of the buttons, and
 *   the shop's Browse chip takes a tap; beside a car there (the band under her chip short) the open card stands above
 *   her chip, never over it; at the wheel upright the card is folded and, opened from its strip, below her chip and
 *   above the car's buttons; away at the wheel sideways until the visitor is on foot again; left idle, the walk lends
 *   a hand on the touch control the stage asks for; the console from the Menu on an early stage passes nothing, and
 *   the exit program typed there ends the walk, the ring and any marker gone with it;
 * - lakefront: the generated metropolis (?map=lakefront, built in the page's worker from the seed), whose crowd walks
 *   its street window with the workplaces the page picked from the pack and the HUD counting who is at work, at
 *   Medium, the first tier with shadows, so the sun's shadow pass draws the region's buildings and its shaders build;
 *   its 28 places stand in all five regions, the visitor starts in Lakefront Metropolis with the HUD's line led by its
 *   name, and again with ?place=the-grand-ravine in The Grand Ravine, the places on the same lots; its painted night
 *   light is the whole map's (1304 texels a side);
 * - homes: the seven homes of seed 1337 and their deeds, on the progression keeper (nothing here costs a credit): B in
 *   Lintel & Lumen Design House opens its card, the Micro-Loft's deed is claimed for nothing and the Pierside's asks for
 *   level 6, Go home puts the avatar on the sidewalk in front of the loft's doorway, W walks it in through the
 *   planters, the HUD's chip offers to furnish the home (Furnish), B opens the doorstep card saying Yours, the avatar
 *   stands still under it with W held, Esc closes it; inside the Penthouse B opens its deed's card, whose Go up rides
 *   the visitor to the sky floor (the card closes, the chip names the sky floor), where W walks from the arrival and
 *   the staged sofa stops it, the floor holding; and the lakefront metropolis, reloaded, has its seven homes, none with
 *   a sky floor, and still knows the loft is owned;
 * - furnish: the loft claimed and the operator's record given level 2 and 3,000 credits by hand (sealed again, then
 *   reloaded), B inside opens the furnishing view, its strip's Order buys a bookcase and a sofa, E or Q takes each in
 *   hand, the arrows move the cursor and Enter places it, each piece one more collider in the physics realm; after a
 *   real mouse click on View, Enter still reaches the card (it picks up the sofa under the cursor) and never presses
 *   View again, and Z puts the sofa back; Done closes the view, the layout is saved in this browser, and after a
 *   reload both pieces are still solid and placed;
 * - rest: a rest at home in the Brownstone (level 3, a bookcase standing there, given by hand and reloaded): B inside
 *   opens the furnishing view, 4 its Rest tab, which offers +1 for one kind of furniture beside a Rest button at least
 *   48 px tall that the panel describes; Enter rests (a hero point, a new round, word 40 of the record), a real click
 *   on Rest is refused while the rest lasts and changes nothing, the HUD's chip ends with "prepared +1", the console's
 *   next check line and `progress` say so, and after a reload all of it is still there; then, with a workstation placed
 *   and an agent named by hand, 5 opens the Staff tab, the workstation's row in its list puts the cursor on the
 *   workstation and Enter posts the agent there (saved, listed by engine.homeSeats, drawn; the row and the agent's
 *   button say so), every staff button at least 48 px tall, and after a reload the agent still stands there;
 * - town: the town preview's tiles, "The city now" (07_Execute_Actions/CityTiles.tsx), behind ?town=1: on a phone held
 *   upright at 360 by 552 the button stands whole on Sloane's card, a tap stands three tiles in its place with the
 *   snapshot's people and the city clock, they come forward in turn and clear by themselves on the real clock (their
 *   box outlasting them, unseen), a tap, a double tap or a drag on them over a thumb control reaches no control, nor
 *   does a quick second tap on the button (upright, and sideways where it lies outside their box) or the lift of a
 *   finger that was down when their time ran out, a new push after they went is not held up by their box, and the
 *   console hides them for good; at 412 by 915, 667 by 375 and 568 by 320 all three stand whole, and at 320 by 568
 *   with 200 % text none fits and her line stands alone, and a turn of the phone there cuts no tile; the first
 *   walk's strip stays above them; on a desktop there is no button without the switch, a click, Esc and a walking
 *   key each clear the tiles, and with the first walk on all three stand whole beside its card. And the preview's other half, residents' names (08_Swarm/resident.ts), on
 *   the faked Android phone held upright at 360 by 800: a stand-in partner (window.__SIM__.talk) is named on the Talk
 *   chip, on the label over them and at the head of the conversation, with the line of what they are doing, their
 *   number beside the name and their given name in the transcript and on the field; no number form is left on the
 *   panel, and nothing is cut short;
 * - quiet: the quiet screen (07_Execute_Actions/idleFade.ts): on a phone held upright at 360 by 552, left alone, the
 *   header, the minimap, the stick, the buttons and Sloane's chip fade to their groups' levels (brand/tokens.json
 *   glass.rest) and keep their boxes; a tap on the city brings all of it back, a press on the header's box the header
 *   alone; a held button is lit alone, Run still latches from rest and stays lit while on, the stick walks; a car in
 *   reach brings the buttons back and the wheel everything, and there the speedometer rests too; Auto-fade in the Menu
 *   turns it off (kept) and on. On a desktop: the panels rest, a moving mouse brings them back and holds the one it
 *   rests on, the captured mouse and the keys are not news while a click with the mouse captured brings everything
 *   back, `access fade off|on` and high contrast switch it, and a script pad's menu holds everything up while it is
 *   open;
 * - fail: the ways out when the city cannot start or stops, each in its own browser: navigator.gpu taken away (the
 *   card before a first visit's onboarding, at desktop and phone size and in Firefox on Android with Open in Chrome
 *   first, Restart focused and taken by Enter, the pad's
 *   d-pad and A reaching the console shell, and its Back to the city back again), a genuinely insecure origin
 *   (lan.test mapped to this machine over plain http), the sound check on a first visit (up with no welcome in front of
 *   it: on a phone without WebGPU over the recovery card, its first beep playing, and on a desktop while the city is
 *   starting), no adapter, a boot that never finishes (the 'Still starting'
 *   line, naming the step), a download cut off mid-script (the index.html watchdog), a slow download (the splash
 *   before the module has arrived), and, after a boot, the page's GPU device lost (the reset card, no reload while the page is
 *   visible), the browser's GPU process killed as the worker asks for the crowd's full kernel (the page starts again
 *   by itself, once, and the city stands on the light kernel, remembered; killed again under the light kernel, the
 *   card says none is left, and the start after that asks for no adapter), a realm halt for a lost crowd device, and a
 *   frame that throws on every frame. Where a failure is the point, the GPU-error check is left out; nothing may throw
 *   uncaught in any of them.
 * Every scenario also fails on an exception in the page, a GPU validation error, a lost device, or the crowd's flow
 * field falling back to the CPU. Every page also keeps the message of each error event its window hears
 * (WINDOW_ERRORS), which the DevTools protocol's exceptions never show for a ResizeObserver loop; the desktop and phone
 * scenarios fail on any heard during their conversations. Every browser can reach nothing but this machine (cdp.mjs
 * loopbackOnly: no name resolves but 127.0.0.1, and no proxy). It serves dist/ itself on 127.0.0.1 with the two
 * isolation headers, writes a screenshot per scenario to --out (default: a temporary directory), and the console's
 * transcript where a scenario types in it, prints one row per check (and an `info` row for what is recorded, not
 * asserted) and exits 1 if any fails.
 * Usage: node tools/browser/smoke.mjs [--chrome <path>] [--out <dir>] [--only desktop,phone,controls,bigscreen,split,file,ultra,peak,lite,tty,pwa,inpage,sitemodel,launcher,actions,walk,walkshop,walkhome,walkphone,lakefront,homes,furnish,rest,town,quiet,fail].
 * `--shard i/n` runs only part i of n of those scenarios (shard.mjs: split by how long each took in CI), as CI's
 * browser jobs do.
 * Needs `npm run build`.
 * What breaks if it is removed? Nothing at runtime; the page loses its only end-to-end check in a browser, and with it
 * the proof that the city renders and that every control reaches the avatar.
 */
import { createHash } from 'node:crypto'
import { createServer } from 'node:http'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, extname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { Browser, findChrome, loopbackOnly, SOFTWARE_WEBGPU, watchTargets } from './cdp.mjs'
import { HPARAMS, tinyGguf } from './tinyGguf.mjs'
import { parseShard, shardOf } from './shard.mjs'
import { APP_NAME, build as buildWeb, CACHED, ICONS } from '../web/pwa.mjs'
import { placeModel } from '../web/siteModel.mjs'
import { MODEL_MANIFEST, readModels, respond } from '../web/launch.mjs'
import { eligible, onRoad, skillsOf } from '../../src/03_Spawn_Agents/skills.ts'
import { CHAT_MAX } from '../../src/07_Execute_Actions/onboarding/voice.ts'
import { GUARD_KEY } from '../../src/09_Cognition/inPage.ts'
import { MODELS_DIR } from '../../src/09_Cognition/modelStore.ts'
import { PART_NOTE, partName } from '../../src/09_Cognition/modelPart.ts'
import { APP_MODEL, LAUNCHER_WORD, SITE_DIR, SITE_MANIFEST, SITE_MODEL, manifestText } from '../../src/09_Cognition/siteModel.ts'
import { AUTO_KEY, STOPPED } from '../../src/09_Cognition/siteAuto.ts'
import { ACCESS_KEY } from '../../src/07_Execute_Actions/access.ts'
import { ONBOARDING_KEY } from '../../src/07_Execute_Actions/onboarding/script.ts'
import { FADE, FADE_GROUPS } from '../../src/07_Execute_Actions/idleFade.ts'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const DIST = join(ROOT, 'dist', 'index.html')
/** How long `?smoke-slow` holds the page's module back (serve). */
const SLOW_HOLD_MS = 8_000

const arg = (name) => {
  const i = process.argv.indexOf(`--${name}`)
  return i > 0 ? process.argv[i + 1] : undefined
}
const OUT = arg('out') ?? mkdtempSync(join(tmpdir(), 'agent-city-smoke-out-'))
const ONLY = arg('only')?.split(',').map((s) => s.trim()).filter(Boolean)
/** The part of the scenarios this run takes (`--shard i/n`, shard.mjs), or null for all of them. */
const SHARD = arg('shard') === undefined ? null : parseShard(arg('shard'))
/** The software adapter renders a few frames a second: everything here waits on the page's own state, never on time. */
const BOOT_MS = Number(arg('boot-ms') ?? 240_000)
/**
 * How long the boot veil may stay once the first frame is drawn. It goes half a second after that frame and then
 * fades, a handful of frames in all, and on the software adapter a frame of the big desktop takes three to six
 * seconds. The wait had 30 s: it took 22.7 of them in ci on 2026-12-19 (`ultra`, a runner of middling speed) and 25.1
 * in the cloud container under load, so on the slowest runner it was the next red row. Two minutes is eighteen
 * frames at the slowest pace seen.
 */
const VEIL_MS = 120_000

let failed = 0
const check = (ok, what, detail = '') => {
  if (!ok) failed++
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${what}${detail ? `  (${detail})` : ''}`)
  return ok
}
/** What is recorded, not asserted (an outcome that differs by browser or platform). */
const info = (what, detail = '') => console.log(`info  ${what}${detail ? `  (${detail})` : ''}`)

/**
 * The longest the page may go without one animation frame while frames are waited for (Page.frames). A limit on each
 * frame, not on the frames asked for together: the software adapter draws the big desktop's city once in about three
 * seconds on a fast runner and once in six on a slow one, so sixty seconds for ten frames was a limit on the runner
 * (main's red run of 2026-12-19, and the same wait at 26 to 57 s in seven green runs that day).
 */
const FRAME_STALL_MS = 60_000

/** The share of its limit above which a wait that was met is listed (nearLimit): past it, a slower runner fails it. */
const NEAR_LIMIT = 0.5
/** The met waits of the scenario that is running, each as { expression, ms, took }; `open` hears them from every browser. */
let waits = []
const heardWait = (expression, ms, took, met) => { if (met) waits.push({ expression, ms, took }) }
/**
 * The browsers the scenario running now has opened. After it, the most memory any of their GPU processes held at one
 * time is printed (cdp.mjs gpuPeakBytes): on the software adapter the first frame draws every material for the first
 * time inside that process, and the process dies when it holds too much, which reads here as a start that never comes.
 * The row says how far each scenario's starts are from that edge while the run is still green.
 */
let opened = []
const gpuLine = (bytes) => `the GPU process held at most ${(bytes / 2 ** 30).toFixed(2)} GiB at one time`
/**
 * The waits among `list` that took more than NEAR_LIMIT of their limit, the nearest to it first, one line each for
 * the log: what it waited for, how long, and of what limit. A wait that passes at nine tenths of its limit is a
 * failure on the next slower runner; this says so while the run is still green.
 */
function nearLimit(list, share = NEAR_LIMIT) {
  return list.filter((w) => w.took > share * w.ms).sort((a, b) => b.took / b.ms - a.took / a.ms)
    .map((w) => `${Math.round(100 * w.took / w.ms)} % of its limit (${(w.took / 1000).toFixed(1)} of ${(w.ms / 1000).toFixed(0)} s): ${w.expression.replace(/\s+/g, ' ').slice(0, 160)}`)
}

/**
 * The page's light load for a software rasterizer: a small crowd and fleet, half-resolution, the cinema camera off (its
 * 24-frame cadence would only slow the input), no sound. The device profile, the controls and every shader are the
 * real ones; ?debug exposes window.__SIM__ and ?onboarding=0 starts in the city.
 */
const LIGHT = 'debug&onboarding=0&crowd=512&cars=8&scale=0.5&cinema=0&audio=0'

/** An iPhone 17 Pro in landscape, as Safari reports it (CSS pixels; a device pixel ratio of 1 keeps the software adapter fast). */
const IPHONE = {
  userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1',
  width: 874,
  height: 402,
}

/**
 * Up to four pads the page reads through navigator.getGamepads, set from the test (axes, then pressed buttons). A pad is
 * standard-mapped unless connected with another mapping (a pad the browser does not recognise reports '').
 */
const PAD_SHIM = `(() => {
  const pads = [null, null, null, null]
  Object.defineProperty(Navigator.prototype, 'getGamepads', { configurable: true, value: () => pads.slice() })
  window.__smokePad = {
    connect(i = 0, mapping = 'standard') {
      const id = mapping === 'standard' ? 'Smoke Pad ' + i + ' (STANDARD GAMEPAD Vendor: 045e Product: 028e)' : 'Smoke Pad ' + i + ' (Vendor: 0079 Product: 0006)'
      const pad = { id, index: i, connected: true, mapping, timestamp: performance.now(), axes: [0, 0, 0, 0],
        buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })), vibrationActuator: null, hapticActuators: [] }
      pads[i] = pad
      const e = new Event('gamepadconnected'); e.gamepad = pad; window.dispatchEvent(e)
    },
    set(axes, pressed = [], i = 0) {
      const pad = pads[i]
      pad.axes = axes.slice()
      pad.buttons.forEach((b, k) => { b.pressed = pressed.includes(k); b.touched = b.pressed; b.value = b.pressed ? 1 : 0 })
      pad.timestamp = performance.now()
    },
  }
})()`

/**
 * The weakest phone the city serves, as Chrome on Android describes it (lite scenario): the reduced user agent, the
 * client hints that say mobile, a portrait 412 × 915 CSS-pixel screen at a device pixel ratio of 2.625, five touch points.
 */
const ANDROID = {
  userAgent: 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Mobile Safari/537.36',
  metadata: { platform: 'Android', platformVersion: '14.0.0', architecture: '', model: '', mobile: true },
  width: 412,
  height: 915,
  dpr: 2.625,
}

/**
 * Its GPU and memory, set before the page's scripts: WebGPU's adapter info (the adapter's and the device's copy) reads
 * vendor 'arm' and architecture 'bifrost', as Chrome reports a Mali-G52, every other field the real adapter's; and
 * navigator.deviceMemory reads 4 (the page's render pipelines are counted on every page: PIPELINE_COUNTER). An init
 * script reaches the page, not the physics worker, which reads no adapter info.
 */
const MALI_G52 = `(() => {
  const fake = (real) => {
    if (!real) return real
    const out = {}
    for (const k of Object.getOwnPropertyNames(Object.getPrototypeOf(real))) if (k !== 'constructor') out[k] = real[k]
    return Object.assign(out, { vendor: 'arm', architecture: 'bifrost' })
  }
  const wrap = (proto, key) => {
    const d = Object.getOwnPropertyDescriptor(proto, key)
    if (d && d.get) Object.defineProperty(proto, key, { configurable: true, get() { return fake(d.get.call(this)) } })
  }
  if (typeof GPUAdapter !== 'undefined') wrap(GPUAdapter.prototype, 'info')
  if (typeof GPUDevice !== 'undefined') wrap(GPUDevice.prototype, 'adapterInfo')
  Object.defineProperty(Navigator.prototype, 'deviceMemory', { configurable: true, get: () => 4 })
})()`

/**
 * The peak scenario's big desktop GPU, set before the page's scripts: WebGPU's adapter info (the adapter's and the
 * device's copy) reads vendor 'nvidia', architecture 'blackwell' and description 'NVIDIA GeForce RTX 5090', as the
 * NixOS launcher's Chromium names that card (tools/web/launch.mjs gives the page the adapter's full name), every other
 * field the real adapter's; and navigator.deviceMemory reads 8. An init script reaches the page, not the physics
 * worker, which reads no adapter info.
 */
const BIG_GPU = `(() => {
  const fake = (real) => {
    if (!real) return real
    const out = {}
    for (const k of Object.getOwnPropertyNames(Object.getPrototypeOf(real))) if (k !== 'constructor') out[k] = real[k]
    return Object.assign(out, { vendor: 'nvidia', architecture: 'blackwell', description: 'NVIDIA GeForce RTX 5090' })
  }
  const wrap = (proto, key) => {
    const d = Object.getOwnPropertyDescriptor(proto, key)
    if (d && d.get) Object.defineProperty(proto, key, { configurable: true, get() { return fake(d.get.call(this)) } })
  }
  if (typeof GPUAdapter !== 'undefined') wrap(GPUAdapter.prototype, 'info')
  if (typeof GPUDevice !== 'undefined') wrap(GPUDevice.prototype, 'adapterInfo')
  Object.defineProperty(Navigator.prototype, 'deviceMemory', { configurable: true, get: () => 8 })
})()`

/**
 * The peak scenario's timing resolve, put in place before the page's first frame: when App.tsx sets the debug handle
 * (window.__SIM__, assigned before the frame loop starts), three's resolveTimestampsAsync on that renderer becomes one
 * that counts its calls and gives nothing, so SwiftShader's own timings never reach the governor and every reading it
 * judges is one the scenario feeds.
 */
const STUB_RESOLVE = `(() => { let sim; window.__smokeResolves = 0; window.__smokeStubbed = false
  Object.defineProperty(window, '__SIM__', { configurable: true, get: () => sim, set(v) { sim = v
    // A renderer not where it is expected must not break the boot: the scenario's first check reports it.
    try {
      v.engine.gpu.renderer.resolveTimestampsAsync = () => { window.__smokeResolves++; return Promise.resolve(undefined) }
      window.__smokeStubbed = true
    } catch { /* __smokeStubbed stays false */ } } }) })()`

/** The tier as the governor, the snapshot, the sun's shadow (its map per cascade, the atlas two of them wide, the distance
 *  its camera's far plane: sunShadow.ts), the canvas and the crowd cull show it (ultra, peak). */
const PEAK_STATE = `(() => { const S = window.__SIM__, s = S.snapshot(), e = S.engine, g = e.quality.governor, sh = e.world.sun.shadow, c = sh.camera
  return { tier: g.tier, label: s.quality.label, auto: s.quality.auto, held: s.quality.held ?? null, reason: g.reason, peak: s.quality.peak ?? null,
    min: g.min, max: g.max, timestamps: e.gpu.timestamps, mapSize: sh.mapSize.x, mapWidth: sh.map ? sh.map.width : 0,
    far: c.far, radius: sh.radius, cascades: sh.getViewportCount(), ratio: e.gpu.renderer.getPixelRatio(), lod: e.quality.live.cull.lodDistance,
    errors: S.errors().slice(0, 5) } })()`

/** The in-page model's runtime, asked for the GPU, saying its worker found no adapter (ggml's WebGPU backend; echoed under ?debug). */
const RUNTIME_NO_ADAPTER = /^\[\w+\] ggml_webgpu: Failed to get an adapter\b/

/** Counts animation frames, so a check can wait for the page to have read its input n more times. */
/**
 * The page's render pipelines, counted on every page before its scripts: how many write two colour targets (only the
 * post chain's scene pass under the cinema camera does, colour and velocity, so none means it was never compiled), how
 * many draw 4 samples a pixel (the scene's multisampling, governor.ts msaaCandidate), and how many write two targets at
 * one sample (none on a page whose scene pass is multisampled: the chain was built once, at 4). And the ambient
 * occlusion's (postfx.ts GatedSSAO): the pipelines writing a single r8unorm target (only its occlusion pass and its blur
 * do; nothing else in the page renders to one channel), and how many times a render pass set one of them (three a
 * drawn frame: the occlusion, then the blur across and down), so a check sees its passes run or skipped.
 */
const PIPELINE_COUNTER = `(() => {
  if (typeof GPUDevice === 'undefined') return
  window.__smokePipelines = { render: 0, twoTargets: 0, msaa4: 0, twoTargets1x: 0, ao: 0, aoDraws: 0 }
  const ao = new WeakSet()
  const oneChannel = (desc) => {
    const t = (desc && desc.fragment && desc.fragment.targets) || []
    return t.length === 1 && !!t[0] && t[0].format === 'r8unorm'
  }
  const count = (desc) => {
    const n = window.__smokePipelines
    const two = (desc && desc.fragment && desc.fragment.targets || []).length >= 2
    const four = !!(desc && desc.multisample && desc.multisample.count === 4)
    n.render++
    if (two) n.twoTargets++
    if (four) n.msaa4++
    if (two && !four) n.twoTargets1x++
    if (oneChannel(desc)) n.ao++
  }
  const own = GPUDevice.prototype.createRenderPipeline
  if (typeof own === 'function') GPUDevice.prototype.createRenderPipeline = function (desc) {
    count(desc)
    const p = own.call(this, desc)
    if (oneChannel(desc)) ao.add(p)
    return p
  }
  const ownAsync = GPUDevice.prototype.createRenderPipelineAsync
  if (typeof ownAsync === 'function') GPUDevice.prototype.createRenderPipelineAsync = function (desc) {
    count(desc)
    return ownAsync.call(this, desc).then((p) => { if (oneChannel(desc)) ao.add(p); return p })
  }
  if (typeof GPURenderPassEncoder !== 'undefined') {
    const set = GPURenderPassEncoder.prototype.setPipeline
    GPURenderPassEncoder.prototype.setPipeline = function (p) {
      if (ao.has(p)) window.__smokePipelines.aoDraws++
      return set.call(this, p)
    }
  }
})()`

/** A page expression: the samples the boot chose (the scene pass's, the renderer's own) and the pipelines counted. */
const AA_STATE = `(() => { const S = window.__SIM__, e = S.engine
  return { scene: e.sceneSamples, renderer: e.gpu.renderer.samples, post: e.options.post,
    ao: e.ao ? { on: e.ao.node.on, taps: e.ao.node.samples.value, strength: e.ao.strength.value } : null,
    pipelines: window.__smokePipelines ? { ...window.__smokePipelines } : null, errors: S.errors().slice(0, 5) } })()`
/** An AA_STATE as a log line. */
const aaLine = (a) => `scene ${a.scene}x, renderer ${a.renderer}, ${a.pipelines ? `${a.pipelines.render} pipelines, ${a.pipelines.msaa4} at 4x, ${a.pipelines.twoTargets} with two targets (${a.pipelines.twoTargets1x} at 1x)` : 'not counted'}; ` +
  `ao ${a.ao ? (a.ao.on ? `${a.ao.taps} taps at ${a.ao.strength}` : 'built, off') : 'not built'}${a.pipelines ? ` (${a.pipelines.ao} pipelines, ${a.pipelines.aoDraws} draws)` : ''}`

/** Rain mode's particles (rainParticles.ts): what the mesh draws now, and the tier's budget. */
const RAIN_STATE = `(() => { const S = window.__SIM__, r = S.engine.world.rain
  return { on: S.snapshot().output.matrix, drawn: r.drawn, instances: r.mesh.geometry.instanceCount, streams: r.budget.streams, trail: r.budget.trail,
    splash: r.budget.splash, budget: r.budget.instances, inScene: r.mesh.parent !== null, shown: r.mesh.visible } })()`
const rainLine = (r) => `rain mode ${r.on ? 'on' : 'off'}: the mesh ${r.shown ? 'shown' : 'hidden'}, ${r.instances} instances drawn of a budget of ${r.budget} (${r.streams} streams, ${r.trail} glyphs and ${r.splash} splash bits each)`

const FRAME_COUNTER = `(() => { window.__smokeFrames = 0; const tick = () => { window.__smokeFrames++; requestAnimationFrame(tick) }; requestAnimationFrame(tick) })()`
/**
 * Every error event the window hears, its message kept in window.__smokeWindowErrors (Page.windowErrors reads them). The
 * DevTools protocol's exceptionThrown, which `health` counts, reports what is thrown and not caught, but never the
 * browser's own report of a ResizeObserver loop (its notifications left undelivered), which reaches the window only as
 * an error event: on an iPhone page upright at 200 % text one came with every conversation opened, and no check saw it.
 */
const WINDOW_ERRORS = `(() => { window.__smokeWindowErrors = []
  window.addEventListener('error', (e) => { window.__smokeWindowErrors.push(String(e.message || e.error || e.type).slice(0, 200)) }) })()`

/**
 * Serves dist/index.html (and nothing else) on 127.0.0.1 with the isolation headers the dev and preview servers send.
 * `?smoke-cut` serves the first half of it, as a download cut off in the middle of the page's script would arrive.
 * `?smoke-slow` holds back the page's module script (everything from it on) for SLOW_HOLD_MS, as a phone on a slow
 * connection waits for the 14 MB of it.
 */
async function serve() {
  const html = readFileSync(DIST)
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://x'), path = url.pathname
    if (path !== '/' && path !== '/index.html') { res.writeHead(404).end(); return }
    const body = url.searchParams.has('smoke-cut') ? html.subarray(0, Math.floor(html.length / 2)) : html
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'require-corp',
      'Cache-Control': 'no-store',
    })
    const held = url.searchParams.has('smoke-slow') ? html.indexOf('<script type="module"') : -1
    if (held < 0) { res.end(body); return }
    res.write(html.subarray(0, held))
    setTimeout(() => res.end(html.subarray(held)), SLOW_HOLD_MS)
  })
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  return { server, origin: `http://127.0.0.1:${server.address().port}`, port: server.address().port }
}

/** A page, its errors and its console, with the helpers the scenarios share. */
class Page {
  errors = []
  console = []
  /** Every console command() and what it printed, for saveTranscript. */
  transcript = []
  constructor(browser) {
    this.b = browser
    browser.on('Runtime.exceptionThrown', (p) => this.errors.push(p.exceptionDetails?.exception?.description ?? p.exceptionDetails?.text))
    browser.on('Runtime.consoleAPICalled', (p) => {
      const text = (p.args ?? []).map((a) => a.value ?? a.description ?? '').join(' ')
      this.console.push(`[${p.type}] ${text}`)
    })
  }
  eval(x) { return this.b.eval(x) }
  waitFor(x, ms = 60_000) { return this.b.waitFor(x, ms) }
  /** How many error events this document's window has heard so far (WINDOW_ERRORS): a mark for windowErrors. */
  windowErrorMark() { return this.eval('window.__smokeWindowErrors?.length ?? 0') }
  /** The messages of the error events this document's window has heard since `mark` (windowErrorMark). */
  windowErrors(mark = 0) { return this.eval(`(window.__smokeWindowErrors ?? []).slice(${Number(mark)})`) }
  async goto(url) {
    await this.b.send('Page.navigate', { url })
  }
  /**
   * Waits for the engine (window.__SIM__), a few rendered frames, and the boot veil gone: it takes every touch and
   * click while it covers the page (BootVeil.tsx holds it half a second after the first frame), and a person waits for
   * the city to show before touching it too. Gone, not just fading: Sloane's card opens when the fade ends (App.tsx
   * veilDone), and on a slow software adapter that came after the first key checks, so its name field took G, M,
   * the tilde and E as typing.
   */
  async booted() {
    await this.waitFor('!!window.__SIM__ && window.__SIM__.snapshot().output.fps > 0', BOOT_MS)
    await this.waitFor(`!document.querySelector('.boot-veil')`, VEIL_MS)
    // The first frame is behind it: the GPU process's mark is read now, in case the process does not live to the end.
    this.b.gpuPeak()
  }
  snap() {
    // On foot the avatar's capsule; at the wheel the driven car's pose (POSE: x at 0, z at 2, 28 floats a body).
    return this.eval(`(() => { const S = window.__SIM__, s = S.snapshot(), e = S.engine, st = e.sim.state
      const a = st.driving >= 0 ? { x: st.poses[st.driving * 28], z: st.poses[st.driving * 28 + 2] } : st.avatar
      return { mode: s.input.mode, near: s.input.nearVehicle, device: s.supplier.device, touch: s.supplier.touch, gpu: s.process.gpu,
        crowdFrames: s.process.crowdFrames, fps: s.output.fps, ghost: s.output.ghost, matrix: s.output.matrix,
        x: a.x, z: a.z, yaw: e.input.yaw, pitch: e.input.pitch, driving: e.sim.state.driving, errors: S.errors().slice(0, 5) } })()`)
  }
  /**
   * Waits until at least `n` more animation frames have run (FRAME_COUNTER's count): input is read once a frame. It
   * fails when the page draws no frame for FRAME_STALL_MS, and says how many of the `n` had come; a page that is
   * still drawing is waited for, however slow the runner.
   */
  async frames(n) {
    const start = await this.eval('window.__smokeFrames')
    if (!Number.isFinite(start)) throw new Error(`the page counts no animation frames (window.__smokeFrames is ${start})`)
    for (let seen = start; seen < start + n;) {
      const from = seen
      seen = await this.waitFor(`window.__smokeFrames > ${from} && window.__smokeFrames`, FRAME_STALL_MS).catch((e) => {
        throw /^timed out/.test(e?.message ?? '') ? new Error(`no animation frame in ${FRAME_STALL_MS} ms, after ${from - start} of the ${n} frames waited for`) : e
      })
    }
  }
  key(type, code, key, vk) {
    return this.b.send('Input.dispatchKeyEvent', { type, code, key, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk, text: type === 'keyDown' && key.length === 1 ? key : undefined })
  }
  async tap(code, key, vk) {
    await this.key('keyDown', code, key, vk)
    await this.key('keyUp', code, key, vk)
  }
  async type(text) {
    for (const ch of text) await this.b.send('Input.dispatchKeyEvent', { type: 'char', text: ch })
  }
  mouse(type, x, y, buttons = 0) {
    return this.b.send('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' ? (buttons ? 'left' : 'none') : 'left', buttons, clickCount: 1 })
  }
  touch(type, points) {
    return this.b.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y, id]) => ({ x, y, id, radiusX: 4, radiusY: 4, force: 1 })) })
  }
  async shot(name) {
    try { writeFileSync(join(OUT, `${name}.png`), await this.b.screenshot()) } catch (e) { console.log(`      (no screenshot: ${e.message})`) }
  }
  /** Types `line` at the focused console prompt and presses Enter, as a person does (the command runs inside that keydown). */
  async enter(line) {
    await this.type(line)
    await this.tap('Enter', 'Enter', 13)
  }
  /**
   * Clears the console, enters `line` and waits until its scrollback matches `done`; returns the scrollback, one line
   * a row (or null after `ms`). Starting from an empty scrollback, everything read is what `line` printed.
   */
  async command(line, done, ms = 60_000) {
    await this.enter('clear')
    await this.waitFor(`(${CONSOLE_LOG}?.innerText ?? '').trim() === ''`, 10_000).catch(() => {})
    await this.enter(line)
    const t = await this.waitFor(`(() => { const t = ${CONSOLE_LOG}?.innerText ?? ''; return ${done}.test(t) && t })()`, ms).catch(() => null)
    this.transcript.push(`$ ${line}\n${t ?? `(nothing matching ${done} after ${ms} ms)\n${await this.eval(`${CONSOLE_LOG}?.innerText ?? ''`).catch(() => '')}`}`)
    return t
  }
  /** Writes every command's output so far to <out>/<name>-console.txt (a failed check's evidence). */
  saveTranscript(name) {
    try { writeFileSync(join(OUT, `${name}-console.txt`), this.transcript.join('\n\n')) } catch { /* the report still has the check rows */ }
  }
  /**
   * Opens the Ring-0 console with the tilde key (a desktop), its prompt focused. A first visit's concierge greets once
   * the veil is gone, its name field holding the keyboard: skipped first, as a visitor who wants the console would, so
   * the tilde reaches the page (after a reload too).
   */
  async openConsole() {
    await this.eval(`[...document.querySelectorAll('aside[data-concierge] button')].find((b) => b.textContent.trim() === 'Skip')?.click()`)
    await this.tap('Backquote', '`', 192)
    return this.waitFor(`!!document.querySelector('[aria-label$="Ring-0 terminal"][data-open]') && document.activeElement?.getAttribute('aria-label') === 'Ring-0 command line'`, 10_000).then(() => true, () => false)
  }
  /**
   * From now on the browser's file picker is answered with `paths`, as a person choosing those files would: the
   * picker is intercepted (Page.fileChooserOpened, which names the input it opened for) and that input given the files
   * (DOM.setFileInputFiles, which fires its change event). `choosers` counts the pickers the page opened.
   */
  async pickWith(paths) {
    this.picked = paths
    if (this.choosers !== undefined) return
    this.choosers = 0
    this.pickErrors = []
    this.b.on('Page.fileChooserOpened', (ev, sid) => {
      if (sid !== this.b.sessionId) return
      this.choosers++
      this.b.send('DOM.setFileInputFiles', { files: this.picked, backendNodeId: ev.backendNodeId }).catch((e) => this.pickErrors.push(e.message))
    })
    await this.b.send('Page.setInterceptFileChooserDialog', { enabled: true })
  }
  /**
   * The checks every scenario ends with: nothing thrown, no GPU error, no CPU flow field. The in-page model's runtime
   * logs (under ?debug) that it found no GPU adapter when asked for one in its worker: that is where the model ran
   * (the scenario records it), not an error of the city's GPU, so that one line is not counted.
   */
  health(name) {
    const gpuErrors = this.console.filter((l) => /WebGPU|GPUValidationError|uncaptured|Device Lost|device lost/i.test(l) && !/experimental on this platform/.test(l) && !RUNTIME_NO_ADAPTER.test(l))
    check(this.errors.length === 0, `${name}: no exception in the page`, this.errors.slice(0, 3).join(' | ').slice(0, 400))
    check(gpuErrors.length === 0, `${name}: no WebGPU error or lost device`, gpuErrors.slice(0, 3).join(' | ').slice(0, 400))
    const cpuFlow = this.console.find((l) => /flow field is solved on the CPU/.test(l))
    check(!cpuFlow, `${name}: the crowd's flow field runs on the GPU`, cpuFlow?.slice(0, 300))
    // three logs a shader it could not build and draws that object with a blank material instead: no exception, no GPU
    // error, only this line (a region's facade, whose shadow shader outgrew the longest string a browser holds, did so).
    const tsl = this.console.filter((l) => /^\[error\] THREE\.TSL:/.test(l))
    check(tsl.length === 0, `${name}: three built every shader (no TSL error)`, tsl.slice(0, 3).join(' | ').slice(0, 400))
  }
}

async function open(chrome, { mobile = false, width = 960, height = 540, args = [] } = {}) {
  // Nothing but this machine: one resolver switch (a scenario's own rules merged in), no proxy, no proxy variables.
  const net = loopbackOnly([...SOFTWARE_WEBGPU, `--window-size=${width},${height}`, ...args])
  const b = await Browser.launch(chrome, net.args, { env: net.env })
  b.onWait = heardWait
  opened.push(b)
  const page = new Page(b)
  await b.send('Page.addScriptToEvaluateOnNewDocument', { source: PAD_SHIM })
  await b.send('Page.addScriptToEvaluateOnNewDocument', { source: FRAME_COUNTER })
  await b.send('Page.addScriptToEvaluateOnNewDocument', { source: PIPELINE_COUNTER })
  await b.send('Page.addScriptToEvaluateOnNewDocument', { source: WINDOW_ERRORS })
  if (mobile) {
    await b.send('Emulation.setUserAgentOverride', { userAgent: IPHONE.userAgent, platform: 'iPhone' })
    await b.send('Emulation.setDeviceMetricsOverride', { width: IPHONE.width, height: IPHONE.height, deviceScaleFactor: 1, mobile: true, screenOrientation: { type: 'landscapePrimary', angle: 90 } })
    await b.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 })
  } else {
    await b.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false })
  }
  return page
}

/** A browser faking the lite scenario's phone (ANDROID, MALI_G52) before any page loads. */
async function androidPhone(chrome, args = []) {
  const p = await open(chrome, { width: ANDROID.width, height: ANDROID.height, args })
  await p.b.send('Emulation.setUserAgentOverride', { userAgent: ANDROID.userAgent, platform: 'Linux armv8l', userAgentMetadata: ANDROID.metadata })
  await p.b.send('Emulation.setDeviceMetricsOverride', { width: ANDROID.width, height: ANDROID.height, deviceScaleFactor: ANDROID.dpr, mobile: true, screenOrientation: { type: 'portraitPrimary', angle: 0 } })
  await p.b.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 })
  await p.b.send('Emulation.setHardwareConcurrencyOverride', { hardwareConcurrency: 8 }).catch(() => {})
  await p.b.send('Page.addScriptToEvaluateOnNewDocument', { source: MALI_G52 })
  return p
}

/**
 * A browser faking the peak scenario's big desktop (BIG_GPU, 16 threads) before any page loads. The user agent stays
 * the browser's own desktop one, with no touch, so the profile reads a desktop by the adapter alone.
 */
async function bigDesktop(chrome) {
  const p = await open(chrome, { width: 640, height: 360 })
  await p.b.send('Emulation.setHardwareConcurrencyOverride', { hardwareConcurrency: 16 }).catch(() => {})
  await p.b.send('Page.addScriptToEvaluateOnNewDocument', { source: BIG_GPU })
  return p
}

/** A page expression: the car nearest player k's avatar, told to park; its index, or −1 without one. */
const nearestCarParked = (k) => `(() => { const e = window.__SIM__.engine, st = e.sim.state, a = st.avatars[${k}]
  let best = -1, d = Infinity
  for (let i = 0; i < e.sim.meta.count; i++) { const q = (st.poses[i * 28] - a.x) ** 2 + (st.poses[i * 28 + 2] - a.z) ** 2; if (q < d) { d = q; best = i } }
  if (best >= 0) window.__SIM__.sim.send({ c: 'setMode', i: best, mode: 'parked' })
  return best })()`
/** Where to stand beside a parked car to reach its door, tried in turn (the car's heading is not known here). */
const SIDES = [[2.6, 0], [-2.6, 0], [0, 2.6], [0, -2.6]]

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
/** Signed difference of two yaws, wrapped to (−π, π]. */
const turn = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a))

/** A file of the site's model folder as a static host serves it (siteModel.ts SITE_PATH): models/ and one plain name. */
const SITE_FILE = /^models\/[A-Za-z0-9][A-Za-z0-9._-]*$/
/** The model's licence and notice beside it (tools/web/siteModel.mjs LICENCE_FILES): plain text. */
const SITE_TEXT = new Set([`${SITE_DIR}LICENSE`, `${SITE_DIR}NOTICE`])

/**
 * Serves a folder the way a static host such as GitHub Pages does: its files by name, the folder's index, and no
 * isolation headers. A file in its models/ folder (the site's model, its manifest and its licence: sitemodel) is
 * served too, by a plain name only and read when it is asked for, so a scenario can change it between visits, with a
 * strong ETag of its bytes and a Range (bytes=N-) honoured as such a host honours one: a 206 of the rest while
 * If-Range is absent or still the ETag, the whole file (200) when it is not. `served` lists every path asked for, in
 * order; `ranges` each answer for a models/ file: its Range and If-Range, its status, and where its bytes began and
 * how many were sent.
 */
async function serveStatic(dir) {
  const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.txt': 'text/plain; charset=utf-8', '.json': 'application/json', '.gguf': 'application/octet-stream' }
  const files = new Set(readdirSync(dir).filter((f) => statSync(join(dir, f)).isFile()))
  const isFile = (path) => existsSync(path) && statSync(path).isFile()
  /** How often each file was sent, by name, and when each request came, as it was asked (seconds since the host started). */
  const sent = new Map()
  const began = Date.now()
  const asked = []
  /** Every path asked for, in order, found or not (sitemodel reads what was asked under models/). */
  const served = []
  // A file whose answers stop after so many bytes, the connection left open (a link that goes quiet in the middle of
  // a download), until flow() lets the host answer whole again and drops the answers it left hanging.
  let stalled = null
  const hanging = new Set()
  // A file whose next answer stops once the file's first so many bytes are sent, and whose connection is then cut (a
  // dropped connection, the body short of its Content-Length): once.
  let dropping = null
  /** Each answer for a models/ file: { name, range, ifRange, status, from, sent }. */
  const ranges = []
  const server = createServer((req, res) => {
    const name = new URL(req.url ?? '/', 'http://x').pathname.slice(1) || 'index.html'
    served.push(name)
    if (!files.has(name) && !(SITE_FILE.test(name) && isFile(join(dir, name)))) { res.writeHead(404).end(); return }
    sent.set(name, (sent.get(name) ?? 0) + 1)
    asked.push(`${req.url}${stalled && stalled.name === name ? ' (stalled)' : ''}${req.headers.range ? ` (${req.headers.range})` : ''} at ${((Date.now() - began) / 1000).toFixed(1)} s`)
    const type = SITE_TEXT.has(name) ? 'text/plain; charset=utf-8' : TYPES[extname(name)] ?? 'application/octet-stream'
    const head = { 'Content-Type': type, 'Cache-Control': 'no-store' }
    const body = readFileSync(join(dir, name))
    if (!name.startsWith(SITE_DIR)) {
      // Any other file: whole, unless it is the one stalled (pwa: the new build's page, its opening only, then quiet).
      res.writeHead(200, head)
      if (stalled && stalled.name === name) {
        res.write(body.subarray(0, stalled.bytes))
        hanging.add(res)
        res.on('close', () => hanging.delete(res))
        return
      }
      res.end(body)
      return
    }
    // A models/ file: its ETag, and the rest from a Range while If-Range (if sent) is still that ETag.
    const etag = `"${createHash('sha256').update(body).digest('hex').slice(0, 16)}"`
    const range = typeof req.headers.range === 'string' ? req.headers.range : null
    const ifRange = typeof req.headers['if-range'] === 'string' ? req.headers['if-range'] : null
    const m = range ? /^bytes=(\d+)-$/.exec(range) : null
    const from = m && (ifRange === null || ifRange === etag) && Number(m[1]) < body.length ? Number(m[1]) : 0
    const entry = { name, range, ifRange, status: from > 0 ? 206 : 200, from, sent: 0 }
    ranges.push(entry)
    const answer = { ...head, ETag: etag, 'Accept-Ranges': 'bytes', 'Content-Length': String(body.length - from), ...(from > 0 && { 'Content-Range': `bytes ${from}-${body.length - 1}/${body.length}` }) }
    if (stalled && stalled.name === name) {
      res.writeHead(entry.status, answer)
      entry.sent = Math.max(0, stalled.bytes - from)
      res.write(body.subarray(from, Math.max(from, stalled.bytes)))
      hanging.add(res)
      res.on('close', () => hanging.delete(res))
      return
    }
    if (dropping && dropping.name === name && dropping.bytes > from) {
      const cut = dropping.bytes
      dropping = null
      res.writeHead(entry.status, answer)
      entry.sent = cut - from
      res.write(body.subarray(from, cut), () => setTimeout(() => res.socket?.destroy(), 50))
      return
    }
    entry.sent = body.length - from
    res.writeHead(entry.status, answer).end(body.subarray(from))
  })
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  return {
    origin: `http://127.0.0.1:${server.address().port}`,
    served,
    sent: (name) => sent.get(name) ?? 0,
    asked: () => [...asked],
    ranges,
    stall: (name, bytes) => { stalled = { name, bytes } },
    drop: (name, bytes) => { dropping = { name, bytes } },
    flow: () => { stalled = null; for (const res of hanging) res.destroy(); hanging.clear() },
    close: () => { server.closeAllConnections(); server.close() },
  }
}

/**
 * A llama-server built since b11521 as the page meets it: every origin allowed (its default), one text model listed;
 * only the lists a look asks are answered. It listens on a free port, which the browser is told is localhost:9931 (its
 * new default port), so nothing on this machine is reached or needed free. Until `on()` it drops every connection, as
 * a port with nothing listening would.
 */
async function serveLlamaServer() {
  let ready = false
  const server = createServer((req, res) => {
    if (!ready) { req.socket.destroy(); return }
    const head = { 'Access-Control-Allow-Origin': req.headers.origin ?? '*', 'Cache-Control': 'no-store' }
    if (new URL(req.url ?? '/', 'http://x').pathname === '/v1/models') {
      res.writeHead(200, { ...head, 'Content-Type': 'application/json' }).end(JSON.stringify({ object: 'list', data: [{ id: 'smoke-9931.gguf', object: 'model' }] }))
      return
    }
    res.writeHead(404, head).end()
  })
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  return { port: server.address().port, on: () => { ready = true }, close: () => { server.closeAllConnections(); server.close() } }
}

/** Navigates again to `url` and waits until the new document has booted (the old one is marked, so it cannot answer). */
async function reload(p, url) {
  await p.eval('window.__smokeOld = true')
  await p.goto(url)
  await p.waitFor('document.readyState !== "loading" && !window.__smokeOld', 60_000)
  await p.booted()
}

/** The console's scrollback, as a page expression. */
const CONSOLE_LOG = `document.querySelector('[role="log"][aria-label="Ring-0 output"]')`

/** The tiny model's file name (tinyGguf.mjs: an 'a' on every step until max_tokens, never an end of text). */
const TINY = 'tiny-a.gguf'
let tinyDir = null
/** The tiny model, written once for this run into a temporary folder (never committed, never shipped): its path. */
function tinyModel() {
  tinyDir ??= mkdtempSync(join(tmpdir(), 'agent-city-gguf-'))
  const path = join(tinyDir, TINY)
  if (!existsSync(path)) writeFileSync(path, tinyGguf())
  return path
}

/**
 * The model in this page as the page plans it here (inPagePlan.ts ROWS and HOLD): a desktop on SwiftShader (an
 * adapter of unknown class, planned as integrated: 2,048 tokens an answer, 8,192 of context, the city held at Low),
 * the lite profile (4,096 of context, two threads at most, held at Lite) and a phone (512 tokens an answer). A load
 * asks for no more context than the model was trained on (inPage.ts withinTraining): the tiny model's 6,144, below
 * a computer's plan and above a phone's (tinyGguf.mjs HPARAMS says why).
 */
const DESKTOP_PLAN = Object.freeze({ maxTokens: 2048, ctx: 8192, heldTier: 1 })
const LITE_PLAN = Object.freeze({ ctx: 4096, threads: 2, heldTier: -1 })
const PHONE_MAX_TOKENS = 512

/** The context the tiny model loads with on the desktop: the plan's, no more than its training (inPage.ts). */
const DESKTOP_CTX = Math.min(DESKTOP_PLAN.ctx, HPARAMS.nCtxTrain)

/** The last line a command printed (its closing note, or its error), short enough for a report. */
const lastLine = (t) => (t ?? 'nothing printed in time').trim().split('\n').map((l) => l.trim()).filter(Boolean).at(-1)?.slice(0, 240) ?? ''
/** Waits until `test()` holds or `ms` have passed. */
async function settle(test, ms) {
  for (const end = Date.now() + ms; !test() && Date.now() < end;) await new Promise((r) => setTimeout(r, 100))
}

/** The answer's line in a console scrollback (the tiny model's run of a's), or ''. */
const answerIn = (t) => (t ?? '').split('\n').map((l) => l.trim()).find((l) => /^a+$/.test(l)) ?? ''
/** An ask's end in the console: its closing note, its failure, or the script standing in (not its first line, "ask: Authorized…"). */
const ASK_DONE = /-- answered in|ask: (?!Authorized)|-- no reply --/
/** `ask file`'s end: the file kept, or why not (not its first line, "ask: choose the model file…"). */
const KEPT = /is kept in this page|ask: (?!choose the model file)/
/** `ask file load`'s end: the model loaded, or why not (not its first line, "ask: loading the model…"). */
const LOADED = /is loaded in this page|ask: (?!loading the model)/
/** Why a page opened from a file runs no model (inPageCaps.ts OPAQUE_REASON). */
const FILE_PAGE = /a page opened from a file cannot start the model's runtime/

/**
 * Forgets what every recruit remembers (operator), before an answer that must run its whole token limit. The tiny
 * model reads a byte as a token and its training context is 4,096, all the context the page asks for it (the plan's
 * 8,192 is a ceiling): each answer of a's is remembered and recalled into the next prompt, which leaves less room.
 */
const forgetAll = (p) => p.command('memory forget all', /memory: /)

/**
 * Every hold the in-page model puts on the city's tier, as it happens: the governor's hold() (which engine.ts
 * holdQuality calls) is wrapped in the page to note, for each call, the cap asked, the tier just before it, and the
 * tier and the quality state's `held` just after it (null: released). Returns how many were noted so far.
 */
const WATCH_HOLD = `(() => {
  if (!window.__smokeHeld) {
    const g = window.__SIM__.engine.quality.governor, hold = g.hold
    window.__smokeHeld = []
    g.hold = function (cap, now) {
      const before = this.state().tier
      const r = hold.call(this, cap, now)
      const s = this.state()
      window.__smokeHeld.push({ cap, before, tier: s.tier, held: s.held ?? null })
      return r
    }
  }
  return window.__smokeHeld.length
})()`

/**
 * Sets the city's automatic tier one above `cap` through the console, as a person would (`quality <n>`, then
 * `quality auto`, which keeps that tier), so the hold has a tier to lower: SwiftShader has long since stepped the
 * city down, and on the lite profile it starts at Lite. The governor steps down only after 2 s of slow frames, more
 * than the console takes to start the work that holds it. Returns the line `quality auto` printed and whether it holds.
 */
async function tierAbove(p, cap) {
  await p.command(`quality ${cap + 1}`, /tier -?\d/)
  const t = await p.command('quality auto', /\(auto\)/)
  return { ok: new RegExp(`tier ${cap + 1} \\S+ \\(auto\\)`).test(t ?? ''), line: lastLine(t) }
}

/** Runs `act`; returns its value, each hold noted while it ran ({ cap, before, tier, held }), and the tier and `held` now. */
async function holdsWhile(p, act) {
  const from = await p.eval(WATCH_HOLD)
  const value = await act()
  const r = await p.eval(`({ during: window.__smokeHeld.slice(${from}), after: { tier: window.__SIM__.snapshot().quality.tier, held: window.__SIM__.snapshot().quality.held ?? null } })`)
  return { value, ...r }
}
/**
 * The first hold lowered the tier from above `cap` to `cap` (held at it), the tier stayed at or below `cap` at every
 * hold while it ran, and the release brought back the tier from before the first hold, with nothing held after.
 */
const heldThenReleased = (h, cap) => {
  const first = h.during[0], last = h.during.at(-1)
  return h.during.length >= 2 && first.cap === cap && first.held === cap && first.before > cap && first.tier === cap
    && h.during.slice(0, -1).every((x) => x.tier <= cap) && last.held === null && last.tier === first.before && h.after.held === null
}
/** The holds as a short line for a report. */
const holdLine = (h) => `${h.during.map((x) => `${x.before}->${x.tier} (cap ${x.cap}, held ${x.held})`).join(', ')}; now tier ${h.after.tier}, held ${h.after.held}`

/**
 * Someone who knows `skill` tethered to the operator (Active), asked over with the console's own `recruit <skill>`
 * (the console must be open): the page's newest crowd frame is read, the nearest pedestrian with the skill
 * (skills.ts skillsOf) who may be asked over from a spot beside them (skills.ts eligible: on the sidewalk, within
 * earshot, no road between) is chosen, the avatar is stood on that spot and they are asked. They walk over in the
 * crowd's own time (slow on a software GPU), so each is given until they arrive or are let go; another person is tried
 * when one cannot come. Returns whether one is Active, with a note of each try for the report.
 */
async function tether(p, skill, tries = 6) {
  const notes = []
  await p.eval(`(() => { if (window.__smokeRecruits) return; window.__smokeRecruits = []; window.__SIM__.engine.recruitHost().onState((s) => { window.__smokeRecruits = s.recruits || [] }) })()`)
  const state = `(() => { const rs = window.__smokeRecruits || [], S = ${JSON.stringify(skill)}
    if (rs.some((r) => r.state === 'Active' && r.arrived && r.skills.includes(S))) return 'active'
    return rs.some((r) => r.skills.includes(S)) ? null : 'gone' })()`
  if ((await p.eval(state)) === 'active') return { ok: true, notes: ['one was tethered already'] }
  const tried = new Set()
  for (let i = 0; i < tries; i++) {
    const seen = await p.eval(`new Promise((resolve) => { const h = window.__SIM__.engine.recruitHost(); const off = h.onState((s) => {
      const f = s.crowdFrame; if (!f || f.length < 4 * h.agents) return; off()
      const xz = new Array(2 * h.agents); for (let k = 0; k < h.agents; k++) { xz[2 * k] = f[4 * k]; xz[2 * k + 1] = f[4 * k + 2] }
      resolve({ xz, me: h.operator() }) }) })`)
    if (!seen.me) return { ok: false, notes: [...notes, 'the operator is not on foot'] }
    const xz = Float32Array.from(seen.xz)
    let best = null
    for (let k = 1; 2 * k + 1 < xz.length; k++) {
      const x = xz[2 * k], z = xz[2 * k + 1]
      if (tried.has(k) || !skillsOf(k).includes(skill) || !Number.isFinite(x) || onRoad(x, z)) continue
      const d = Math.hypot(x - seen.me.x, z - seen.me.z)
      if (best && d >= best.d) continue
      for (const [ox, oz] of [[1.2, 0], [-1.2, 0], [0, 1.2], [0, -1.2]]) {
        const at = { x: x + ox, z: z + oz }
        if (!onRoad(at.x, at.z) && eligible(xz, k, at, skill) >= 0) { best = { k, at, d }; break }
      }
    }
    if (!best) return { ok: false, notes: [...notes, `nobody else with ${skill} on a sidewalk`] }
    tried.add(best.k)
    await p.eval(`window.__SIM__.teleport(${best.at.x}, ${best.at.z})`)
    await p.frames(3)
    // The recruiter's copy of the crowd is refreshed every 250 ms (recruitment.ts COPY_INTERVAL_MS).
    await new Promise((r) => setTimeout(r, 400))
    const t0 = Date.now()
    const said = lastLine(await p.command(`recruit ${skill.toLowerCase()}`, /recruit: (?!asking for)/, 30_000))
    if (!/is coming over/.test(said)) { notes.push(`agent ${best.k}: ${said}`); continue }
    const end = await p.waitFor(state, 180_000).catch(() => 'still walking after 180 s')
    notes.push(`agent ${best.k}: ${end} after ${Math.round((Date.now() - t0) / 1000)} s`)
    if (end === 'active') return { ok: true, notes }
  }
  return { ok: false, notes }
}

/**
 * Who could be asked over from where the operator stands: everyone the recruiter's own check (skills.ts eligible: on
 * the sidewalk, within AUDIBLE_RADIUS, a sidewalk path to the operator) admits for any skill they have, read from one
 * fresh frame of the crowd. The first walk's exam must not need anyone here.
 */
async function earshot(p) {
  const seen = await p.eval(`new Promise((resolve) => { const h = window.__SIM__.engine.recruitHost(); const off = h.onState((s) => {
    const f = s.crowdFrame; if (!f || f.length < 4 * h.agents) return; off()
    const xz = new Array(2 * h.agents); for (let k = 0; k < h.agents; k++) { xz[2 * k] = f[4 * k]; xz[2 * k + 1] = f[4 * k + 2] }
    resolve({ xz, me: h.operator() }) }) })`)
  if (!seen.me) return { me: null, near: [] }
  const xz = Float32Array.from(seen.xz)
  const near = []
  for (let k = 1; 2 * k + 1 < xz.length; k++) if (skillsOf(k).some((skill) => eligible(xz, k, seen.me, skill) >= 0)) near.push(k)
  return { me: seen.me, near }
}

/**
 * A worker the page makes from a blob, which inherits the page's policy, fetching a name off this machine: what the
 * worker saw (its securitypolicyviolation events, and how the fetch ended).
 */
const CSP_PROBE_URL = 'https://example.invalid/csp-probe'
const CSP_PROBE = `new Promise((resolve) => {
  const src = "self.addEventListener('securitypolicyviolation', (e) => postMessage({ kind: 'violation', directive: e.effectiveDirective, blocked: e.blockedURI }));"
    + "fetch('${CSP_PROBE_URL}').then(() => postMessage({ kind: 'fetched' }), (e) => postMessage({ kind: 'failed', error: String(e) }))"
  const w = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })))
  const got = []
  const end = () => { w.terminate(); resolve(got) }
  w.onmessage = (m) => { got.push(m.data); if (got.some((g) => g.kind === 'violation') && got.some((g) => g.kind !== 'violation')) setTimeout(end, 200) }
  w.onerror = (e) => { got.push({ kind: 'error', error: String(e.message) }); end() }
  setTimeout(end, 10000)
})`

/** Taps (x, y) with one finger. */
async function tapAt(p, [x, y], id = 40) {
  await p.touch('touchStart', [[x, y, id]])
  await p.touch('touchEnd', [])
}

/** Opens the Menu (the button shown) and taps its item starting with `label` (scrolled to first, as a thumb would); false when either is not there. */
async function menuTap(p, label) {
  const at = await p.eval(`(() => { const b = [...document.querySelectorAll('button[aria-label="Menu"]')].find((b) => b.getBoundingClientRect().width > 0); if (!b) return null; const r = b.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] })()`)
  if (!at) return false
  await tapAt(p, at, 41)
  const item = await p.waitFor(`(() => { const b = [...document.querySelectorAll('[role="menu"] button')].find((b) => b.textContent.trim().startsWith(${JSON.stringify(label)})); if (!b) return null; b.scrollIntoView({ block: 'nearest' }); const r = b.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] })()`, 10_000).catch(() => null)
  if (!item) return false
  await tapAt(p, item, 42)
  return true
}

/** The console opened from the Menu (a touch screen), its prompt focused. */
async function menuConsole(p) {
  if (!(await menuTap(p, 'Console'))) return false
  return p.waitFor(`!!document.querySelector('[aria-label$="Ring-0 terminal"][data-open]') && document.activeElement?.getAttribute('aria-label') === 'Ring-0 command line'`, 10_000).then(() => true, () => false)
}

/** The Menu's item and the toasts' title for the model file (App.tsx MODEL_FILE). */
const MODEL_FILE = 'Model file'
/**
 * The tiny model picked from the Menu (a touch screen): the tap opens the picker, the file is kept, and the page says
 * so in a toast. Returns what was tapped and the toast's text, or null when none came.
 */
async function menuPick(p) {
  await p.pickWith([tinyModel()])
  const tapped = await menuTap(p, MODEL_FILE)
  const toast = await p.waitFor(`window.__SIM__.engine.toasts.find((t) => t.title === ${JSON.stringify(MODEL_FILE)} && !/^keeping/.test(t.body))?.body`, 120_000).catch(() => null)
  return { tapped, toast }
}
/** The toast a phone shows once the tiny model is kept (no load on a phone until something asks). */
const KEPT_ON_A_PHONE = new RegExp(`^${TINY.replace('.', '\\.')} is kept in this page \\(153 KB\\): the inpage provider answers with it now$`)

/** What the sitemodel scenario says to Sloane: talk (intent.ts Brief.chat), which only a model answers. */
const SMALL_TALK = "how's it going"

/** The tiny model's pin in the shape of `base` (siteModel.ts SITE_MODEL or APP_MODEL): its file name, its size and its SHA-256. */
function tinyPin(base = SITE_MODEL) {
  const bytes = readFileSync(tinyModel())
  return Object.freeze({ ...base, file: TINY, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') })
}

/**
 * The page's glass as the browser computed it: the root's data-glass, how many panels and cards wear the glass
 * classes (src/brand/tokens.css) and how many of them blur what is behind them.
 */
const GLASS_STATE = `(() => {
  const filters = [...document.querySelectorAll('.noir-glass, .noir-glass-card, .noir-panel')].map((e) => { const c = getComputedStyle(e); return c.backdropFilter || c.webkitBackdropFilter || 'none' })
  return { attr: document.documentElement.dataset.glass ?? null, count: filters.length, blurred: filters.filter((f) => f.includes('blur(')).length, first: filters[0] ?? '' }
})()`
const glassLine = (g) => `data-glass ${g.attr}, ${g.count} glass elements, ${g.blurred} blurred, the first: ${g.first || 'none'}`

/** `text` as a regular expression that matches it literally. */
const literal = (text) => String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/**
 * dist/index.html with the compiled pin `was` (SITE_MODEL or APP_MODEL: its file name, size and SHA-256, side by side
 * as `file:…,bytes:…,sha256:…`) replaced by `pin`'s. The pin must be found exactly once, and its SHA-256 nowhere else,
 * or the run stops here: the page's pin is not where this looks for it.
 */
function pinnedPage(was, pin) {
  const q = '([`\'"])'
  const at = new RegExp(`(\\bfile\\s*:\\s*)${q}${literal(was.file)}\\2(\\s*,\\s*bytes\\s*:\\s*)${literal(was.bytes)}(\\s*,\\s*sha256\\s*:\\s*)${q}${literal(was.sha256)}\\5`, 'g')
  const page = readFileSync(DIST, 'utf8')
  const n = page.match(at)?.length ?? 0
  if (n !== 1) throw new Error(`dist/index.html holds the pin of ${was.file} (${was.bytes} bytes, sha256 ${was.sha256.slice(0, 8)}…) ${n} times, not once: rebuild it (npm run build), or find where the page's pin went`)
  const html = page.replace(at, (_m, file, fq, bytes, sha, sq) => `${file}${fq}${pin.file}${fq}${bytes}${pin.bytes}${sha}${sq}${pin.sha256}${sq}`)
  if (html.includes(was.sha256)) throw new Error(`dist/index.html holds the SHA-256 of ${was.file} somewhere besides its pin: the page would not be built for ${pin.file} alone`)
  return html
}

/**
 * The web copy built for `pin` instead of the site's model (sitemodel), in `<dir>/web`: dist/index.html with
 * SITE_MODEL's file name, size and SHA-256 replaced by the pin's where the page holds them, its one compiled pin (the
 * three side by side, as `file:…,bytes:…,sha256:…`), made into the web copy by pwa.mjs, and the tiny model placed
 * beside it by siteModel.mjs, checked while it is copied, as the web workflow places the real one. The pin must be
 * found exactly once, and the site's SHA-256 nowhere else, or the run stops here: the page's pin is not where this
 * looks for it. (The page's notice names the file in its prose too; that line is left as it is.) Returns the folder.
 */
async function siteCopy(pin, dir) {
  const html = pinnedPage(SITE_MODEL, pin)
  const from = join(dir, 'page')
  mkdirSync(from, { recursive: true })
  writeFileSync(join(from, 'index.html'), html)
  const out = join(dir, 'web')
  buildWeb({ from, out })
  await placeModel({ from: dirname(tinyModel()), out, pin })
  return out
}

/** A page expression: the centre of the element `q` matches, once a click there lands on it (null until then). */
const hitOf = (q) => `(() => { const e = document.querySelector(${JSON.stringify(q)}); if (!e) return null; const r = e.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2
  return r.width > 0 && e.contains(document.elementFromPoint(x, y)) ? [x, y] : null })()`
/**
 * Clicks the element `q` matches with the mouse's left button, as a person does, trying for up to `ms`: returns where
 * it pressed, or null when a click could not land on it in that time. A click that misses lands on the city's canvas,
 * which takes the pointer (input.ts capturePointer), and headless Chrome grants the lock: every later click then goes
 * to the canvas wherever it is pressed (sitemodel's second visit on CI, three chip clicks all on the canvas). So the
 * lock is let go first, and the centre is found again with the mouse over it and pressed only where it still is (a
 * chip or card still settling, or a layout that moved between the look and the press).
 */
async function clickOn(p, q, ms) {
  await p.eval('(document.pointerLockElement && document.exitPointerLock(), true)').catch(() => {})
  await p.waitFor('document.pointerLockElement === null', 5_000).catch(() => {})
  const end = Date.now() + ms
  for (;;) {
    const at = await p.eval(hitOf(q)).catch(() => null)
    if (at) {
      await p.mouse('mouseMoved', at[0], at[1])
      const still = await p.eval(hitOf(q)).catch(() => null)
      if (still && Math.abs(still[0] - at[0]) < 1 && Math.abs(still[1] - at[1]) < 1) {
        await p.mouse('mousePressed', still[0], still[1], 1)
        await p.mouse('mouseReleased', still[0], still[1])
        return still
      }
    }
    if (Date.now() > end) return null
    await new Promise((r) => setTimeout(r, 250))
  }
}

/**
 * A page expression: Sloane's conversation as the card shows it (Concierge.tsx): its state (data-chat), the line Sloane
 * says, the site's model's button, why the last try to get it ended short, and the step of getting it on screen.
 */
const SLOANE_TALK = `(() => { const c = document.querySelector('aside[data-concierge]'), chat = c?.querySelector('[data-chat]')
  return { state: chat?.getAttribute('data-chat') ?? null, line: c?.querySelector('p[aria-live]')?.textContent ?? '', offer: chat?.querySelector('[data-action="site-model"]')?.textContent.trim() ?? null,
    why: chat?.querySelector('[data-site-why]')?.textContent ?? '', getting: chat?.querySelector('[data-site-model]')?.getAttribute('data-site-model') ?? null } })()`

/**
 * From now on, notes in window.__smokeSite every step of getting the site's model that Sloane's card shows (its
 * data-site-model, the line over the bar and the bar's value), each state of the conversation, and whether the card
 * said the model was starting: a model of 153 KB from this machine can come and go between two looks from here.
 */
const SITE_WATCH = `(() => { const s = window.__smokeSite = { steps: [], lines: [], bars: [], states: [], starting: false }
  const add = (list, v) => { if (v != null && list.at(-1) !== v) list.push(v) }
  const look = () => { const c = document.querySelector('aside[data-concierge]'); if (!c) return
    const g = c.querySelector('[data-site-model]'); add(s.steps, g?.getAttribute('data-site-model')); add(s.lines, g?.querySelector('span')?.textContent)
    add(s.bars, c.querySelector('[role="progressbar"]')?.getAttribute('aria-valuenow')); add(s.states, c.querySelector('[data-chat]')?.getAttribute('data-chat'))
    if (c.textContent.includes('Starting the model')) s.starting = true }
  new MutationObserver(look).observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true }); look() })()`

/**
 * A page expression: the strip that shows the site's model being got where the conversation does not (Concierge.tsx
 * data-site-strip: Sloane's chip or the foot of her card), its step, its bar's value and whether it has a Stop; null
 * while none shows.
 */
const SITE_STRIP = `(() => { const s = document.querySelector('[data-site-strip]'); return s ? { step: s.getAttribute('data-site-strip'), value: s.querySelector('[role="progressbar"]')?.getAttribute('aria-valuenow') ?? null, stop: !!s.querySelector('[data-action="stop-model"]') } : null })()`

/** A page expression: the record the page keeps of its own tries to get the site's model (siteAuto.ts), parsed, or null. */
const AUTO_RECORD = `(() => { try { return JSON.parse(localStorage.getItem(${JSON.stringify(AUTO_KEY)}) ?? 'null') } catch { return 'unreadable' } })()`

/** A page expression: the toasts titled Model file (App.tsx MODEL_FILE), their bodies in order. */
const MODEL_TOASTS = `window.__SIM__.engine.toasts.filter((t) => t.title === ${JSON.stringify(MODEL_FILE)}).map((t) => t.body)`

/**
 * Put in place before the page's first script (sitemodel): the moment App.tsx sets the debug handle (window.__SIM__,
 * before the page's own start can begin), every change of the brain readout (09_Cognition/brainReadout.ts, read
 * through __SIM__.brain and heard through __SIM__.onBrain) is noted in window.__smokeBrain: the brain, and the default
 * model's state, step, count and file.
 */
const BRAIN_WATCH = `(() => { let sim; const seen = window.__smokeBrain = []
  Object.defineProperty(window, '__SIM__', { configurable: true, get: () => sim, set(v) { sim = v
    if (!v || typeof v.brain !== 'function') return
    const note = () => { const b = v.brain(), d = b.default
      seen.push({ brain: b.brain, state: d ? d.state : null, step: d ? d.step : null, done: d ? d.done : null, total: d ? d.total : null, file: d ? d.file : null }) }
    note(); v.onBrain(note) } }) })()`

/** A page expression: what the page's model store holds (modelStore.ts MODELS_DIR), each kept model as its files. */
const KEPT_IN_STORE = `(async () => { try { const d = await (await navigator.storage.getDirectory()).getDirectoryHandle(${JSON.stringify(MODELS_DIR)}); const out = []
  for await (const [, h] of d.entries()) { if (h.kind !== 'directory') continue; const names = []; for await (const [n] of h.entries()) names.push(n); out.push(names.sort().join(' + ')) }
  return out } catch (e) { return e?.name === 'NotFoundError' ? [] : ['the store could not be read: ' + e?.message] } })()`

/**
 * A page expression: the part the page's model store holds for a download that stopped (modelPart.ts, a directory with
 * part.json and no meta.json), as its note's count and validator, or null when there is none.
 */
const PART_IN_STORE = `(async () => { try { const d = await (await navigator.storage.getDirectory()).getDirectoryHandle(${JSON.stringify(MODELS_DIR)})
  for await (const [, h] of d.entries()) { if (h.kind !== 'directory') continue; try { await h.getFileHandle('meta.json'); continue } catch {}
    try { const n = JSON.parse(await (await (await h.getFileHandle(${JSON.stringify(PART_NOTE)})).getFile()).text()); return { at: n.at, validator: n.validator } } catch {} }
  return null } catch { return null } })()`

/** A page expression: every address the page's caches hold (the service worker's offline copy, pwa.mjs). */
const CACHED_URLS = `(async () => { const out = []; for (const k of await caches.keys()) for (const r of await (await caches.open(k)).keys()) out.push(r.url); return out })()`

/** A page expression: where the keyboard is and which view Sloane's card shows, for a note when the goal field is not it. */
const WHERE_KEYS = `(() => { const a = document.activeElement, c = document.querySelector('aside[data-concierge]'), label = a?.getAttribute('aria-label')
  return 'the card ' + (c ? 'on ' + c.getAttribute('data-concierge') : 'away') + ', the keyboard on ' + (a ? a.tagName.toLowerCase() + (label ? ' "' + label + '"' : '') : 'nothing')
    + ', ' + (document.querySelector('[aria-label="Your goal"]') ? 'a' : 'no') + ' goal field' })()`

/**
 * A page expression: starts a trail (once a page) of the views Sloane's card goes through ('nothing' while it is
 * hidden), where the keyboard was and whether the visitor was on foot each time, and every key, pointer press, click,
 * focus and pointer lock the page saw, each with its time in ms; the last 40 are kept. talkToSloane reports it when the goal field
 * never took the keyboard.
 */
const CARD_TRAIL = `(() => { if (window.__cardTrail) return true; const t = window.__cardTrail = [], t0 = performance.now()
  const note = (s) => { t.push(Math.round(performance.now() - t0) + ' ' + s); if (t.length > 40) t.shift() }
  const view = () => { const c = document.querySelector('aside[data-concierge]'); return c ? c.getAttribute('data-concierge') : document.querySelector('[data-concierge="chip"]') ? 'chip' : 'nothing' }
  const on = (e) => e && e.tagName ? e.tagName.toLowerCase() + (e.getAttribute('data-concierge') ? '[' + e.getAttribute('data-concierge') + ']' : e.getAttribute('aria-label') ? ' "' + e.getAttribute('aria-label') + '"' : '') : '-'
  let last = view(); note('view ' + last)
  const mode = () => { try { return window.__SIM__.snapshot().input.mode } catch { return '?' } }
  new MutationObserver(() => { const v = view(); if (v !== last) { note('view ' + last + ' > ' + v + ', keys on ' + on(document.activeElement) + ', ' + mode()); last = v } })
    .observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-concierge'] })
  for (const type of ['keydown', 'pointerdown', 'click', 'focusin']) window.addEventListener(type, (e) => note(type + ' ' + (e.key ?? e.pointerType ?? '') + ' on ' + on(e.target)), true)
  document.addEventListener('pointerlockchange', () => note('pointer lock on ' + on(document.pointerLockElement)))
  return true })()`

/**
 * A visit to `url` (null: the page as it is, booted already) as far as Sloane's answer to SMALL_TALK (sitemodel): the
 * city booted, the name question skipped with Esc and the greeting put away with Esc, the chip clicked (again, should
 * a line of Sloane's own have taken its place), the words typed into the goal field and sent with Enter. Returns the card (SLOANE_TALK) once
 * `until` (a page expression) holds, by default once it offers the site's model in a conversation no model answered,
 * or as it is after two minutes, and what went wrong on the way there.
 */
async function talkToSloane(p, url, until = `(() => { const t = ${SLOANE_TALK}; return t.state === 'none' && t.offer !== null && t })()`) {
  const notes = []
  if (url !== null) {
    await p.goto(url)
    await p.booted()
  }
  await p.eval(CARD_TRAIL).catch(() => {})
  if (await p.waitFor(`document.activeElement?.getAttribute('aria-label') === 'Your name'`, 30_000).then(() => true, () => false)) await p.tap('Escape', 'Escape', 27)
  else notes.push('the name question never took the keyboard')
  if (await p.waitFor(`!!document.querySelector('aside[data-concierge="greet"]')`, 10_000).then(() => true, () => false)) await p.tap('Escape', 'Escape', 27)
  let field = false
  for (let i = 0; i < 3 && !field; i++) {
    const chip = await clickOn(p, '[data-concierge="chip"]', 30_000)
    if (!chip) { notes.push(`no chip to click (${await p.eval(WHERE_KEYS)})`); break }
    field = await p.waitFor(`document.activeElement?.getAttribute('aria-label') === 'Your goal'`, 10_000).then(() => true, () => false)
    if (!field) notes.push(`the chip's click left ${await p.eval(WHERE_KEYS)}`)
  }
  // A goal field on screen that did not take the keyboard by itself is clicked into, as a person would.
  const box = field ? null : await clickOn(p, 'aside[data-concierge] [aria-label="Your goal"]', 5_000)
  if (box) {
    field = await p.waitFor(`document.activeElement?.getAttribute('aria-label') === 'Your goal'`, 5_000).then(() => true, () => false)
  }
  if (!field) {
    const trail = await p.eval('window.__cardTrail ?? []').catch(() => [])
    return { card: await p.eval(SLOANE_TALK), notes: [...notes, 'the goal field never took the keyboard', `the card's trail: ${trail.join(' | ')}`] }
  }
  await p.type(SMALL_TALK)
  await p.b.send('Input.dispatchKeyEvent', { type: 'keyDown', code: 'Enter', key: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13, text: '\r' })
  await p.b.send('Input.dispatchKeyEvent', { type: 'keyUp', code: 'Enter', key: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 })
  const card = await p.waitFor(until, 120_000).catch(() => p.eval(SLOANE_TALK))
  return { card, notes }
}

/** The conversation's text field (TalkLayer.tsx TalkPanel). */
const TALK_FIELD = '[data-talk="panel"] input[type="text"]'
/** A page expression: Sloane's chip (Concierge.tsx data-concierge-pill), its box and whether it is tucked away, or null. */
const TALK_PILL = `(() => { const e = document.querySelector('[data-concierge-pill]'); if (!e) return null; const r = e.getBoundingClientRect()
  return { l: r.left, t: r.top, r: r.right, b: r.bottom, hidden: getComputedStyle(e).visibility === 'hidden' } })()`
/**
 * A page expression: the microphone's badge (Hud.tsx MicBadge, data-hint="voice") as it shows, or null while none does:
 * its box, whether a tap at its centre lands on it, and whether it stands in the conversation's panel (TalkLayer.tsx's
 * mic slot, where the panel lies over the minimap). With a conversation open there are two, the corner's and the one in
 * the panel's head, and only one shows: the other is hidden (the corner's) or out of the layout (the head's).
 */
const TALK_MIC = `(() => { const v = [...document.querySelectorAll('[data-hint="voice"]')].find((e) => e.getBoundingClientRect().width > 0 && getComputedStyle(e).visibility !== 'hidden'); if (!v) return null; const r = v.getBoundingClientRect()
  const x = r.left + r.width / 2, y = r.top + r.height / 2, panel = document.querySelector('[data-talk="panel"]')
  return { l: r.left, t: r.top, r: r.right, b: r.bottom, hit: v.contains(document.elementFromPoint(x, y)), inPanel: !!panel && panel.contains(v) } })()`
/** A page expression: the boxes of the conversation's field and Send (null for one that is missing). */
const TALK_INNER = `['input[type="text"]', 'button[type="submit"]'].map((q) => { const e = document.querySelector('[data-talk="panel"] ' + q); if (!e) return null; const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom } })`
/** A page expression: the HUD's Talk chip as it shows (its accessible name and the label it names), or null while none does. */
const TALK_CHIP = `(() => { const b = document.querySelector('[data-hint="talk"]'); if (!b || b.getBoundingClientRect().width === 0) return null
  return { name: b.getAttribute('aria-label') ?? '', label: b.querySelector('bdi')?.textContent ?? '' } })()`
/** A page expression: the conversation's transcript, oldest first: who said each line ('you' or 'them') and its words. */
const TALK_LINES = `[...document.querySelectorAll('[data-talk="transcript"] > li')].map((li) => ({ who: li.getAttribute('data-who'), text: li.querySelector(':scope > bdi')?.textContent ?? '' }))`
/** Page code: `box(e)`, an element's box; `reach(e)`, whether a click at its centre lands on it, inside the window. */
const BOX_REACH = `const box = (e) => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom } }
  const reach = (e) => { if (!e || getComputedStyle(e).visibility === 'hidden') return false; const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2
    return r.width > 0 && x >= 0 && y >= 0 && x <= innerWidth && y <= innerHeight && e.contains(document.elementFromPoint(x, y)) }`
/**
 * A page expression: Sloane's chip with its buttons (Controls, her goal, Look), its box and whether a click at the
 * centre of each button lands on it; null while the chip is away, tucked, or still the one asking for a name.
 */
const CHIP_REACH = `(() => { ${BOX_REACH}
  const pill = document.querySelector('[data-concierge-pill]'), controls = document.querySelector('[data-concierge="chip-controls"]')
  if (!pill || !controls || getComputedStyle(pill).visibility === 'hidden' || pill.getBoundingClientRect().width === 0) return null
  const parts = ['chip-controls', 'chip', 'chip-look'].map((k) => document.querySelector('[data-concierge="' + k + '"]')).filter(Boolean)
  return { ...box(pill), parts: parts.map((e) => ({ name: e.getAttribute('data-concierge'), hit: reach(e) })) } })()`
/**
 * A page expression: Sloane's goal view with its field holding the keyboard, or null otherwise: her card's box, the
 * field's, Continue's and Close's, and whether the field and Continue (`seen`), and Close (`closeSeen`), lie wholly
 * inside the part of her card the window shows; and whether her line and the first goal to try (`linesSeen`) lie
 * wholly inside the part of her lines' scrolling box (Concierge.tsx data-card-body) that shows.
 */
const GOAL_SEEN = `(() => { ${BOX_REACH}
  const card = document.querySelector('aside[data-concierge]'), f = document.activeElement
  if (!card || !f || f.getAttribute('aria-label') !== 'Your goal' || !card.contains(f)) return null
  const c = box(card), shown = { l: Math.max(c.l, 0), t: Math.max(c.t, 0), r: Math.min(c.r, innerWidth), b: Math.min(c.b, innerHeight) }
  const inside = (a, o) => !!a && !!o && a.l >= o.l - 1 && a.t >= o.t - 1 && a.r <= o.r + 1 && a.b <= o.b + 1
  const within = (a) => inside(a, shown)
  const go = f.form && f.form.querySelector('button[type="submit"]'), close = card.querySelector('button[aria-label="Close"]')
  const field = box(f), cont = go && box(go), shut = close && box(close)
  const scroller = card.querySelector('[data-card-body]'), s = scroller ? box(scroller) : c
  const lines = { l: Math.max(shown.l, s.l), t: Math.max(shown.t, s.t), r: Math.min(shown.r, s.r), b: Math.min(shown.b, s.b) }
  const said = card.querySelector('p[aria-live]'), first = card.querySelector('[data-chip="goal"]')
  const line = said && box(said), goal = first && box(first)
  return { card: c, field, go: cont, close: shut, seen: within(field) && within(cont), closeSeen: within(shut),
    lines, line, goal, linesSeen: inside(line, lines) && inside(goal, lines) } })()`
/**
 * A page expression: where the microphone's switch is a click away with a conversation open: the HUD's pill
 * (Hud.tsx MicPill, data-hint="voice" outside the panel) while it shows, otherwise its stand-in in the panel's head
 * (TalkLayer.tsx's mic slot, Hud.tsx MicBadge); `at` names which, `reach` whether a click at its centre lands on it.
 */
const MIC_REACH = `(() => { ${BOX_REACH}
  const all = [...document.querySelectorAll('[data-hint="voice"]')], pill = all.find((e) => !e.closest('[data-talk="panel"]')), standIn = all.find((e) => !!e.closest('[data-talk="panel"]'))
  const shown = !!pill && getComputedStyle(pill).visibility !== 'hidden' && pill.getBoundingClientRect().width > 0
  const at = shown ? pill : standIn
  return { at: shown ? 'pill' : standIn ? 'panel' : 'none', box: at ? box(at) : null, reach: reach(at) } })()`
/**
 * A page expression: MIC_REACH, with `over` (the pill shows with any part of it under the panel, its light or its
 * switch half covered) and `ok` (a click away, and not over).
 */
const MIC_CLEAR = `(() => { const m = ${MIC_REACH}, p = document.querySelector('[data-talk="panel"]')?.getBoundingClientRect(), b = m.box
  const over = m.at === 'pill' && !!p && !!b && b.l < p.right - 1 && p.left < b.r - 1 && b.t < p.bottom - 1 && p.top < b.b - 1
  return { ...m, over, ok: m.reach && !over } })()`
/**
 * Page code standing in for a long sentence heard while one talks: the HUD's pill (Hud.tsx MicPill) showing it, as
 * wide as its column lets it grow (the real words come from a recogniser the smoke has none of). PILL_WORD_BACK puts
 * the pill's own word back.
 */
const PILL_WORDS = `(() => { const s = document.querySelector('[data-mic-pill] .truncate'); if (!s) return false
  if (window.__smokePillWord === undefined) window.__smokePillWord = s.textContent
  s.textContent = 'Heard: where exactly is the train station from here, and is it far to walk?'; return true })()`
const PILL_WORD_BACK = `(() => { const s = document.querySelector('[data-mic-pill] .truncate'); if (s && window.__smokePillWord !== undefined) s.textContent = window.__smokePillWord
  delete window.__smokePillWord; return true })()`
/**
 * Page code: a watch on the HUD's pill as the browser is about to paint it. A ResizeObserver made after the panel's own
 * (TalkLayer.tsx) is told of the pill's new size after it, in the same frame, so it sees what that frame will show: it
 * notes each frame in which the pill shows with any part under the panel. PILL_SEEN reads those notes and ends it.
 */
const PILL_WATCH = `(() => { const pill = document.querySelector('[data-mic-pill]'); if (!pill || typeof ResizeObserver !== 'function') return false
  window.__smokePillWatch?.disconnect(); window.__smokePillSeen = []
  window.__smokePillWatch = new ResizeObserver(() => { const p = document.querySelector('[data-talk="panel"]')?.getBoundingClientRect(), b = pill.getBoundingClientRect()
    const shown = getComputedStyle(pill).visibility !== 'hidden' && b.width > 0
    if (shown && p && b.left < p.right - 1 && p.left < b.right - 1 && b.top < p.bottom - 1 && p.top < b.bottom - 1) window.__smokePillSeen.push({ pill: [b.left, b.right].map(Math.round), panel: [p.left, p.top].map(Math.round) }) })
  window.__smokePillWatch.observe(pill); return true })()`
const PILL_SEEN = `(() => { window.__smokePillWatch?.disconnect(); delete window.__smokePillWatch; const seen = window.__smokePillSeen ?? []; delete window.__smokePillSeen; return seen })()`
/**
 * A page expression: the conversation's panel, and each of the HUD's caption strips that shows (Hud.tsx captionStrip:
 * the wide layout's, or the one at the foot) with its lines and whether it is put out of sight while the panel stands
 * (index.css data-talk-captions); null with no panel.
 */
const TALK_CAPTIONS = `(() => { ${BOX_REACH}
  const panel = document.querySelector('[data-talk="panel"]'); if (!panel) return null
  const strips = [...document.querySelectorAll('[data-hint="captions"]')].filter((e) => e.getBoundingClientRect().width > 0)
  return { w: innerWidth, h: innerHeight, panel: box(panel), strips: strips.map((e) => ({ ...box(e), hidden: getComputedStyle(e).visibility === 'hidden', lines: [...e.children].map(box) })),
    said: document.querySelectorAll('[data-talk="transcript"] > li').length } })()`
/**
 * A page expression: three caption lines of nearby speech put through the engine's own captions (captions.ts, as a
 * conversation's partner and two passers-by would speak), the HUD showing them as it does any sound's. Captions are
 * silent under audio=0 (engine.ts clears them while the audio does not run), so the audio's status reads as running
 * until CAPTIONS_OFF puts it back.
 */
const CAPTIONS_ON = `(() => { const e = window.__SIM__.engine; if (!window.__smokeAudioStatus) window.__smokeAudioStatus = e.audio.status
  const real = window.__smokeAudioStatus; e.audio.status = function () { return { ...real.call(this), state: 'running' } }
  e.captions.clear()
  const p = e.rig.pose, said = ['the station is two blocks north, past the bakery on the corner', 'are you new around here?', 'mind the tram lines when you cross']
  for (let i = 0; i < 3; i++) e.captions.push({ kind: 'speech', phase: 'start', source: 900 + i, x: p.x + 1 + i, z: p.z + 2, t: e.audio.clock, label: said[i], agent: 900 + i }, p)
  return true })()`
/** Page code: CAPTIONS_ON with its first `n` lines only (none for 0): captions coming and going at the foot. */
const captionLines = (n) => `(() => { const e = window.__SIM__.engine; if (!window.__smokeAudioStatus) window.__smokeAudioStatus = e.audio.status
  const real = window.__smokeAudioStatus; e.audio.status = function () { return { ...real.call(this), state: 'running' } }
  e.captions.clear()
  const p = e.rig.pose, said = ['the station is two blocks north, past the bakery on the corner', 'are you new around here?', 'mind the tram lines when you cross']
  for (let i = 0; i < ${Number(n)}; i++) e.captions.push({ kind: 'speech', phase: 'start', source: 900 + i, x: p.x + 1 + i, z: p.z + 2, t: e.audio.clock, label: said[i], agent: 900 + i }, p)
  return true })()`
/** A page expression: CAPTIONS_ON undone, the captions cleared and the audio's own status back. */
const CAPTIONS_OFF = `(() => { const e = window.__SIM__.engine; e.captions.clear(); if (window.__smokeAudioStatus) { e.audio.status = window.__smokeAudioStatus; delete window.__smokeAudioStatus } return true })()`

/**
 * The controls scenario's subject: every action the city names a control for (07_Execute_Actions/glyphs.ts
 * ControlAction), in the order the scenario presses them, on foot first and then at the wheel.
 * src/controlsSmoke.test.ts holds this list to that type, and each family's table below to this list.
 */
const CONTROL_ACTIONS = ['move', 'run', 'look', 'clock', 'ghost', 'hud', 'ping', 'mic', 'console', 'talk', 'interact', 'handbrake', 'throttle', 'brake', 'reset']

/** A fake microphone for the controls scenario, so the mute has something to mute (Chrome's own test device). */
const FAKE_MIC = ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream']

/** What the controls scenario reads a press's effect by, as page expressions. */
const CTL = {
  /** Where player 1 stands (the driven car at the wheel), the realm's clock, the head, the car's speed and height. */
  at: `(() => { const e = window.__SIM__.engine, st = e.sim.state, d = st.driving, P = st.poses
    const a = d >= 0 ? { x: P[d * 28], z: P[d * 28 + 2] } : st.avatar
    return { x: a.x, z: a.z, t: st.simTime, yaw: e.input.yaw, driving: d, speed: d >= 0 ? P[d * 28 + 8] : 0, y: d >= 0 ? P[d * 28 + 1] : 0,
      handbrake: e.drive.handbrake === true, mode: d >= 0 ? 'vehicle' : 'foot' } })()`,
  hours: '(window.__SIM__.engine.hours)',
  ghost: '(window.__SIM__.snapshot().output.ghost === true)',
  /** The HUD's minimap, which both of its layouts draw (Hud.tsx Minimap: a canvas of 208 by 208) and a hidden HUD does not. */
  hud: `(!!document.querySelector('canvas[width="208"][height="208"]'))`,
  pings: '((window.__SIM__.snapshot().output.pings ?? []).length)',
  /**
   * The microphone's state as the screen reader's line tells it (Hud.tsx micTold: "Microphone listening",
   * "Microphone muted"), which is in the page on every layout and with the HUD hidden; a phone's badge is not.
   */
  mic: `((document.querySelector('[data-mic-told]')?.textContent ?? '').replace(/,.*$/, ''))`,
  console: `(!!document.querySelector('[aria-label$="Ring-0 terminal"][data-open]'))`,
}

/**
 * A page expression: a place where a press lands on the city itself, clear of every card and panel, or null. A press
 * at a fixed place did not always: Sloane's card stands in the middle of a desktop window until she is answered, and a
 * click or a drag begun on it never reaches the canvas.
 */
const BARE_CITY = `(() => { const w = innerWidth, h = innerHeight
  for (const [fx, fy] of [[0.5, 0.28], [0.62, 0.28], [0.38, 0.28], [0.5, 0.12], [0.75, 0.4], [0.25, 0.4]]) {
    const x = Math.round(w * fx), y = Math.round(h * fy)
    if (document.elementFromPoint(x, y)?.tagName === 'CANVAS') return [x, y]
  }
  return null })()`

/**
 * A look as a drag of the mouse, begun on bare city with the mouse free, 120 px to the right (and `rise` px up for
 * every 20 across). A drag is a look only while the mouse is not captured (input.ts: under the lock a press starts no
 * drag, and the captured mouse turns the head by another path), and this headless Chrome does grant the lock to a
 * click that lands on the city: so the lock is let go first, by the page's own word too (it hears of the lock's end an
 * event later than the document shows it, and a press in between starts no drag), and read again after. False when the
 * mouse could not be freed, no bare city shows, or the mouse was captured by the end: the look was then no drag.
 */
async function dragLook(p, rise = 0) {
  await p.eval('(document.pointerLockElement && document.exitPointerLock(), true)')
  const free = await p.waitFor('document.pointerLockElement === null && window.__SIM__.engine.input.locked === false', 5_000).then(() => true, () => false)
  await p.frames(1)
  const at = await p.eval(BARE_CITY)
  if (!free || !at) return false
  await p.mouse('mousePressed', at[0], at[1], 1)
  for (let i = 1; i <= 6; i++) await p.mouse('mouseMoved', at[0] + i * 20, at[1] - i * rise, 1)
  await p.mouse('mouseReleased', at[0] + 120, at[1] - 6 * rise)
  return await p.eval('document.pointerLockElement === null')
}

/** Metres a second between two readings of CTL.at, by the realm's own clock (never the wall's: frames here are slow). */
const paceOf = (a, b) => (b.t > a.t ? Math.hypot(b.x - a.x, b.z - a.z) / (b.t - a.t) : 0)

/**
 * Presses every control action of one input family on a booted city and checks what each press did: the avatar
 * walks, the head turns, a run outpaces a walk, the clock moves, ghost view and the HUD switch, a ping stands, the
 * microphone's state changes, the console opens; then at the wheel of a parked car: the door, the handbrake holding
 * the car against the throttle, the throttle, the brake, and the reset that sets the car down again. `d` is the
 * family's table: for each action its check's label and how the family presses it (`down`/`up` for what is held,
 * `tap` for what is pressed once, `sweep` for a look). A family that cannot do something in this browser says so in
 * its own check; nothing is skipped silently, and the last check counts the actions whose own check passed: one that
 * was not pressed, or whose press showed nothing, is missing from it.
 */
async function pressEveryControl(p, family, d) {
  const pressed = []
  const say = (action, ok, detail) => { if (check(ok, d[action].label, detail)) pressed.push(action) }
  const at = () => p.eval(CTL.at)
  const until = (x, ms = 10_000) => p.waitFor(x, ms).then(() => true, () => false)

  // On foot. Walk, then the same walk with the run on: paced by the realm's clock.
  const m0 = await at()
  const gone = (from, metres) => `(() => { const a = ${CTL.at}; return Math.hypot(a.x - ${from.x}, a.z - ${from.z}) > ${metres} })()`
  await d.move.down()
  // (Waited for by where the avatar is, not by a count of frames: a fast machine draws ten frames in no time at all.)
  await until(gone(m0, 0.5))
  const w0 = await at()
  await p.frames(6)
  const w1 = await at()
  say('move', Math.hypot(w1.x - m0.x, w1.z - m0.z) > 0.5, `${Math.hypot(w1.x - m0.x, w1.z - m0.z).toFixed(2)} m, ${paceOf(w0, w1).toFixed(2)} m/s`)
  await d.run.down()
  await p.frames(4)
  const r0 = await at()
  await p.frames(6)
  const r1 = await at()
  await d.run.up()
  await d.move.up()
  await p.frames(2)
  const walk = paceOf(w0, w1), run = paceOf(r0, r1)
  say('run', run > 3.4 && run > walk * 1.4, `${run.toFixed(2)} m/s running, ${walk.toFixed(2)} m/s walking`)

  // (A family's sweep answers false when it could not be the look its label names: the keys' drag under a captured mouse.)
  const l0 = await at()
  const swept = await d.look.sweep()
  await p.frames(2)
  const l1 = await at()
  say('look', swept !== false && Math.abs(turn(l0.yaw, l1.yaw)) > 0.05, `${turn(l0.yaw, l1.yaw).toFixed(3)} rad${swept === false ? ', but not as the look named' : ''}`)

  const h0 = Number(await p.eval(CTL.hours))
  await d.clock.tap()
  await p.frames(2)
  const h1 = Number(await p.eval(CTL.hours))
  say('clock', Math.abs((((h1 - h0) % 24) + 24) % 24 - 1) < 0.25, `${h0.toFixed(2)} h to ${h1.toFixed(2)} h`)

  await d.ghost.tap()
  const ghostOn = await until(CTL.ghost)
  await d.ghost.tap()
  const ghostOff = await until(`!(${CTL.ghost})`)
  say('ghost', ghostOn && ghostOff, `on ${ghostOn}, off again ${ghostOff}`)

  const hudUp = await p.eval(CTL.hud)
  await d.hud.tap()
  const hudGone = await until(`!(${CTL.hud})`)
  await d.hud.tap()
  const hudBack = await until(CTL.hud)
  say('hud', hudUp === true && hudGone && hudBack, `shown ${hudUp}, hidden ${hudGone}, shown again ${hudBack}`)

  // A ping lands where the head's ray meets a person, a car, a pole or the road (ping.ts): the head is tipped down
  // at the road first, since a ray at the sky lands nowhere and places nothing.
  await p.eval('window.__SIM__.look(window.__SIM__.engine.input.yaw, -0.35)')
  await p.frames(2)
  const p0 = Number(await p.eval(CTL.pings))
  await d.ping.tap()
  const pinged = await until(`${CTL.pings} > ${p0}`)
  say('ping', pinged, `${p0} standing before, ${await p.eval(CTL.pings)} after`)

  const mic0 = String(await p.eval(CTL.mic))
  await d.mic.tap()
  // Waited for until it has settled at the other of the two: on its way from muted it reads "opening" first, and a
  // microphone refused reads "blocked", neither of which is the switch the label names.
  const micMoved = await until(`${CTL.mic} === ${JSON.stringify(mic0 === 'Microphone muted' ? 'Microphone listening' : 'Microphone muted')}`)
  const mic1 = String(await p.eval(CTL.mic))
  say('mic', mic0 !== '' && micMoved, `"${mic0}" to "${mic1}"`)

  await d.console.tap()
  const opened = await until(CTL.console)
  await d.console.shut()
  const shut = await until(`!(${CTL.console})`)
  say('console', opened && shut, `opened ${opened}, shut again ${shut}`)

  // A word with someone near. Whom the city offers is another check's (the desktop scenario's): here the smoke's
  // stand-in partner is offered (talk.ts preview: no scan, the replies real), the control opens the conversation with
  // them, and the stand-in is let go again, which closes it.
  await p.eval(`window.__SIM__.talk('near')`)
  const offered = await until(`${TALK_CHIP} !== null`)
  await d.talk.tap()
  const talking = await until(`!!document.querySelector('[data-talk="panel"]')`, 15_000)
  await p.eval(`window.__SIM__.talk(null)`)
  const parted = await until(`!document.querySelector('[data-talk="panel"]')`)
  say('talk', offered && talking && parted, `someone offered ${offered}, the conversation opened ${talking}, closed again ${parted}`)

  // At the wheel of the nearest car, parked: the door, then the handbrake against the throttle, the throttle alone,
  // the brake, and the reset.
  const car = await p.eval(nearestCarParked(0))
  let near = false
  if (car >= 0) {
    await p.waitFor(`Math.abs(window.__SIM__.engine.sim.state.poses[${car} * 28 + 8]) < 0.2`, 60_000).catch(() => {})
    for (const [ox, oz] of SIDES) {
      await p.eval(`(() => { const P = window.__SIM__.engine.sim.state.poses; window.__SIM__.teleport(P[${car} * 28] + ${ox}, P[${car} * 28 + 2] + ${oz}) })()`)
      if (await until('window.__SIM__.snapshot().input.nearVehicle', 15_000)) { near = true; break }
    }
  }
  if (near) await d.interact.tap()
  const inCar = near && await until(`window.__SIM__.snapshot().input.mode === 'vehicle'`, 20_000)
  say('interact', inCar, near ? `car ${car}` : `no car in reach (nearest ${car})`)
  if (!inCar) {
    for (const action of ['handbrake', 'throttle', 'brake', 'reset']) say(action, false, 'not at the wheel')
  } else {
    await p.frames(2)
    const k0 = await at()
    await d.handbrake.down()
    await d.throttle.down()
    // Held for a second of the realm's own clock, not for a count of frames: at full throttle a car with nothing
    // holding it is about two metres on by then, whatever the frame rate (in eight fast frames it had gone 0.12 m,
    // inside the quarter metre a held car is allowed).
    await until(`${CTL.at}.t >= ${k0.t + 1}`, 30_000)
    const k1 = await at()
    await d.handbrake.up()
    await until(gone(k1, 0.5))
    const t1 = await at()
    const held = Math.hypot(k1.x - k0.x, k1.z - k0.z), drove = Math.hypot(t1.x - k1.x, t1.z - k1.z)
    say('handbrake', k1.handbrake === true && t1.handbrake === false && held < 0.25 && drove > held + 0.3,
      `held: ${held.toFixed(2)} m under full throttle; let go: ${drove.toFixed(2)} m`)
    say('throttle', drove > 0.3 && t1.speed > 0.3, `${drove.toFixed(2)} m, ${t1.speed.toFixed(2)} m/s`)
    await d.throttle.up()
    await d.brake.down()
    await p.frames(8)
    const b1 = await at()
    await d.brake.up()
    say('brake', b1.speed < t1.speed - 0.3, `${t1.speed.toFixed(2)} m/s to ${b1.speed.toFixed(2)} m/s`)
    // The reset sets the car down from a little above the road, at rest: its height is watched frame by frame.
    await d.throttle.down()
    await p.frames(6)
    await d.throttle.up()
    const s0 = await at()
    // (The realm's state is a new object each step, its buffers handed back: read afresh on every frame.)
    await p.eval(`(() => { window.__ctlTop = 0; let n = 0
      const tick = () => { const st = window.__SIM__.engine.sim.state, d = st.driving, y = d >= 0 ? st.poses[d * 28 + 1] : 0
        if (y > window.__ctlTop) window.__ctlTop = y
        if (++n < 240) requestAnimationFrame(tick) }
      requestAnimationFrame(tick) })()`)
    await d.reset.tap()
    const lifted = await until(`window.__ctlTop > ${s0.y + 0.15}`, 15_000)
    say('reset', lifted, `car at ${s0.y.toFixed(2)} m, seen as high as ${Number(await p.eval('window.__ctlTop')).toFixed(2)} m after the reset`)
  }
  const missing = CONTROL_ACTIONS.filter((a) => !pressed.includes(a))
  check(missing.length === 0 && pressed.length === CONTROL_ACTIONS.length, `controls: ${family}: every control action was pressed, ${CONTROL_ACTIONS.length} of them`, missing.length ? `no press shown: ${missing.join(', ')}` : pressed.join(', '))
}

/** The keyboard and mouse: each action by the key the Controls table names for it (glyphs.ts, controls.ts, input.ts). */
function keysFamily(p) {
  const hold = (code, key, vk) => ({ down: () => p.key('keyDown', code, key, vk), up: () => p.key('keyUp', code, key, vk) })
  const tap = (code, key, vk) => ({ tap: () => p.tap(code, key, vk) })
  return {
    move: { label: 'controls: keys: W walks the avatar', ...hold('KeyW', 'w', 87) },
    // The drag, with the mouse free (dragLook); the captured mouse is a check of the scenario's own, before this.
    look: { label: 'controls: keys: a drag of the mouse turns the head', sweep: () => dragLook(p) },
    run: { label: 'controls: keys: Shift with W runs, faster than the walk', ...hold('ShiftLeft', 'Shift', 16) },
    clock: { label: 'controls: keys: ] moves the clock an hour on', ...tap('BracketRight', ']', 221) },
    ghost: { label: 'controls: keys: G turns ghost view on, and off again', ...tap('KeyG', 'g', 71) },
    hud: { label: 'controls: keys: H hides the HUD, and shows it again', ...tap('KeyH', 'h', 72) },
    ping: { label: 'controls: keys: Q leaves a ping where the head looks', ...tap('KeyQ', 'q', 81) },
    mic: { label: 'controls: keys: V switches the microphone between open and muted', ...tap('KeyV', 'v', 86) },
    console: { label: 'controls: keys: the tilde key opens the console, and Esc shuts it', ...tap('Backquote', '`', 192), shut: () => p.tap('Escape', 'Escape', 27) },
    talk: { label: 'controls: keys: T opens a conversation with the person near', ...tap('KeyT', 't', 84) },
    interact: { label: 'controls: keys: E takes the wheel of the car in reach', ...tap('KeyE', 'e', 69) },
    handbrake: { label: 'controls: keys: Space holds the car against a full throttle', ...hold('Space', ' ', 32) },
    throttle: { label: 'controls: keys: W drives the car forward', ...hold('KeyW', 'w', 87) },
    brake: { label: 'controls: keys: S slows the car', ...hold('KeyS', 's', 83) },
    reset: { label: 'controls: keys: R sets the car down again where it stands', ...tap('KeyR', 'r', 82) },
  }
}

/**
 * A gamepad, as a script in place of the browser's gamepad list (PAD_SHIM, a standard-mapped pad): each action by
 * the button gamepad.ts reads for it (PAD), the console, the HUD and ghost view through the pad's menu (PadMenu.tsx).
 */
function padFamily(p) {
  const pad = { axes: [0, 0, 0, 0], pressed: new Set() }
  const apply = () => p.eval(`window.__smokePad.set(${JSON.stringify(pad.axes)}, ${JSON.stringify([...pad.pressed])})`)
  const axis = (i, v) => { pad.axes[i] = v; return apply() }
  const button = (b, on) => { if (on) pad.pressed.add(b); else pad.pressed.delete(b); return apply() }
  const click = async (b) => { await button(b, true); await p.frames(3); await button(b, false); await p.frames(3) }
  const hold = (b) => ({ down: () => button(b, true), up: () => button(b, false) })
  /**
   * In the menu a button is let go as soon as the page shows what it did, not after a count of frames: a direction or
   * a press held there acts again after 380 ms (keysPad.ts KEYS_PAD), and with the menu's glass over the city three
   * frames on a software GPU took 1.3 to 1.5 s, so one counted press of the d-pad stepped three items and the
   * highlight went round the twelve of them without ever landing on the last.
   */
  const pressUntil = async (b, seen, ms = 3_000) => {
    await button(b, true)
    const ok = await p.waitFor(seen, ms).then(() => true, () => false)
    await button(b, false)
    await p.frames(2)
    return ok
  }
  const MENU = `(() => { const m = document.querySelector('[data-pad-menu]'); if (!m) return null
    const b = [...m.querySelectorAll('button')]
    return { at: b.findIndex((x) => x.hasAttribute('data-at')), words: b.map((x) => x.textContent.trim()) } })()`
  const MENU_SHUT = `!document.querySelector('[data-pad-menu]')`
  /**
   * Start opens the menu, the d-pad steps the highlight to the item whose words match, the shorter way round (it
   * wraps at both ends: PadMenu.tsx), and the south button presses it, which closes the menu. An item the menu does
   * not hold, or that the highlight never reaches, is not pressed: the east button closes the menu, and the check
   * that asked for the item fails on what it reads back.
   */
  const menu = async (words) => {
    if (!await pressUntil(9, `!!document.querySelector('[data-pad-menu] [data-at]')`, 10_000)) return
    for (let i = 0; i < 24; i++) {
      const m = await p.eval(MENU)
      if (!m) return
      const n = m.words.length, want = m.words.findIndex((w) => words.test(w))
      if (want < 0 || m.at < 0) break
      if (want === m.at) { await pressUntil(0, MENU_SHUT); return }
      const down = (want - m.at + n) % n
      await pressUntil(down <= n - down ? 13 : 12, `(${MENU})?.at !== ${m.at}`)
    }
    await pressUntil(1, MENU_SHUT)
  }
  return {
    move: { label: 'controls: pad: the left stick pushed up walks the avatar', down: () => axis(1, -1), up: () => axis(1, 0) },
    look: { label: 'controls: pad: the right stick pushed aside turns the head', sweep: async () => { await axis(2, 0.9); await p.frames(8); await axis(2, 0) } },
    // The run is a latch on the left stick's click, let go by the stick coming back to its centre (gamepad.ts).
    run: { label: 'controls: pad: a click of the left stick runs, faster than the walk', down: () => click(10), up: async () => {} },
    clock: { label: 'controls: pad: the d-pad to the right moves the clock an hour on', tap: () => click(15) },
    ghost: { label: 'controls: pad: Ghost view in the pad menu turns ghost view on, and off again', tap: () => menu(/^Ghost view/) },
    hud: { label: 'controls: pad: Hide HUD in the pad menu hides the HUD, and Show HUD shows it again', tap: () => menu(/^(Hide|Show) HUD/) },
    ping: { label: 'controls: pad: the right shoulder leaves a ping where the head looks', tap: () => click(5) },
    mic: { label: 'controls: pad: a click of the right stick switches the microphone between open and muted', tap: () => click(11) },
    console: { label: 'controls: pad: Console in the pad menu opens the console, and Esc shuts it', tap: () => menu(/^Console/), shut: () => p.tap('Escape', 'Escape', 27) },
    talk: { label: 'controls: pad: the west button opens a conversation with the person near', tap: () => click(2) },
    interact: { label: 'controls: pad: the south button takes the wheel of the car in reach', tap: () => click(0) },
    handbrake: { label: 'controls: pad: the east button holds the car against a full throttle', ...hold(1) },
    throttle: { label: 'controls: pad: the right trigger drives the car forward', ...hold(7) },
    brake: { label: 'controls: pad: the left trigger slows the car', ...hold(6) },
    reset: { label: 'controls: pad: the north button sets the car down again where it stands', tap: () => click(3) },
  }
}

/**
 * A touch screen, as injected touches on what TouchControls.tsx draws: the stick, a drag on the look zone, the
 * buttons by their words, and the Menu's items. `who` names the phone the browser poses as; every place touched is
 * read from the page, so the same table serves a phone lying down and one held upright.
 */
function touchFamily(p, who) {
  const fingers = new Map()
  const points = () => [...fingers].map(([id, [x, y]]) => [x, y, id])
  const put = async (id, x, y) => { fingers.set(id, [x, y]); await p.touch('touchStart', points()) }
  const drag = async (id, x, y) => { fingers.set(id, [x, y]); await p.touch('touchMove', points()) }
  // A finger lifted while another stays down: a touchEnd that lists the lifted finger alone. The browser lets go the
  // fingers a touchEnd lists, and all of them when it lists none; a touchMove without a finger lets nothing go.
  const lift = async (id) => { const at = fingers.get(id); fingers.delete(id); await p.touch('touchEnd', at && fingers.size ? [[at[0], at[1], id]] : []) }
  const centreOf = (find) => `(() => { const e = ${find}; if (!e) return null; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 ? [r.x + r.width / 2, r.y + r.height / 2] : null })()`
  const shown = (selector) => centreOf(`[...document.querySelectorAll(${JSON.stringify(selector)})].find((e) => e.getBoundingClientRect().width > 0)`)
  const worded = (words) => centreOf(`[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === ${JSON.stringify(words)} && b.getBoundingClientRect().width > 0)`)
  const where = (expr) => p.waitFor(expr, 15_000).catch(() => null)
  const tapOn = async (expr, id) => { const c = await where(expr); if (c) { await put(id, c[0], c[1]); await lift(id) } return c !== null }
  const holdOn = (words, id) => ({ down: async () => { const c = await where(worded(words)); if (c) await put(id, c[0], c[1]) }, up: () => lift(id) })
  const stickUp = async () => {
    const c = await where(shown('[data-touch="stick"]'))
    if (!c) return
    await put(1, c[0], c[1])
    for (let i = 1; i <= 5; i++) await drag(1, c[0], c[1] - i * 12)
  }
  /** The Menu's sheet: opened by the Menu button on screen, the item scrolled to and tapped; a sheet left open is closed by a tap beside it. */
  const menu = async (words) => {
    if (!(await p.eval(`!!document.querySelector('[role="menu"][aria-label="Menu"]')`))) await tapOn(shown('button[aria-label="Menu"]'), 5)
    await where(`!!document.querySelector('[role="menu"][aria-label="Menu"]')`)
    await tapOn(centreOf(`(() => { const b = [...document.querySelectorAll('[role="menu"] button')].find((b) => ${words}.test(b.textContent.trim())); if (b) b.scrollIntoView({ block: 'nearest' }); return b })()`), 6)
    await p.frames(2)
    if (await p.eval(`!!document.querySelector('[role="menu"][aria-label="Menu"]')`)) { await put(7, 6, 6); await lift(7) }
    await p.waitFor(`!document.querySelector('[role="menu"][aria-label="Menu"]')`, 5_000).catch(() => {})
  }
  return {
    move: { label: `controls: ${who} touch: the stick pushed up walks the avatar`, down: stickUp, up: () => lift(1) },
    look: { label: `controls: ${who} touch: a drag on the look zone turns the head`, sweep: async () => {
      const c = await where(shown('[data-touch="look"]'))
      if (!c) return
      await put(2, c[0], c[1])
      for (let i = 1; i <= 6; i++) await drag(2, c[0] - i * 12, c[1])
      await lift(2)
    } },
    // Run is a latch on its button (input.ts): pressed with the other thumb while the stick is held, and pressed again to let go.
    run: { label: `controls: ${who} touch: the Run button runs, faster than the walk`, down: () => tapOn(worded('Run'), 3), up: () => tapOn(worded('Run'), 3) },
    clock: { label: `controls: ${who} touch: Clock +1 h in the Menu moves the clock an hour on`, tap: () => menu('/^Clock \\+1 h/') },
    ghost: { label: `controls: ${who} touch: Ghost view in the Menu turns ghost view on, and off again`, tap: () => menu('/^Ghost view/') },
    hud: { label: `controls: ${who} touch: Hide HUD in the Menu hides the HUD, and Show HUD shows it again`, tap: () => menu('/^(Hide|Show) HUD/') },
    ping: { label: `controls: ${who} touch: the Ping button leaves a ping where the head looks`, tap: () => tapOn(worded('Ping'), 3) },
    mic: { label: `controls: ${who} touch: Microphone in the Menu switches the microphone between open and muted`, tap: () => menu('/^Microphone/') },
    console: { label: `controls: ${who} touch: Console in the Menu opens the console, and its Close button shuts it`, tap: () => menu('/^Console/'), shut: async () => {
      await p.waitFor(`document.querySelector('[aria-label$="Ring-0 terminal"]').getBoundingClientRect().top >= 0`, 5_000).catch(() => {})
      await tapOn(shown('.r0-close'), 8)
    } },
    // Touch has no button for it: the HUD's Talk chip, shown while someone is near, is the control (glyphs.ts).
    talk: { label: `controls: ${who} touch: the Talk chip opens a conversation with the person near`, tap: () => tapOn(shown('[data-hint="talk"]'), 3) },
    interact: { label: `controls: ${who} touch: the Enter car button takes the wheel of the car in reach`, tap: () => tapOn(worded('Enter car'), 3) },
    handbrake: { label: `controls: ${who} touch: the Handbrake button holds the car against a full throttle`, ...holdOn('Handbrake', 3) },
    throttle: { label: `controls: ${who} touch: the stick pushed up drives the car forward`, down: stickUp, up: () => lift(1) },
    brake: { label: `controls: ${who} touch: the Brake button slows the car`, ...holdOn('Brake', 4) },
    reset: { label: `controls: ${who} touch: the Reset button sets the car down again where it stands`, tap: () => tapOn(worded('Reset'), 3) },
  }
}

/** The quiet screen (07_Execute_Actions/idleFade.ts): every group's name as `data-rest` lists them, and each group's level at rest (brand/tokens.json glass.rest). */
const QUIET_ALL = FADE_GROUPS.join(' ')
const QUIET_LEVEL = JSON.parse(readFileSync(join(ROOT, 'brand', 'tokens.json'), 'utf8')).glass.rest
/** A page expression: `data-rest` on <html>, the groups at rest now ('' for none); null while the quiet screen is not in force. */
const QUIET_REST = `document.documentElement.getAttribute('data-rest')`
/** A page expression: every piece that can rest and is drawn now: its group, its words, whether it is the stick's, its opacity and its box. */
const QUIET_PIECES = `[...document.querySelectorAll('[data-fade]')].map((e) => ({ e, r: e.getBoundingClientRect() })).filter((x) => x.r.width > 0 && x.r.height > 0).map(({ e, r }) => ({
  group: e.dataset.fade, name: (e.getAttribute('aria-label') ?? e.textContent ?? '').trim().slice(0, 24) || e.tagName.toLowerCase(), stick: !!e.closest('[data-touch="stick"]'),
  opacity: Number(getComputedStyle(e).opacity), box: [r.x, r.y, r.width, r.height].map((v) => Math.round(v)).join(' ') }))`
/** How long the quiet scenario's tap on the city keeps its finger down, ms, by the two events' own stamps (well inside FADE.tapMs). */
const QUIET_TAP_MS = 60
/**
 * How long the quiet scenario gives a fade to end, ms. The fade itself is most of a second, but the page shows it a
 * frame at a time, and a frame is a second or more here: the wait had 8 s and took 5.8 of them in ci on 2026-12-19 on a
 * runner of usual speed, where the slow ones take 1.7 times as long. Its checks read the levels; this is only how long
 * they are waited for.
 */
const QUIET_SETTLE_MS = 20_000
/**
 * A page script: keeps how long the last press was down by its two events' own stamps, which is what the rule book
 * times a tap by (idleFade.ts press, lift); null before any. A check that rests on a tap says it in its row.
 */
const QUIET_HELD = `(() => { const down = new Map(); window.__smokeDownMs = null
  addEventListener('pointerdown', (e) => down.set(e.pointerId, e.timeStamp), { capture: true, passive: true })
  addEventListener('pointerup', (e) => { if (down.has(e.pointerId)) window.__smokeDownMs = Math.round(e.timeStamp - down.get(e.pointerId)); down.delete(e.pointerId) }, { capture: true, passive: true })
  return true })()`
/** A page expression: a place where a finger lands on the bare city (the canvas or the look area) with no resting piece's box under it, or null. */
const QUIET_BARE = `(() => { const boxes = [...document.querySelectorAll('[data-fade]')].map((e) => e.getBoundingClientRect())
  for (let y = Math.round(innerHeight * 0.3); y < innerHeight * 0.7; y += 12) for (let x = Math.round(innerWidth * 0.55); x < innerWidth - 20; x += 12) {
    if (!document.elementFromPoint(x, y)?.matches('canvas, [data-touch="look"]')) continue
    if (!boxes.some((r) => x >= r.left - 6 && x <= r.right + 6 && y >= r.top - 6 && y <= r.bottom + 6)) return [x, y] }
  return null })()`
/**
 * A page expression for the bigscreen scenario: the page's zoom (--ui-zoom, which carries the screen's fit), every
 * box of the interface under <main> (the canvas, the screen reader's own lines and the console left out; an element
 * set in tabular figures and every box inside it marked `num`, to be held by top and height alone), the named parts a
 * person looks for, and the console's own measures while it is open. `sig` is the view without its sizes: `said`,
 * one line an element (its place in the page, its data attributes and its own words unless they hold a figure; for
 * an element in tabular figures, in place of its words, how many lines of text it takes if it has no child element;
 * inside one its place and those lines alone), so two readings of one view can be told from a view that changed in
 * between; `geo` is its sizes. An element's own words are its text outside its child elements, whether it has any or
 * not, read as it stands: text nodes side by side are one run (React writes `{name}: ` as two), a child element
 * between two is a space. The first walk's line is Sloane's name in a span and then the line in the paragraph's own
 * text, and while only an element without children was read for its words that line could change unseen. Main's run
 * on c86646c failed so: twenty seconds into a stage Sloane says the how again (09_Cognition/firstWalk.ts
 * WALK.hintMs), on that run it came between two readings that were compared, the new line is five lines of text
 * where the first was six, and the two were compared as one view (every box under the line 40 px too high). The lines
 * of a text in tabular figures are in for the same reason: the HUD's line of frame rate, frame time and people drawn
 * (Hud.tsx) may wrap, and a figure that gains a digit between two readings can give it a line more. That has not
 * been seen to happen in a run; it is read from the page's source. The lines are counted from the text itself (the
 * boxes a range over it is drawn in, by their tops), not from a height, which a zoom rounds.
 */
const FIT_BOXES = `(() => { const boxes = [], said = []
  const linesOf = (el) => { const g = document.createRange(); g.selectNodeContents(el); return g.getClientRects() }
  const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) } return (h >>> 0).toString(36) }
  const walk = (el, key, inNum) => {
    if (['CANVAS', 'SCRIPT', 'STYLE', 'NOSCRIPT'].includes(el.tagName)) return
    const cls = el.getAttribute('class') ?? ''
    if (/(^| )(r0-root|sr-only)( |$)/.test(cls)) return
    const cs = getComputedStyle(el)
    if (cs.display === 'none' || cs.visibility === 'hidden') return
    const r = el.getBoundingClientRect()
    // An element set in tabular figures (a clock, a countdown, the progress line, the microphone's pill) and every
    // box inside it: held by top and height alone, since their widths, places across and words change by themselves.
    const num = inNum || /(^| )tabular-nums( |$)/.test(cls)
    if (r.width > 0 && r.height > 0) {
      const words = num ? '' : [...el.childNodes].map((n) => (n.nodeType === 3 ? n.textContent : n.nodeType === 1 ? ' ' : '')).join('').replace(/\\s+/g, ' ').trim()
      const lines = num && el.children.length === 0 && el.textContent.trim() !== '' ? new Set([...linesOf(el)].map((q) => Math.round(q.top))).size : ''
      boxes.push({ key, l: r.left, t: r.top, w: r.width, h: r.height, num, says: words.slice(0, 32) })
      said.push(inNum ? key + '|' + lines : key + '|' + [...el.attributes].filter((a) => a.name.startsWith('data-')).map((a) => a.name + '=' + a.value).join(',') + '|' + (num ? lines : /[0-9]/.test(words) ? '' : words))
    }
    let i = 0
    for (const c of el.children) walk(c, key + '/' + c.tagName.toLowerCase() + i++, num)
  }
  walk(document.querySelector('main') ?? document.body, 'main', false)
  const part = (name, q) => [...document.querySelectorAll(q)].map((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 ? { name, l: r.left, t: r.top, r: r.right, b: r.bottom } : null }).filter(Boolean)
  const parts = [...part("the microphone's pill", '[data-hint="voice"]'), ...part('the progress line', '[data-hint="progress"]'), ...part('the capture line', '[data-hint="capture"]'),
    ...part('the minimap', 'canvas[width="208"][height="208"]'), ...part("Sloane's card", 'aside[data-concierge]'), ...part("Sloane's chip", '[data-concierge="chip"]'),
    ...part("the first walk's card", 'section[data-walk]'), ...part('the conversation', '[data-talk="panel"]')]
  const root = document.querySelector('.r0-root[data-open]'), sc = root?.querySelector('.r0-scroll')
  return { zoom: getComputedStyle(document.documentElement).getPropertyValue('--ui-zoom').trim(), w: innerWidth, h: innerHeight, boxes, parts, said,
    sig: hash(said.join('\\n')), geo: hash(boxes.map((b) => (b.num ? [b.key, Math.round(b.t), Math.round(b.h)] : [b.key, Math.round(b.l), Math.round(b.t), Math.round(b.w), Math.round(b.h)]).join(' ')).join('\\n')),
    console: root && sc ? { fromFoot: Math.round(sc.scrollHeight - sc.scrollTop - sc.clientHeight), height: Math.round(root.getBoundingClientRect().height), line: Math.round(parseFloat(getComputedStyle(root).fontSize) * 100) / 100 } : null } })()`

/**
 * Two FIT_BOXES readings of one view, `b` in a window `f` times `a`'s: how many boxes of `a` stand in `b` at `f` times
 * their place and size (a box marked `num` at `f` times its top and height), and which do not: gone, new, or off by
 * more than the rounding a zoom brings. At a whole factor
 * that is one pixel of the smaller window (a line of text is fitted to whole pixels at each size, and its box came out
 * 2 px off at 3840x2160) and half a pixel more. A fraction is not for this: at 5120x2880 one paragraph of the first
 * walk's card wrapped a line shorter than at 1920x1080, which is text fitting and no fault (fitWidths is for those).
 * A text that wraps at one size and not at the other is held against the page, though: its own box names its words
 * and is listed first, before the boxes that are off because it is. CI's first run found one that no run in the cloud
 * box had, whose default font is Inter: the HUD's label "Sensor flips", on one line at 1920x1080 and on two at
 * 3840x2160. In DejaVu Sans it measures 63.906 px in a column of 63.891, and 127.813 in 127.781 (Hud.tsx now makes
 * that column as wide as what stands in it at the least). That the runner's font is DejaVu Sans was not read from it:
 * a run here with FONTCONFIG_FILE naming a fontconfig file that includes the system's own and makes DejaVu Sans the
 * family of `system-ui` and the first of `sans-serif` and `sans` failed the same three checks as CI's first run, with
 * the same figures. The first check now prints the font (fitFont), since which text stands at such an edge changes
 * with it.
 */
function fitDiffers(a, b, f) {
  const B = new Map(b.boxes.map((x) => [x.key, x])), A = new Set(a.boxes.map((x) => x.key))
  const tol = f + 0.5
  const bad = []
  let same = 0
  for (const x of a.boxes) {
    const y = B.get(x.key)
    if (!y) { bad.push(`${x.key.slice(-48)} is gone`); continue }
    const d = [y.l - f * x.l, y.t - f * x.t, y.w - f * x.w, y.h - f * x.h]
    // A box in tabular figures is as wide as its digits just then: its top and height are what the factor must give.
    if ((x.num ? [d[1], d[3]] : d).some((v) => Math.abs(v) > tol)) bad.push(`${x.key.slice(-48)}${x.says ? ` (“${x.says}”)` : ''} is off by ${d.map((v) => v.toFixed(1)).join(', ')} px (left, top, width, height)`)
    else same++
  }
  for (const y of b.boxes) if (!A.has(y.key)) bad.push(`${y.key.slice(-48)} is new`)
  const worded = bad.filter((x) => x.includes(' (“'))
  return { same, bad: [...worded, ...bad.filter((x) => !worded.includes(x))] }
}

/**
 * Two FIT_BOXES readings, `b` in a window whose fit is `f` times `a`'s: the named parts that stand in both, each once,
 * and which of them is not `f` times as wide in `b`, to 2 px of the smaller window and 2 more. Widths, not heights or
 * places: a paragraph may wrap a line shorter, and a wider window has more room across. A part as wide as its words
 * (FIT_WORDED) is allowed a hundredth of its width besides where the fit is no whole number: there a hairline is drawn
 * in whole pixels (a 1 px border measured 2 px at 2.666, and ten of them cross the capture line) and a line of words
 * is not exactly in proportion either. The capture line, words and bordered key caps, came out 5.2 px narrower than
 * 2.666 times its 463 px in Inter and 7.3 px narrower than 2.666 times its 493 px in DejaVu Sans (7.33 px were
 * allowed, and CI's first run failed on it: 1306 px, not 1313). A part the fit did not reach is a quarter of its
 * width off at the least; what the hundredth lets by is one length of up to some 8 px inside such a line that the fit
 * did not reach (at 3840x2160 the every-box comparison still holds the capture line's own boxes to 2.5 px).
 */
function fitWidths(a, b, f) {
  const once = (t) => new Map(t.parts.filter((x) => t.parts.filter((y) => y.name === x.name).length === 1).map((x) => [x.name, x.r - x.l]))
  const A = once(a), B = once(b), bad = [], same = []
  for (const [name, w] of A) {
    if (!B.has(name)) continue
    const worded = !Number.isInteger(f) && FIT_WORDED.includes(name) ? 0.01 * f * w : 0
    if (Math.abs(B.get(name) - f * w) > 2 * f + 2 + worded) bad.push(`${name} is ${Math.round(B.get(name))} px wide, not ${Math.round(f * w)}`)
    else same.push(name)
  }
  return { same, bad }
}

/**
 * What stands in one of two FIT_BOXES readings and not in the other, for the log of a comparison that could not be
 * made because the view kept changing: up to two lines of each and how many more there are, the first reading's as
 * `was`, the second's as `now`. A long line keeps its head (the element's place in the page, its data attributes, the
 * first of its words) and the end of its words.
 */
function fitChanged(a, b) {
  const A = new Set(a.said), B = new Set(b.said)
  const cut = (x) => (x.length > 140 ? `${x.slice(0, 92).trimEnd()} … ${x.slice(-44).trimStart()}` : x)
  const some = (list, other, word) => {
    const only = list.filter((x) => !other.has(x))
    return [...only.slice(0, 2).map((x) => `${word} ${cut(x)}`), ...(only.length > 2 ? [`${word} ${only.length - 2} more`] : [])]
  }
  return [...some(a.said, B, 'was'), ...some(b.said, A, 'now')]
}

/**
 * The named parts the first view shows in a window of 1920 by 1080 or more, and the HUD's own among them, which a
 * smaller window shows too (there Sloane's card may fold to her chip, and the first walk's card step aside for hers).
 */
const FIT_NAMED = ["the microphone's pill", 'the progress line', 'the capture line', 'the minimap', "Sloane's card", "the first walk's card"]
const FIT_HUD = FIT_NAMED.slice(0, 4)
/** Those of them that are as wide as their words, not a set width: the three lines of text (see fitWidths). */
const FIT_WORDED = FIT_NAMED.slice(0, 3)

/** Which of `names` a FIT_BOXES reading does not hold exactly once. */
function fitMissing(t, names = FIT_NAMED) {
  return names.filter((n) => t.parts.filter((x) => x.name === n).length !== 1)
}

/**
 * The font a page draws the capture line's words in, as the browser itself names it (CDP's platform fonts), or why it
 * could not be read. For the log alone: no check rests on it.
 */
async function fitFont(p) {
  try {
    await p.b.send('DOM.enable')
    await p.b.send('CSS.enable')
    const { root } = await p.b.send('DOM.getDocument', { depth: 0 })
    const { nodeId } = await p.b.send('DOM.querySelector', { nodeId: root.nodeId, selector: '[data-hint="capture"] span' })
    const { fonts } = await p.b.send('CSS.getPlatformFontsForNode', { nodeId })
    return fonts.map((f) => f.familyName).join(', ') || 'no font named'
  } catch (e) {
    return `not read (${String(e?.message ?? e).slice(0, 60)})`
  } finally {
    await p.b.send('CSS.disable').catch(() => {})
    await p.b.send('DOM.disable').catch(() => {})
  }
}

/** The named parts of a FIT_BOXES reading that do not stand wholly in its window. */
function fitOff(t) {
  return t.parts.filter((x) => x.l < -1 || x.t < -1 || x.r > t.w + 1 || x.b > t.h + 1).map((x) => `${x.name} at ${Math.round(x.l)},${Math.round(x.t)} to ${Math.round(x.r)},${Math.round(x.b)} in ${t.w}x${t.h}`)
}

/**
 * The level the city's sound must reach at the output on a street with little on it, in dB under full level: the mean
 * of SOUND_READINGS readings of the page's own meter (engine.audio.level(): what leaves the limiter), a quarter of a
 * second apart. Such a street measures -36 to -41 on a desktop, by what happens to pass, and about -33 on a phone. The
 * city nobody could hear (2026-12-23: its state read "running" for as long as anyone looked, at about 54 dB under full
 * level) fails by nine.
 */
const SOUND_FLOOR_DB = -45
const SOUND_READINGS = 12

/**
 * The sound, heard. It is turned on at the console (these scenarios load with audio=0; the Enter that turns it on is
 * the press a browser wants before it plays anything), must run, and must reach the output at SOUND_FLOOR_DB or more:
 * "running" says the audio clock runs, not that there is anything to hear. `small` is whether this page should take
 * its output for a small speaker (a phone's: audio.ts LEVEL.small). The sound is turned off again after.
 */
async function soundHeard(p, name, small, kind) {
  const had = await p.eval(`document.activeElement?.getAttribute('aria-label') === 'Ring-0 command line'`)
  const open = had || await p.openConsole()
  const on = open ? await p.command('audio on', /audio: \w+/) : null
  const running = await p.waitFor(`window.__SIM__.engine.audio.status().state === 'running'`, 30_000).then(() => true, () => false)
  check(running, `${name}: turned on at the console, the sound runs`, open ? lastLine(on) : 'the console did not open')
  const readings = []
  if (running) {
    // The city comes up softly: it is all there within two seconds.
    await new Promise((r) => setTimeout(r, 2500))
    for (let i = 0; i < SOUND_READINGS; i++) {
      await new Promise((r) => setTimeout(r, 250))
      readings.push(await p.eval(`(() => { const l = window.__SIM__.engine.audio.level(); return l && Number.isFinite(l.rms) && Number.isFinite(l.peak) ? [l.rms, l.peak] : null })()`))
    }
  }
  const heard = readings.filter(Boolean)
  const mean = heard.length ? 10 * Math.log10(heard.reduce((sum, [rms]) => sum + 10 ** (rms / 10), 0) / heard.length) : -Infinity
  const peak = heard.length ? Math.max(...heard.map(([, pk]) => pk)) : -Infinity
  const line = running ? lastLine(await p.command('audio', /audio: \w+/)) : ''
  check(heard.length === SOUND_READINGS && mean >= SOUND_FLOOR_DB && peak <= 0,
    `${name}: what reaches the output can be heard (a mean of ${SOUND_FLOOR_DB} dB under full level or more over ${SOUND_READINGS} readings of the page's meter, and no reading over full level)`,
    heard.length ? `mean ${mean.toFixed(1)} dB, peak ${peak.toFixed(1)} dB, ${heard.length} of ${SOUND_READINGS} readings; ${line}` : running ? 'the page gave no reading: engine.audio.level() is null' : 'not running')
  check(/ · output -?\d+ dB \(peak -?\d+\)/.test(line), `${name}: the console's audio line says what reaches the output`, line)
  const voiced = await p.eval('window.__SIM__.engine.audio.small')
  check(voiced === small, `${name}: the output is taken for ${small ? 'a small speaker (a phone\'s: its lows cut, its level lifted)' : 'a full one (no cut, no lift)'}`, `small ${voiced}`)
  // The kind of output asked of the browser (speakers.ts outputKind): the steady one on Android, the fast one elsewhere.
  const asked = await p.eval('window.__SIM__.engine.audio.probe().kind')
  check(asked === kind, `${name}: the sound asks the browser for the ${kind === 'steady' ? 'steady kind of output (Android\'s: the one a video\'s sound takes)' : 'fast kind of output'}`, `kind ${asked}`)
  if (open) await p.command('audio off', /audio: \w+/)
  if (open && !had) await p.tap('Escape', 'Escape', 27)
}

/** The sound check's six steps in the order the card takes them (soundCheck.ts STEPS). */
const SOUND_STEPS = ['element', 'quick', 'steady', 'city', 'freshQuiet', 'cityQuiet']
/**
 * What the check presses after each beep: "nothing" to the fast output, the steady output and the city, the one
 * pattern after which the card takes the two steps with the microphone released (soundCheck.ts stepsFor); then heard.
 */
const SOUND_ANSWERS = { element: 'heard', quick: 'silent', steady: 'silent', city: 'silent', freshQuiet: 'heard', cityQuiet: 'heard' }
/** The least the city's own beep reads on the page's meter while it sounds, dB under full level. */
const SOUND_BEEP_DB = -30

/**
 * The sound check (SoundCheckCard.tsx, `?soundcheck`) run through as its owner would on an Android phone whose
 * microphone is open: the card opens over the running city, every beep starts from a real press and plays (a media
 * player, a fast output, a steady output, the city's mixer, then a fresh output and the city again with the
 * microphone released), the city's beep reads on the page's own meter, the answers pressed give the verdict they
 * should (the microphone's), the report says the city's output is the steady kind and the microphone's track has no
 * echo canceller, and closing the card opens the microphone again. Then the HUD's Sound check chip brings the card back
 * as it was closed, its report now with the gaps the browser counted in the city's sound since it began.
 * What it is not: heard. Every answer here is pressed by the check, not by an ear.
 */
async function soundChecked(p, name) {
  // The microphone's state as the screen reader's line tells it (Hud.tsx micTold), in the page on every layout.
  const phase = `((document.querySelector('[data-mic-told]')?.textContent ?? '').replace(/,.*$/, '') || 'not told')`
  const micOpen = `(${phase} === 'Microphone listening')`
  // The pass over every control before this one leaves the microphone as its last press left it: V opens it if not.
  if (await p.eval(phase) !== 'Microphone listening') await p.tap('KeyV', 'v', 86)
  const hadMic = await p.waitFor(micOpen, 20_000).then(() => true, () => false)
  await p.eval(`(window.__SIM__.engine.setAudio('on'), window.__SIM__.soundCheck(), true)`)
  const up = await p.waitFor(`document.querySelector('[data-sound-check]') !== null && document.querySelector('[data-sound-report]')?.textContent.includes('microphone:')`, 20_000).then(() => true, () => false)
  check(up && hadMic, `${name}: the sound check's card opens over the city, with the microphone open`, `card ${up}, microphone ${await p.eval(phase)}`)
  if (!up) return
  const early = await p.eval(`document.querySelector('[data-sound-report]').textContent`)
  check(/^microphone: (listening|speech)[^\n]* asked for the echo canceller no$/m.test(early) && /^microphone track: live · echo canceller off · /m.test(early),
    `${name}: the report says the Android microphone was asked for without the echo canceller, and that its track has none`, (early.match(/^microphone[^\n]*$/gm) ?? []).join(' | '))
  const went = []
  for (let i = 0; i < SOUND_STEPS.length + 2; i++) {
    const id = await p.eval(`document.querySelector('[data-sound-step]')?.getAttribute('data-sound-step') ?? null`)
    if (id === null) break
    if (!await clickOn(p, '[data-sound="play"]', 15_000)) { went.push(`${id}: no button to press`); break }
    const asked = await p.waitFor(`document.querySelector('[data-sound="heard"], [data-sound="next"]') !== null`, 30_000).then(() => true, () => false)
    if (!asked) { went.push(`${id}: never asked`); break }
    const played = await p.eval(`document.querySelector('[data-sound="heard"]') !== null`)
    went.push(`${id}: ${played ? 'played' : 'could not play'}`)
    if (!await clickOn(p, played ? `[data-sound="${SOUND_ANSWERS[id] ?? 'heard'}"]` : '[data-sound="next"]', 15_000)) break
    await p.waitFor(`document.querySelector('[data-sound-step]')?.getAttribute('data-sound-step') !== ${JSON.stringify(id)}`, 10_000).catch(() => {})
  }
  check(went.join(', ') === SOUND_STEPS.map((id) => `${id}: played`).join(', '), `${name}: all six beeps start from a press and play (a media player, a fast output, a steady output, the city's mixer, then a fresh output and the city with the microphone released)`, went.join(', '))
  const done = await p.waitFor(`document.querySelector('[data-sound-verdict]') !== null && /^6 cityQuiet: heard/m.test(document.querySelector('[data-sound-report]').textContent)`, 10_000).then(() => true, () => false)
  const verdict = await p.eval(`document.querySelector('[data-sound-verdict]')?.getAttribute('data-sound-verdict') ?? null`)
  const report = await p.eval(`document.querySelector('[data-sound-report]')?.textContent ?? ''`)
  check(done && verdict === 'microphone' && report.startsWith('Sound check: microphone\n'), `${name}: nothing heard until the microphone is released, then heard, gives the verdict that the open microphone silences the city`, `verdict ${verdict}`)
  const beeps = [...report.matchAll(/^[46] city(?:Quiet)?: (?:silent|heard) · mixer running · level in the beep (-?\d+) dB \(peak (-?\d+)\) · clock moved (\d+\.\d) s$/gm)]
  check(beeps.length === 2 && beeps.every((b) => Number(b[1]) >= SOUND_BEEP_DB && Number(b[2]) <= 0 && Number(b[3]) >= 0.5),
    `${name}: the city's own beep reads on the page's meter while it sounds, both times (${SOUND_BEEP_DB} dB under full level or more, the output's clock moving)`, (report.match(/^[46] city[^\n]*$/gm) ?? ['no line']).join(' | '))
  const fresh = [...report.matchAll(/^[235] (?:quick|steady|freshQuiet): (?:silent|heard) · output running at \d+ Hz · clock moved (\d+\.\d) s/gm)]
  check(/^1 element: heard · media player moved \d+\.\d s$/m.test(report) && fresh.length === 3 && fresh.every((f) => Number(f[1]) >= 0.5),
    `${name}: the report says what each other route saw (the media player moved; the fast, the steady and the fresh output each ran and its clock moved)`, (report.match(/^[1235] [a-zA-Z]+: [^\n]*$/gm) ?? []).join(' | '))
  check(/^city output asked for: steady \(this system's default\)$/m.test(report) && /^city output: steady · \d+ Hz · /m.test(report),
    `${name}: the report says the city asked for the steady kind of output, Android's default, and plays on it`, (report.match(/^city output[^\n]*$/gm) ?? []).join(' | '))
  check(/^microphone: muted /m.test(report) && /^build \S+/m.test(report) && /^city sound: running · on yes · volume \d+$/m.test(report) && /^speech: /m.test(report),
    `${name}: the card released the microphone for the last two beeps, and the report carries the build, the city's sound and who reads speech`, (report.match(/^(microphone|build|city sound|speech)[^\n]*$/gm) ?? []).join(' | '))
  await p.shot('controls-soundcheck')
  await clickOn(p, '[data-sound="close"]', 10_000)
  const back = await p.waitFor(`document.querySelector('[data-sound-check]') === null && ${micOpen}`, 20_000).then(() => true, () => false)
  check(back, `${name}: closing the card opens the microphone it released again`, await p.eval(phase))
  const chip = await p.waitFor(`(() => { const r = document.querySelector('[data-hint="soundcheck"]')?.getBoundingClientRect(); return r && { h: Math.round(r.height), on: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight } })()`, 20_000).catch(() => null)
  const pressed = chip !== null && await clickOn(p, '[data-hint="soundcheck"]', 15_000) !== null
  const again = pressed && await p.waitFor(`document.querySelector('[data-sound-verdict="microphone"]') !== null && document.querySelector('[data-sound-check] details').open && /^city gaps: /m.test(document.querySelector('[data-sound-report]').textContent)`, 20_000).then(() => true, () => false)
  const later = await p.eval(`document.querySelector('[data-sound-report]')?.textContent ?? ''`)
  check(again && chip.on && chip.h >= 48 && /^6 cityQuiet: heard/m.test(later), `${name}: a finger-sized Sound check chip on the HUD opens the card again where it was closed, its answers and its report kept`, `chip ${JSON.stringify(chip)}, pressed ${pressed}, card ${again}`)
  const gaps = (later.match(/^city gaps: [^\n]*$/m) ?? ['no line'])[0]
  const said = await p.eval(`document.querySelector('[data-sound-gaps]')?.textContent ?? ''`)
  const counts = await p.eval(`'playbackStats' in AudioContext.prototype`)
  const since = (later.match(/^city gaps since the card was closed: [^\n]*$/m) ?? ['no line'])[0]
  const count = String.raw`: (none|\d+, \d+\.\d+ s of silence) in \d+ s played$`
  check(counts ? new RegExp(`^city gaps${count}`).test(gaps) && new RegExp(`^city gaps since the card was closed${count}`).test(since) && /^The city's sound has (not )?broken off /.test(said) : gaps === 'city gaps: this browser does not count them' && said === '',
    `${name}: the report counts the gaps in the city's sound since it began and since the card was closed, and the card says them in words (a browser that keeps no count is said to keep none)`, `${gaps} | ${since} | ${said}`)
  check(/^page visible[^\n]* · \d+ frames a second, \S/m.test(later), `${name}: the report says how many frames a second the city draws, and at which quality`, (later.match(/^page [^\n]*$/m) ?? ['no line'])[0])
  await clickOn(p, '[data-sound="close"]', 10_000)
  await p.eval(`(window.__SIM__.engine.setAudio('off'), true)`)
}

const SCENARIOS = {
  async desktop(chrome, origin) {
    const p = await open(chrome)
    try {
      await p.goto(`${origin}/?${LIGHT}`)
      await p.booted()
      let s = await p.snap()
      check(/swiftshader|google/i.test(s.gpu), 'desktop: the city boots on the software WebGPU adapter', s.gpu)
      check(s.device === 'keyboard+mouse' && !s.touch, 'desktop: the input supplier is the keyboard and mouse', `${s.device} touch=${s.touch}`)
      const f0 = s.crowdFrames
      const advanced = await p.waitFor(`window.__SIM__.snapshot().process.crowdFrames > ${f0 + 2}`, 60_000).then(() => true, () => false)
      check(advanced, 'desktop: the crowd simulation advances', `${f0} -> ${(await p.snap()).crowdFrames}`)
      const cards = await p.eval(`document.querySelectorAll('[data-failure]').length + (window.__bootDone === true ? 0 : 100)`)
      check(cards === 0, 'desktop: a city that started has no recovery card, and the boot watchdog stood down', `cards+watchdog=${cards}`)
      // The physics worker reports how many rooms its crowd was handed (SimMeta.rooms).
      const rooms = await p.eval('window.__SIM__.engine.sim.meta.rooms')
      check(rooms === 16, 'desktop: the city\'s sixteen indoor workplaces reached the crowd', `${rooms} rooms`)
      // Not a Peak candidate (a software adapter): every such device boots as it did before Peak.
      const nc = await p.eval(PEAK_STATE)
      check(nc.max === 4 && nc.timestamps === false && nc.peak === null, 'desktop: a device that is not a Peak candidate keeps the range Minimal..Ultra, no GPU timestamps and no Peak rule', `range ${nc.min}..${nc.max}, timestamps ${nc.timestamps}, peak ${JSON.stringify(nc.peak)}`)
      // Nor a multisampling candidate: one sample everywhere, as before (FXAA alone).
      const aa = await p.eval(AA_STATE)
      check(aa.scene === 0 && aa.renderer === 0 && aa.pipelines && aa.pipelines.render > 0 && aa.pipelines.msaa4 === 0, 'desktop: a device that is not a multisampling candidate draws one sample a pixel everywhere', aaLine(aa))
      // A desktop builds the ambient occlusion (governor.ts aoCandidate): its two pipelines compiled by the boot's one
      // validated draw, then its passes skipped on every tier below Ultra (this one starts on Minimal).
      await p.frames(3)
      const skipped = await p.eval(AA_STATE)
      check(aa.ao !== null && aa.ao.on === false && aa.ao.strength === 0 && aa.pipelines.ao === 2 && aa.pipelines.aoDraws >= 3 && skipped.pipelines.aoDraws === aa.pipelines.aoDraws && skipped.pipelines.ao === 2,
        'desktop: the ambient occlusion is built and compiled at boot (two pipelines, drawn once), then skipped below Ultra', `${aaLine(aa)} → ${skipped.pipelines.aoDraws} draws after 3 frames`)
      // The hardware class: a software adapter in a desktop browser is a desktop (never a workstation: no Peak
      // candidate), and the snapshot's quality carries the class the console names.
      const hw = await p.eval(`(() => { const s = window.__SIM__.snapshot(); return { hardware: s.quality.hardware, p99: s.output.p99Ms, lanes: window.__SIM__.engine.sim.meta.agents } })()`)
      check(hw.hardware === 'desktop' && Number.isFinite(hw.p99) && hw.lanes === 512, 'desktop: the hardware class is desktop, the snapshot carries p99 and the lanes are the page\'s ?crowd', JSON.stringify(hw))
      // The brain readout (09_Cognition/brainReadout.ts), read as the first walk reads it, twenty times over, before
      // anyone spoke to Sloane: auto has found nothing yet, and reading it asked nothing of anyone: no request at all,
      // to this page's own origin (its manifest, its model) or to a server on this machine.
      const brainWatch = await watchTargets(p.b)
      const reads = await p.eval(`(() => { const all = []; for (let i = 0; i < 20; i++) all.push(window.__SIM__.brain()); return { same: all.every((b) => b === all[0]), b: all[0] } })()`)
      await new Promise((r) => setTimeout(r, 500))
      const asked = brainWatch.requests.filter((r) => !/^(blob|data):/.test(r.url))
      check(reads.same && reads.b.provider === 'auto' && reads.b.settled === false && reads.b.brain === null && /^Sloane has found no model yet: the next answer looks on this machine/.test(reads.b.where) && asked.length === 0,
        'desktop: the brain readout, read twenty times, says auto has found no model yet and makes no request at all',
        `${asked.length ? `asked ${asked.slice(0, 3).map((r) => r.url.slice(0, 60)).join(', ')}; ` : ''}${brainWatch.requests.length} requests in all; ${JSON.stringify(reads.b).slice(0, 300)}`)

      // Sloane's name question shows once the veil has finished fading, and its field takes the keyboard (Concierge.tsx).
      // booted() returns as the fade starts, and a click on the canvas leaves a focused field focused: on a runner slow
      // enough that the field came up after the click below, every key from G on was typed into it (G, M, the tilde and
      // E all failing together, the nix smoke of PRs #71 and #89). So wait for the question, then skip it with Esc as a
      // person who wants to walk would.
      if (await p.waitFor(`!document.querySelector('.boot-veil') && document.activeElement?.getAttribute('aria-label') === 'Your name'`, 30_000).then(() => true, () => false)) {
        await p.tap('Escape', 'Escape', 27)
      }

      // Walk: W held (layout-independent code), the avatar moves.
      await p.mouse('mousePressed', 480, 270, 1)
      await p.mouse('mouseReleased', 480, 270)
      const w0 = await p.snap()
      await p.key('keyDown', 'KeyW', 'w', 87)
      await p.frames(8)
      await p.key('keyUp', 'KeyW', 'w', 87)
      await p.frames(2)
      const w1 = await p.snap()
      check(dist(w0, w1) > 0.5, 'desktop: W walks the avatar', `${dist(w0, w1).toFixed(2)} m`)

      // Look: a drag with the button held turns the head, begun on bare city with the mouse free (dragLook says why:
      // a press at a fixed place could land on Sloane's card, and under a captured mouse it would be no drag at all).
      const l0 = await p.snap()
      const dragged = await dragLook(p, 4)
      await p.frames(2)
      const l1 = await p.snap()
      check(dragged && Math.abs(turn(l0.yaw, l1.yaw)) > 0.05, 'desktop: dragging the mouse turns the head', `yaw ${turn(l0.yaw, l1.yaw).toFixed(3)} rad, pitch ${(l1.pitch - l0.pitch).toFixed(3)}${dragged ? '' : ', but the mouse was not free or no bare city showed'}`)

      // Gamepad: left stick forward walks, right stick turns.
      await p.eval('window.__smokePad.connect()')
      await p.frames(2)
      const g0 = await p.snap()
      await p.eval('window.__smokePad.set([0, -1, 0.9, 0])')
      await p.frames(8)
      await p.eval('window.__smokePad.set([0, 0, 0, 0])')
      await p.frames(2)
      const g1 = await p.snap()
      check(dist(g0, g1) > 0.5, 'desktop: a gamepad\'s left stick walks the avatar', `${dist(g0, g1).toFixed(2)} m, device ${g1.device}`)
      check(Math.abs(turn(g0.yaw, g1.yaw)) > 0.05, 'desktop: a gamepad\'s right stick turns the head', `${turn(g0.yaw, g1.yaw).toFixed(3)} rad`)

      // Ghost view and rain mode from their keys.
      await p.tap('KeyG', 'g', 71)
      await p.frames(2)
      check((await p.snap()).ghost === true, 'desktop: G turns ghost view on')
      await p.tap('KeyG', 'g', 71)
      await p.tap('KeyM', 'm', 77)
      await p.frames(2)
      const m = await p.snap()
      check(m.ghost === false && m.matrix === true, 'desktop: G turns it off again and M turns rain mode on', `ghost ${m.ghost} rain ${m.matrix}`)
      await p.tap('KeyM', 'm', 77)

      // The console: tilde opens it, a command answers, and typing in it never moves the avatar.
      await p.tap('Backquote', '`', 192)
      await p.waitFor(`!!document.querySelector('[aria-label$="Ring-0 terminal"][data-open]')`, 10_000).then(() => true, () => false)
        .then((ok) => check(ok, 'desktop: the tilde key opens the Ring-0 console'))
      const t0 = await p.snap()
      await p.type('version')
      await p.tap('Enter', 'Enter', 13)
      const answered = await p.waitFor(`/\\d+\\.\\d+\\.\\d+/.test(document.querySelector('[role="log"][aria-label="Ring-0 output"]')?.textContent ?? '')`, 15_000).then(() => true, () => false)
      check(answered, 'desktop: the console answers `version`')
      await p.key('keyDown', 'KeyW', 'w', 87)
      await p.frames(4)
      await p.key('keyUp', 'KeyW', 'w', 87)
      const t1 = await p.snap()
      check(dist(t0, t1) < 0.05, 'desktop: typing W in the console does not walk the avatar', `${dist(t0, t1).toFixed(3)} m`)
      // The key that opened it: Shift makes it ~ (the shell's home), which is typed; alone after text it types a `; alone
      // on the emptied line it closes the console; and ~ held down opens it again with nothing typed by the key's repeats.
      // (The W above typed a w on the line.)
      const line = `document.querySelector('[aria-label="Ring-0 command line"]')?.value`
      const shown = `!!document.querySelector('[aria-label$="Ring-0 terminal"][data-open]')`
      const start = String(await p.eval(line) ?? '')
      await p.b.send('Input.dispatchKeyEvent', { type: 'keyDown', code: 'Backquote', key: '~', text: '~', modifiers: 8, windowsVirtualKeyCode: 192, nativeVirtualKeyCode: 192 })
      await p.b.send('Input.dispatchKeyEvent', { type: 'keyUp', code: 'Backquote', key: '~', modifiers: 8, windowsVirtualKeyCode: 192, nativeVirtualKeyCode: 192 })
      await p.tap('Backquote', '`', 192)
      const typed = await p.waitFor(`${line} === ${JSON.stringify(`${start}~\``)} && ${shown}`, 10_000).then(() => true, () => false)
      check(typed, 'desktop: Shift+` types ~ in the console, and ` after text types itself; neither closes it', `line ${JSON.stringify(await p.eval(line))} after ${JSON.stringify(start)}, open ${await p.eval(shown)}`)
      for (let i = start.length + 2; i > 0; i--) await p.b.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', code: 'Backspace', key: 'Backspace', windowsVirtualKeyCode: 8, nativeVirtualKeyCode: 8 }).then(() => p.key('keyUp', 'Backspace', 'Backspace', 8))
      const emptied = await p.waitFor(`${line} === ''`, 10_000).then(() => true, () => false)
      await p.tap('Backquote', '`', 192)
      const shut = await p.waitFor(`!${shown}`, 10_000).then(() => true, () => false)
      const tilde = { code: 'Backquote', key: '~', text: '~', modifiers: 8, windowsVirtualKeyCode: 192, nativeVirtualKeyCode: 192 }
      await p.b.send('Input.dispatchKeyEvent', { type: 'keyDown', ...tilde })
      await p.waitFor(shown, 10_000).catch(() => {})
      await p.frames(2)
      for (let i = 0; i < 3; i++) await p.b.send('Input.dispatchKeyEvent', { type: 'keyDown', autoRepeat: true, ...tilde })
      await p.b.send('Input.dispatchKeyEvent', { type: 'keyUp', ...tilde, text: undefined })
      await p.frames(2)
      const back = await p.waitFor(`${shown} && ${line} === ''`, 10_000).then(() => true, () => false)
      check(emptied && shut && back, 'desktop: ` alone on an empty line closes the console, and ~ held down opens it again with nothing typed', `emptied ${emptied}, closed ${shut}, opened with ${JSON.stringify(await p.eval(line))}: ${back}`)
      await p.tap('Escape', 'Escape', 27)

      // Talking to the person near you (talk.ts, TalkLayer.tsx), the reply the script's: the scripted provider is chosen
      // at the console first, as the actions scenario chooses it. A stand-in partner is offered (window.__SIM__.talk,
      // talk.ts preview: no scan and no link, the replies real), the HUD shows its Talk chip, and the real T key, pressed
      // while a button holds the focus (the microphone pill, as a click leaves it in most browsers), opens the
      // conversation and its field takes the keyboard; T held on (its repeats) types nothing there; the panel stands
      // clear of Sloane's chip (or her chip is tucked away while it stands); "hi" typed and sent with Enter gets a reply
      // in the transcript, the field lets go, and Esc then closes the conversation; T opens it again and Done closes it.
      // Every step waits on the page's state.
      // Every error event the page hears through the conversation's steps is counted at their end (WINDOW_ERRORS).
      const talkMark = await p.windowErrorMark()
      check(await p.openConsole(), 'desktop: the console opens again')
      await p.command('operator unlock', /unlocked/)
      const scripted = await p.command('ask provider scripted', /provider\s+scripted/)
      await p.tap('Escape', 'Escape', 27)
      await p.waitFor(`!document.querySelector('[aria-label$="Ring-0 terminal"][data-open]')`, 10_000).catch(() => {})
      await p.eval(`window.__SIM__.talk('near')`)
      const offered = await p.waitFor(TALK_CHIP, 15_000).catch(() => null)
      check(!!scripted && !!offered && offered.name.startsWith(`Talk to ${offered.label}`) && offered.label !== '',
        'desktop: someone to talk to shows the HUD\'s Talk chip, named for them (the scripted provider chosen)', `${offered ? offered.name : 'no chip'}; ${lastLine(scripted)}`)
      const heldBy = await p.eval(`(() => { const b = document.querySelector('[data-hint="voice"]'); if (b) b.focus(); const a = document.activeElement; return a ? a.tagName + (a.getAttribute('data-hint') ? '[' + a.getAttribute('data-hint') + ']' : '') : 'nothing' })()`)
      await p.tap('KeyT', 't', 84)
      const opened = await p.waitFor(`!!document.querySelector('[data-talk="panel"]')`, 15_000).then(() => true, () => false)
      const typing = opened && await p.waitFor(`document.activeElement === document.querySelector(${JSON.stringify(TALK_FIELD)})`, 5_000).then(() => true, () => false)
      check(opened && typing, 'desktop: T opens the conversation and its field takes the keyboard, even from a focused button', `panel ${opened}, field focused ${typing}, the focus on ${heldBy} before T`)
      if (opened) {
        // A field that did not take the keyboard by itself is clicked into, as a person would, so the rest still runs.
        if (!typing) await clickOn(p, TALK_FIELD, 5_000)
        // T held past the system's repeat delay: its repeats arrive in the field, and type nothing there.
        for (let i = 0; i < 3; i++) await p.b.send('Input.dispatchKeyEvent', { type: 'keyDown', code: 'KeyT', key: 't', text: 't', windowsVirtualKeyCode: 84, nativeVirtualKeyCode: 84, autoRepeat: true })
        await p.b.send('Input.dispatchKeyEvent', { type: 'keyUp', code: 'KeyT', key: 't', windowsVirtualKeyCode: 84, nativeVirtualKeyCode: 84 })
        const repeated = await p.eval(`document.querySelector(${JSON.stringify(TALK_FIELD)})?.value ?? null`)
        check(repeated === '', 'desktop: the repeats of the T held as the conversation opened type nothing into its field', JSON.stringify(repeated))
        // Sloane's chip stays where a tap reaches it: the panel stands clear of it, or it is tucked away while it stands.
        await p.waitFor(`(() => { const e = document.querySelector('[data-talk="panel"]'); return !!e && e.getAnimations().length === 0 })()`, 5_000).catch(() => {})
        const beside = await p.eval(`(() => { const box = (e) => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom } }
          const panel = document.querySelector('[data-talk="panel"]'), pill = document.querySelector('[data-concierge-pill]')
          return { panel: panel && box(panel), pill: pill && box(pill), hidden: !!pill && getComputedStyle(pill).visibility === 'hidden', w: innerWidth, h: innerHeight } })()`)
        const over = !!beside.panel && !!beside.pill && !beside.hidden && beside.panel.l < beside.pill.r - 1 && beside.pill.l < beside.panel.r - 1 && beside.panel.t < beside.pill.b - 1 && beside.pill.t < beside.panel.b - 1
        check(!!beside.panel && !over, `desktop: at ${beside.w}x${beside.h} the conversation's panel stands clear of Sloane's chip`, JSON.stringify(beside))
        await p.type('hi')
        const sent = Date.now()
        await p.b.send('Input.dispatchKeyEvent', { type: 'keyDown', code: 'Enter', key: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13, text: '\r' })
        await p.b.send('Input.dispatchKeyEvent', { type: 'keyUp', code: 'Enter', key: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 })
        // The script answers after a beat of 350 to 750 ms (talk.ts BEAT_MIN_MS, BEAT_SPAN_MS); a software GPU's slow
        // frames can hold the page's own render back, so the reply is waited for, and how long it took is recorded.
        const reply = await p.waitFor(`(() => { const l = ${TALK_LINES}, i = l.findIndex((x) => x.who === 'you' && x.text === 'hi')
          return (i >= 0 && l.slice(i + 1).find((x) => x.who === 'them' && x.text.trim() !== '')) || null })()`, 15_000).catch(() => null)
        const waited = Date.now() - sent
        check(!!reply, 'desktop: "hi" typed into the conversation and sent with Enter gets a reply in the transcript',
          reply ? `"${reply.text.slice(0, 120)}" within ${waited} ms` : JSON.stringify(await p.eval(TALK_LINES)).slice(0, 300))
        // After a sent line the field lets go of the keyboard (W A S D walk again); Esc, as Done's keycap says, still ends.
        const letGo = await p.eval(`document.activeElement !== document.querySelector(${JSON.stringify(TALK_FIELD)})`)
        await p.tap('Escape', 'Escape', 27)
        const escaped = await p.waitFor(`!document.querySelector('[data-talk="panel"]')`, 10_000).then(() => true, () => false)
        check(letGo && escaped, 'desktop: after a line sent with Enter the field lets go, and Esc closes the conversation', `field let go ${letGo}, closed ${escaped}`)
        // Opened again with T, for Done: a conversation's end lets the stand-in go, so it is offered again first.
        if (escaped) {
          await p.eval(`window.__SIM__.talk('near')`)
          await p.waitFor(TALK_CHIP, 10_000).catch(() => null)
          await p.tap('KeyT', 't', 84)
          await p.waitFor(`!!document.querySelector('[data-talk="panel"]')`, 15_000).catch(() => {})
        }
        const done = await clickOn(p, '[data-talk="done"]', 10_000)
        // Someone really near may be offered once the stand-in is let go: only the stand-in's chip must go.
        const closed = !!done && await p.waitFor(`!document.querySelector('[data-talk="panel"]') && !(${TALK_CHIP}?.label === ${JSON.stringify(offered?.label ?? '')})`, 10_000).then(() => true, () => false)
        check(closed, 'desktop: Done closes the conversation, and the chip of the person talked with goes', done ? '' : 'no Done button to click')
      }
      await p.eval(`window.__SIM__.talk(null)`)

      // An agent's nature (08_Swarm/nature.ts, NatureEditor.tsx). At the console a new agent is printed with the nature
      // their name gives, and words change it. On the wardrobe card's tab for them the dials then show it as the
      // player's own; a leaning, a mind, a drive, which centre leads, the year and its keeping each change what the
      // card says they read as; "As their name gives" hands the name's own back; and the console agrees at the end.
      {
        const consoleShut = () => p.waitFor(`!document.querySelector('[aria-label$="Ring-0 terminal"][data-open]')`, 10_000).then(() => true, () => false)
        const reads = () => p.eval(`(() => { const n = document.querySelector('[data-nature]'); if (!n) return null; const q = (s) => n.querySelector(s)?.textContent ?? ''
          return { own: n.getAttribute('data-nature'), line: q('[data-nature-line]'), mind: q('[data-nature-mind-line]'), drives: q('[data-nature-drives-line]'), year: q('[data-nature-year-line]'), says: q('[data-nature-says]'),
            open: n.querySelector('[data-action="nature-dials"]')?.getAttribute('aria-expanded'), on: [...n.querySelectorAll('[role="radio"][aria-checked="true"]')].length, all: n.querySelectorAll('button').length } })()`)
        /** Presses the dial `q` matches (brought into the card's view first) and waits until the card reads as `test` says. */
        const press = async (q, test) => {
          await p.eval(`document.querySelector(${JSON.stringify(q)})?.scrollIntoView({ block: 'center' })`)
          const hit = await clickOn(p, q, 10_000)
          return !!hit && await p.waitFor(`(() => { const n = document.querySelector('[data-nature]'); if (!n) return false; const q = (s) => n.querySelector(s)?.textContent ?? ''
            const r = { own: n.getAttribute('data-nature'), line: q('[data-nature-line]'), mind: q('[data-nature-mind-line]'), drives: q('[data-nature-drives-line]'), year: q('[data-nature-year-line]') }; return (${test})(r) })()`, 10_000).then(() => true, () => false)
        }
        check(await p.openConsole(), 'desktop: the console opens for an agent of your own')
        const added = await p.command('agent new Mira', /the nature their name gives/)
        const worded = await p.command('agent Mira nature very outgoing, a bit frank, year fire horse', /year\s+Fire Horse/)
        check(/^\s*nature\s+\S/m.test(added ?? '') && /^\s*mind\s+(?:outward|inward) · /m.test(added ?? '') && /^\s*drives\s+\d · \d · \d: to /m.test(added ?? '')
          && /^\s*nature\s+very outgoing, .*a bit frank/m.test(worded ?? '') && !/their name gives/.test(worded ?? ''),
          'desktop: a new agent is printed with the nature their name gives, and words at the console change it (very outgoing, a bit frank, a Fire Horse year)',
          `${lastLine(added)} | ${(worded ?? 'nothing printed in time').split('\n').map((l) => l.trim()).filter((l) => /^(?:nature|mind|drives|year)\s/.test(l)).join(' | ').slice(0, 300)}`)
        await p.tap('Escape', 'Escape', 27)
        await consoleShut()
        const opened = !!(await clickOn(p, '[data-concierge="chip-look"]', 10_000)) && await p.waitFor(`!!document.querySelector('[data-customizer]')`, 10_000).then(() => true, () => false)
        const tabbed = opened && !!(await clickOn(p, '[data-agent-tab="Mira"]', 10_000)) && await p.waitFor(`!!document.querySelector('[data-agent="Mira"] [data-nature]')`, 10_000).then(() => true, () => false)
        const first = tabbed ? await reads() : null
        check(!!first && first.own === 'own' && first.line.startsWith('Very outgoing') && first.year.startsWith('Fire Horse') && first.says.length > 20 && first.open === 'false' && first.all === 2,
          "desktop: the wardrobe card's tab for the agent reads out the nature set at the console as their own, the dials folded away", JSON.stringify(first ?? { opened, tabbed }).slice(0, 400))
        if (first) {
          const unfolded = !!(await clickOn(p, '[data-action="nature-dials"]', 10_000)) && await p.waitFor(`!!document.querySelector('[data-nature-keeps]')`, 10_000).then(() => true, () => false)
          const dials = await reads()
          check(unfolded && dials?.open === 'true' && dials.on === 5 + 3 + 3 + 1 + 2 + 1 && dials.all === 2 + 30 + 8 + 9 + 3 + 17 + 3, 'desktop: "Set it yourself" opens the dials, one stop chosen in every group',
            `${dials?.on} chosen of ${(dials?.all ?? 2) - 2}`)
          const steps = [
            ['a leaning', '[data-nature-dial="warmth"] [data-nature-level="3"]', `(r) => /very warm/i.test(r.line)`],
            // The mind reads "Outward · feeling first, sensation second" by now, so each of these four presses changes it.
            ['the faculty that leads', '[data-nature-first="sensation"]', `(r) => r.mind === 'Outward · sensation first, feeling second'`],
            ['the faculty that helps', '[data-nature-second="thinking"]', `(r) => r.mind === 'Outward · sensation first, thinking second'`],
            ['another faculty first', '[data-nature-first="intuition"]', `(r) => r.mind === 'Outward · intuition first, thinking second'`],
            ['the mind inward', '[data-nature-turn="inward"]', `(r) => r.mind === 'Inward · intuition first, thinking second'`],
            ['a drive', '[data-nature-drive="9"]', `(r) => /to keep the peace/i.test(r.drives)`],
            ['the centre that leads', '[data-nature-lead="gut"]', `(r) => r.drives.startsWith('To keep the peace')`],
            ['the animal', '[data-nature-animal="Dragon"]', `(r) => r.year.startsWith('Fire Dragon')`],
            ['the phase', '[data-nature-phase="Water"]', `(r) => r.year.startsWith('Water Dragon')`],
            ['the keeping', '[data-nature-keeps="2"]', `(r) => /keeps the count keenly/.test(r.year)`],
          ]
          const missed = []
          for (const [what, q, test] of steps) if (!(await press(q, test))) missed.push(what)
          const set = await reads()
          await p.eval(`document.querySelector('[data-nature]')?.scrollIntoView({ block: 'start' })`)
          await p.shot('desktop-nature')
          check(missed.length === 0 && set?.own === 'own', 'desktop: a leaning, the turn of the mind and its two faculties, a drive, the centre that leads, the year and its keeping each change what the card says the agent reads as',
            missed.length ? `not changed: ${missed.join(', ')}; ${JSON.stringify(set).slice(0, 300)}` : `${set.line} | ${set.mind} | ${set.drives} | ${set.year}`)
          const back = await press('[data-action="nature-name"]', `(r) => r.own === 'name'`)
          const named = await reads()
          check(back && !!named && named.line !== set?.line, 'desktop: "As their name gives" hands the agent the nature of their name again', JSON.stringify(named).slice(0, 300))
        }
        // Sloane's own tab (SloaneEditor.tsx, 08_Swarm/sloaneSelf.ts): as the city wrote them at first, with one stop
        // chosen on each dial; then shorter, more formal, drier and brisker each change the sample's words at the press.
        let told = null
        if (opened) {
          const them = `(() => { const n = document.querySelector('[data-sloane]'); if (!n) return null; const got = (q, a) => [...n.querySelectorAll(q + '[aria-checked="true"]')].map((b) => b.getAttribute(a)).join('+')
            return { is: n.getAttribute('data-sloane'), asked: n.querySelector('[data-sloane-sample]')?.getAttribute('data-sloane-sample') ?? '', says: n.querySelector('[data-sloane-says]')?.textContent ?? '',
              on: [...n.querySelectorAll('[data-sloane-dial]')].map((d) => d.getAttribute('data-sloane-dial') + ' ' + [...d.querySelectorAll('[aria-checked="true"]')].map((b) => b.getAttribute('data-sloane-stop')).join('+')).join(', '),
              voice: got('[data-sloane-voice]', 'data-sloane-voice'), pronouns: got('[data-sloane-pronoun]', 'data-sloane-pronoun') } })()`
          const theirs = !!(await clickOn(p, '[data-sloane-tab]', 10_000)) && await p.waitFor(`!!(${them})`, 10_000).then(() => true, () => false)
          const own = theirs ? await p.eval(them) : null
          check(own?.is === 'written' && own.asked === 'who' && /\bSloane\b.*\bsoftware\b/.test(own.says) && own.on === 'tone own, manners everyday, humour own, length usual, first yes' && own.voice === 'velvet' && own.pronouns === 'they/them',
            'desktop: Sloane has a tab on the wardrobe card, as the city wrote them, with a sample that says they are software', JSON.stringify(own ?? { theirs }).slice(0, 400))
          if (own) {
            const missed = []
            let was = own
            /** Presses what `q` matches and waits until the tab reads as `test` says of it (`r`) and of how it stood before (`w`). */
            const turn = async (what, q, test) => {
              await p.eval(`document.querySelector(${JSON.stringify(q)})?.scrollIntoView({ block: 'center' })`)
              const now = await clickOn(p, q, 10_000) ? await p.waitFor(`(() => { const r = ${them}, w = ${JSON.stringify(was)}; return r && (${test}) && r })()`, 10_000).catch(() => null) : null
              if (now) was = now
              else missed.push(what)
            }
            await turn('short answers', '[data-sloane-dial="length"] [data-sloane-stop="short"]', `r.is === 'set' && r.says.length < w.says.length && w.says.startsWith(r.says)`)
            await turn('formal manners', '[data-sloane-dial="manners"] [data-sloane-stop="formal"]', `/’/.test(w.says) && !/[’']/.test(r.says)`)
            await turn('dry humour', '[data-sloane-dial="humour"] [data-sloane-stop="dry"]', `r.says.length > w.says.length && r.says.startsWith(w.says)`)
            await turn('a brisk tone', '[data-sloane-dial="tone"] [data-sloane-stop="brisk"]', `r.says.startsWith('Sloane, concierge. Software')`)
            told = was.says
            await turn('no tips', '[data-sloane-dial="first"] [data-sloane-stop="no"]', `/first no$/.test(r.on) && r.says === w.says`)
            await turn('another voice', '[data-sloane-voice="deep"]', `r.voice === 'deep' && r.says === w.says`)
            await turn('other pronouns', '[data-sloane-pronoun="she/her"]', `r.pronouns === 'she/her'`)
            await turn('another question', '[data-action="sloane-ask"]', `r.asked !== w.asked && r.says !== w.says`)
            await p.eval(`document.querySelector('[data-sloane-sample]')?.scrollIntoView({ block: 'start' })`)
            await p.shot('desktop-sloane')
            check(missed.length === 0, 'desktop: shorter answers, formal manners, dry humour and a brisk tone each change what the sample says at the press, and the voice, the pronouns and the next question take theirs',
              missed.length ? `not changed: ${missed.join(', ')}; ${JSON.stringify(was).slice(0, 300)}` : `${told} | ${was.on} | ${was.voice} | ${was.pronouns}`)
          }
        }
        if (opened) {
          await p.eval(`document.querySelector('[data-customizer] [data-action="done"]')?.scrollIntoView({ block: 'center' })`)
          await clickOn(p, '[data-customizer] [data-action="done"]', 10_000)
          await p.waitFor(`!document.querySelector('[data-customizer]')`, 10_000).catch(() => {})
        }
        // On Sloane's own card: the word software and the pronouns set stand beside their name, "who are you?" is
        // answered as the tab said it would be, with no model asked, a question about them is answered over one of
        // theirs that waits for the visitor's answer, and "be yourself again" puts the dials back.
        if (told) {
          const say = async (text) => {
            await p.type(text)
            await p.b.send('Input.dispatchKeyEvent', { type: 'keyDown', code: 'Enter', key: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13, text: '\r' })
            await p.b.send('Input.dispatchKeyEvent', { type: 'keyUp', code: 'Enter', key: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 })
          }
          const line = async (text, test) => {
            await say(text)
            return p.waitFor(`(() => { const t = ${SLOANE_TALK}; return t.state === 'said' && (${test})(t.line.replaceAll("'", '’')) && t.line })()`, 15_000).catch(() => null)
          }
          const openCard = async () => !!(await clickOn(p, '[data-concierge="chip"]', 20_000)) && await p.waitFor(`document.activeElement?.getAttribute('aria-label') === 'Your goal'`, 10_000).then(() => true, () => false)
          const closeCard = async () => {
            for (let i = 0; i < 3 && await p.eval(`!!document.querySelector('aside[data-concierge]')`); i++) {
              await p.tap('Escape', 'Escape', 27)
              await p.waitFor(`!document.querySelector('aside[data-concierge]')`, 5_000).catch(() => {})
            }
          }
          const field = await openCard()
          const is = field ? await p.eval(`document.querySelector('[data-concierge-is]')?.textContent ?? ''`) : ''
          const answer = field ? await line('who are you?', `(l) => l === ${JSON.stringify(told)}`) : null
          await p.shot('desktop-sloane-says')
          if (answer) await say('make it quiet')
          const asks = answer ? await p.waitFor(`document.querySelectorAll('aside[data-concierge] [data-chip="answer"]').length > 1 && document.querySelector('aside[data-concierge] p[aria-live]').textContent`, 10_000).catch(() => null) : null
          if (asks) await say('how old are you?')
          const held = asks ? await p.waitFor(`(() => { const c = document.querySelector('aside[data-concierge]'), q = c?.querySelector('[data-waiting-question]')
            return q && { question: q.textContent, line: c.querySelector('p[aria-live]').textContent, chips: c.querySelectorAll('[data-chip="answer"]').length, field: document.activeElement?.getAttribute('aria-label') ?? '' } })()`, 10_000).catch(() => null) : null
          await p.shot('desktop-sloane-waits')
          check(!!held && held.question === asks && held.line.startsWith('No age. Software, written as a grown adult.') && held.line.endsWith(asks) && held.chips > 1, 'desktop: with a question of Sloane\'s open, one about Sloane is answered over it, and it waits with its buttons', JSON.stringify({ asks, held }).slice(0, 400))
          // Escape puts the wish back in the field and once more closes the card, opened afresh for the next line.
          await closeCard()
          const back = answer && await openCard() ? await line('be yourself again', `(l) => l === 'Back to my usual self. Say "undo that" to take it back.'`) : null
          check(is === 'Software concierge · she/her' && !!answer && !!back, 'desktop: Sloane\'s card says software concierge beside their name with the pronouns set, "who are you?" is answered as the tab said, and "be yourself again" puts the dials back',
            JSON.stringify({ is, answer, back, card: await p.eval(SLOANE_TALK) }).slice(0, 400))
          await closeCard()
        }
        // The console agrees, and the agent is forgotten again so the rest of the visit has an empty roster.
        const again = await p.openConsole()
        if (told) {
          const kept = again ? await p.command('sloane self', /^\s*nature\s/m) : null
          const reset = again ? await p.command('sloane reset', /^\s*profile\s+velvet/m) : null
          check(/^\s*tone\s+own\b/m.test(kept ?? '') && /^\s*length\s+usual\b/m.test(kept ?? '') && /^\s*profile\s+deep\b/m.test(kept ?? '') && /^\s*pronouns\s+she\/her/m.test(kept ?? '') && /^\s*pronouns\s+they\/them/m.test(reset ?? ''),
            'desktop: at the console sloane self shows the dials back and the voice and pronouns kept, and sloane reset gives back Sloane as the city wrote them', `${(kept ?? 'nothing printed').split('\n').map((l) => l.trim()).filter(Boolean).slice(-8).join(' | ').slice(0, 300)}`)
        }
        const listed = again ? await p.command('agent', /their name gives/) : null
        const gone = again ? await p.command('agent forget Mira', /^\s*agent: Mira forgotten/m) : null
        const empty = again ? await p.command('agent', /no agents on the roster yet/) : null
        check(/^\s*Mira\b/m.test(listed ?? '') && !!gone && !!empty && !/Mira/.test(empty), 'desktop: the console lists the agent with their name\'s own nature again, and forgets them', `${lastLine(listed)} | ${lastLine(gone)} | ${lastLine(empty)}`)
        await p.tap('Escape', 'Escape', 27)
        await consoleShut()
      }

      // A car: the nearest one is parked, the avatar stands beside it, E enters, W drives, E leaves.
      const car = await p.eval(nearestCarParked(0))
      let drove = false
      if (car >= 0) {
        await p.waitFor(`Math.abs(window.__SIM__.engine.sim.state.poses[${car} * 28 + 8]) < 0.2`, 60_000).catch(() => {})
        for (const [ox, oz] of SIDES) {
          await p.eval(`(() => { const P = window.__SIM__.engine.sim.state.poses; window.__SIM__.teleport(P[${car} * 28] + ${ox}, P[${car} * 28 + 2] + ${oz}) })()`)
          if (await p.waitFor('window.__SIM__.snapshot().input.nearVehicle', 15_000).then(() => true, () => false)) break
        }
        await p.tap('KeyE', 'e', 69)
        drove = await p.waitFor(`window.__SIM__.snapshot().input.mode === 'vehicle'`, 20_000).then(() => true, () => false)
      }
      check(drove, 'desktop: E enters the nearest car')
      if (drove) {
        const d0 = await p.snap()
        await p.key('keyDown', 'KeyW', 'w', 87)
        await p.frames(10)
        await p.key('keyUp', 'KeyW', 'w', 87)
        const d1 = await p.snap()
        check(dist(d0, d1) > 0.3, 'desktop: W drives the car', `${dist(d0, d1).toFixed(2)} m`)
        await p.tap('KeyE', 'e', 69)
        const out = await p.waitFor(`window.__SIM__.snapshot().input.mode === 'foot'`, 30_000).then(() => true, () => false)
        check(out, 'desktop: E leaves the car')
      }

      // Large text on a wide screen, where each of these broke. At 200 % (access text 200, the largest): Sloane's chip at
      // 700x500 and 960x540 on screen with each of its buttons a click away (Concierge.tsx CHIP_AT.wide: its fixed foot
      // stood it 48 px past the top of a 700x500 window, Controls out of reach); her goal view at 1280x720 with its
      // field, which takes the keyboard, and Continue wholly inside her card, and Close still there once something is
      // typed (WIDE_CARD_AT: the card scrolled as one block, the field and Continue below its foot), and her line and
      // the first goal to try in view above it (the ORC Notice under every view left them a sliver). At 200 % and at
      // 150 %, a conversation of eight lines with three caption lines: the microphone's switch a click away and no pill in
      // view under the panel, also widened by a long sentence (the panel lay over the HUD's pill at 900x600; Hud.tsx
      // MicBadge stands in the panel's head then, and TalkLayer.tsx asks again as the pill grows), and every caption line on
      // screen and clear of the panel unless put out of sight while it stands (Hud.tsx: the strip lifted above the panel
      // ran off the top of the window, 36 px at 1100x600 and 150 %).
      {
        const within = (a, w, h) => !!a && a.l >= -1 && a.t >= -1 && a.r <= w + 1 && a.b <= h + 1
        const meets = (a, b) => !!a && !!b && a.l < b.r - 1 && b.l < a.r - 1 && a.t < b.b - 1 && b.t < a.b - 1
        const size = (width, height) => p.b.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false })
        /** Sets the text size at the console, as a person would; true once the page holds it. */
        const textSize = async (pct) => {
          if (!(await p.openConsole())) return false
          const said = await p.command(`access text ${pct}`, new RegExp(`text\\s+${pct} %`))
          await p.tap('Escape', 'Escape', 27)
          await p.waitFor(`!document.querySelector('[aria-label$="Ring-0 terminal"][data-open]')`, 10_000).catch(() => {})
          return !!said && await p.waitFor(`getComputedStyle(document.documentElement).getPropertyValue('--ui-zoom').trim() === '${pct / 100}'`, 10_000).then(() => true, () => false)
        }
        const mics = [], heard = [], micAt = [], heardAt = []
        /** A conversation of eight lines opened at the text size `pct`, three caption lines heard in each of the windows `sizes`. */
        const converse = async (pct, sizes) => {
          await size(...sizes[0])
          await p.eval(`window.__SIM__.talk('open')`)
          const talking = await p.waitFor(`(() => { const e = document.querySelector('[data-talk="panel"]'); return !!e && e.getAnimations().length === 0 })()`, 15_000).then(() => true, () => false)
          if (!talking) { mics.push(`${pct} %: the conversation did not open`); return }
          for (let i = 0; i < 4; i++) {
            await p.eval(`document.querySelector(${JSON.stringify(TALK_FIELD)})?.focus()`)
            await p.type(['hello there, how are you doing today?', 'what is this place?', 'where is the station?', 'thanks a lot'][i])
            await p.b.send('Input.dispatchKeyEvent', { type: 'keyDown', code: 'Enter', key: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13, text: '\r' })
            await p.b.send('Input.dispatchKeyEvent', { type: 'keyUp', code: 'Enter', key: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 })
            await p.waitFor(`(() => { const l = ${TALK_LINES}; return l.filter((x) => x.who === 'you').length > ${i} && l[l.length - 1].who === 'them' })()`, 20_000).catch(() => {})
          }
          for (const [width, height] of sizes) {
            const at = `${width}x${height} at ${pct} %`
            await size(width, height)
            await p.eval(CAPTIONS_ON)
            await p.waitFor(`document.querySelectorAll('[data-hint="captions"] > *').length >= 3`, 15_000).catch(() => heard.push(`${at}: no caption lines`))
            await p.frames(3)
            await p.waitFor(`(() => { const e = document.querySelector('[data-talk="panel"]'); return !!e && e.getAnimations().length === 0 })()`, 5_000).catch(() => {})
            const mic = await p.waitFor(`(() => { const m = ${MIC_CLEAR}; return m.ok && m })()`, 5_000).catch(() => p.eval(MIC_CLEAR))
            if (!mic.ok) mics.push(`${at}: ${JSON.stringify(mic)}`)
            // And with the pill as wide as a long sentence heard makes it, as one talks: asked only as the panel moved, a
            // pill that grew under its edge stayed there (at 1366x768 and 200 % it grew to 880 px under a panel from 331 px,
            // its switch out of reach); TalkLayer.tsx asks again as the pill changes size. Watched from the frame it grows
            // in: for a frame at 1100x600 and 150 % the widened pill showed under the panel before the switch moved into
            // its head (the panel's answer, set as React state, was drawn after that paint; it is flushed before it now).
            const watched = await p.eval(PILL_WATCH)
            if (!(await p.eval(PILL_WORDS))) mics.push(`${at}: no pill to widen`)
            await p.frames(3)
            const grown = await p.waitFor(`(() => { const m = ${MIC_CLEAR}; return m.ok && m })()`, 5_000).catch(() => p.eval(MIC_CLEAR))
            if (!grown.ok) mics.push(`${at} with a long sentence in the pill: ${JSON.stringify(grown)}`)
            const seen = await p.eval(PILL_SEEN)
            if (!watched) mics.push(`${at}: no pill to watch`)
            else if (seen.length) mics.push(`${at}: a frame painted with the widened pill under the panel ${JSON.stringify(seen)}`)
            // Its own word back, so the next window starts with the pill as it rests and widens it afresh.
            await p.eval(PILL_WORD_BACK)
            micAt.push(`${at} ${mic.at}, widened ${grown.at}`)
            const m = await p.eval(TALK_CAPTIONS)
            if (!m) { heard.push(`${at}: the conversation went`); continue }
            if (m.said < 8) heard.push(`${at}: ${m.said} lines in the transcript`)
            if (!m.strips.some((x) => x.lines.length >= 3)) heard.push(`${at}: no strip of three caption lines`)
            heardAt.push(`${at}: panel ${Math.round(m.panel.t)}..${Math.round(m.panel.b)}, captions ${m.strips.map((x) => x.hidden ? 'out of sight' : `${Math.round(x.t)}..${Math.round(x.b)}`).join(', ') || 'none'}`)
            if (!within(m.panel, width, height)) heard.push(`${at}: the panel runs off screen ${JSON.stringify(m.panel)}`)
            for (const x of m.strips) {
              if (x.hidden) continue
              if (x.lines.some((l) => !within(l, width, height))) heard.push(`${at}: a caption line runs off screen ${JSON.stringify(x.lines)}`)
              if (x.lines.some((l) => meets(l, m.panel))) heard.push(`${at}: a caption line under the panel ${JSON.stringify({ panel: m.panel, lines: x.lines })}`)
              if (x.r - x.l < 120) heard.push(`${at}: the captions only ${Math.round(x.r - x.l)} px across`)
            }
            const inner = await p.eval(TALK_INNER)
            if (!inner || !inner.every((r) => r && r.t >= m.panel.t - 1 && r.b <= m.panel.b + 1)) heard.push(`${at}: the field or Send is not wholly in the panel ${JSON.stringify({ panel: m.panel, inner })}`)
          }
          await p.eval(PILL_WORD_BACK)
          await p.eval(CAPTIONS_OFF)
          await p.eval(`window.__SIM__.talk(null)`)
          await p.waitFor(`!document.querySelector('[data-talk="panel"]')`, 10_000).catch(() => {})
        }
        const zoomed = await textSize(200)
        check(zoomed, 'desktop: access text 200 at the console sets the largest text')
        if (zoomed) {
          // Her chip with its buttons: any card still open is closed first, and a name she still asks for is skipped, as a
          // person would.
          for (let i = 0; i < 8 && !(await p.eval(CHIP_REACH)); i++) {
            await p.eval(`(() => { const b = [...document.querySelectorAll('aside[data-concierge] button')].find((x) => x.getAttribute('aria-label') === 'Close' || ['Skip', 'Cancel', 'Done'].includes(x.textContent.trim()))
              if (b) b.click(); else document.querySelector('button[data-concierge-pill]')?.click() })()`)
            await p.frames(2)
          }
          const chips = [], chipAt = []
          for (const [width, height] of [[700, 500], [960, 540]]) {
            await size(width, height)
            await p.frames(3)
            const chip = await p.waitFor(`(() => { const c = ${CHIP_REACH}; return c && c.parts.every((x) => x.hit) && c })()`, 10_000).catch(() => p.eval(CHIP_REACH))
            if (!chip) chips.push(`${width}x${height}: no chip`)
            else if (!within(chip, width, height) || chip.parts.length < 2 || chip.parts.some((x) => !x.hit)) chips.push(`${width}x${height}: ${JSON.stringify(chip)}`)
            if (chip) chipAt.push(`${width}x${height} at ${Math.round(chip.t)}..${Math.round(chip.b)}`)
          }
          check(chips.length === 0, 'desktop: at 200 % text Sloane\'s chip stands on screen in a 700x500 and a 960x540 window, each of its buttons a click away', (chips.length ? chips : chipAt).join('; '))

          // Her goal view at 1280x720.
          await size(1280, 720)
          await p.frames(3)
          const opened = await clickOn(p, '[data-concierge="chip"]', 20_000)
          const goal = opened && await p.waitFor(GOAL_SEEN, 10_000).catch(() => null)
          let typed = null
          if (goal) {
            await p.type('make it night')
            await p.frames(3)
            typed = await p.eval(GOAL_SEEN)
            await p.tap('Escape', 'Escape', 27)
            await p.waitFor(`!document.querySelector('aside[data-concierge]')`, 10_000).catch(() => {})
          }
          check(!!goal && goal.seen && !!typed && typed.seen && typed.closeSeen, 'desktop: at 1280x720 and 200 % text Sloane\'s goal view shows its field, which holds the keyboard, and Continue wholly inside her card, and Close too once something is typed',
            goal ? JSON.stringify({ goal, typed }) : opened ? 'the goal field never took the keyboard' : 'no chip to click')
          // And what she says above it: with the ORC Notice under every view her lines had 91 of their 205 px (the zoom's
          // own) here, the first goal to try cut by the box's foot, and 9 at 700x500; in a window this short at the text
          // size the notice waits in the Controls list instead (Concierge.tsx NOTICE_ROOM_REM).
          check(!!goal && goal.linesSeen, 'desktop: at 1280x720 and 200 % text her line and the first goal to try lie wholly in view in her goal view',
            goal ? JSON.stringify({ lines: goal.lines, line: goal.line, goal: goal.goal }) : 'no goal view')

          await converse(200, [[1280, 720], [1024, 640], [900, 600]])
          if (await textSize(150)) await converse(150, [[1100, 600], [1280, 720]])
          else heard.push('access text 150 did not take')
          check(mics.length === 0, 'desktop: with a conversation open at 200 % text (1280x720, 1024x640, 900x600) and at 150 % (1100x600, 1280x720), a click at the microphone\'s pill (or its stand-in in the panel\'s head) lands on its switch, and no pill in view lies under the panel, also with a long sentence in it, not even in the frame it grows in', (mics.length ? mics : micAt).join('; '))
          check(heard.length === 0, 'desktop: a conversation of eight lines with three caption lines at 200 % text (1280x720, 1024x640, 900x600) and at 150 % (1100x600, 1280x720) keeps every caption line on screen and clear of its panel (or out of sight while it stands), its field and Send in it', (heard.length ? heard : heardAt).join('; '))
        }
        await size(960, 540)
        if (zoomed) check(await textSize(100), 'desktop: access text 100 puts the text size back')
        await p.frames(3)
      }
      const talkErrors = await p.windowErrors(talkMark)
      check(talkErrors.length === 0, 'desktop: no error event reaches the page through the conversation\'s steps (T, the panel at 200 % and 150 % text, a long sentence in the pill, captions): no ResizeObserver loop', `${talkErrors.length} error events${talkErrors.length ? `: ${[...new Set(talkErrors)].slice(0, 4).join(' | ')}` : ''}`)
      await soundHeard(p, 'desktop', false, 'quick')
      const e = await p.snap()
      check(e.errors.length === 0, 'desktop: the engine recorded no error', e.errors.join(' | ').slice(0, 300))
      await p.shot('desktop')
      p.health('desktop')
    } finally { await p.b.close() }
  },

  async phone(chrome, origin) {
    const p = await open(chrome, { mobile: true })
    try {
      await p.goto(`${origin}/?${LIGHT}`)
      await p.booted()
      const s0 = await p.snap()
      check(s0.touch === true, 'phone: an iPhone is treated as a touch device', `device ${s0.device}`)
      const tier = await p.eval('window.__SIM__.engine.quality.governor.tier')
      check(tier <= 2, 'phone: the governor keeps a phone at Medium or below', `tier ${tier}`)
      const buttons = await p.eval(`[...document.querySelectorAll('button')].map((b) => b.textContent.trim()).filter(Boolean)`)
      check(buttons.includes('Run') && buttons.includes('Ping'), 'phone: the Run and Ping buttons are on screen', buttons.join(', '))
      // The microphone opens as the city starts (MIC_OPEN_BY_DEFAULT); with no device here it reads unavailable. On a
      // phone its pill is a badge inside the minimap's box, so it takes no row of the panels' column.
      const badge = await p.waitFor(`(() => { const m = document.querySelector('[data-hint="voice"]'), map = document.querySelector('[data-hud="minimap"]'); if (!m || !map) return null; const a = m.getBoundingClientRect(), b = map.getBoundingClientRect(); return { phase: m.getAttribute('data-mic'), inMap: a.left >= b.left - 1 && a.right <= b.right + 1 && a.top >= b.top - 1 && a.bottom <= b.bottom + 1, size: [Math.round(a.width), Math.round(a.height)], name: m.getAttribute('aria-label') } })()`, 15_000).catch(() => null)
      check(!!badge && badge.inMap && badge.size[0] >= 24 && badge.size[1] >= 24 && !!badge.name, 'phone: the microphone\'s state is a badge on the minimap\'s corner, at least 24 px, named by its state', JSON.stringify(badge))

      const H = IPHONE.height
      // The stick: thumb down in its zone (bottom left), pushed up, held.
      const w0 = await p.snap()
      await p.touch('touchStart', [[100, H - 100, 1]])
      for (let i = 1; i <= 5; i++) await p.touch('touchMove', [[100, H - 100 - i * 10, 1]])
      await p.frames(8)
      await p.touch('touchEnd', [])
      await p.frames(2)
      const w1 = await p.snap()
      check(dist(w0, w1) > 0.5, 'phone: the virtual stick walks the avatar', `${dist(w0, w1).toFixed(2)} m`)

      // Look: a drag on the right half.
      const l0 = await p.snap()
      await p.touch('touchStart', [[600, 200, 2]])
      for (let i = 1; i <= 6; i++) await p.touch('touchMove', [[600 - i * 15, 200, 2]])
      await p.touch('touchEnd', [])
      await p.frames(2)
      const l1 = await p.snap()
      check(Math.abs(turn(l0.yaw, l1.yaw)) > 0.1, 'phone: a drag on the right half turns the head', `${turn(l0.yaw, l1.yaw).toFixed(3)} rad`)

      // Both thumbs at once: stick held while the other finger looks.
      const b0 = await p.snap()
      await p.touch('touchStart', [[100, H - 100, 3]])
      await p.touch('touchMove', [[100, H - 150, 3]])
      await p.touch('touchStart', [[100, H - 150, 3], [600, 200, 4]])
      for (let i = 1; i <= 6; i++) await p.touch('touchMove', [[100, H - 150, 3], [600 + i * 15, 200, 4]])
      await p.frames(6)
      await p.touch('touchEnd', [])
      await p.frames(2)
      const b1 = await p.snap()
      check(dist(b0, b1) > 0.3 && Math.abs(turn(b0.yaw, b1.yaw)) > 0.1, 'phone: walking and looking with two thumbs at once', `${dist(b0, b1).toFixed(2)} m, ${turn(b0.yaw, b1.yaw).toFixed(3)} rad`)

      // Every keyboard-only action has a way in on touch: the menu.
      const centre = (selector) => p.eval(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); if (!e) return null; const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] })()`)
      const tapAt = async (c, id) => {
        await p.touch('touchStart', [[c[0], c[1], id]])
        await p.touch('touchEnd', [])
      }
      // The Menu button shown (two are placed while driving, one per orientation).
      const menuAt = () => p.eval(`(() => { const b = [...document.querySelectorAll('button[aria-label="Menu"]')].find((b) => b.getBoundingClientRect().width > 0); if (!b) return null; const r = b.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] })()`)
      const openMenu = async () => {
        const at = await menuAt()
        if (!at) return null
        await tapAt(at, 5)
        return p.waitFor(`(() => { const m = document.querySelector('[role="menu"]'); return m && [...m.querySelectorAll('button')].map((b) => b.textContent.trim()) })()`, 10_000).catch(() => null)
      }
      // An item below the sheet's fold is scrolled to first, as a thumb would (the sheet scrolls past the room it has).
      const tapItem = async (label) => {
        const c = await p.eval(`(() => { const b = [...document.querySelectorAll('[role="menu"] button')].find((b) => b.textContent.trim().startsWith(${JSON.stringify(label)})); if (!b) return null; b.scrollIntoView({ block: 'nearest' }); const r = b.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] })()`)
        if (c) await tapAt(c, 6)
        return c !== null
      }
      const items = await openMenu()
      check(Array.isArray(items) && ['Console', 'Clock −1 h', 'Clock +1 h', 'Ghost view', 'Rain mode', 'Hide HUD'].every((x) => items.some((i) => i.startsWith(x))),
        'phone: a Menu button opens the console, the clock, ghost view, rain mode and the HUD', (items ?? ['no menu']).join(', '))
      if (Array.isArray(items)) {
        const h0 = await p.eval('window.__SIM__.engine.hours')
        await tapItem('Clock +1 h')
        await p.frames(2)
        const h1 = await p.eval('window.__SIM__.engine.hours')
        check(Math.abs((((h1 - h0) % 24) + 24) % 24 - 1) < 0.25, 'phone: Clock +1 h moves the clock an hour on', `${Number(h0).toFixed(2)} -> ${Number(h1).toFixed(2)}`)
        await tapItem('Ghost view')
        await p.frames(2)
        check((await p.snap()).ghost === true, 'phone: the menu turns ghost view on')
        await openMenu()
        await tapItem('Ghost view')
        await openMenu()
        await tapItem('Hide HUD')
        await p.frames(1)
        const shown = await openMenu()
        check(Array.isArray(shown) && shown.some((i) => i === 'Show HUD'), 'phone: the menu hides the HUD and offers to show it again')
        await tapItem('Show HUD')
        await openMenu()
        await tapItem('Console')
        const open = await p.waitFor(`!!document.querySelector('[aria-label$="Ring-0 terminal"][data-open]')`, 10_000).then(() => true, () => false)
        check(open, 'phone: the menu opens the Ring-0 console')
        const focused = await p.eval(`document.activeElement?.getAttribute('aria-label') === 'Ring-0 command line'`)
        check(focused, 'phone: the console\'s prompt has focus, so the on-screen keyboard comes up')
        // The console slides down over 160 ms: measure the button where it comes to rest.
        await p.waitFor(`document.querySelector('[aria-label$="Ring-0 terminal"]').getBoundingClientRect().top >= 0`, 5_000).catch(() => {})
        const close = await centre('.r0-close')
        check(close !== null, 'phone: the console shows a Close button on a touch screen')
        if (close) {
          await tapAt(close, 7)
          const shut = await p.waitFor(`!document.querySelector('[aria-label$="Ring-0 terminal"][data-open]')`, 10_000).then(() => true, () => false)
          check(shut, 'phone: Close shuts the console')
        }
      }

      /**
       * The touch layout on phones and tablets of every size, both ways up, and in landscape under browser bars (an
       * iPhone SE in Safari, a 360 dp Android phone in Chrome): each control on screen, none over another, the stick's
       * zone, the speedometer, Sloane's chip or her tallest card (the Controls list); the chip clear of the stick, the
       * minimap and the HUD's panels, and as wide as its buttons; the HUD's panels, with two of its messages raised at
       * each size, clear of the buttons and the stick's base; and the Menu's sheet inside the screen. Below 600 px
       * across, the card may give up the stick's inner edge. Leaves the iPhone in landscape.
       */
      const SIZES = [[874, 402], [667, 375], [956, 440], [568, 320], [640, 360], [1180, 820]]
      const VIEWS = [...SIZES.flatMap(([long, short]) => [[long, short], [short, long]]), [667, 325], [752, 280]]
      const rectOf = (selector) => `(() => { const e = document.querySelector(${JSON.stringify(selector)}); if (!e) return null; const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom } })()`
      const buttonIn = (selector, text) => `(() => { const b = [...document.querySelectorAll(${JSON.stringify(selector)})].find((b) => b.textContent.trim() === ${JSON.stringify(text)}); if (!b) return null; const r = b.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] })()`
      // A first visit's chip asks a name; skipped, it offers Controls, which opens Sloane's tallest card.
      const chipAt = await centre('[data-concierge="chip"]')
      if (chipAt && !(await centre('[data-concierge="chip-controls"]'))) {
        await tapAt(chipAt, 10)
        const skip = await p.waitFor(buttonIn('aside[data-concierge] button', 'Skip'), 10_000).catch(() => null)
        if (skip) await tapAt(skip, 11)
        const close = await p.waitFor(`(${rectOf('aside[data-concierge] button[aria-label="Close"]')}) && ${JSON.stringify(true)}`, 10_000).then(() => centre('aside[data-concierge] button[aria-label="Close"]'), () => null)
        if (close) await tapAt(close, 12)
      }
      const controlsChip = await p.waitFor(`!!document.querySelector('[data-concierge="chip-controls"]')`, 10_000).then(() => true, () => false)
      check(controlsChip, 'phone: Sloane\'s chip offers her Controls card once the name is skipped')
      const LAYOUT = `(() => {
        const box = (e) => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom } }
        const shown = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 }
        const zone = [...document.querySelectorAll('div[aria-hidden]')].find((d) => d.style.width === '184px' && d.style.height === '184px')
        const layer = zone && zone.closest('.z-10')
        const buttons = layer ? [...layer.querySelectorAll('button')].filter(shown).map((b) => ({ name: b.getAttribute('aria-label') || b.textContent.trim(), ...box(b) })) : []
        const chip = document.querySelector('[data-concierge="chip"]')
        const pill = chip && (chip.closest('[role="group"]') || chip)
        const hud = (name) => { const e = document.querySelector(\`[data-hud="\${name}"]\`); return e && shown(e) ? box(e) : null }
        const panels = [...document.querySelectorAll('[data-hud="panel"]')].filter(shown).map((e) => ({ text: e.textContent.trim().slice(0, 24), ...box(e) }))
        const parts = pill ? [...pill.querySelectorAll('button')].filter(shown).map(box) : []
        const voice = document.querySelector('[data-hint="voice"]')
        return { w: innerWidth, h: innerHeight, zone: zone ? box(zone) : null, buttons, chip: pill && shown(pill) ? box(pill) : null, parts, minimap: hud('minimap'), speed: hud('speed'), panels, mic: voice && shown(voice) ? box(voice) : null, verdict: layer ? layer.getAttribute('data-touch-layout') : null }
      })()`
      const meets = (a, b) => a.l < b.r - 1 && b.l < a.r - 1 && a.t < b.b - 1 && b.t < a.b - 1
      const inside = (a, w, h) => a.l >= -1 && a.t >= -1 && a.r <= w + 1 && a.b <= h + 1
      // The microphone's badge while a conversation stands (`mic`: where it stood before it opened): on screen, a tap at
      // its centre reaching it, and either clear of the panel in the minimap's corner or in the panel's head only where
      // the panel lies over the minimap (`map`, TalkLayer.tsx: after a conversation at 200 % text the next one, clear of
      // the minimap, kept it in its head); `back`, once it has closed: in the corner again.
      const touches = (a, b) => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b
      const micTalking = async (at, mic, panel, w, h, out, map) => {
        if (!mic) return
        let now = await p.eval(TALK_MIC)
        if (now?.inPanel && map && !touches(panel, map)) now = await p.waitFor(`(() => { const m = ${TALK_MIC}; return m && !m.inPanel && m })()`, 2_000).catch(() => now)
        if (!now) { out.push(`${at}: the microphone's badge went while the conversation stood`); return }
        if (!inside(now, w, h)) out.push(`${at}: the microphone's badge off screen while the conversation stood ${JSON.stringify(now)}`)
        if (!now.hit) out.push(`${at}: a tap cannot reach the microphone's badge while the conversation stands ${JSON.stringify(now)}`)
        if (!now.inPanel && meets(panel, now)) out.push(`${at}: the conversation over the microphone's badge ${JSON.stringify(now)}`)
        if (now.inPanel && map && !touches(panel, map)) out.push(`${at}: the microphone's badge in the panel's head, the panel clear of the minimap ${JSON.stringify({ panel, map })}`)
      }
      const micBack = async (at, mic, out) => {
        if (!mic) return
        const back = await p.eval(TALK_MIC)
        if (!back || back.inPanel || Math.abs(back.l - mic.l) > 1 || Math.abs(back.t - mic.t) > 1) out.push(`${at}: the microphone's badge did not come back to the minimap's corner ${JSON.stringify(back)}`)
      }
      // Whether the conversation's panel must stand clear of the stick's zone at a view (TalkLayer.tsx PANEL_AT): held
      // upright it ends above the zone; held sideways, wherever the band between the zone (12.5 rem of the unzoomed touch
      // layer) and 0.5 rem short of the buttons holds its least width, 10 rem at the zoom.
      const stickJudged = (L, zoom) => {
        if (!L.zone || L.buttons.length === 0) return false
        if (L.h > L.w) return true
        const left = Math.min(...L.buttons.map((b) => b.l))
        return (left - 8 * zoom - (L.zone.r + 8)) / zoom >= 160
      }
      const layouts = async (mode, views = VIEWS) => {
        const bad = []
        // On foot, someone to talk to at every view (the chip shows only on foot): what is wrong with the Talk chip or
        // the conversation's panel, the views where the panel lies over Sloane's chip she can still be seen in (never
        // allowed: it stands clear of her chip, or her chip is tucked away while it stands, TalkLayer.tsx), and those
        // where her chip was tucked away.
        const talks = mode === 'on foot'
        const talkBad = []
        const overChip = []
        const tuckedAt = []
        for (const [width, height] of views) {
          {
            const portrait = height > width
            await p.b.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: true, screenOrientation: portrait ? { type: 'portraitPrimary', angle: 0 } : { type: 'landscapePrimary', angle: 90 } })
            await p.frames(3)
            // Two of the HUD's messages up at every size (they last six seconds): the car's long one, newest, and a short one.
            await p.eval(`(() => { const e = window.__SIM__.engine; e.toast('Clock', '18:00'); e.toast('Transit coach', 'Stick ▲ to drive · Brake to brake or reverse · Exit car to leave') })()`)
            await p.frames(2)
            const L = await p.eval(LAYOUT)
            const at = `${width}x${height}`
            if (!L.zone || L.w !== width) { bad.push(`${at}: no stick zone or the size did not take`); continue }
            // The overlay's own judge (src/04_Connect_Hardware/touchLayout.ts): finger-sized, on the size ladder, clear of each
            // other and of the system's swipe bands at the sides.
            if (L.verdict !== 'valid') bad.push(`${at}: the overlay judges its layout ${L.verdict ?? 'not at all'}`)
            for (const b of L.buttons) {
              if (!inside(b, L.w, L.h)) bad.push(`${at}: ${b.name} off screen`)
              if (meets(b, L.zone)) bad.push(`${at}: ${b.name} over the stick`)
              if (L.chip && meets(b, L.chip)) bad.push(`${at}: ${b.name} under Sloane's chip`)
              if (L.speed && meets(b, L.speed)) bad.push(`${at}: ${b.name} over the speedometer`)
            }
            if (L.chip && meets(L.chip, L.zone)) bad.push(`${at}: Sloane's chip over the stick`)
            if (L.chip && L.minimap && meets(L.chip, L.minimap)) bad.push(`${at}: Sloane's chip over the minimap`)
            if (L.chip && L.speed && meets(L.chip, L.speed)) bad.push(`${at}: Sloane's chip over the speedometer`)
            if (L.chip && L.panels.some((q) => meets(L.chip, q))) bad.push(`${at}: Sloane's chip over a HUD panel`)
            // The stick's base at rest: 116 px in the middle of its 184 px zone.
            const base = { l: L.zone.l + 34, t: L.zone.t + 34, r: L.zone.r - 34, b: L.zone.b - 34 }
            for (const q of L.panels) {
              const what = q.text ? `the HUD's "${q.text}"` : 'a HUD panel'
              for (const b of L.buttons) if (meets(q, b)) bad.push(`${at}: ${what} under ${b.name}`)
              if (meets(q, base)) bad.push(`${at}: ${what} over the stick`)
            }
            if (L.chip && L.parts.some((q) => q.l < L.chip.l - 1 || q.r > L.chip.r + 1)) bad.push(`${at}: Sloane's chip narrower than its buttons`)
            // The microphone's badge (up from the start: the microphone opens as the city starts) on screen and clear of
            // every control, the stick, Sloane's chip, the speedometer and the panels.
            if (L.mic) {
              if (!inside(L.mic, L.w, L.h)) bad.push(`${at}: the microphone's badge off screen`)
              if (meets(L.mic, L.zone)) bad.push(`${at}: the microphone's badge over the stick`)
              for (const b of L.buttons) if (meets(L.mic, b)) bad.push(`${at}: the microphone's badge under ${b.name}`)
              if (L.chip && meets(L.mic, L.chip)) bad.push(`${at}: the microphone's badge under Sloane's chip`)
              if (L.speed && meets(L.mic, L.speed)) bad.push(`${at}: the microphone's badge over the speedometer`)
              for (const q of L.panels) if (meets(L.mic, q)) bad.push(`${at}: the microphone's badge over the HUD's "${q.text}"`)
            }
            for (let i = 0; i < L.buttons.length; i++) for (let j = i + 1; j < L.buttons.length; j++) {
              if (meets(L.buttons[i], L.buttons[j])) bad.push(`${at}: ${L.buttons[i].name} over ${L.buttons[j].name}`)
            }
            if (!L.buttons.some((b) => b.name === 'Menu')) bad.push(`${at}: no Menu button`)
            const controls = await centre('[data-concierge="chip-controls"]')
            if (controls) await tapAt(controls, 13)
            const card = controls ? await p.waitFor(rectOf('aside[data-concierge="help"]'), 5_000).catch(() => null) : null
            if (!card) bad.push(`${at}: Sloane's Controls card did not open`)
            else {
              await p.frames(2)
              const settled = (await p.eval(rectOf('aside[data-concierge="help"]'))) ?? card
              if (!inside(settled, L.w, L.h)) bad.push(`${at}: Sloane's card runs off screen ${JSON.stringify(settled)}`)
              for (const b of L.buttons) if (meets(settled, b)) bad.push(`${at}: Sloane's card over ${b.name}`)
              if (L.w >= 600 && meets(settled, L.zone)) bad.push(`${at}: Sloane's card over the stick`)
              const shut = await centre('aside[data-concierge] button[aria-label="Close"]')
              if (shut) await tapAt(shut, 14)
              await p.waitFor(`!document.querySelector('aside[data-concierge]')`, 5_000).catch(() => bad.push(`${at}: Sloane's card did not close`))
            }
            const items = await openMenu()
            const sheet = await p.eval(`(() => { const m = document.querySelector('[role="menu"]'); if (!m) return null; const r = m.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom } })()`)
            if (!Array.isArray(items) || !sheet) bad.push(`${at}: the Menu did not open`)
            else if (!inside(sheet, L.w, L.h)) bad.push(`${at}: the Menu's sheet runs off screen ${JSON.stringify(sheet)}`)
            const again = await menuAt()
            if (again) await tapAt(again, 9)
            await p.waitFor(`!document.querySelector('[role="menu"]')`, 5_000).catch(() => bad.push(`${at}: the Menu did not close`))
            if (talks) {
              // A stand-in partner offered (window.__SIM__.talk, talk.ts preview), with the HUD's two messages raised
              // again: the Talk chip on screen and clear of every control, the stick, Sloane's chip, the minimap, the
              // microphone's badge and the HUD's panels; a tap on it opens the conversation, whose panel is judged by
              // her card's rules (on screen, clear of every control, clear of the stick from 600 px across) and its own
              // (clear of the stick held upright and wherever the band between the thumbs holds 10 rem; the microphone's
              // badge in view and a tap away while it stands, in its corner or, only while the panel lies over the
              // minimap, in the panel's head, and back in its corner after) and whose field a tap leaves alone (no soft keyboard comes up unasked); then the stand-in
              // is let go.
              await p.eval(`(() => { window.__SIM__.talk('near'); const e = window.__SIM__.engine; e.toast('Clock', '18:00'); e.toast('Transit coach', 'Stick ▲ to drive · Brake to brake or reverse · Exit car to leave') })()`)
              const offered = await p.waitFor(TALK_CHIP, 10_000).catch(() => null)
              // Where the microphone's badge stood before the conversation opened, to find it there again after.
              let micHome = null
              if (!offered) talkBad.push(`${at}: no Talk chip`)
              else {
                await p.frames(2)
                const T = await p.eval(LAYOUT)
                micHome = T.mic
                const c = await p.eval(rectOf('[data-hint="talk"]'))
                if (!c) talkBad.push(`${at}: the Talk chip went`)
                else {
                  if (!inside(c, T.w, T.h)) talkBad.push(`${at}: the Talk chip off screen ${JSON.stringify(c)}`)
                  for (const b of T.buttons) if (meets(c, b)) talkBad.push(`${at}: the Talk chip under ${b.name}`)
                  if (T.zone && meets(c, T.zone)) talkBad.push(`${at}: the Talk chip over the stick`)
                  if (T.chip && meets(c, T.chip)) talkBad.push(`${at}: the Talk chip under Sloane's chip`)
                  if (T.minimap && meets(c, T.minimap)) talkBad.push(`${at}: the Talk chip under the minimap`)
                  if (T.mic && meets(c, T.mic)) talkBad.push(`${at}: the Talk chip under the microphone's badge`)
                  for (const q of T.panels) if (meets(c, q)) talkBad.push(`${at}: the Talk chip under the HUD's "${q.text}"`)
                }
                const hit = await p.eval(hitOf('[data-hint="talk"]'))
                if (hit) await tapAt(hit, 15)
                else talkBad.push(`${at}: something lies over the Talk chip, so a tap cannot reach it`)
                let opened = !!hit && await p.waitFor(`!!document.querySelector('[data-talk="panel"]')`, 5_000).then(() => true, () => false)
                if (!opened) {
                  if (hit) talkBad.push(`${at}: a tap on the Talk chip did not open the conversation`)
                  // The panel is still judged: opened as the stand-in's conversation directly.
                  await p.eval(`window.__SIM__.talk('open')`)
                  opened = await p.waitFor(`!!document.querySelector('[data-talk="panel"]')`, 5_000).then(() => true, () => false)
                }
                if (!opened) talkBad.push(`${at}: the conversation's panel did not show`)
                else {
                  // Where it comes to rest: its entrance (a short slide up) over.
                  const panel = await p.waitFor(`(() => { const e = document.querySelector('[data-talk="panel"]'); if (!e || e.getAnimations().length > 0) return null
                    const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom } })()`, 5_000).catch(() => p.eval(rectOf('[data-talk="panel"]')))
                  if (!panel) talkBad.push(`${at}: the conversation's panel went`)
                  else {
                    if (!inside(panel, T.w, T.h)) talkBad.push(`${at}: the conversation runs off screen ${JSON.stringify(panel)}`)
                    for (const b of T.buttons) if (meets(panel, b)) talkBad.push(`${at}: the conversation over ${b.name}`)
                    if ((T.w >= 600 || stickJudged(T, 1)) && T.zone && meets(panel, T.zone)) talkBad.push(`${at}: the conversation over the stick`)
                    const pill = await p.eval(TALK_PILL)
                    if (pill?.hidden) tuckedAt.push(at)
                    else if (pill && meets(panel, pill)) overChip.push(`${at} ${JSON.stringify(panel)} over ${JSON.stringify(pill)}`)
                    const inner = await p.eval(TALK_INNER)
                    if (!inner || !inner.every((r) => r && r.t >= panel.t - 1 && r.b <= panel.b + 1)) talkBad.push(`${at}: the conversation's field or Send is not wholly in its panel ${JSON.stringify(inner)}`)
                    await micTalking(at, T.mic, panel, T.w, T.h, talkBad, T.minimap)
                  }
                  if (await p.eval(`document.activeElement === document.querySelector(${JSON.stringify(TALK_FIELD)})`)) talkBad.push(`${at}: the conversation's field took the keyboard on a tap`)
                }
              }
              await p.eval(`window.__SIM__.talk(null)`)
              await p.waitFor(`!document.querySelector('[data-talk="panel"]')`, 5_000).catch(() => talkBad.push(`${at}: the conversation did not close`))
              if ((await p.eval(TALK_PILL))?.hidden) talkBad.push(`${at}: Sloane's chip did not come back when the conversation closed`)
              await micBack(at, micHome, talkBad)
            }
          }
        }
        await p.b.send('Emulation.setDeviceMetricsOverride', { width: IPHONE.width, height: IPHONE.height, deviceScaleFactor: 1, mobile: true, screenOrientation: { type: 'landscapePrimary', angle: 90 } })
        await p.frames(3)
        check(bad.length === 0, `phone: ${mode}, at ${views.length} phone and tablet views, every control is on screen and clear of the others, the stick, the speedometer, Sloane's chip and her card, the chip clear of the HUD, the microphone's badge clear of them all, the overlay's own judge says valid, and the Menu opens inside the screen`, bad.slice(0, 24).join('; '))
        if (talks) {
          check(talkBad.length === 0, `phone: ${mode}, at ${views.length} phone and tablet views, the HUD's Talk chip is on screen and clear of every control, the stick, Sloane's chip, the minimap, the microphone's badge and the HUD's panels, a tap on it opens the conversation, and its panel stands on screen clear of every control (and of the stick from 600 px across, held upright, and wherever the band between the thumbs holds 10 rem) without taking the keyboard, the microphone's badge in view and a tap away while it stands (in its corner, or in the panel's head only while the panel lies over the minimap) and back in its corner after`, talkBad.slice(0, 24).join('; '))
          check(overChip.length === 0, `phone: ${mode}, at ${views.length} phone and tablet views, the conversation's panel never lies over Sloane's chip: it stands clear of it, or her chip is tucked away while it stands and back once it closes`, overChip.slice(0, 12).join('; '))
          info(`phone: ${mode}, Sloane's chip tucked away while the conversation stood`, tuckedAt.length ? tuckedAt.join(', ') : 'at no view')
        }
      }
      // Every error event the page hears from here through the conversations' steps (the views on foot, the text sizes,
      // the Menu's Text size during one, and openings at 200 %) is counted at their end (WINDOW_ERRORS).
      const talkMark = await p.windowErrorMark()
      await layouts('on foot')
      // The conversation at 200 % and 150 % text (access.ts writes the zoom onto <html> as --ui-zoom; set here as it does),
      // upright and sideways: Sloane's chip on screen, the panel on screen, clear of every control, never over her chip
      // she can still be seen in, the microphone's badge in view and a tap away (in the minimap's corner clear of the
      // panel, or in the panel's head only where it lies over the minimap, also after a conversation at another size or
      // text size) and back in its corner after, and the stick clear
      // where the panel can keep clear of it (held upright, and held sideways where the band between the thumbs holds its
      // least width, 10 rem).
      // Its field and Send wholly in it with nothing at the HUD's foot, and with two and with three caption lines there
      // (--hud-foot as the HUD publishes it for them): where 11 rem is not left above the captions the panel stands over
      // them rather than lose its field.
      {
        const zoomBefore = await p.eval(`document.documentElement.style.getPropertyValue('--ui-zoom')`)
        const large = []
        // The HUD's foot as n caption lines publish it (Hud.tsx publishFoot, window pixels up from the screen's foot): the
        // strip's own size (13 px text at a line height of 1.5, 4 px gaps, its padding and border; held upright each line
        // may wrap to two at 1.25, 2 px apart) on the frame's 0.75 rem, or held upright 0.5 rem above the stick's zone.
        const captionFoot = (L, zoom, n) => {
          const upright = L.h > L.w && L.w < 640
          const base = upright && L.zone ? L.h - L.zone.t + 8 * zoom : 12 * zoom
          return Math.round(base + zoom * (upright ? 14 + n * 32.5 + (n - 1) * 2 : 18 + n * 19.5 + (n - 1) * 4))
        }
        const SIZES_AT = [
          [2, [[375, 667], [402, 874], [320, 568], [667, 375], [568, 320], [874, 402]]],
          [1.5, [[640, 360], [667, 375], [874, 402], [375, 667], [320, 568]]],
        ]
        for (const [zoom, sizes] of SIZES_AT) {
          await p.eval(`document.documentElement.style.setProperty('--ui-zoom', '${zoom}')`)
          for (const [width, height] of sizes) {
            const at = `${width}x${height} at ${zoom * 100} %`
            await p.b.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: true, screenOrientation: height > width ? { type: 'portraitPrimary', angle: 0 } : { type: 'landscapePrimary', angle: 90 } })
            await p.frames(3)
            const L = await p.eval(LAYOUT)
            const stick = stickJudged(L, zoom)
            // Sloane's chip on screen at the text size, each of its buttons in view (Concierge.tsx CHIP_AT: never wider
            // than the frame less its insets; it ran off the left edge of an upright phone at 150 % and 200 %).
            if (L.chip && (!inside(L.chip, L.w, L.h) || L.parts.some((q) => !inside(q, L.w, L.h)))) large.push(`${at}: Sloane's chip runs off screen ${JSON.stringify(L.chip)}`)
            const footBefore = await p.eval(`document.documentElement.style.getPropertyValue('--hud-foot')`)
            await p.eval(`window.__SIM__.talk('open')`)
            const settled = await p.waitFor(`(() => { const e = document.querySelector('[data-talk="panel"]'); return !!e && e.getAnimations().length === 0 })()`, 5_000).then(() => true, () => false)
            if (!settled) large.push(`${at}: the conversation's panel did not show`)
            else {
              for (const lines of [0, 2, 3]) {
                const what = lines ? `${at} with ${lines} caption lines` : at
                if (lines) {
                  await p.eval(`document.documentElement.style.setProperty('--hud-foot', '${captionFoot(L, zoom, lines)}px')`)
                  await p.frames(2)
                }
                const panel = await p.eval(rectOf('[data-talk="panel"]'))
                if (!panel) { large.push(`${what}: the conversation's panel went`); continue }
                if (!inside(panel, L.w, L.h)) large.push(`${what}: the conversation runs off screen ${JSON.stringify(panel)}`)
                for (const b of L.buttons) if (meets(panel, b)) large.push(`${what}: the conversation over ${b.name}`)
                if (stick && L.zone && meets(panel, L.zone)) large.push(`${what}: the conversation over the stick ${JSON.stringify(panel)}`)
                const pill = await p.eval(TALK_PILL)
                if (pill && !pill.hidden && meets(panel, pill)) large.push(`${what}: the conversation over Sloane's chip`)
                const inner = await p.eval(TALK_INNER)
                if (!inner || !inner.every((r) => r && r.t >= panel.t - 1 && r.b <= panel.b + 1)) large.push(`${what}: the field or Send is not wholly in the panel ${JSON.stringify({ panel, inner })}`)
                await micTalking(what, L.mic, panel, L.w, L.h, large, L.minimap)
              }
            }
            if (footBefore) await p.eval(`document.documentElement.style.setProperty('--hud-foot', ${JSON.stringify(footBefore)})`)
            else await p.eval(`document.documentElement.style.removeProperty('--hud-foot')`)
            await p.eval(`window.__SIM__.talk(null)`)
            await p.waitFor(`!document.querySelector('[data-talk="panel"]')`, 5_000).catch(() => large.push(`${at}: the conversation did not close`))
            if ((await p.eval(TALK_PILL))?.hidden) large.push(`${at}: Sloane's chip did not come back`)
            await micBack(at, L.mic, large)
          }
        }
        if (zoomBefore) await p.eval(`document.documentElement.style.setProperty('--ui-zoom', ${JSON.stringify(zoomBefore)})`)
        else await p.eval(`document.documentElement.style.removeProperty('--ui-zoom')`)
        await p.b.send('Emulation.setDeviceMetricsOverride', { width: IPHONE.width, height: IPHONE.height, deviceScaleFactor: 1, mobile: true, screenOrientation: { type: 'landscapePrimary', angle: 90 } })
        await p.frames(3)
        check(large.length === 0, 'phone: at 200 % and 150 % text, upright and sideways, Sloane\'s chip is on screen and the conversation stands on screen clear of every control, of Sloane\'s chip, and of the stick held upright and wherever the band between the thumbs holds 10 rem; the microphone\'s badge stays in view and a tap away (in its corner, or in the panel\'s head only while the panel lies over the minimap) and goes back after; its field and Send in view with nothing, two and three caption lines at the foot', large.slice(0, 24).join('; '))
      }
      // The Menu's Text size changed during a conversation, held sideways. At 200 % the panel lies over the minimap and
      // the microphone's badge stands in its head; at a smaller text size it stands clear of the minimap, and the badge
      // stayed in its head until Done, the minimap's corner empty (at 667x375 from 200 % to 100 %, 125 % or 150 %, and at
      // 568x320): held sideways the panel's place keeps its name at any text size. TalkLayer.tsx asks afresh as the text
      // size changes, as it does for a window that changes size. The Menu's own Text size item, which leaves the
      // conversation open.
      {
        const zoomNow = () => p.eval(`getComputedStyle(document.documentElement).getPropertyValue('--ui-zoom').trim()`)
        const menuShut = () => p.waitFor(`!document.querySelector('[role="menu"]')`, 5_000).then(() => true, () => false)
        // The Text size item, tapped until the text is at `pct` (it keeps the sheet open), then the sheet shut.
        const textVia = async (pct) => {
          if (!(await openMenu())) return false
          for (let i = 0; i < 6 && (await zoomNow()) !== String(pct / 100); i++) {
            if (!(await tapItem('Text size'))) break
            await p.frames(2)
          }
          const at = await menuAt()
          if (at) await tapAt(at, 24)
          await menuShut()
          await p.frames(3)
          return (await zoomNow()) === String(pct / 100)
        }
        // The panel, the minimap and the microphone's badge: in the panel's head, or in the minimap's corner, and whether a
        // tap at its centre reaches it.
        const MIC_SPOT = `(() => { const box = (e) => { if (!e) return null; const r = e.getBoundingClientRect(); return { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom) } }
          const map = box(document.querySelector('[data-hud="minimap"]')), m = ${TALK_MIC}
          return { panel: box(document.querySelector('[data-talk="panel"]')), map, mic: m && { inPanel: m.inPanel, hit: m.hit, inMap: !!map && m.l >= map.l - 1 && m.r <= map.r + 1 && m.t >= map.t - 1 && m.b <= map.b + 1 } } })()`
        // A panel at rest: there, with no animation running. On a software adapter frames can come seconds apart (up to
        // 3.1 s seen in this container, with the entrance's transitions still at their start), so the wait is long.
        const rested = () => p.waitFor(`(() => { const e = document.querySelector('[data-talk="panel"]'); return !!e && e.getAnimations().length === 0 })()`, 20_000).then(() => true, () => false)
        // Where the badge stands for the panel's place: in its head while it lies over the minimap, else in the corner.
        const judged = (s) => !s.panel ? 'no conversation' : !s.mic ? 'no badge' : !s.mic.hit ? 'a tap does not reach the badge'
          : touches(s.panel, s.map) ? (s.mic.inPanel ? '' : 'the badge under the panel') : s.mic.inPanel ? 'the badge in the panel\'s head, the panel clear of the minimap' : s.mic.inMap ? '' : 'the badge not in the minimap\'s corner'
        const textBad = [], textAt = []
        for (const [width, height, from, to] of [[667, 375, 200, 100], [568, 320, 200, 125]]) {
          const at = `${width}x${height} from ${from} % to ${to} %`
          await p.b.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: true, screenOrientation: { type: 'landscapePrimary', angle: 90 } })
          await p.frames(3)
          if (!(await textVia(from))) { textBad.push(`${at}: the Menu's Text size did not reach ${from} %`); continue }
          await p.eval(`window.__SIM__.talk('open')`)
          if (!(await rested())) { textBad.push(`${at}: the conversation did not open`); continue }
          await p.frames(4)
          const before = await p.eval(MIC_SPOT)
          if (judged(before)) textBad.push(`${at}: at ${from} % ${judged(before)} ${JSON.stringify(before)}`)
          else if (!before.mic.inPanel) textBad.push(`${at}: at ${from} % the panel no longer lies over the minimap, so this asks nothing ${JSON.stringify(before)}`)
          if (!(await textVia(to))) textBad.push(`${at}: the Menu's Text size did not reach ${to} %`)
          else {
            await rested()
            await p.frames(4)
            const after = await p.eval(MIC_SPOT)
            if (judged(after)) textBad.push(`${at}: at ${to} % ${judged(after)} ${JSON.stringify(after)}`)
            else if (after.mic.inPanel) textBad.push(`${at}: at ${to} % the panel still lies over the minimap, so this asks nothing ${JSON.stringify(after)}`)
            else textAt.push(`${at}: panel ${after.panel.l}..${after.panel.r} x ${after.panel.t}..${after.panel.b}, badge in the corner`)
          }
          await p.eval(`window.__SIM__.talk(null)`)
          await p.waitFor(`!document.querySelector('[data-talk="panel"]')`, 5_000).catch(() => textBad.push(`${at}: the conversation did not close`))
        }
        if (!(await textVia(100))) textBad.push('the Menu\'s Text size did not go back to 100 %')
        await p.b.send('Emulation.setDeviceMetricsOverride', { width: IPHONE.width, height: IPHONE.height, deviceScaleFactor: 1, mobile: true, screenOrientation: { type: 'landscapePrimary', angle: 90 } })
        await p.frames(3)
        check(textBad.length === 0, 'phone: held sideways (667x375 from 200 % to 100 %, 568x320 from 200 % to 125 %), the Menu\'s Text size changed during a conversation leaves it open, the microphone\'s badge in the panel\'s head while the panel lies over the minimap and back in the minimap\'s corner, a tap away, once it stands clear', (textBad.length ? textBad : textAt).join('; '))

        // Conversations opened at 200 % text (the Menu's Text size) from someone offered, so the HUD's Talk chip leaves its
        // foot as each opens: three upright (375x812) and three sideways (667x375), the last of each with captions coming
        // and going at the foot while it stands (1, 2, 3, 1, none and 3 lines). No error event may reach the window: upright,
        // each opening reported a ResizeObserver loop (TalkLayer.tsx drew its answer from an observer's callback, and with it
        // the HUD's newest snapshot, the chip gone from the foot and the panel grown inside the observers' turn), and each
        // caption that changed the foot's height did too (the HUD published its foot from its own observer, and the panel,
        // observed and a shallower box, changed height with it).
        const loopBad = [], loopAt = []
        for (const [width, height] of [[375, 812], [667, 375]]) {
          const at = `${width}x${height} at 200 %`
          await p.b.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: true, screenOrientation: height > width ? { type: 'portraitPrimary', angle: 0 } : { type: 'landscapePrimary', angle: 90 } })
          await p.frames(3)
          if (!(await textVia(200))) { loopBad.push(`${at}: the Menu's Text size did not reach 200 %`); continue }
          const mark = await p.windowErrorMark()
          let opened = 0, chips = 0, over = 0
          for (let i = 0; i < 3; i++) {
            await p.eval(`window.__SIM__.talk('near')`)
            if (await p.waitFor(TALK_CHIP, 10_000).catch(() => null)) chips++
            await p.eval(`window.__SIM__.talk('open')`)
            if (await rested()) opened++
            await p.frames(4)
            if ((await p.eval(TALK_MIC))?.inPanel) over++
            if (i === 2) {
              for (const n of [1, 2, 3, 1, 0, 3]) {
                await p.eval(captionLines(n))
                await p.frames(6)
              }
              await p.eval(CAPTIONS_OFF)
              await p.frames(3)
            }
            await p.eval(`window.__SIM__.talk(null)`)
            await p.waitFor(`!document.querySelector('[data-talk="panel"]')`, 5_000).catch(() => {})
            await p.frames(4)
          }
          const errs = await p.windowErrors(mark)
          if (chips < 3 || opened < 3) loopBad.push(`${at}: the Talk chip showed ${chips} and the conversation opened ${opened} of 3 times`)
          if (errs.length) loopBad.push(`${at}: ${errs.length} error events (${[...new Set(errs)].join(' | ')})`)
          else loopAt.push(`${at}: opened 3 times, the badge in the panel's head ${over} of them, captions at the foot during the last, no error event`)
        }
        if (!(await textVia(100))) loopBad.push('the Menu\'s Text size did not go back to 100 %')
        await p.b.send('Emulation.setDeviceMetricsOverride', { width: IPHONE.width, height: IPHONE.height, deviceScaleFactor: 1, mobile: true, screenOrientation: { type: 'landscapePrimary', angle: 90 } })
        await p.frames(3)
        check(loopBad.length === 0, 'phone: at 200 % text, upright (375x812) and sideways (667x375), conversations opened from the Talk chip, one with captions coming and going at the foot while it stands, leave no error event in the page (no ResizeObserver loop)', (loopBad.length ? loopBad : loopAt).join('; '))
      }
      const talkErrors = await p.windowErrors(talkMark)
      check(talkErrors.length === 0, 'phone: no error event reaches the page through the conversations\' steps (every view on foot, 200 % and 150 % text, the Menu\'s Text size during one, the openings at 200 %): no ResizeObserver loop', `${talkErrors.length} error events${talkErrors.length ? `: ${[...new Set(talkErrors)].slice(0, 4).join(' | ')}` : ''}`)
      // The Menu opens with the other thumb on the stick, as Ping and Run do (a browser makes no click of a tap then).
      const mAt = await menuAt()
      if (mAt) {
        await p.touch('touchStart', [[100, H - 100, 20]])
        await p.touch('touchStart', [[100, H - 100, 20], [mAt[0], mAt[1], 21]])
        await p.touch('touchMove', [[100, H - 100, 20]])
        const opened = await p.waitFor(`!!document.querySelector('[role="menu"]')`, 5_000).then(() => true, () => false)
        await p.touch('touchEnd', [])
        check(opened, 'phone: the Menu opens with the other thumb holding the stick')
        await tapAt(mAt, 22)
        await p.waitFor(`!document.querySelector('[role="menu"]')`, 5_000).catch(() => {})
      }

      // A field on a touch screen reads at 16 px whatever its own size, so Safari does not zoom into it.
      const px = await p.eval(`(() => { const i = document.createElement('input'); i.className = 'text-[12px]'; document.body.append(i); const f = getComputedStyle(i).fontSize; i.remove(); return f })()`)
      check(px === '16px', 'phone: a 12 px text field reads at 16 px on a touch screen', px)
      // A mouse moving over a phone (a touch-first screen) leaves the touch overlay where it is.
      await p.mouse('mouseMoved', 300, 200)
      await p.mouse('mouseMoved', 340, 210)
      await p.frames(2)
      check((await p.snap()).touch === true, 'phone: a mouse moving over a touch-first screen keeps the touch controls')

      // Driving, held upright: the car's Ping, Reset and Exit car stay clear of the stick's zone.
      const car = await p.eval(nearestCarParked(0))
      let inCar = false
      if (car >= 0) {
        await p.waitFor(`Math.abs(window.__SIM__.engine.sim.state.poses[${car} * 28 + 8]) < 0.2`, 60_000).catch(() => {})
        for (const [ox, oz] of SIDES) {
          await p.eval(`(() => { const P = window.__SIM__.engine.sim.state.poses; window.__SIM__.teleport(P[${car} * 28] + ${ox}, P[${car} * 28 + 2] + ${oz}) })()`)
          if (await p.waitFor('window.__SIM__.snapshot().input.nearVehicle', 15_000).then(() => true, () => false)) break
        }
        const enter = await p.waitFor(`(() => { const b = [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Enter car'); if (!b) return null; const r = b.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] })()`, 10_000).catch(() => null)
        if (enter) {
          await tapAt(enter, 8)
          inCar = await p.waitFor(`window.__SIM__.snapshot().input.mode === 'vehicle'`, 20_000).then(() => true, () => false)
        }
      }
      check(inCar, 'phone: the Enter car button enters the nearest car')
      if (inCar) {
        await layouts('driving')
        // A pad paired with the phone: its glyphs show, the touch buttons stay, and so does the layout around them.
        await p.eval(`window.__smokePad.connect(0)`)
        await p.eval(`window.__smokePad.set([0, 0, 0.6, 0])`)
        await p.frames(4)
        await p.eval(`window.__smokePad.set([0, 0, 0, 0])`)
        await p.frames(2)
        const glyphs = await p.eval(`window.__SIM__.snapshot().supplier.glyphs`)
        check(glyphs !== 'touch' && (await p.snap()).touch === true, 'phone: a paired pad shows its glyphs and the touch buttons stay', glyphs)
        await layouts('driving with a paired pad', [[874, 402], [752, 280], [667, 325]])
        await p.b.send('Emulation.setDeviceMetricsOverride', { width: IPHONE.height, height: IPHONE.width, deviceScaleFactor: 1, mobile: true, screenOrientation: { type: 'portraitPrimary', angle: 0 } })
        await p.frames(3)
        const boxes = await p.eval(`(() => {
          const box = (e) => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom } }
          const zone = [...document.querySelectorAll('div[aria-hidden]')].find((d) => d.style.width === '184px' && d.style.height === '184px')
          const buttons = ['Ping', 'Reset', 'Exit car'].map((t) => [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === t))
          return zone && buttons.every(Boolean) ? { zone: box(zone), buttons: buttons.map(box) } : null })()`)
        const clear = !!boxes && boxes.buttons.every((b) => b.l >= boxes.zone.r || b.b <= boxes.zone.t)
        check(clear, 'phone: held upright while driving, Ping, Reset and Exit car stay clear of the stick', JSON.stringify(boxes))
        await p.shot('phone-portrait')
      }
      await p.shot('phone')
      p.health('phone')
    } finally { await p.b.close() }
  },

  /**
   * Every control action the city names (glyphs.ts ControlAction), pressed from every input family, and what each
   * press did read back from the city (pressEveryControl): the keyboard and mouse and then a gamepad on a desktop,
   * touch on an iPhone lying down, touch on an Android phone held upright. The other scenarios press what their own
   * subject needs; this one is the list, so a control that stops answering in one family fails here by its name.
   * All of it is this one Chrome with injected events: the pad is a script in place of the browser's gamepad list,
   * the phones are a user agent, a screen and touch emulation, and the microphone is Chrome's own fake device.
   */
  async controls(chrome, origin) {
    const foot = `window.__SIM__.snapshot().input.mode === 'foot'`
    let p = await open(chrome, { args: FAKE_MIC })
    try {
      await p.goto(`${origin}/?${LIGHT}`)
      await p.booted()
      // Sloane's name question takes the keyboard once the veil has gone (the desktop scenario says why): skipped first.
      if (await p.waitFor(`!document.querySelector('.boot-veil') && document.activeElement?.getAttribute('aria-label') === 'Your name'`, 30_000).then(() => true, () => false)) await p.tap('Escape', 'Escape', 27)
      // A click on the city captures the mouse (input.ts capturePointer; this headless Chrome grants the lock), and the
      // captured mouse turns the head with no button held, which is how a desktop player looks. The drag is the
      // routine's own look.
      const city = await p.eval(BARE_CITY) ?? [480, 150]
      await p.mouse('mousePressed', city[0], city[1], 1)
      await p.mouse('mouseReleased', city[0], city[1])
      const captured = await p.waitFor(`document.pointerLockElement?.tagName === 'CANVAS' && window.__SIM__.engine.input.locked === true`, 10_000).then(() => true, () => false)
      const c0 = await p.eval(CTL.at)
      for (let i = 1; i <= 6; i++) await p.mouse('mouseMoved', city[0] + i * 20, city[1])
      await p.frames(2)
      const c1 = await p.eval(CTL.at)
      check(captured && Math.abs(turn(c0.yaw, c1.yaw)) > 0.05, 'controls: keys: a click on the city captures the mouse, and the captured mouse turns the head with no button held', `captured ${captured}, ${turn(c0.yaw, c1.yaw).toFixed(3)} rad`)
      await pressEveryControl(p, 'keys', keysFamily(p))
      // Out of the car and on foot again before the pad takes its turn.
      await p.tap('KeyE', 'e', 69)
      await p.waitFor(foot, 30_000).catch(() => {})
      await p.eval('window.__smokePad.connect()')
      await p.frames(2)
      await pressEveryControl(p, 'pad', padFamily(p))
      await p.shot('controls-desktop')
      p.health('controls, a desktop')
    } finally { await p.b.close() }

    p = await open(chrome, { mobile: true, args: FAKE_MIC })
    try {
      await p.goto(`${origin}/?${LIGHT}`)
      await p.booted()
      await pressEveryControl(p, 'iPhone touch', touchFamily(p, 'iPhone'))
      await p.shot('controls-iphone')
      p.health('controls, an iPhone')
    } finally { await p.b.close() }

    p = await androidPhone(chrome, FAKE_MIC)
    try {
      await p.goto(`${origin}/?${LIGHT}`)
      await p.booted()
      await pressEveryControl(p, 'Android touch', touchFamily(p, 'Android'))
      await p.shot('controls-android')
      // The sound check, run through on this page because its microphone is open (the fake device): all six steps.
      await soundChecked(p, 'controls (Android)')
      p.health('controls, an Android phone')
    } finally { await p.b.close() }
  },

  /**
   * A window larger than 1920 by 1080 (07_Execute_Actions/screenFit.ts): the interface is laid out as on 1920 by 1080
   * and enlarged by the screen's fit, so on a 1440p, ultrawide, 4K or 5K screen it keeps the share of the picture it
   * has at 1080p instead of shrinking into a corner. One desktop page is resized in place with the first walk's card,
   * Sloane's card and the HUD up: the fit the page set at each of eight sizes; at twice the base every box against
   * its own box at 1920 by 1080 (a line set in tabular figures and each box inside it by top and height alone; the
   * minimap, a canvas, by its width among the named parts); there and at the other sizes above the base the six
   * named parts' widths; the named parts there and on screen at all of them; a conversation at 4K; then the console,
   * which is no zoomed overlay: its place in its output, its height and its text; and the text size on top. A second
   * page is a desktop with a touch screen that large (a Windows user agent, so the page profiles it as no phone): the
   * touch controls keep their size in CSS pixels (they are not enlarged: the page cannot tell a larger screen from a
   * denser one, and on a larger one a finger is no larger), the page's own judge passes their layout, and the stick
   * walks.
   * What it is not: a window's size set through the browser's device emulation in one Chrome on Linux, the city drawn
   * at a quarter of its resolution each way (a sixteenth of its pixels) so a software GPU manages 4K; no real
   * monitor, no display scaling by a system, no zoom of the browser's own, no furnishing card or other card than
   * those named, and no television (a TV is not told from a monitor of its size).
   */
  async bigscreen(chrome, origin) {
    const url = `${origin}/?debug&onboarding=0&crowd=512&cars=8&scale=0.25&cinema=0&audio=0`
    // [width, height, the fit screenFit.ts gives it]: twice the base, where every box is the base's doubled; the
    // other sizes above the base, where each named part is the fit times as wide; and three the fit leaves alone.
    const WHOLE = [3840, 2160, 2]
    const SCALED = [[2560, 1440, 1.333], [5120, 2880, 2.666], [3440, 1440, 1.333]]
    const PLAIN = [[1440, 2560, 1], [2560, 1080, 1], [1366, 768, 1]]
    const named = (w, h) => `${w}x${h}`
    let p = await open(chrome, { width: 1920, height: 1080 })
    try {
      const size = (width, height) => p.b.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false })
      /** The window set to `width` by `height` and read once the page's fit has followed it and two readings agree. */
      const take = async (width, height, fit, zoom = fit) => {
        await size(width, height)
        await p.waitFor(`innerWidth === ${width} && innerHeight === ${height} && getComputedStyle(document.documentElement).getPropertyValue('--ui-zoom').trim() === '${zoom}'`, 15_000).catch(() => {})
        let last = null
        for (let i = 0; i < 8; i++) {
          await p.frames(3)
          const now = await p.eval(FIT_BOXES)
          if (last && last.sig === now.sig && last.geo === now.geo) return now
          last = now
        }
        return last
      }
      await p.goto(`${url}&tutorial=1`)
      await p.booted()
      const walkCard = await p.waitFor(`!!document.querySelector('[data-walk-show]')`, 30_000).then(() => true, () => false)
      let base = await take(1920, 1080, 1)
      const font = await fitFont(p)
      const lacking = fitMissing(base)
      check(walkCard && lacking.length === 0, `bigscreen: the first walk's card, Sloane's card and the HUD are up at 1920x1080`,
        lacking.length ? `not there, or there twice: ${lacking.join(', ')}` : `first walk ${walkCard}, stage ${await p.eval('window.__SIM__.walk()')}, ${base.parts.map((x) => x.name).join(', ')}; words drawn in ${font}`)

      // The fit at each size; at twice the base every box against the base's; at the other sizes the named parts.
      // A window of the base's size or more holds all six named parts; a smaller one the HUD's four at the least.
      const fits = [], held = [], off = [], wrongFit = []
      const seen = (w, h, fit, at) => {
        fits.push(`${named(w, h)} ${at.zoom}`)
        held.push(`${named(w, h)}: ${at.parts.length}`)
        if (at.zoom !== String(fit)) wrongFit.push(`${named(w, h)} has ${at.zoom}, not ${fit}`)
        off.push(...fitOff(at).map((x) => `${named(w, h)}: ${x}`))
        const none = fitMissing(at, w >= 1920 && h >= 1080 ? FIT_NAMED : FIT_HUD)
        if (none.length) off.push(`${named(w, h)}: not there, or there twice: ${none.join(', ')} (found ${at.parts.map((x) => x.name).join(', ')})`)
      }
      seen(1920, 1080, 1, base)
      let big = await take(...WHOLE)
      // The same view both times (its elements, their marks and words), or both are read again: a card that changed
      // in between is no difference of size. The first walk changes twice for a visitor who stands still: after 8 s
      // it lends a hand (a box more), after 20 s Sloane's line becomes her hint (other words, a line of text fewer).
      for (let i = 0; i < 3 && big.sig !== base.sig; i++) { base = await take(1920, 1080, 1); big = await take(...WHOLE) }
      seen(...WHOLE, big)
      const d = fitDiffers(base, big, WHOLE[2]), dw = fitWidths(base, big, WHOLE[2])
      check(big.sig === base.sig && d.bad.length === 0 && d.same >= 60 && dw.bad.length === 0 && dw.same.length === FIT_NAMED.length,
        `bigscreen: at 3840x2160 every box of the HUD, Sloane's card and the first walk's card is its box at 1920x1080, doubled (a line set in tabular figures and each box inside it by top and height alone), and each named part twice as wide`,
        (big.sig !== base.sig ? ['the view changed between the two readings, four times over', ...fitChanged(base, big)] : d.bad.length || dw.bad.length ? [...d.bad.slice(0, 6), ...dw.bad] : [`${d.same} boxes, ${dw.same.length} named parts`]).join('; ').slice(0, 900))
      await p.shot('bigscreen')
      const wide = [], wideAt = []
      for (const [w, h, fit] of SCALED) {
        const at = await take(w, h, fit)
        seen(w, h, fit, at)
        const m = fitWidths(base, at, fit)
        wideAt.push(`${named(w, h)}: ${m.same.length} parts`)
        if (m.same.length + m.bad.length !== FIT_NAMED.length) wide.push(`${named(w, h)}: ${m.same.length + m.bad.length} named parts to compare, not ${FIT_NAMED.length}`)
        wide.push(...m.bad.map((x) => `${named(w, h)}: ${x}`))
      }
      check(wide.length === 0, `bigscreen: at 2560x1440, 5120x2880 and an ultrawide 3440x1440 each named part (the microphone's pill, the progress and capture lines, the minimap, Sloane's card, the first walk's card) is as wide as at 1920x1080 times the screen's fit`,
        (wide.length ? wide : wideAt).join('; ').slice(0, 900))
      for (const [w, h, fit] of PLAIN) seen(w, h, fit, await take(w, h, fit))
      check(wrongFit.length === 0, 'bigscreen: the fit is 1 at 1366x768, 1920x1080, 2560x1080 and an upright 1440x2560, 1.333 at 2560x1440 and 3440x1440, 2 at 3840x2160, 2.666 at 5120x2880',
        (wrongFit.length ? wrongFit : fits).join('; '))
      check(off.length === 0, `bigscreen: at every size tried, 1366x768 to 5120x2880, ultrawide and upright, the HUD's four named parts are there, both cards too from 1920x1080 up, and every named part stands wholly on screen`,
        (off.length ? off : held).join('; ').slice(0, 900))

      // A conversation, the most layered view: at 4K its panel and transcript are the base's doubled.
      await size(1920, 1080)
      await p.eval(`window.__SIM__.talk('open')`)
      const talking = await p.waitFor(`(() => { const e = document.querySelector('[data-talk="panel"]'); return !!e && e.getAnimations().length === 0 })()`, 15_000).then(() => true, () => false)
      let tBase = await take(1920, 1080, 1), tBig = await take(3840, 2160, 2)
      for (let i = 0; i < 3 && tBig.sig !== tBase.sig; i++) { tBase = await take(1920, 1080, 1); tBig = await take(3840, 2160, 2) }
      const td = fitDiffers(tBase, tBig, 2), tOff = fitOff(tBig)
      check(talking && tBig.sig === tBase.sig && td.bad.length === 0 && td.same >= 60 && tOff.length === 0 && tBig.parts.some((x) => x.name === 'the conversation'),
        'bigscreen: with a conversation open, at 3840x2160 its panel and every other box are those of 1920x1080 doubled (lines in tabular figures as above), and the panel stands on screen',
        (tBig.sig !== tBase.sig ? ['the view changed between the two readings, four times over', ...fitChanged(tBase, tBig)] : td.bad.length || tOff.length ? [...td.bad.slice(0, 6), ...tOff] : [`${td.same} boxes`]).join('; ').slice(0, 900))
      await p.eval(`window.__SIM__.talk(null)`)
      await p.waitFor(`!document.querySelector('[data-talk="panel"]')`, 10_000).catch(() => {})

      // The console is no zoomed overlay: its text follows the fit, its box is 45 % of the window, and it stays at the
      // foot of its output through every change of size (Terminal.tsx: the box's observer).
      await size(1920, 1080)
      const cons = [], consAt = []
      if (await p.openConsole()) {
        await p.enter('help')
        await p.waitFor(`(() => { const s = document.querySelector('.r0-scroll'); return !!s && s.scrollHeight > s.clientHeight + 200 })()`, 15_000).catch(() => cons.push('help printed too little to scroll'))
        let line0 = 0
        for (const [w, h, fit] of [[1920, 1080, 1], [3840, 2160, 2], [2560, 1440, 1.333], [3440, 1440, 1.333], [1366, 768, 1], [3840, 2160, 2], [1920, 1080, 1]]) {
          const at = await take(w, h, fit)
          const c = at.console
          if (!c) { cons.push(`${named(w, h)}: no console`); continue }
          if (fit === 1 && w === 1920) line0 = c.line
          consAt.push(`${named(w, h)}: ${c.fromFoot} px from the foot, ${c.height} px tall, a line ${c.line} px`)
          if (Math.abs(c.fromFoot) > 2) cons.push(`${named(w, h)}: ${c.fromFoot} px from the foot of its output`)
          if (Math.abs(c.height - 0.45 * h) > 3) cons.push(`${named(w, h)}: ${c.height} px tall, not 45 % of ${h}`)
          if (line0 > 0 && Math.abs(c.line - line0 * fit) > 0.75) cons.push(`${named(w, h)}: a line ${c.line} px tall, not ${(line0 * fit).toFixed(1)}`)
          if (at.zoom !== String(fit)) cons.push(`${named(w, h)}: the fit is ${at.zoom}, not ${fit}`)
        }
        // The text size on top of the fit: 150 % at 4K is three times the base, and the named parts still stand on
        // screen (the layout is then a 1280x720 window's).
        await size(3840, 2160)
        const said = await p.command('access text 150', /text\s+150 %/)
        await p.tap('Escape', 'Escape', 27)
        await p.waitFor(`!document.querySelector('[aria-label$="Ring-0 terminal"][data-open]')`, 10_000).catch(() => {})
        const zoomed = await take(3840, 2160, 2, 3)
        const zOff = fitOff(zoomed), zNone = fitMissing(zoomed, FIT_HUD)
        check(!!said && zoomed.zoom === '3' && zOff.length === 0 && zNone.length === 0, `bigscreen: the text size multiplies the fit: access text 150 at 3840x2160 makes the zoom 3, the HUD's named parts there and every named part on screen`,
          `said ${!!said}, zoom ${zoomed.zoom}, ${zoomed.parts.map((x) => x.name).join(', ')}${zOff.length ? `; ${zOff.join('; ')}` : ''}${zNone.length ? `; not there: ${zNone.join(', ')}` : ''}`.slice(0, 700))
        if (await p.openConsole()) { await p.command('access text 100', /text\s+100 %/); await p.tap('Escape', 'Escape', 27) }
      } else cons.push('the tilde key did not open the console')
      check(cons.length === 0, 'bigscreen: the console stays at the foot of its output through every change of size, 45 % of the window tall, a line of its text enlarged by the fit', (cons.length ? cons : consAt).join('; ').slice(0, 900))
      await size(1920, 1080)
      await p.frames(3)
      const e = await p.snap()
      check(e.errors.length === 0, 'bigscreen: the engine recorded no error', e.errors.join(' | ').slice(0, 300))
      p.health('bigscreen, a desktop')
    } finally { await p.b.close() }

    // A touch screen that large on a desktop system (a touch monitor, a wall display): Chrome on Windows by its user
    // agent and client hints, with touch points. Left as Linux, a coarse pointer with touch profiles as a mobile device
    // (05_Observe_Environment/governor.ts profileDevice); as Windows it is a desktop that happens to be touched.
    p = await open(chrome, { width: 1920, height: 1080 })
    try {
      await p.b.send('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36',
        platform: 'Win32', userAgentMetadata: { platform: 'Windows', platformVersion: '15.0.0', architecture: 'x86', model: '', mobile: false } })
      await p.b.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 })
      const size = (width, height) => p.b.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false })
      await p.goto(url)
      await p.booted()
      const city = await p.eval(BARE_CITY) ?? [960, 300]
      await p.touch('touchStart', [[city[0], city[1], 9]])
      await p.touch('touchEnd', [])
      const touched = await p.waitFor(`window.__SIM__.snapshot().supplier.touch === true && !!document.querySelector('[data-touch-layout]')`, 15_000).then(() => true, () => false)
      // No phone: the page's own profile of this device is a desktop's.
      const profile = await p.eval('window.__SIM__.engine.profile')
      const desk = profile?.mobile === false
      const TOUCH = `(() => { const layer = document.querySelector('[data-touch-layout]'); if (!layer) return null
        const of = (e) => { const r = e.getBoundingClientRect(); return { name: e.getAttribute('data-touch'), l: Math.round(r.left), t: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) } }
        return { verdict: layer.getAttribute('data-touch-layout'), zoom: getComputedStyle(document.documentElement).getPropertyValue('--ui-zoom').trim(), w: innerWidth, h: innerHeight,
          controls: [...layer.querySelectorAll('[data-touch]')].map(of).filter((c) => c.w > 0 && c.h > 0) } })()`
      const touchAt = async (w, h, fit) => {
        await size(w, h)
        await p.waitFor(`innerWidth === ${w} && getComputedStyle(document.documentElement).getPropertyValue('--ui-zoom').trim() === '${fit}'`, 15_000).catch(() => {})
        await p.frames(4)
        return p.waitFor(`(() => { const t = ${TOUCH}; return t && t.verdict === 'valid' && t })()`, 10_000).catch(() => p.eval(TOUCH))
      }
      const t0 = await touchAt(1920, 1080, 1)
      const sizes = (t) => (t?.controls ?? []).filter((c) => c.name !== 'look' && c.name !== 'stick').map((c) => `${c.name} ${c.w}x${c.h}`).sort().join(', ')
      const wrong = []
      const walked = []
      for (const [w, h, fit] of [[2560, 1440, 1.333], [3840, 2160, 2]]) {
        const t = await touchAt(w, h, fit)
        if (!t) { wrong.push(`${named(w, h)}: no touch controls`); continue }
        if (t.verdict !== 'valid') wrong.push(`${named(w, h)}: the page judges its touch layout ${t.verdict}`)
        if (t.zoom !== String(fit)) wrong.push(`${named(w, h)}: the fit is ${t.zoom}, not ${fit}`)
        if (sizes(t) !== sizes(t0) || sizes(t) === '') wrong.push(`${named(w, h)}: the buttons are ${sizes(t)}; at 1920x1080 ${sizes(t0)}`)
        const offScreen = t.controls.filter((c) => c.l < -1 || c.t < -1 || c.l + c.w > w + 1 || c.t + c.h > h + 1)
        if (offScreen.length) wrong.push(`${named(w, h)}: off screen ${JSON.stringify(offScreen)}`)
        // The stick: a thumb down in its zone (bottom left), pushed up, held until the avatar has gone half a metre.
        const zone = t.controls.find((c) => c.name === 'stick')
        if (!zone) { wrong.push(`${named(w, h)}: no stick zone`); continue }
        const x = zone.l + zone.w / 2, y = zone.t + zone.h / 2
        const w0 = await p.snap()
        await p.touch('touchStart', [[x, y, 1]])
        for (let i = 1; i <= 5; i++) await p.touch('touchMove', [[x, y - i * 12, 1]])
        const went = await p.waitFor(`(() => { const a = window.__SIM__.engine.sim.state.avatar; return Math.hypot(a.x - ${w0.x}, a.z - ${w0.z}) > 0.5 })()`, 20_000).then(() => true, () => false)
        await p.touch('touchEnd', [])
        await p.frames(2)
        walked.push(`${named(w, h)}: ${dist(w0, await p.snap()).toFixed(2)} m`)
        if (!went) wrong.push(`${named(w, h)}: the stick walked ${walked[walked.length - 1]}`)
      }
      check(touched && desk && !!t0 && t0.verdict === 'valid' && wrong.length === 0,
        'bigscreen: on a desktop with a touch screen of 2560x1440 and of 3840x2160 the touch buttons keep the size they have at 1920x1080, the page judges their layout valid, and the stick walks the avatar',
        (wrong.length ? wrong : [`touch ${touched}, profiled ${JSON.stringify(profile)}`, sizes(t0), ...walked]).join('; ').slice(0, 900))
      await p.shot('bigscreen-touch')
      p.health('bigscreen, a touch screen')
    } finally { await p.b.close() }
  },

  async split(chrome, origin) {
    const p = await open(chrome)
    try {
      await p.goto(`${origin}/?${LIGHT}&players=2`)
      await p.booted()
      const views = await p.eval('window.__SIM__.snapshot().output.players?.count ?? 1')
      check(views === 2, 'split: ?players=2 cuts the screen in two', `${views} views`)
      const aa = await p.eval(AA_STATE)
      check(aa.renderer === 0 && aa.scene === 0 && aa.pipelines && aa.pipelines.msaa4 === 0, 'split: a device that is not a multisampling candidate splits at one sample', aaLine(aa))
      check(aa.ao === null && aa.pipelines.ao === 0, 'split: no post chain, so no ambient occlusion is built or compiled', aaLine(aa))
      // Seats go to the pads in turn: the first pad to appear takes player 2's seat, the next player 1's. A pad without
      // the standard mapping appears only once a face button wakes it (hal.ts), and that press does nothing more.
      await p.eval('window.__smokePad.connect(0)')
      await p.frames(2)
      await p.eval("window.__smokePad.connect(1, '')")
      await p.frames(4)
      const at = () => p.eval('(() => { const st = window.__SIM__.engine.sim.state; return { p1: st.avatars[0], p2: st.avatars[1], drivings: st.drivings.slice() } })()')
      const asleep = await at()
      await p.eval('window.__smokePad.set([0, -1, 0, 0], [], 1)')
      await p.frames(10)
      await p.eval('window.__smokePad.set([0, 0, 0, 0], [], 1)')
      check(dist(asleep.p1, (await at()).p1) < 0.05, 'split: a pad without the standard mapping moves nobody before a face button wakes it')
      await p.eval('window.__smokePad.set([0, 0, 0, 0], [0], 1)')
      await p.frames(2)
      await p.eval('window.__smokePad.set([0, 0, 0, 0], [], 1)')
      await p.frames(2)
      const a0 = await at()
      await p.eval('window.__smokePad.set([0, -1, 0, 0], [], 1)')
      await p.frames(10)
      await p.eval('window.__smokePad.set([0, 0, 0, 0], [], 1)')
      await p.frames(2)
      const a1 = await at()
      check(dist(a0.p1, a1.p1) > 0.5, 'split: a pad without the standard mapping walks player 1 (read by position)', `${dist(a0.p1, a1.p1).toFixed(2)} m`)

      // Player 2's pad (seat 1): south beside a parked car enters it for player 2, and again leaves it. A press is one
      // frame's edge: the release must be seen before the next press counts.
      const padTap = async (button) => {
        await p.eval(`window.__smokePad.set([0, 0, 0, 0], [${button}], 0)`)
        await p.frames(2)
        await p.eval('window.__smokePad.set([0, 0, 0, 0], [], 0)')
        await p.frames(2)
      }
      const car = await p.eval(nearestCarParked(1))
      let entered = false
      if (car >= 0) {
        await p.waitFor(`Math.abs(window.__SIM__.engine.sim.state.poses[${car} * 28 + 8]) < 0.2`, 60_000).catch(() => {})
        for (const [ox, oz] of SIDES) {
          await p.eval(`(() => { const P = window.__SIM__.engine.sim.state.poses; window.__SIM__.sim.send({ c: 'teleport', x: P[${car} * 28] + ${ox}, z: P[${car} * 28 + 2] + ${oz}, player: 1 }) })()`)
          await p.frames(4)
          await padTap(0)
          entered = await p.waitFor(`window.__SIM__.engine.sim.state.drivings[1] === ${car}`, 5_000).then(() => true, () => false)
          if (entered) break
        }
      }
      const d = await at()
      check(entered && d.drivings[0] === -1, 'split: player 2\'s pad enters a car for player 2, not player 1', JSON.stringify(d.drivings))
      if (entered) {
        await padTap(0)
        const out = await p.waitFor('window.__SIM__.engine.sim.state.drivings[1] === -1', 20_000).then(() => true, () => false)
        check(out, 'split: and leaves it again')
      }
      const e = await p.snap()
      check(e.errors.length === 0, 'split: the engine recorded no error', e.errors.join(' | ').slice(0, 300))
      await p.shot('split')
      p.health('split')
    } finally { await p.b.close() }
    // ?msaa=1 with the screen split: the post chain is off, so the renderer's own frame takes the 4 samples (its
    // framebuffer target, both views drawn into it), and no scene pass is multisampled or compiled with two targets.
    const m = await open(chrome)
    try {
      await m.goto(`${origin}/?${LIGHT}&players=2&msaa=1`)
      await m.booted()
      await m.frames(3)
      const views = await m.eval('window.__SIM__.snapshot().output.players?.count ?? 1')
      const aa = await m.eval(AA_STATE)
      check(views === 2 && aa.renderer === 4 && aa.scene === 0 && aa.post === false && aa.pipelines && aa.pipelines.msaa4 > 0 && aa.pipelines.twoTargets === 0 && aa.errors.length === 0,
        'split: ?msaa=1 draws both views 4 samples a pixel on the renderer\'s own frame, and validates', `${views} views, ${aaLine(aa)}`)
      await m.shot('split-msaa')
      m.health('split (?msaa=1)')
    } finally { await m.b.close() }
  },

  async file(chrome) {
    const p = await open(chrome)
    try {
      await p.goto(`${pathToFileURL(DIST).href}?${LIGHT}`)
      await p.booted()
      const iso = await p.eval('globalThis.crossOriginIsolated === true')
      check(!iso, 'file: opened from disk the page is not cross-origin isolated (the private-buffer bridge)')
      const s = await p.snap()
      const f0 = s.crowdFrames
      const ran = await p.waitFor(`window.__SIM__.snapshot().process.crowdFrames > ${f0 + 2}`, 60_000).then(() => true, () => false)
      check(ran, 'file: the city runs from dist/index.html with no server')
      // No model runs in a page opened from disk: its origin is opaque, and Chromium refuses the runtime's worker (a
      // module worker made from a blob: URL) there. So ask file opens no picker and keeps nothing, and the runtime row
      // says why (the picker is still intercepted, so one that opened would be counted).
      await p.pickWith([tinyModel()])
      // By now the concierge has greeted, its name field holding the keyboard: skipped, so the tilde reaches the page.
      await p.eval(`[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Skip')?.click()`)
      check(await p.openConsole(), 'file: the tilde key opens the console')
      // The hardware readout on the software adapter: a desktop (no Peak candidate), six rows, the window's percentiles.
      const hw = await p.command('hardware', /^machine {3}/m)
      check(/^class {5}desktop {2}profile \w+ {2}start \d \w+ {2}tiers 0\.\.4$/m.test(hw ?? '') && /^lanes {5}512 simulated {2}\(\d+ default for a desktop, 60000 ceiling\)$/m.test(hw ?? '') && /^frames {4}p50 [\d.]+ ms {2}p95 [\d.]+ ms {2}p99 [\d.]+ ms {2}\(\d+ frames in [\d.]+ s\)$/m.test(hw ?? ''),
        'file: hardware names the desktop class, the page\'s 512 lanes and the governor\'s percentiles', (hw ?? '').split('\n').filter((l) => /^(class|lanes|frames) /.test(l.trim())).join(' | ').slice(0, 300))
      const kept = await p.command('ask file', KEPT, 60_000)
      check(p.choosers === 0 && FILE_PAGE.test(kept ?? '') && !/is kept in this page/.test(kept ?? ''),
        'file: ask file on a page opened from disk opens no picker, keeps nothing, and says a page opened from a file cannot run the model', `${p.choosers} picker(s); ${lastLine(kept)}`)
      await p.command('operator unlock', /unlocked/)
      await p.command('ask provider inpage', /provider\s+\S/)
      const status = await p.command('ask', /installed|ask: /, 60_000)
      const row = (status ?? '').split('\n').find((l) => /^\s*runtime\s/.test(l)) ?? ''
      check(FILE_PAGE.test(row) && !/runs it/.test(row) && /ask: a page opened from a file cannot start/.test(status ?? ''),
        'file: with the inpage provider chosen, the runtime row and ask say why the model cannot run here', `${row.trim().slice(0, 200)} | ${lastLine(status)}`)
      await p.shot('file')
      p.health('file')
    } finally {
      p.saveTranscript('file')
      await p.b.close()
    }
  },

  async ultra(chrome, origin) {
    const p = await open(chrome, { width: 640, height: 360 })
    try {
      await p.goto(`${origin}/?debug&onboarding=0&crowd=512&cars=8&scale=0.5&audio=0&quality=4`)
      await p.booted()
      await p.frames(3)
      const s = await p.snap()
      check(s.errors.length === 0, 'ultra: shadows, post and volumetrics compile and validate', s.errors.join(' | ').slice(0, 300))
      // The ambient occlusion at Ultra: twelve taps at full strength, its three passes drawn every frame on the two
      // pipelines the boot compiled.
      const ao0 = await p.eval(AA_STATE)
      await p.frames(3)
      const ao1 = await p.eval(AA_STATE)
      check(ao1.ao !== null && ao1.ao.on && ao1.ao.taps === 12 && ao1.ao.strength === 1 && ao1.pipelines.ao === 2 && ao1.pipelines.aoDraws > ao0.pipelines.aoDraws && ao1.errors.length === 0,
        'ultra: the ambient occlusion runs at twelve taps every frame, on the two pipelines compiled at boot', `${aaLine(ao1)}; ${ao1.pipelines.aoDraws - ao0.pipelines.aoDraws} draws in 3 frames`)
      await p.shot('ultra')
      // Peak pinned by hand for a few frames (any device may pin it): Ultra's sun shadows (240 m on the atlas of two 4096
      // cascades, 8192 wide, really allocated) with Peak's three-texel penumbra, 1.25 times the pixel ratio and detailed
      // bodies to 90 m, every pipeline still validating; Ultra back after.
      // By now the concierge has greeted, its name field holding the keyboard: skipped, so the tilde reaches the page.
      await p.eval(`[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Skip')?.click()`)
      check(await p.openConsole(), 'ultra: the console opens')
      await p.command('quality 5', /tier 5 Peak \(fixed\)/)
      const map = await p.waitFor('window.__SIM__.engine.world.sun.shadow.map?.width === 8192 && window.__SIM__.engine.world.sun.shadow.radius === 3', 60_000).then(() => true, () => false)
      await p.frames(3)
      const pk = await p.eval(PEAK_STATE)
      check(map && pk.mapSize === 4096 && pk.mapWidth === 8192 && pk.cascades === 2 && pk.far === 240 && pk.radius === 3 && Math.abs(pk.ratio - 0.625) < 1e-9 && pk.lod === 90 && pk.errors.length === 0,
        'ultra: Peak pinned draws the sun\'s shadows to 240 m on the 8192-wide atlas of two 4096 cascades with a three-texel penumbra, at 1.25 times the pixel ratio, and validates', JSON.stringify(pk))
      const aoPeak = await p.eval(AA_STATE)
      check(aoPeak.ao !== null && aoPeak.ao.on && aoPeak.ao.taps === 16 && aoPeak.pipelines.ao === 2, 'ultra: Peak takes sixteen occlusion taps, with nothing compiled', aaLine(aoPeak))
      // The console cleared first (as command() waits for it), so the only Peak left on the page is the HUD's.
      await p.enter('clear')
      await p.waitFor(`(${CONSOLE_LOG}?.innerText ?? '').trim() === ''`, 10_000).catch(() => {})
      check(await p.eval(`document.body.innerText.includes('Peak')`), 'ultra: the HUD shows Peak')
      await p.shot('ultra-peak')
      await p.command('quality 4', /tier 4 Ultra \(fixed\)/)
      await p.frames(3)
      const back = await p.eval(PEAK_STATE)
      check(back.mapSize === 4096 && back.far === 240 && back.radius === 2.5 && Math.abs(back.ratio - 0.5) < 1e-9 && back.lod === 45,
        'ultra: Ultra again gives the penumbra and the pixel ratio back', JSON.stringify(back))
      p.saveTranscript('ultra')
      p.health('ultra')
    } finally { await p.b.close() }
    // ?msaa=1 at Ultra under the cinema camera: the scene pass draws colour and velocity 4 samples a pixel, the sun
    // shafts read its multisampled depth, and the chain is built once at 4 (no two-target pipeline at one sample); tier
    // changes across the post chain's range compile nothing at one sample, and ghost view and rain mode validate.
    const m = await open(chrome, { width: 640, height: 360 })
    try {
      await m.goto(`${origin}/?debug&onboarding=0&crowd=512&cars=8&scale=0.5&audio=0&quality=4&msaa=1`)
      await m.booted()
      await m.frames(3)
      const aa = await m.eval(AA_STATE)
      check(aa.scene === 4 && aa.renderer === 0 && aa.pipelines && aa.pipelines.msaa4 > 0 && aa.pipelines.twoTargets > 0 && aa.pipelines.twoTargets1x === 0 && aa.errors.length === 0,
        'ultra: ?msaa=1 multisamples the scene pass (colour and velocity at 4x, nothing of it at 1x), and the chain validates', aaLine(aa))
      // The ambient occlusion reads the multisampled depth (its first sample, loaded without a sampler): a shader the
      // browser refused would have rebuilt the chain at one sample (scene 0x above).
      check(aa.ao !== null && aa.ao.on && aa.ao.taps === 12 && aa.pipelines.ao === 2, 'ultra: ?msaa=1: the ambient occlusion runs on the multisampled depth', aaLine(aa))
      await m.shot('ultra-msaa')
      await m.eval(`[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Skip')?.click()`)
      check(await m.openConsole(), 'ultra: the console opens (?msaa=1)')
      const before = aa.pipelines.render
      // Over a few frames on each tier: whether the occlusion's passes ran (draws counted) and what it was set to.
      const drawsOver = async (frames) => {
        const a = await m.eval(AA_STATE)
        await m.frames(frames)
        const b = await m.eval(AA_STATE)
        return { state: b, draws: b.pipelines.aoDraws - a.pipelines.aoDraws }
      }
      await m.command('quality 1', /tier 1 Low \(fixed\)/)
      await m.frames(3)
      const low = await drawsOver(2)
      check(low.draws === 0 && low.state.ao.on === false && low.state.ao.strength === 0, 'ultra: Low skips the ambient occlusion\'s passes and applies none', `${aaLine(low.state)}; ${low.draws} draws in 2 frames`)
      await m.command('quality 5', /tier 5 Peak \(fixed\)/)
      await m.frames(3)
      const peak = await drawsOver(2)
      check(peak.draws > 0 && peak.state.ao.on && peak.state.ao.taps === 16, 'ultra: Peak runs it again at sixteen taps', `${aaLine(peak.state)}; ${peak.draws} draws in 2 frames`)
      await m.command('quality 4', /tier 4 Ultra \(fixed\)/)
      await m.frames(3)
      const tiers = await m.eval(AA_STATE)
      check(tiers.errors.length === 0 && tiers.pipelines.twoTargets1x === 0, 'ultra: Low, Peak and Ultra again keep the multisampled chain: no error, nothing compiled at one sample', aaLine(tiers))
      check(tiers.ao.on && tiers.ao.taps === 12 && tiers.pipelines.ao === 2, 'ultra: and the ambient occlusion was never compiled again (its two pipelines)', aaLine(tiers))
      info('ultra: render pipelines compiled by the tier changes (?msaa=1)', `${tiers.pipelines.render - before}`)
      await m.eval('window.__SIM__.engine.setGhost(true)')
      await m.frames(3)
      await m.eval('window.__SIM__.engine.setGhost(false)')
      await m.frames(2)
      const dry = await m.eval(RAIN_STATE), dryLooks = await m.eval(AA_STATE)
      await m.eval('window.__SIM__.engine.setMatrix(true)')
      await m.frames(3)
      const rain = await drawsOver(2)
      const looks = rain.state
      // The falling code is particles (rainParticles.ts): one mesh, in the scene from the boot and hidden until the
      // mode is on, so the boot neither compiles nor draws it (on a software adapter its material in the boot's first
      // frame cost the GPU process well over a gigabyte). It draws the tier's budget while the mode is on.
      const wet = await m.eval(RAIN_STATE)
      check(dry.inScene && dry.shown === false && dry.on === false && dry.instances === 0 && dry.drawn === 0 && wet.shown === true && wet.on === true && wet.streams === 6144 &&
        wet.trail === 16 && wet.splash === 3 && wet.budget === 6144 * 19 && wet.instances === wet.budget && wet.drawn === wet.budget,
        'ultra: the falling code of rain mode is particles: none drawn with the mode off, the budget of the tier with it on', `${rainLine(dry)}; ${rainLine(wet)}`)
      // Its pipelines are built by the first switch, once: off and on again compiles nothing.
      const built = looks.pipelines.render - dryLooks.pipelines.render
      await m.eval('window.__SIM__.engine.setMatrix(false)')
      await m.frames(2)
      const off = await m.eval(RAIN_STATE)
      await m.eval('window.__SIM__.engine.setMatrix(true)')
      await m.frames(2)
      const again = await m.eval(AA_STATE), wetAgain = await m.eval(RAIN_STATE)
      check(built >= 1 && built <= 4 && off.shown === false && off.instances === 0 && wetAgain.instances === wetAgain.budget && again.pipelines.render === looks.pipelines.render && again.errors.length === 0,
        'ultra: rain mode builds its particles the first time it is switched on, and switching it again compiles nothing',
        `${built} render pipeline(s) built by the first switch (${dryLooks.pipelines.render} before, ${looks.pipelines.render} after), ${again.pipelines.render} after off and on again; ${rainLine(off)}`)
      check(looks.errors.length === 0 && looks.pipelines.twoTargets1x === 0, 'ultra: ghost view and rain mode validate over the multisampled scene', aaLine(looks))
      check(rain.draws === 0 && looks.ao.on === false && looks.ao.strength === 0, 'ultra: rain mode turns the ambient occlusion off', `${aaLine(looks)}; ${rain.draws} draws in 2 frames`)
      await m.shot('ultra-msaa-rain')
      m.saveTranscript('ultra-msaa')
      m.health('ultra (?msaa=1)')
    } finally { await m.b.close() }
  },

  async peak(chrome, origin) {
    const p = await bigDesktop(chrome)
    try {
      // SwiftShader's own timings never reach the governor: three's resolve is replaced, before the first frame, by one
      // that counts and gives none (STUB_RESOLVE).
      await p.b.send('Page.addScriptToEvaluateOnNewDocument', { source: STUB_RESOLVE })
      // ?fps=1: the governor holds a one-second frame, so SwiftShader's frames (outliers, counted at 250 ms) never read as
      // slow and no animation-frame rule moves the tier; ?cinema=0 removes the camera's. Only Peak's GPU rule acts here.
      await p.goto(`${origin}/?debug&onboarding=0&crowd=512&cars=8&scale=0.5&audio=0&cinema=0&fps=1`)
      await p.booted()
      const s = await p.eval(`(() => { const e = window.__SIM__.engine
        return { gpu: window.__SIM__.snapshot().process.gpu, memory: navigator.deviceMemory, cores: navigator.hardwareConcurrency,
          profile: e.profile, feature: e.gpu.device.features.has('timestamp-query'), stubbed: window.__smokeStubbed, state: ${PEAK_STATE} } })()`)
      check(s.stubbed === true, 'peak: the timing resolve is replaced before the first frame')
      check(s.gpu === 'nvidia / blackwell / NVIDIA GeForce RTX 5090' && s.memory === 8 && s.cores === 16, 'peak: the page sees the faked desktop (adapter, memory, threads)', `${s.gpu}, ${s.memory} GB, ${s.cores} threads`)
      check(JSON.stringify(s.profile) === JSON.stringify({ mobile: false, gpuClass: 'discrete', startTier: 4, lite: false }), 'peak: it profiles as a discrete desktop starting on Ultra, never above', JSON.stringify(s.profile))
      const st = s.state
      check(st.tier === 4 && st.label === 'Ultra' && st.auto === true && st.reason === '', 'peak: the governor starts it on Ultra in auto', JSON.stringify(st))
      // The same hardware, on a screen under 2560 × 1440: the boot multisamples the scene pass by itself (msaaCandidate).
      const aa = await p.eval(AA_STATE)
      check(aa.scene === 4 && aa.renderer === 0 && aa.pipelines && aa.pipelines.msaa4 > 0 && aa.errors.length === 0, 'peak: a high-end desktop starting on Ultra multisamples the scene pass without being asked', aaLine(aa))
      check(aa.ao !== null && aa.ao.on && aa.ao.taps === 12 && aa.pipelines.ao === 2, 'peak: and runs the ambient occlusion at Ultra\'s twelve taps', aaLine(aa))
      check(st.timestamps === s.feature, 'peak: three writes GPU timestamps exactly where the device has timestamp-query', `timestamps ${st.timestamps}, feature ${s.feature}`)
      info(`peak: SwiftShader's device ${s.feature ? 'has' : 'lacks'} timestamp-query`, s.feature ? 'the GPU rule is driven end to end' : 'the range stops at Ultra; the no-evidence path is checked')
      // As in ultra: a first visit's concierge may hold the keyboard in its name field; skipped, the tilde reaches the page.
      await p.eval(`[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Skip')?.click()`)
      check(await p.openConsole(), 'peak: the console opens')
      if (s.feature) {
        check(st.max === 5 && st.peak !== null && st.peak.off === false && st.peak.gpuMs === null, 'peak: with GPU timings a Peak candidate\'s automatic range reaches Peak, and no reading has reached the governor yet', `range ${st.min}..${st.max}, ${JSON.stringify(st.peak)}`)
        const read = await p.waitFor('window.__smokeResolves > 0', 30_000).then(() => true, () => false)
        check(read, 'peak: on Ultra in auto the engine resolves the GPU\'s timings for the governor')
        await p.command('quality 5', /tier 5 Peak \(fixed\)/)
        const auto = await p.command('quality auto', /tier 5 Peak \(auto\)/)
        check(!!auto, 'peak: auto keeps a pinned Peak on a range that reaches it', lastLine(auto))
        const map = await p.waitFor('window.__SIM__.engine.world.sun.shadow.map?.width === 8192 && window.__SIM__.engine.world.sun.shadow.radius === 3', 60_000).then(() => true, () => false)
        const at = await p.eval(PEAK_STATE)
        check(map && at.mapSize === 4096 && at.far === 240 && at.radius === 3 && Math.abs(at.ratio - 0.625) < 1e-9 && at.lod === 90, 'peak: Peak draws the sun\'s shadows to 240 m on the 8192-wide atlas with a three-texel penumbra, 1.25 times the pixel ratio and bodies to 90 m', JSON.stringify(at))
        const held = await p.eval(`(() => { window.__SIM__.engine.holdQuality(4); return ${PEAK_STATE} })()`)
        check(held.tier === 4 && held.reason === 'held' && held.held === 4 && held.mapSize === 4096 && held.far === 240 && held.radius === 2.5 && Math.abs(held.ratio - 0.5) < 1e-9,
          'peak: the in-page model\'s hold on the GPU brings Peak down to Ultra and gives the penumbra and the pixels back', JSON.stringify(held))
        await p.eval('window.__SIM__.engine.holdQuality(null)')
        await p.frames(10)
        const released = await p.eval(PEAK_STATE)
        check(released.tier === 4 && released.held === null && released.mapSize === 4096, 'peak: the release keeps Ultra: Peak is not allocated again at the end of an answer', JSON.stringify(released))
        await p.command('quality 5', /tier 5 Peak \(fixed\)/)
        await p.command('quality auto', /tier 5 Peak \(auto\)/)
        await p.eval('window.__smokeFeed = setInterval(() => window.__SIM__.engine.quality.governor.gpuSample(15, performance.now()), 50)')
        const down = await p.waitFor('window.__SIM__.engine.quality.governor.tier === 4', 60_000).then(() => true, () => false)
        const after = await p.eval(PEAK_STATE)
        check(down && after.reason === 'gpu busy' && after.mapSize === 4096 && after.far === 240 && after.radius === 2.5 && Math.abs(after.ratio - 0.5) < 1e-9,
          'peak: GPU readings over the limit bring Peak down to Ultra through the engine (gpu busy), with its penumbra and pixels', JSON.stringify(after))
        // The entry reading needs 24 readings since the calm stretch began, and on SwiftShader every new run of frames over
        // 250 ms moves that start (governor.ts sample, GOV.outlierMs), so the line may print the fed 15.0 or not yet a
        // reading. Either way the suffix is there with the untightened entry limit (a pinned-then-auto Peak is no failed
        // probe).
        const line = await p.command('quality', /tier 4 Ultra \(auto\) {2}scale 1\.00x {2}budget 1000\.0 ms {2}peak (?:15\.0|-)\/5\.0 ms/)
        check(!!line, 'peak: the quality line shows the Peak rule against the entry limit', lastLine(line))
        info('peak: the entry reading on the quality line', line && /peak 15\.0\//.test(line) ? 'the fed 15.0 ms' : 'not yet enough readings since the calm stretch began')
        await p.eval('clearInterval(window.__smokeFeed)')
      } else {
        check(st.max === 4 && st.peak === null, 'peak: without GPU timings the range stops at Ultra and there is no Peak rule', `range ${st.min}..${st.max}`)
        await p.eval('window.__smokeFeed = setInterval(() => window.__SIM__.engine.quality.governor.gpuSample(2, performance.now()), 50)')
        await p.frames(30)
        const still = await p.eval(`(() => ({ resolves: window.__smokeResolves, ...${PEAK_STATE} }))()`)
        check(still.resolves === 0 && still.tier === 4, 'peak: nothing is resolved, and readings fed by hand move nothing', JSON.stringify(still))
        await p.eval('clearInterval(window.__smokeFeed)')
        await p.command('quality 5', /tier 5 Peak \(fixed\)/)
        const auto = await p.command('quality auto', /tier 4 Ultra \(auto\)/)
        check(!!auto, 'peak: auto from a pinned Peak lands on Ultra where no GPU timings judge it', lastLine(auto))
        await p.frames(3)
        const back = await p.eval(PEAK_STATE)
        check(back.mapSize === 4096 && back.far === 240 && back.radius === 2.5 && Math.abs(back.ratio - 0.5) < 1e-9, 'peak: Ultra again gives the penumbra and the pixels back', JSON.stringify(back))
      }
      await p.shot('peak')
      p.saveTranscript('peak')
      p.health('peak')
    } finally { await p.b.close() }
  },

  async lite(chrome, origin) {
    const p = await androidPhone(chrome)
    try {
      // Not the light load: its crowd, cars and scale would stand in for the defaults this scenario is here to see.
      await p.goto(`${origin}/?debug&onboarding=0&audio=0`)
      await p.booted()
      const s = await p.eval(`(() => { const S = window.__SIM__, s = S.snapshot(), e = S.engine, g = e.quality.governor
        return { quality: s.quality, reason: g.reason, min: g.min, max: g.max, pedestrians: s.process.pedestrians, vehicles: s.process.vehicles,
          agents: e.sim.meta.agents, cars: e.sim.meta.count, craft: e.sim.meta.craft, rigSlots: e.sim.meta.rigSlots, gpu: s.process.gpu,
          post: e.quality.live.post, ratio: e.gpu.renderer.getPixelRatio(), dpr: window.devicePixelRatio, crowdFrames: s.process.crowdFrames,
          mobile: navigator.userAgentData && navigator.userAgentData.mobile, memory: navigator.deviceMemory, pipelines: window.__smokePipelines } })()`)
      check(s.gpu === 'arm / bifrost' && s.mobile === true && s.memory === 4 && s.dpr === ANDROID.dpr, 'lite: the page sees the faked phone (adapter, client hints, memory, pixel ratio)', `${s.gpu}, mobile ${s.mobile}, ${s.memory} GB, dpr ${s.dpr}`)
      const q = s.quality
      check(q.tier === -1 && q.label === 'Lite' && q.auto === true && q.lite === true, 'lite: the governor starts it at tier -1, labelled Lite, in auto with the lite profile', JSON.stringify(q))
      check(s.reason === '' && s.min === -1 && s.max === 0, 'lite: it started there (no step yet), and its automatic range is Lite..Minimal', `reason '${s.reason}', range ${s.min}..${s.max}`)
      check(s.agents === 2500 && s.pedestrians === 2499, 'lite: 2,500 pedestrians simulated (the profile\'s default)', `${s.agents} simulated, ${s.pedestrians} besides the player`)
      check(s.cars === 12 && s.vehicles === 12, 'lite: 12 cars (the profile\'s default)', `${s.cars} in the realm, ${s.vehicles} reported`)
      check(s.craft === 0 && s.rigSlots === 0, 'lite: no scheduled craft and no ragdoll rigs in the realm', `craft ${s.craft}, rig slots ${s.rigSlots}`)
      check(Math.abs(s.ratio - 0.5) < 1e-9, 'lite: the canvas draws at half the CSS pixel edge whatever the device pixel ratio', `pixel ratio ${s.ratio}`)
      check(s.post === false && s.pipelines && s.pipelines.render > 0 && s.pipelines.twoTargets === 0 && s.pipelines.msaa4 === 0, 'lite: the post chain is off and was never compiled (no colour-and-velocity pipeline), and nothing is multisampled',
        s.pipelines ? `${s.pipelines.render} render pipelines, ${s.pipelines.twoTargets} with two targets, ${s.pipelines.msaa4} at 4x` : 'not counted')
      const liteAo = await p.eval(AA_STATE)
      check(liteAo.ao === null && liteAo.pipelines.ao === 0, 'lite: no ambient occlusion built or compiled', aaLine(liteAo))
      const ran = await p.waitFor(`window.__SIM__.snapshot().process.crowdFrames > ${s.crowdFrames + 2} && window.__SIM__.snapshot().output.fps > 0`, 60_000).then(() => true, () => false)
      check(ran, 'lite: frames are drawn and the crowd runs')
      // Rain mode on the lite profile: the lightest budget of particles (no splash), drawn by the forward pass alone.
      const dryLooks = await p.eval(AA_STATE)
      await p.eval('window.__SIM__.engine.setMatrix(true)')
      await p.frames(3)
      const wet = await p.eval(RAIN_STATE), wetLooks = await p.eval(AA_STATE)
      await p.shot('lite-rain')
      await p.eval('window.__SIM__.engine.setMatrix(false)')
      await p.frames(2)
      const dry = await p.eval(RAIN_STATE)
      const built = wetLooks.pipelines.render - dryLooks.pipelines.render
      check(wet.on === true && wet.inScene && wet.shown && wet.streams === 256 && wet.splash === 0 && wet.budget === 2048 && wet.instances === 2048 && dry.on === false && dry.shown === false &&
        dry.instances === 0 && wetLooks.errors.length === 0 && built >= 1 && built <= 2,
        'lite: rain mode on the lite profile builds its particles when switched on and drops 2,048 of them with no error, and none once it is off',
        `${rainLine(wet)}; ${rainLine(dry)}; ${built} render pipeline(s) built by the switch (${dryLooks.pipelines.render} before, ${wetLooks.pipelines.render} with it on)`)
      const hud = await p.eval(`document.body.innerText.includes('Lite')`)
      check(hud, 'lite: the HUD shows the tier as Lite')
      check(q.hardware === 'phone', 'lite: the hardware class is phone (a lite profile sizes as a phone)', JSON.stringify(q))
      // The glass on the lite profile (access.ts glassOf, tokens.css html[data-glass='solid']): solid ink, no blur.
      const glass = await p.eval(GLASS_STATE)
      check(glass.attr === 'solid' && glass.count > 0 && glass.blurred === 0, 'lite: the glass is solid: the root says so and no panel or card blurs what is behind it', glassLine(glass))
      // The dials for an agent's nature on an upright phone (NatureEditor.tsx), at 360 px: the width of many phones, and
      // narrower than the faked one. Folded until asked for; then each leaning's six stops stand on one row, every
      // button is as tall as a finger needs and none reaches past the card's side, and the card does not slide sideways.
      // At the largest text (the size the page writes onto --ui-zoom, set here for the length of the look) the card
      // scrolls as one, a leaning's sides take a row each, nothing is cut or runs past the side, and a stop still takes a tap.
      {
        /** Taps the element `q` matches, brought into view first; false when no tap could land on it in time. */
        const tapOn = async (q) => {
          await p.eval(`document.querySelector(${JSON.stringify(q)})?.scrollIntoView({ block: 'center' })`)
          const at = await p.waitFor(hitOf(q), 10_000).catch(() => null)
          if (at) await tapAt(p, at, 45)
          return !!at
        }
        const there = (q) => p.waitFor(`!!document.querySelector(${JSON.stringify(q)})`, 10_000).then(() => true, () => false)
        const screen = (width, height) => p.b.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: ANDROID.dpr, mobile: true, screenOrientation: { type: 'portraitPrimary', angle: 0 } })
        await screen(360, 740)
        // Sloane asks a first visitor's name over the chip: skipped, and the greeting it leaves closed (it would stand
        // eight seconds more), as a visitor who wants the city would.
        for (let i = 0; i < 8 && !(await p.eval(`!!document.querySelector('[data-concierge="chip-look"]')`)); i++) {
          await p.eval(`(() => { const all = [...document.querySelectorAll('aside[data-concierge] button')]
            ;(all.find((b) => b.textContent.trim() === 'Skip') ?? all.find((b) => b.getAttribute('aria-label') === 'Close'))?.click() })()`)
          await p.frames(2)
        }
        const opened = await there('[data-concierge="chip-look"]') && await tapOn('[data-concierge="chip-look"]') && await there('[data-customizer]')
        await p.eval(`(() => { const f = document.querySelector('[data-customizer] [data-row="tabs"] input'); if (!f) return
          Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(f, 'Mira'); f.dispatchEvent(new Event('input', { bubbles: true })) })()`)
        const added = opened && await tapOn('[data-action="agent-new"]') && await there('[data-agent="Mira"] [data-nature]')
        const folded = await p.eval(`document.querySelectorAll('[data-nature] button').length`)
        const unfolded = added && await tapOn('[data-action="nature-dials"]') && await there('[data-nature-keeps]')
        /** How the open dials stand: rows to a leaning, the smallest stop, and what is cut, past the side or slides sideways. */
        const standing = () => p.eval(`(() => { const n = document.querySelector('[data-nature]'), side = n.getBoundingClientRect()
          let box = n.parentElement; while (box && getComputedStyle(box).overflowY !== 'auto') box = box.parentElement
          const all = [...n.querySelectorAll('button')], at = all.map((b) => b.getBoundingClientRect()), stops = [...n.querySelectorAll('[data-nature-level]')].map((b) => b.getBoundingClientRect())
          return { width: Math.round(side.width), rows: [...n.querySelectorAll('[data-nature-dial]')].map((d) => new Set([...d.querySelectorAll('button')].map((b) => Math.round(b.getBoundingClientRect().top))).size),
            stop: Math.round(Math.min(...stops.map((r) => r.width))), tall: Math.round(Math.min(...at.map((r) => r.height))), cut: all.filter((b) => b.scrollWidth > b.clientWidth + 1).length,
            past: at.filter((r) => r.right > side.right + 1 || r.left < side.left - 1).length, sideways: box ? box.scrollWidth - box.clientWidth : null, room: box ? box.clientHeight : null } })()`)
        const fit = unfolded ? await standing() : null
        const leaned = !!fit && await tapOn('[data-nature-dial="warmth"] [data-nature-level="3"]') && await p.waitFor(`/very warm/i.test(document.querySelector('[data-nature="own"] [data-nature-line]')?.textContent ?? '')`, 10_000).then(() => true, () => false)
        await p.eval(`document.querySelector('[data-nature-reads]')?.scrollIntoView({ block: 'start' })`)
        await p.shot('lite-nature')
        check(!!fit && folded === 2 && leaned && fit.rows.length === 5 && fit.rows.every((r) => r === 1) && fit.tall >= 48 && fit.stop >= 40 && fit.cut === 0 && fit.past === 0 && fit.sideways === 0,
          'lite: on a phone 360 px wide the nature dials open at a tap, each leaning on one row, every button 48 px tall, and nothing pushes the card sideways', JSON.stringify(fit ?? { opened, added, folded, unfolded }))
        if (unfolded) {
          const was = await p.eval(`(() => { const s = document.documentElement.style, w = s.getPropertyValue('--ui-zoom'); s.setProperty('--ui-zoom', '2'); return w })()`)
          await p.frames(2)
          const big = await standing()
          const tapped = await tapOn('[data-nature-dial="order"] [data-nature-level="-3"]') && await p.waitFor(`document.querySelector('[data-nature-dial="order"] [data-nature-level="-3"]')?.getAttribute('aria-checked') === 'true'`, 10_000).then(() => true, () => false)
          await p.shot('lite-nature-200')
          check(tapped && big.rows.every((r) => r === 2) && big.tall >= 96 && big.cut === 0 && big.past === 0 && big.sideways === 0 && big.room >= 200,
            'lite: with the text at 200 % on that phone the card scrolls as one, each side of a leaning has a row, nothing is cut or past the side, and a stop takes a tap', JSON.stringify({ tapped, ...big }))
          await p.eval(`document.documentElement.style.setProperty('--ui-zoom', ${JSON.stringify(was)})`)
          await p.frames(2)
        }
        // Sloane's own tab on the same phone: every button as tall as a finger needs, nothing cut, past the side or
        // sliding sideways, at the usual text and at 200 %; and a dial takes a tap in both.
        const theirs = opened && await tapOn('[data-sloane-tab]') && await there('[data-sloane]')
        const lies = () => p.eval(`(() => { const n = document.querySelector('[data-sloane]'), side = n.getBoundingClientRect()
          let box = n.parentElement; while (box && getComputedStyle(box).overflowY !== 'auto') box = box.parentElement
          const all = [...n.querySelectorAll('button')], at = all.map((b) => b.getBoundingClientRect()), text = [...n.querySelectorAll('p')]
          return { width: Math.round(side.width), buttons: all.length, tall: Math.round(Math.min(...at.map((r) => r.height))), cut: [...all, ...text].filter((b) => b.scrollWidth > b.clientWidth + 1).map((b) => b.textContent.slice(0, 20)),
            past: at.filter((r) => r.right > side.right + 1 || r.left < side.left - 1).length, sideways: box ? box.scrollWidth - box.clientWidth : null } })()`)
        const chosen = (dial, stop) => p.waitFor(`document.querySelector('[data-sloane-dial="${dial}"] [data-sloane-stop="${stop}"]')?.getAttribute('aria-checked') === 'true'`, 10_000).then(() => true, () => false)
        const small = theirs ? await lies() : null
        const briefer = !!small && await tapOn('[data-sloane-dial="length"] [data-sloane-stop="short"]') && await chosen('length', 'short')
        await p.eval(`document.querySelector('[data-sloane-sample]')?.scrollIntoView({ block: 'start' })`)
        await p.shot('lite-sloane')
        let large = null, drier = false
        if (theirs) {
          const was = await p.eval(`(() => { const s = document.documentElement.style, w = s.getPropertyValue('--ui-zoom'); s.setProperty('--ui-zoom', '2'); return w })()`)
          await p.frames(2)
          large = await lies()
          drier = await tapOn('[data-sloane-dial="humour"] [data-sloane-stop="dry"]') && await chosen('humour', 'dry')
          await p.shot('lite-sloane-200')
          await p.eval(`document.documentElement.style.setProperty('--ui-zoom', ${JSON.stringify(was)})`)
          await p.frames(2)
        }
        const lie = (v, tall) => !!v && v.tall >= tall && v.cut.length === 0 && v.past === 0 && v.sideways === 0
        check(lie(small, 48) && lie(large, 96) && briefer && drier, 'lite: Sloane\'s tab lies whole on a phone 360 px wide at the usual text and at 200 %, every button as tall as a finger needs, and its dials take a tap', JSON.stringify({ theirs, small, briefer, large, drier }))
        const written = theirs && await tapOn('[data-action="sloane-reset"]') && await there('[data-sloane="written"]')
        if (added) await tapOn('[data-agent-tab="Mira"]')
        const forgot = added && await tapOn('[data-action="agent-forget"]') && await p.waitFor(`!document.querySelector('[data-agent-tab="Mira"]')`, 10_000).then(() => true, () => false)
        const shut = await tapOn('[data-customizer] [data-action="done"]') && await p.waitFor(`!document.querySelector('[data-customizer]')`, 10_000).then(() => true, () => false)
        check(forgot && shut, 'lite: Forget takes the agent off the card and Done puts the card away', JSON.stringify({ forgot, shut }))
        // Sloane's own card at that width: the words that say they are software and the pronouns after them are whole, on
        // the card, clear of Close and under nothing, at the usual text and at 200 %, and its link opens the wardrobe card
        // on their tab.
        const list = shut && await tapOn('[data-concierge="chip-controls"]') && await there('[data-concierge-is]')
        const role = () => p.eval(`(() => { const e = document.querySelector('[data-concierge-is]'), aside = e.closest('aside'), card = aside.getBoundingClientRect(), shut = aside.querySelector('[aria-label="Close"]')?.getBoundingClientRect(), [first, last] = e.children
          const at = [first.firstChild, last.lastChild].flatMap((t) => { const r = document.createRange(); r.selectNodeContents(t); return [...r.getClientRects()] })
          return { words: first.textContent, says: e.textContent, lines: at.filter((b, i) => i === 0 || b.top - at[i - 1].top > b.height / 2).length,
            whole: at.every((b) => b.width > 0 && b.left >= card.left && b.right <= card.right + 1 && b.top >= Math.max(0, card.top) && b.bottom <= Math.min(innerHeight, card.bottom) + 1),
            clear: !shut || at.every((b) => b.right <= shut.left + 1 || b.left >= shut.right || b.top >= shut.bottom || b.bottom <= shut.top),
            seen: at.every((b) => { const n = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return !!n && e.contains(n) }) } })()`)
        const says = list ? await role() : null
        await p.shot('lite-sloane-card')
        let grown = null
        if (list) {
          const was = await p.eval(`(() => { const s = document.documentElement.style, w = s.getPropertyValue('--ui-zoom'); s.setProperty('--ui-zoom', '2'); return w })()`)
          await p.frames(2)
          grown = await role()
          await p.shot('lite-sloane-card-200')
          await p.eval(`document.documentElement.style.setProperty('--ui-zoom', ${JSON.stringify(was)})`)
          await p.frames(2)
        }
        const plain = (v) => v?.words === 'Software concierge' && v.says === 'Software concierge · they/them' && v.whole && v.clear && v.seen
        const linked = list && await tapOn('aside[data-concierge] [data-action="self"]') && await there('[data-customizer-tab="sloane"] [data-sloane], [data-customizer] [data-sloane]')
        const away = linked && await tapOn('[data-customizer] [data-action="done"]') && await p.waitFor(`!document.querySelector('[data-customizer]')`, 10_000).then(() => true, () => false)
        check(written && plain(says) && plain(grown) && linked && away, 'lite: on that phone Sloane\'s card says software concierge and their pronouns whole, at the usual text and at 200 %, and its link opens the wardrobe card on their tab, as the city wrote them again', JSON.stringify({ written, list, says, grown, linked, away }))
        await screen(ANDROID.width, ANDROID.height)
      }
      // The model in this page on the lite profile: picked from the Menu (the tap opens the picker), kept, loaded only
      // when asked, on the processor with the lite plan, the city held at Lite while it loads.
      const pick = await menuPick(p)
      check(pick.tapped && p.choosers === 1 && KEPT_ON_A_PHONE.test(pick.toast ?? ''), 'lite: Menu › Model file opens the picker from the tap and keeps the file, not loaded until asked',
        `${pick.tapped ? 'tapped' : 'no Menu item'}, ${p.choosers} picker(s); ${pick.toast}`)
      check(await menuConsole(p), 'lite: the Menu opens the console')
      // A phone's console prompt is served by the on-screen keys (Esc, Tab, Ctrl and the arrows a terminal needs): open,
      // or offered on the chip when the tap came too long before the focus, and the phone's own keyboard kept down.
      const served = await p.waitFor(`document.querySelector('[aria-label="Ring-0 command line"]')?.getAttribute('inputmode') === 'none' && !!document.querySelector('.sk-root, .sk-chip')`, 10_000).then(() => true, () => false)
      check(served, 'lite: on a phone the console\'s prompt is served by the on-screen keys, the phone\'s own keyboard kept down')
      const hw = await p.command('hardware', /^machine {3}/m)
      check(/^class {5}phone {2}profile lite {2}start -1 Lite {2}tiers -1\.\.0$/m.test(hw ?? '') && /^lanes {5}2500 simulated {2}\(2500 default for a phone, 60000 ceiling\)$/m.test(hw ?? ''),
        'lite: hardware names the phone class, the lite profile and its 2,500 lanes', (hw ?? '').split('\n').filter((l) => /^(class|lanes) /.test(l.trim())).join(' | ').slice(0, 300))
      const above = await tierAbove(p, LITE_PLAN.heldTier)
      check(above.ok, 'lite: quality 0, then quality auto, runs the city at Minimal in auto, above the hold\'s cap', above.line)
      const load = await holdsWhile(p, () => p.command('ask file load', LOADED, 180_000))
      const plan = /is loaded in this page \(CPU, (\d+) threads?, (\d+) tokens of context, in [\d.]+ s\)/.exec(load.value ?? '')
      check(!!plan && Number(plan[1]) >= 1 && Number(plan[1]) <= LITE_PLAN.threads && Number(plan[2]) === LITE_PLAN.ctx,
        `lite: ask file load runs it on the processor, ${LITE_PLAN.threads} threads at most, ${LITE_PLAN.ctx} tokens of context`, lastLine(load.value))
      check(heldThenReleased(load, LITE_PLAN.heldTier), 'lite: the city\'s automatic tier is lowered from Minimal to Lite while the model loads, and Minimal comes back after', holdLine(load))
      // The player's own glass (access.ts glass): on blurs the city even on the lite profile, and auto gives it back.
      const asked = await p.command('access glass on', /access: glass {5}on: /)
      const clear = await p.eval(GLASS_STATE)
      check(/glass {5}on: the city blurred behind every panel/.test(asked ?? '') && clear.attr === 'clear' && clear.count > 0 && clear.blurred === clear.count,
        'lite: access glass on blurs the city behind every panel even on the lite profile, and says so', `${lastLine(asked)}; ${glassLine(clear)}`)
      const back = await p.command('access glass auto', /access: glass {5}auto: /)
      const solidAgain = await p.eval(GLASS_STATE)
      check(/the lite profile has no frame to spare/.test(back ?? '') && solidAgain.attr === 'solid' && solidAgain.blurred === 0, 'lite: access glass auto makes it solid again, and names the lite profile as why', `${lastLine(back)}; ${glassLine(solidAgain)}`)
      await soundHeard(p, 'lite', true, 'steady')
      await p.shot('lite')
      p.health('lite')
    } finally { await p.b.close() }
    // The same phone with ?lite=0: the profile it had before (Minimal, 5,000 pedestrians, 36 cars), and the post chain
    // compiled at boot as on every uncapped device, which also shows the pipeline count above can see it. It asks for
    // ?msaa=1 too, which a phone never takes (governor.ts msaaCandidate).
    const q = await androidPhone(chrome)
    try {
      await q.goto(`${origin}/?debug&onboarding=0&audio=0&lite=0&msaa=1`)
      await q.booted()
      const s = await q.eval(`(() => { const S = window.__SIM__, s = S.snapshot(), e = S.engine
        return { quality: s.quality, agents: e.sim.meta.agents, cars: e.sim.meta.count, max: e.quality.governor.max, pipelines: window.__smokePipelines } })()`)
      const aa = await q.eval(AA_STATE)
      check(aa.scene === 0 && aa.renderer === 0 && aa.pipelines && aa.pipelines.msaa4 === 0, 'lite: a phone with ?lite=0 and ?msaa=1 still draws one sample a pixel', aaLine(aa))
      check(aa.ao === null && aa.pipelines.ao === 0, 'lite: and builds no ambient occlusion: a phone never does (governor.ts aoCandidate)', aaLine(aa))
      check(s.quality.tier === 0 && s.quality.label === 'Minimal' && s.quality.lite === undefined && s.max === 2, 'lite: ?lite=0 gives the phone its old profile (Minimal, capped at Medium)', JSON.stringify(s.quality))
      check(s.agents === 5000 && s.cars === 36, 'lite: ?lite=0 simulates 5,000 pedestrians and 36 cars', `${s.agents}, ${s.cars}`)
      const glass = await q.eval(GLASS_STATE)
      check(glass.attr === null && glass.count > 0 && glass.blurred === glass.count, 'lite: ?lite=0 blurs the city behind every panel and card (the glass is solid only on the lite profile)', glassLine(glass))
      // The player's own glass off: solid ink on a machine that would blur, from the console; auto blurs it again.
      check(await menuConsole(q), 'lite (?lite=0): the Menu opens the console')
      const off = await q.command('access glass off', /access: glass {5}off: /)
      const solid = await q.eval(GLASS_STATE)
      check(solid.attr === 'solid' && solid.count > 0 && solid.blurred === 0, 'lite: access glass off makes the glass solid on a machine that blurs', `${lastLine(off)}; ${glassLine(solid)}`)
      await q.command('access glass auto', /access: glass {5}auto: /)
      const blurredAgain = await q.eval(GLASS_STATE)
      check(blurredAgain.attr === null && blurredAgain.blurred === blurredAgain.count, 'lite: access glass auto blurs it again', glassLine(blurredAgain))
      // High contrast draws every panel flat whatever the glass says, and the console's glass line says so.
      await q.command('access contrast high', /access: contrast {2}high/)
      const flatLine = await q.command('access', /glass {5}auto: [^\n]*\)/)
      const flat = await q.eval(GLASS_STATE)
      check(/glass {5}auto: solid ink, nothing blurred \(high contrast draws every panel flat black\)/.test(flatLine ?? '') && flat.blurred === 0, 'lite: under high contrast nothing is blurred and access names high contrast as why', `${(flatLine ?? '').split('\n').find((l) => l.includes('glass     ')) ?? 'no glass line'}; ${glassLine(flat)}`)
      await q.command('access contrast auto', /access: contrast {2}auto/)
      check(s.pipelines && s.pipelines.twoTargets > 0, 'lite: ?lite=0 compiles the post chain at boot (colour-and-velocity pipelines counted)',
        s.pipelines ? `${s.pipelines.render} render pipelines, ${s.pipelines.twoTargets} with two targets` : 'not counted')
      q.health('lite (?lite=0)')
    } finally { await q.b.close() }
  },

  async tty(chrome, origin) {
    const p = await open(chrome)
    try {
      await p.eval(`(() => { const n = navigator.gpu; if (n) { const r = n.requestAdapter.bind(n); window.__adapterAsks = 0; n.requestAdapter = (...a) => { window.__adapterAsks++; return r(...a) } } })()`).catch(() => {})
      await p.b.send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => { window.__adapterAsks = 0; const n = navigator.gpu; if (n) { const r = n.requestAdapter.bind(n); n.requestAdapter = (...a) => { window.__adapterAsks++; return r(...a) } } })()` })
      await p.goto(`${origin}/?boot=tty`)
      const up = await p.waitFor(`!!document.querySelector('[aria-label$="Ring-0 terminal"][data-full]')`, 30_000).then(() => true, () => false)
      check(up, 'tty: ?boot=tty opens the full-screen console')
      const asks = await p.eval('[window.__adapterAsks, document.querySelectorAll("canvas").length]')
      check(asks[0] === 0 && asks[1] === 0, 'tty: the console alone asks for no GPU and draws no canvas', `adapter requests ${asks[0]}, canvases ${asks[1]}`)
      // Sloane through the page's router (terminal/consoleBridge.ts): nothing answers on this machine here, so the ask
      // ends in the router's one sentence, and every request it made was a look at this machine, none for a model file.
      const watch = await watchTargets(p.b)
      await p.waitFor(`document.activeElement?.getAttribute('aria-label') === 'Ring-0 command line'`, 10_000).catch(() => p.eval(`document.querySelector('[aria-label="Ring-0 command line"]')?.focus()`))
      const unlocked = await p.command('operator unlock', /operator tier unlocked/, 10_000)
      const said = await p.command('ask hello', /-- answered in|ask: (?!asking Sloane)|-- no reply --/, 90_000)
      const answer = (said ?? 'nothing printed in time').trim().split('\n').map((l) => l.trim()).filter(Boolean).at(-1) ?? ''
      check(!!unlocked && /^ask: no model is answering on this machine \(looked for .+\): start one, or choose one with ask provider <name>$/.test(answer),
        'tty: ask in the console alone reaches the page\'s router, and where nothing answers prints its one sentence', answer)
      // Words that start with a setting's name are Sloane's here too, not that setting (commands.ts ttySetting): the
      // router's same sentence, and nothing kept in the router's settings (App.tsx COGNITION_KEY).
      const keyed = await p.command('ask key facts about this city please', /-- answered in|ask: (?!asking Sloane)|-- no reply --|^key\s/m, 90_000)
      const keyEnd = (keyed ?? 'nothing printed in time').trim().split('\n').map((l) => l.trim()).filter(Boolean).at(-1) ?? ''
      const kept = await p.eval(`localStorage.getItem('civic-simulation:cognition:v2')`)
      check(/^ask: no model is answering on this machine \(/.test(keyEnd) && !/facts about/.test(String(kept)),
        'tty: words that start with a setting\'s name go to Sloane, and nothing is kept as that setting', `${keyEnd.slice(0, 100)}; kept ${String(kept).slice(0, 160)}`)
      const own = (u) => u === origin || u.startsWith(`${origin}/`) || u.startsWith('blob:') || u.startsWith('data:')
      const loopback = (u) => /^https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?\//.test(u)
      const strays = watch.requests.filter((r) => !own(r.url) && !loopback(r.url))
      const files = watch.requests.filter((r) => /\.gguf\b|\/models\//.test(r.url))
      check(strays.length === 0 && files.length === 0, 'tty: its only requests were looks at this machine, and no model file was fetched',
        `${watch.requests.length} requests${strays.length ? `; strays ${strays.slice(0, 3).map((r) => r.url.slice(0, 80)).join(', ')}` : ''}${files.length ? `; files ${files.slice(0, 3).map((r) => r.url.slice(0, 80)).join(', ')}` : ''}`)
      const after = await p.eval('[window.__adapterAsks, document.querySelectorAll("canvas").length]')
      check(after[0] === 0 && after[1] === 0, 'tty: and still asked for no GPU and drew no canvas', `adapter requests ${after[0]}, canvases ${after[1]}`)
      // The console lessons (terminal/lessons.ts): tutorial lists them under their two headings, tutorial 1 opens with
      // the five W's and the first line to type; each line typed as asked gets its yes and the next one, and the finished
      // lesson is kept in the page's storage (App.tsx LESSONS_KEY) and marked in the list.
      const listed = await p.command('tutorial', /console lessons, 0 of 16 finished:\s+in Crimson Noir Script:[\s\S]*on files and the shell:\s+11 +where you are/, 10_000)
      const opened = await p.command('tutorial 1', /Who\? You type, and the console answers\.[\s\S]*Why\? So the console’s small computer does exactly what you write[\s\S]*try 1 of 3, type this line:\s+noir print\("hello"\);/, 10_000)
      await p.shot('tty-lesson-open')
      const yes = await p.command('noir print("hello");', /hello\s+yes: print shows what you give it\.[\s\S]*try 2 of 3, type this line:\s+noir print\(2 \+ 3\);/, 10_000)
      await p.command('noir print(2 + 3);', /try 3 of 3/, 10_000)
      const finished = await p.command('noir print(2 + 3 * 4, (2 + 3) * 4);', /14 20\s+yes: [\s\S]*lesson 1 finished \(1 of 16\); next: tutorial 2, names that remember/, 10_000)
      await p.shot('tty-lesson')
      const keptMarks = await p.eval(`localStorage.getItem('civic-simulation:lessons:v1')`)
      const marked = await p.command('tutorial', /1 +your first line +\(finished\)/, 10_000)
      check(!!listed && !!opened && !!yes && !!finished && keptMarks === '{"v":1,"finished":[1]}' && !!marked,
        'tty: tutorial lists the console lessons; lesson 1 opens with the five W\'s, answers each line typed as asked, and its finished mark is kept and listed',
        `listed ${!!listed}, opened ${!!opened}, yes ${!!yes}, finished ${!!finished}, kept ${keptMarks}, marked ${!!marked}`)
      // A shell lesson: its lines go through the console's shell, and the yes follows what the line printed.
      const shellOpened = await p.command('tutorial 11', /lesson 11 of 16: where you are[\s\S]*try 1 of 5, type this line:\s+ls \//, 10_000)
      const shellYes = await p.command('ls /', /\bhome\b[\s\S]*yes: ls lists what a folder holds\.[\s\S]*try 2 of 5, type this line:\s+cd \/usr\/share; pwd/, 10_000)
      const shellNext = await p.command('cd /usr/share; pwd', /\/usr\/share\s+yes: cd goes into a folder/, 10_000)
      await p.shot('tty-shell-lesson')
      const shellStopped = await p.command('tutorial stop', /lesson 11 stopped at try 3 of 5/, 10_000)
      await p.enter('cd')
      check(!!shellOpened && !!shellYes && !!shellNext && !!shellStopped, 'tty: a shell lesson runs its lines through the console\'s shell and answers each after what it printed',
        `opened ${!!shellOpened}, ls ${!!shellYes}, cd ${!!shellNext}, stopped ${!!shellStopped}`)
      // The on-screen keys (ScreenKeys.tsx) from a pad: nothing shows until a pad is used; Select raises them on the
      // prompt, the d-pad steps, A types, X deletes, a click types, RT is Enter, B folds them to the chip (the caret
      // stays), and a real keyboard's key puts them away.
      await p.enter('clear')
      check(await p.eval(`!document.querySelector('.sk-root, .sk-chip')`), 'tty: before a pad is used, no on-screen keys and no chip')
      const pad = async (b) => {
        await p.eval(`window.__smokePad.set([0, 0, 0, 0], [${b}])`); await p.frames(3)
        await p.eval('window.__smokePad.set([0, 0, 0, 0], [])'); await p.frames(3)
      }
      const promptValue = `document.querySelector('[aria-label="Ring-0 command line"]')?.value`
      await p.eval('window.__smokePad.connect(0); window.__smokePad.set([0, 0, 0, 0], [])')
      await p.frames(4)
      await pad(8)
      const keysUp = await p.waitFor(`!!document.querySelector('.sk-root') && document.querySelector('[data-key-at]')?.getAttribute('data-key') === 'g' && document.documentElement.hasAttribute('data-keys-open')`, 10_000).then(() => true, () => false)
      check(keysUp, 'tty: a pad\'s Select raises the on-screen keys on the prompt, the highlight on g')
      await pad(0); await pad(15); await pad(0)
      check(await p.eval(promptValue) === 'gh' && await p.eval(`location.search.includes('boot=tty')`), 'tty: A types the highlighted key, the d-pad steps, and Back to the city is not pressed', String(await p.eval(promptValue)))
      await pad(2); await pad(2)
      for (const k of ['l', 's']) {
        const at = await p.eval(`(() => { const r = document.querySelector('[data-key="${k}"]')?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null })()`)
        if (!at) break
        await p.mouse('mouseMoved', at[0], at[1]); await p.mouse('mousePressed', at[0], at[1], 1); await p.mouse('mouseReleased', at[0], at[1])
        await p.frames(2)
      }
      check(await p.eval(promptValue) === 'ls' && await p.eval(`document.activeElement?.getAttribute('aria-label') === 'Ring-0 command line'`), 'tty: X deletes, clicked keys type, and the prompt keeps the caret', String(await p.eval(promptValue)))
      await pad(7)
      const ran = await p.waitFor(`(${CONSOLE_LOG}?.innerText ?? '').includes('# ls') && ${promptValue} === ''`, 10_000).then(() => true, () => false)
      const clear = await p.eval(`(() => { const a = document.querySelector('.r0-prompt')?.getBoundingClientRect(), k = document.querySelector('.sk-root')?.getBoundingClientRect(); return !!a && !!k && a.bottom <= k.top + 1 })()`)
      check(ran && clear, 'tty: RT is Enter (the command ran), and the prompt stands above the keys', `ran ${ran}, clear ${clear}`)
      await p.shot('tty-keys')
      await pad(1)
      check(await p.eval(`!document.querySelector('.sk-root') && !!document.querySelector('.sk-chip') && document.activeElement?.getAttribute('aria-label') === 'Ring-0 command line'`), 'tty: B folds the keys to the chip and the prompt keeps the caret')
      await p.tap('KeyX', 'x', 88)
      await p.frames(3)
      check(await p.eval(`!document.querySelector('.sk-root, .sk-chip')`) && await p.eval(promptValue) === 'x', 'tty: a real keyboard\'s key puts the keys away and types as usual', String(await p.eval(promptValue)))
      await p.tap('Backspace', 'Backspace', 8)
      p.saveTranscript('tty')
      await p.shot('tty')
      check(p.errors.length === 0, 'tty: no exception in the page', p.errors.slice(0, 3).join(' | ').slice(0, 400))
    } finally { await p.b.close() }
  },

  /**
   * The installable copy (tools/web/pwa.mjs, built here from dist/ into a temporary folder) served as a static host
   * serves it, to an iPhone's user agent: the browser reads the manifest through the page's policy, the icons load, the
   * service worker installs, the second load is cross-origin isolated by the worker's headers, and with the host gone
   * the city still starts, from the worker's copy.
   */
  async pwa(chrome) {
    const dir = mkdtempSync(join(tmpdir(), 'agent-city-web-'))
    const first = buildWeb({ out: dir })
    const site = await serveStatic(dir)
    /** The build the page on screen says it is (the meta pwa.mjs stamps it with). */
    const BUILD_OF_PAGE = `(document.querySelector('meta[name="agent-city-build"]') || {}).content || ''`
    const p = await open(chrome, { mobile: true })
    try {
      const url = `${site.origin}/?${LIGHT}`
      await p.goto(url)
      await p.booted()
      const m = await p.b.send('Page.getAppManifest')
      const data = (() => { try { return JSON.parse(m.data ?? '') } catch { return null } })()
      check(data?.name === APP_NAME && (m.errors ?? []).length === 0, 'pwa: the browser reads the manifest the page names, through its policy', `${m.url} ${JSON.stringify(m.errors ?? []).slice(0, 200)}`)
      const icons = await p.eval(`Promise.all(${JSON.stringify(ICONS.map((i) => i.name))}.map((f) => fetch(f).then((r) => r.ok && r.headers.get('content-type'))))`)
      check(icons.every((t) => t === 'image/png'), 'pwa: the home-screen icons load', icons.join(', '))
      const active = await p.waitFor(`Promise.race([navigator.serviceWorker.ready.then((r) => r.active && r.active.state === 'activated'), new Promise((r) => setTimeout(() => r(false), 2000))])`, 120_000).then(() => true, () => false)
      check(active, 'pwa: the service worker installs and activates')
      const pagesSent = site.sent('index.html'), wordsSent = site.sent('build.txt')
      await reload(p, url)
      const iso = await p.eval(`!!navigator.serviceWorker.controller && globalThis.crossOriginIsolated === true && typeof SharedArrayBuffer === 'function'`)
      check(iso, 'pwa: from the second load the worker serves the page, isolated (the shared-memory bridge)')
      check(site.sent('index.html') === pagesSent && site.sent('build.txt') === wordsSent + 1 && (await p.eval(BUILD_OF_PAGE)) === first.build,
        'pwa: the same build again costs the host one small file (its build word), not the page', `page sent ${site.sent('index.html') - pagesSent} more time(s), build.txt ${site.sent('build.txt') - wordsSent}`)
      // The second visit keeps the model file (from the Menu, as on a phone).
      const pick = await menuPick(p)
      check(pick.tapped && p.choosers === 1 && KEPT_ON_A_PHONE.test(pick.toast ?? ''), 'pwa: the second visit keeps a model file from Menu › Model file',
        `${pick.tapped ? 'tapped' : 'no Menu item'}, ${p.choosers} picker(s); ${pick.toast}`)
      // A second build is published (the same page with a comment after it: another build word). Over a whole link
      // the next load runs it, from the host, isolated, under the worker that still holds the build before; the new
      // build's own worker then keeps it and drops the older copy.
      /** Publishes the same page with `note` in a comment after it: another build word, in the folder the site serves. */
      const publish = (note) => {
        const next = mkdtempSync(join(tmpdir(), 'agent-city-next-'))
        try {
          writeFileSync(join(next, 'index.html'), `${readFileSync(DIST, 'utf8')}\n<!-- smoke: ${note} -->\n`)
          return buildWeb({ from: next, out: dir })
        } finally { rmSync(next, { recursive: true, force: true }) }
      }
      const second = publish('a second build')
      // First on a link that goes quiet a megabyte into the new page: past the opening the worker holds back, so part
      // of the host's page has been handed on. The worker gives it up and ends it where it stopped; the page's own
      // watchdog, finding at load that its script never ran under a worker, loads the page again, once; the copy
      // answers that, and the launch starts the build before by itself, with no card to press. (The new build's own
      // worker, installing behind, hangs on the same quiet link and keeps nothing.)
      const LOADED_AGAIN = `sessionStorage.getItem('civic-simulation:loaded-again')`
      const state = `({ build: ${BUILD_OF_PAGE}, isolated: globalThis.crossOriginIsolated === true, card: !!document.querySelector('[data-failure]'), again: ${LOADED_AGAIN} })`
      /**
       * Whether the worker itself asked the host for the page: its word, then the page at its fixed address, before
       * the site's worker is looked at again. The browser's own request for the address that was opened (Chrome sends
       * one beside the worker's answer) carries that address's query string, and is not counted.
       */
      const workerAsked = (since) => {
        const word = since.findIndex((a) => a.startsWith('/build.txt'))
        const page = since.findIndex((a, i) => i > word && a.startsWith('/index.html (stalled)'))
        const sw = since.findIndex((a) => a.startsWith('/sw.js'))
        return word >= 0 && page > word && (sw < 0 || page < sw)
      }
      site.stall('index.html', 1_000_000)
      await p.eval(`sessionStorage.removeItem('civic-simulation:loaded-again')`)
      let from = site.asked().length
      await reload(p, url)
      const fell = await p.eval(state)
      const copies = await p.eval(`caches.open(${JSON.stringify(first.cache)}).then((c) => c.keys()).then((k) => k.length)`)
      let since = site.asked().slice(from)
      check(workerAsked(since) && fell.again !== null && fell.build === first.build && fell.isolated && !fell.card && copies === CACHED.length,
        'pwa: a new build whose download goes quiet a megabyte in leaves the launch to the copy: the page loads again by itself, once, and the build before starts, isolated, its copy whole',
        `the page says ${fell.build} (the copy is ${first.build}), isolated=${fell.isolated}, card=${fell.card}, loaded again=${fell.again !== null}, ${copies} file(s) in the copy; the host was asked: ${since.join(', ')}`)
      // The same link going quiet inside the page's opening, which the worker holds back: nothing of the host's page
      // was handed on, so the copy's body takes that very answer over and the build before starts with no second
      // load. The worker holds a page it gave up against the host for five minutes of its own life, so the browser is
      // told to stop it first, as it does by itself once the worker has had nothing to answer for a while.
      await p.b.send('ServiceWorker.enable').catch(() => {})
      await p.b.send('ServiceWorker.stopAllWorkers')
      site.stall('index.html', 2_000)
      await p.eval(`sessionStorage.removeItem('civic-simulation:loaded-again')`)
      from = site.asked().length
      await reload(p, url)
      const took = await p.eval(state)
      since = site.asked().slice(from)
      check(workerAsked(since) && took.again === null && took.build === first.build && took.isolated && !took.card,
        'pwa: a new build whose download goes quiet in its first bytes is answered by the copy itself: the build before starts, isolated, with no second load',
        `the page says ${took.build} (the copy is ${first.build}), isolated=${took.isolated}, card=${took.card}, loaded again=${took.again !== null}; the host was asked: ${since.join(', ')}`)
      // The link is whole again, and the worker is stopped again so that it asks the host.
      site.flow()
      await p.b.send('ServiceWorker.stopAllWorkers')
      await reload(p, url)
      const ran2 = await p.eval(`(() => { window.__smokeSameDocument = true; return { build: ${BUILD_OF_PAGE}, isolated: globalThis.crossOriginIsolated === true } })()`)
      check(second.build !== first.build && ran2.build === second.build && ran2.isolated, 'pwa: a newly published build is what the next load runs, isolated, with no second reload',
        `published ${second.build} after ${first.build}; the page says ${ran2.build}, isolated=${ran2.isolated}`)
      const kept = await p.waitFor(`caches.keys().then((k) => k.length === 1 && k[0] === ${JSON.stringify(second.cache)})`, 120_000).then(() => true, () => false)
      check(kept, 'pwa: the new build\'s worker keeps it and drops the copy before', kept ? '' : JSON.stringify(await p.eval('caches.keys()').catch(() => null)))
      // That page came from the host under the worker before, and told the new build's worker which build it is as
      // that worker came in (pwa.mjs inPage): taking over, the worker left it alone. The mark set here would be gone
      // from a page loaded again.
      const stayed = await p.eval(`window.__smokeSameDocument === true`)
      check(kept && stayed, 'pwa: the page that came from the host said which build it is, and its build\'s worker, taking over, left it as it was', `same document: ${stayed}`)
      // A visit that began from an older copy is not left on it. A third build is published while this page plays on,
      // and the page is made to say nothing to a worker on its way in, as a copy from before pages said which build
      // they are says nothing: the third build's worker, taking over, loads it again from the copy it has just kept.
      // (Drawing is stopped first: on the software adapter the city takes the processor the install needs.)
      const third = publish('a third build')
      const asked3 = await p.eval(`(() => { ServiceWorker.prototype.postMessage = () => {}; window.__SIM__.engine.setRendering(false)
        return navigator.serviceWorker.getRegistration().then((r) => r.update()).then(() => true, (e) => String(e)) })()`)
      const t3 = Date.now()
      const moved = await p.waitFor(`(${BUILD_OF_PAGE}) === ${JSON.stringify(third.build)} && window.__smokeSameDocument !== true`, 180_000).then(() => true, () => false)
      const one = await p.waitFor(`caches.keys().then((k) => k.length === 1 && k[0] === ${JSON.stringify(third.cache)})`, 60_000).then(() => true, () => false)
      check(third.build !== second.build && asked3 === true && moved && one,
        'pwa: a page that never said which build it is (a copy from before pages did) is loaded again by the next build\'s worker when it takes over, from the copy just kept, the only one left',
        `published ${third.build} after ${second.build}; update asked: ${asked3}; after ${((Date.now() - t3) / 1000).toFixed(0)} s the page says ${await p.eval(BUILD_OF_PAGE).catch(() => 'nothing')}, copies ${JSON.stringify(await p.eval('caches.keys()').catch(() => null))}`)
      site.close()
      await reload(p, url)
      const s = await p.snap()
      const f0 = s.crowdFrames
      const ran = await p.waitFor(`window.__SIM__.snapshot().process.crowdFrames > ${f0 + 2}`, 60_000).then(() => true, () => false)
      const off = await p.eval(`({ build: ${BUILD_OF_PAGE}, isolated: globalThis.crossOriginIsolated === true })`)
      check(ran && s.touch && off.build === third.build && off.isolated, 'pwa: with the host gone the city starts from the offline copy of the newest build, isolated, touch controls up', `touch=${s.touch}, build ${off.build}, isolated=${off.isolated}`)
      // With the host gone the model kept on the second visit still answers: the runtime is in the page, the file in its storage.
      check(await menuConsole(p), 'pwa: the Menu opens the console offline')
      await p.command('operator unlock', /unlocked/)
      const t = await tether(p, 'Design')
      check(t.ok, 'pwa: someone who knows Design is tethered offline', t.notes.join('; '))
      const answer = await p.command('ask design: hi', ASK_DONE, 240_000)
      check(answerIn(answer).length === PHONE_MAX_TOKENS && /\(cut at the token limit\)/.test(answer ?? '') && p.choosers === 1,
        `pwa: with the host gone the model kept in this page answers: ${PHONE_MAX_TOKENS} a's (a phone's token limit), with no new pick`, `${answerIn(answer).length} a's; ${lastLine(answer)}`)
      await p.shot('pwa-offline')
      p.health('pwa')
    } finally {
      p.saveTranscript('pwa')
      site.close()
      await p.b.close()
      rmSync(dir, { recursive: true, force: true })
    }
  },

  /**
   * The model kept in this page (see the file's comment): a desktop with four cores (so two threads), cross-origin
   * isolated, the tiny model picked through `ask file`. Every check reads what a person reads (the console, the
   * page's state); the operator tier's own result is read once, for what the console does not print (the token count
   * and the prompt's hash). The audit covers everything up to the CSP probe, which runs last: its refusal is the point.
   */
  async inpage(chrome, origin) {
    const model = tinyModel()
    const p = await open(chrome)
    const watch = await watchTargets(p.b)
    const url = `${origin}/?${LIGHT}`
    const max = DESKTOP_PLAN.maxTokens
    try {
      await p.b.send('Emulation.setHardwareConcurrencyOverride', { hardwareConcurrency: 4 })
      await p.pickWith([model])
      await p.goto(url)
      await p.booted()
      check(await p.eval('globalThis.crossOriginIsolated === true'), 'inpage: the page is cross-origin isolated, so the model may use more than one thread')
      check(await p.openConsole(), 'inpage: the tilde key opens the console')
      await p.command('operator unlock', /unlocked/)

      // Picked through the console's own Enter: the picker opens inside that keydown, the file is kept, the provider
      // switches to inpage, and a desktop starts loading it at once.
      const kept = await p.command('ask file', KEPT, 60_000)
      check(p.choosers === 1 && new RegExp(`${TINY.replace('.', '\\.')} is kept in this page \\(153 KB\\): the inpage provider answers with it now, and it is loading`).test(kept ?? ''),
        'inpage: ask file opens the browser\'s picker from the Enter key, keeps the file in this page and answers with it', `${p.choosers} picker(s); ${lastLine(kept)}`)
      const loaded = await p.command('ask file load', LOADED, 180_000)
      check(new RegExp(`is loaded in this page \\(CPU, 2 threads, ${DESKTOP_CTX} tokens of context, in [\\d.]+ s\\)`).test(loaded ?? ''),
        `inpage: it loads on the processor with two threads and ${DESKTOP_CTX} tokens of context (the plan's ${DESKTOP_PLAN.ctx}, no more than the model was trained on)`, lastLine(loaded))
      const off = await p.command('ask gpu off', /gpu\s+\S/)
      check(/off: the model runs on the processor from its next load/.test(off ?? ''), 'inpage: ask gpu off keeps it on the processor', lastLine(off))
      const t1 = await tether(p, 'Design')
      check(t1.ok, 'inpage: someone who knows Design is recruited from the crowd and tethered', t1.notes.join('; '))

      // An answer through the console: the tiny model's a's, cut at its token limit, the city held while it works (its
      // automatic tier first set one above the hold's cap, so the hold has a tier to lower).
      const above = await tierAbove(p, DESKTOP_PLAN.heldTier)
      check(above.ok, `inpage: quality ${DESKTOP_PLAN.heldTier + 1}, then quality auto, runs the city in auto above the hold's cap`, above.line)
      const t0 = Date.now()
      const first = await holdsWhile(p, () => p.command('ask design: hi', ASK_DONE, 180_000))
      const ms = Date.now() - t0
      check(answerIn(first.value).length === max && /\(cut at the token limit\)/.test(first.value ?? ''),
        `inpage: ask design: hi is answered by the model in this page: ${max} a's, cut at its token limit`, `${answerIn(first.value).length} a's in ${ms} ms; ${lastLine(first.value)}`)
      check(heldThenReleased(first, DESKTOP_PLAN.heldTier), `inpage: the city's automatic tier is lowered to ${DESKTOP_PLAN.heldTier} while the model answers, and the tier from before comes back after`, holdLine(first))

      // ask stop in the middle of an answer stops it there. The tiny model's a's have no white space, so they are one
      // word still arriving, never shown before the answer ends (the 14A screen judges only settled words), and a stop
      // keeps none of them: a stopped answer is what was shown. The stop is typed while the answer streams and sent part
      // of the way through the first answer's time (again, sooner or later, when it landed after the last piece).
      let stop = null
      for (const share of [0.4, 0.15, 0.7]) {
        await p.enter('clear')
        await p.enter('ask design: hi')
        const streaming = await p.waitFor(`!!document.querySelector('[data-streaming]')`, 30_000).then(() => true, () => false)
        await p.type('ask stop')
        await new Promise((r) => setTimeout(r, Math.round(ms * share)))
        await p.tap('Enter', 'Enter', 13)
        const t = await p.waitFor(`(() => { const t = ${CONSOLE_LOG}?.innerText ?? ''; return /ask: stopped by the operator|-- answered in/.test(t) && t })()`, 60_000).catch(() => null)
        stop = { share, streaming, part: answerIn(t).length, stopped: /ask: stopped by the operator/.test(t ?? '') }
        if (stop.stopped) break
      }
      check(!!stop && stop.streaming && stop.stopped && stop.part === 0, 'inpage: ask stop in the middle of an answer stops it there (its a\'s, one word still arriving, are never shown)', JSON.stringify(stop))
      // The next answer, as the operator tier returns it (the console prints its text and how it ended, not these).
      await forgetAll(p)
      const r = await p.eval(`window.__SIM__.engine.bridge.operator.ask(['Design'], 'hi').result.then(({ speech, ...r }) => r)`)
      check(r.state === 'Authorized' && r.error === undefined && r.done === 'length' && r.tokens === max && r.text === 'a'.repeat(max) && /^[0-9a-f]{64}$/.test(r.promptHash ?? '') && r.standIn === undefined,
        `inpage: the next answer is whole: reason length, ${max} tokens, the hash of its prompt, and no stand-in`, JSON.stringify({ ...r, text: `${r.text?.length} chars` }).slice(0, 300))

      // A reload: the file is still kept and chosen, and it answers with no new pick.
      await reload(p, url)
      await p.openConsole()
      await p.command('operator unlock', /unlocked/)
      const status = await p.command('ask', /installed|ask: /, 60_000)
      check(/inpage: a model file kept in this page/.test(status ?? '') && new RegExp(`${TINY.replace('.', '\\.')}\\s+\\(chosen\\)`).test(status ?? '') && /storage\s+kept in this page/.test(status ?? ''),
        'inpage: after a reload the file is still kept in this page, and chosen', (status ?? '').split('\n').filter((l) => /provider|storage|installed|runtime/.test(l)).join(' | ').slice(0, 400))
      const t2 = await tether(p, 'Design')
      check(t2.ok, 'inpage: someone who knows Design is tethered again', t2.notes.join('; '))
      await forgetAll(p)
      const again = await p.command('ask design: hi', ASK_DONE, 180_000)
      check(answerIn(again).length === max && p.choosers === 1, 'inpage: and it answers with no new pick', `${p.choosers} picker(s); ${lastLine(again)}`)

      // The crash guard: a page that closed while it was loading leaves its mark; the next page does not load again on
      // its own (the script stands in, saying why) until the operator's ask file load.
      await p.eval(`localStorage.setItem(${JSON.stringify(GUARD_KEY)}, JSON.stringify({ model: ${JSON.stringify(TINY)}, gpu: false, at: Date.now() }))`)
      await reload(p, url)
      await p.openConsole()
      await p.command('operator unlock', /unlocked/)
      const t3 = await tether(p, 'Design')
      check(t3.ok, 'inpage: someone who knows Design is tethered after the second reload', t3.notes.join('; '))
      const guarded = await p.command('ask design: hi', ASK_DONE, 120_000)
      check(/no model answered, so the script spoke instead: .*the page closed while it was loading tiny-a\.gguf last time/.test(guarded ?? '') && !answerIn(guarded),
        'inpage: after a page that closed mid-load, the script stands in and says why', lastLine(guarded))
      const cleared = await p.command('ask file load', LOADED, 180_000)
      const unmarked = await p.eval(`localStorage.getItem(${JSON.stringify(GUARD_KEY)}) === null`)
      check(/is loaded in this page/.test(cleared ?? '') && unmarked, 'inpage: ask file load clears the mark and loads the model', lastLine(cleared))
      await forgetAll(p)
      const after = await p.command('ask design: hi', ASK_DONE, 180_000)
      check(answerIn(after).length === max, 'inpage: and the model answers again', lastLine(after))

      // A swarm step: the architect (Design), answered by the model in this page, which addresses no server.
      await forgetAll(p)
      const swarm = await p.command('swarm run --agents 1 a quieter plaza at night', /-- swarm done|swarm: ended/, 240_000)
      check(/-- Prime Architect \(Design\) --/.test(swarm ?? '') && answerIn(swarm).length === max && /answered in [\d.]+ s \(cut at the token limit\)/.test(swarm ?? '') && /-- swarm done: 1 step in/.test(swarm ?? ''),
        'inpage: swarm run --agents 1 completes its step with the model in this page', lastLine(swarm))

      // ask gpu on: SwiftShader's adapter has no shader-f16, so where the answer comes from is recorded, not asserted.
      const on = await p.command('ask gpu on', /gpu\s+\S/)
      check(/on: the model runs on the GPU from its next load/.test(on ?? ''), 'inpage: ask gpu on', lastLine(on))
      const gpuLoad = await p.command('ask file load', LOADED, 180_000)
      await forgetAll(p)
      const gpuAnswer = await p.command('ask design: hi', ASK_DONE, 180_000)
      const where = /\(WebGPU,/.test(gpuLoad ?? '') ? 'the GPU'
        : /asked for the GPU, the runtime ran it on the processor/.test(gpuLoad ?? '') ? 'the processor (asked for the GPU, the runtime ran it there)'
          : /\(CPU,/.test(gpuLoad ?? '') ? 'the processor (the GPU load failed, and it was loaded there instead)' : 'nowhere'
      check(answerIn(gpuAnswer).length === max, 'inpage: with ask gpu on the model still answers', `from ${where}`)
      const noAdapter = p.console.find((l) => RUNTIME_NO_ADAPTER.test(l))
      info('inpage: with ask gpu on, the answer came from', `${where}; ${lastLine(gpuLoad)}${noAdapter ? `; the runtime said: ${noAdapter.slice(0, 160)}` : ''}`)

      // The audit, over everything above: a worker started a moment ago is attached a moment after it is created.
      const allowed = (u) => u === origin || u.startsWith(`${origin}/`) || u.startsWith('blob:') || u.startsWith('data:')
      await settle(() => watch.audit(allowed).missing.length === 0, 3_000)
      const a = watch.audit(allowed)
      console.log(`      inpage audit: ${a.requests} requests (${a.fromWorkers} from workers), ${a.discovered} workers discovered, ${a.attached} attached (${a.nested} nested), ${a.browserOwned} the browser's own, ${a.offOrigin.length} off-origin, ${a.sockets.length} sockets, ${a.security.length} security messages, ${a.errors} commands a worker did not take`)
      check(a.offOrigin.length === 0 && a.requests > 0 && a.fromWorkers > 0, `inpage: every request from the page and from every worker it started stayed in blob:, data: or ${origin}`,
        `${a.requests} requests, ${a.fromWorkers} from workers${a.offOrigin.length ? `; ${a.offOrigin.slice(0, 3).map((x) => `${x.type} ${x.url.slice(0, 80)}`).join(', ')}` : ''}`)
      check(a.sockets.length === 0, 'inpage: no WebSocket or WebTransport was opened', a.sockets.slice(0, 3).map((x) => `${x.type} ${x.url}`).join(', '))
      check(a.security.length === 0, 'inpage: no security message (a CSP violation among them) from the page or any worker', a.security.slice(0, 3).map((x) => `${x.type}: ${x.text}`).join(' | ').slice(0, 400))
      check(a.missing.length === 0 && a.discovered === a.attached && a.nested >= 2, 'inpage: every worker the browser created was attached and watched, the runtime\'s own threads among them',
        `${a.discovered} discovered, ${a.attached} attached, ${a.nested} started by a worker: ${JSON.stringify(a.workers)}${a.missing.length ? `; missing ${a.missing.map((m) => m.url.slice(0, 60) || `a ${m.type} with no URL yet`).join(', ')}` : ''}`)

      // The policy reaches a worker the page makes: a fetch off this machine is a connect-src violation in the worker
      // (and a security message), not a name that failed to resolve.
      const saw = await p.eval(CSP_PROBE)
      await settle(() => watch.security.some((s) => s.text.includes('example.invalid')), 3_000)
      const violation = saw.find((g) => g.kind === 'violation')
      const logged = watch.security.find((s) => s.type === 'worker' && s.text.includes('example.invalid'))
      const dns = watch.failed.find((f) => f.url.startsWith(CSP_PROBE_URL) && /NAME_NOT_RESOLVED/.test(f.error))
      check(violation?.directive === 'connect-src' && saw.some((g) => g.kind === 'failed') && !!logged && !dns,
        'inpage: a worker the page makes from a blob is refused a fetch off this machine by the page\'s policy (a connect-src violation, not a failed name lookup)',
        JSON.stringify({ saw, logged: logged?.text, failed: watch.failed.filter((f) => f.url.startsWith(CSP_PROBE_URL)) }).slice(0, 500))
      await p.shot('inpage')
      p.health('inpage')
    } finally {
      p.saveTranscript('inpage')
      await p.b.close()
    }
  },

  /**
   * The site's model on the web copy, got by the page itself and by the one tap (see the file's comment). The copy is
   * built here for the tiny model (siteCopy) and served by serveStatic, which notes every path asked for. The first
   * browser is audited from its start (watchTargets): the page's own download, stopped; the next visit's tap. A second
   * browser gets it by itself, whole, and answers with it on its next visit; a third gets it with one byte flipped,
   * says why in the same visit, then keeps the right one from the button.
   */
  async sitemodel(chrome) {
    const pin = tinyPin()
    const offer = `Get the model · ${Math.round(pin.bytes / 1024)} KB`
    const path = `${SITE_DIR}${pin.file}`
    const keptToast = new RegExp(`^${literal(TINY)} is kept in this page \\(${Math.round(pin.bytes / 1024)} KB\\): it answers whenever no model server on this machine does, and it is loading$`)
    const loadedToast = new RegExp(`^${literal(TINY)} is loaded in this page \\(`)
    const dir = mkdtempSync(join(tmpdir(), 'agent-city-site-'))
    let site = null
    try {
      const out = await siteCopy(pin, dir)
      site = await serveStatic(out)
      const { origin, served } = site
      const url = `${origin}/?${LIGHT}`
      /** What was asked for under models/ since `from` (an index into served). */
      const models = (from = 0) => served.slice(from).filter((f) => f.startsWith(SITE_DIR))

      // A first visit from a desktop, the model's answer held a fifth of the way: the page gets it by itself, its
      // progress and its Stop on Sloane's card; the Stop keeps no model, only the part of it that arrived (to be picked
      // up), and is remembered. The brain readout is watched from the first moment of every visit of this browser.
      const p = await open(chrome)
      const watch = await watchTargets(p.b)
      await p.b.send('Page.addScriptToEvaluateOnNewDocument', { source: BRAIN_WATCH })
      try {
        const fifth = Math.floor(pin.bytes * 0.2)
        site.stall(path, fifth)
        await p.goto(url)
        await p.booted()
        const strip = await p.waitFor(`(() => { const s = ${SITE_STRIP}; return s && s.step === 'download' && Number(s.value) > 0 && s })()`, 90_000).catch(() => p.eval(SITE_STRIP))
        check(strip?.step === 'download' && Number(strip.value) > 0 && strip.stop === true, 'sitemodel: once the city is on screen the page gets the site\'s model by itself, its progress and its Stop on Sloane\'s card', JSON.stringify(strip))
        check(JSON.stringify(models()) === JSON.stringify([SITE_MANIFEST, path]), 'sitemodel: with no click the page asked this site for the manifest, then the model, once each', models().join(', ') || 'nothing under models/')
        const stop = await clickOn(p, '[data-site-strip] [data-action="stop-model"]', 10_000)
        const stopped = await p.waitFor(`(() => { const r = ${AUTO_RECORD}; return !(${SITE_STRIP}) && r && r.off && r })()`, 30_000).catch(() => p.eval(AUTO_RECORD))
        const held = await p.waitFor(`(async () => { const n = await ${PART_IN_STORE}; return n && n })()`, 10_000).catch(() => null)
        const none = await p.eval(KEPT_IN_STORE)
        const heldNow = await p.eval('window.__SIM__.brain().default')
        check(!!stop && stopped?.off === STOPPED && !stopped.mark && none.length === 1 && none[0] === `${PART_NOTE} + ${partName(TINY)}` && held?.at > 0 && held.at <= fifth && !!held.validator
          && heldNow?.state === 'held' && /stopped/.test(heldNow.why ?? ''),
        'sitemodel: its Stop takes the strip away, keeps no model (only the part that arrived, to be picked up), is remembered, and the brain readout says held, and why',
          `${stop ? 'clicked' : 'no Stop to click'}; record ${JSON.stringify(stopped)}; ${none.join('; ') || 'the store is empty'}; part ${JSON.stringify(held)} of ${fifth} sent; readout ${heldNow?.state}: ${heldNow?.why}`)
        site.flow()

        // The next visit, after the Stop: the page gets nothing by itself (it would have asked for the model long before
        // the card's offer shows), "how's it going" finds no model, the card offers the site's, and one click gets it.
        const talkAt = served.length
        // Until anyone speaks to Sloane nothing but this site is asked: the page's own start, its download and its Stop
        // look for no model server on this machine (a look at the loopback can bring a browser's prompt).
        const unspoken = watch.requests.filter((r) => !(r.url === origin || r.url.startsWith(`${origin}/`) || r.url.startsWith('blob:') || r.url.startsWith('data:')))
        check(unspoken.length === 0, 'sitemodel: until anyone spoke to Sloane, the page (its own download and its Stop among it) asked nothing off its own site, not even a model server on this machine',
          unspoken.slice(0, 3).map((x) => `${x.type} ${x.url.slice(0, 80)}`).join(', ') || 'nothing off this site')
        const first = await talkToSloane(p, url)
        check(first.card?.state === 'none' && first.card.offer === offer, `sitemodel: "${SMALL_TALK}" to Sloane with no model brings the card's offer of the site's model, with its size`,
          `${JSON.stringify({ state: first.card?.state, offer: first.card?.offer })}${first.notes.length ? `; ${first.notes.join('; ')}` : ''}`)
        const stripAfter = await p.eval(SITE_STRIP)
        check(JSON.stringify(models(talkAt)) === JSON.stringify([SITE_MANIFEST]) && stripAfter === null, 'sitemodel: after the Stop the next visit gets nothing by itself: before the click the page has asked this site for the manifest alone, once, and for no byte of the model',
          `${models(talkAt).join(', ') || 'nothing under models/'}${stripAfter ? `; a strip shows: ${JSON.stringify(stripAfter)}` : ''}`)

        // The click picks up the part the Stop left, asking only for the rest (Range from where it stopped, If-Range
        // its ETag), and this site cuts the connection two fifths of the way in: the card says the download stopped,
        // and what arrived is kept again.
        const servedAt = served.length
        const rangedAt = site.ranges.length
        const brainAt = (await p.eval('(window.__smokeBrain ?? []).length')) ?? 0
        const twoFifths = Math.floor(pin.bytes * 0.4)
        site.drop(path, twoFifths)
        await p.eval(SITE_WATCH)
        const cutClick = await clickOn(p, 'aside[data-concierge] [data-action="site-model"]', 10_000)
        const cutEnd = await p.waitFor(`(() => { const t = ${SLOANE_TALK}; return t.why && t.offer !== null && t })()`, 120_000).catch(() => p.eval(SLOANE_TALK))
        const dropped = await p.eval(PART_IN_STORE)
        const resumed = site.ranges.slice(rangedAt)
        const firstCount = ((await p.eval('window.__smokeBrain ?? []')) ?? []).slice(brainAt).find((n) => n.state === 'getting' && n.step === 'download' && n.total > 0)
        check(!!cutClick && resumed.length === 1 && resumed[0].range === `bytes=${held?.at}-` && resumed[0].ifRange === held?.validator && resumed[0].status === 206 && resumed[0].from === held?.at
          && firstCount?.done === held?.at,
        'sitemodel: the next visit\'s click picks up the part where the Stop left it: Range from there with If-Range, a 206 of the rest, and the brain readout\'s first count is where it stopped',
          `${cutClick ? 'clicked' : 'no button to click'}; ${JSON.stringify(resumed)}; first count ${JSON.stringify(firstCount)}`)
        check(/^the download stopped at [\d,]+ of [\d,]+ bytes: try again, and the next try asks this site only for the rest$/.test(cutEnd?.why ?? '') && dropped?.at === twoFifths,
          'sitemodel: this site drops the connection two fifths of the way in: the card says the download stopped, and what arrived is kept for the next try',
          `${cutEnd?.why || 'no reason on the card'}; part ${JSON.stringify(dropped)} of ${twoFifths} sent`)

        // The next click picks up from there and gets the rest: kept, and the last turn asked again.
        const restAt = site.ranges.length
        const button = await clickOn(p, 'aside[data-concierge] [data-action="site-model"]', 10_000)
        const t0 = Date.now()
        const end = await p.waitFor(`(() => { const t = ${SLOANE_TALK}, s = window.__smokeSite; return (t.state === 'said' || (t.why && !/stopped at/.test(t.why)) || (s.states.includes('waiting') && t.state !== 'waiting')) && t })()`, 300_000).catch(() => p.eval(SLOANE_TALK))
        const ms = Date.now() - t0
        const seen = await p.eval('window.__smokeSite')
        check(!!button && seen.steps[0] === 'download' && seen.bars.length > 0 && !end?.why, 'sitemodel: the next click downloads the rest with its progress on the card (the step, its line and the bar), and keeps it',
          `${button ? 'clicked' : 'no button to click'}; steps ${seen.steps.join(' > ') || 'none'}; lines ${seen.lines.join(' | ') || 'none'}; bar ${seen.bars.join(', ') || 'none'}${end?.why ? `; ${end.why}` : ''}`)
        const rest = site.ranges.slice(restAt)
        // From the Stop on, this site sent each byte the part did not hold once: the rest, in two answers.
        const afterStop = site.ranges.slice(rangedAt).reduce((n, r) => n + r.sent, 0)
        check(JSON.stringify(models(servedAt)) === JSON.stringify([path, path]) && rest.length === 1 && rest[0].range === `bytes=${twoFifths}-` && rest[0].status === 206 && afterStop === pin.bytes - (held?.at ?? 0),
          `sitemodel: the two clicks fetched ${path} beside the page twice, the second the rest from two fifths in, and after the Stop this site sent each byte the part lacked once`,
          `${models(servedAt).join(', ') || 'nothing under models/'}; ${JSON.stringify(rest)}; ${afterStop} bytes sent after the Stop, ${pin.bytes - (held?.at ?? 0)} lacking`)
        const said = `${'a'.repeat(CHAT_MAX)}…`
        check(end?.state === 'said' && end.line === said && seen.states.includes('waiting') && seen.starting,
          `sitemodel: the card asks the turn again by itself ("Starting the model…") and the model answers it: ${CHAT_MAX} a's, cut at Sloane's limit`,
          `states ${seen.states.join(' > ')}; ${seen.starting ? 'said it was starting' : 'never said it was starting'}; ${end?.state}: ${(end?.line ?? '').length} chars, ${(end?.line.match(/a/g) ?? []).length} a's, in ${ms} ms`)
        // The desktop's warm load says so in a toast (App.tsx keepPicked); the console says the file is kept and chosen.
        const toasts = await p.waitFor(`(() => { const t = ${MODEL_TOASTS}; return t.some((b) => !/^keeping|^reload once/.test(b)) && t })()`, 60_000)
          .catch(() => p.eval(`window.__SIM__.engine.toasts.map((t) => t.title + ': ' + t.body)`))
        check(toasts.some((b) => loadedToast.test(b)), 'sitemodel: the toast says the model is loaded in this page', toasts.join(' | ').slice(0, 300))
        await clickOn(p, 'aside[data-concierge] button[aria-label="Close"]', 10_000)
        check(await p.openConsole(), 'sitemodel: with the card put away, the tilde key opens the console')
        await p.command('operator unlock', /unlocked/)
        const status = await p.command('ask', /installed|ask: /, 60_000)
        check(/inpage: a model file kept in this page/.test(status ?? '') && new RegExp(`${literal(TINY)}\\s+\\(chosen\\)`).test(status ?? '') && /storage\s+kept in this page/.test(status ?? ''),
          'sitemodel: ask says the inpage provider answers with the file kept in this page, and it is chosen', (status ?? '').split('\n').filter((l) => /provider|storage|installed|runtime/.test(l)).join(' | ').slice(0, 400))
        check(new RegExp(`brain\\s+Sloane answers with the model kept in this page \\(${literal(TINY)}\\), run on this device`).test(status ?? ''), 'sitemodel: ask\'s brain row says what the brain readout says: the model kept in this page, the pinned file',
          (status ?? '').split('\n').filter((l) => /^brain/.test(l.trim())).join(' | ').slice(0, 300) || 'no brain row')
        const kept = await p.eval(KEPT_IN_STORE)
        check(kept.length === 1 && kept[0] === `meta.json + ${TINY}`, 'sitemodel: the page\'s model store holds it, committed under its own name, the part and its note gone', kept.join('; '))
        // The service worker leaves models/ to the network: its offline copy holds the page, and nothing of the model.
        await p.waitFor(`Promise.race([navigator.serviceWorker.ready.then((r) => r.active?.state === 'activated'), new Promise((r) => setTimeout(() => r(false), 2000))])`, 60_000).catch(() => {})
        const cached = await p.eval(CACHED_URLS)
        check(cached.some((u) => u.endsWith('/index.html')) && !cached.some((u) => u.includes(`/${SITE_DIR}`)), 'sitemodel: the service worker\'s cache holds the page and nothing under models/', `${cached.length} cached: ${cached.map((u) => u.slice(origin.length)).join(', ')}`)

        // The audit, over the whole visit: nothing but this site, but for Sloane's look for a model server on this machine.
        const own = (u) => u === origin || u.startsWith(`${origin}/`) || u.startsWith('blob:') || u.startsWith('data:')
        const loopback = (u) => /^https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?\//.test(u)
        await settle(() => watch.audit(own).missing.length === 0, 3_000)
        const a = watch.audit(own)
        const looks = watch.requests.filter((r) => !own(r.url))
        const strays = looks.filter((r) => !loopback(r.url))
        console.log(`      sitemodel audit: ${a.requests} requests (${a.fromWorkers} from workers), ${looks.length} to a model server on this machine, ${a.discovered} workers discovered, ${a.attached} attached, ${a.browserOwned} the browser's own, ${a.sockets.length} sockets, ${a.security.length} security messages`)
        check(strays.length === 0 && a.missing.length === 0, `sitemodel: every request from the page and every worker it started stayed in blob:, data: or ${origin} (but for Sloane's look for a model server on this machine)`,
          `${strays.length ? strays.slice(0, 3).map((x) => `${x.type} ${x.url.slice(0, 80)}`).join(', ') : 'none strayed'}${a.missing.length ? `; not watched: ${a.missing.map((m) => `${m.type} ${m.url.slice(0, 60)}`).join(', ')}` : ''}`)
        check(a.sockets.length === 0, 'sitemodel: no WebSocket or WebTransport was opened', a.sockets.slice(0, 3).map((x) => `${x.type} ${x.url}`).join(', '))
        check(a.security.length === 0, 'sitemodel: no security message (a CSP violation among them) from the page or any worker', a.security.slice(0, 3).map((x) => `${x.type}: ${x.text}`).join(' | ').slice(0, 400))
        await p.shot('sitemodel')
        p.health('sitemodel')
      } finally {
        site.flow()
        p.saveTranscript('sitemodel')
        await p.b.close()
      }

      // A fresh browser: the page gets it by itself, whole: kept (said in a toast), loaded, and Sloane answers with it,
      // the provider left at auto.
      const r = await open(chrome)
      try {
        await r.b.send('Page.addScriptToEvaluateOnNewDocument', { source: BRAIN_WATCH })
        const autoAt = served.length
        await r.goto(url)
        await r.booted()
        const got = await r.waitFor(`(() => { const t = ${MODEL_TOASTS}; return t.some((b) => ${loadedToast}.test(b)) && t })()`, 180_000).catch(() => r.eval(MODEL_TOASTS))
        check(got.some((b) => keptToast.test(b)) && got.some((b) => loadedToast.test(b)), 'sitemodel: a fresh browser gets the model by itself: a toast says it is kept (the provider left as it was), another that it is loaded', got.join(' | ').slice(0, 300))
        // The brain readout through that download: the default model getting, its count rising from 0 to the whole
        // file, then kept (window.__smokeBrain, noted from the page's first moment).
        const brainSeen = (await r.eval('window.__smokeBrain ?? []')) ?? []
        const dl = brainSeen.filter((n) => n.state === 'getting' && n.step === 'download')
        const rising = dl.length >= 2 && dl[0].done === 0 && dl.every((n, i) => i === 0 || n.done >= dl[i - 1].done) && dl[0].done < dl.at(-1).done
        check(rising && dl.at(-1).done === pin.bytes && dl.every((n) => n.file === TINY) && brainSeen.some((n) => n.state === 'kept'), 'sitemodel: during the no-click download the brain readout shows the default model getting, its count rising from 0 to the whole file, then kept',
          `${brainSeen.length} changes; download counts ${dl.map((n) => n.done).join(', ') || 'none'} of ${pin.bytes}; states ${[...new Set(brainSeen.map((n) => n.state))].join(' > ')}`)
        check(JSON.stringify(models(autoAt)) === JSON.stringify([SITE_MANIFEST, path]), 'sitemodel: it asked this site for the manifest and the model, once each, with no click', models(autoAt).join(', ') || 'nothing under models/')
        const record = await r.eval(AUTO_RECORD)
        const keptAuto = await r.eval(KEPT_IN_STORE)
        check(record === null && keptAuto.length === 1 && keptAuto[0] === `meta.json + ${TINY}`, 'sitemodel: kept in the page\'s store, and nothing left in its record', `record ${JSON.stringify(record)}; ${keptAuto.join('; ') || 'the store is empty'}`)
        const talk = await talkToSloane(r, url, `(() => { const t = ${SLOANE_TALK}; return t.state !== null && t.state !== 'waiting' && t })()`)
        const answered = talk.card
        check(answered?.state === 'said' && answered.line === `${'a'.repeat(CHAT_MAX)}…` && JSON.stringify(models(autoAt)) === JSON.stringify([SITE_MANIFEST, path]),
          'sitemodel: on the next visit Sloane answers with the model the page got, asking this site for nothing more', `${answered?.state}: ${(answered?.line ?? '').slice(0, 40)}; ${models(autoAt).join(', ')}${talk.notes.length ? `; ${talk.notes.join('; ')}` : ''}`)
        const brainNow = await r.eval('window.__SIM__.brain()')
        check(brainNow?.brain === 'page' && brainNow.model === TINY && brainNow.local === true && brainNow.default?.state === 'kept' && brainNow.default.file === TINY && brainNow.downloading === null,
          'sitemodel: once Sloane has answered, the brain readout says the model kept in this page answers, the pinned file', JSON.stringify(brainNow).slice(0, 400))
        await r.shot('sitemodel-auto')
        r.health('sitemodel (got by the page)')
      } finally {
        await r.b.close()
      }

      // The same copy with one byte of the model flipped, to a fresh browser: the page's own try is refused by its hash
      // and keeps nothing; the card says why; then, with the right file back, the button keeps it.
      const file = join(out, path)
      const good = readFileSync(file)
      const bad = Buffer.from(good)
      bad[bad.length >> 1] ^= 0xff
      writeFileSync(file, bad)
      const q = await open(chrome)
      try {
        const badAt = served.length
        await q.goto(url)
        await q.booted()
        const told = await q.waitFor(`(() => { const t = ${MODEL_TOASTS}; return t.some((b) => /^Sloane's model was not kept: /.test(b)) && t })()`, 120_000).catch(() => q.eval(MODEL_TOASTS))
        const failRecord = await q.eval(AUTO_RECORD)
        check(told.some((b) => /^Sloane's model was not kept: .*its SHA-256 differs/.test(b)) && failRecord?.fails === 1 && !failRecord.mark, 'sitemodel: with one byte flipped the page\'s own try says in a toast that its SHA-256 differs, and its record waits before the next',
          `${told.join(' | ').slice(0, 300)}; record ${JSON.stringify(failRecord)}`)
        // The same visit (a reload would be a new visit, with no job to say why): the card's offer, and why.
        const again = await talkToSloane(q, null)
        check(again.card?.state === 'none' && again.card.offer === offer && /its SHA-256 differs/.test(again.card.why ?? ''), 'sitemodel: the card then offers the site\'s model, and says why the last try ended short',
          `${JSON.stringify({ state: again.card?.state, offer: again.card?.offer, why: again.card?.why })}${again.notes.length ? `; ${again.notes.join('; ')}` : ''}`)
        const nothing = await q.eval(KEPT_IN_STORE)
        check(nothing.length === 0 && JSON.stringify(models(badAt)) === JSON.stringify([SITE_MANIFEST, path]), 'sitemodel: nothing of it was kept (the page\'s model store is empty), it was fetched once, and the page did not try again in that visit',
          `${nothing.length ? nothing.join('; ') : 'the store is empty'}; ${models(badAt).join(', ') || 'nothing under models/'}`)
        writeFileSync(file, good)
        const retry = await clickOn(q, 'aside[data-concierge] [data-action="site-model"]', 10_000)
        const asked = await q.waitFor(`(() => { const t = ${SLOANE_TALK}; return (t.state === 'waiting' || t.state === 'said' || (t.why && t.getting === null && !/SHA-256/.test(t.why))) && t })()`, 120_000).catch(() => q.eval(SLOANE_TALK))
        const keptNow = await q.eval(KEPT_IN_STORE)
        check((asked?.state === 'waiting' || asked?.state === 'said') && keptNow.length === 1 && keptNow[0] === `meta.json + ${TINY}`, 'sitemodel: with the right file back, the same button keeps it and the turn is asked again',
          `${retry ? 'clicked' : 'no button to click'}; ${asked?.state}${asked?.why ? `: ${asked.why}` : ''}; ${keptNow.join('; ') || 'the store is empty'}`)
        await q.shot('sitemodel-refused')
        q.health('sitemodel (one byte flipped)')
      } finally {
        await q.b.close()
      }
    } finally {
      site?.close()
      rmSync(dir, { recursive: true, force: true })
    }
  },

  /**
   * Sloane's model on the NixOS package: the launcher's own server (tools/web/launch.mjs respond) serves the page and a
   * model folder laid out as tools/nix/model.nix lays it out (the model as a link to its file, the manifest, the
   * licence and the notice), and the page is opened with models=1, as the launcher opens it when it serves one. The
   * page is dist/index.html with APP_MODEL's pin, the desktop's model, swapped for the tiny model's (pinnedPage). Opened
   * without models=1 it asks for nothing under models/; with it, the page gets the model by itself, with no click and
   * the connection not looked at: the manifest, then the model, once each, from the launcher; kept (said in a toast),
   * loaded, in the page's store, and the page says on its console that it kept the model. Run in the ci workflow's
   * Chrome, and in nix.yml with the Chromium the NixOS package carries, which is the browser this path is for.
   */
  async launcher(chrome) {
    const pin = tinyPin(APP_MODEL)
    const path = `${SITE_DIR}${pin.file}`
    const keptToast = new RegExp(`^${literal(TINY)} is kept in this page \\(${Math.round(pin.bytes / 1024)} KB\\): it answers whenever no model server on this machine does, and it is loading$`)
    const loadedToast = new RegExp(`^${literal(TINY)} is loaded in this page \\(`)
    const dir = mkdtempSync(join(tmpdir(), 'agent-city-launcher-'))
    let server = null
    try {
      const models = join(dir, 'models')
      mkdirSync(models)
      symlinkSync(tinyModel(), join(models, pin.file))
      writeFileSync(join(models, MODEL_MANIFEST), manifestText(pin))
      for (const f of ['LICENSE', 'NOTICE']) copyFileSync(join(ROOT, 'third_party', 'qwen2.5-1.5b-instruct', f), join(models, f))
      const answer = respond(Buffer.from(pinnedPage(APP_MODEL, pin)), '', readModels(models))
      /** Every path asked of the launcher, in order. */
      const served = []
      server = createServer((req, res) => { served.push((req.url ?? '/').split('?')[0].replace(/^\//, '')); answer(req, res) })
      await new Promise((r) => server.listen(0, '127.0.0.1', r))
      const origin = `http://127.0.0.1:${server.address().port}`
      /** What was asked for under models/ since `from` (an index into served). */
      const under = (from = 0) => served.slice(from).filter((f) => f.startsWith(SITE_DIR))
      /** The page's own word on its start (App.tsx: `Sloane's model: …`), once it has one since `from`. */
      const said = async (r, from) => {
        const end = Date.now() + 120_000
        for (;;) {
          const line = r.console.slice(from).find((l) => l.includes("Sloane's model: "))
          if (line || Date.now() > end) return line ?? null
          await new Promise((ok) => setTimeout(ok, 250))
        }
      }
      const r = await open(chrome)
      try {
        // A launcher with no model folder adds nothing to the address: the page asks nothing under models/.
        let logAt = r.console.length
        await r.goto(`${origin}/?${LIGHT}`)
        await r.booted()
        const plain = await said(r, logAt)
        check(!!plain && under().length === 0, 'launcher: opened without models=1 the page asks the launcher for nothing under models/', `${plain ?? 'no word from the page'}; ${under().join(', ') || 'nothing under models/'}`)

        // As the launcher opens it with a model folder.
        const autoAt = served.length
        logAt = r.console.length
        await r.goto(`${origin}/?${LIGHT}&${LAUNCHER_WORD}=1`)
        await r.booted()
        const got = await r.waitFor(`(() => { const t = ${MODEL_TOASTS}; return t.some((b) => ${loadedToast}.test(b)) && t })()`, 180_000).catch(() => r.eval(MODEL_TOASTS))
        check(got.some((b) => keptToast.test(b)) && got.some((b) => loadedToast.test(b)), 'launcher: with models=1 the page gets the launcher\'s model by itself: a toast says it is kept (the provider left as it was), another that it is loaded', got.join(' | ').slice(0, 300))
        check(JSON.stringify(under(autoAt)) === JSON.stringify([SITE_MANIFEST, path]), 'launcher: it asked the launcher for the manifest and the model, once each, with no click', under(autoAt).join(', ') || 'nothing under models/')
        const keptAuto = await r.eval(KEPT_IN_STORE)
        check(keptAuto.length === 1 && keptAuto[0] === `meta.json + ${TINY}`, 'launcher: kept in the page\'s store', keptAuto.join('; ') || 'the store is empty')
        const word = await said(r, logAt)
        check(!!word && word.includes(TINY), 'launcher: the page says on its console that it kept the model', word ?? 'no word from the page')
        await r.shot('launcher')
        r.health('launcher')
      } finally {
        await r.b.close()
      }
    } finally {
      server?.closeAllConnections()
      server?.close()
      rmSync(dir, { recursive: true, force: true })
    }
  },

  /**
   * A city action an agent proposes, with no model: the scripted provider chosen on purpose appends the one line the
   * prompt plainly asks for (actions.ts scriptedAction over intent.ts classify), the tier shows it and waits, and every
   * end of a proposal's life is driven in turn: allowed from the card's own key with the console closed, refused with
   * `n`, withdrawn by `ask stop`, withdrawn by `operator lock`, and ended by the gateway when the one tether is let go.
   * Everything waits on the console's scrollback and the page's state; `engine.bridge` is a TS-private field read from
   * plain JS, as the debug handle allows (App.tsx `window.__SIM__.engine`).
   */
  async actions(chrome, origin) {
    // The page's localhost:9931 is the fake llama-server below; every other address stays off the network.
    const llama = await serveLlamaServer()
    const p = await open(chrome, { args: [`--host-resolver-rules=MAP localhost:9931 127.0.0.1:${llama.port}`] })
    try {
      // The slowest day (one sim minute a real minute at 60 fps, slower on a software GPU, whose frames are clamped to
      // 50 ms of sim time): the clock an action set is read back minutes later, so the hour is compared, not the minute.
      await p.goto(`${origin}/?${LIGHT}&day=1440&vram=24`)
      await p.booted()
      check(await p.openConsole(), 'actions: the tilde key opens the console')
      await p.command('operator unlock', /unlocked/)
      // The GPUs' memory from the address (router.ts fit): the fit row names it; nothing on this machine answers, so nothing is measured.
      check(!!(await p.command('ask', /fit\s+24\.0 GB given by the page's address \(vram=\)/)), 'actions: vram=24 in the address shows on the fit row')
      check(!!(await p.command('ask vram 16', /vram\s+16\.0 GB at the console/)), 'actions: ask vram 16 is kept')
      check(!!(await p.command('ask vram 5000', /ask vram takes the GPUs' memory in GB, from 0 to 4096/)), 'actions: ask vram refuses 5000')
      check(!!(await p.command('ask vram auto', /vram\s+auto: 24\.0 GB from the page's address/)), 'actions: ask vram auto hands back to the address')
      // `ask provider scripted` answers `provider  scripted: no backend; …` (router.ts PROVIDER_TEXT).
      await p.command('ask provider scripted', /provider\s+scripted/)
      const t = await tether(p, 'Design')
      check(t.ok, 'actions: someone who knows Design is tethered', t.notes.join('; '))
      const pend = () => p.eval('window.__SIM__.engine.bridge.operator.acts.pending()?.sentence ?? null')
      const clock = () => p.eval('window.__SIM__.snapshot().customer.clock')
      const before = await clock()

      // A proposal: under the answer, who proposes what, waiting; the clock has not moved.
      const shown = await p.command('ask design: make it night', /act 1: /, 60_000)
      check(/act 1: agent \d+ \(Design(?:, [^)]*)?\) proposes: set the clock to 22:00/.test(shown ?? '') && (await pend()) === 'set the clock to 22:00',
        'actions: the script proposes and the console shows who and what', lastLine(shown))
      check((await clock()).slice(0, 2) === before.slice(0, 2), 'actions: nothing changed before the OK', `${before} -> ${await clock()}`)

      // The console closes: the card takes focus on Refuse, and the real Y key (the pad and the taps shielded) allows it.
      await p.tap('Escape', 'Escape', 27)
      const focused = await p.waitFor(`document.activeElement?.closest('[role="alertdialog"][data-act]') !== null && document.activeElement?.textContent === 'Refuse'`, 5_000).then(() => true, () => false)
      await p.tap('KeyY', 'y', 89)
      const ran = await p.waitFor(`window.__SIM__.snapshot().customer.clock === '22:00'`, 10_000).then(() => true, () => false)
      check(focused && ran && (await pend()) === null
        && await p.eval(`window.__SIM__.engine.toasts.some((t) => t.title === 'City action' && t.body === 'done: the clock is set to 22:00')`)
        && await p.eval(`document.body.innerText.includes('22:00')`),
        'actions: Y on the card ran it once; the clock, the HUD and the toast agree', `Refuse focused ${focused}, ran ${ran}, clock ${await clock()}`)
      check(await p.openConsole(), 'actions: the console opens again')
      check(/act 1: allowed on the card: set the clock to 22:00\n[\s\S]*act 1: done: the clock is set to 22:00/.test(await p.eval(`${CONSOLE_LOG}?.innerText ?? ''`)),
        'actions: the card decisions were printed while the console was closed')

      // `n` refuses; `ask stop` withdraws; `operator lock` withdraws, and nothing waits past it.
      await p.command('ask design: make it noon', /act 2: /, 60_000)
      const no = await p.command('n', /act 2: refused/)
      check(/^act 2: refused: set the clock to 12:00 \(agent \d+ is told next time\)$/.test(lastLine(no)) && /^22:/.test(await clock()), 'actions: n refuses it and nothing changes', lastLine(no))
      await p.command('ask design: thin the crowd', /act 3: /, 60_000)
      const stop = await p.command('ask stop', /ask: /)
      check(/^ask: withdrawing act 3: set the crowd to 50%$/.test(lastLine(stop)) && (await pend()) === null, 'actions: ask stop withdraws a waiting proposal', lastLine(stop))
      const tier = await p.eval('window.__SIM__.snapshot().quality.tier')
      await p.command('ask design: lowest quality please', /act 4: .*set the quality to Lite/, 60_000)
      const lock = await p.command('operator lock', /withdrawn/)
      check(/act 4: withdrawn: the operator tier is locked/.test(lock ?? '') && (await pend()) === null && (await p.eval('window.__SIM__.snapshot().quality.tier')) === tier,
        'actions: no proposal waits past a lock', lastLine(lock))
      check(/nothing is waiting/.test(await p.command('act', /act: /) ?? '') && /^act: locked; type 'operator unlock' first$/.test(lastLine(await p.command('act ok', /act: /))),
        'actions: act reads while locked; act ok does not')

      // The one tether let go while a proposal waits: the gateway ends it in its own words, and the trail has everything
      // (11 entries: 5 step, 1 answer, 1 end, 1 refusal, 3 stop).
      await p.command('operator unlock', /unlocked/)
      await p.command('ask design: make it golden hour', /act 5: .*set the clock to 17:23/, 60_000)
      await p.command('recruit dismiss', /letting 1 person go/)
      const gone = await p.waitFor('window.__SIM__.engine.bridge.operator.acts.pending() === null', 20_000).then(() => true, () => false)
      const log = await p.command('act log verify', /chain: /)
      check(gone && /stop {4}act-5 .*CapabilityTethered: Aborted \(Spatial Tether Lost\): agent \d+ \(Design(?:, [^)]*)?\): no longer tethered to the operator/.test(log ?? '') && /chain: 11 entries verify from genesis/.test(log ?? '') && /^22:/.test(await clock()),
        'actions: a lost tether ends the proposal in the gateway\'s words; the trail has every proposal, decision and end, and verifies', lastLine(log))

      // A llama-server on its new default port (router.ts KNOWN_SERVERS): nothing answers at 8080, so auto's second
      // round finds it on 9931, through the page's own air gap and connect-src, and keeps that address.
      llama.on()
      await p.command('ask provider auto', /provider\s+auto/)
      check(!!(await p.command('ask', /found\s+llamacpp at http:\/\/localhost:9931, found answering on this machine/, 30_000)),
        'actions: auto finds a llama-server on its new default port, 9931, when nothing answers at 8080')
      await p.shot('actions')
      p.health('actions')
    } finally {
      p.saveTranscript('actions')
      await p.b.close()
      llama.close()
    }
  },

  /**
   * The first walk (09_Cognition/firstWalk.ts, onboarding/FirstWalk.tsx and exam.ts) end to end on its accessible
   * path: `?tutorial=1` opens on it; no button or key puts the card away; the first card reads the machine; the console
   * opened before the last stage passes nothing; each stage's one button has Sloane do the stage's action (walk, plan a
   * goal, a car's door, a workplace's doorway, the wardrobe card) and the page's own readings pass it (the wardrobe's
   * stage when its Done puts the card away); a stage left alone lends a hand (its button and the control it asks for
   * ringed) and the car and indoor stages put a marker on the nearest parked car and the nearest doorway; on the last
   * card its button opens the console, which ends the walk: Sloane's line and where to go from here are printed there,
   * the card goes and the pass is kept. The exit program still runs after it: the exam seals the live kernel and sets
   * twenty-four sub-agents to work through the team runner from inside the room the workplace stage left the visitor in
   * (where nobody within earshot can be asked over), and the city is already open.
   */
  async walk(chrome, origin) {
    const p = await open(chrome)
    try {
      await p.goto(`${origin}/?${LIGHT}&tutorial=1`)
      await p.booted()
      const stage = () => p.eval('window.__SIM__.walk()')
      const card = () => p.eval(`!!document.querySelector('[data-walk-show]')`)
      const show = () => p.eval(`(() => { const b = document.querySelector('[data-walk-show]'); if (!b) return null; const t = b.textContent.trim(); b.click(); return t })()`)
      const past = (s, ms = 30_000) => p.waitFor(`window.__SIM__.walk() !== ${JSON.stringify(s)}`, ms).then(() => true, () => false)
      const shown = await p.waitFor(`!!document.querySelector('[data-walk-show]')`, 30_000).then(() => true, () => false)
      check(shown && (await stage()) === 'move', 'walk: a first run opens on the first walk, at its first stage', `card ${shown}, stage ${await stage()}`)
      const buttons = await p.eval(`[...document.querySelectorAll('[data-walk] button')].map((b) => b.textContent.trim() + (b.getAttribute('aria-label') ? ' [' + b.getAttribute('aria-label') + ']' : ''))`)
      check(buttons.length > 0 && !buttons.some((w) => /skip|close|dismiss|later|\bx\b/i.test(w)), 'walk: the card has no skip and no close', buttons.join(', '))
      // A first run also opens on Sloane's name question: from 60 rem across her card stands left of the walk's, at every
      // window size up to where the two met before (about 1,300 px); in a narrower window the walk's card steps aside
      // while hers is open, and comes back at 960 px.
      if (await p.waitFor(`!!document.querySelector('aside[data-concierge="ask"]')`, 30_000).then(() => true, () => false)) {
        const apart = []
        for (const [width, height] of [[960, 540], [1024, 640], [1152, 648], [1280, 720], [1366, 657]]) {
          await p.b.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false })
          await p.frames(3)
          const m = await p.eval(`(() => { const r = (q) => { const e = document.querySelector(q); if (!e) return null; const b = e.getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom } }; return { walk: r('[data-walk]'), sloane: r('aside[data-concierge="ask"]') } })()`)
          const meet = !m.walk || !m.sloane || (m.sloane.r > m.walk.l && m.sloane.l < m.walk.r && m.sloane.b > m.walk.t && m.sloane.t < m.walk.b)
          apart.push(`${width}x${height} ${meet ? 'MEET' : `gap ${Math.round(m.walk.l - m.sloane.r)}`}`)
        }
        check(!apart.some((a) => a.includes('MEET')), 'walk: Sloane\'s open question stands beside the walk\'s card, never under it', apart.join(', '))
        await p.b.send('Emulation.setDeviceMetricsOverride', { width: 900, height: 600, deviceScaleFactor: 1, mobile: false })
        const aside = await p.waitFor(`!document.querySelector('[data-walk]') && !!document.querySelector('aside[data-concierge="ask"]')`, 5_000).then(() => true, () => false)
        await p.b.send('Emulation.setDeviceMetricsOverride', { width: 960, height: 540, deviceScaleFactor: 1, mobile: false })
        const back = await p.waitFor(`!!document.querySelector('[data-walk-show]')`, 5_000).then(() => true, () => false)
        await p.frames(3)
        await p.shot('walk-beside')
        check(aside && back, 'walk: under 60 rem across the walk\'s card steps aside while Sloane\'s card is open, and is back at 960 px', `aside at 900 px ${aside}, back at 960 px ${back}`)
      } else check(false, 'walk: Sloane\'s name question opens with the walk')
      await p.tap('Escape', 'Escape', 27)
      await p.frames(3)
      check(await card(), 'walk: Escape does not put the card away')
      // The first card reads the machine: the device, the picture's tier and Sloane, in words; Sloane's row is the brain
      // readout's (its brain, and its whole line as the row's title), read from memory.
      const machine = await p.eval(`document.querySelector('[data-walk-machine]')?.innerText ?? ''`)
      const brainRow = await p.waitFor(`(() => { const d = document.querySelector('[data-walk-machine] [data-walk-brain]'), b = window.__SIM__.brain(); return !!d && d.dataset.walkWhere === b.where && d.querySelector('[aria-hidden="true"]')?.title === b.where && d.dataset.walkBrain === (b.brain ?? 'unknown') && { brain: d.dataset.walkBrain, where: b.where } })()`, 5_000).catch(() => null)
      check(/Device/.test(machine) && /(?:A phone|A laptop or desktop|A workstation)/.test(machine) && /Picture/.test(machine)
        && /(?:Ready to plan|Thinking (?:on this device|with a model on this machine|off this machine)|(?:Getting|Keeping) a model, \d+%|The app checks the model, \d+%)/.test(machine) && brainRow !== null,
        'walk: the first card reads the machine (device, picture, and Sloane as the brain readout has her)', `${machine.replace(/\s+/g, ' ').slice(0, 200)} | ${brainRow ? `${brainRow.brain}: ${brainRow.where.slice(0, 120)}` : 'the row is not the readout\'s'}`)
      // The card answers the five W's one at a time, in a five-year-old's words: its button names the next one (Who?
      // What? When? Where? Why?), each answer shows its W, and after Why the button is gone.
      const asked = []
      for (let i = 0; i < 5; i++) {
        asked.push(await p.eval(`(() => { const b = document.querySelector('[data-walk-w]'); if (!b) return null; const t = b.textContent.trim(); b.click(); return t })()`))
        await p.frames(2)
      }
      const answered = await p.eval(`[...document.querySelectorAll('[data-walk-ws] li')].map((li) => li.innerText.trim())`)
      const askedAll = await p.eval(`!document.querySelector('[data-walk-w]')`)
      await p.eval(`document.querySelector('[data-walk-ws]')?.scrollIntoView({ block: 'end' })`)
      await p.frames(2)
      await p.shot('walk-five-ws')
      check(asked.join(' ') === 'Who? What? When? Where? Why?' && answered.length === 5 && answered.every((a, i) => a.startsWith(['Who? ', 'What? ', 'When? ', 'Where? ', 'Why? '][i])) && askedAll,
        'walk: the card answers who, what, when, where and why, one at a time, and then has nothing left to ask', `${asked.join(' ')} | ${answered.map((a) => a.slice(0, 28)).join(' / ')} | button gone ${askedAll}`)
      // The console opened before the last stage passes nothing: the walk is held until the visitor reaches it there.
      // (Sloane's name field may still hold the keyboard, where the tilde is a character: the page takes it back first.)
      await p.eval('document.activeElement?.blur?.()')
      await p.tap('Backquote', '`', 192)
      const early = await p.waitFor(`!!document.querySelector('[aria-label$="Ring-0 terminal"][data-open]')`, 10_000).then(() => true, () => false)
      await p.frames(3)
      const held = await stage()
      await p.tap('Escape', 'Escape', 27)
      const shut = await p.waitFor(`!document.querySelector('[aria-label$="Ring-0 terminal"][data-open]') && !!document.querySelector('[data-walk-show]')`, 10_000).then(() => true, () => false)
      check(early && held === 'move' && shut, 'walk: the console opened on the first stage passes nothing, and Esc puts it away with the card still there', `opened ${early}, stage ${held}, shut ${shut}`)

      // 1 Look and walk: "Walk for me" turns the head and walks; the page's own readings pass the stage.
      const seen = () => p.eval(`(() => { const s = window.__SIM__.snapshot(); return { yaw: s.customer.viewYaw, m: s.experience.distanceWalked, x: s.customer.x, z: s.customer.z } })()`)
      const w0 = await seen()
      const b1 = await show()
      const walked = await past('move')
      const w1 = await seen()
      check(walked, `walk: "${b1}" turns the head and walks the three metres`, `stage ${await stage()}; yaw ${w0.yaw.toFixed(2)} -> ${w1.yaw.toFixed(2)}, ${(w1.m - w0.m).toFixed(1)} m walked, from (${w0.x.toFixed(1)}, ${w0.z.toFixed(1)}) to (${w1.x.toFixed(1)}, ${w1.z.toFixed(1)})`)
      // 2 Talk to Sloane: left alone for the walk's eight seconds the stage lends a hand (its button ringed, Sloane's chip
      // ringed on the page, the keys and a line on the card); then "Plan one for me" plans a goal as the chip would.
      check((await stage()) === 'voice', 'walk: stage 2 is a goal for Sloane', `stage ${await stage()}`)
      const hand = await p.waitFor(`!!document.querySelector('[data-walk-show][data-walk-assist]') && document.documentElement.dataset.walkAssist === 'chip' && !!document.querySelector('[data-walk-hand]')`, 15_000).then(() => true, () => false)
      const ring = await p.eval(`(() => { const c = document.querySelector('[data-concierge="chip"]'); return c ? getComputedStyle(c).outlineStyle + ' ' + getComputedStyle(c).outlineWidth : 'no chip' })()`)
      await p.shot('walk-hand')
      check(hand && /^solid 3px/.test(ring), 'walk: a stage left alone lends a hand: its button and Sloane\'s chip are ringed and the card offers to do it', `hand ${hand}, chip ${ring}, root ${await p.eval('document.documentElement.dataset.walkAssist ?? null')}`)
      const b2 = await show()
      check(await past('voice'), `walk: "${b2}" plans a goal and the stage passes`, `stage ${await stage()}`)
      check(await p.waitFor(`document.documentElement.dataset.walkAssist === undefined && !document.querySelector('[data-walk-show][data-walk-assist]')`, 5_000).then(() => true, () => false), 'walk: the hand is taken back with the stage')
      // 3 The parked fleet: a marker on the nearest parked car (over the world and on the minimap), then "Take me to a
      // car" puts the visitor at a parked car's door and the realm opens it.
      check((await stage()) === 'fleet', 'walk: stage 3 is the parked fleet', `stage ${await stage()}`)
      const carMark = await p.waitFor(`window.__SIM__.snapshot().output.beacon?.label === 'Parked car' && window.__SIM__.snapshot().output.beacon`, 10_000).catch(() => null)
      check(carMark !== null && Number.isFinite(carMark.distance), 'walk: the car stage marks the nearest parked car', JSON.stringify(carMark))
      const b3 = await show()
      check(await past('fleet', 60_000), `walk: "${b3}" puts the visitor at a car's door and the realm opens it`, `stage ${await stage()}`)
      check((await p.snap()).mode === 'vehicle', 'walk: at the wheel after stage 3')
      // 4 Inside a workplace: a marker on the nearest doorway, then "Take me inside" puts the visitor down just inside a
      // doorway (out of the car first).
      check((await stage()) === 'work', 'walk: stage 4 is a workplace', `stage ${await stage()}`)
      const doorMark = await p.waitFor(`(() => { const b = window.__SIM__.snapshot().output.beacon; return b?.label === 'Workplace door' && window.__SIM__.engine.workplaces().some((r) => r.door.x === b.x && r.door.z === b.z) && b })()`, 10_000).catch(() => null)
      check(doorMark !== null, 'walk: the indoor stage marks the nearest workplace\'s doorway', JSON.stringify(doorMark ?? await p.eval(`(() => { const e = window.__SIM__.engine, s = window.__SIM__.snapshot(); return { stage: window.__SIM__.walk(), set: e.beacon ?? null, shown: s.output.beacon ?? null, rooms: e.workplaces().length, at: [s.customer.x, s.customer.z], mode: s.input.mode } })()`)))
      const b4 = await show()
      check(await past('work', 60_000), `walk: "${b4}" puts the visitor inside a workplace`, `stage ${await stage()}`)
      check((await p.snap()).mode === 'foot', 'walk: on foot again inside')
      // 5 Your look: "Open the wardrobe" opens the wardrobe card the chip opens (the walk's card steps aside while it is
      // open); its Done puts it away, and that passes the stage.
      check((await stage()) === 'style', 'walk: stage 5 is the wardrobe', `stage ${await stage()}`)
      const b5 = await show()
      const dressed = await p.waitFor(`!!document.querySelector('[data-customizer]') && !document.querySelector('[data-walk-show]')`, 10_000).then(() => true, () => false)
      check(dressed && (await stage()) === 'style', `walk: "${b5}" opens the wardrobe card and the walk's card steps aside`, `wardrobe ${dressed}, stage ${await stage()}`)
      await p.shot('walk-wardrobe')
      await p.eval(`document.querySelector('[data-customizer] [data-action="done"]')?.click()`)
      const away = await past('style', 10_000)
      check(away && await p.waitFor(`!document.querySelector('[data-customizer]') && !!document.querySelector('[data-walk-show]')`, 10_000).then(() => true, () => false),
        'walk: Done puts the wardrobe away, the stage passes and the walk\'s card is back', `stage ${await stage()}`)
      // 6 The console: no marker; its button opens the console, and that ends the walk. Sloane's line and where to go
      // from here are printed in the console, the card goes and the pass is kept for the next visit.
      check((await stage()) === 'console' && await p.eval('window.__SIM__.snapshot().output.beacon === undefined'), 'walk: stage 6 is the console, with no marker', `stage ${await stage()}`)
      await p.shot('walk-console')
      const b6 = await show()
      const gone = await p.waitFor(`window.__SIM__.walk() === null && !document.querySelector('[data-walk-show]') && !!document.querySelector('[aria-label$="Ring-0 terminal"][data-open]')`, 10_000).then(() => true, () => false)
      const banner = await p.waitFor(`(() => { const t = ${CONSOLE_LOG}?.innerText ?? ''; return /Sloane: /.test(t) && /The city is open: nothing is held back any more/.test(t) && t })()`, 10_000).catch(() => null)
      const kept = await p.eval(`(() => { try { return JSON.parse(localStorage.getItem('civic-simulation:first-walk:v1') ?? 'null') } catch { return null } })()`)
      p.transcript.push(`[the console reached]\n${banner ?? await p.eval(`${CONSOLE_LOG}?.innerText ?? ''`).catch(() => '')}`)
      check(gone && banner !== null && kept?.v === 1 && kept?.passed === true, `walk: "${b6}" opens the console, the walk ends there with Sloane's line printed, the card goes and the pass is kept`, `gone ${gone}, banner ${banner !== null}, kept ${JSON.stringify(kept)}`)
      await p.eval(`document.querySelector('[aria-label="Ring-0 command line"]')?.focus()`)
      // The exit program after the pass, from where the workplace stage left the visitor: inside a room, where the
      // recruiter can ask nobody over (the spot a swarm of people within earshot left a visitor shut in). The exam still
      // seals the live kernel and sets the swarm to work through the team runner; the city is already open.
      const ear = await earshot(p)
      check(ear.me !== null && ear.near.length === 0, 'walk: where the workplace stage left the visitor, nobody within earshot can be asked over', ear.me ? `at ${ear.me.x.toFixed(1)}, ${ear.me.z.toFixed(1)}: ${ear.near.length ? `agents ${ear.near.join(', ')}` : 'nobody'}` : 'not on foot')
      const l1 = await p.command('noir let seal = verify_ring0();', /verify_ring0: seal [0-9a-f]{8} over 4 laws, 15 checks, contained, realm standing/, 30_000)
      check(l1 !== null, 'walk: the program\'s first line seals the live kernel', lastLine(l1))
      const l2 = await p.command('noir let swarm = spawn_subagents(24, "sim2real_workplaces");', /spawn_subagents: \d+ of 24 (?:sub-agents at work|set to work) for sim2real_workplaces/, 30_000)
      check(l2 !== null && !/spawn_subagents: 0 of 24/.test(l2), 'walk: the program\'s second line sets the swarm to work through the team runner with nobody near (at least one lane running)', lastLine(l2))
      const l3 = await p.command('noir unlock_city(seal, swarm);', /unlock_city: /, 30_000)
      check(/unlock_city: the city is already yours/.test(l3 ?? ''), 'walk: the program\'s last line finds the city already open', lastLine(l3))
      // The swarm stays at work once the city is open: the console's lanes reads the team the exit program dispatched.
      const lanesOut = await p.command('lanes', /team: |lanes: /)
      const running = Number(/team: Send 24 sub-agents to the robotics lab, [^\n]* \((\d+) running, \d+ isolated/.exec(lanesOut ?? '')?.[1] ?? 0)
      check(running >= 1, 'walk: lanes shows the twenty-four sub-agents at the sixteen workplaces, still running', (lanesOut ?? '').split('\n').find((l) => /team: |lanes: /.test(l))?.trim().slice(0, 240) ?? 'nothing printed')
      const status = await p.command('tutorial status', /tutorial: /)
      check(/^tutorial: the first walk is passed: the city is yours$/.test(lastLine(status)), 'walk: tutorial status says the walk is passed', lastLine(status))
      await p.shot('walk')
      p.health('walk')
    } finally {
      p.saveTranscript('walk')
      await p.b.close()
    }
  },

  /**
   * The first walk's look stage through a shop (storefronts.ts, StoreCard.tsx): with Sloane's name question skipped and
   * the earlier stages passed (the first two by their buttons, the next two by the reports the page would make, the
   * car and the room, which the walk scenario takes by their buttons), Sloane names the shops on a map that has
   * them; the visitor stands in the first shop, the HUD's Browse chip is not under the walk's card and opens the
   * shop's card; the walk's card steps aside; trying a line on costs nothing and passes nothing; Done puts the shop's
   * card away, which passes the stage, and the walk's card is back on its last stage, the console.
   */
  async walkshop(chrome, origin) {
    const p = await open(chrome)
    try {
      await p.goto(`${origin}/?${LIGHT}&tutorial=1`)
      await p.booted()
      const stage = () => p.eval('window.__SIM__.walk()')
      const past = (s, ms = 30_000) => p.waitFor(`window.__SIM__.walk() !== ${JSON.stringify(s)}`, ms).then(() => true, () => false)
      // Sloane's name question skipped with Esc, as the desktop scenario does and a visitor who wants to walk would: her
      // open card stands over the bottom-centre prompts in a window this short, the Browse chip among them.
      if (await p.waitFor(`!document.querySelector('.boot-veil') && document.activeElement?.getAttribute('aria-label') === 'Your name'`, 30_000).then(() => true, () => false)) {
        await p.tap('Escape', 'Escape', 27)
      }
      await p.waitFor(`!!document.querySelector('[data-walk-show]')`, 30_000).catch(() => {})
      // Walk for me, then Plan one for me (a goal planned as the chip would). A slow frame (the software GPU, a busy
      // runner) can hold the scripted walk past half a minute: the next button is pressed only once the card is on the
      // goal stage, or it would press Walk for me again.
      const press = () => p.eval(`(() => { const b = document.querySelector('[data-walk-show]'); if (!b) return 'no button (' + (document.querySelector('aside[data-concierge]')?.getAttribute('data-concierge') ?? 'no card of Sloane\\'s') + ')'; const t = b.textContent.trim(); b.click(); return t })()`)
      const t0 = Date.now()
      const first = await press()
      const onGoal = await p.waitFor(`window.__SIM__.walk() === 'voice' && document.querySelector('[data-walk]')?.getAttribute('data-walk') === 'voice'`, 90_000).then(() => true, () => false)
      const t1 = Date.now()
      const second = await press()
      const planned = await past('voice')
      check(onGoal && planned, 'walkshop: the first two stages pass by their buttons', `"${first}" ${onGoal ? `passed in ${((t1 - t0) / 1000).toFixed(1)} s` : 'did not pass in 90 s'}; "${second}" ${planned ? 'passed' : 'did not pass'}; stage ${await stage()}; clock ${await p.eval('window.__SIM__.snapshot().customer.clock')}`)
      for (const ev of ['vehicle', 'inside']) await p.eval(`window.__SIM__.walkNote(${JSON.stringify(ev)})`)
      const at = await p.waitFor(`window.__SIM__.walk() === 'style'`, 10_000).then(() => true, () => false)
      const said = await p.eval(`document.querySelector('[data-walk]')?.innerText ?? ''`)
      check(at && /shops on the street/.test(said) && /press B/.test(said), 'walkshop: the look stage names the shops, in the keyboard\'s words', `stage ${await stage()}; ${said.replace(/\s+/g, ' ').slice(0, 200)}`)
      // Into the first shop (the city always has five), on foot, at its fitting spot; the realm's reading says so.
      const shop = await p.eval(`window.__SIM__.shops()[0]`)
      await p.eval(`window.__SIM__.teleport(${shop.fitting.x}, ${shop.fitting.z}, 0)`)
      const inShop = await p.waitFor(`window.__SIM__.snapshot().customer.shop?.index === 0 && !!document.querySelector('[data-hint="shop"]')`, 20_000).then(() => true, () => false)
      // The Browse chip is the shop's way in on every device; nothing of the walk's card lies over its middle.
      const over = await p.eval(`(() => { const c = document.querySelector('[data-hint="shop"]'); if (!c) return 'no chip'; const r = c.getBoundingClientRect(); const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); if (top && c.contains(top)) return ''; const at = (e) => e ? e.tagName.toLowerCase() + [...e.attributes].filter((a) => a.name.startsWith('data-') || a.name === 'aria-label').map((a) => '[' + a.name + '=' + a.value.slice(0, 24) + ']').join('') : 'nothing'; return 'under ' + at(top) + ' in ' + at(top?.closest('aside,section,div[data-walk]') ?? null) + ' at ' + Math.round(r.left) + ',' + Math.round(r.top) })()`)
      await p.shot('walk-shop-chip')
      check(inShop && over === '', 'walkshop: in the shop, the Browse chip shows and the walk\'s card does not cover it', `${shop.name}: in ${inShop}, chip ${over || 'clear'}`)
      await p.eval(`document.querySelector('[data-hint="shop"]')?.click()`)
      const open1 = await p.waitFor(`!!document.querySelector('[data-store]') && !document.querySelector('[data-walk-show]')`, 10_000).then(() => true, () => false)
      check(open1 && (await stage()) === 'style', 'walkshop: Browse opens the shop\'s card and the walk\'s card steps aside', `card ${open1}, stage ${await stage()}`)
      const credits = () => p.eval('window.__SIM__.shopkeeper.purse.credits()')
      const c0 = await credits()
      const tried = await p.eval(`(() => { const b = document.querySelector('[data-store] [data-action="try"]'); if (!b) return false; b.click(); return true })()`)
      await p.frames(3)
      check(tried && (await credits()) === c0 && (await stage()) === 'style', 'walkshop: trying a line on costs nothing and does not pass the stage', `tried ${tried}, credits ${c0} -> ${await credits()}, stage ${await stage()}`)
      await p.shot('walk-shop')
      await p.eval(`document.querySelector('[data-store] [data-action="done"]')?.click()`)
      const away = await past('style', 10_000)
      check(away && (await stage()) === 'console' && await p.waitFor(`!document.querySelector('[data-store]') && !!document.querySelector('[data-walk-show]')`, 10_000).then(() => true, () => false),
        'walkshop: Done puts the shop\'s card away, the stage passes and the walk\'s card is back on the console', `stage ${await stage()}`)
      p.health('walkshop')
    } finally { await p.b.close() }
  },

  /**
   * The first walk's look stage through a home (src/01_Initialize_World/properties.ts, HomeCard.tsx): the stage names the
   * homes, the home's chip shows clear of the walk's card, B opens the doorstep card (nothing is bought, and the walk's
   * card steps aside), and the card put away with Esc passes the stage; on the last stage the tilde key, as its card
   * says, opens the console and ends the walk.
   */
  async walkhome(chrome, origin) {
    const p = await open(chrome)
    try {
      await p.goto(`${origin}/?${LIGHT}&tutorial=1`)
      await p.booted()
      const stage = () => p.eval('window.__SIM__.walk()')
      const past = (s, ms = 30_000) => p.waitFor(`window.__SIM__.walk() !== ${JSON.stringify(s)}`, ms).then(() => true, () => false)
      // Sloane's name question skipped with Esc, as walkshop does: her open card stands over the bottom-centre chips here.
      if (await p.waitFor(`!document.querySelector('.boot-veil') && document.activeElement?.getAttribute('aria-label') === 'Your name'`, 30_000).then(() => true, () => false)) {
        await p.tap('Escape', 'Escape', 27)
      }
      await p.waitFor(`!!document.querySelector('[data-walk-show]')`, 30_000).catch(() => {})
      // Walk for me, then Plan one for me (a goal planned as the chip would). A slow frame (the software GPU, a busy
      // runner) can hold the scripted walk past half a minute: the next button is pressed only once the card is on the
      // goal stage, or it would press Walk for me again.
      const press = () => p.eval(`(() => { const b = document.querySelector('[data-walk-show]'); if (!b) return 'no button (' + (document.querySelector('aside[data-concierge]')?.getAttribute('data-concierge') ?? 'no card of Sloane\\'s') + ')'; const t = b.textContent.trim(); b.click(); return t })()`)
      const t0 = Date.now()
      const first = await press()
      const onGoal = await p.waitFor(`window.__SIM__.walk() === 'voice' && document.querySelector('[data-walk]')?.getAttribute('data-walk') === 'voice'`, 90_000).then(() => true, () => false)
      const t1 = Date.now()
      const second = await press()
      const planned = await past('voice')
      check(onGoal && planned, 'walkhome: the first two stages pass by their buttons', `"${first}" ${onGoal ? `passed in ${((t1 - t0) / 1000).toFixed(1)} s` : 'did not pass in 90 s'}; "${second}" ${planned ? 'passed' : 'did not pass'}; stage ${await stage()}; clock ${await p.eval('window.__SIM__.snapshot().customer.clock')}`)
      for (const ev of ['vehicle', 'inside']) await p.eval(`window.__SIM__.walkNote(${JSON.stringify(ev)})`)
      const at = await p.waitFor(`window.__SIM__.walk() === 'style'`, 10_000).then(() => true, () => false)
      const said = await p.eval(`document.querySelector('[data-walk]')?.innerText ?? ''`)
      check(at && /a home for sale/.test(said) && /press B to read its deed/.test(said), 'walkhome: the look stage names the homes, in the keyboard\'s words', `stage ${await stage()}; ${said.replace(/\s+/g, ' ').slice(0, 260)}`)
      // Into the first home (the Micro-Loft; every city seed has the seven), on foot, three metres past its doorway: the
      // line from the sidewalk's arrival spot through the doorway points into the room.
      const homes = await p.eval('window.__SIM__.homes()')
      const h = homes[0]
      const dx = h.door.x - h.arrival.x, dz = h.door.z - h.arrival.z, len = Math.hypot(dx, dz) || 1
      await p.eval(`window.__SIM__.teleport(${h.door.x + (dx / len) * 3}, ${h.door.z + (dz / len) * 3}, 0)`)
      const inHome = await p.waitFor(`window.__SIM__.snapshot().customer.home?.index === 0 && !!document.querySelector('[data-hint="home"]')`, 20_000).then(() => true, () => false)
      const chip = await p.eval(`document.querySelector('[data-hint="home"]')?.textContent ?? ''`)
      const over = await p.eval(`(() => { const c = document.querySelector('[data-hint="home"]'); if (!c) return 'no chip'; const r = c.getBoundingClientRect(); const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); if (top && c.contains(top)) return ''; const at = (e) => e ? e.tagName.toLowerCase() + [...e.attributes].filter((a) => a.name.startsWith('data-') || a.name === 'aria-label').map((a) => '[' + a.name + '=' + a.value.slice(0, 24) + ']').join('') : 'nothing'; return 'under ' + at(top) + ' in ' + at(top?.closest('aside,section,div[data-walk]') ?? null) + ' at ' + Math.round(r.left) + ',' + Math.round(r.top) })()`)
      await p.shot('walk-home-chip')
      check(inHome && over === '' && chip.includes(`For sale: ${h.name}`), 'walkhome: in the home, its For sale chip shows and the walk\'s card does not cover it', `${h.name}: in ${inHome}, chip "${chip}" ${over || 'clear'}`)
      // B, as the stage says, from the city rather than a field: the canvas is clicked first, as a person would.
      const credits = () => p.eval('window.__SIM__.shopkeeper.purse.credits()')
      const c0 = await credits()
      await p.mouse('mousePressed', 480, 270, 1)
      await p.mouse('mouseReleased', 480, 270)
      await p.tap('KeyB', 'b', 66)
      const open1 = await p.waitFor(`!!document.querySelector('aside[data-home="0"]') && !document.querySelector('[data-walk-show]')`, 10_000).then(() => true, () => false)
      check(open1 && (await stage()) === 'style', 'walkhome: B opens the home\'s doorstep card and the walk\'s card steps aside', `card ${open1}, walk card ${await p.eval(`!!document.querySelector('[data-walk-show]')`)}, stage ${await stage()}`)
      await p.shot('walk-home')
      await p.tap('Escape', 'Escape', 27)
      const away = await past('style', 10_000)
      check(away && (await stage()) === 'console' && await p.waitFor(`!document.querySelector('aside[data-home]') && !!document.querySelector('[data-walk-show]')`, 10_000).then(() => true, () => false),
        'walkhome: Esc puts the doorstep card away, the stage passes and the walk\'s card is back on the console', `stage ${await stage()}`)
      check((await credits()) === c0 && ((await p.eval('window.__SIM__.snapshot().customer.ownedHomes')) & 1) === 0, 'walkhome: reading the deed bought nothing', `credits ${c0} -> ${await credits()}`)
      // The last stage, by the key its card names: the tilde opens the console, and that ends the walk.
      const ask = await p.eval(`document.querySelector('[data-walk]')?.innerText ?? ''`)
      await p.mouse('mousePressed', 480, 270, 1)
      await p.mouse('mouseReleased', 480, 270)
      await p.tap('Backquote', '`', 192)
      const ended = await p.waitFor(`window.__SIM__.walk() === null && !document.querySelector('[data-walk-show]') && !!document.querySelector('[aria-label$="Ring-0 terminal"][data-open]')`, 10_000).then(() => true, () => false)
      check(/~ key/.test(ask) && ended, 'walkhome: the last card names the ~ key, and the key opens the console and ends the walk', `ended ${ended}; ${ask.replace(/\s+/g, ' ').slice(0, 160)}`)
      p.health('walkhome')
    } finally { await p.b.close() }
  },

  /**
   * The first walk's card on a phone (onboarding/FirstWalk.tsx's touch and between places): it steps aside while
   * Sloane's open card takes the band it stands in, keeps under the minimap row and her chip and above the buttons held
   * upright, stands between the stick and the buttons above the HUD's chips held sideways (the 38 px sliver it was
   * above the thumbs there) or, where that band is short, under her chip moved up to the top row, lies under the touch
   * Menu's sheet, and steps aside at the wheel sideways, where the car's buttons fill that band.
   */
  async walkphone(chrome, origin) {
    const p = await open(chrome, { mobile: true })
    try {
      const view = async (width, height, settle = true) => {
        await p.b.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: true, screenOrientation: height > width ? { type: 'portraitPrimary', angle: 0 } : { type: 'landscapePrimary', angle: 90 } })
        if (!settle) return
        await p.frames(3)
        await new Promise((r) => setTimeout(r, 400))
      }
      // Every box the card must keep clear of: Sloane's open card or chip, the minimap, the HUD's chips at the foot and
      // each touch control but the look area (the right half of the screen, under everything).
      const boxes = () => p.eval(`(() => {
        const box = (e) => { if (!e) return null; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 ? { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom) } : null }
        const others = [['sloane', document.querySelector('aside[data-concierge]')], ['chip', document.querySelector('[data-concierge="chip"]')], ['minimap', document.querySelector('[data-hud="minimap"]')], ['foot', document.querySelector('[data-hud="foot"]')], ['strip', document.querySelector('[data-walk-strip]')],
          ...[...document.querySelectorAll('[data-touch]')].filter((e) => e.getAttribute('data-touch') !== 'look').map((e) => [e.getAttribute('data-touch'), e])]
        return { w: innerWidth, h: innerHeight, walk: box(document.querySelector('[data-walk]')), others: others.map(([k, e]) => ({ k, ...box(e) })).filter((o) => o.l !== undefined) } })()`)
      // A tap where a thumb would put it (a touch screen's buttons answer the pointer, not a click): on the shown button
      // `which` picks (a page function of the button), or the one whose words are `which`, scrolled to first (the Menu's
      // sheet scrolls on a short screen).
      const tapOn = async (which, id) => {
        const pick = typeof which === 'string' ? `(b) => b.textContent.trim() === ${JSON.stringify(which)}` : which.pick
        const c = await p.waitFor(`(() => { const b = [...document.querySelectorAll('button')].find((b) => (${pick})(b) && b.getBoundingClientRect().width > 0); if (!b) return null; b.scrollIntoView({ block: 'nearest' }); const r = b.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] })()`, 10_000).catch(() => null)
        if (!c) return false
        await p.touch('touchStart', [[c[0], c[1], id]])
        await p.touch('touchEnd', [])
        return true
      }
      const MENU = { pick: `(b) => b.getAttribute('aria-label') === 'Menu'` }
      const TEXT_SIZE = { pick: `(b) => b.textContent.trim().startsWith('Text size')` }
      const textSize = () => p.eval(`window.getComputedStyle(document.documentElement).getPropertyValue('--ui-zoom').trim()`)
      // The touch Menu's Text size item, pressed until the text is at `scale` (it keeps the sheet open), then shut.
      const setText = async (scale) => {
        if (!(await tapOn(MENU, 40)) || !(await p.waitFor(`!!document.querySelector('[role="menu"]')`, 5_000).then(() => true, () => false))) return false
        for (let i = 0; i < 5 && (await textSize()) !== String(scale / 100); i++) { await tapOn(TEXT_SIZE, 41 + i); await p.frames(2) }
        await tapOn(MENU, 47)
        await p.waitFor(`!document.querySelector('[role="menu"]')`, 5_000).catch(() => {})
        await p.frames(3)
        await new Promise((r) => setTimeout(r, 400))
        return (await textSize()) === String(scale / 100)
      }
      // The card scrolls when its words outrun the band (as on every phone): its button is scrolled to, then hit-tested.
      const reachable = () => p.eval(`(() => { const b = document.querySelector('[data-walk-show]'); if (!b) return false; b.scrollIntoView({ block: 'nearest' }); const r = b.getBoundingClientRect(); const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!e && b.contains(e) })()`)
      const meets = (a, o) => a.r > o.l + 1 && a.l < o.r - 1 && a.b > o.t + 1 && a.t < o.b - 1
      const clear = (m) => !m.walk ? ['no card'] : [
        ...(m.walk.l < -1 || m.walk.t < -1 || m.walk.r > m.w + 1 || m.walk.b > m.h + 1 ? [`off screen ${JSON.stringify(m.walk)}`] : []),
        ...m.others.filter((o) => meets(m.walk, o)).map((o) => `over ${o.k}`),
      ]
      await view(390, 844, false)
      await p.goto(`${origin}/?${LIGHT}&tutorial=1`)
      await p.booted()
      await p.waitFor(`!document.querySelector('.boot-veil')`, 30_000).catch(() => {})
      // Upright, Sloane's name question opens with the walk and takes the band above the thumbs: the walk's card waits.
      const asking = await p.waitFor(`!!document.querySelector('aside[data-concierge="ask"]')`, 30_000).then(() => true, () => false)
      await p.frames(3)
      const away = await p.eval(`!document.querySelector('[data-walk]')`)
      await p.shot('walk-phone-ask')
      check(asking && away, 'walkphone: upright, the walk\'s card steps aside while Sloane asks the name', `asking ${asking}, card away ${away}`)
      // Skip; once her card has settled into the chip the walk's card is back, clear of everything it shares the screen with.
      await p.eval(`(() => { const s = [...document.querySelectorAll('aside[data-concierge] button')].find((b) => b.textContent.trim() === 'Skip'); if (s) s.click() })()`)
      const back = await p.waitFor(`!document.querySelector('aside[data-concierge]') && !!document.querySelector('[data-walk-show]')`, 20_000).then(() => true, () => false)
      const upright = await boxes()
      check(back && clear(upright).length === 0, 'walkphone: once her card settles, the walk\'s card is back upright, clear of her chip, the minimap and every touch control', `${JSON.stringify(upright.walk)} ${clear(upright).join(', ')}`)
      await p.shot('walk-phone-upright')
      // Sideways at three phone sizes, standing in a shop so the HUD's chips at the foot are up (its Browse chip; the
      // captions are silent under audio=0): between the stick and the buttons, above those chips, tall enough to read.
      const shop = await p.eval(`window.__SIM__.shops()[0]`)
      await p.eval(`window.__SIM__.teleport(${shop.fitting.x}, ${shop.fitting.z}, 0)`)
      await p.waitFor(`!!document.querySelector('[data-hint="shop"]')`, 20_000).catch(() => {})
      const sideways = []
      const sidewaysAt = async (label, need) => {
        const m = await boxes()
        const bad = clear(m)
        for (const k of need) if (!m.others.some((o) => o.k === k)) bad.push(`missing ${k}`)
        if (m.walk && m.walk.b - m.walk.t < 120) bad.push(`${m.walk.b - m.walk.t} px tall`)
        if (!(await reachable())) bad.push('its button is covered or gone')
        sideways.push(`${label} ${bad.length ? bad.join(', ') : `${m.walk.l}..${m.walk.r} x ${m.walk.t}..${m.walk.b}`}`)
      }
      for (const [w, h] of [[IPHONE.width, IPHONE.height], [844, 390], [667, 375]]) {
        await view(w, h)
        await sidewaysAt(`${w}x${h}`, ['chip', 'minimap', 'foot', 'stick'])
      }
      await p.shot('walk-phone-sideways')
      // The latch on the HUD's foot (footPeak.ts): the foot grown by a stand-in for two caption lines leaves the band
      // short, so her chip moves up to the top row and the card under it; the foot shrinking back (the lines expiring)
      // leaves both where they are, so they never jump from under a thumb; a new window size lets the latch go.
      await view(IPHONE.width, IPHONE.height)
      const chipTopNow = () => p.eval(`(() => { const c = document.querySelector('[data-concierge="chip"]'); return c ? Math.round(c.getBoundingClientRect().top) : null })()`)
      const settle = async () => { await p.frames(3); await new Promise((r) => setTimeout(r, 400)) }
      const lowChip = await chipTopNow()
      await p.eval(`(() => { const f = document.querySelector('[data-hud="foot"]'); if (!f) return; const d = document.createElement('div'); d.id = 'smoke-lines'; d.style.cssText = 'height:64px;width:8px'; f.prepend(d) })()`)
      await settle()
      const raisedChip = await chipTopNow()
      const raised = await boxes()
      await p.eval(`document.getElementById('smoke-lines')?.remove()`)
      await settle()
      const heldChip = await chipTopNow()
      const heldWalk = (await boxes()).walk
      await view(844, 390)
      await view(IPHONE.width, IPHONE.height)
      const lowAgain = await chipTopNow()
      check(lowChip > 100 && raisedChip !== null && raisedChip < 40 && clear(raised).length === 0 && heldChip === raisedChip && heldWalk?.t === raised.walk?.t && lowAgain === lowChip,
        'walkphone: a taller foot moves her chip up and the card under it, a shorter one leaves them there, and a new window size lets go',
        `chip top ${lowChip} -> ${raisedChip} (card ${JSON.stringify(raised.walk)} ${clear(raised).join(', ')}) -> ${heldChip} (card top ${heldWalk?.t}) -> ${lowAgain} after a new size`)
      // The touch Menu opens over the card (the console stage sends the visitor to it): every item, scrolled to, is on top.
      await view(IPHONE.width, IPHONE.height)
      let sheet = 'did not open'
      if (await tapOn(MENU, 39) && await p.waitFor(`!!document.querySelector('[role="menu"]')`, 5_000).then(() => true, () => false)) {
        sheet = await p.eval(`(() => { const items = [...document.querySelectorAll('[role="menu"] button')]; const under = items.filter((b) => { b.scrollIntoView({ block: 'nearest' }); const r = b.getBoundingClientRect(); const e = document.elementFromPoint(r.left + Math.min(24, r.width / 2), r.top + r.height / 2); return !e || !b.contains(e) }); return under.length ? 'under: ' + under.map((b) => b.textContent.trim()).join(', ') : items.length + ' items on top' })()`)
        await tapOn(MENU, 38)
        await p.waitFor(`!document.querySelector('[role="menu"]')`, 5_000).catch(() => {})
      }
      check(/items on top/.test(sheet), 'walkphone: held sideways, the touch Menu opens over the walk\'s card', sheet)
      // Larger text, from the Menu's Text size. Where the band between the thumbs is short of 8 rem (in the shop at 125 %,
      // its Browse chip at the foot; anywhere at 175 % on a phone this short), Sloane's chip moves up to the top row and
      // the card rises over the HUD's header and readout to stand under it: her chip stays on screen and clear.
      const chipTop = () => p.eval(`(() => { const c = document.querySelector('[data-concierge="chip"]'); return c ? Math.round(c.getBoundingClientRect().top) : null })()`)
      const at125 = await setText(125)
      await sidewaysAt(`${IPHONE.width}x${IPHONE.height} at 125 % (${at125}, her chip at ${await chipTop()} px)`, ['chip', 'minimap', 'foot', 'stick'])
      const at175 = await setText(175)
      await sidewaysAt(`${IPHONE.width}x${IPHONE.height} at 175 % (${at175}, her chip at ${await chipTop()} px)`, ['chip', 'minimap', 'foot', 'stick'])
      await view(667, 375)
      await sidewaysAt(`667x375 at 175 % (her chip at ${await chipTop()} px)`, ['chip', 'minimap', 'foot', 'stick'])
      await p.shot('walk-phone-large-text')
      await view(IPHONE.width, IPHONE.height)
      const at100 = await setText(100)
      check(!sideways.some((x) => /over|off|tall|covered|no card|missing|false/.test(x)) && at100, 'walkphone: held sideways, the walk\'s card stands between the thumbs above the HUD\'s chips, or, where that band is short, under Sloane\'s chip moved up to the top row, clear of everything, its button reachable and on top', sideways.join('; '))
      // An Android phone's page held upright (360 x 552 CSS px: a 360 px wide phone under its browser's address bar and
      // toolbar), still in the shop. The band between Sloane's chip and the thumbs is all the city there is, so the card
      // folds to a strip under the HUD's header: a touch on the look area folds it, a tap on the strip opens it, and open
      // it stands clear of her chip, the strip, the minimap, the HUD's chips and every control. The HUD's chips at the
      // foot (the shop's Browse chip, the captions) stand above the stick and left of the buttons, and take a tap: the
      // HUD's layer is over the touch layer, whose look area covers the right half.
      {
        await view(360, 552)
        const folds = []
        const strip = () => p.eval(`(() => { const s = document.querySelector('[data-walk-strip]'); if (!s) return null; const r = s.getBoundingClientRect(); return { open: s.getAttribute('aria-expanded') === 'true', stage: s.getAttribute('data-walk-strip'), at: [r.x + r.width / 2, r.y + r.height / 2], hit: s.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)) } })()`)
        // A point on the look area that nothing stands over (found, not assumed: the card's and the chips' boxes move).
        const lookAt = () => p.eval(`(() => { for (let y = Math.round(innerHeight * 0.2); y < innerHeight * 0.8; y += 8) for (let x = innerWidth - 24; x > innerWidth / 2; x -= 8) { const e = document.elementFromPoint(x, y); if (e && e.closest('[data-touch="look"]')) return [x, y] } return null })()`)
        const tapAt = async (at, id) => { await p.touch('touchStart', [[at[0], at[1], id]]); await p.touch('touchEnd', []); await p.frames(3); await new Promise((r) => setTimeout(r, 300)) }
        let st = await strip()
        if (!st) folds.push('no strip')
        else {
          if (!st.hit) folds.push('the strip does not take a tap')
          if (!st.open) { await tapAt(st.at, 60); st = await strip() }
          const opened = await boxes()
          if (!st?.open || !opened.walk) folds.push('the strip did not open the card')
          else {
            const bad = clear(opened)
            for (const k of ['chip', 'minimap', 'stick', 'strip']) if (!opened.others.some((o) => o.k === k)) bad.push(`missing ${k}`)
            if (!(await reachable())) bad.push('its button is covered or gone')
            if (bad.length) folds.push(`open: ${bad.join(', ')}`)
          }
          const look = await lookAt()
          if (!look) folds.push('no free point on the look area')
          else {
            await tapAt(look, 61)
            st = await strip()
            const gone = await p.eval(`!document.querySelector('[data-walk]')`)
            if (!gone || st?.open !== false) folds.push(`a touch on the look area left the card open (${gone}, ${st?.open})`)
          }
          await tapAt((await strip()).at, 62)
          st = await strip()
          if (!st?.open || !(await p.eval(`!!document.querySelector('[data-walk-show]')`))) folds.push('a tap on the strip did not open it again')
        }
        const foot = await p.eval(`(() => {
          const box = (e) => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom } }
          const f = document.querySelector('[data-hud="foot"]'), shop = document.querySelector('[data-hint="shop"]')
          const controls = [...document.querySelectorAll('[data-touch]')].filter((e) => e.getAttribute('data-touch') !== 'look' && e.getBoundingClientRect().width > 0)
          const meets = (a, b) => a.r > b.l + 1 && a.l < b.r - 1 && a.b > b.t + 1 && a.t < b.b - 1
          const r = shop?.getBoundingClientRect()
          return { foot: !!f, under: f ? controls.filter((c) => meets(box(f), box(c))).map((c) => c.getAttribute('data-touch')) : [], shop: !!shop, hit: !!r && shop.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)) } })()`)
        if (!foot.foot || !foot.shop) folds.push(`no HUD chips at the foot (${foot.foot}, shop ${foot.shop})`)
        if (foot.under.length) folds.push(`the HUD's chips at the foot under ${foot.under.join(', ')}`)
        if (foot.shop && !foot.hit) folds.push('the Browse chip does not take a tap')
        await p.shot('walk-phone-android-upright')
        check(folds.length === 0, 'walkphone: on an Android phone\'s page upright (360 x 552) the card folds to its strip at a touch on the look area and opens from it, clear of everything; the HUD\'s chips at the foot stand clear of the stick and the buttons, and the Browse chip takes a tap', folds.join('; ') || `strip ${st?.stage}`)
      }
      // At the wheel: sideways the car's buttons fill the band, so the card steps aside; upright it is folded to its strip
      // (getting into a car folds it), and opened from the strip it keeps under her chip, above the car's buttons.
      await view(IPHONE.width, IPHONE.height)
      const car = await p.eval(nearestCarParked(0))
      let inCar = false
      if (car >= 0) {
        await p.waitFor(`Math.abs(window.__SIM__.engine.sim.state.poses[${car} * 28 + 8]) < 0.2`, 60_000).catch(() => {})
        for (const [ox, oz] of SIDES) {
          await p.eval(`(() => { const P = window.__SIM__.engine.sim.state.poses; window.__SIM__.teleport(P[${car} * 28] + ${ox}, P[${car} * 28 + 2] + ${oz}) })()`)
          if (await p.waitFor('window.__SIM__.snapshot().input.nearVehicle', 15_000).then(() => true, () => false)) break
        }
        // Beside the car on the Android page upright (360 x 552) the Enter car button stands above the Menu, so the band
        // under her chip is short: the open card stands above her chip instead, over the HUD's header, the strip and the
        // minimap (none takes a touch while it is open: it keeps its own), never over her chip (the stages ask for a tap
        // on it) nor a control.
        await view(360, 552)
        if (await p.eval(`document.querySelector('[data-walk-strip]')?.getAttribute('aria-expanded') === 'false'`)) await tapOn({ pick: `(b) => b.hasAttribute('data-walk-strip')` }, 30)
        await p.waitFor(`!!document.querySelector('[data-walk]')`, 5_000).catch(() => {})
        await p.frames(2)
        const beside = await boxes()
        const near = !beside.walk ? ['no card'] : beside.others.filter((o) => o.k !== 'strip' && o.k !== 'minimap' && meets(beside.walk, o)).map((o) => `over ${o.k}`)
        if (!(await p.eval(`[...document.querySelectorAll('[data-touch]')].some((b) => b.textContent.trim() === 'Enter car' && b.getBoundingClientRect().width > 0)`))) near.push('no Enter car button')
        if (beside.walk && (beside.walk.t < -1 || beside.walk.b > beside.h + 1)) near.push(`off screen ${JSON.stringify(beside.walk)}`)
        const chipBox = beside.others.find((o) => o.k === 'chip')
        if (beside.walk && chipBox && beside.walk.b > chipBox.t + 1) near.push('not above her chip')
        if (await p.eval(`document.querySelector('[data-walk]')?.hasAttribute('data-walk-through') ?? true`)) near.push('lets touches through above her chip')
        if (!(await reachable())) near.push('its button is covered or gone')
        await p.shot('walk-phone-beside-car')
        check(near.length === 0, 'walkphone: beside a car on the Android page upright the open card stands above Sloane\'s chip, clear of it and of every control, and keeps its touches', near.join('; ') || `${beside.walk.t}..${beside.walk.b}, her chip at ${chipBox?.t}`)
        await view(IPHONE.width, IPHONE.height)
        if (await tapOn('Enter car', 31)) inCar = await p.waitFor(`window.__SIM__.snapshot().input.mode === 'vehicle'`, 20_000).then(() => true, () => false)
      }
      if (inCar) {
        await p.frames(3)
        const parked = await p.eval(`!document.querySelector('[data-walk]')`)
        await view(390, 844)
        const folded = await p.eval(`!document.querySelector('[data-walk]') && document.querySelector('[data-walk-strip]')?.getAttribute('aria-expanded') === 'false'`)
        if (folded) await tapOn({ pick: `(b) => b.hasAttribute('data-walk-strip')` }, 33)
        await p.waitFor(`!!document.querySelector('[data-walk]')`, 5_000).catch(() => {})
        await p.frames(2)
        const wheel = await boxes()
        await p.shot('walk-phone-wheel')
        await view(IPHONE.width, IPHONE.height)
        await tapOn('Exit car', 32)
        const out = await p.waitFor(`window.__SIM__.snapshot().input.mode !== 'vehicle' && !!document.querySelector('[data-walk-show]')`, 20_000).then(() => true, () => false)
        check(parked && folded && clear(wheel).length === 0 && out, 'walkphone: at the wheel the card steps aside held sideways, is folded upright and, opened from its strip, keeps under her chip and above the car\'s buttons, and is back on foot', `sideways away ${parked}; upright folded ${folded}, opened ${JSON.stringify(wheel.walk)} ${clear(wheel).join(', ')}; back on foot ${out}`)
      } else check(false, 'walkphone: the Enter car button enters the nearest car', `car ${car}`)
      // The console from the touch Menu before the last stage passes nothing (the walk is held until it reaches the
      // console there); the exit program typed in it ends the walk from the stage it is on, a knowing visitor's way out.
      await view(IPHONE.width, IPHONE.height)
      const before = await p.eval('window.__SIM__.walk()')
      // Left alone on that stage, the walk lends a hand on the touch control it asks for (firstWalk.ts assistTargetOf:
      // the stick on the first stage): lit here, so the walk ending below has a ring (and on a car or indoor stage, a
      // marker) to take back.
      const lit = await p.waitFor(`document.documentElement.dataset.walkAssist`, 15_000).catch(() => null)
      const marked = await p.eval('window.__SIM__.snapshot().output.beacon?.label ?? null')
      let early = 'the Menu did not open'
      if (await tapOn(MENU, 50) && await p.waitFor(`!!document.querySelector('[role="menu"]')`, 5_000).then(() => true, () => false)) {
        const item = await tapOn({ pick: `(b) => b.getAttribute('data-menu-item') === 'console'` }, 51)
        const opened = item && await p.waitFor(`!!document.querySelector('[aria-label$="Ring-0 terminal"][data-open]')`, 10_000).then(() => true, () => false)
        await p.frames(3)
        early = opened ? String(await p.eval('window.__SIM__.walk()')) : `the Console item ${item ? 'did not open it' : 'is missing'}`
      }
      check(before !== null && before !== 'console' && early === before, 'walkphone: the console opened from the touch Menu before the last stage passes nothing', `stage ${before} -> ${early}`)
      await p.eval(`document.querySelector('[aria-label="Ring-0 command line"]')?.focus()`)
      const seal = await p.command('noir let seal = verify_ring0();', /verify_ring0: seal [0-9a-f]{8}/, 30_000)
      const swarm = await p.command('noir let swarm = spawn_subagents(24, "sim2real_workplaces");', /spawn_subagents: \d+ of 24/, 30_000)
      const unlock = await p.command('noir unlock_city(seal, swarm);', /unlock_city: /, 30_000)
      const over = await p.waitFor(`window.__SIM__.walk() === null && !document.querySelector('[data-walk]') && !document.querySelector('[data-walk-strip]')`, 10_000).then(() => true, () => false)
      const told = await p.waitFor(`/The city is open: nothing is held back any more/.test(${CONSOLE_LOG}?.innerText ?? '')`, 10_000).then(() => true, () => false)
      check(seal !== null && swarm !== null && /unlock_city: the city is yours/.test(unlock ?? '') && over && told, `walkphone: the exit program typed in the console ends the walk from stage ${before}, card and strip gone, Sloane's line printed`, `${lastLine(seal)} | ${lastLine(swarm)} | ${lastLine(unlock)} | over ${over}, printed ${told}`)
      const unlit = await p.waitFor('document.documentElement.dataset.walkAssist === undefined && window.__SIM__.snapshot().output.beacon === undefined', 5_000).then(() => true, () => false)
      check(typeof lit === 'string' && unlit, `walkphone: left idle on stage ${before} the walk lends a hand on the touch ${lit ?? 'control'}, and once the walk is over that ring${marked ? ' and the marker are' : ' is'} gone`,
        `lit ${lit}, marker ${marked}, after: ring ${await p.eval('document.documentElement.dataset.walkAssist ?? null')}, marker ${await p.eval('window.__SIM__.snapshot().output.beacon?.label ?? null')}`)
      p.saveTranscript('walkphone')
      p.health('walkphone')
    } finally { await p.b.close() }
  },

  async lakefront(chrome, origin) {
    const p = await open(chrome)
    try {
      // Medium pinned: the lowest tier that draws the sun's shadow, so every material of the region is built for that pass.
      await p.goto(`${origin}/?map=lakefront&${LIGHT}&quality=2`)
      await p.booted()
      // The rooms as the page drew them (the lots it picked from the pack) and as the physics worker's crowd was handed
      // them (SimMeta.rooms: the worker builds them from the lots it was sent).
      const r = await p.eval(`(() => { const e = window.__SIM__.engine, s = window.__SIM__.snapshot()
        return { region: e.places !== null, window: e.streets !== null, drawn: e.rooms.length, crowd: e.sim.meta.rooms, rooms: e.rooms.map((r) => r.k + ',' + r.m).join(' '),
          people: s.process.pedestrians, working: s.process.working, errors: window.__SIM__.errors().slice(0, 5) } })()`)
      check(r.region && r.window, 'lakefront: ?map=lakefront walks the generated metropolis through its street window', `region ${r.region}, window ${r.window}`)
      check(r.people > 0, 'lakefront: the window has people', `${r.people} pedestrians`)
      // The painted night light covers the whole map (region/paintedLight.ts paintGrid): 64 blocks and 24 m round them, a
      // texel every 2 m, baked at boot and uploaded with its mips without an error.
      const paint = await p.eval('window.__SIM__.engine.world.paintStats')
      check(paint && paint.size === 1304 && paint.ms > 0, 'lakefront: the painted light is the whole map\'s, 1304 texels a side', JSON.stringify(paint))
      // Sixteen: the placement shares all sixteen out over the whole map (region/placement.ts; placement.test.ts pins
      // seed 1337's lots), and every one is drawn and handed to the worker; the crowd commutes to those on the window.
      check(r.drawn === 16 && r.crowd === 16, 'lakefront: sixteen indoor workplaces drawn, and sixteen reached the worker\'s crowd', `${r.drawn} drawn, ${r.crowd} in the worker's crowd`)
      // The places stand in all five regions, and the visitor starts in the one they chose (the metropolis by default),
      // with the HUD's line led by that region's name.
      const spread = await p.eval(`(() => { const e = window.__SIM__.engine, c = window.__SIM__.snapshot().customer
        const all = [...e.rooms.map((r) => r.door), ...e.shops.map((s) => s.door), ...e.homes.map((h) => h.door)]
        return { regions: [...new Set(all.map((d) => e.places.quarter(d.x, d.z)))].filter(Boolean).length, places: all.length,
          here: e.places.quarter(c.x, c.z), district: c.district } })()`)
      check(spread.places === 28 && spread.regions === 5, 'lakefront: the 28 places stand in all five regions', `${spread.places} places in ${spread.regions} regions`)
      check(spread.here === 'Lakefront Metropolis' && spread.district.startsWith('Lakefront Metropolis · '), 'lakefront: the visitor starts in Lakefront Metropolis and the HUD says so', `${spread.here}; ${spread.district}`)
      check(Number.isInteger(r.working) && r.working >= 0, 'lakefront: the HUD counts who is at work indoors', `working ${r.working}`)
      // The window's transit (region/transit.ts): the realm schedules craft on the window's own network (its elevated loop,
      // drone corridors and racetrack at least) and the page draws them and the painted crossings.
      const c = await p.eval(`(() => { const e = window.__SIM__.engine, kinds = {}
        for (const t of (e.craftView?.tracks ?? [])) kinds[t.kind] = (kinds[t.kind] ?? 0) + 1
        return { craft: e.sim.meta.craft, view: e.craftView !== null, kinds, markings: e.world.scene.children.some((m) => m.name === 'RegionMarkings') } })()`)
      check(c.craft > 0 && c.view && c.kinds.train === 1 && c.kinds.drone > 0 && c.kinds.plane === 1, 'lakefront: the window has scheduled craft on its own loop, corridors and racetrack, and the page draws them', `${c.craft} craft, view ${c.view}, kinds ${JSON.stringify(c.kinds)}`)
      check(c.markings, 'lakefront: the zebra crossings are drawn')
      const f0 = (await p.snap()).crowdFrames
      const advanced = await p.waitFor(`window.__SIM__.snapshot().process.crowdFrames > ${f0 + 2}`, 60_000).then(() => true, () => false)
      check(advanced, 'lakefront: the crowd simulation advances', `${f0} -> ${(await p.snap()).crowdFrames}`)
      // Medium's 1024 cascades (the atlas two of them wide), not the parked map a tier without shadows keeps: the sun's shadow
      // pass has drawn the region, so every shadowed shader was built (health() below fails on any one three could not build).
      const shadow = await p.waitFor(`(() => { const sh = window.__SIM__.engine.world.sun.shadow
        return window.__SIM__.engine.world.sun.castShadow && sh.mapSize.x === 1024 && sh.map?.width === 2048 && sh.map?.height === 1024 && sh.camera.far === 120 })()`, 60_000).then(() => true, () => false)
      await p.frames(3)
      check(shadow, 'lakefront: at Medium the sun\'s two shadow cascades draw the region to 120 m (the 2048 × 1024 atlas allocated)')
      check(r.errors.length === 0, 'lakefront: the engine recorded no error', r.errors.join(' | ').slice(0, 300))
      await p.shot('lakefront')
      p.health('lakefront')
      // ?place= says which region to stand in: the same 28 places, another start, in The Grand Ravine, its name leading.
      await reload(p, `${origin}/?map=lakefront&place=the-grand-ravine&${LIGHT}`)
      const ravine = await p.eval(`(() => { const e = window.__SIM__.engine, c = window.__SIM__.snapshot().customer
        return { here: e.places.quarter(c.x, c.z), district: c.district, rooms: e.rooms.map((r) => r.k + ',' + r.m).join(' '),
          people: window.__SIM__.snapshot().process.pedestrians, errors: window.__SIM__.errors().slice(0, 5) } })()`)
      check(ravine.here === 'The Grand Ravine' && ravine.district.startsWith('The Grand Ravine · '), 'lakefront: ?place=the-grand-ravine starts the visitor in The Grand Ravine and the HUD says so', `${ravine.here}; ${ravine.district}`)
      check(ravine.rooms === r.rooms, 'lakefront: the workplaces stand on the same lots whichever region the visitor starts in')
      check(ravine.people > 0 && ravine.errors.length === 0, 'lakefront: the ravine\'s window has people and the engine recorded no error', `${ravine.people} pedestrians; ${ravine.errors.join(' | ').slice(0, 300)}`)
      await p.shot('lakefront-ravine')
      p.health('lakefront ravine')
    } finally { await p.b.close() }
  },

  /**
   * The seven homes (src/01_Initialize_World/properties.ts) and their deeds, on the progression keeper (a new operator,
   * level 1): the only purchase is the Micro-Loft's free deed. The design house's card sells it and goes there (Go home); the
   * doorstep card (HomeCard.tsx) opens inside the home and holds the avatar still; the Penthouse's card rides a visitor
   * up to its sky floor, which holds them and whose staged furniture is solid; the lakefront metropolis has the seven
   * too, none with a sky floor, and the deed bought in the city is still owned there.
   */
  async homes(chrome, origin) {
    const p = await open(chrome)
    const at = (sel) => `document.querySelector(${JSON.stringify(sel)})`
    try {
      await p.goto(`${origin}/?${LIGHT}&seed=1337`)
      await p.booted()
      const homes = await p.eval('window.__SIM__.homes()')
      check(homes.length === 7 && homes.every((h, i) => h.home === i && h.name && h.address), 'homes: seed 1337 has its seven homes, each with its deed\'s name and its address', homes.map((h) => `${h.home} ${h.name} (${h.address})`).join(', '))
      await p.mouse('mousePressed', 480, 270, 1)
      await p.mouse('mouseReleased', 480, 270)
      // Into Lintel & Lumen Design House, and B opens its card.
      const shop = await p.eval(`window.__SIM__.shops().find((s) => s.kind === 'designHouse')`)
      await p.eval(`window.__SIM__.teleport(${shop.fitting.x}, ${shop.fitting.z})`)
      const inShop = await p.waitFor(`window.__SIM__.snapshot().customer.shop?.kind === 'designHouse'`, 30_000).then(() => true, () => false)
      check(inShop, 'homes: the avatar stands in Lintel & Lumen Design House')
      await p.tap('KeyB', 'b', 66)
      const card = await p.waitFor(`!!${at('aside[data-store="designHouse"] [data-item="224"]')}`, 20_000).then(() => true, () => false)
      check(card, 'homes: B opens the design house\'s card, the deeds on sale in it')
      const rows = await p.eval(`(() => { const row = (id) => ${at('aside[data-store="designHouse"]')}?.querySelector('[data-item="' + id + '"]')
        return { loft: row(224)?.getAttribute('data-verdict'), pier: row(226)?.getAttribute('data-verdict'), pierWhy: row(226)?.querySelector('[data-why]')?.textContent ?? '',
          place: row(224)?.querySelector('[data-place]')?.textContent ?? '', go: row(224)?.querySelector('[data-action="go"]')?.textContent ?? '' } })()`)
      check(rows.loft === '0' && rows.pier === '2' && /needs level 6/.test(rows.pierWhy), 'homes: the Micro-Loft\'s deed can be had, and the Pierside Timber Loft\'s asks for level 6', JSON.stringify(rows))
      check(rows.go === 'Visit' && rows.place.startsWith(homes[0].address), 'homes: the loft\'s row says where it stands and offers Visit', `${rows.go}: ${rows.place}`)
      // Claim the loft: free, so the operator's credits stay as they were.
      const before = await p.eval('window.__SIM__.shopkeeper.purse.credits()')
      await p.eval(`${at('aside[data-store="designHouse"] [data-item="224"] [data-action="buy"]')}?.click()`)
      const owned = await p.waitFor(`!!${at('aside[data-store="designHouse"] [data-item="224"][data-owned]')}`, 10_000).then(() => true, () => false)
      const bought = await p.eval(`({ said: ${at('aside[data-store="designHouse"] [data-said]')}?.textContent ?? '', credits: window.__SIM__.shopkeeper.purse.credits(), go: ${at('aside[data-store="designHouse"] [data-item="224"] [data-action="go"]')}?.textContent ?? '' })`)
      check(owned && bought.credits === before && /Metro-Line Micro-Loft is yours/.test(bought.said), 'homes: the loft\'s deed is claimed for nothing, and the card says where it is', `${bought.said}; ${bought.credits} credits`)
      check(bought.go === 'Go home', 'homes: the owned deed\'s row offers Go home', bought.go)
      // Go home: the sidewalk in front of the loft's doorway, the store card closed behind.
      await p.eval(`${at('aside[data-store="designHouse"] [data-item="224"] [data-action="go"]')}?.click()`)
      const a = homes[0].arrival
      const arrived = await p.waitFor(`(() => { const v = window.__SIM__.engine.sim.state.avatar; return Math.hypot(v.x - ${a.x}, v.z - ${a.z}) < 0.6 })()`, 30_000).then(() => true, () => false)
      check(arrived, 'homes: Go home puts the avatar on the sidewalk in front of the loft\'s doorway', JSON.stringify({ arrival: a, at: await p.snap().then((s) => ({ x: s.x, z: s.z })) }))
      const closed = await p.waitFor(`!${at('aside[data-store]')}`, 10_000).then(() => true, () => false)
      check(closed, 'homes: the design house\'s card closed once the avatar left the shop')
      // W walks in through the planters' centre gap; the chip says the home is the player's. The canvas is clicked
      // first, as a person would: Sloane's name field takes the focus back when the card goes.
      await p.mouse('mousePressed', 480, 270, 1)
      await p.mouse('mouseReleased', 480, 270)
      await p.key('keyDown', 'KeyW', 'w', 87)
      const inside = await p.waitFor(`window.__SIM__.snapshot().customer.home?.index === 0`, 30_000).then(() => true, () => false)
      await p.frames(6)
      await p.key('keyUp', 'KeyW', 'w', 87)
      check(inside, 'homes: W walks the avatar into the loft')
      const chip = await p.waitFor(`(() => { const c = ${at('[data-hint="home"]')}; return c && c.textContent })()`, 10_000).catch(() => '')
      const snap = await p.eval('window.__SIM__.snapshot().customer')
      check(/Furnish Metro-Line Micro-Loft/.test(chip ?? '') && snap.home?.owned === true && (snap.ownedHomes & 1) === 1, 'homes: the HUD\'s chip offers to furnish the loft, which is yours', `${chip}; ${JSON.stringify(snap.home)} owned ${snap.ownedHomes}`)
      // B opens the doorstep card, which says Yours; the avatar stands still under it, W held or not.
      await p.tap('KeyB', 'b', 66)
      const doorstep = await p.waitFor(`!!${at('aside[data-home="0"]')}`, 10_000).then(() => true, () => false)
      const yours = await p.eval(`({ yours: ${at('aside[data-home="0"] [data-yours]')}?.textContent ?? '', card: window.__SIM__.snapshot().customer.home?.card === true })`)
      check(doorstep && yours.yours === 'Yours' && yours.card, 'homes: B opens the loft\'s doorstep card, and it says Yours', JSON.stringify(yours))
      const h0 = await p.snap()
      await p.eval(`window.__SIM__.hold('KeyW', true)`)
      await p.frames(10)
      await p.eval(`window.__SIM__.hold('KeyW', false)`)
      const h1 = await p.snap()
      check(dist(h0, h1) < 0.05, 'homes: under the doorstep card the avatar stands still with W held', `${dist(h0, h1).toFixed(3)} m`)
      await p.tap('Escape', 'Escape', 27)
      const gone = await p.waitFor(`!${at('aside[data-home]')} && window.__SIM__.snapshot().customer.home?.card === false`, 10_000).then(() => true, () => false)
      check(gone, 'homes: Esc closes the doorstep card')
      // The Penthouse's sky floor: walked into the hall (onto its apron, 3 m in from the doorway), B opens the deed's
      // card for a visitor (level 1), and its Go up rides there.
      const pent = homes[3]
      check(!!pent.sky && pent.sky.y > 60, 'homes: seed 1337\'s Penthouse has a sky floor up its tower', JSON.stringify(pent.sky))
      const inward = Math.hypot(pent.cx - pent.door.x, pent.cz - pent.door.z)
      await p.eval(`window.__SIM__.teleport(${pent.door.x + (3 * (pent.cx - pent.door.x)) / inward}, ${pent.door.z + (3 * (pent.cz - pent.door.z)) / inward})`)
      const inPent = await p.waitFor(`window.__SIM__.snapshot().customer.home?.index === 3`, 30_000).then(() => true, () => false)
      check(inPent, 'homes: the avatar stands in the Penthouse\'s hall')
      await p.tap('KeyB', 'b', 66)
      const row = await p.waitFor(`!!${at('aside[data-home="3"] [data-action="floor"]')}`, 10_000).then(() => true, () => false)
      const up = await p.eval(`({ text: ${at('aside[data-home="3"] [data-action="floor"]')}?.textContent ?? '', off: ${at('aside[data-home="3"] [data-action="floor"]')}?.disabled ?? true, line: ${at('aside[data-home="3"] [data-floor]')}?.textContent ?? '' })`)
      check(row && up.text === 'Go up' && !up.off && /m up the tower/.test(up.line), 'homes: B opens the Penthouse\'s card, whose floor row offers Go up to a visitor', JSON.stringify(up))
      await p.eval(`${at('aside[data-home="3"] [data-action="floor"]')}?.click()`)
      const rode = await p.waitFor(`Math.abs(window.__SIM__.engine.sim.state.avatar.feetY - ${pent.sky.y}) < 0.1 && window.__SIM__.snapshot().customer.home?.room === 7`, 30_000).then(() => true, () => false)
      const upstairs = await p.waitFor(`!${at('aside[data-home]')}`, 10_000).then(() => true, () => false)
      const skyChip = await p.waitFor(`(() => { const c = ${at('[data-hint="home"]')}; return c && /sky floor/.test(c.textContent) && c.textContent })()`, 10_000).catch(() => '')
      check(rode && upstairs && /sky floor/.test(skyChip ?? ''), 'homes: Go up puts the avatar on the sky floor, the card closed, the chip naming the sky floor', `${skyChip}; feet ${(await p.eval('window.__SIM__.engine.sim.state.avatar.feetY')).toFixed(2)} at ${pent.sky.y}`)
      // W walks from the arrival toward the far glass; the staged sofa (solid, at the floor's height) stops it.
      const where = `(() => { const v = window.__SIM__.engine.sim.state.avatar, n = ${inward}
        return { x: v.x, z: v.z, feet: v.feetY, u: ((v.x - ${pent.cx}) * (${pent.door.x} - ${pent.cx}) + (v.z - ${pent.cz}) * (${pent.door.z} - ${pent.cz})) / n } })()`
      const s0 = await p.eval(where)
      await p.eval(`window.__SIM__.hold('KeyW', true)`)
      const went = await p.waitFor(`(() => { const v = window.__SIM__.engine.sim.state.avatar; return Math.hypot(v.x - ${s0.x}, v.z - ${s0.z}) >= 3.6 })()`, 30_000).then(() => true, () => false)
      await p.frames(90)
      await p.eval(`window.__SIM__.hold('KeyW', false)`)
      const s1 = await p.eval(where)
      const moved = Math.hypot(s1.x - s0.x, s1.z - s0.z)
      check(went && moved >= 3.6 && moved <= 5 && s1.u >= 1.6 && Math.abs(s1.feet - pent.sky.y) < 0.1, 'homes: upstairs W walks from the arrival until the staged sofa stops it, on the floor', `moved ${moved.toFixed(2)} m to u ${s1.u.toFixed(2)}, feet ${s1.feet.toFixed(2)}`)
      await p.shot('homes-sky')
      await p.shot('homes')
      const errs = (await p.snap()).errors
      check(errs.length === 0, 'homes: the engine recorded no error', errs.join(' | ').slice(0, 300))
      p.health('homes')

      // The lakefront metropolis, in the same browser: its seven homes, and the loft still owned. reload() marks the
      // city's page first, so the checks below cannot read it while the new one commits.
      await reload(p, `${origin}/?map=lakefront&${LIGHT}`)
      const lake = await p.eval(`({ region: window.__SIM__.engine.places !== null, homes: window.__SIM__.homes().length, kept: window.__SIM__.engine.homes.length, owned: window.__SIM__.snapshot().customer.ownedHomes })`)
      check(lake.region && lake.homes === 7 && lake.kept === 7, 'homes: the lakefront metropolis has its seven homes', JSON.stringify(lake))
      check((lake.owned & 1) === 1, 'homes: the loft claimed in the city is still owned there (one browser record)', `owned ${lake.owned}`)
      const noSky = await p.eval('window.__SIM__.homes().every((h) => h.sky === null)')
      check(noSky, 'homes: no home in the lakefront metropolis has a sky floor')
      p.health('homes lakefront')
    } finally { await p.b.close() }
  },

  /**
   * Furnishing (HomeCard.tsx's furnishing view, slice 2b) in the loft, by keyboard. The loft is claimed through the
   * shopkeeper, and the operator's record then gets level 2 and 3,000 credits by hand (a new operator has 150, and no
   * furniture costs less than 1,100): the record in this browser rewritten and sealed again as progression.ts sealOf
   * does, then the page reloaded, which is the only way a record changes outside the page's own keeper. In the loft B
   * opens the furnishing view; the strip's Order buys a bookcase and a sofa; E takes the bookcase in hand, the arrows
   * move the cursor and Enter places it; Q takes the sofa and it is placed the same way. Each piece is one more
   * collider in the physics realm. A real mouse click on View leaves that button focused, and Chromium counts the next
   * key as keyboard use (:focus-visible) before the key's own handlers run: Enter must still be the card's Place (with
   * the sofa in hand over the sofa, it picks that sofa up), never a second press of View; Z undoes it. Done closes the
   * view, the layout is saved in this browser, and after a reload the loft still has both pieces, both solid, and the
   * view says so.
   */
  async furnish(chrome, origin) {
    const p = await open(chrome)
    const at = (sel) => `document.querySelector(${JSON.stringify(sel)})`
    const view = 'aside[data-home="0"][data-furnish] [data-furnishing]'
    const colliders = () => p.eval('window.__SIM__.engine.sim.state.physics.colliders')
    // Go home, then W walks in through the planters (the canvas clicked first, as a person would).
    const walkIn = async () => {
      await p.eval('window.__SIM__.engine.goHome(0)')
      const a = (await p.eval('window.__SIM__.homes()'))[0].arrival
      await p.waitFor(`(() => { const v = window.__SIM__.engine.sim.state.avatar; return Math.hypot(v.x - ${a.x}, v.z - ${a.z}) < 0.6 })()`, 30_000).catch(() => {})
      await p.mouse('mousePressed', 480, 270, 1)
      await p.mouse('mouseReleased', 480, 270)
      await p.key('keyDown', 'KeyW', 'w', 87)
      const inside = await p.waitFor(`window.__SIM__.snapshot().customer.home?.index === 0`, 30_000).then(() => true, () => false)
      await p.frames(6)
      await p.key('keyUp', 'KeyW', 'w', 87)
      await p.frames(10)
      return inside
    }
    const cursor = () => p.eval(`${at(view)}?.getAttribute('data-cursor') ?? ''`)
    // The arrows, one cell a press, until the cursor stands on (c, r): ← → are columns, ↑ ↓ rows (the back at the top).
    const moveTo = async (c, r) => {
      for (let i = 0; i < 64; i++) {
        const now = await cursor()
        const [nc, nr] = now.split(',').map(Number)
        if (nc === c && nr === r) return true
        const [code, vk] = nc < c ? ['ArrowRight', 39] : nc > c ? ['ArrowLeft', 37] : nr < r ? ['ArrowDown', 40] : ['ArrowUp', 38]
        await p.tap(code, code, vk)
        await p.waitFor(`(${at(view)}?.getAttribute('data-cursor') ?? '') !== ${JSON.stringify(now)}`, 10_000).catch(() => {})
      }
      return false
    }
    const inHand = async (id, code, key, vk) => {
      for (let i = 0; i < 4 && (await p.eval(`${at(view)}?.getAttribute('data-piece')`)) !== String(id); i++) {
        await p.tap(code, key, vk)
        await p.frames(2)
      }
      return (await p.eval(`${at(view)}?.getAttribute('data-piece')`)) === String(id)
    }
    try {
      await p.goto(`${origin}/?${LIGHT}&seed=1337`)
      await p.booted()
      // The loft claimed (free), then the record given level 2 and 3,000 credits and sealed again, and the page reloaded.
      const claimed = await p.eval(`(() => { const k = window.__SIM__.shopkeeper; k.buy(224); return k.owns(224) })()`)
      check(claimed, 'furnish: the Metro-Line Micro-Loft\'s deed is claimed')
      await p.eval(`(() => {
        const key = 'civic-simulation:progress:v1'
        const data = JSON.parse(localStorage.getItem(key))
        const w = data.words
        w[14] = 2
        w[16] = 3000
        let h = 0x811c9dc5
        for (let i = 0; i < w.length; i++) {
          if (i === 63) continue
          const v = w[i] >>> 0
          h = Math.imul(h ^ (v & 0xff), 0x01000193)
          h = Math.imul(h ^ ((v >>> 8) & 0xff), 0x01000193)
          h = Math.imul(h ^ ((v >>> 16) & 0xff), 0x01000193)
          h = Math.imul(h ^ (v >>> 24), 0x01000193)
        }
        w[63] = h | 0
        localStorage.setItem(key, JSON.stringify(data))
      })()`)
      await reload(p, `${origin}/?${LIGHT}&seed=1337`)
      const purse = await p.eval(`(() => { const k = window.__SIM__.shopkeeper; return { level: k.purse.level(), credits: k.purse.credits(), loft: k.owns(224) } })()`)
      check(purse.level === 2 && purse.credits === 3000 && purse.loft, 'furnish: the reloaded record is level 2 with 3,000 credits and the loft', JSON.stringify(purse))
      const inside = await walkIn()
      check(inside, 'furnish: the avatar walks into the loft')
      const chip = await p.waitFor(`(() => { const c = ${at('[data-hint="home"]')}; return c && c.textContent })()`, 10_000).catch(() => '')
      check(/Furnish Metro-Line Micro-Loft/.test(chip ?? ''), 'furnish: the HUD\'s chip says Furnish', chip)
      const base = await colliders()

      // B opens the furnishing view: the strip has all nine lines, none owned, the bookcase and the sofa for sale.
      await p.tap('KeyB', 'b', 66)
      const opened = await p.waitFor(`!!${at(view)}`, 10_000).then(() => true, () => false)
      const strip = await p.eval(`(() => { const s = ${at(view)}; const li = [...(s?.querySelectorAll('li[data-line]') ?? [])]
        return { lines: li.length, owned: li.filter((l) => l.hasAttribute('data-owned')).length, order: li.filter((l) => l.querySelector('[data-action="order"]')).map((l) => l.getAttribute('data-line')),
          saved: ${at('aside[data-home="0"] [data-saved]')}?.textContent ?? '' } })()`)
      check(opened && strip.lines === 9 && strip.owned === 0 && strip.order.includes('163') && strip.order.includes('164'), 'furnish: B in the owned loft opens the furnishing view, its strip of nine lines offering Order', JSON.stringify(strip))
      check(strip.saved === 'Saved in this browser · Esc or B to finish', 'furnish: the view says where it saves and how to finish', strip.saved)
      // Order the bookcase (1,100) and the sofa (1,600) from the strip.
      await p.eval(`${at(`${view} li[data-line="164"] [data-action="order"]`)}?.click()`)
      await p.waitFor(`!!${at(`${view} li[data-line="164"][data-owned]`)}`, 10_000).catch(() => {})
      await p.eval(`${at(`${view} li[data-line="163"] [data-action="order"]`)}?.click()`)
      await p.waitFor(`!!${at(`${view} li[data-line="163"][data-owned]`)}`, 10_000).catch(() => {})
      const paid = await p.eval(`(() => { const k = window.__SIM__.shopkeeper; return { credits: k.purse.credits(), bookcase: k.owns(164), sofa: k.owns(163) } })()`)
      check(paid.bookcase && paid.sofa && paid.credits === 300, 'furnish: Order buys the bookcase and the sofa through the shopkeeper', JSON.stringify(paid))

      // E takes the bookcase; the arrows bring the cursor to the back wall; Enter places it, and the realm gains its collider.
      const bookcase = await inHand(164, 'KeyE', 'e', 69)
      const reached1 = await moveTo(4, 20)
      const fit1 = await p.eval(`${at(view)}?.getAttribute('data-fit')`)
      await p.tap('Enter', 'Enter', 13)
      const placed1 = await p.waitFor(`${at(view)}?.getAttribute('data-placed') === '1'`, 10_000).then(() => true, () => false)
      check(bookcase && reached1 && fit1 === 'ok' && placed1, 'furnish: E, the arrows and Enter place the bookcase against the back wall', JSON.stringify({ bookcase, reached1, fit1, cursor: await cursor(), reason: await p.eval(`${at('aside[data-home="0"] [data-reason]')}?.textContent ?? ''`) }))
      // Q takes the sofa; placed the same way.
      const sofa = await inHand(163, 'KeyQ', 'q', 81)
      const reached2 = await moveTo(8, 23)
      const fit2 = await p.eval(`${at(view)}?.getAttribute('data-fit')`)
      await p.tap('Enter', 'Enter', 13)
      const placed2 = await p.waitFor(`${at(view)}?.getAttribute('data-placed') === '2'`, 10_000).then(() => true, () => false)
      check(sofa && reached2 && fit2 === 'ok' && placed2, 'furnish: Q, the arrows and Enter place the sofa', JSON.stringify({ sofa, reached2, fit2, cursor: await cursor(), reason: await p.eval(`${at('aside[data-home="0"] [data-reason]')}?.textContent ?? ''`) }))
      const solid = await p.waitFor(`window.__SIM__.engine.sim.state.physics.colliders === ${base + 2}`, 20_000).then(() => true, () => false)
      check(solid, 'furnish: each piece placed is one more collider in the physics realm', `${base} -> ${await colliders()}`)
      await p.shot('furnish')

      // A real mouse click on View (the button keeps the focus), then Enter with its text, as a keyboard sends it: the
      // card's Place picks up the sofa under the cursor, and View is not pressed a second time. Z puts the sofa back.
      const viewButton = await p.eval(`(() => { const r = ${at('aside[data-home="0"] [data-action="view"]')}?.getBoundingClientRect(); return r ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null })()`)
      if (viewButton) {
        await p.mouse('mousePressed', viewButton.x, viewButton.y, 1)
        await p.mouse('mouseReleased', viewButton.x, viewButton.y)
      }
      const turned = await p.waitFor(`${at(view)}?.getAttribute('data-view') === '1'`, 10_000).then(() => true, () => false)
      const focused = await p.eval(`document.activeElement?.getAttribute('data-action') ?? ''`)
      await p.b.send('Input.dispatchKeyEvent', { type: 'keyDown', code: 'Enter', key: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13, text: '\r' })
      await p.b.send('Input.dispatchKeyEvent', { type: 'keyUp', code: 'Enter', key: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 })
      const picked = await p.waitFor(`${at(view)}?.getAttribute('data-placed') === '1'`, 10_000).then(() => true, () => false)
      await p.frames(4)
      const views = await p.eval(`${at(view)}?.getAttribute('data-view') ?? ''`)
      check(turned && focused === 'view' && picked && views === '1', 'furnish: after a mouse click on View, Enter is still the card\'s Place (it picks up the sofa) and never presses View again', JSON.stringify({ turned, focused, picked, views }))
      await p.tap('KeyZ', 'z', 90)
      const undone = await p.waitFor(`${at(view)}?.getAttribute('data-placed') === '2' && ${at(view)}?.getAttribute('data-piece') === '163'`, 10_000).then(() => true, () => false)
      check(undone, 'furnish: Z puts the sofa back', await p.eval(`${at(view)}?.getAttribute('data-placed') ?? 'no view'`))

      // Done closes the view and the engine's hold; the layout is in this browser's record.
      await p.eval(`${at('aside[data-home="0"] [data-action="done"]')}?.click()`)
      const done = await p.waitFor(`!${at('aside[data-home]')} && window.__SIM__.snapshot().customer.home?.card === false`, 10_000).then(() => true, () => false)
      check(done, 'furnish: Done closes the furnishing view')
      const saved = await p.eval(`(() => { try { return JSON.parse(localStorage.getItem('civic-simulation:home:v1')).homes[0] } catch { return null } })()`)
      const pieces = saved?.[2] ?? []
      const has = (id, c, r) => pieces.some((q) => q[0] === id && q[1] === c && q[2] === r && q[3] === 0)
      check(pieces.length === 2 && has(164, 4, 20) && has(163, 8, 23), 'furnish: the loft\'s layout is saved in this browser', JSON.stringify(saved))
      const errs = (await p.snap()).errors
      check(errs.length === 0, 'furnish: the engine recorded no error', errs.join(' | ').slice(0, 300))
      p.health('furnish')

      // Reloaded: the loft keeps both pieces, solid, and the view opens on them.
      await reload(p, `${origin}/?${LIGHT}&seed=1337`)
      const back = await walkIn()
      const again = await p.waitFor(`window.__SIM__.engine.sim.state.physics.colliders === ${base + 2}`, 30_000).then(() => true, () => false)
      check(back && again, 'furnish: after a reload the loft\'s two pieces are still solid', `${base + 2} expected, ${await colliders()}`)
      await p.tap('KeyB', 'b', 66)
      const kept = await p.waitFor(`${at(view)}?.getAttribute('data-placed') === '2'`, 10_000).then(() => true, () => false)
      check(kept, 'furnish: after a reload the furnishing view has both pieces placed', await p.eval(`${at(view)}?.getAttribute('data-placed') ?? 'no view'`))
      await p.tap('Escape', 'Escape', 27)
      await p.waitFor(`!${at('aside[data-home]')}`, 10_000).catch(() => {})
      p.health('furnish reloaded')
    } finally { await p.b.close() }
  },

  /**
   * A rest at home (HomeCard.tsx's Rest tab, progress.ts restOffer and restTake) in the Brownstone, by keyboard and by
   * a real mouse. The loft is claimed first (free: it puts the record in this browser), then the record gets level 3
   * and 7,500 credits by hand, sealed again as progression.ts sealOf does, and the page reloaded; the Brownstone's
   * deed, a bookcase and an agent workstation are bought through the shopkeeper, and the Brownstone's layout written with that bookcase
   * standing where its show home had one (the layout is read once at mount, so reloaded again). In the Brownstone B
   * opens the furnishing view and 4 its Rest tab: +1 for one kind of furniture, and a Rest button for a finger that
   * the panel describes. Enter rests: a hero point, a new round, word 40 of the record at 30 checks of +1. A real click
   * on Rest while it lasts is refused and changes nothing. The HUD's chip ends with "prepared +1" (and says so to a
   * screen reader), the console's next check carries the +1 and `progress` counts 29 more checks, and after a reload
   * the record, the chip and `progress` still do. Then staff at home (HomeCard.tsx's Staff tab, staffStore.ts): the
   * workstation is written into the layout and an agent onto the roster by hand before that reload (the rest's checks
   * after it do not depend on comfort); walked in again, 5 opens the Staff tab, the workstation's row in its list puts
   * the cursor on the workstation and Enter posts the agent there, saved in this browser, listed by engine.homeSeats
   * and drawn, with the row and the agent's button saying so, and after one more reload the agent still stands there. Copied from furnish rather than shared, so its checks stay put.
   */
  async rest(chrome, origin) {
    const p = await open(chrome)
    const at = (sel) => `document.querySelector(${JSON.stringify(sel)})`
    const card = 'aside[data-home="1"][data-furnish]'
    const words = () => p.eval(`(() => { try { return JSON.parse(localStorage.getItem('civic-simulation:progress:v1')).words } catch { return [] } })()`)
    const chipText = () => p.eval(`${at('[data-hint="progress"] .truncate')}?.textContent ?? ''`)
    const chipLabel = () => p.eval(`${at('[data-hint="progress"] .sr-only')}?.textContent ?? ''`)
    // Go home, then W walks in (the canvas clicked first, as a person would).
    const walkIn = async () => {
      await p.eval('window.__SIM__.engine.goHome(1)')
      const a = (await p.eval('window.__SIM__.homes()'))[1].arrival
      await p.waitFor(`(() => { const v = window.__SIM__.engine.sim.state.avatar; return Math.hypot(v.x - ${a.x}, v.z - ${a.z}) < 0.6 })()`, 30_000).catch(() => {})
      await p.mouse('mousePressed', 480, 270, 1)
      await p.mouse('mouseReleased', 480, 270)
      await p.key('keyDown', 'KeyW', 'w', 87)
      const inside = await p.waitFor(`window.__SIM__.snapshot().customer.home?.index === 1`, 30_000).then(() => true, () => false)
      await p.frames(6)
      await p.key('keyUp', 'KeyW', 'w', 87)
      await p.frames(10)
      return inside
    }
    try {
      await p.goto(`${origin}/?${LIGHT}&seed=1337`)
      await p.booted()
      // The loft claimed (free), so the record is in this browser; then level 3 and 7,500 credits, sealed again, reloaded.
      const claimed = await p.eval(`(() => { const k = window.__SIM__.shopkeeper; k.buy(224); return k.owns(224) })()`)
      check(claimed, 'rest: the loft is claimed, so the record is kept in this browser')
      await p.eval(`(() => {
        const key = 'civic-simulation:progress:v1'
        const data = JSON.parse(localStorage.getItem(key))
        const w = data.words
        w[14] = 3
        w[16] = 7500
        let h = 0x811c9dc5
        for (let i = 0; i < w.length; i++) {
          if (i === 63) continue
          const v = w[i] >>> 0
          h = Math.imul(h ^ (v & 0xff), 0x01000193)
          h = Math.imul(h ^ ((v >>> 8) & 0xff), 0x01000193)
          h = Math.imul(h ^ ((v >>> 16) & 0xff), 0x01000193)
          h = Math.imul(h ^ (v >>> 24), 0x01000193)
        }
        w[63] = h | 0
        localStorage.setItem(key, JSON.stringify(data))
      })()`)
      await reload(p, `${origin}/?${LIGHT}&seed=1337`)
      // The Brownstone (4,000), a bookcase (1,100) and an agent workstation (1,500), then its layout with only the bookcase
      // standing, so the Rest tab counts one kind of furniture; reloaded once more.
      const bought = await p.eval(`(() => { const k = window.__SIM__.shopkeeper; k.buy(225); k.buy(164); k.buy(168); return { home: k.owns(225), bookcase: k.owns(164), workstation: k.owns(168), level: k.purse.level(), credits: k.purse.credits() } })()`)
      check(bought.home && bought.bookcase && bought.workstation && bought.level === 3 && bought.credits === 900, 'rest: level 3, the Brownstone, a bookcase and a workstation bought, 900 credits left', JSON.stringify(bought))
      await p.eval(`localStorage.setItem('civic-simulation:home:v1', JSON.stringify({ v: 1, homes: [null, [1, 1, [[164, 2, 16, 0]]], null, null, null, null, null] }))`)
      await reload(p, `${origin}/?${LIGHT}&seed=1337`)
      const inside = await walkIn()
      check(inside, 'rest: the avatar walks into the Brownstone')

      // B opens the furnishing view; 4 its Rest tab: +1 for the one kind of furniture standing here.
      await p.tap('KeyB', 'b', 66)
      const opened = await p.waitFor(`!!${at(card)}`, 10_000).then(() => true, () => false)
      // The view's key listener is attached after it first draws, which on a slow software adapter can be a few frames
      // later; 4 again is harmless (it only chooses the Rest tab), so press until the tab reads as open.
      let tab = false
      let presses = 0
      for (; presses < 5 && !tab; presses++) {
        await p.tap('Digit4', '4', 52)
        tab = await p.waitFor(`!!${at(`${card} [data-rest]`)}`, 4_000).then(() => true, () => false)
      }
      // What the key went to is in the detail too (the focused element and the tab the view reads), should it fail.
      const offer = await p.eval(`(() => { const b = ${at(`${card} [data-action="rest"]`)}; const panel = ${at(`${card} [data-rest]`)}; const r = b?.getBoundingClientRect()
        const by = b ? document.getElementById(b.getAttribute('aria-describedby') ?? '') : null
        const f = document.activeElement, focus = f ? [f.tagName, f.getAttribute('aria-label') ?? f.getAttribute('name') ?? f.id ?? ''].join(' ') : ''
        const tabs = [...document.querySelectorAll('${card} [role="tab"]')].map((t) => t.getAttribute('aria-selected') === 'true' ? '*' + t.textContent : t.textContent).join(',')
        return { text: panel?.textContent ?? '', button: b?.textContent ?? '', height: r ? r.height : 0, described: !!by && by === panel, place: !!${at(`${card} [data-action="place"]`)},
          opened: ${opened}, presses: ${presses}, focus, tabs } })()`)
      check(opened && tab && /a hero point, a new round, and \+1 to every check for the next 30 checks/.test(offer.text) && /1 kind of furniture stands here/.test(offer.text), 'rest: B opens the furnishing view and 4 its Rest tab, offering +1 for the one kind of furniture standing here', JSON.stringify(offer))
      check(offer.button === 'Rest' && offer.height >= 48 && offer.described && !offer.place, 'rest: the Rest tab\'s button reads Rest, stands at least 48 px tall in Place\'s spot, and the panel describes it', JSON.stringify(offer))

      // Enter rests: a hero point, a new round, and +1 on the next 30 checks, in the record.
      const before = await words()
      await p.tap('Enter', 'Enter', 13)
      const rested = await p.waitFor(`/^Rested: /.test(${at(`${card} [data-reason]`)}?.textContent ?? '')`, 10_000).then(() => true, () => false)
      const said = await p.eval(`${at(`${card} [data-reason]`)}?.textContent ?? ''`)
      const after = await words()
      check(rested && new RegExp(`^Rested: hero ${before[17] + 1} of 3, a new round, and \\+1 to every check for the next 30 checks`).test(said) && before[17] === 1, 'rest: Enter rests, and the reason line says what it gave', said)
      check(after[40] === 121 && after[17] === 2 && (before[40] ?? 0) === 0, 'rest: the record keeps the rest (word 40: 30 checks of +1) and the hero point', `word 40 ${before[40]} -> ${after[40]}, hero ${before[17]} -> ${after[17]}`)
      await p.shot('rest')

      // A real click on Rest while the rest lasts: refused in words, nothing changed.
      const rect = await p.eval(`(() => { const r = ${at(`${card} [data-action="rest"]`)}?.getBoundingClientRect(); return r ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null })()`)
      if (rect) {
        await p.mouse('mousePressed', rect.x, rect.y, 1)
        await p.mouse('mouseReleased', rect.x, rect.y)
      }
      const refused = await p.waitFor(`/^You are prepared: \\+1 to every check for 30 more checks/.test(${at(`${card} [data-reason]`)}?.textContent ?? '')`, 10_000).then(() => true, () => false)
      const still = await words()
      check(!!rect && refused && still[40] === 121 && still[17] === 2, 'rest: a click on Rest while it lasts is refused, and changes nothing', `${await p.eval(`${at(`${card} [data-reason]`)}?.textContent ?? ''`)}; word 40 ${still[40]}, hero ${still[17]}`)

      // Esc: the HUD's chip ends with "prepared +1", and says so to a screen reader.
      await p.tap('Escape', 'Escape', 27)
      await p.waitFor(`!${at('aside[data-home]')}`, 10_000).catch(() => {})
      const chip = await p.waitFor(`(() => { const t = ${at('[data-hint="progress"] .truncate')}?.textContent ?? ''; return / · prepared \\+1$/.test(t) && t })()`, 10_000).catch(() => '')
      const label = await chipLabel()
      check(/ · prepared \+1$/.test(chip || '') && /prepared: 1 added to every check/.test(label), 'rest: the HUD\'s chip ends with prepared +1, and its label says so', `${chip || await chipText()} | ${label}`)

      // The console: the next check carries the +1, and progress counts what is left.
      check(await p.openConsole(), 'rest: the tilde key opens the console')
      const line = await p.command('time 12', /Optics and cinema: \d+ \+\d+ \+1 prepared = \d+ vs DC \d+/)
      check(!!line, 'rest: the next check line shows the +1 prepared', line?.split('\n').find((l) => /Optics/.test(l)) ?? 'no check line')
      const status = await p.command('progress', /prepared: \+1 to every check for 29 more checks/)
      check(!!status, 'rest: progress says +1 for 29 more checks', status?.split('\n').find((l) => /^\s*prepared:/.test(l)) ?? 'no line')
      const used = await words()
      check(used[40] === 117, 'rest: one of the 30 checks used (word 40: 29 checks of +1)', `word 40 ${used[40]}`)
      await p.tap('Escape', 'Escape', 27)
      await p.waitFor(`!document.querySelector('[aria-label$="Ring-0 terminal"][data-open]')`, 10_000).catch(() => {})
      const errs = (await p.snap()).errors
      check(errs.length === 0, 'rest: the engine recorded no error', errs.join(' | ').slice(0, 300))
      p.saveTranscript('rest')
      p.health('rest')

      // For the staff steps after it: the workstation stands in the layout and Mara is on the roster (both read once at
      // mount, so written before this reload). 'even' is the voice validateIdentity falls back to (roster.ts).
      await p.eval(`localStorage.setItem('civic-simulation:home:v1', JSON.stringify({ v: 1, homes: [null, [1, 1, [[164, 2, 16, 0], [168, 10, 20, 0]]], null, null, null, null, null] }))`)
      await p.eval(`localStorage.setItem('civic-simulation:roster:v1', JSON.stringify({ v: 1, agents: [{ name: 'Mara', pronouns: 'she/her', role: '', voice: 'even', look: null, agent: null }] }))`)
      // Reloaded: the record, the chip and progress still have it.
      await reload(p, `${origin}/?${LIGHT}&seed=1337`)
      const kept = await words()
      const chip2 = await p.waitFor(`(() => { const t = ${at('[data-hint="progress"] .truncate')}?.textContent ?? ''; return / · prepared \\+1$/.test(t) && t })()`, 20_000).catch(() => '')
      check(kept[40] === 117 && / · prepared \+1$/.test(chip2 || ''), 'rest: after a reload the record keeps the rest and the chip still ends with prepared +1', `word 40 ${kept[40]}; ${chip2 || await chipText()}`)
      check(await p.openConsole(), 'rest: after a reload the console opens')
      const status2 = await p.command('progress', /prepared: \+1 to every check for 29 more checks/)
      check(!!status2, 'rest: after a reload progress still says +1 for 29 more checks', status2?.split('\n').find((l) => /^\s*prepared:/.test(l)) ?? 'no line')
      await p.tap('Escape', 'Escape', 27)
      p.saveTranscript('rest')
      const errs2 = (await p.snap()).errors
      check(errs2.length === 0, 'rest: after a reload the engine recorded no error', errs2.join(' | ').slice(0, 300))
      p.health('rest reloaded')

      // Staff: 5 opens the Staff tab (pressed until it reads as open, as 4 is above); the workstation's row in the list
      // puts the cursor on its cell (10, 20), as a tap or a screen reader would, and Enter posts Mara there.
      check(await walkIn(), 'rest: staff: the avatar walks into the Brownstone again')
      await p.tap('KeyB', 'b', 66)
      await p.waitFor(`!!${at(card)}`, 10_000).catch(() => {})
      let staff = false
      for (let i = 0; i < 5 && !staff; i++) {
        await p.tap('Digit5', '5', 53)
        staff = await p.waitFor(`!!${at(`${card} [data-staff]`)}`, 4_000).then(() => true, () => false)
      }
      const row = `${card} [data-action="station"][data-seat="10,20"]`
      await p.waitFor(`!!${at(row)}`, 4_000).catch(() => {})
      await p.eval(`${at(row)}?.click()`)
      await p.waitFor(`${at(`${card} [data-cursor]`)}?.dataset.cursor === '10,20'`, 4_000).catch(() => {})
      const cur = await p.eval(`${at(`${card} [data-cursor]`)}?.dataset.cursor ?? ''`)
      await p.tap('Enter', 'Enter', 13)
      const posted = await p.waitFor(`/^Mara is at workstation 1 now/.test(${at(`${card} [data-reason]`)}?.textContent ?? '')`, 10_000).then(() => true, () => false)
      const staffed = await p.eval(`(() => {
        const seats = window.__SIM__.engine.homeSeats, s = seats.find((x) => x.kind === 'homeSeat:1:10:20')
        const b = ${at(`${card} [data-action="place"]`)}, h = b?.getBoundingClientRect().height ?? 0
        const rows = [...document.querySelectorAll('${card} [data-action="agent"], ${card} [data-action="station"]')].map((x) => x.getBoundingClientRect().height)
        return { cursor: ${JSON.stringify(cur)}, stored: localStorage.getItem('civic-simulation:staff:v1'), occupant: s?.occupant ?? null, present: !!s?.present, visible: window.__SIM__.engine.staffView.group.visible,
          row: ${at(row)}?.textContent ?? '', agent: ${at(`${card} [data-action="agent"]`)}?.getAttribute('aria-label') ?? '',
          button: b?.textContent ?? '', tall: h >= 48 && rows.length >= 2 && rows.every((x) => x >= 48), reason: ${at(`${card} [data-reason]`)}?.textContent ?? '' } })()`)
      check(staff && cur === '10,20' && posted && staffed.stored === '{"v":1,"posts":[["Mara",1,10,20]]}' && staffed.occupant === 'Mara' && staffed.present && staffed.visible,
        'rest: staff: 5 opens the Staff tab, the workstation\'s row puts the cursor on it and Enter posts Mara at workstation 1, saved, listed by homeSeats and drawn', JSON.stringify({ staff, ...staffed }))
      check(staffed.row === 'Workstation 1 · Mara' && staffed.agent === 'Mara: Workstation 1', 'rest: staff: the row says who stands there, and Mara\'s button says where she is', JSON.stringify(staffed))
      check(staffed.button === 'Post' && staffed.tall, 'rest: staff: the primary button reads Post, and every staff button is at least 48 px tall', JSON.stringify(staffed))
      await p.shot('rest-staff')
      await p.tap('Escape', 'Escape', 27)
      await reload(p, `${origin}/?${LIGHT}&seed=1337`)
      const back = await p.waitFor(`window.__SIM__.engine.homeSeats.some((s) => s.kind === 'homeSeat:1:10:20' && s.occupant === 'Mara' && s.present) && window.__SIM__.engine.staffView.group.visible`, 20_000).then(() => true, () => false)
      check(back, 'rest: staff: after a reload Mara still stands at workstation 1', back ? '' : JSON.stringify(await p.eval(`window.__SIM__.engine.homeSeats.map((s) => [s.kind, s.occupant, s.present])`)))
      const errs3 = (await p.snap()).errors
      check(errs3.length === 0, 'rest: staff: the engine recorded no error', errs3.join(' | ').slice(0, 300))
      p.health('rest staff')
    } finally { await p.b.close() }
  },

  /**
   * The ways out (src/07_Execute_Actions/RecoveryCard.tsx, bootFailure.ts, index.html's watchdog), each in its own
   * browser so one cannot leave the next a broken profile. The exception check stays; the GPU-error check is left out
   * where a lost or missing GPU is the point.
   */
  /**
   * The town preview's tiles, "The city now" (07_Execute_Actions/CityTiles.tsx, onboarding/cityNow.ts), behind ?town=1.
   * A phone held upright at 360 by 552, by touch, on the Lite profile's own crowd: the button stands whole on Sloane's
   * card; a tap stands three tiles in the card's place with the city's own figures (the people are the snapshot's);
   * her line holds the clock and the people; the field has let go; the tiles come forward in turn and clear by
   * themselves, timed by the page's own real clock, their box outlasting them unseen, and stay cleared; a tap on the
   * tiles over a thumb control, and a drag that ends with no click, clear them and reach no control; a double tap
   * there presses nothing with its second tap; a new push once their box's moment is over is not kept by the box; a
   * quick second tap on the button clears nothing; a finger down when their time is up keeps the box until it lifts,
   * and the lift presses nothing; a touch on the top bar clears them; the console hides them for good. The same page
   * at 412 by 915, 667 by 375 and 568 by 320: all three tiles whole and her line whole; sideways, where the button
   * lies outside their box, a quick second tap on it clears nothing either. With the first walk on: its strip stays
   * above the tiles' box. At 320 by 568 and 200 % text: none fits and her line stands alone; and turned from sideways
   * to upright while they stand, no tile is cut. A desktop with a mouse: no button and no such words without the
   * switch; with it, a click on a tile, Esc, a click outside and a walking key each clear, and with the first walk
   * on all three tiles stand whole beside its card.
   * First, on a page of its own (Sloane's card keeps people from being offered): the preview's other half, residents'
   * names (08_Swarm/resident.ts). The faked Android phone held upright at 360 by 800: the person beside you is named,
   * with what they are doing now, on the chip, the label and the conversation's head, and nothing of it is cut short.
   */
  async town(chrome, origin) {
    // ---------------------------------------------------------------- residents' names (08_Swarm/resident.ts)
    {
      const p = await androidPhone(chrome)
      try {
        await p.b.send('Emulation.setDeviceMetricsOverride', { width: 360, height: 800, deviceScaleFactor: ANDROID.dpr, mobile: true, screenOrientation: { type: 'portraitPrimary', angle: 0 } })
        await p.goto(`${origin}/?debug&onboarding=0&audio=0&town=1`)
        await p.booted()
        const { NOW_PHRASE, nowLine, residentGiven, residentName } = await import('../../src/08_Swarm/resident.ts')
        const { talkWho } = await import('../../src/08_Swarm/talkLines.ts')
        const { WORKPLACE_KINDS } = await import('../../src/01_Initialize_World/interiors.ts')
        const row = await p.eval(`Math.max(1, Math.min(1234, window.__SIM__.engine.talkHost().agents - 1))`)
        const who = talkWho(row, null, null, null), name = residentName(row), given = residentGiven(row)
        // Every line that says what somebody is doing; today's skills line is not one of them.
        const lines = new Set(Object.keys(NOW_PHRASE).flatMap((code) => [null, ...WORKPLACE_KINDS].map((room) => nowLine(who.skill, { activity: Number(code), room }))))
        // The stand-in is read once, when it comes near: wait for the engine's first copy of what people are doing.
        const doing = await p.waitFor(`(() => { const d = window.__SIM__.engine.talkHost().doing(${row}); return d && Number.isInteger(d.activity) ? d : null })()`, 30_000).catch(() => null)
        check(doing !== null && !lines.has(who.line), 'town: the page reads from the crowd what the person is doing', JSON.stringify(doing))
        await p.eval(`window.__SIM__.talk('near')`)
        const chip = await p.waitFor(`(() => { const c = ${TALK_CHIP}; return c && c.label ? c : null })()`, 15_000).catch(() => null)
        check(chip?.label === name && chip.name.includes(name) && !/Pedestrian/.test(chip.name), 'town: the Talk chip names the person beside you', `${chip?.label} (${chip?.name}); expected ${name}`)
        const label = await p.eval(`(() => { const e = document.querySelector('[data-talk="label"]'); const b = e?.querySelector('bdi'), l = e?.querySelector('bdi + span'); if (!b || !l) return null
          return { title: b.textContent, line: l.textContent, cut: b.scrollWidth > b.clientWidth || l.scrollWidth > l.clientWidth, wide: e.offsetWidth } })()`)
        check(label?.title === name && lines.has(label.line) && !label.cut, 'town: the label over them shows their name and a line of what they are doing, neither cut short', JSON.stringify(label))
        info('town: what the page reads them doing', `${JSON.stringify(doing)}; line "${label?.line}"`)
        await p.eval(`window.__SIM__.talk('open')`)
        const head = await p.waitFor(`(() => { const e = document.querySelector('[data-talk="panel"]'); if (!e || e.getAnimations().length > 0) return null
          const b = e.querySelector('bdi'), n = e.querySelector('[data-talk="number"]'), l = b?.nextElementSibling
          const them = [...e.querySelectorAll('[data-talk="transcript"] > li[data-who="them"] > span')].map((s) => s.textContent)
          return them.length === 0 ? null : { aria: e.getAttribute('aria-label'), title: b?.firstChild?.textContent ?? '', number: n?.textContent ?? '', line: l?.textContent ?? '', them,
            cut: !!b && b.scrollWidth > b.clientWidth, all: e.textContent, field: e.querySelector('input')?.getAttribute('aria-label') } })()`, 20_000).catch(() => null)
        check(head?.title === name && head.number === `No. ${row}` && head.aria === `Conversation with ${name}` && !head.cut, 'town: the conversation is headed by the name and its number, not cut short', JSON.stringify({ ...head, all: undefined }))
        check(!!head && head.them.every((t) => t === `${given}: `) && head.field === `Say to ${given}`, 'town: the transcript and the field call them by their given name', `${head?.them.join('|')}; ${head?.field}`)
        check(!!head && !/Pedestrian/.test(head.all) && [...lines].some((l) => head.line.startsWith(l)), 'town: no number form is left on the panel, and its second line says what they are doing', head?.line)
        await p.shot('town-talk')
        await p.eval(`window.__SIM__.talk(null)`)
        await p.waitFor(`!document.querySelector('[data-talk="panel"]')`, 10_000).catch(() => {})
        p.health('town')
      } finally {
        await p.b.close()
      }
    }

    // ---------------------------------------------------------------- the tiles, "The city now"
    const TOWN = `${LIGHT}&town=1`
    const TAP_MS = 60
    const { CITY_SHOW } = await import('../../src/07_Execute_Actions/onboarding/cityNow.ts')
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
    // The middle of what can be touched of `find`: the part of it inside `within` (her card scrolls on a short screen).
    const spotOf = (p, find, within = 'null') => p.eval(`(() => { const e = ${find}; if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(), w = ${within}, c = w ? w.getBoundingClientRect() : r
      const t = Math.max(r.top, c.top), b = Math.min(r.bottom, c.bottom); return r.width > 0 && b > t ? [Math.round(r.left + r.width / 2), Math.round((t + b) / 2)] : null })()`)
    // A tap as a finger makes it, down and up TAP_MS apart by the events' own clock (the quiet scenario says why).
    const tap = async (p, [x, y], id) => {
      const t = Date.now() / 1000
      await p.b.send('Input.dispatchTouchEvent', { type: 'touchStart', timestamp: t, touchPoints: [{ x, y, id, radiusX: 4, radiusY: 4, force: 1 }] })
      await p.b.send('Input.dispatchTouchEvent', { type: 'touchEnd', timestamp: t + TAP_MS / 1000, touchPoints: [] })
    }
    const click = async (p, [x, y]) => { await p.mouse('mouseMoved', x, y); await p.mouse('mousePressed', x, y, 1); await p.mouse('mouseReleased', x, y) }
    // The tiles can be out of sight with their box still there (it outlasts them, to take a late touch): `up` is the
    // tiles in sight, `gone` the box itself gone.
    const up = (p) => p.eval(`!!document.querySelector('[data-city-tiles]:not([data-gone])')`)
    const gone = (p, ms) => p.waitFor(`!document.querySelector('[data-city-tiles]')`, ms).then(() => true, () => false)
    // What is drawn: the box, each tile, her line, whether any tile is cut, and whether Sloane stands anywhere else.
    const READ = `(() => {
      const box = document.querySelector('[data-city-tiles]'); if (!box) return null
      const rect = (e) => { const r = e.getBoundingClientRect(); return { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom) } }
      const line = box.querySelector('[data-city-line]'), a = rect(box.querySelector('[data-tiles]')), l = rect(line), o = rect(box)
      const tiles = [...box.querySelectorAll('[data-tile]')].map((t) => ({ kind: t.getAttribute('data-tile'), state: t.getAttribute('data-state'), title: t.querySelector('.noir-label')?.textContent ?? '', figure: t.querySelector(':scope > div > .tabular-nums')?.textContent ?? '',
        bars: [...t.querySelectorAll('[data-bar]')].map((b) => [...b.children].map((c) => c.textContent).filter(Boolean).join(' ')), ...rect(t) }))
      return { place: box.getAttribute('data-city-tiles'), box: o, w: innerWidth, h: innerHeight, tiles, line: box.querySelector('[data-city-line] p')?.textContent ?? '', lineBox: l,
        named: box.getAttribute('aria-label'), told: document.getElementById(box.getAttribute('aria-describedby') ?? '')?.textContent ?? '', held: document.activeElement === box,
        cut: tiles.filter((t) => t.t < a.t - 1 || t.b > a.b + 1 || t.l < a.l - 1 || t.r > a.r + 1 || t.l < 0 || t.r > innerWidth).map((t) => t.kind),
        lineWhole: l.t >= o.t - 1 && l.b <= innerHeight + 1 && l.l >= -1 && l.r <= innerWidth + 1 && line.scrollHeight <= line.clientHeight + 1,
        pill: !!document.querySelector('[data-concierge-pill]'), card: !!document.querySelector('aside[data-concierge]'), focus: document.activeElement?.tagName ?? '' }
    })()`
    /**
     * Written in the page, by the page's own clock, from before the tap: when the tiles' box came, each change of the
     * tile brought forward (with the edge and the dimming it was drawn with, and every figure), when the tiles went
     * out of sight, and how long after that their box went. The checks read it afterwards, so a slow screenshot
     * between two steps misses nothing.
     */
    const WATCH = `(() => {
      const log = window.__townLog = []
      let from = null, last, left = null
      const note = () => {
        const there = document.querySelector('[data-city-tiles]')
        if (!there && left !== null) { log.push({ boxAfter: Math.round(performance.now() - left) }); left = null }
        const box = there && !there.hasAttribute('data-gone') ? there : null
        if (!box) { if (from !== null) { log.push({ ms: Math.round(performance.now() - from), gone: true }); from = null; last = undefined; left = there ? performance.now() : null; if (!there) log.push({ boxAfter: 0 }) } return }
        if (from === null) from = performance.now()
        const forward = box.getAttribute('data-forward')
        if (forward === last) return
        last = forward
        const tiles = [...box.querySelectorAll('[data-tile]')]
        log.push({ ms: Math.round(performance.now() - from), forward, edged: tiles.filter((t) => getComputedStyle(t).outlineStyle === 'solid').map((t) => t.getAttribute('data-tile')), dimmed: tiles.filter((t) => getComputedStyle(t.firstElementChild).opacity === '0.6').map((t) => t.getAttribute('data-tile')), figures: box.querySelector('[data-tiles]').textContent })
      }
      new MutationObserver(note).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-forward', 'data-gone'] })
    })()`
    // Her card's goal prompt, from her chip: by touch on a phone, by the mouse on a desktop.
    const openCard = async (p, touch, id) => {
      const chip = await p.waitFor(`!!document.querySelector('[data-concierge="chip"]')`, 30_000).then(() => spotOf(p, `document.querySelector('[data-concierge="chip"]')`), () => null)
      if (!chip) return false
      if (touch) await tap(p, chip, id); else await click(p, chip)
      return p.waitFor(`!!document.querySelector('aside[data-concierge="goal"]')`, 15_000).then(() => true, () => false)
    }
    // The tiles, opened from her card, and (unless `fresh`) past their first moment, when a touch clears nothing.
    const openTiles = async (p, touch, id, fresh = false) => {
      if (!(await openCard(p, touch, id))) return false
      const at = await spotOf(p, `document.querySelector('[data-city-now]')`, `document.querySelector('aside[data-concierge]')`)
      if (!at) return false
      if (touch) await tap(p, at, id + 1); else await click(p, at)
      const came = await p.waitFor(`!!document.querySelector('[data-city-tiles]')`, 15_000).then(() => true, () => false)
      if (came && !fresh) await sleep(CITY_SHOW.openMs + 200)
      return came
    }
    const skipName = async (p) => {
      await p.eval(`[...document.querySelectorAll('aside[data-concierge] button')].find((b) => b.textContent.trim() === 'Skip')?.click()`)
      await p.waitFor(`!!document.querySelector('[data-concierge-pill]')`, 30_000).catch(() => {})
    }
    const view = async (p, width, height) => {
      await p.b.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 2, mobile: true, screenOrientation: height > width ? { type: 'portraitPrimary', angle: 0 } : { type: 'landscapePrimary', angle: 90 } })
      await p.frames(3)
      await sleep(400)
    }
    const fitted = async (p, name, id, shot, want) => {
      const opened = await openTiles(p, true, id)
      const seen = await p.eval(READ)
      check(opened && seen !== null && seen.tiles.length === want && seen.cut.length === 0 && seen.lineWhole, label(`${name}: ${want} of the 3 tiles ${want === 1 ? 'fits' : 'fit'}, each one whole, and her line is whole`), JSON.stringify({ place: seen?.place, tiles: seen?.tiles.map((t) => [t.kind, t.l, t.t, t.r, t.b]), cut: seen?.cut, box: seen?.box, line: seen?.lineBox, lineWhole: seen?.lineWhole }))
      await p.shot(shot)
      if (await up(p)) { await p.tap('Escape', 'Escape', 27); await gone(p, 5_000) }
      return seen
    }
    const label = (what) => `town: ${what}`

    // ---------------------------------------------------------------- a phone held upright, by touch
    let p = await androidPhone(chrome)
    try {
      await p.b.send('Emulation.setDeviceMetricsOverride', { width: 360, height: 552, deviceScaleFactor: 2, mobile: true, screenOrientation: { type: 'portraitPrimary', angle: 0 } })
      // The Lite profile's own crowd, as on the owner's phone: 2,500 simulated, 2,499 besides the player.
      await p.goto(`${origin}/?${TOWN.replace('&crowd=512', '')}`)
      await p.booted()
      const mark = await p.windowErrorMark()
      await skipName(p)
      const carded = await openCard(p, true, 60)
      const button = await p.eval(`(() => { const b = document.querySelector('[data-city-now]'), card = document.querySelector('aside[data-concierge]'); if (!b || !card) return null; const r = b.getBoundingClientRect(), c = card.getBoundingClientRect(); const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
        return { words: b.textContent, top: Math.round(r.top), bottom: Math.round(r.bottom), height: Math.round(r.height), card: [Math.round(c.top), Math.round(c.bottom)], whole: r.top >= c.top - 1 && r.bottom <= c.bottom + 1 && r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, hit: !!e && b.contains(e), goal: !!b.closest('[data-chips]'), goals: document.querySelectorAll('[data-chip="goal"]').length } })()`)
      check(carded && button !== null && button.words === 'The city now' && button.whole && button.hit && button.height >= 48 && !button.goal && button.goals === 5,
        label('at 360 by 552 with ?town=1 the button The city now stands whole on Sloane\'s card, a finger tall, apart from her five goals'), JSON.stringify(button))
      await p.shot('town-phone-card')
      const people = await p.eval(`window.__SIM__.snapshot().process.pedestrians`)
      const want = people.toLocaleString('en-US')
      await p.eval(WATCH)
      const at = button ? await spotOf(p, `document.querySelector('[data-city-now]')`, `document.querySelector('aside[data-concierge]')`) : null
      if (at) await tap(p, at, 61)
      const opened = await p.waitFor(`!!document.querySelector('[data-city-tiles]')`, 15_000).then(() => true, () => false)
      const first = await p.eval(READ)
      const clock = first?.tiles[0]?.figure ?? ''
      check(opened && first !== null && first.place === 'tall' && first.tiles.length === 3 && first.tiles.every((t) => t.state === 'ready') && first.tiles.map((t) => `${t.kind}:${t.title}`).join('|') === 'clock:City clock|people:People in the city|bars:Right now'
        && /^\d\d:\d\d$/.test(clock) && people === 2499 && first.tiles[1].figure === want && first.tiles[2].bars.length === 3 && /^Waiting to cross \d[\d,]*$/.test(first.tiles[2].bars[0]) && /^Crossing \d[\d,]*$/.test(first.tiles[2].bars[1]) && /^At work (?:\d[\d,]*|Not counted here)$/.test(first.tiles[2].bars[2]),
        label(`a tap stands three tiles in the card's place: the city clock, the snapshot's ${want} people, and three bars with their counts`), JSON.stringify(first?.tiles.map((t) => [t.kind, t.state, t.figure, ...t.bars])))
      check(first !== null && first.line === `It is ${clock} and ${want} people are in the city. Touch to clear.`, label('her one line holds the clock and the people as their tiles draw them, and how to clear'), JSON.stringify(first?.line))
      check(first !== null && !first.pill && !first.card && first.focus !== 'INPUT', label('one Sloane on screen (no chip, no card), and the field has let go of the keyboard'), `chip ${first?.pill}, card ${first?.card}, focus ${first?.focus}`)
      check(first !== null && first.held && first.named === 'The city now' && first.told.startsWith(`It is ${clock} and ${want} people are in the city.`), label('a screen reader lands on the tiles: their box holds the reader\'s place, named The city now and described by her line'), JSON.stringify({ held: first?.held, named: first?.named, told: first?.told }))
      check(first !== null && first.cut.length === 0 && first.lineWhole && first.box.t >= 132 && first.box.b === first.h, label('at 360 by 552 all three tiles are whole, her line is whole under them, and the box runs from under the top bar to the foot'), JSON.stringify({ box: first?.box, tiles: first?.tiles.map((t) => [t.kind, t.l, t.t, t.r, t.b]), line: first?.lineBox }))
      await p.shot('town-phone-tiles')
      await p.waitFor(`document.querySelector('[data-city-tiles]')?.getAttribute('data-forward') === 'people'`, 10_000).catch(() => {})
      await p.shot('town-phone-forward')
      const cleared = await gone(p, 25_000)
      const log = await p.eval(`window.__townLog.splice(0)`)
      const steps = log.filter((e) => !e.gone && e.boxAfter === undefined)
      const end = log.find((e) => e.gone)
      const boxAfter = log.find((e) => e.boxAfter !== undefined)?.boxAfter
      check(cleared && steps.map((e) => e.forward).join() === ',clock,people,bars,' && steps.every((e) => e.forward === null ? e.edged.length === 0 && e.dimmed.length === 0 : e.edged.join() === e.forward && e.dimmed.length === 2 && !e.dimmed.includes(e.forward)) && steps.every((e) => e.figures === steps[0].figures),
        label('the tiles come forward one after another (a crimson edge, the other two dim, none at the start and the end), and every figure stands still'), JSON.stringify(steps.map((e) => [e.ms, e.forward, e.edged.join('+'), e.dimmed.join('+')])))
      // By the page's own clock: 1.5 s, then 3 s each, clear at 12 s. Late by a slow frame, never early.
      const late = steps.slice(1).map((e, i) => e.ms - [1_500, 4_500, 7_500, 10_500][i])
      check(end !== undefined && late.length === 4 && late.every((ms) => ms >= -20 && ms <= 2_500) && end.ms >= 11_980 && end.ms <= 15_000, label('each step comes on the real clock, and the tiles clear by themselves 12 s after they came'), `late by ${late.join(', ')} ms; gone at ${end?.ms} ms`)
      // Counted from when the tiles came, as the steps are, so a late frame can only add: the gap between the two
      // sightings alone can come out short when the first of them was seen late.
      const boxAt = end !== undefined && boxAfter !== undefined ? end.ms + boxAfter : undefined
      check(boxAt !== undefined && boxAfter > 0 && boxAt >= CITY_SHOW.clearMs + CITY_SHOW.catchMs - 20 && boxAfter <= CITY_SHOW.catchMs + 2_500, label('their box outlasts them, unseen, for a touch already on its way'), `the box went ${boxAfter} ms after the tiles, ${boxAt} ms after they came`)
      await sleep(2_000)
      check(!(await up(p)) && await p.eval(`!!document.querySelector('[data-concierge-pill]')`), label('cleared, they stay cleared: her chip is back and nothing opens them again'))

      // A tap on the tiles where a thumb control lies under them: the tiles take it, the control gets none of it.
      await p.eval(`(() => { window.__townHits = []; for (const b of document.querySelectorAll('[data-touch]')) for (const t of ['pointerdown', 'pointerup', 'click', 'touchstart', 'touchend']) b.addEventListener(t, () => window.__townHits.push(b.getAttribute('data-touch') + ' ' + t), true) })()`)
      const covered = []
      for (const [name, find] of [['a round button', `[...document.querySelectorAll('[data-touch="tap"]')].find((b) => b.getBoundingClientRect().width > 0)`], ['the Menu button', `document.querySelector('[data-touch="menu"]')`], ['the stick', `document.querySelector('[data-touch="stick"]')`]]) {
        const spot = await spotOf(p, find)
        const again = spot !== null && await openTiles(p, true, 62)
        const over = again && await p.eval(`!!document.elementFromPoint(${spot?.[0]}, ${spot?.[1]})?.closest('[data-city-tiles]')`)
        await p.eval(`window.__townHits.splice(0)`)
        if (over) await tap(p, spot, 64)
        const went = over && await gone(p, 5_000)
        await sleep(700)
        covered.push({ name, spot, over, went, hits: await p.eval(`window.__townHits.splice(0)`), menu: await p.eval(`!!document.querySelector('[role="menu"]')`) })
        if (await up(p)) { await p.tap('Escape', 'Escape', 27); await gone(p, 5_000) }
      }
      check(covered.every((c) => c.over && c.went && c.hits.length === 0 && !c.menu), label('a tap on the tiles over a round button, the Menu button and the stick clears them and presses none of the three'), JSON.stringify(covered))
      // A drag ends with no click: cleared a moment after the lift, and still nothing under it is reached.
      const dragOpen = await openTiles(p, true, 66)
      const box = (await p.eval(READ))?.box
      await p.eval(`window.__townHits.splice(0)`)
      if (dragOpen && box) {
        const x = Math.round((box.l + box.r) / 2), y = box.b - 40
        await p.touch('touchStart', [[x, y, 68]])
        await p.touch('touchMove', [[x - 60, y - 30, 68]])
        await p.touch('touchEnd', [])
      }
      const dragGone = dragOpen && await gone(p, 5_000)
      await sleep(700)
      const dragHits = await p.eval(`window.__townHits.splice(0)`)
      check(dragOpen && dragGone && dragHits.length === 0, label('a drag over the tiles, which ends with no click, clears them too and reaches no control'), JSON.stringify(dragHits))
      // A double tap on a tile over a round button: the first tap puts the tiles out of sight, the second meets their
      // box, still there for a moment, and the button gets nothing. Both taps are sent before anything is waited for.
      const dblAt = await spotOf(p, `[...document.querySelectorAll('[data-touch="tap"]')].find((b) => b.getBoundingClientRect().width > 0)`)
      const dblOpen = dblAt !== null && await openTiles(p, true, 106)
      const dblOver = dblOpen && await p.eval(`!!document.elementFromPoint(${dblAt?.[0]}, ${dblAt?.[1]})?.closest('[data-city-tiles]')`)
      await p.eval(`window.__townHits.splice(0)`)
      if (dblOver) { await tap(p, dblAt, 108); await sleep(150 - TAP_MS); await tap(p, dblAt, 109) }
      const dblGone = dblOver && await gone(p, 5_000)
      await sleep(700)
      const dblHits = await p.eval(`window.__townHits.splice(0)`)
      check(dblOver && dblGone && dblHits.length === 0, label('a double tap on a tile over a round button: the second tap meets their box, unseen, and presses nothing'), JSON.stringify({ over: dblOver, gone: dblGone, hits: dblHits }))
      // A new push after the tiles went on a lift: the visitor drags over the stick, lifts, and pushes again once the
      // box's moment is over (its longest: a lift handled catchMs late). The box does not wait for that finger: it is
      // gone while the finger is still down.
      const stickAt = await spotOf(p, `document.querySelector('[data-touch="stick"]')`)
      const pushOpen = stickAt !== null && await openTiles(p, true, 110)
      const pushOver = pushOpen && await p.eval(`!!document.elementFromPoint(${stickAt?.[0]}, ${stickAt?.[1]})?.closest('[data-city-tiles]')`)
      if (pushOver) {
        await p.touch('touchStart', [[stickAt[0], stickAt[1], 112]])
        await p.touch('touchMove', [[stickAt[0] + 20, stickAt[1] - 30, 112]])
        await p.touch('touchEnd', [])
        await sleep(CITY_SHOW.releaseMs + CITY_SHOW.catchMs + 300)
        await p.touch('touchStart', [[stickAt[0], stickAt[1], 113]])
      }
      const pushGone = pushOver && await gone(p, 2_500)
      if (pushOver) await p.touch('touchEnd', [])
      await sleep(400)
      check(pushOver && pushGone, label('a new push on the stick after the tiles went on a lift: their box does not wait for that finger'), JSON.stringify({ over: pushOver, gone: pushGone }))
      if (await p.eval(`!!document.querySelector('[data-city-tiles]')`)) { await p.tap('Escape', 'Escape', 27); await gone(p, 5_000) }
      // A second tap on the button a quarter of a second after the first (no answer yet on a slow phone): taken, and
      // the tiles stand. Both taps are sent before anything is waited for.
      const twiceCard = await openCard(p, true, 86)
      const twiceAt = twiceCard ? await spotOf(p, `document.querySelector('[data-city-now]')`, `document.querySelector('aside[data-concierge]')`) : null
      await p.eval(`window.__townHits.splice(0)`)
      if (twiceAt) { await tap(p, twiceAt, 87); await sleep(250 - TAP_MS); await tap(p, twiceAt, 88) }
      const twiceCame = twiceAt !== null && await p.waitFor(`!!document.querySelector('[data-city-tiles]')`, 15_000).then(() => true, () => false)
      await sleep(CITY_SHOW.openMs + CITY_SHOW.catchMs + 600)
      const twice = { came: twiceCame, up: await up(p), hits: await p.eval(`window.__townHits.splice(0)`) }
      check(twice.came && twice.up && twice.hits.length === 0, label('a quick second tap on the button does not clear the tiles it meets, and presses nothing under them'), JSON.stringify(twice))
      if (await p.eval(`!!document.querySelector('[data-city-tiles]')`)) { await p.tap('Escape', 'Escape', 27); await gone(p, 5_000) }
      // A finger that is down on a tile, over a round button, when the tiles' time is up: they go out of sight, their
      // box stays under the finger, and the lift presses nothing. (The touch is sent well before the end and lifted
      // only once the tiles are seen to be out of sight, so nothing here races the page.)
      const round = await spotOf(p, `[...document.querySelectorAll('[data-touch="tap"]')].find((b) => b.getBoundingClientRect().width > 0)`)
      const heldOpen = round !== null && await openTiles(p, true, 90)
      const heldOver = heldOpen && await p.eval(`!!document.elementFromPoint(${round?.[0]}, ${round?.[1]})?.closest('[data-city-tiles]')`)
      await p.waitFor(`document.querySelector('[data-city-tiles]')?.getAttribute('data-forward') === 'bars'`, 15_000).catch(() => {})
      await p.eval(`window.__townHits.splice(0)`)
      if (heldOver) await p.touch('touchStart', [[round[0], round[1], 92]])
      const outOfSight = heldOver && await p.waitFor(`!!document.querySelector('[data-city-tiles][data-gone]')`, 15_000).then(() => true, () => false)
      await sleep(CITY_SHOW.catchMs + 150)
      const kept = await p.eval(`!!document.querySelector('[data-city-tiles][data-gone]')`)
      if (heldOver) await p.touch('touchEnd', [])
      const heldGone = heldOver && await gone(p, 5_000)
      await sleep(700)
      const heldHits = await p.eval(`window.__townHits.splice(0)`)
      check(heldOver && outOfSight && kept && heldGone && heldHits.length === 0, label('a finger down on a tile when the time is up: the tiles go, their box waits for the lift, and the lift presses nothing under it'), JSON.stringify({ over: heldOver, outOfSight, kept, gone: heldGone, hits: heldHits }))
      // A touch above the box (the top bar) is a touch outside: cleared as her card is.
      const topOpen = await openTiles(p, true, 70)
      if (topOpen) await tap(p, [100, 40], 72)
      check(topOpen && await gone(p, 5_000), label('a touch on the top bar, above the tiles, clears them'))
      // Hidden with her layer (the console): gone, and not back when the console closes.
      const hideOpen = await openTiles(p, true, 74)
      await p.tap('Backquote', '`', 192)
      const hid = hideOpen && await gone(p, 5_000)
      await p.tap('Escape', 'Escape', 27)
      const back = await p.waitFor(`!!document.querySelector('[data-concierge-pill]')`, 10_000).then(() => true, () => false)
      check(hid && back && !(await up(p)), label('the console hides Sloane and the tiles with her, and when it closes her chip is back and they are not'))

      // The other sizes the layouts are fitted to, on the same page.
      await view(p, 412, 915)
      await fitted(p, '412 by 915', 76, 'town-412x915', 3)
      await view(p, 667, 375)
      const sideways = await fitted(p, '667 by 375', 78, 'town-667x375', 3)
      await view(p, 568, 320)
      await fitted(p, '568 by 320', 80, 'town-568x320', 3)
      check(sideways !== null && sideways.place === 'short' && sideways.tiles.length === 3 && new Set(sideways.tiles.map((t) => t.t)).size === 1, label('held sideways the three tiles stand in one row'), JSON.stringify(sideways?.tiles.map((t) => [t.kind, t.l, t.t])))
      // Held sideways the button is not under the tiles' box: a quick second tap on it lands outside the box, in the
      // tiles' first moment, and shuts nothing either.
      await view(p, 667, 375)
      const sideCard = await openCard(p, true, 114)
      const sideAt = sideCard ? await spotOf(p, `document.querySelector('[data-city-now]')`, `document.querySelector('aside[data-concierge]')`) : null
      if (sideAt) { await tap(p, sideAt, 115); await sleep(250 - TAP_MS); await tap(p, sideAt, 116) }
      const sideCame = sideAt !== null && await p.waitFor(`!!document.querySelector('[data-city-tiles]')`, 15_000).then(() => true, () => false)
      const sideOut = sideCame && await p.eval(`!document.elementFromPoint(${sideAt?.[0]}, ${sideAt?.[1]})?.closest('[data-city-tiles]')`)
      await sleep(CITY_SHOW.openMs + 600)
      check(sideCame && sideOut && await up(p), label('held sideways, where the button is not under the tiles: a quick second tap on it does not clear them either'), JSON.stringify({ came: sideCame, outside: sideOut, at: sideAt }))
      if (await p.eval(`!!document.querySelector('[data-city-tiles]')`)) { await p.tap('Escape', 'Escape', 27); await gone(p, 5_000) }
      const heard = [...await p.windowErrors(mark), ...p.errors]
      check(heard.length === 0, label('no error on the phone from the first tap to the last'), heard.slice(0, 3).join(' | '))

      // With the first walk on (a page of its own): its strip stays above the tiles' box and on top there.
      await p.b.send('Emulation.setDeviceMetricsOverride', { width: 360, height: 552, deviceScaleFactor: 2, mobile: true, screenOrientation: { type: 'portraitPrimary', angle: 0 } })
      await p.goto(`${origin}/?${TOWN}&tutorial=1`)
      await p.booted()
      await p.waitFor(`!!document.querySelector('aside[data-concierge="ask"]')`, 30_000).catch(() => {})
      await skipName(p)
      const walkOpen = await openTiles(p, true, 84)
      const strip = await p.eval(`(() => { const s = document.querySelector('[data-walk-strip]'), box = document.querySelector('[data-city-tiles]'); if (!s || !box) return { strip: !!s, box: !!box }; const r = s.getBoundingClientRect(), b = box.getBoundingClientRect(); const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { strip: true, box: true, stripBottom: Math.round(r.bottom), boxTop: Math.round(b.top), onTop: !!e && s.contains(e) } })()`)
      check(walkOpen && strip.strip && strip.box && strip.stripBottom <= strip.boxTop + 1 && strip.onTop, label('with the first walk on, its strip stays above the tiles\' box and on top there'), JSON.stringify(strip))
      await p.shot('town-phone-walk')

      // The smallest phone at the largest text (a page of its own: the text size comes from the link, for this visit).
      await p.b.send('Emulation.setDeviceMetricsOverride', { width: 320, height: 568, deviceScaleFactor: 2, mobile: true, screenOrientation: { type: 'portraitPrimary', angle: 0 } })
      await p.goto(`${origin}/?${TOWN}&ui=200`)
      await p.booted()
      await skipName(p)
      await fitted(p, '320 by 568 at 200 % text', 94, 'town-320x568-200', 0)
      // The same text size, the phone turned while the tiles stand: what is drawn is measured for the new place (a tile
      // that fitted sideways is left out upright, whole; none is cut).
      await view(p, 640, 360)
      const turnOpen = await openTiles(p, true, 96, true)
      const before = await p.eval(READ)
      await view(p, 360, 640)
      const turned = await p.eval(READ)
      check(turnOpen && before !== null && turned !== null && before.place === 'short' && turned.place === 'tall' && turned.cut.length === 0 && turned.lineWhole, label('at 200 % text, turned upright while the tiles stand: no tile is cut and her line is whole'), JSON.stringify({ before: [before?.place, before?.tiles.length, before?.cut], turned: [turned?.place, turned?.tiles.length, turned?.cut, turned?.lineWhole] }))
      info(label(`640 by 360 at 200 % text shows ${before?.tiles.length ?? 0} of 3 tiles; turned to 360 by 640 it shows ${turned?.tiles.length ?? 0}`))
      await p.shot('town-turned-200')
      if (await p.eval(`!!document.querySelector('[data-city-tiles]')`)) { await p.tap('Escape', 'Escape', 27); await gone(p, 5_000) }
    } finally {
      await p.b.close()
    }

    // ---------------------------------------------------------------- a desktop, by mouse and keys
    p = await open(chrome)
    try {
      await p.goto(`${origin}/?${LIGHT}`)
      await p.booted()
      await skipName(p)
      const plain = await openCard(p, false, 0)
      const none = await p.eval(`({ button: !!document.querySelector('[data-city-now]'), words: /The city now/.test(document.body.innerText), goals: document.querySelectorAll('[data-chip="goal"]').length })`)
      check(plain && !none.button && !none.words && none.goals === 5, label('without ?town=1 Sloane\'s card has her five goals, no such button, and the page no such words'), JSON.stringify(none))
      await p.goto(`${origin}/?${TOWN}`)
      await p.booted()
      const mark = await p.windowErrorMark()
      await skipName(p)
      const ways = []
      for (const [name, act] of [
        ['a click on a tile', async () => { const c = await spotOf(p, `document.querySelector('[data-tile="people"]')`); if (c) await click(p, c) }],
        ['Esc', () => p.tap('Escape', 'Escape', 27)],
        ['a click outside the tiles', () => click(p, [40, 300])],
        ['a walking key', () => p.tap('KeyW', 'w', 87)],
      ]) {
        const opened = await openTiles(p, false, 0)
        const seen = await p.eval(READ)
        if (name === 'a click on a tile') {
          check(opened && seen !== null && seen.place === 'wide' && seen.tiles.length === 3 && new Set(seen.tiles.map((t) => t.t)).size === 1 && seen.cut.length === 0 && seen.lineWhole && / Click or press Esc to clear\.$/.test(seen.line), label('on a desktop the three tiles stand in one row in the middle, whole, and her line says how to clear with a mouse or a key'), JSON.stringify({ tiles: seen?.tiles.map((t) => [t.kind, t.l, t.t, t.r, t.b]), line: seen?.line }))
          await p.shot('town-desktop-tiles')
        }
        await act()
        ways.push({ name, opened, cleared: opened && await gone(p, 5_000) })
        if (await up(p)) { await p.tap('Escape', 'Escape', 27); await gone(p, 5_000) }
        if (await p.eval(`!!document.pointerLockElement`)) { await p.eval(`document.exitPointerLock()`); await sleep(300) }
      }
      check(ways.every((w) => w.opened && w.cleared), label('on a desktop a click on a tile, Esc, a click outside and a walking key each clear the tiles'), JSON.stringify(ways))
      const heard = [...await p.windowErrors(mark), ...p.errors]
      check(heard.length === 0, label('no error on the desktop'), heard.slice(0, 3).join(' | '))

      // With the first walk on, its card stands on the right of a desktop: the tiles stand beside it, none under it.
      await p.goto(`${origin}/?${TOWN}&tutorial=1`)
      await p.booted()
      await p.waitFor(`!!document.querySelector('aside[data-concierge="ask"]')`, 30_000).catch(() => {})
      await skipName(p)
      const besideOpen = await openTiles(p, false, 0, true)
      const beside = await p.eval(`(() => { const box = document.querySelector('[data-city-tiles]'), walk = document.querySelector('section[data-walk]'); if (!box || !walk) return { box: !!box, walk: !!walk }
        const w = walk.getBoundingClientRect(), parts = [...box.querySelectorAll('[data-tile]'), box.querySelector('[data-city-line]')]
        const under = parts.filter((e) => { const r = e.getBoundingClientRect(); return r.left < w.right && r.right > w.left && r.top < w.bottom && r.bottom > w.top }).length
        return { box: true, walk: true, place: box.getAttribute('data-city-tiles'), tiles: box.querySelectorAll('[data-tile]').length, under, right: Math.round(box.getBoundingClientRect().right), walkLeft: Math.round(w.left) } })()`)
      const besideSeen = await p.eval(READ)
      check(besideOpen && beside.box && beside.walk && beside.place === 'beside' && beside.under === 0 && besideSeen !== null && besideSeen.tiles.length === 3 && besideSeen.cut.length === 0 && besideSeen.lineWhole,
        label('on a desktop with the first walk on, all three tiles stand whole beside the walk\'s card, none of them under it, and her line is whole'), JSON.stringify({ ...beside, whole: besideSeen?.tiles.map((t) => [t.kind, t.l, t.t, t.r, t.b]), cut: besideSeen?.cut, lineWhole: besideSeen?.lineWhole }))
      await p.shot('town-desktop-walk')
      await p.tap('Escape', 'Escape', 27)
      await gone(p, 5_000)
    } finally {
      await p.b.close()
    }
  },
  /**
   * The quiet screen (07_Execute_Actions/idleFade.ts, idleFadeHost.ts, index.css): left alone, the interface fades to
   * its groups' levels and keeps its places and its presses; what brings it back does, and no more than it should.
   * Read from the page each time: `data-rest` on <html> and the computed opacity and box of every piece that carries
   * data-fade. A phone held upright at 360 by 552 (the smallest the layouts are fitted to), by touch: the arrival and
   * the rest, a tap on the city, a press on the header's box, a held button and the latch it sets, the stick, a car in
   * reach, the wheel, and the Menu's switch. A desktop: the rest, a mouse that moves and one that stays on a panel,
   * the captured mouse and the keys (not news), the console's `access fade` and high contrast, and a script pad whose
   * menu holds everything up. What needs a real car at speed (the speedometer held up over the limit) is the rule
   * book's own test (src/07_Execute_Actions/idleFade.test.ts): at a few frames a second no car gets there in time.
   */
  async quiet(chrome, origin) {
    const patience = FADE.lingerMs + 8_000
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
    const without = (...groups) => FADE_GROUPS.filter((g) => !groups.includes(g)).join(' ')
    const centreOf = (find) => `(() => { const e = ${find}; if (!e) return null; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 ? [Math.round(r.x + r.width / 2), Math.round(r.y + r.height / 2)] : null })()`
    const worded = (words) => `[...document.querySelectorAll('button[data-fade]')].find((b) => b.textContent.trim() === ${JSON.stringify(words)} && b.getBoundingClientRect().width > 0)`
    const boxes = (pieces) => pieces.map((x) => `${x.group} ${x.name}: ${x.box}`)
    /**
     * A tap as a finger makes it: down and up QUIET_TAP_MS apart by the events' own clock. The plain tapAt sends the
     * touch's end once the page has answered its start, most of a frame later on a software GPU: measured on this
     * phone at 5 frames a second, the page saw that finger down for 108 to 298 ms over 30 taps (median 184), and one
     * slow frame more makes it a hold, which is no tap and wakes nothing (on a slower machine the check failed one run
     * in three). A real phone stamps a touch when the glass feels it, whatever the page is doing, and those stamps are
     * what the rule book reads; so this tap carries its own, and the page sees 60 ms every time. (A mouse's press and
     * release are not held up so: 1 to 16 ms apart over 30 clicks at 1.4 frames a second.)
     */
    const stampedTap = async (p, [x, y], id) => {
      const t = Date.now() / 1000
      await p.b.send('Input.dispatchTouchEvent', { type: 'touchStart', timestamp: t, touchPoints: [{ x, y, id, radiusX: 4, radiusY: 4, force: 1 }] })
      await p.b.send('Input.dispatchTouchEvent', { type: 'touchEnd', timestamp: t + QUIET_TAP_MS / 1000, touchPoints: [] })
    }
    // (Named apart from everything the two blocks below declare: a boolean called `held` in the desktop block once
    // stood in front of this, and the row that asked it stopped the scenario with "held is not a function".)
    const sawDown = async (p) => { const ms = await p.eval('window.__smokeDownMs'); return `the page saw the press down ${ms === null ? 'not at all' : `${ms} ms`} by its events' stamps (a tap is at most ${FADE.tapMs})` }

    const run = async (p, who) => {
      const restIs = (want, ms = patience) => p.waitFor(`${QUIET_REST} === ${JSON.stringify(want)}`, ms).then(() => true, () => false)
      const rest = () => p.eval(QUIET_REST)
      /**
       * Waits until every piece drawn stands at `level` (a page expression over a piece `x` and the levels `want`; null
       * leaves a piece out), a fade taking most of a second, and names the pieces that do not.
       */
      const off = async (level, ms = QUIET_SETTLE_MS) => {
        const wrong = `(() => { const want = ${JSON.stringify(QUIET_LEVEL)}; return ${QUIET_PIECES}.filter((x) => { const l = ${level}; return l !== null && Math.abs(x.opacity - l) > 0.011 }).map((x) => x.group + ' ' + x.name + ' at ' + x.opacity.toFixed(2)) })()`
        await p.waitFor(`${wrong}.length === 0`, ms).catch(() => {})
        return p.eval(wrong)
      }
      const AT_REST = 'want[x.group]'
      return { restIs, rest, off, AT_REST, label: (what) => `quiet: ${who}: ${what}` }
    }

    // ---------------------------------------------------------------- a phone, by touch
    let p = await androidPhone(chrome)
    try {
      await p.b.send('Emulation.setDeviceMetricsOverride', { width: 360, height: 552, deviceScaleFactor: 2, mobile: true, screenOrientation: { type: 'portraitPrimary', angle: 0 } })
      await p.goto(`${origin}/?${LIGHT}`)
      await p.booted()
      await p.eval(QUIET_HELD)
      const q = await run(p, 'phone')
      const arrived = await q.restIs('', 10_000)
      check(arrived, q.label('when the city shows, the quiet screen is in force with everything up to be read once'), `data-rest ${JSON.stringify(await q.rest())}`)
      // Sloane greets a first visit with a card, which never rests; skipped, it settles into her chip, which does.
      await p.eval(`[...document.querySelectorAll('aside[data-concierge] button')].find((b) => b.textContent.trim() === 'Skip')?.click()`)
      await p.waitFor(`!!document.querySelector('[data-concierge-pill]')`, 30_000).catch(() => {})
      const rested = await q.restIs(QUIET_ALL, FADE.arriveMs + 20_000)
      let wrong = await q.off(q.AT_REST)
      const atRest = await p.eval(QUIET_PIECES)
      const groups = [...new Set(atRest.map((x) => x.group))]
      check(rested && wrong.length === 0 && ['status', 'map', 'controls', 'guide'].every((g) => groups.includes(g)),
        q.label(`left alone, the header, the minimap, the stick, the buttons and Sloane's chip each fade to their group's level`),
        `data-rest ${JSON.stringify(await q.rest())}; ${atRest.length} pieces in ${groups.join(', ')}${wrong.length ? `; off: ${wrong.join(', ')}` : ''}`)
      await p.shot('quiet-phone-rest')

      // A tap on the city: everything, the way a video's controls come back.
      const bare = await p.eval(QUIET_BARE)
      if (bare) await stampedTap(p, bare, 50)
      const woke = await q.restIs('', 5_000)
      wrong = await q.off('1')
      const lit = await p.eval(QUIET_PIECES)
      check(bare !== null && woke && wrong.length === 0, q.label('a tap on the city brings everything back at full strength'), `tapped ${bare}; ${await sawDown(p)}; data-rest ${JSON.stringify(await q.rest())}${wrong.length ? `; off: ${wrong.join(', ')}` : ''}`)
      const moved = boxes(lit).filter((b, i) => b !== boxes(atRest)[i])
      check(lit.length === atRest.length && moved.length === 0, q.label('at rest every piece keeps its place and its size'), moved.slice(0, 4).join(' | '))
      await p.shot('quiet-phone-lit')

      // A press on the header's box, held past a tap: the header alone. The panel takes no pointer; its box is what counts.
      await q.restIs(QUIET_ALL)
      const head = await p.eval(centreOf(`document.querySelector('[data-fade="status"]')`))
      if (head) await p.touch('touchStart', [[head[0], head[1], 51]])
      const alone = await q.restIs(without('status'), 5_000)
      await sleep(FADE.tapMs + 250)
      await p.touch('touchEnd', [])
      await p.frames(2)
      const after = await q.rest()
      check(head !== null && alone && after === without('status'), q.label('a press on the resting header brings the header back, alone'), `pressed ${head}; data-rest ${JSON.stringify(after)}`)

      // A held button is lit under the thumb, alone; the press works from rest (Run latches), a latch that is on stays lit.
      await q.restIs(QUIET_ALL)
      await q.off(q.AT_REST)
      const runAt = await p.eval(centreOf(worded('Run')))
      if (runAt) await p.touch('touchStart', [[runAt[0], runAt[1], 52]])
      const RUN_LIT = `x.name === 'Run' ? 1 : want[x.group]`
      wrong = await q.off(RUN_LIT, 5_000)
      const heldRest = await q.rest()
      check(runAt !== null && wrong.length === 0 && heldRest === QUIET_ALL, q.label('a held button is lit under the thumb, and the other buttons stay at rest'), `data-rest ${JSON.stringify(heldRest)}${wrong.length ? `; off: ${wrong.join(', ')}` : ''}`)
      await p.touch('touchEnd', [])
      const latched = await p.waitFor(`${worded('Run')}?.getAttribute('aria-pressed') === 'true'`, 10_000).then(() => true, () => false)
      await sleep(FADE.touchLingerMs + 500)
      wrong = await q.off(RUN_LIT, 3_000)
      if (runAt) await tapAt(p, runAt, 53)
      const unlatched = await p.waitFor(`${worded('Run')}?.getAttribute('aria-pressed') !== 'true'`, 10_000).then(() => true, () => false)
      const back = await q.off(q.AT_REST, FADE.touchLingerMs + QUIET_SETTLE_MS)
      check(latched && wrong.length === 0 && unlatched && back.length === 0, q.label('Run latches when pressed at rest, stays lit while it is on, and rests again once it is off'),
        `latched ${latched}, unlatched ${unlatched}${wrong.length ? `; while on: ${wrong.join(', ')}` : ''}${back.length ? `; after: ${back.join(', ')}` : ''}`)

      // The stick walks from rest, lit under the thumb; walking is not news, so the buttons stay at rest.
      const stick = await p.eval(centreOf(`document.querySelector('[data-touch="stick"]')`))
      const a0 = await p.eval(CTL.at)
      if (stick) {
        await p.touch('touchStart', [[stick[0], stick[1], 54]])
        for (let i = 1; i <= 5; i++) await p.touch('touchMove', [[stick[0], stick[1] - i * 12, 54]])
      }
      const walked = await p.waitFor(`(() => { const a = ${CTL.at}; return Math.hypot(a.x - ${a0.x}, a.z - ${a0.z}) > 0.4 })()`, 60_000).then(() => true, () => false)
      wrong = await q.off(`x.group !== 'controls' ? null : x.stick ? 1 : want.controls`, 3_000)
      const walkRest = await q.rest()
      await p.touch('touchEnd', [])
      check(stick !== null && walked && wrong.length === 0 && (walkRest ?? '').split(' ').includes('controls'), q.label('the stick walks the avatar from rest, lit under the thumb while the buttons stay at rest'),
        `walked ${walked}; data-rest ${JSON.stringify(walkRest)}${wrong.length ? `; off: ${wrong.join(', ')}` : ''}`)

      // A car in reach is news for the buttons (Enter car has appeared); taking the wheel is news for everything.
      await q.restIs(QUIET_ALL)
      const car = await p.eval(nearestCarParked(0))
      let near = false
      if (car >= 0) {
        await p.waitFor(`Math.abs(window.__SIM__.engine.sim.state.poses[${car} * 28 + 8]) < 0.2`, 60_000).catch(() => {})
        for (const [ox, oz] of SIDES) {
          await p.eval(`(() => { const P = window.__SIM__.engine.sim.state.poses; window.__SIM__.teleport(P[${car} * 28] + ${ox}, P[${car} * 28 + 2] + ${oz}) })()`)
          near = await p.waitFor('window.__SIM__.snapshot().input.nearVehicle', 15_000).then(() => true, () => false)
          if (near) break
        }
      }
      const upForCar = await p.waitFor(`(() => { const r = ${QUIET_REST}; return r !== null && !r.split(' ').includes('controls') })()`, 10_000).then(() => true, () => false)
      const enter = await p.waitFor(centreOf(worded('Enter car')), 10_000).catch(() => null)
      check(near && upForCar && enter !== null, q.label('a car in reach brings the buttons back, Enter car among them'), `car ${car}, in reach ${near}; data-rest ${JSON.stringify(await q.rest())}`)
      if (enter) await tapAt(p, enter, 55)
      const inCar = await p.waitFor(`window.__SIM__.snapshot().input.mode === 'vehicle'`, 20_000).then(() => true, () => false)
      const allUp = await q.restIs('', 10_000)
      check(inCar && allUp, q.label('taking the wheel brings everything back: the buttons are other buttons now'), `at the wheel ${inCar}; data-rest ${JSON.stringify(await q.rest())}`)
      const wheelRest = await q.restIs(QUIET_ALL)
      wrong = await q.off(q.AT_REST)
      const wheel = await p.eval(QUIET_PIECES)
      check(wheelRest && wrong.length === 0 && wheel.some((x) => x.group === 'speed') && wheel.some((x) => x.name === 'Brake'), q.label('at the wheel the speedometer and the driving buttons rest too'),
        `data-rest ${JSON.stringify(await q.rest())}; ${wheel.map((x) => x.name).join(', ').slice(0, 200)}${wrong.length ? `; off: ${wrong.join(', ')}` : ''}`)
      await p.shot('quiet-phone-wheel')

      // The player's own switch, in the Menu: off, nothing rests and the choice is kept; on, it is back.
      const kept = `(() => { try { return JSON.parse(localStorage.getItem(${JSON.stringify(ACCESS_KEY)}) ?? '{}').fade } catch { return 'unreadable' } })()`
      const tappedOff = await menuTap(p, 'Auto-fade · On')
      const gone = await p.waitFor(`${QUIET_REST} === null`, 10_000).then(() => true, () => false)
      wrong = await q.off('1', 5_000)
      const keptOff = await p.eval(kept)
      check(tappedOff && gone && wrong.length === 0 && keptOff === false, q.label('Auto-fade in the Menu turns the quiet screen off: nothing rests, and the choice is kept'),
        `tapped ${tappedOff}; data-rest ${JSON.stringify(await q.rest())}; kept ${JSON.stringify(keptOff)}${wrong.length ? `; off: ${wrong.join(', ')}` : ''}`)
      const tappedOn = await menuTap(p, 'Auto-fade · Off')
      const again = await p.waitFor(`${QUIET_REST} !== null`, 10_000).then(() => true, () => false)
      const keptOn = await p.eval(kept)
      check(tappedOn && again && keptOn === true && await q.restIs(QUIET_ALL, FADE.arriveMs + 10_000), q.label('and on again: the screen comes to rest as before'), `tapped ${tappedOn}; data-rest ${JSON.stringify(await q.rest())}; kept ${JSON.stringify(keptOn)}`)
      p.health('quiet, a phone')
    } finally { await p.b.close() }

    // ---------------------------------------------------------------- a desktop: mouse, keys, console, pad
    p = await open(chrome)
    try {
      await p.goto(`${origin}/?${LIGHT}`)
      await p.booted()
      await p.eval(QUIET_HELD)
      const q = await run(p, 'desktop')
      // Sloane's name question takes the keyboard once the veil has gone: answered with Escape, it settles into her chip.
      if (await p.waitFor(`document.activeElement?.getAttribute('aria-label') === 'Your name'`, 30_000).then(() => true, () => false)) await p.tap('Escape', 'Escape', 27)
      const rested = await q.restIs(QUIET_ALL, FADE.arriveMs + 20_000)
      let wrong = await q.off(q.AT_REST)
      const atRest = await p.eval(QUIET_PIECES)
      const groups = [...new Set(atRest.map((x) => x.group))]
      check(rested && wrong.length === 0 && ['status', 'map', 'guide'].every((g) => groups.includes(g)), q.label(`with no mouse moving, the panels, the minimap and Sloane's chip fade to their group's level`),
        `data-rest ${JSON.stringify(await q.rest())}; ${atRest.length} pieces in ${groups.join(', ')}${wrong.length ? `; off: ${wrong.join(', ')}` : ''}`)
      await p.shot('quiet-desktop-rest')

      // A mouse that moves while it is not captured: everything. Resting on a panel, it holds that panel's group up.
      const city = await p.eval(BARE_CITY) ?? [480, 150]
      await p.mouse('mouseMoved', city[0], city[1])
      await p.mouse('mouseMoved', city[0] + 8, city[1] + 4)
      const woke = await q.restIs('', 5_000)
      wrong = await q.off('1')
      check(woke && wrong.length === 0, q.label('a mouse that moves brings everything back at full strength'), `data-rest ${JSON.stringify(await q.rest())}${wrong.length ? `; off: ${wrong.join(', ')}` : ''}`)
      const head = await p.eval(centreOf(`[...document.querySelectorAll('[data-fade="status"]')].find((e) => e.getBoundingClientRect().width > 0)`))
      if (head) { await p.mouse('mouseMoved', head[0] - 4, head[1]); await p.mouse('mouseMoved', head[0], head[1]) }
      const cursorHolds = await q.restIs(without('status'))
      await sleep(1_500)
      const stillHeld = await q.rest()
      check(head !== null && cursorHolds && stillHeld === without('status'), q.label('the cursor resting on a panel keeps that panel up while the others rest'), `cursor at ${head}; data-rest ${JSON.stringify(stillHeld)}`)

      // A click on the city captures the mouse: from then on it turns the head, and neither it nor the keys are news.
      await p.mouse('mouseMoved', city[0], city[1])
      await p.mouse('mousePressed', city[0], city[1], 1)
      await p.mouse('mouseReleased', city[0], city[1])
      const captured = await p.waitFor(`document.pointerLockElement?.tagName === 'CANVAS' && window.__SIM__.engine.input.locked === true`, 10_000).then(() => true, () => false)
      const lockRest = await q.restIs(QUIET_ALL)
      for (let i = 1; i <= 6; i++) await p.mouse('mouseMoved', city[0] + i * 20, city[1])
      await p.key('keyDown', 'KeyW', 'w', 87)
      await p.frames(3)
      await p.key('keyUp', 'KeyW', 'w', 87)
      const playing = (await q.rest() ?? '').split(' ')
      check(captured && lockRest && ['status', 'map', 'guide'].every((g) => playing.includes(g)), q.label('with the mouse captured, looking and walking leave the screen at rest'), `captured ${captured}; data-rest ${JSON.stringify(playing.join(' '))}`)
      // Under the lock a press starts no drag and does nothing in the city, so a click there is the captured mouse's
      // way to glance at everything (the tap on the city, by mouse).
      await p.mouse('mousePressed', city[0], city[1], 1)
      await p.mouse('mouseReleased', city[0], city[1])
      const glanced = await q.restIs('', 5_000)
      wrong = await q.off('1')
      check(captured && glanced && wrong.length === 0 && await p.eval(`document.pointerLockElement?.tagName === 'CANVAS'`), q.label('with the mouse captured, a click brings everything back and the mouse stays captured'), `${await sawDown(p)}; data-rest ${JSON.stringify(await q.rest())}${wrong.length ? `; off: ${wrong.join(', ')}` : ''}`)

      // The console's words: off and on, and high contrast, which holds the quiet screen off and says so.
      const opened = await p.openConsole()
      const offLine = lastLine(await p.command('access fade off', /fade\s+off: /, 15_000))
      const gone = await p.waitFor(`${QUIET_REST} === null`, 10_000).then(() => true, () => false)
      wrong = await q.off('1', 5_000)
      check(opened && gone && wrong.length === 0, q.label('access fade off turns the quiet screen off: nothing rests'), `${offLine}${wrong.length ? `; off: ${wrong.join(', ')}` : ''}`)
      await p.command('access fade on', /fade\s+on: /, 15_000)
      const on = await p.waitFor(`${QUIET_REST} !== null`, 10_000).then(() => true, () => false)
      await p.command('access contrast high', /contrast\s+high/, 15_000)
      const highOff = await p.waitFor(`${QUIET_REST} === null`, 10_000).then(() => true, () => false)
      const told = (await p.command('access', /kept\s/, 15_000) ?? '').split('\n').find((l) => /^\s*fade\s/.test(l))?.trim() ?? ''
      await p.command('access contrast auto', /contrast\s+auto/, 15_000)
      const onAgain = await p.waitFor(`${QUIET_REST} !== null`, 10_000).then(() => true, () => false)
      check(on && highOff && /held off now by high contrast/.test(told) && onAgain, q.label('access fade on brings it back; high contrast holds it off, the console says so, and it is back after'), `on ${on}, off under high contrast ${highOff}, back ${onAgain}; ${told.slice(0, 160)}`)
      p.saveTranscript('quiet')
      await p.tap('Backquote', '`', 192)
      await p.waitFor(`!${CTL.console}`, 10_000).catch(() => {})

      // A pad cannot press a panel: its menu button is its way to see them all, for as long as the menu is open.
      await q.restIs(QUIET_ALL, FADE.arriveMs + 10_000)
      await p.eval('window.__smokePad.connect()')
      await p.frames(2)
      await p.eval('window.__smokePad.set([0, 0, 0, 0], [9])')
      const menu = await p.waitFor(`!!document.querySelector('[data-pad-menu] [data-at]')`, 10_000).then(() => true, () => false)
      await p.eval('window.__smokePad.set([0, 0, 0, 0], [])')
      await sleep(FADE.lingerMs + 1_500)
      const menuRest = await q.rest()
      wrong = await q.off('1', 3_000)
      check(menu && menuRest === '' && wrong.length === 0, q.label(`the pad's menu holds everything up for as long as it is open`), `menu ${menu}; data-rest ${JSON.stringify(menuRest)}${wrong.length ? `; off: ${wrong.join(', ')}` : ''}`)
      await p.shot('quiet-desktop-pad-menu')
      await p.eval('window.__smokePad.set([0, 0, 0, 0], [1])')
      const shut = await p.waitFor(`!document.querySelector('[data-pad-menu]')`, 10_000).then(() => true, () => false)
      await p.eval('window.__smokePad.set([0, 0, 0, 0], [])')
      check(shut && await q.restIs(QUIET_ALL), q.label('the menu closed, the screen comes to rest again'), `closed ${shut}; data-rest ${JSON.stringify(await q.rest())}`)
      p.health('quiet, a desktop')
    } finally { await p.b.close() }
  },

  async fail(chrome, origin, port) {
    const cases = [
      ['no WebGPU, before the onboarding', () => noGpu(chrome, origin, false)],
      ['no WebGPU on a phone', () => noGpu(chrome, origin, true)],
      ['no WebGPU in Firefox on Android', () => androidFirefox(chrome, origin)],
      ['insecure origin', () => insecure(chrome, port)],
      ['the sound check on a first visit, no WebGPU', () => soundCheckFirst(chrome, origin, false)],
      ['the sound check on a first visit', () => soundCheckFirst(chrome, origin, true)],
      ['no adapter', () => cardFor(chrome, `${origin}/?${LIGHT}`, 'no-adapter', 'No graphics adapter for WebGPU', NO_ADAPTER, 'fail-no-adapter')],
      ['a boot that never finishes', () => stillStarting(chrome, origin)],
      ['a download cut off', () => cutOff(chrome, origin)],
      ['a slow download', () => slowDownload(chrome, origin)],
      ['the page\'s device lost after the boot', () => pageDeviceLost(chrome, origin)],
      ['the GPU process gone while the crowd is built', () => gpuProcessLost(chrome, origin)],
      ['a realm halt for a lost crowd device', () => afterBoot(chrome, origin, 'halt',
        `window.__SIM__.engine.halt('Sensing Failure: pedestrian sensing stopped (GPU device lost (unknown): test).')`, 'gpu-reset', 'The graphics device was reset')],
      ['a frame that throws', () => afterBoot(chrome, origin, 'frame',
        `(() => { window.__SIM__.engine.frame = () => { throw new Error('smoke: a frame that throws') } })()`, 'frame', 'The city stopped drawing')],
    ]
    for (const [name, run] of cases) {
      try { await run() } catch (e) { check(false, `fail: ${name} ran to the end`, e instanceof Error ? e.message.slice(0, 400) : String(e)) }
    }
  },
}

/** Takes WebGPU away from the page (the init script runs before the page's own scripts). */
const NO_GPU = `delete Navigator.prototype.gpu`
/** A browser that has WebGPU but no adapter for this page (core or compatibility). */
const NO_ADAPTER = `GPU.prototype.requestAdapter = function () { return Promise.resolve(null) }`
/** An adapter request that never answers: the boot hangs with no failure to show. */
const HUNG = `GPU.prototype.requestAdapter = function () { return new Promise(() => {}) }`
/**
 * The page's device, whose loss the test decides: requestDevice's device is handed over with a `lost` that also
 * settles when window.__smokeLose(message) is called, as a driver reset would settle it (reason 'unknown'). Only the
 * page's device: an init script does not reach the physics worker. headless Chrome has no way to reset its software
 * adapter on demand, and the page's own destroy() reads as 'destroyed', which is not a loss.
 */
const LOSABLE = `(() => {
  const ask = GPUAdapter.prototype.requestDevice
  GPUAdapter.prototype.requestDevice = async function (...a) {
    const d = await ask.apply(this, a)
    let lose
    const fake = new Promise((r) => { lose = r })
    Object.defineProperty(d, 'lost', { configurable: true, value: Promise.race([d.lost, fake]) })
    window.__smokeLose = (message) => lose({ reason: 'unknown', message })
    return d
  }
})()`

/** The card on screen: its kind, headline, the text of the focused element, and its buttons. */
const CARD = `(() => {
  const c = document.querySelector('[role="alertdialog"][data-failure]')
  if (!c) return null
  const a = document.activeElement
  // What holds focus, for the log when it is not Restart: the tag, its label and whether it is inside the card.
  const active = a ? a.tagName.toLowerCase() + (a.getAttribute('aria-label') ? '[' + a.getAttribute('aria-label') + ']' : '') + (c.contains(a) ? ' in the card' : ' outside the card') : 'none'
  return { kind: c.dataset.failure, headline: (c.querySelector('h1') || {}).textContent || '', focused: a ? a.textContent : '', active,
    buttons: [...c.querySelectorAll('button')].map((b) => b.textContent), text: c.textContent }
})()`

/** Waits for the card of `kind` and checks its headline, its buttons and that Restart has focus. */
async function expectCard(p, what, kind, headline, buttons = ['Restart', 'Open the console']) {
  const card = await p.waitFor(`(() => { const c = ${CARD}; return c && c.kind === ${JSON.stringify(kind)} && c })()`, BOOT_MS).catch(() => null)
  const seen = card ?? (await p.eval(CARD).catch(() => null))
  check(!!card && card.headline === headline, `${what}: the ${kind} card says “${headline}”`, seen ? `${seen.kind}: ${seen.headline}` : 'no card')
  check(!!card && JSON.stringify(card.buttons) === JSON.stringify(buttons) && card.focused === 'Restart', `${what}: ${buttons.join(' and ')}, Restart focused`, card ? `${card.buttons} / focus ${card.focused || '(nothing)'}: ${card.active}` : '')
  return card
}

/** Opens `url` in a fresh browser with `init` run before the page's scripts, and checks the card of `kind`. */
async function cardFor(chrome, url, kind, headline, init, shot) {
  const p = await open(chrome)
  try {
    await p.b.send('Page.addScriptToEvaluateOnNewDocument', { source: init })
    await p.goto(url)
    await expectCard(p, `fail ${kind}`, kind, headline)
    await p.shot(shot)
    check(p.errors.length === 0, `fail ${kind}: no exception in the page`, p.errors.slice(0, 3).join(' | ').slice(0, 400))
  } finally { await p.b.close() }
}

/**
 * Firefox on an Android phone (no WebGPU there), as a link tapped in another app opens it: the card's first button,
 * focused, hands the page to Chrome (its intent: address is pinned in bootFailure.test.ts; headless Chrome has no
 * Android to hand it to). Restart and Open the console stay.
 */
async function androidFirefox(chrome, origin) {
  const what = 'fail no-api (Firefox on Android)'
  const p = await open(chrome)
  try {
    await p.b.send('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (Android 14; Mobile; rv:144.0) Gecko/144.0 Firefox/144.0', platform: 'Linux armv8l' })
    await p.b.send('Emulation.setDeviceMetricsOverride', { width: 412, height: 915, deviceScaleFactor: 1, mobile: true, screenOrientation: { type: 'portraitPrimary', angle: 0 } })
    await p.b.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 })
    await p.b.send('Page.addScriptToEvaluateOnNewDocument', { source: NO_GPU })
    await p.goto(`${origin}/?debug&audio=0`)
    const card = await p.waitFor(`(() => { const c = ${CARD}; return c && c.kind === 'no-api' && c })()`, BOOT_MS).catch(() => null)
    check(!!card && card.headline === 'Open this page in Chrome', `${what}: the card says “Open this page in Chrome”`, card ? card.headline : 'no card')
    check(!!card && JSON.stringify(card.buttons) === JSON.stringify(['Open in Chrome', 'Restart', 'Open the console']) && card.focused === 'Open in Chrome',
      `${what}: Open in Chrome first and focused, then Restart and Open the console`, card ? `${card.buttons} / focus ${card.focused}` : '')
    await p.shot('fail-no-gpu-android-firefox')
    check(p.errors.length === 0, `${what}: no exception in the page`, p.errors.slice(0, 3).join(' | ').slice(0, 400))
  } finally { await p.b.close() }
}

/**
 * navigator.gpu gone on a first visit (no ?onboarding=0): the probe shows the card instead of the onboarding. Enter
 * restarts (the page loads again, card and all); on the desktop a pad's d-pad moves to Open the console and A opens
 * the console shell.
 */
async function noGpu(chrome, origin, phone) {
  const what = phone ? 'fail no-api (phone)' : 'fail no-api'
  const p = await open(chrome, { mobile: phone })
  try {
    await p.b.send('Page.addScriptToEvaluateOnNewDocument', { source: NO_GPU })
    await p.goto(`${origin}/?debug&audio=0`)
    const card = await expectCard(p, what, 'no-api', phone ? 'WebGPU is turned off in Safari' : 'This browser has no WebGPU')
    check(!!card && /needs WebGPU/.test(card.text), `${what}: the card says what the city needs`)
    const behind = await p.eval(`document.querySelectorAll('canvas').length + document.querySelectorAll('[role="alertdialog"]').length`)
    check(behind === 1, `${what}: the card alone, no onboarding or city behind it`, `canvases + dialogs = ${behind}`)
    await p.shot(phone ? 'fail-no-gpu-phone' : 'fail-no-gpu')
    if (phone) {
      // Held upright: the card fits the narrow screen (it scrolls inside itself where it must, never the page).
      await p.b.send('Emulation.setDeviceMetricsOverride', { width: IPHONE.height, height: IPHONE.width, deviceScaleFactor: 1, mobile: true, screenOrientation: { type: 'portraitPrimary', angle: 0 } })
      await p.frames(2)
      const fits = await p.eval(`(() => { const r = document.querySelector('[role="alertdialog"] > div').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight && document.documentElement.scrollWidth <= innerWidth })()`)
      check(fits, `${what}: upright, the card fits the screen with no sideways scroll`)
      await p.shot('fail-no-gpu-phone-upright')
      return
    }
    // Enter on the focused Restart: the page loads again (the old document is marked, so only a new one answers).
    await p.eval('window.__smokeOld = true')
    await p.b.send('Input.dispatchKeyEvent', { type: 'keyDown', code: 'Enter', key: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13, text: '\r' })
    await p.b.send('Input.dispatchKeyEvent', { type: 'keyUp', code: 'Enter', key: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 })
    const again = await p.waitFor(`!window.__smokeOld && !!document.querySelector('[data-failure="no-api"]')`, 60_000).then(() => true, () => false)
    check(again, `${what}: Enter restarts (the page loads again)`)
    // A pad: the d-pad moves focus to Open the console, A presses it.
    await p.eval('window.__smokePad.connect(0); window.__smokePad.set([0, 0, 0, 0], [])')
    await p.frames(4)
    await p.eval('window.__smokePad.set([0, 0, 0, 0], [13])')
    await p.frames(4)
    await p.eval('window.__smokePad.set([0, 0, 0, 0], [])')
    const moved = await p.waitFor(`document.activeElement && document.activeElement.textContent === 'Open the console'`, 10_000).then(() => true, () => false)
    check(moved, `${what}: the pad's d-pad moves focus to Open the console`)
    await p.frames(4)
    await p.eval('window.__smokePad.set([0, 0, 0, 0], [0])')
    const tty = await p.waitFor(`location.search.includes('boot=tty') && !!document.querySelector('[aria-label$="Ring-0 terminal"][data-full]')`, 60_000).then(() => true, () => false)
    check(tty, `${what}: the pad's A on Open the console opens the console shell (?boot=tty)`)
    await p.shot('fail-no-gpu-console')
    // And back: the console shell's pad (a new page: the pad connects again, A first held, as a real pad would be).
    await p.eval('window.__smokePad.connect(0); window.__smokePad.set([0, 0, 0, 0], [0])')
    await p.frames(4)
    check(await p.eval(`location.search.includes('boot=tty')`), `${what}: an A held into the console shell presses nothing`)
    await p.eval('window.__smokePad.set([0, 0, 0, 0], [])')
    await p.frames(4)
    // The caret is in the prompt, which the on-screen keys serve once a pad is used: A types nothing and presses
    // nothing there (padNav.ts typingHere), so the d-pad moves to Back to the city first, and A presses it.
    await p.eval('window.__smokePad.set([0, 0, 0, 0], [0])')
    await p.frames(4)
    check(await p.eval(`location.search.includes('boot=tty')`), `${what}: with the caret in the console's prompt, the pad's A presses nothing`)
    await p.eval('window.__smokePad.set([0, 0, 0, 0], [])')
    await p.frames(4)
    await p.eval('window.__smokePad.set([0, 0, 0, 0], [13])')
    await p.frames(4)
    await p.eval('window.__smokePad.set([0, 0, 0, 0], [])')
    const onBack = await p.waitFor(`document.activeElement?.textContent?.trim() === 'Back to the city'`, 10_000).then(() => true, () => false)
    check(onBack, `${what}: the pad's d-pad moves from the console's prompt to Back to the city`)
    await p.frames(4)
    await p.eval('window.__smokePad.set([0, 0, 0, 0], [0])')
    const back = await p.waitFor(`!location.search.includes('boot=tty') && !!document.querySelector('[data-failure="no-api"]')`, 60_000).then(() => true, () => false)
    check(back, `${what}: the pad's A on the console's Back to the city returns to the city (its card here)`)
    check(p.errors.length === 0, `${what}: no exception in the page`, p.errors.slice(0, 3).join(' | ').slice(0, 400))
  } finally { await p.b.close() }
}

/**
 * The sound check on a first visit (`?soundcheck` with no ?onboarding=0 and nothing saved): its card is up, no welcome
 * is on the page, in front of it or behind it, and nothing of one is saved, so the next visit is a first visit still.
 * On a phone without WebGPU it stands over the recovery card and its first beep plays from a press; on a desktop with
 * WebGPU it is up while the city is only starting (which is not waited for here).
 */
async function soundCheckFirst(chrome, origin, gpu) {
  const what = `fail, the sound check on a first visit${gpu ? '' : ' without WebGPU'}`
  const p = await open(chrome, { mobile: !gpu })
  try {
    if (!gpu) await p.b.send('Page.addScriptToEvaluateOnNewDocument', { source: NO_GPU })
    await p.goto(`${origin}/?debug&soundcheck&crowd=512&cars=8&scale=0.25&cinema=0`)
    const seen = `(() => ({ step: document.querySelector('[data-sound-step]')?.getAttribute('data-sound-step') ?? null, front: !!document.elementFromPoint(innerWidth / 2, innerHeight / 2)?.closest('[data-sound-check]'),
      welcome: document.querySelector('[data-onboarding]') !== null, saved: localStorage.getItem(${JSON.stringify(ONBOARDING_KEY)}) !== null, failure: document.querySelector('[data-failure]')?.getAttribute('data-failure') ?? null }))()`
    const up = await p.waitFor(`(() => { const s = ${seen}; return s.step === 'element' && s.front && (${gpu} || s.failure === 'no-api') && s })()`, BOOT_MS).catch(() => null)
    const now = up ?? await p.eval(seen).catch(() => null)
    check(!!up && !up.welcome && !up.saved, `${what}: the check's card is up${gpu ? '' : ' over the recovery card'}, with no welcome on the page and nothing of one saved`, JSON.stringify(now))
    if (!gpu) {
      const pressed = await clickOn(p, '[data-sound="play"]', 15_000)
      const played = !!pressed && await p.waitFor(`document.querySelector('[data-sound="heard"]') !== null`, 30_000).then(() => true, () => false)
      check(played, `${what}: its first beep plays from a press with no city at all`, await p.eval(`(document.querySelector('[data-sound-report]')?.textContent.match(/^1 element: [^\\n]*$/m) ?? ['no line'])[0]`))
      await p.shot('fail-soundcheck-first-visit')
    } else {
      // The city comes up behind the card and Sloane asks for a name there: on any other visit her field has the
      // keyboard at once, and the next Enter is hers.
      const holder = `(document.activeElement?.closest('[data-sound-check]') ? 'the card' : document.activeElement?.closest('[data-concierge]') ? 'Sloane' : document.activeElement?.tagName ?? 'nothing')`
      await p.booted()
      const asks = await p.waitFor(`document.querySelector('[data-concierge="ask"] input') !== null`, 60_000).then(() => true, () => false)
      await p.frames(2)
      const under = await p.eval(holder)
      const closed = !!await clickOn(p, '[data-sound="close"]', 15_000)
      const after = closed && await p.waitFor(`${holder} === 'Sloane'`, 30_000).then(() => 'Sloane', () => p.eval(holder))
      check(asks && under === 'the card' && after === 'Sloane', `${what}: the keyboard stays with the card while the city comes up behind it and Sloane asks for a name, and is hers once the card is closed`, `asked ${asks}, held by ${under}, then by ${after}`)
    }
    check(p.errors.length === 0, `${what}: no exception in the page`, p.errors.slice(0, 3).join(' | ').slice(0, 400))
  } finally { await p.b.close() }
}

/** A genuinely insecure origin: lan.test resolves to this machine and the page is opened over plain http. */
async function insecure(chrome, port) {
  // Chrome would first try lan.test over https (HttpsUpgrades); plain http is the point here.
  const p = await open(chrome, { args: ['--host-resolver-rules=MAP lan.test 127.0.0.1', '--disable-features=Translate,MediaRouter,HttpsUpgrades'] })
  try {
    await p.goto(`http://lan.test:${port}/?${LIGHT}`)
    const card = await expectCard(p, 'fail insecure', 'insecure', 'This page needs a secure address')
    const secure = await p.eval('window.isSecureContext')
    check(secure === false && !!card && card.text.includes(`http://lan.test:${port}`), 'fail insecure: the page really is insecure, and the card names its address', `isSecureContext=${secure}`)
    check(!!card && !/needs WebGPU/.test(card.text), 'fail insecure: no WebGPU line (the address is the problem)')
    await p.shot('fail-insecure')
    check(p.errors.length === 0, 'fail insecure: no exception in the page', p.errors.slice(0, 3).join(' | ').slice(0, 400))
  } finally { await p.b.close() }
}

/** An adapter request that never answers: after the veil's slow time the 'Still starting' line, nothing failed. */
async function stillStarting(chrome, origin) {
  const p = await open(chrome)
  try {
    await p.b.send('Page.addScriptToEvaluateOnNewDocument', { source: HUNG })
    await p.goto(`${origin}/?${LIGHT}`)
    const line = await p.waitFor(`(() => { const s = document.querySelector('.boot-veil [role="status"]'); return s && /Still starting/.test(s.textContent) && [...s.querySelectorAll('button')].map((b) => b.textContent).join(',') })()`, 90_000).catch(() => null)
    check(line === 'Restart,Open the console', 'fail stalled: after 20 s the veil says it is still starting, with Restart and Open the console', String(line))
    const said = await p.eval(`document.querySelector('.boot-veil [role="status"] p')?.textContent ?? ''`)
    check(said.includes('asking for the graphics device'), 'fail stalled: and names the step it is stuck on (the adapter request)', said)
    check(!(await p.eval(CARD)), 'fail stalled: and nothing is declared failed')
    await p.shot('fail-still-starting')
    check(p.errors.length === 0, 'fail stalled: no exception in the page', p.errors.slice(0, 3).join(' | ').slice(0, 400))
  } finally { await p.b.close() }
}

/** The first half of the page: the module is cut off, never runs, and the watchdog shows its card at load. */
async function cutOff(chrome, origin) {
  const p = await open(chrome)
  try {
    await p.goto(`${origin}/?smoke-cut&${LIGHT}`)
    const name = await p.waitFor(`document.querySelector('meta[name="application-name"]')?.content`, 30_000)
    await expectCard(p, 'fail cut-off', 'page', `${name} couldn’t start`, ['Restart'])
    await p.shot('fail-cut-off')
  } finally { await p.b.close() }
}

/**
 * A slow download: while the page's module is still on its way, the splash is already there (the module ends the body:
 * vite.config.ts moduleAfterBody), and once it arrives the city starts as usual.
 */
async function slowDownload(chrome, origin) {
  const p = await open(chrome)
  try {
    await p.goto(`${origin}/?smoke-slow&${LIGHT}`)
    const early = await p.waitFor(`document.readyState === 'loading' && !window.__bootDone && !!document.querySelector('#root .boot-veil') && 'splash'`, SLOW_HOLD_MS - 2_000).catch(() => null)
    const painted = await p.eval(`performance.getEntriesByType('paint').map((e) => e.name).join(',')`)
    check(early === 'splash', 'fail slow download: the splash is on the page while the module is still downloading', `paint entries: ${painted || 'none'}`)
    await p.booted()
    check(true, 'fail slow download: and the city starts once it has arrived')
    check(p.errors.length === 0, 'fail slow download: no exception in the page', p.errors.slice(0, 3).join(' | ').slice(0, 400))
  } finally { await p.b.close() }
}

/** Boots the light city with the page's device losable, loses it, and checks the reset card stays (no reload while visible). */
async function pageDeviceLost(chrome, origin) {
  const p = await open(chrome)
  try {
    await p.b.send('Page.addScriptToEvaluateOnNewDocument', { source: LOSABLE })
    await p.goto(`${origin}/?${LIGHT}`)
    await p.booted()
    await p.eval(`window.__smokeOld = true; window.__smokeLose('smoke: the driver reset')`)
    await expectCard(p, 'fail reset', 'gpu-reset', 'The graphics device was reset')
    await p.frames(30)
    const stayed = await p.eval(`window.__smokeOld === true && document.visibilityState === 'visible' && localStorage.getItem('civic-simulation:gpu-reload:v1') === null`)
    check(stayed, 'fail reset: lost while visible, the page does not reload by itself')
    const halted = await p.eval('window.__SIM__.engine.halted')
    check(halted === true, 'fail reset: the city halted (it draws nothing on a lost device)')
    await p.shot('fail-reset')
    check(p.errors.length === 0, 'fail reset: no exception in the page', p.errors.slice(0, 3).join(' | ').slice(0, 400))
  } finally { await p.b.close() }
}

/**
 * The harness's ears on the physics worker and the page's GPU: every step of the crowd's kernel ladder as the page
 * hears it (a second listener beside the page's own; nothing is held back or changed), and how often the page asked
 * the browser for an adapter.
 */
const LADDER_EARS = `(() => {
  window.__smokeLadder = []
  window.__smokeAdapterAsks = 0
  const W = window.Worker
  window.Worker = class extends W {
    constructor(...a) {
      super(...a)
      this.addEventListener('message', (e) => { const d = e.data; if (d && d.t === 'crowdKernel') window.__smokeLadder.push(d.rung + ' ' + d.step) })
    }
  }
  const ask = GPU.prototype.requestAdapter
  GPU.prototype.requestAdapter = function (...a) { window.__smokeAdapterAsks++; return ask.apply(this, a) }
})()`

/** What the page keeps of this GPU and the crowd's kernels (crowdKernelMemory.ts), as a page expression. */
const KERNEL_RECORD = `(() => { try { return JSON.parse(localStorage.getItem('civic-simulation:crowd-kernel:v1')) } catch { return null } })()`

/**
 * The browser's GPU process gone while the physics worker builds the crowd's kernel, as a phone's graphics driver
 * takes it down (Browser.crashGpuProcess, the moment the worker says it is asking for the kernel): every device of the
 * page is lost at once, the worker's with it. The page starts again by itself, once, asking for the light kernel, and
 * the city stands on it; the kernel is remembered, and the address is left as it was. A second loss, under the light
 * kernel, leaves the card that says no kernel is left to ask this GPU for, and the start after that asks the browser
 * for no adapter at all. Two losses only: Chrome withholds the GPU from the page after them for a while and gives
 * GPU graphics up after a third.
 */
async function gpuProcessLost(chrome, origin) {
  const p = await open(chrome)
  const url = `${origin}/?${LIGHT}`
  const what = 'fail gpu process'
  /** Kills the GPU process once the new document's worker says it is asking for `rung`. */
  const crashAt = async (rung) => {
    await p.b.waitFor(`!window.__smokeOld && (window.__smokeLadder ?? []).includes('${rung} trying')`, BOOT_MS, 20)
    await p.b.send('Browser.crashGpuProcess', {}, '')
  }
  /** Loads the page again (the old document is marked, so it cannot answer for the new one). */
  const again = async () => {
    await p.eval('window.__smokeOld = true')
    await p.b.send('Page.reload', {})
  }
  try {
    await p.b.send('Page.addScriptToEvaluateOnNewDocument', { source: LADDER_EARS })
    const loads = []
    p.b.on('Page.frameNavigated', (e) => { if (!e.frame.parentId) loads.push(e.frame.url) })
    await p.goto(url)
    await crashAt('full')
    // The city, or a card: whichever comes says how the start ended.
    const up = await p.waitFor(`(() => { const c = ${CARD}; return c ? { card: c.kind + ': ' + c.headline } : !!window.__SIM__ && window.__SIM__.snapshot().output.fps > 0 && !document.querySelector('.boot-veil') ? { live: true } : null })()`, BOOT_MS).catch(() => null)
    check(up?.live === true, `${what}: lost under the full kernel, the city stands after all`, up?.live ? '' : up?.card ?? 'neither the city nor a card')
    check(loads.length === 2 && /[?&]kernel=lite(&|$)/.test(loads[1] ?? ''), `${what}: the page started again by itself, once, asking for the light kernel`, loads.map((l) => l.replace(origin, '')).join(' then '))
    if (up?.live) {
      const s = await p.snap()
      const ran = await p.waitFor(`window.__SIM__.snapshot().process.crowdFrames > ${s.crowdFrames + 2}`, 60_000).then(() => true, () => false)
      const kernel = await p.eval('window.__SIM__.engine.sim.meta.crowdKernel')
      check(ran && kernel === 'lite', `${what}: the crowd runs on the light kernel`, `kernel ${kernel}, readings ${ran ? 'arriving' : 'none'}`)
      const record = await p.eval(KERNEL_RECORD)
      check(record?.from === 'lite' && record.why === 'lost' && record.rung === 'full' && record.strikes === 1, `${what}: the page remembers that the full kernel took this GPU down`, JSON.stringify(record).slice(0, 300))
      const search = await p.eval('location.search')
      check(!/[?&]kernel=/.test(search), `${what}: the address is left without the kernel word once the record says the same`, search)
      await p.shot('fail-gpu-process')
    }
    // The next start begins at the light kernel (the record), and the GPU process goes again under it.
    await again()
    await crashAt('lite')
    await expectCard(p, `${what}, lite`, 'kernel-none', 'The crowd’s lightest kernel stopped this device’s graphics')
    const none = await p.eval(KERNEL_RECORD)
    check(none?.from === 'none' && none.rung === 'lite', `${what}: after the light kernel's own loss the record says none is left`, JSON.stringify(none).slice(0, 300))
    check(loads.length === 3, `${what}: no restart by itself after the lightest kernel's loss`, `${loads.length} loads`)
    await p.shot('fail-gpu-process-none')
    // A start inside the hold asks nothing of the GPU: the card at once, and no adapter asked for.
    await again()
    await p.waitFor('document.readyState !== "loading" && !window.__smokeOld', 60_000)
    await expectCard(p, `${what}, held`, 'kernel-none', 'The crowd’s lightest kernel stopped this device’s graphics')
    const asks = await p.eval('window.__smokeAdapterAsks')
    check(asks === 0, `${what}: a start inside the hold asks the browser for no adapter`, `${asks} asked`)
    check(p.errors.length === 0, `${what}: no exception in the page`, p.errors.slice(0, 3).join(' | ').slice(0, 400))
  } finally { await p.b.close() }
}

/** Boots the light city, runs `act` in the page, and checks the card of `kind`. */
async function afterBoot(chrome, origin, name, act, kind, headline) {
  const p = await open(chrome)
  try {
    await p.goto(`${origin}/?${LIGHT}`)
    await p.booted()
    await p.eval(act)
    await expectCard(p, `fail ${name}`, kind, headline)
    await p.shot(`fail-${name}`)
    check(p.errors.length === 0, `fail ${name}: no exception in the page`, p.errors.slice(0, 3).join(' | ').slice(0, 400))
  } finally { await p.b.close() }
}

async function main() {
  if (!existsSync(DIST)) {
    console.error('dist/index.html is missing: run `npm run build` first')
    process.exit(2)
  }
  const chrome = findChrome(arg('chrome'))
  if (!chrome) {
    console.error('No Chrome or Chromium found: pass --chrome <path> or set CHROME')
    process.exit(2)
  }
  mkdirSync(OUT, { recursive: true })
  console.log(`browser  ${chrome}`)
  console.log(`shots    ${OUT}`)
  const { server, origin, port } = await serve()
  try {
    const names = Object.keys(SCENARIOS).filter((name) => !ONLY || ONLY.includes(name))
    const chosen = SHARD ? shardOf(names, SHARD.i, SHARD.n) : names
    if (SHARD) console.log(`shard    ${SHARD.i}/${SHARD.n}: ${chosen.join(', ') || 'none'}`)
    for (const name of chosen) {
      const run = SCENARIOS[name]
      const t0 = Date.now()
      waits = []
      opened = []
      try { await run(chrome, origin, port) } catch (e) { check(false, `${name}: ran to the end`, e instanceof Error ? e.message.slice(0, 400) : String(e)) }
      for (const line of nearLimit(waits)) info(`${name}: a wait passed at ${line}`)
      const held = opened.map((b) => b.gpuPeak()).filter((bytes) => bytes !== null)
      if (held.length > 0) info(`${name}: ${gpuLine(Math.max(...held))}`)
      console.log(`      ${name}: ${((Date.now() - t0) / 1000).toFixed(0)} s`)
    }
  } finally {
    server.close()
    if (tinyDir) rmSync(tinyDir, { recursive: true, force: true })
  }
  console.log(failed ? `${failed} check(s) failed` : 'every check passed')
  process.exit(failed ? 1 : 0)
}

main()
