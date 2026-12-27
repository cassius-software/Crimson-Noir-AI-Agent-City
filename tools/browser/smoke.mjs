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
 *   ResizeObserver loop is reported only so), and a car entered, driven and left; and the software adapter left as
 *   every device that is not a Peak candidate is: its range stops at Ultra, three writes no GPU timestamps, and there
 *   is no Peak rule; nor is it a multisampling candidate: one sample a pixel everywhere (FXAA alone); its ambient
 *   occlusion built and drawn once at boot (its two pipelines), then skipped below Ultra; and the sound, turned on
 *   at the console, heard: it runs, and what reaches the output is loud enough (soundHeard: the page's own meter,
 *   not the word "running");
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
 *   Android phone held upright; a family that leaves one action without its effect fails by that action's name;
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
 *   the city's automatic tier (set to Minimal first) lowered to Lite while it loads and Minimal back after; the
 *   console the Menu opens has its prompt served by the on-screen keys, the phone's own keyboard kept down; the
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
 * - earn: the operator's standing on screen and what the city pays for playing it, on a new operator put in the
 *   browser before the page loads (a record whose first checks succeed, which the scenario reads back): on a desktop
 *   the HUD's chip shows the standing and the header holds no line of it; the clock key earns an Optics check and the
 *   chip says what it paid; metres walked on the W key count toward the walk deed (cityDeeds.ts), a teleport and a walk
 *   a script made count for nothing; boarding a parked car with the door key earns Piloting; metres driven with the
 *   throttle held count toward the drive deed and a car rolling with no pedal pressed counts for nothing; then as a
 *   phone on its side the header panel holds the standing as a line (the level and the credits, the XP as a bar) and
 *   there is no chip, the Menu's Clock +1 h earns and the line says what the check paid in the standing's own place
 *   with the header's box unmoved, then shows the new standing and a longer bar; held upright the line is still in
 *   the header, which stays clear of the minimap and of Sloane's chip; and the Menu's Hide HUD takes it away with the
 *   rest and Show HUD brings it back;
 * - luck: a paying check's surprises, on an operator whose first checks are chosen for them (LUCKY_OPERATOR): on a
 *   desktop the clock key's check is a plain success; the boarding's has a bonus, so the chip names it and its line
 *   turns amber, the credits are doubled and the XP is not, and the record counts one bonus; `ping go` at the console
 *   is a success that finds an overcoat, so the console says what was found, from whom and that it is the operator's,
 *   a toast says the same, the chip names it, the record holds the line's bit and the credits are untouched by it;
 *   `progress` counts the bonus and the find and says when a bonus is certain, and `progress table` prints the odds;
 *   then as a phone the Menu's Clock +1 h is the plain success and the Enter car button the bonus, whose multiple
 *   leads the header's line, in amber;
 * - card: the progress card, which needs no console, on an operator with two skill increases to spend
 *   (CARD_OPERATOR): on a desktop a click on the HUD's chip opens it with the standing, the eight skills (the one
 *   just used resting), the last check, the surprises' odds and what pays; the clock key moves no clock while it is
 *   up and Esc gives the keys back; from a pad the menu's Progress item opens it, a stick scrolls it and moves
 *   nobody, the d-pad reaches a Train button and the south button presses it without boarding the car in reach, the
 *   focus moves on to the next skill's Train, a second press trains that one and leaves the focus on the card, and
 *   the east button closes it and hands the pad back; Reroll spends the hero point and the card says why there is no
 *   second; what another tab of the city saves (a frame of the same site stands in for it) is on the card as it is
 *   saved; after six checks that move none of the three jobs the console and a toast say one can be swapped; then as
 *   a phone a tap on the resting header wakes it and opens nothing (the quiet screen), a tap on the lit header opens
 *   the card whole on the screen, a tap trains a skill and gives the focus back to the card, Done closes it, the
 *   Menu's Progress item opens it again, and turned upright it is still whole with Done in reach;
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
 *   (lan.test mapped to this machine over plain http), no adapter, a boot that never finishes (the 'Still starting'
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
 * Usage: node tools/browser/smoke.mjs [--chrome <path>] [--out <dir>] [--only desktop,phone,controls,bigscreen,split,file,ultra,peak,lite,tty,pwa,inpage,sitemodel,launcher,actions,walk,walkshop,walkhome,walkphone,lakefront,homes,furnish,rest,earn,luck,card,quiet,fail].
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
import { FADE, FADE_GROUPS } from '../../src/07_Execute_Actions/idleFade.ts'
import { AT, seal } from '../../src/02_Define_The_Rules/progression.ts'
import { JOB } from '../../src/02_Define_The_Rules/grind.ts'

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

/**
 * A page script that puts an operator in this browser before the page's own scripts run: a new operator's record as
 * progression.ts newRecord makes it (every attribute +1, every skill trained, level 1, 150 credits, a hero point,
 * resolve 6, a full round, layout 1), with the dice's seed set to `seed` and `increases` skill increases unspent (none
 * unless given), and sealed as progression.ts sealOf does
 * (FNV-1a over every word but the seal's). Left alone when a record is already there, so a reload keeps what the
 * scenario earned. A seed is chosen for what its first checks come to; the scenario reads what they paid, so a rule
 * change that made the record invalid, or moved its checks, shows there.
 */
const newOperator = (seed, increases = 0) => `(() => { try {
  const key = 'civic-simulation:progress:v1'
  if (localStorage.getItem(key)) return
  const w = new Array(128).fill(0)
  for (let i = 0; i < 14; i++) w[i] = 1
  w[14] = 1; w[16] = 150; w[17] = 1; w[18] = 6; w[19] = 7; w[23] = ${increases | 0}; w[25] = ${seed | 0}; w[39] = 1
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
  localStorage.setItem(key, JSON.stringify({ v: 1, words: w }))
} catch { /* a browser that keeps nothing starts a new operator of its own, and the scenario's first check says so */ } })()`
/** The earn scenario's operator: the first checks succeed, with no surprise among them. */
const NEW_OPERATOR = newOperator(365)
/**
 * The luck scenario's operator: the first check (Optics) is a plain success, the second (Piloting) a success with a
 * bonus on its payout, the third (Swarm command) a success that finds a line of the tailor's, an overcoat in slate.
 */
const LUCKY_OPERATOR = newOperator(6448)
/** The card scenario's operator: the luck scenario's dice (the first check a plain success), with two skill increases to spend. */
const CARD_OPERATOR = newOperator(6448, 2)
/**
 * Six lines at the console that earn in six skills, none of them Piloting, each with the skill's name as the check's line
 * has it. The clock last: the scenario's first check was in Optics and cinema, and a skill rests a minute.
 */
const STILL_LINES = [['ping go', 'Swarm command'], ['noir print(2 + 3);', 'Computers'], ['act log verify', 'Cyber security'], ['look top 3', 'Architecture and commerce'], ['sloane say hello', 'Acoustics and voice'], ['time 12', 'Optics and cinema']]

/**
 * Sloane's card put away to her chip, as a visitor who wants the city does: Skip, then the card's Close. Her name card
 * opens when the veil is gone and its field holds the keyboard, so a scenario that presses keys does this first.
 */
async function toChip(p) {
  await p.eval(`[...document.querySelectorAll('aside[data-concierge] button')].find((b) => b.textContent.trim() === 'Skip')?.click()`)
  await p.frames(2)
  await p.eval(`document.querySelector('aside[data-concierge] button[aria-label="Close"]')?.click()`)
  return p.waitFor(`!document.querySelector('aside[data-concierge]') && !!document.querySelector('[data-concierge-pill]')`, 15_000).then(() => true, () => false)
}

/**
 * A page expression that starts recording, in window.__earnSeen, every different thing the element `sel` shows (the
 * text of its parts a sighted reader sees, joined by ' / ') with the box of the nearest `box` it stands in beside it
 * (left, top, width and height, rounded): a check's words stand for four seconds, and a page drawing a frame a second can be asked too late
 * to see them, so the page keeps what it showed.
 */
const earnWatch = (sel, box) => `(() => {
  const seen = window.__earnSeen = []
  const read = () => {
    const c = document.querySelector(${JSON.stringify(sel)})
    if (!c) return
    const holder = c.closest(${JSON.stringify(box)}), b = holder?.getBoundingClientRect()
    // Last: whether the quiet screen may rest the glass that shows the line (idleFade.ts: it carries data-fade) or it is held lit.
    const row = [...c.querySelectorAll('[aria-hidden]')].map((e) => e.textContent.trim()).filter(Boolean).join(' / ') + ' @ ' + (b ? [b.left, b.top, b.width, b.height].map(Math.round).join(',') : 'no box') + ' @ ' + (holder?.hasAttribute('data-fade') ? 'may rest' : 'held lit')
    if (seen[seen.length - 1] !== row) seen.push(row)
  }
  read()
  window.__earnWatch?.disconnect()
  window.__earnWatch = new MutationObserver(read)
  window.__earnWatch.observe(document.body, { subtree: true, childList: true, characterData: true })
})()`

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
  /** The id of the newest ping standing, 0 with none. Ids only grow (08_Swarm/ping.ts PingBoard), so a higher one is a new ping. */
  pingId: '(Math.max(0, ...(window.__SIM__.snapshot().output.pings ?? []).map((x) => x.id)))',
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
  // The new ping is known by its id, not by the count of pings standing: the family before placed one in this same
  // page, and when that one runs out of its lifetime as this one is placed the count stays where it was
  // (PingBoard.place drops what has run out before it adds). CI read "1 standing before, 1 after" for the pad on
  // 17 December 2026, the first run with a Progress item in the pad's menu: the two trips through that menu before
  // the ping are a step longer each, and the press came 94 s after the keys' ping, against 76 s and "1 standing
  // before, 2 after" on main the same night. The cloud container's Chrome then showed it outright, with this check
  // in place: "1 standing before, 1 after; the newest is ping 2, and was ping 1".
  const p0 = Number(await p.eval(CTL.pings)), id0 = Number(await p.eval(CTL.pingId))
  await d.ping.tap()
  const pinged = await until(`${CTL.pingId} > ${id0}`)
  say('ping', pinged, `${p0} standing before, ${await p.eval(CTL.pings)} after; the newest is ping ${await p.eval(CTL.pingId)}, and was ping ${id0}`)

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
 * second apart. Such a street measures about -30 on a desktop and -26 on a phone. The city nobody could hear
 * (2026-12-23: its state read "running" for as long as anyone looked, at about 54 dB under full level) fails by twelve.
 */
const SOUND_FLOOR_DB = -42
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
    // The air fades in and the leveller settles in the first two seconds.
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
 * echo canceller, and closing the card opens the microphone again.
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
      check(reads.same && reads.b.provider === 'auto' && reads.b.settled === false && reads.b.brain === null && /^Sloane has found no model yet: her next answer looks on this machine/.test(reads.b.where) && asked.length === 0,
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
        && /(?:Ready to plan|Thinking (?:on this device|with a model on this machine|off this machine)|(?:Getting|Keeping) her model, \d+%|The app checks her model, \d+%)/.test(machine) && brainRow !== null,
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
   * The operator's standing on screen and what the city pays for playing it (07_Execute_Actions/progress.ts
   * hudProgress, Hud.tsx ProgressChip and WalletLine, 02_Define_The_Rules/cityDeeds.ts), on NEW_OPERATOR's record: a
   * desktop first (the chip, the clock key's check, whose metres count toward the deeds paid by distance and whose do
   * not, the boarding), then a phone on its side and upright (the header's line, a check paid in its place, the HUD
   * hidden and shown). The deeds' own distances (250 m driven, 120 m walked) and the keeper's pace are node's to prove
   * (cityDeeds.test.ts): here a few metres show whose metres the engine counts. With them, the work that repeats
   * (02_Define_The_Rules/grind.ts): the job in hand on the chip, the metres the engine hands the keeper for the jobs
   * (the operator's own and no others), a job's count and bar moving for 30 m at the wheel, and on the phone the
   * header's line giving its place to the job's count while it moves.
   */
  async earn(chrome, origin) {
    const record = (p) => p.eval(`(() => { try { const w = JSON.parse(localStorage.getItem('civic-simulation:progress:v1')).words; return { level: w[14], xp: w[15], credits: w[16], checks: w[27], skills: w.slice(28, 36) } } catch { return null } })()`)
    const checksAre = (p, n, ms = 15_000) => p.waitFor(`(() => { try { return JSON.parse(localStorage.getItem('civic-simulation:progress:v1')).words[27] === ${n} } catch { return false } })()`, ms).then(() => true, () => false)
    /** The meters of the deeds paid by distance (engine.deedMeters: the drive's, the walk's) beside the metres the engine says were driven and walked. */
    const meters = (p) => p.eval(`(() => { const e = window.__SIM__.engine, x = window.__SIM__.snapshot().experience; return { drive: e.deedMeters[0], walk: e.deedMeters[1], driven: x.distanceDriven, walked: x.distanceWalked } })()`)
    const seen = (p) => p.eval('window.__earnSeen ?? []')
    const m2 = (n) => Number(n).toFixed(2)
    /** The chip's job line: its words, the run beside it, the bar's width in percent, and whether it shows a job just done. */
    const jobLine = (p) => p.eval(`(() => { const j = document.querySelector('[data-hint="progress"] [data-hud="job"]'); return j && { line: j.querySelector('[data-job="line"]')?.textContent ?? '', run: j.querySelector('[data-job="run"]')?.textContent ?? '',
      bar: parseFloat(j.querySelector('[data-wallet="job"] > span')?.style.width ?? ''), done: j.hasAttribute('data-work') } })()`)
    /** The record's three jobs' counts (words 46 to 48), the jobs done (49) and the run (51). */
    const work = (p) => p.eval(`(() => { try { const w = JSON.parse(localStorage.getItem('civic-simulation:progress:v1')).words; return { at: w.slice(46, 49), done: w[49], run: w[51] } } catch { return null } })()`)
    /** Counts the metres the engine hands the host for the jobs (engine.onTravel), by deed, and passes them on. */
    const TRAVEL_SPY = `(() => { const e = window.__SIM__.engine, to = e.onTravel; window.__travel = [0, 0]; e.onTravel = (d, m) => { window.__travel[d] += m; to?.(d, m) }; return typeof to === 'function' })()`
    const travelled = (p) => p.eval('window.__travel.slice()')

    // A desktop: the chip, the clock key, and whose metres count.
    const p = await open(chrome)
    try {
      await p.b.send('Page.addScriptToEvaluateOnNewDocument', { source: NEW_OPERATOR })
      await p.goto(`${origin}/?${LIGHT}`)
      await p.booted()
      await toChip(p)
      const chip = await p.waitFor(`(() => { const c = document.querySelector('[data-hint="progress"]'); return c && { text: c.querySelector('.truncate')?.textContent ?? '', label: c.querySelector('.sr-only')?.textContent ?? '', wallet: !!document.querySelector('[data-hint="wallet"]') } })()`, 15_000).catch(() => null)
      check(chip?.text === 'Level 1 · 0 of 1,000 XP · 150 credits · hero 1 · ◆◆◆ ↺' && chip.wallet === false && /^Level 1, 0 of 1,000 experience points, 150 credits, 1 hero point, /.test(chip.label),
        `earn: on a desktop the HUD's chip shows the new operator's standing, and the header holds no line of it`, JSON.stringify(chip))
      const j0 = await jobLine(p)
      check(j0?.line === 'Walk: 0 of 300 m' && j0.run === '' && j0.bar === 0 && !j0.done && / Job: Walk 300 m, 0 of 300 metres done\. Open your progress$/.test(chip?.label ?? ''),
        `earn: under the standing the chip shows the first job with its count and an empty bar, and a screen reader hears it in words`, JSON.stringify({ ...j0, label: chip?.label }))
      const spied = await p.eval(TRAVEL_SPY)

      await p.eval(earnWatch('[data-hint="progress"]', '[data-hint="progress"]'))
      await p.tap('BracketRight', ']', 221)
      const clocked = await checksAre(p, 1)
      const r1 = await record(p)
      check(clocked && r1?.skills[6] === 1 && r1.xp === 40 && r1.credits === 300, `earn: the clock key earns an Optics check, a success that pays 40 XP and 150 credits`, JSON.stringify(r1))
      const said = await p.waitFor(`(window.__earnSeen ?? []).some((r) => r.includes('Success in Optics and cinema · +40 XP, +150 credits'))`, 10_000).then(() => true, () => false)
      check(said, `earn: the chip says what the check was and what it paid`, (await seen(p)).join(' | ').slice(0, 400))
      const j1 = await jobLine(p), k1 = await work(p)
      check(j1?.line === 'Checks that pay: 1 of 3' && Math.abs(j1.bar - 33.3) < 0.05 && k1?.at[2] === 1 && k1.run === 1 && j1.run === '',
        `earn: that paying check moves the job that counts them, which is now the job in hand on the chip, a third of its bar; one check alone is not yet a run`, JSON.stringify({ ...j1, ...k1 }))

      // On foot by the W key: the metres count. The start looks along a street; a wall in the way is turned from.
      const w0 = await meters(p)
      const start = await p.eval('(() => { const a = window.__SIM__.engine.sim.state.avatar; return { x: a.x, z: a.z } })()')
      await p.key('keyDown', 'KeyW', 'w', 87)
      let walkedOn = false
      for (let turn = 0; turn < 4 && !walkedOn; turn++) {
        walkedOn = await p.waitFor(`window.__SIM__.snapshot().experience.distanceWalked > ${w0.walked + 3}`, 30_000).then(() => true, () => false)
        if (!walkedOn) await p.eval('window.__SIM__.engine.input.yaw += Math.PI / 2')
      }
      await p.key('keyUp', 'KeyW', 'w', 87)
      await p.waitFor(`(() => { const e = window.__SIM__.engine; return e.foot.x === 0 && e.foot.z === 0 })()`, 10_000).catch(() => {})
      await p.frames(4)
      const w1 = await meters(p)
      check(walkedOn && w1.walk - w0.walk > 2 && Math.abs((w1.walk - w0.walk) - (w1.walked - w0.walked)) < 0.75,
        `earn: metres walked on the W key count toward the walk deed`, `walked ${m2(w1.walked - w0.walked)} m, counted ${m2(w1.walk - w0.walk)} m`)
      const t1 = await travelled(p)
      check(spied && Math.abs(t1[1] - (w1.walk - w0.walk)) < 0.05 && t1[0] === 0, `earn: and the same metres are handed to the keeper for the jobs that count walking`, `handed ${m2(t1[1])} m walked, ${m2(t1[0])} m driven`)

      // A teleport back to where the walk began is not a walk at all.
      const here = await p.eval('(() => { const a = window.__SIM__.engine.sim.state.avatar; return { x: a.x, z: a.z } })()')
      await p.eval(`window.__SIM__.teleport(${start.x}, ${start.z})`)
      const jumped = await p.waitFor(`(() => { const a = window.__SIM__.engine.sim.state.avatar; return Math.hypot(a.x - ${start.x}, a.z - ${start.z}) < 0.6 })()`, 15_000).then(() => true, () => false)
      await p.frames(4)
      const w2 = await meters(p)
      check(jumped && w2.walked - w1.walked < 0.6 && w2.walk - w1.walk < 0.05, `earn: a teleport counts for nothing`, `moved ${m2(Math.hypot(here.x - start.x, here.z - start.z))} m, walked ${m2(w2.walked - w1.walked)} m, counted ${m2(w2.walk - w1.walk)} m`)

      // The same ground again by a script's walk (the harness's and the operator tier's simControls): the avatar walks,
      // and the deed's meter stands still. A request holds ten seconds at most, so it is asked again until the metres show.
      const far = Math.hypot(here.x - start.x, here.z - start.z) || 1
      const vx = (here.x - start.x) / far * 2, vz = (here.z - start.z) / far * 2
      let scripted = false
      for (let i = 0; i < 12 && !scripted; i++) {
        await p.eval(`window.__SIM__.engine.simControls().avatar.walk(${vx}, ${vz}, 10000)`)
        scripted = await p.waitFor(`window.__SIM__.snapshot().experience.distanceWalked > ${w2.walked + 2}`, 9_000).then(() => true, () => false)
      }
      await p.eval('window.__SIM__.engine.simControls().avatar.walk(0, 0, 0)')
      await p.frames(4)
      const w3 = await meters(p)
      check(scripted && w3.walk - w2.walk < 0.05, `earn: a walk a script made counts for nothing`, `walked ${m2(w3.walked - w2.walked)} m, counted ${m2(w3.walk - w2.walk)} m`)
      const t3 = await travelled(p)
      check(Math.abs(t3[1] - t1[1]) < 0.05 && t3[0] === 0, `earn: nor do the teleport and the script's walk hand the jobs a metre`, `handed ${m2(t3[1] - t1[1])} m more`)

      // The nearest car, parked: the door key earns Piloting.
      const car = await p.eval(nearestCarParked(0))
      let near = false
      if (car >= 0) {
        await p.waitFor(`Math.abs(window.__SIM__.engine.sim.state.poses[${car} * 28 + 8]) < 0.2`, 60_000).catch(() => {})
        for (const [ox, oz] of SIDES) {
          await p.eval(`(() => { const P = window.__SIM__.engine.sim.state.poses; window.__SIM__.teleport(P[${car} * 28] + ${ox}, P[${car} * 28 + 2] + ${oz}) })()`)
          if (await p.waitFor('window.__SIM__.snapshot().input.nearVehicle', 15_000).then(() => true, () => false)) { near = true; break }
        }
      }
      if (near) await p.tap('KeyE', 'e', 69)
      const inCar = near && await p.waitFor(`window.__SIM__.snapshot().input.mode === 'vehicle'`, 20_000).then(() => true, () => false)
      const boarded = inCar && await checksAre(p, 2)
      const r2 = await record(p)
      check(boarded && r2?.skills[1] === 1, `earn: boarding a parked car with the door key earns a Piloting check`, near ? JSON.stringify(r2) : `no car in reach (nearest ${car})`)

      // At the wheel: metres under the throttle count, and the roll after it is let go does not.
      if (inCar) {
        const d0 = await meters(p)
        await p.key('keyDown', 'KeyW', 'w', 87)
        const drove = await p.waitFor(`window.__SIM__.snapshot().experience.distanceDriven > ${d0.driven + 3}`, 60_000).then(() => true, () => false)
        const d1 = await meters(p)
        await p.key('keyUp', 'KeyW', 'w', 87)
        check(drove && d1.drive - d0.drive > 2 && d1.drive - d0.drive <= d1.driven - d0.driven + 0.05,
          `earn: metres driven with the throttle held count toward the drive deed`, `drove ${m2(d1.driven - d0.driven)} m, counted ${m2(d1.drive - d0.drive)} m`)
        await p.waitFor('window.__SIM__.engine.drive.fwd === 0', 10_000).catch(() => {})
        await p.frames(4)
        const d2 = await meters(p)
        await p.waitFor(`Math.abs(window.__SIM__.engine.sim.state.poses[window.__SIM__.engine.sim.state.driving * 28 + 8]) < 0.1`, 20_000).catch(() => {})
        const d3 = await meters(p)
        check(d3.drive - d2.drive < 0.05, `earn: a car rolling with no pedal pressed counts for nothing`, `rolled ${m2(d3.driven - d2.driven)} m, counted ${m2(d3.drive - d2.drive)} m`)
        const t4 = await travelled(p)
        check(Math.abs(t4[0] - (d3.drive - d0.drive)) < 0.05, `earn: the jobs are handed the metres under the throttle and none of the roll`, `handed ${m2(t4[0])} m driven, the deed counted ${m2(d3.drive - d0.drive)} m`)

        // Thirty metres at the wheel: the job that counts driving moves in whole stretches, on the chip and in the record.
        await p.key('keyDown', 'KeyW', 'w', 87)
        const far = await p.waitFor(`window.__travel[0] >= 30`, 180_000).then(() => true, () => false)
        const moving = far && await p.waitFor(`/^Drive: \\d+ of 1,000 m$/.test(document.querySelector('[data-hint="progress"] [data-job="line"]')?.textContent ?? '')`, 10_000).then(() => true, () => false)
        await p.key('keyUp', 'KeyW', 'w', 87)
        await p.waitFor('window.__SIM__.engine.drive.fwd === 0', 10_000).catch(() => {})
        await p.frames(6)
        const t5 = await travelled(p), j5 = await jobLine(p), k5 = await work(p)
        const count = Number(/^Drive: (\d+) of 1,000 m$/.exec(j5?.line ?? '')?.[1] ?? NaN)
        check(far && moving && count >= 25 && count <= Math.floor(t5[0]) && count === k5?.at[1] && Math.abs(j5.bar - count / 10) < 0.06,
          `earn: after 30 m with the throttle held the chip's job line is the drive's, its count in whole metres as the record holds it, and its bar that share`, `handed ${m2(t5[0])} m; ${JSON.stringify({ ...j5, ...k5 })}`)
        check(j5?.run === 'Run 2' && k5?.run === 2, `earn: two paying checks in a row are a run, said beside the job`, JSON.stringify({ run: j5?.run, record: k5?.run }))
        await p.waitFor(`Math.abs(window.__SIM__.engine.sim.state.poses[window.__SIM__.engine.sim.state.driving * 28 + 8]) < 0.1`, 30_000).catch(() => {})
      } else {
        check(false, `earn: metres driven with the throttle held count toward the drive deed`, 'never at the wheel')
        check(false, `earn: a car rolling with no pedal pressed counts for nothing`, 'never at the wheel')
        check(false, `earn: after 30 m with the throttle held the chip's job line is the drive's`, 'never at the wheel')
      }
      await p.shot('earn-desktop')
      // The chip shares the screen's left edge with Sloane's chip and the minimap under hers. Where the text is so large
      // that the job's line would take the chip under them, that line folds away (Hud.tsx workFold), and with a little
      // more room it is back, clear of her chip. The size is the variable the settings write (access.ts applyAccess), put
      // back after; only the layout is read, in a window 540 px tall: 450 px of the HUD's own at 1.2, where the line
      // would lie over her chip, and 491 at 1.1 (900 and 982 px of window at 200 % text).
      const column = (zoom) => p.eval(`(() => { const root = document.documentElement, was = root.style.getPropertyValue('--ui-zoom')
        root.style.setProperty('--ui-zoom', '${zoom}')
        const box = (q) => document.querySelector(q)?.getBoundingClientRect(), c = box('[data-hint="progress"]'), d = box('canvas[width="208"][height="208"]')
        const s = box('[data-concierge-pill]'), j = box('[data-hint="progress"] [data-hud="job"]')
        root.style.setProperty('--ui-zoom', was)
        return c && d && s && j ? { sloane: Math.round(s.top - c.bottom), disc: Math.round(d.top - c.bottom), job: Math.round(j.height) } : null })()`)
      const plain = await column(1), low = await column(1.2), roomy = await column(1.1)
      check([plain, roomy].every((at) => at?.job > 15 && at.sloane > 0 && at.disc > 0) && low?.job === 0 && low.sloane > 0 && low.disc > 0,
        `earn: where large text would take the chip under Sloane's and the minimap its job line folds away and both stand clear, and with a little more room the line is back`, JSON.stringify({ plain, low, roomy }))
      // The console's list of the same board.
      const opened = await p.openConsole()
      const listed = opened ? await p.command('progress jobs', /progress swap <1-3>/) : null
      check(/^jobs: 0 jobs done so far$/m.test(listed ?? '') && /^ {2}1 {2}Walk 300 m\s+\d+ of 300 m\s+pays 150 credits and 40 XP \(short\)$/m.test(listed ?? '') && /^ {2}2 {2}Drive 1,000 m\s+\d+ of 1,000 m\s+pays 150 credits and 40 XP \(short\)$/m.test(listed ?? '') &&
        /^ {2}3 {2}Make 3 checks that pay\s+2 of 3\s+pays 150 credits and 40 XP \(short\)$/m.test(listed ?? '') && /^ {2}run of 2: the next check that pays gets 10% more credits\. Each check that pays in a row adds 5% to the next one's credits, up to 50%\. A miss halves the run\.$/m.test(listed ?? ''),
        `earn: the console's progress jobs lists the three jobs with their counts and pay, and the run`, (listed ?? 'the console never said so').slice(0, 600))
      const errs = (await p.snap()).errors
      check(errs.length === 0, 'earn: the engine recorded no error', errs.join(' | ').slice(0, 300))
      p.health('earn')
    } finally { await p.b.close() }

    // A phone on its side, then upright: the standing is a line of the header panel.
    const q = await open(chrome, { mobile: true })
    const boxOf = (find) => `(() => { const e = ${find}; if (!e) return null; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 ? [r.left, r.top, r.right, r.bottom] : null })()`
    const box = (sel) => boxOf(`document.querySelector(${JSON.stringify(sel)})`)
    /** The header panel is the HUD panel the line stands in (toasts and the signals panel are panels too). */
    const header = boxOf(`document.querySelector('[data-hint="wallet"]')?.closest('[data-hud="panel"]')`)
    const wallet = () => q.eval(`(() => { const c = document.querySelector('[data-hint="wallet"]'); if (!c) return null
      return { text: c.querySelector('.truncate')?.textContent ?? '', cue: c.getAttribute('data-cue'), bar: c.querySelector('[data-wallet="xp"] > div')?.style.width ?? '', label: c.querySelector('.sr-only')?.textContent ?? '',
        inPanel: !!c.closest('[data-hud="panel"]'), chip: !!document.querySelector('[data-hint="progress"]') } })()`)
    const apart = (a, b) => !!a && !!b && (a[2] <= b[0] || b[2] <= a[0] || a[3] <= b[1] || b[3] <= a[1])
    const within = (a, b) => !!a && !!b && a[0] >= b[0] - 0.5 && a[1] >= b[1] - 0.5 && a[2] <= b[2] + 0.5 && a[3] <= b[3] + 0.5
    const tapOn = async (at, id) => { await q.touch('touchStart', [[at[0], at[1], id]]); await q.touch('touchEnd', []) }
    /** The Menu's sheet opened and the item starting with `label` tapped; a sheet left open is closed by a tap beside it. */
    const menu = async (label) => {
      const ok = await menuTap(q, label)
      await q.frames(2)
      if (await q.eval(`!!document.querySelector('[role="menu"][aria-label="Menu"]')`)) await tapOn([6, 6], 43)
      await q.waitFor(`!document.querySelector('[role="menu"][aria-label="Menu"]')`, 5_000).catch(() => {})
      return ok
    }
    try {
      await q.b.send('Page.addScriptToEvaluateOnNewDocument', { source: NEW_OPERATOR })
      await q.goto(`${origin}/?${LIGHT}`)
      await q.booted()
      const chipped = await toChip(q)
      const side = await q.waitFor(`!!document.querySelector('[data-hint="wallet"]')`, 15_000).then(() => wallet(), () => null)
      const sideBoxes = { wallet: await q.eval(box('[data-hint="wallet"]')), header: await q.eval(header) }
      check(side?.text === 'Level 1 · 150 credits' && side.cue === null && parseFloat(side.bar) === 0 && side.inPanel && side.chip === false && within(sideBoxes.wallet, sideBoxes.header) && /^Level 1, 0 of 1,000 experience points, 150 credits, /.test(side.label),
        `earn: on a phone held on its side the header panel holds the standing as a line (the level and the credits, the XP as a bar), and there is no chip`, JSON.stringify({ ...side, ...sideBoxes }))

      await q.eval(earnWatch('[data-hint="wallet"]', '[data-hud="panel"]'))
      const tapped = await menu('Clock +1 h')
      const paid = tapped && await checksAre(q, 1)
      const r1 = await record(q)
      check(paid && r1?.skills[6] === 1 && r1.credits === 300, `earn: on the phone the Menu's Clock +1 h earns the same Optics check`, JSON.stringify(r1))
      const settled = await q.waitFor(`(() => { const c = document.querySelector('[data-hint="wallet"]'); return c?.getAttribute('data-cue') === null && c.querySelector('.truncate')?.textContent === 'Level 1 · 300 credits' })()`, 20_000).then(() => true, () => false)
      const rows = await seen(q)
      const places = new Set(rows.map((r) => r.split(' @ ')[1]))
      const paidRows = rows.filter((r) => r.startsWith('+40 XP, +150 credits @ '))
      check(paidRows.length > 0 && paidRows.every((r) => r.endsWith(' @ held lit')) && rows[0]?.endsWith(' @ may rest') && rows.at(-1)?.endsWith(' @ may rest'),
        `earn: for a few seconds the line says what the check paid, and the header that shows it is held out of the quiet screen's rest for as long`, rows.join(' | ').slice(0, 500))
      check(settled && parseFloat((await wallet())?.bar) === 4, `earn: then the line shows the new standing, and the bar the XP`, JSON.stringify(await wallet()))
      check(rows.length >= 2 && places.size === 1 && !places.has('no box'), `earn: the header panel's box is the same through all of it, so a check moves nothing on the screen`, [...places].join(' | '))
      await q.shot('earn-phone-side')

      // The work that repeats, in the same box: the bar's row holds the job's bar beside the XP's, and while a job's
      // count moves the line shows it. Twenty-five metres are handed to the page's own handler here, as the engine hands
      // them for a walk on the stick (the desktop part above shows whose metres the engine hands over).
      const lineIs = () => q.eval(`(() => { const c = document.querySelector('[data-hint="wallet"]'); return c && { line: c.getAttribute('data-line'), text: c.querySelector('.truncate')?.textContent ?? '',
        job: parseFloat(c.querySelector('[data-wallet="job"] > div')?.style.width ?? ''), label: c.querySelector('.sr-only')?.textContent ?? '' } })()`)
      const l0 = await lineIs()
      check(l0?.line === 'standing' && Math.abs(l0.job - 33.3) < 0.05 && / Job: Make 3 checks that pay, 1 of 3 done$/.test(l0.label),
        `earn: on the phone the job in hand has a bar beside the XP's, and a screen reader hears the job after the standing`, JSON.stringify(l0))
      await q.eval(`(() => { const e = window.__SIM__.engine; for (let i = 0; i < 5; i++) e.onTravel(1, 5) })()`)
      const ticking = await q.waitFor(`(() => { const c = document.querySelector('[data-hint="wallet"]'); return c?.getAttribute('data-line') === 'job' && c.querySelector('.truncate')?.textContent === 'Walk: 25 of 300 m' })()`, 10_000).then(() => true, () => false)
      const l1 = await lineIs()
      await q.shot('earn-phone-job')
      const rested = await q.waitFor(`(() => { const c = document.querySelector('[data-hint="wallet"]'); return c?.getAttribute('data-line') === 'standing' && c.querySelector('.truncate')?.textContent === 'Level 1 · 300 credits' })()`, 20_000).then(() => true, () => false)
      const l2 = await lineIs()
      const places2 = new Set((await seen(q)).map((r) => r.split(' @ ')[1]))
      check(ticking && l1?.job === 8.3 && rested && l2?.job === 8.3 && places2.size === 1,
        `earn: while a job's count moves the header's line shows it ('Walk: 25 of 300 m', a twelfth of its bar), then the standing again, and the header's box never changes`, JSON.stringify({ l1, l2, places: [...places2] }))

      // Held upright: the same line, and the header it made taller stays clear of the minimap and of Sloane's chip.
      await q.b.send('Emulation.setDeviceMetricsOverride', { width: IPHONE.height, height: IPHONE.width, deviceScaleFactor: 1, mobile: true, screenOrientation: { type: 'portraitPrimary', angle: 0 } })
      await q.waitFor(`innerWidth === ${IPHONE.height} && innerHeight === ${IPHONE.width}`, 15_000).catch(() => {})
      await q.frames(6)
      const up = await wallet()
      const upBoxes = { wallet: await q.eval(box('[data-hint="wallet"]')), header: await q.eval(header), minimap: await q.eval(box('[data-hud="minimap"]')), sloane: await q.eval(box('[data-concierge-pill]')) }
      check(up?.text === 'Level 1 · 300 credits' && up.inPanel && up.chip === false && within(upBoxes.wallet, upBoxes.header) && apart(upBoxes.header, upBoxes.minimap) && chipped && apart(upBoxes.header, upBoxes.sloane),
        `earn: held upright the line is still in the header, which stays clear of the minimap and of Sloane's chip`, JSON.stringify({ text: up?.text, ...upBoxes }))
      await q.shot('earn-phone-upright')

      // Game feedback: it goes with the rest of the HUD, and comes back with it.
      const hid = await menu('Hide HUD')
      const gone = hid && await q.waitFor(`!document.querySelector('[data-hint="wallet"]')`, 10_000).then(() => true, () => false)
      const shown = gone && await menu('Show HUD')
      const back = shown && await q.waitFor(`document.querySelector('[data-hint="wallet"] .truncate')?.textContent === 'Level 1 · 300 credits'`, 10_000).then(() => true, () => false)
      check(gone && back, `earn: the Menu's Hide HUD takes the line away with the rest, and Show HUD brings it back`, `hidden ${gone}, back ${back}`)
      const errs = (await q.snap()).errors
      check(errs.length === 0, 'earn: phone: the engine recorded no error', errs.join(' | ').slice(0, 300))
      q.health('earn phone')
    } finally { await q.b.close() }
  },

  /**
   * A paying check's surprises (02_Define_The_Rules/progression.ts bonusOf and find, 07_Execute_Actions/finds.ts,
   * progress.ts surpriseToast, Hud.tsx), on LUCKY_OPERATOR's record: a plain success, a bonus and a find, each read
   * from the record, the console, the chip and the toast; then the bonus on a phone's header line. The odds and the
   * rule are node's to prove (progression.test.ts); here the page shows what the rule decided. The three paying checks
   * in a row are also a run and finish the first board's job of three (grind.ts): the run's share of each payout, the
   * job's pay, its toast and its line on the chip are read here too.
   */
  async luck(chrome, origin) {
    const KEY = 'civic-simulation:progress:v1'
    // Credits (16), the count to a sure bonus (22), bonuses (41) and finds (42); the tailor's overcoat in slate is
    // catalogue line 4, whose bit is look 512 + 4: word 64 + 16, bit 4.
    // The work that repeats: the jobs done (49) and the run (51).
    const record = (p) => p.eval(`(() => { try { const w = JSON.parse(localStorage.getItem('${KEY}')).words; return { xp: w[15], credits: w[16], dry: w[22], checks: w[27], bonuses: w[41], finds: w[42], coat: (w[80] >>> 4) & 1, skills: w.slice(28, 36), jobsDone: w[49], run: w[51] } } catch { return null } })()`)
    const checksAre = (p, n, ms = 15_000) => p.waitFor(`(() => { try { return JSON.parse(localStorage.getItem('${KEY}')).words[27] === ${n} } catch { return false } })()`, ms).then(() => true, () => false)
    const seen = (p) => p.eval('window.__earnSeen ?? []')
    /** Beside the nearest car, parked, with its door in reach; false when no car could be reached. */
    const besideCar = async (p) => {
      const car = await p.eval(nearestCarParked(0))
      if (car < 0) return false
      await p.waitFor(`Math.abs(window.__SIM__.engine.sim.state.poses[${car} * 28 + 8]) < 0.2`, 60_000).catch(() => {})
      for (const [ox, oz] of SIDES) {
        await p.eval(`(() => { const P = window.__SIM__.engine.sim.state.poses; window.__SIM__.teleport(P[${car} * 28] + ${ox}, P[${car} * 28 + 2] + ${oz}) })()`)
        if (await p.waitFor('window.__SIM__.snapshot().input.nearVehicle', 15_000).then(() => true, () => false)) return true
      }
      return false
    }

    const p = await open(chrome)
    try {
      await p.b.send('Page.addScriptToEvaluateOnNewDocument', { source: LUCKY_OPERATOR })
      await p.goto(`${origin}/?${LIGHT}`)
      await p.booted()
      await toChip(p)
      await p.waitFor(`!!document.querySelector('[data-hint="progress"]')`, 15_000).catch(() => {})
      await p.eval(earnWatch('[data-hint="progress"]', '[data-hint="progress"]'))

      // The first check: a plain success.
      await p.tap('BracketRight', ']', 221)
      const first = await checksAre(p, 1)
      const r1 = await record(p)
      check(first && r1?.credits === 300 && r1.xp === 40 && r1.dry === 1 && r1.bonuses === 0 && r1.finds === 0,
        `luck: the clock key's check is a plain success: 150 credits, and one paying check counted toward the sure bonus`, JSON.stringify(r1))

      // The second: the boarding, with a bonus. 187 credits at two skills this cycle, doubled; the XP as it was.
      const near = await besideCar(p)
      if (near) await p.tap('KeyE', 'e', 69)
      const second = near && await checksAre(p, 2)
      const r2 = await record(p)
      check(second && r2?.skills[1] === 1 && r2.credits === 300 + 374 + 18 && r2.xp === 90 && r2.dry === 0 && r2.bonuses === 1 && r2.run === 2,
        `luck: the boarding's check has a bonus: its 187 credits are doubled, its 50 XP is not, and the record counts the bonus and starts the count again; made on a run of 1, it gets 5% more credits, 18`, near ? JSON.stringify(r2) : 'no car in reach')
      const named = await p.waitFor(`(() => { const c = document.querySelector('[data-hint="progress"] [data-bonus]'); return c && { bonus: c.getAttribute('data-bonus'), text: c.textContent, amber: c.className.includes('text-noir-amber'), label: document.querySelector('[data-hint="progress"] .sr-only')?.textContent ?? '' } })()`, 10_000).catch(() => null)
      const rows = await seen(p)
      check(rows.some((r) => r.includes('Success in Piloting · Bonus ×2 · +50 XP, +374 credits, +18 for a run of 1 / Checks that pay: 2 of 3')), `luck: the chip names the bonus, what the check paid with it and what the run added, over the job it moved`, rows.join(' | ').slice(0, 500))
      check(!named || (named.bonus === '×2' && named.amber && / Success in Piloting, bonus, 2 times the payout: 50 experience points, 374 credits, 18 credits more for a run of 1\. Job: Make 3 checks that pay, 2 of 3 done\. Run of 2: 10 percent more credits on the next check that pays\. Open your progress$/.test(named.label)),
        `luck: while it is fresh the chip's line is amber and a screen reader hears the bonus in words`, named ? JSON.stringify(named) : 'the four seconds had passed when the page was asked (the line above saw it)')
      await p.shot('luck-bonus')

      // The third: `ping go` at the console, a success in Swarm command that finds a line of the tailor's.
      const opened = await p.openConsole()
      const out = opened ? await p.command('ping go', /found: /, 30_000) : null
      const third = await checksAre(p, 3)
      const r3 = await record(p)
      check(/Swarm command: .* success · \+60 XP, \+225 credits/.test(out ?? '') && /found: Overcoat in slate \(Verrin & Vale Tailors, 500 credits there\)\. It is yours, with nothing to pay \(1 in 16 for a paying check\)/.test(out ?? ''),
        `luck: the console says what the check found, who sells it and for how much, that it is the operator's, and the odds`, (out ?? 'the console never said so').slice(0, 400))
      check(third && r3?.coat === 1 && r3.finds === 1 && r3.credits === 300 + 374 + 18 + 225 + 22 + 150 && r3.dry === 1,
        `luck: the record holds the overcoat's bit and counts the find; the credits are the three checks' pay, the run's shares (18 and 22) and the job's 150, and nothing was debited`, JSON.stringify(r3))
      check(/^ {2}run of 2: 10% more credits on this payout, \+22$/m.test(out ?? '') && /^ {2}job done: Make 3 checks that pay · \+150 credits, \+40 XP$/m.test(out ?? '') && r3?.jobsDone === 1 && r3.run === 3 && r3.xp === 90 + 60 + 40,
        `luck: the third paying check in a row gets the run's 10%, and it finishes the job of three: the console says both, and the record counts the job and its 40 XP`, (out ?? '').split('\n').filter((l) => /run of|job done/.test(l)).join(' | ') + ' ' + JSON.stringify(r3))
      const doneToast = await p.waitFor(`(() => { const t = [...document.querySelectorAll('[data-hud="panel"]')].find((e) => e.firstElementChild?.textContent === 'Job done: Make 3 checks that pay'); return t && t.lastElementChild.textContent })()`, 15_000).catch(() => null)
      check(doneToast === 'It paid 150 credits and 40 XP. Another job has taken its place.', `luck: a toast says the job is done and what it paid, beside the find's`, String(doneToast))
      const toast = await p.waitFor(`(() => { const t = [...document.querySelectorAll('[data-hud="panel"]')].find((e) => e.firstElementChild?.textContent === 'Found: Overcoat in slate'); return t && t.lastElementChild.textContent })()`, 15_000).catch(() => null)
      check(toast === 'Verrin & Vale Tailors asks 500 credits for it. It is yours, with nothing to pay.', `luck: a toast says what was found, from whom and that nothing was paid`, String(toast))
      const rows3 = await seen(p)
      check(rows3.some((r) => r.includes('Success in Swarm command · +60 XP, +225 credits, +22 for a run of 2 / Found: Overcoat in slate / Job done: Make 3 checks that pay · +150 credits, +40 XP')),
        `luck: the chip names the find under what the check paid, and the job done in the job's own line`, rows3.slice(-4).join(' | ').slice(0, 700))
      await p.shot('luck-find')
      const status = opened ? await p.command('progress', /surprises: /) : null
      check(/surprises: a bonus is certain within 11 checks that pay at their first roll · 1 bonus and 1 find so far/.test(status ?? ''), 'luck: progress counts the bonus and the find, and says when a bonus is certain', (status ?? '').split('\n').filter((l) => /surprises/.test(l)).join(' '))
      const table = opened ? await p.command('progress table', /surprises, on a check that pays/) : null
      check(/Bonus x2 on the payout 1 in 8, Windfall x5 1 in 64, and a bonus for certain after 11 such checks without one/.test(table ?? '') && /a find 1 in 16/.test(table ?? '') && /drawn at random after your first three: .* half are short, a third standard, a sixth long/.test(table ?? ''),
        'luck: progress table prints every odd, the surprises\' and the next job\'s size', (table ?? '').split('\n').filter((l) => /surprises|jobs: 3 at a time/.test(l)).join(' ').slice(0, 900))
      // The shop's own answer: the tailor's card would show the overcoat as owned.
      const owned = await p.eval('window.__SIM__.shopkeeper.owns(4)')
      check(owned === true, `luck: the shopkeeper sees the overcoat as owned, as the tailor's card will show it`, String(owned))
      p.saveTranscript('luck')
      const errs = (await p.snap()).errors
      check(errs.length === 0, 'luck: the engine recorded no error', errs.join(' | ').slice(0, 300))
      p.health('luck')
    } finally { await p.b.close() }

    // A phone: the bonus's multiple leads the header's line.
    const q = await open(chrome, { mobile: true })
    try {
      await q.b.send('Page.addScriptToEvaluateOnNewDocument', { source: LUCKY_OPERATOR })
      await q.goto(`${origin}/?${LIGHT}`)
      await q.booted()
      await toChip(q)
      await q.waitFor(`!!document.querySelector('[data-hint="wallet"]')`, 15_000).catch(() => {})
      await q.eval(earnWatch('[data-hint="wallet"]', '[data-hud="panel"]'))
      const tapped = await menuTap(q, 'Clock +1 h')
      await q.frames(2)
      if (await q.eval(`!!document.querySelector('[role="menu"][aria-label="Menu"]')`)) await tapAt(q, [6, 6], 43)
      const first = tapped && await checksAre(q, 1)
      const near = first && await besideCar(q)
      const enter = near ? await q.waitFor(`(() => { const b = [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Enter car' && b.getBoundingClientRect().width > 0); if (!b) return null; const r = b.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] })()`, 15_000).catch(() => null) : null
      if (enter) await tapAt(q, enter, 44)
      const second = !!enter && await checksAre(q, 2, 20_000)
      const r2 = await record(q)
      check(second && r2?.credits === 300 + 374 + 18 && r2.bonuses === 1, `luck: on the phone the Menu's clock and the Enter car button earn the same two checks, the second with its bonus and the run's share`, enter ? JSON.stringify(r2) : `first ${first}, near ${near}, no Enter car button`)
      await q.waitFor(`(window.__earnSeen ?? []).some((r) => r.startsWith('×2 +50 XP, +374 credits'))`, 10_000).catch(() => {})
      const rows = await seen(q)
      check(rows.some((r) => r.startsWith('×2 +50 XP, +374 credits, +18 for a run of 1 @ ')), `luck: the header's line leads with the bonus's multiple`, rows.join(' | ').slice(0, 400))
      const fresh = await q.eval(`(() => { const c = document.querySelector('[data-hint="wallet"]'); return c && { bonus: c.getAttribute('data-bonus'), amber: c.querySelector('.truncate').className.includes('text-noir-amber'), text: c.querySelector('.truncate').textContent } })()`)
      check(fresh?.bonus !== '×2' || fresh.amber, `luck: while the bonus is fresh the line is amber`, JSON.stringify(fresh))
      await q.shot('luck-phone')
      const errs = (await q.snap()).errors
      check(errs.length === 0, 'luck: phone: the engine recorded no error', errs.join(' | ').slice(0, 300))
      q.health('luck phone')
    } finally { await q.b.close() }
  },

  /**
   * The progress card (src/07_Execute_Actions/ProgressCard.tsx), which needs no console, with an operator who has two
   * skill increases to spend (CARD_OPERATOR). On a desktop: a click on the HUD's chip opens it with the standing, the
   * eight skills, the last check, the surprises and what pays; the city's keys are held under it and Esc gives them
   * back; from a pad, the menu's Progress item opens it, a stick scrolls it and moves nobody, the d-pad reaches a
   * Train button and the south button presses it without boarding the car in reach, the focus moves on to the next
   * skill's Train (never to a button that does something else), a second press trains that one and leaves the focus
   * on the card, and the east button closes it and hands the pad back; Reroll spends the hero point; what another tab
   * of the city saves is on the card as it is saved, with this tab's next change made on it; and after six checks
   * that move none of the three jobs the console and a toast say that one can be swapped. As a phone: a tap on the
   * header at rest (the quiet screen) wakes it and opens nothing, a tap on the lit header opens the card whole on the
   * screen on its side and upright, a tap trains a skill and gives the focus back to the card, Done closes it and the
   * Menu's Progress item opens it again.
   */
  async card(chrome, origin) {
    const KEY = 'civic-simulation:progress:v1'
    // XP (15), credits (16), hero points (17), skill increases (23), checks (27), the eight skills' ranks (6 to 13).
    const record = (p) => p.eval(`(() => { try { const w = JSON.parse(localStorage.getItem('${KEY}')).words; return { xp: w[15], credits: w[16], hero: w[17], increases: w[23], checks: w[27], ranks: w.slice(6, 14) } } catch { return null } })()`)
    const checksAre = (p, n, ms = 15_000) => p.waitFor(`(() => { try { return JSON.parse(localStorage.getItem('${KEY}')).words[27] === ${n} } catch { return false } })()`, ms).then(() => true, () => false)
    const CARD = `(() => { const c = document.querySelector('[data-progress-card]'); if (!c) return null
      const t = (s) => c.querySelector(s)?.textContent.trim() ?? null
      const r = c.getBoundingClientRect()
      return { level: t('[data-level]'), toNext: t('[data-to-next]'), round: t('[data-round]'), increases: t('[data-increases]'),
        skills: [...c.querySelectorAll('[data-skill]')].map((li) => ({ name: li.getAttribute('data-skill'), state: li.querySelector('[data-state]')?.textContent ?? null, train: li.querySelector('[data-action="train"]')?.textContent ?? null })),
        last: [...c.querySelectorAll('[data-last]')].map((e) => e.textContent), reroll: t('[data-action="reroll"]'), why: t('[data-reroll-why]'),
        surprises: [...c.querySelectorAll('[data-surprise]')].map((e) => e.textContent), ways: c.querySelectorAll('[data-group="ways"] li').length, said: t('[data-said]'),
        jobs: [...c.querySelectorAll('[data-job]')].map((li) => ({ title: li.querySelector('[data-title]')?.textContent ?? '', count: li.querySelector('[data-count]')?.textContent ?? '', pays: li.querySelector('[data-pays]')?.textContent ?? '',
          bar: parseFloat(li.querySelector('[data-bar] > div')?.style.width ?? ''), swap: li.querySelector('[data-action="swap"]')?.getAttribute('aria-label') ?? null })),
        run: t('[data-run]'), jobsNote: t('[data-jobs-note]'), terms: [...c.querySelectorAll('[data-group="terms"] [data-terms]')].map((e) => e.textContent), marks: [...c.querySelectorAll('[data-mark]')].map((e) => e.textContent),
        box: [r.left, r.top, r.right, r.bottom].map(Math.round), w: innerWidth, h: innerHeight, focus: c.contains(document.activeElement),
        // Where the focus is: on the card itself, or on a button (its action, and its skill's row).
        onCard: document.activeElement === c, action: document.activeElement?.getAttribute?.('data-action') ?? null, row: document.activeElement?.closest?.('[data-skill]')?.getAttribute('data-skill') ?? null } })()`
    const card = (p) => p.eval(CARD)
    const isUp = (p, ms = 15_000) => p.waitFor(`!!document.querySelector('[data-progress-card]')`, ms).then(() => true, () => false)
    const isAway = (p, ms = 15_000) => p.waitFor(`!document.querySelector('[data-progress-card]')`, ms).then(() => true, () => false)
    const held = (p) => p.eval('window.__SIM__.engine.input.suspended === true')
    const SAID = `(document.querySelector('[data-progress-card] [data-said]')?.textContent ?? '')`
    const brief = (c) => JSON.stringify(c && { level: c.level, toNext: c.toNext, round: c.round, increases: c.increases, last: c.last, reroll: c.reroll, why: c.why, said: c.said, box: c.box, focus: c.onCard ? 'the card' : c.action ? `${c.action} ${c.row ?? ''}`.trim() : c.focus ? 'in the card' : 'elsewhere' })
    /** Beside the nearest car, parked, with its door in reach; false when no car could be reached. */
    const besideCar = async (p) => {
      const car = await p.eval(nearestCarParked(0))
      if (car < 0) return false
      await p.waitFor(`Math.abs(window.__SIM__.engine.sim.state.poses[${car} * 28 + 8]) < 0.2`, 60_000).catch(() => {})
      for (const [ox, oz] of SIDES) {
        await p.eval(`(() => { const P = window.__SIM__.engine.sim.state.poses; window.__SIM__.teleport(P[${car} * 28] + ${ox}, P[${car} * 28 + 2] + ${oz}) })()`)
        if (await p.waitFor('window.__SIM__.snapshot().input.nearVehicle', 15_000).then(() => true, () => false)) return true
      }
      return false
    }
    /**
     * A pad on the page (PAD_SHIM): a button held until the page shows what it did (a press held in the pad's menu
     * repeats after 380 ms), a stick, and the pad menu's item picked by its words (Start opens the menu, the d-pad
     * steps the highlight the shorter way round, the south button presses; the east button closes a menu that does
     * not hold the item).
     */
    const padOf = (p) => {
      const state = { axes: [0, 0, 0, 0], pressed: new Set() }
      const apply = () => p.eval(`window.__smokePad.set(${JSON.stringify(state.axes)}, ${JSON.stringify([...state.pressed])})`)
      const axis = (i, v) => { state.axes[i] = v; return apply() }
      const pressUntil = async (b, seen, ms = 10_000) => {
        state.pressed.add(b)
        await apply()
        const ok = await p.waitFor(seen, ms).then(() => true, () => false)
        state.pressed.delete(b)
        await apply()
        await p.frames(2)
        return ok
      }
      const MENU = `(() => { const m = document.querySelector('[data-pad-menu]'); if (!m) return null
        const b = [...m.querySelectorAll('button')]
        return { at: b.findIndex((x) => x.hasAttribute('data-at')), words: b.map((x) => x.textContent.trim()) } })()`
      const MENU_SHUT = `!document.querySelector('[data-pad-menu]')`
      const menu = async (words) => {
        if (!await pressUntil(9, `!!document.querySelector('[data-pad-menu] [data-at]')`)) return false
        for (let i = 0; i < 24; i++) {
          const m = await p.eval(MENU)
          if (!m) return false
          const n = m.words.length, want = m.words.findIndex((w) => words.test(w))
          if (want < 0 || m.at < 0) break
          if (want === m.at) return pressUntil(0, MENU_SHUT)
          const down = (want - m.at + n) % n
          await pressUntil(down <= n - down ? 13 : 12, `(${MENU})?.at !== ${m.at}`)
        }
        await pressUntil(1, MENU_SHUT)
        return false
      }
      return { axis, pressUntil, menu }
    }

    const p = await open(chrome)
    try {
      await p.b.send('Page.addScriptToEvaluateOnNewDocument', { source: CARD_OPERATOR })
      await p.goto(`${origin}/?${LIGHT}`)
      await p.booted()
      await toChip(p)
      await p.waitFor(`!!document.querySelector('button[data-hint="progress"]')`, 15_000).catch(() => {})
      // One check first (the clock key: a plain success), so the card has a last check and a resting skill to show.
      await p.tap('BracketRight', ']', 221)
      const first = await checksAre(p, 1)

      // By the mouse: the HUD's chip is a button.
      const clicked = await clickOn(p, 'button[data-hint="progress"]', 15_000)
      const up = !!clicked && await isUp(p)
      const c1 = await card(p)
      check(first && up && c1?.level === 'Level 1 · 300 credits' && c1.toNext === '40 of 1,000 XP to level 2' && c1.focus,
        `card: a click on the HUD's chip opens the progress card, with the standing after the clock key's check, and the card has the focus`, brief(c1))
      check(c1?.skills.length === 8 && c1.skills.every((k) => k.train === 'Train to expert') && /^Rests \d+ s$/.test(c1.skills[6].state ?? '') && c1.skills.filter((k) => k.state === 'Ready').length === 7 && c1.increases === '2 skill increases to spend',
        `card: eight skills, the one just used resting and the others ready, and a Train button on each while a skill increase is unspent`, JSON.stringify(c1?.skills.map((k) => `${k.name} ${k.state} ${k.train}`)))
      check(c1?.last[0] === 'Optics and cinema: 11 +4 = 15 vs DC 13, success · +40 XP, +150 credits' && c1.reroll === 'Reroll it · 1 hero point',
        `card: the last check as the console prints it, and the reroll's button while a hero point is left`, brief(c1))
      check(c1?.surprises.length === 3 && /^On a check that pays at its first roll: a bonus \(×2 credits\) 1 in 8, a windfall \(×5\) 1 in 64, a find from the shops 1 in 16 /.test(c1.surprises[0]) && c1.surprises[1] === "A bonus is certain within 11 checks that pay at their first roll. A hero point's reroll keeps its first roll's bonus, draws nothing new and leaves that count alone." && c1.surprises[2] === '0 bonuses and 0 finds so far.' && c1.ways === 7,
        `card: the surprises' odds, the count to the sure bonus, the count so far and what pays are on it`, JSON.stringify(c1 && { surprises: c1.surprises, ways: c1.ways }))
      check(c1?.terms.length === 2 && c1.terms[0] === 'Credits are points in this simulation. They have no cash value and cannot be bought, sold, traded, sent to anyone or exchanged for anything outside it.' &&
        c1.terms[1] === 'Your record is kept on this device and is sent nowhere. A reset at the console erases it for good.',
        `card: it closes on what credits are (points, with no cash value, never bought, sold or sent) and where the record is kept`, JSON.stringify(c1?.terms))
      // The jobs, first on the card: the board as the keeper has it after one paying check, the run, and each skill's marks.
      check(c1?.jobs.length === 3 && c1.jobs[0].title === 'Walk 300 m' && c1.jobs[0].count === '0 of 300 m' && c1.jobs[0].bar === 0 && c1.jobs[0].pays === 'Pays 150 credits and 40 XP' && c1.jobs[0].swap === 'Swap Walk 300 m for another kind of job' &&
        c1.jobs[1].title === 'Drive 1,000 m' && c1.jobs[2].title === 'Make 3 checks that pay' && c1.jobs[2].count === '1 of 3' && Math.abs(c1.jobs[2].bar - 33.3) < 0.05,
        `card: the three jobs lead the card, each with its count, a bar, what it pays and a Swap button named in full`, JSON.stringify(c1?.jobs))
      check(c1?.run === "Run of 1: the next check that pays gets 5% more credits. Each check that pays in a row adds 5% to the next one's credits, up to 50%. A miss halves the run." && /^0 jobs done so far\. A job done pays at once and another takes its place\. After your first three, the next is drawn at random: half are short, a third standard, a sixth long\. Nothing about a job runs out/.test(c1.jobsNote ?? '') &&
        c1.marks.length === 8 && c1.marks.every((m) => /^No mark yet · \d+ more checks? to mark I$/.test(m)) && c1.marks[6] === 'No mark yet · 9 more checks to mark I',
        `card: under them the run with its whole rule and how jobs go, and each skill says how far its first mark is`, JSON.stringify(c1 && { run: c1.run, note: c1.jobsNote, marks: c1.marks }))
      // Swap, by the mouse: another kind of job in that row, from zero, said in the card's words and saved.
      const jobWord = () => p.eval(`(() => { try { const w = JSON.parse(localStorage.getItem('${KEY}')).words; return [w[43], w[46]] } catch { return null } })()`)
      const word0 = await jobWord()
      const swapped = up && !!(await clickOn(p, '[data-progress-card] [data-job="0"] [data-action="swap"]', 10_000))
      await p.waitFor(`/swapped/.test(${SAID})`, 10_000).catch(() => {})
      const cs = await card(p), word1 = await jobWord()
      check(swapped && /^Walk 300 m swapped\. New job: .+\. It pays [\d,]+ credits and \d+ XP\.$/.test(cs?.said ?? '') && cs.jobs[0].title !== 'Walk 300 m' && cs.said.includes(`New job: ${cs.jobs[0].title}. `) && /^0 of /.test(cs.jobs[0].count) &&
        word1?.[0] !== word0?.[0] && word1?.[1] === 0 && cs.jobs[1].title === 'Drive 1,000 m' && cs.jobs[2].count === '1 of 3' && new Set(cs.jobs.map((j) => j.title)).size === 3 && cs.onCard,
        `card: Swap puts another kind of job in that row, counted from zero, leaves the other two as they were, says so and saves it; the focus is back on the card`, JSON.stringify(cs && { said: cs.said, jobs: cs.jobs.map((j) => `${j.title} (${j.count})`), words: [word0, word1] }))
      // The city's keys are the card's while it is up: the clock key moves no clock.
      // (The city's clock runs by itself, a few thousandths of an hour between two looks; the key adds a whole hour.)
      const ahead = (from, to) => ((to - from) % 24 + 24) % 24
      const h0 = await p.eval(CTL.hours)
      await p.tap('BracketRight', ']', 221)
      await p.frames(2)
      const h1 = await p.eval(CTL.hours)
      const wasHeld = await held(p)
      check(up && wasHeld && ahead(h0, h1) < 0.5, `card: while the card is up the city's keys are held, and the clock key moves no clock`, `held ${wasHeld}, hours ${h0.toFixed(3)} -> ${h1.toFixed(3)}`)
      await p.shot('card-desktop')
      await p.tap('Escape', 'Escape', 27)
      const away = await isAway(p)
      await p.tap('BracketRight', ']', 221)
      const moved = await p.waitFor(`(((${CTL.hours} - ${h1}) % 24) + 24) % 24 > 0.5`, 10_000).then(() => true, () => false)
      const h2 = await p.eval(CTL.hours)
      const stillHeld = await held(p)
      check(up && away && moved && !stillHeld, `card: Esc puts the card away and the keys are the city's again: the clock key adds its hour`, `away ${away}, hours ${h1.toFixed(3)} -> ${h2.toFixed(3)}, held ${stillHeld}`)

      // A pad, beside a parked car, so a south press that reached the city would board it.
      const near = await besideCar(p)
      await p.eval('window.__smokePad.connect()')
      await p.frames(3)
      const pad = padOf(p)
      const picked = await pad.menu(/^Progress$/)
      const padUp = picked && await isUp(p, 10_000)
      const at0 = await p.eval(CTL.at)
      await pad.axis(1, 1)
      const scrolled = await p.waitFor(`(document.querySelector('[data-progress-card] [data-body]')?.scrollTop ?? 0) > 20`, 10_000).then(() => true, () => false)
      await pad.axis(1, 0)
      await p.frames(2)
      const at1 = await p.eval(CTL.at)
      check(padUp && scrolled && dist(at0, at1) < 0.05, `card: the pad menu's Progress item opens the card, and a stick pushed scrolls it and moves nobody`, `picked ${picked}, up ${padUp}, scrolled ${scrolled}, moved ${dist(at0, at1).toFixed(3)} m`)
      const before = await record(p)
      const onClose = padUp && await pad.pressUntil(13, `document.activeElement?.getAttribute('aria-label') === 'Close' && !!document.activeElement.closest('[data-progress-card]')`)
      // Down from Close the jobs come first: a press each for their three Swap buttons, and the next is the first Train.
      const FOCUS = `(() => { const a = document.activeElement; return a && a.closest('[data-progress-card]')
        ? (a.getAttribute('data-action') ?? '') + ':' + (a.closest('[data-job]')?.getAttribute('data-job') ?? a.closest('[data-skill]')?.getAttribute('data-skill') ?? '') : '' })()`
      const path = []
      for (let i = 0; onClose && i < 8 && !(path[path.length - 1] ?? '').startsWith('train:'); i++) {
        const was = await p.eval(FOCUS)
        if (!await pad.pressUntil(13, `${FOCUS} !== ${JSON.stringify(was)}`)) break
        path.push(await p.eval(FOCUS))
      }
      const onTrain = onClose && path.join(' ') === 'swap:0 swap:1 swap:2 train:computers'
      const trained = onTrain && await pad.pressUntil(0, `${SAID} !== ''`)
      const r2 = await record(p), c2 = await card(p)
      // That skill cannot rise again at this level, so its button is gone: the focus is on the next skill's.
      check(trained && c2?.said === 'Computers is expert now (+6)' && r2?.ranks[0] === 2 && r2.increases === 1 && c2.skills[0].train === null && c2.skills.slice(1).every((k) => k.train === 'Train to expert') && c2.action === 'train' && c2.row === 'piloting',
        `card: the d-pad moves to Close, down the jobs' three Swap buttons and on to a Train button, the south button presses it, the skill is trained and saved, and the focus moves on to the next skill's Train`, `on Close ${onClose}, then ${path.join(' ') || 'nowhere'}; ${brief(c2)}; ${JSON.stringify(r2)}`)
      const second = trained && await pad.pressUntil(0, `${SAID} === 'Piloting is expert now (+6)'`)
      const r2b = await record(p), c2b = await card(p), at2 = await p.eval(CTL.at)
      check(second && r2b?.ranks[1] === 2 && r2b.increases === 0 && c2b.skills.every((k) => k.train === null) && c2b.onCard,
        `card: a second press trains that skill, and with no increase left the focus is on the card itself, not on another button`, `${brief(c2b)}; ${JSON.stringify(r2b)}`)
      check(near && second && at2.driving === -1 && r2b?.checks === before?.checks, `card: with a parked car's door in reach those south presses board no car and earn no check`, near ? `driving ${at2.driving}, checks ${before?.checks} -> ${r2b?.checks}` : 'no car in reach')
      const east = padUp && await pad.pressUntil(1, `!document.querySelector('[data-progress-card]')`)
      // Handed back: with every button let go, the left stick walks again.
      const b0 = await p.eval(CTL.at)
      await pad.axis(1, -1)
      const walked = await p.waitFor(`(() => { const a = ${CTL.at}; return Math.hypot(a.x - ${b0.x}, a.z - ${b0.z}) > 0.3 })()`, 30_000).then(() => true, () => false)
      await pad.axis(1, 0)
      check(east && walked, `card: the east button puts the card away and the pad is the city's again: the left stick walks`, `closed ${east}, walked ${walked}`)

      // The reroll, by the mouse.
      const again = !!(await clickOn(p, 'button[data-hint="progress"]', 15_000)) && await isUp(p)
      await p.eval(`document.querySelector('[data-progress-card] [data-action="reroll"]')?.scrollIntoView({ block: 'center' })`)
      const rolled = again && !!(await clickOn(p, '[data-progress-card] [data-action="reroll"]', 10_000))
      await p.waitFor(`/hero point reroll/.test(${SAID})`, 10_000).catch(() => {})
      const r3 = await record(p), c3 = await card(p)
      check(rolled && /^Optics and cinema \(hero point reroll\): /.test(c3?.said ?? '') && c3.last[0] === c3.said && r3?.hero === 0 && c3.reroll === null && c3.why === 'No reroll: that check was already rerolled',
        `card: Reroll spends the hero point, the new roll is the last check, and the card says why there is no second reroll`, `${brief(c3)}; ${JSON.stringify(r3)}`)

      // Two tabs, one record (progress.ts followTabs). The other tab is stood in for by a frame of the same site: a browser
      // tells every other document of a site when one of them saves, so the page hears it as it would hear a tab. Here a
      // job is swapped, then the frame saves the record from before that swap: the card shows it as it is saved, and this
      // page's next swap, of another job, keeps what the other tab had.
      const TITLE = (i) => `(document.querySelector('[data-progress-card] [data-job="${i}"] [data-title]')?.textContent ?? '')`
      const boardWords = () => p.eval(`(() => { try { return JSON.parse(localStorage.getItem('${KEY}')).words.slice(43, 46) } catch { return null } })()`)
      const saveElsewhere = (text) => p.eval(`(() => { const f = document.createElement('iframe'); f.hidden = true; document.body.append(f); f.contentWindow.localStorage.setItem('${KEY}', ${JSON.stringify(text)}); setTimeout(() => f.remove(), 2000); return true })()`)
      const theirs = await p.eval(`localStorage.getItem('${KEY}')`)
      const [w0, t0, t1] = [await boardWords(), await p.eval(TITLE(0)), await p.eval(TITLE(1))]
      // (The Reroll button's press left the card scrolled down to it; a person would scroll back up to the jobs.)
      await p.eval(`document.querySelector('[data-progress-card] [data-job="1"] [data-action="swap"]')?.scrollIntoView({ block: 'center' })`)
      const swapped1 = again && !!(await clickOn(p, '[data-progress-card] [data-job="1"] [data-action="swap"]', 10_000)) && await p.waitFor(`${TITLE(1)} !== ${JSON.stringify(t1)}`, 10_000).then(() => true, () => false)
      const w1 = await boardWords()
      await saveElsewhere(theirs)
      const heard = swapped1 && await p.waitFor(`${TITLE(1)} === ${JSON.stringify(t1)}`, 10_000).then(() => true, () => false)
      const c4 = await card(p)
      const swapped0 = heard && !!(await clickOn(p, '[data-progress-card] [data-job="0"] [data-action="swap"]', 10_000)) && await p.waitFor(`${TITLE(0)} !== ${JSON.stringify(t0)}`, 10_000).then(() => true, () => false)
      const w2 = await boardWords()
      check(heard && w1?.[1] !== w0?.[1] && /^No check yet this visit\./.test(c4?.last[0] ?? '') && c4.reroll === null && swapped0 && w2?.[0] !== w0?.[0] && w2?.[1] === w0?.[1] && w2?.[2] === w0?.[2],
        `card: what another tab of the city saves is on the card as it is saved, and this tab's next change is made on it: one record for both`, `swapped ${swapped1}, heard ${heard}, then swapped ${swapped0}; board words ${JSON.stringify([w0, w1, w2])}; ${brief(c4)}`)

      // A board that stands still (progress.ts stillAfter): the other tab saves once more, with three long jobs that only
      // driving, walking and checks in Piloting move. Six checks in other skills follow at the console, and the sixth
      // says that a job can be swapped, in a line under it and in a toast; the five before it say nothing of it.
      const mine = JSON.parse(await p.eval(`localStorage.getItem('${KEY}')`)), stuck = Int32Array.from(mine.words)
      stuck.set([(JOB.drive + 1) | (2 << 4), (JOB.walk + 1) | (2 << 4), (JOB.practice + 1) | (2 << 4) | (1 << 6), 0, 0, 0], AT.jobs)
      seal(stuck)
      await saveElsewhere(JSON.stringify({ ...mine, words: [...stuck] }))
      const stood = await p.waitFor(`${TITLE(0)} === 'Drive 5,000 m' && ${TITLE(1)} === 'Walk 1,500 m' && ${TITLE(2)} === 'Make 8 checks in Piloting'`, 10_000).then(() => true, () => false)
      await p.tap('Escape', 'Escape', 27)
      const console_ = await isAway(p) && await p.openConsole()
      const SWAP_TOAST = `(() => { const t = [...document.querySelectorAll('[data-hud="panel"]')].find((e) => e.firstElementChild?.textContent === 'Your jobs can be swapped'); return t && t.lastElementChild.textContent })()`
      const said = [], early = [], swapLines = []
      for (const [line, skill] of STILL_LINES) {
        if (!console_) break
        if (said.length === STILL_LINES.length - 1) early.push(await p.eval(SWAP_TOAST))
        // Three checks a round of six seconds, and one a minute in a skill: a line that earned nothing is typed again.
        let out = null
        for (let i = 0; i < 9 && !out; i++) out = await p.command(line, new RegExp(`^ *${skill}: \\d+`, 'm'), 8_000)
        if (out) said.push(skill)
        swapLines.push(/^ *your last 6 checks moved none of your three jobs: progress swap <1-3> gives another kind, at no cost$/m.test(out ?? ''))
      }
      const swapToast = console_ ? await p.waitFor(SWAP_TOAST, 15_000).catch(() => null) : null
      const boardAfter = await p.eval(`(() => { try { return JSON.parse(localStorage.getItem('${KEY}')).words.slice(43, 49) } catch { return null } })()`)
      check(stood && said.length === STILL_LINES.length && swapLines.join() === 'false,false,false,false,false,true' && early.length === 1 && early[0] == null && swapToast === 'Your last 6 checks moved none of the three. Swap on your progress card gives another kind, at no cost.' && JSON.stringify(boardAfter) === JSON.stringify([...stuck.slice(AT.jobs, AT.jobs + 6)]),
        `card: after six checks that moved none of the three jobs, the console and a toast say once that a job can be swapped`, `board ${stood}, console ${console_}, checks in ${said.join(', ')}; the console's line under each ${swapLines.join(', ')}; the toast before the sixth ${JSON.stringify(early)}, after it ${JSON.stringify(swapToast)}; ${JSON.stringify(boardAfter)}`)
      p.saveTranscript('card')
      const errs = (await p.snap()).errors
      check(errs.length === 0, 'card: the engine recorded no error', errs.join(' | ').slice(0, 300))
      p.health('card')
    } finally { await p.b.close() }

    // A phone: the header is the way in, and the Menu.
    const q = await open(chrome, { mobile: true })
    try {
      await q.b.send('Page.addScriptToEvaluateOnNewDocument', { source: CARD_OPERATOR })
      await q.goto(`${origin}/?${LIGHT}`)
      await q.booted()
      await toChip(q)
      await q.waitFor(`!!document.querySelector('[data-hud="panel"] [data-action="progress"]')`, 15_000).catch(() => {})
      // The centre of `sel`, scrolled to, once a tap there lands on it.
      const centre = (sel) => `(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2
        const top = document.elementFromPoint(x, y); return r.width > 0 && top && e.contains(top) ? [x, y] : null })()`
      const tapOn = async (sel, id) => { const at = await q.waitFor(centre(sel), 10_000).catch(() => null); if (!at) return false; await tapAt(q, at, id); return true }
      const whole = (c) => !!c && c.box[0] >= 0 && c.box[1] >= 0 && c.box[2] <= c.w && c.box[3] <= c.h && c.box[2] - c.box[0] > 200 && c.box[3] - c.box[1] > 200
      // The quiet screen (idleFade.ts) rests the header once it has been read, and there the header is a panel as
      // before: its button takes no pointer, a tap on it wakes it (the look area under it takes the touch) and opens
      // nothing. Lit, the header is the way in: the next tap opens the card.
      const HEAD = '[data-hud="panel"] [data-action="progress"]'
      const restHas = (g) => `(document.documentElement.getAttribute('data-rest') ?? '').split(' ').includes(${JSON.stringify(g)})`
      const rested = await q.waitFor(restHas('status'), FADE.arriveMs + 20_000).then(() => true, () => false)
      const headAt = await q.eval(`(() => { const e = document.querySelector(${JSON.stringify(HEAD)}); if (!e) return null; const r = e.getBoundingClientRect(); return r.width > 0 ? [Math.round(r.x + r.width / 2), Math.round(r.y + r.height / 2)] : null })()`)
      const inert = rested && await q.eval(`${centre(HEAD)} === null`)
      if (headAt) await tapAt(q, headAt, 51)
      const woke = !!headAt && await q.waitFor(`!${restHas('status')}`, 5_000).then(() => true, () => false)
      const shut = !(await isUp(q, 1_200))
      check(rested && inert && woke && shut, `card: on a phone a tap on the resting header wakes it and opens nothing`, `at rest ${rested}, its button out of a tap's reach ${inert}, tapped ${headAt}, woke ${woke}, no card ${shut}`)
      // (Should a slow machine let the header come to rest again before the tap, that tap wakes it and the one after opens the card.)
      let up = false, taps = 0
      while (headAt && !up && taps < 3) {
        taps++
        await tapAt(q, headAt, 55 + taps)
        up = await isUp(q, 2_500)
      }
      const c1 = await card(q)
      check(up && whole(c1) && c1.level === 'Level 1 · 150 credits' && c1.skills.length === 8, `card: a tap on the lit header opens the card, whole on the screen of a phone on its side`, `${brief(c1)}; taps ${taps}`)
      const tapped = up && await tapOn('[data-progress-card] [data-skill="piloting"] [data-action="train"]', 52)
      await q.waitFor(`${SAID} !== ''`, 10_000).catch(() => {})
      const r1 = await record(q), c2 = await card(q)
      check(tapped && c2?.said === 'Piloting is expert now (+6)' && r1?.ranks[1] === 2 && r1.increases === 1 && c2.increases === '1 skill increase to spend' && c2.skills[1].train === null && c2.skills.filter((k) => k.train === 'Train to expert').length === 7 && c2.onCard,
        `card: a tap on a skill's Train button trains it and saves it, the other skills can still rise, and the focus goes back to the card`, `${brief(c2)}; ${JSON.stringify(r1)}`)
      await q.shot('card-phone')
      const done = up && await tapOn('[data-progress-card] [data-action="done"]', 53)
      const away = done && await isAway(q)
      const viaMenu = away && await menuTap(q, 'Progress')
      const again = viaMenu && await isUp(q)
      check(away && again, `card: Done puts it away, and the Menu's Progress item opens it again`, `done ${done}, away ${away}, the Menu's item ${viaMenu}, up ${again}`)
      // Held upright: still open, whole on the screen, its Done within reach.
      await q.b.send('Emulation.setDeviceMetricsOverride', { width: IPHONE.height, height: IPHONE.width, deviceScaleFactor: 1, mobile: true, screenOrientation: { type: 'portraitPrimary', angle: 0 } })
      await q.frames(3)
      await new Promise((r) => setTimeout(r, 400))
      const c3 = await card(q)
      const reach = await q.eval(`${centre('[data-progress-card] [data-action="done"]')} !== null`)
      await q.shot('card-phone-upright')
      const closed = await tapOn('[data-progress-card] button[aria-label="Close"]', 54) && await isAway(q)
      check(whole(c3) && reach && closed, `card: turned upright the card is whole on the screen with Done in reach, and its Close button puts it away`, `${brief(c3)}; Done in reach ${reach}; closed ${closed}`)
      const errs = (await q.snap()).errors
      check(errs.length === 0, 'card: phone: the engine recorded no error', errs.join(' | ').slice(0, 300))
      q.health('card phone')
    } finally { await q.b.close() }
  },

  /**
   * The ways out (src/07_Execute_Actions/RecoveryCard.tsx, bootFailure.ts, index.html's watchdog), each in its own
   * browser so one cannot leave the next a broken profile. The exception check stays; the GPU-error check is left out
   * where a lost or missing GPU is the point.
   */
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
