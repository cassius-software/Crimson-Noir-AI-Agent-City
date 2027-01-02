# Crimson Noir: Agent City, the manual

*An enterprise in the palm of your hands.*

> This is the full manual of Crimson Noir: Agent City. The overview, quickstart, release and licence are in
> [README.md](README.md).

> **The product is Crimson Noir: Agent City.** Its name and its mark live in one place, `src/brand.ts`; see
> [Brand](#brand).

A business-casual, non-violent civic simulation that ships as one self-contained HTML file. It is a
16 × 16-block city under a moving sun: a downtown of towers, a heritage quarter of stone and brick rows, and a
lakefront of condominiums along a promenade, a seawall and a pier. It has 14,000 GPU-simulated pedestrians
who wait for the walk signal, and Rapier3D traffic that obeys the lights and, by default, drives a fixed network
of right-turn rings that cannot jam (trains, drones, planes and VTOLs keep timetables above it, ferries on the lake). Every
vehicle command, from the AI or from you, passes a three-law safety kernel before it reaches the wheels. You see
everything **first person**, at eye level, on foot or from the driver's seat. You can walk the districts (straight
through people, lamps and trees, which dissolve into falling green binary code as you pass: the collision model is
ghost mode), take any car parked at a kerb (a car in traffic has a driver, and is nobody's to take), see every physics
shape in ghost view (`G`), or open the Ring-0 console with `~`. Up to
four people can play on one screen, and the operator can join a room hosted on this machine.

It opens with no clicks. A black splash with the skyline mark fades straight into the street at golden hour, and
Sloane, the concierge, asks what to call you: type a name and press Enter, then walk. Sloane's chip also opens the
wardrobe.

```sh
npm install
npm run dev      # local dev server
npm run build    # typecheck (app + tests), then emit dist/index.html: one file, every asset inlined
npm test         # the whole suite (node --test), including real Rapier physics and a real WebSocket host in Node
npm run lint     # oxlint
npm run verify   # the formal verification step (tools/verify/fvps.sh for cmd and PowerShell too): see FVPS below
npm run serve:net  # the optional network host (Node only, never bundled): see Networking
npm run smoke:net  # the host as a process of its own, attacked with crafted illegal movement: see Networking
npm run smoke:bridge  # Crimson Noir OS's hosted runtime against the host's ledger door: see Networking
sudo deploy/deploy-live.sh HOST EMAIL  # the host in production on a server, behind Let's Encrypt TLS: see deploy/README.md
```

Open `dist/index.html` directly: no server, and it works offline. The page sends nothing off this machine except
through a gateway to the Claude API that the operator runs on it with their own key, and to a session the operator
joins with `net join`. The gateway, when one is running, is asked when the operator chooses it (`ask provider
claude`), when the default provider `auto` finds no model on this machine answering and no model file kept in the page
(first for its list of models, which it asks the Claude API for; also when a model stops answering partway through a
visit), and by the cloud fallback while the frame rate is low. While `auto` answers with a model on this machine, it
asks the gateway nothing; once it has found the gateway it keeps it for the visit, so a model started afterwards is
used only when the gateway stops answering or `ask` alone looks again. The local model providers and `say` talk only
to a model server and a speech server on this same machine, and only when asked (see The model providers, Speech and
Networking). A model file you keep in the page itself (`ask provider inpage`) runs inside the page and talks to
nothing at all, on a page that is served rather than opened from a file (see A model in this page). The web copy on
GitHub Pages also asks the site it came from for one thing, the small model it serves beside the page, to keep in this
browser: once the city is on screen it asks you once, on a line at the top of the screen, whether to get it (its size,
where it comes from, and that its later updates come too), and after **Get it** gets it by itself, its progress on
Sloane's chip and card and a **Stop** on the card, unless this browser could not run or keep it, another model or
provider is chosen, the browser says it saves data or is on mobile data, or you stopped it or said **Not now** before;
then only when you tap **Get the model** on Sloane's card, offered when no model answers or, while the page still has
the model the site served before chosen or loaded, under her reply (A model in this page, The site's model). The
Windows app's installer carries a model beside the app, which the page copies into its own storage the same way, with
nothing downloaded (The app's model); so does the NixOS package (`nix run` and its module), whose launcher serves the
same model beside the page it opens (The launcher's model). `dist/index.html` itself carries no model and asks for
none. The city needs WebGPU:

- **Desktop and Android:** a current Chrome, Edge or Brave.
- **iPhone and iPad:** iOS 26 or iPadOS 26, or newer. Every browser there is Safari's engine, so Chrome or Firefox on
  an iPhone gets WebGPU from the same update and adds nothing on an older iOS.
- **Mac:** Safari on macOS 26 or newer (Safari's own number is not enough: Safari 27 on macOS 15 has no WebGPU), or a
  current Chrome, Edge or Brave.

The crowd runs as WGSL compute and has no WebGL path. `?boot=tty` opens the Ring-0 console alone, with no WebGPU
at all, where Sloane still answers through a model on this machine or in the app (see Track B under Ring-0 console).

## Controls

| | Keyboard and mouse | Gamepad | Touch |
|---|---|---|---|
| Walk / drive | W A S D, or the arrow keys | left stick; right trigger throttle, left trigger brake | left thumb stick |
| Look (head) | drag with the mouse, or click to capture it | right stick | drag on the right half |
| Run | Shift (either) | left-stick click | Run button |
| Enter / exit a car | E | south face button | Enter car / Exit car |
| Browse a shop (on foot inside a storefront) | E (a car in reach keeps E for its door), or B | south face button | tap the Browse chip |
| Open a home's card, or furnish a home you own (on foot inside it) | E (a car in reach keeps E for its door), or B | south face button (with no car near) | tap the For sale or Furnish chip |
| Open the Garage (at the wheel of a car that stands still) | B, or click the Garage chip | menu button, then Garage | tap the Garage chip, or Menu: Garage |
| Handbrake | Space | east face button | Handbrake |
| Right the car | R | north face button | Reset |
| Ping (mark a spot or a person where you look) | Q, or the middle mouse button | right shoulder button | Ping |
| Talk to the person near you (on foot) | T (Enter sends, Esc finishes) | west face button; d-pad up held left-handed | tap the Talk chip |
| Clock −1 h / +1 h | `[` `]` | D-pad left / right | Menu: Clock −1 h / +1 h |
| Ghost view | G | menu button, then Ghost view | Menu: Ghost view |
| Rain mode | M | menu button, then Rain mode | Menu: Rain mode |
| Microphone on · mute (the HUD's pill does the same) | V | right-stick click | Menu: Microphone |
| Hide HUD | H | menu button, then Hide HUD | Menu: Hide HUD |
| Ring-0 console | `~` (Backquote) | menu button, then Console | Menu: Console (Close shuts it) |
| The pad's menu | | menu button (start) | |
| On-screen keys (see below) | not shown | select button, or the pad's menu: Keyboard | a tap on the console's prompt; the keys' chip |
| A model file for the model in this page | `ask file` in the console, or drop the file on the city | | Menu: Model file |
| Allow / refuse a city action an agent proposed | Y / N with the console closed; act ok / act no, or y / n, in it | d-pad and the south face button on the card | tap Allow / Refuse |

A ping pressed again within a second asks the next kind: go, look, gather, wait (see Pings and the rally under
Recruitment). With `?players=2`…`4` the keyboard, the mouse and touch stay player 1's, and each further gamepad
drives a player of its own, entering, leaving and righting its own car (see Split screen).

**What a check presses.** On every change the browser job's `controls` scenario (`tools/browser/smoke.mjs`) presses each
of the fifteen control actions the glyph tables name (walk, look, run, the car's door, handbrake, reset, throttle,
brake, the clock, the console, the HUD, ghost view, a ping, the microphone, talk) four times over, and after each press
reads from the city what it did: with the keyboard and the mouse, with a gamepad, by touch as an iPhone lying down,
and by touch as an Android phone held upright. The walk must cover ground and the run outpace it, the clock must move an
hour, the handbrake must hold the car through a second of full throttle, the reset must lift the car, and so on for
each; `src/controlsSmoke.test.ts` fails when a control action is added to the city and not to the scenario's list.
All four are one Chrome on Linux with injected events: the gamepad is a script in place of the browser's gamepad list,
each phone is a user agent, a screen size and touch emulation, and the person the Talk control speaks to is a stand-in
that a debug hook offers. So it shows the page answering each control, not a real pad, Safari or an Android system (see
*What is proven on which platform*). It presses each action one way: W but not A, S, D or the arrow keys on foot, `]`
but not `[`, and no steering at the wheel. The mouse's look alone is pressed two ways: captured by a click on the city
and moved with no button held, and as a drag with the mouse free.

- **Touch.** The round Menu button (three lines) rides with the action buttons at the bottom right: on foot above
  Ping and Run (beside Enter car near one), at the wheel just before Ping (the row above the brakes, in landscape).
  Like them it answers the touch itself, so it opens with the other thumb on the stick. It opens a sheet with the
  keyboard's one-key actions, upward and to the button's left (above the button where there is no room to its left),
  never past the edge of the screen (a sheet taller than the room scrolls); turning the phone or getting in or out of
  a car closes it. The console opens from the tap itself, its prompt served by the page's own keys (see On-screen keys
  below), and shows a Close button on a touch screen. Every text field reads at 16 px on a touch screen, so Safari does not zoom the page when one
  takes focus. Held upright while driving, Ping, Reset and Exit car stand in a column, clear of the stick (on a phone
  under 376 px across, Reset and Exit car share a row above the brakes, which stand one over the other). On a short
  screen (under 500 px tall) the Brake and Handbrake buttons are a size smaller. Sloane's card stands clear of the
  buttons: on foot in the band between the stick and the buttons (on a phone under 600 px across it gives up the
  stick's inner edge rather than grow too narrow), at the wheel over the buttons, and it scrolls inside itself when a
  short screen cannot hold it. Her chip stands under the minimap and the HUD's panels, above the buttons; held
  upright, the HUD's messages start below it on foot, and at the wheel one message, cut to a line, stands above it; on
  a short phone in landscape it rises to end above the buttons, and where there is no room under the minimap (a phone
  under browser bars) it moves left of it, its goal text cut short to keep clear of the HUD's panels on the left
  (under about 600 px across it can still reach a passing message there). Held upright (and on a tablet) the HUD is
  one panel beside the minimap: the brand, the place and the clock, the frame rate under the clock, and on its last line the walk
  signals and the quality tier (the First Law's count, the sensor flips and the input rate are the console's there).
  On a phone held upright the captions and a shop's or a home's chip stand above the stick and left of the buttons,
  never under a thumb, each caption wraps to two lines rather than run under the Run button, and one message at a time
  stands under Sloane's chip; held sideways on foot those chips stand between the stick and the buttons. The HUD's layer stands over the touch layer,
  so those chips and the microphone's badge take a tap (under it the look area and the stick's zone took them), while
  its panels let every touch through to the stick and the look. A recruit's or a rally's last outcome ("Python: step
  onto the sidewalk first") shows on a phone's status chip for eight seconds from when it first shows and then goes; who is over, who is
  coming, an answer streaming in and a microphone that could not open stay. On a short screen the HUD's readout keeps
  to three lines: a paired pad's line takes the First Law counter's place, and a passing message takes the readout's
  place while it shows, clear of the stick. This follows the touch buttons being on screen, so a pad paired with a
  phone keeps it. The browser smoke test checks, at six phone and tablet sizes both ways up and at two landscape views
  under browser bars, on foot, driving and driving with a paired pad, that every control is on screen and clear of the
  others, the stick, the speedometer, Sloane's chip and her Controls card, that the chip is clear of the stick, the
  minimap and the HUD's panels and as wide as its buttons, that the HUD, with two of its messages raised at each size,
  stays clear of the buttons and the stick, that the microphone's badge (up from the start) is clear of all of them,
  and that the Menu's sheet stays inside the screen. The overlay also judges
  itself (`04_Connect_Hardware/touchLayout.ts`): after every layout it measures each control and checks that it is on
  screen, finger-sized (at least 48 px on its shorter side, Material's 48 dp and above Apple's 44 pt) and one of the
  eight sizes on its ladder (in px, or in rem when a phone's text scaling enlarges the root font, since the Menu and
  the text pills are sized in rem; a text pill is also at least 88 wide), that no two controls overlap and buttons
  keep 8 px apart (the stick's zone may touch a button: a thumb on its edge is still the stick's), and that no
  button, and not the stick's base, reaches into the 24 px band at the left or right edge of the screen where a
  phone's system takes a swipe inward as "back" (the display's own cut-outs and home indicator come from the
  browser's safe-area insets on top; the bottom edge is left to those insets, above which the cluster stands 16 px).
  The verdict is in the overlay's `data-touch-layout` attribute (`valid`, or `invalid:` and what is wrong), and the
  browser smoke test reads it at every view. For the band, the button cluster stands 24 px from the right edge, and
  at the wheel in landscape under 600 px across the tap row closes up to 8 px gaps so it ends clear of the stick's
  zone; the zone itself may reach to 8 px from the left edge (a thumb may land anywhere in it) while its
  base never rests nearer the edge than 42 px. A held button belongs to the finger that pressed it: a second finger
  landing on the Brake neither presses it again nor, lifting, lets it go; only the owner's lift, a system cancel or a
  lost capture releases it. On a touch laptop the
  overlay goes away as soon as the mouse moves (the Run toggle with it), and comes back with the next touch. On a
  tablet whose main pointer stays the finger with a mouse or trackpad attached (an iPad in Safari 26, going by
  WebKit's source and not yet tried on an iPad; a Windows 2-in-1 in tablet mode) the overlay stays, and a mouse drag
  there looks like a finger's; if the browser comes to report a fine main pointer, it behaves like a touch laptop (the
  overlay goes, the Run toggle with it).
- **Mouse and keyboard.** A captured mouse asks for raw counts (`unadjustedMovement`) where the browser has them. A
  jump of more than 400 counts arriving at many times the speed of the moves before it (a driver's spike) is dropped;
  speed is counts per millisecond between events, so a long frame whose moves the browser merged into one event is
  kept, and while the mouse keeps moving, two events in a row are never dropped. Once the mouse has rested (50 ms and
  two frames without a move), the next move is timed over the frame it arrived in: a jump of more than 400 counts at
  over 16 counts per millisecond is a spike, while a turn from rest and a long frame's merged move are kept (a flick
  fast enough to cover 400 counts in its first 25 ms loses that first frame). Space and the arrows never click a
  button a mouse click or a tap left focused, also after switching to another window and back or with a key held
  through the tap, and under a captured mouse they are always the game's; a button reached with Tab (Sloane's chips)
  still presses with Space. A Command chord on a Mac (Cmd+A, Cmd+Tab) holds no key, since macOS sends no key-up for
  its letter. The right mouse button opens no menu over the city. Keys are read by place (`KeyboardEvent.code`), so
  on AZERTY the walk keys are Z Q S D.
- **Gamepads.** A pad with the standard mapping is read as the table says. One without it (some Bluetooth pads, and
  pads Firefox on Linux does not recognise) waits until one of its first four buttons (its face buttons) is pressed,
  so a throttle quadrant, pedals or a wheel left plugged in never takes a player's seat; that press only wakes it.
  `hal` lists it meanwhile, with what to press, and a device without a stick is never used. Awake, it is read by
  position, and `hal` lists it as a best guess by position: the left stick and the first face buttons always; the
  Linux kernel's order in full (both sticks, the triggers, the d-pad) once axes 2 and 5 have sat at one end for half
  a second with the sticks centred; a right stick on axes 2/3 when there are exactly four axes. Each axis is read only
  after it is seen resting where its part rests (a stick centred, a trigger at its end), timed in seconds whatever
  the frame rate. An axis already off centre when the pad wakes must sit centred and still (within 1% of its travel)
  for a second and a half before it counts as a stick, so a stick held then comes alive a moment after it is let go,
  while a pedal, a trigger or a lever resting at an end never walks or drives anyone, even after passing the middle
  or pausing there under a foot. A pad that puts a stick or a hat on axes 2 and 5 (the joystick driver's order on
  Linux; Chromium on Windows puts a pad's right stick there) is taken for the kernel's order if it is held at one end
  for half a second; until both sit centred and still for half a second, moving them brakes and throttles (at half
  when centred), and then the order is dropped for good. Two real triggers held still at half pull together for half
  a second drop it too, until the pad reconnects. It is still a guess: a lever parked at its middle when the pad
  wakes, or a pair of triggers on a four-axis pad, is read as a stick and can turn or spin the view.
- **The pad's menu** (`07_Execute_Actions/PadMenu.tsx`). The menu button (start; on a pad read by position with no
  centre buttons, the left shoulder; with a one-handed layout, select with that hand's shoulder held) opens a menu that
  holds the touch Menu's items (Console, Model file, Clock, Ghost view, Rain mode, Microphone, Headset, High contrast,
  Solid glass, Text size, Auto-fade, Language, Hide HUD; one list, `04_Connect_Hardware/menuItems.ts`, so the two never drift apart), with Keyboard (the
  on-screen keys; not offered with `access keys off`) and Sloane (her card, while her chip shows) first, and before
  those, while the web copy's line asking for Sloane's model shows, its two answers (Sloane’s model: Not now, Sloane’s
  model: Get it; The site's model). The d-pad or the stick moves the highlight. With both hands south chooses, and
  east, west, start or the left shoulder closes it (the left shoulder being what opens it on a pad read by position);
  with the left hand the left trigger chooses and start or the left shoulder closes it; with the right hand south or
  the right trigger chooses and east, west or start closes it. A pad read by position with no centre buttons has the
  menu only with both hands. Its Console opens the console with the on-screen keys up. While it is open it has player
  1's pads, so the game stands still and no card acts on the same press. Model file and Headset need a person's own
  press (the browser opens a file picker or a headset session only inside a key, a click or a tap, and a pad's button
  is none), so the menu says to press them again that way. The controls' hints and the first walk name the pad's own
  menu button (Menu, +, Start; with one hand, select with that shoulder held) where they named `~` before.
- **On-screen keys** (`04_Connect_Hardware/ScreenKeys.tsx`, `keysDesk.ts`, `keyboardSense.ts`). A keyboard the page
  draws, with the keys a console needs (Esc, Tab, Ctrl, the arrows, a numbers board and a symbols board, an accent key
  that turns the letter before the caret into its next accented form, Shift and caps lock), which types into the field
  with the caret as a real key would (the key down, the edit, the field's input event, the key up after the page has
  had its turn), so the console's history, Tab completion and Ctrl+C work from it. No browser says whether a keyboard
  is plugged in, so the page goes by the device last used instead. After a pad's button the keys are offered on any
  text field as a chip at the foot of the screen (the panels and the console's prompt stand above it), and open when
  asked for: the select button, the pad's menu's Keyboard or Console, a pad press that opened the console, or the chip.
  On a phone or tablet (a coarse main pointer and a touch screen) they open on a tap on the console's prompt (a tap, not
  a swipe across it), keeping the phone's own keyboard down, since a phone's keyboard has no Esc, Tab, Ctrl or arrows; a
  chat line or a name keeps the phone's own keyboard, which has the languages and the dictation the page's keys lack.
  A key pressed on a real keyboard (a key down the browser made, with a board key's code, not a key in the middle of
  composing) puts them away; on a phone or tablet a key typed into a field the phone's own keyboard may be serving is
  not counted (a phone's keyboard can send the same codes), and after a counted key they stay away for ten minutes,
  until a pad's button offers them again. With switch scanning or the dwell click on, they serve every text field.
  `access keys on` serves every field and `access keys off` never shows them (`?keys=`, kept with the other settings).
  With a pad the legend above the keys names its own buttons: the d-pad or the left stick moves, south types, west
  deletes, north is a space, the shoulders move the caret, the left trigger is Shift, the right trigger or the menu
  button is Enter, select changes the board, east puts the keys down to the chip (the caret stays); a held south button
  repeats a letter; a stick that drifts off centre is still at rest. A tap or a click types on release, on the key it
  ends on, and two thumbs can type at once; Backspace and the arrows act on press and repeat while held. On a phone the
  keyboard key hands the field to the phone's own keyboard until the field loses the caret (a pad's select takes it
  back). In the console shell with the caret at the prompt, a pad's south button presses nothing, so a letter is never
  taken for Back to the city: the d-pad reaches the shell's buttons first. While the keys are open they have player 1's
  pads, Sloane's card and the console stand above them and the field with the caret is scrolled into view above them,
  and a card that must be answered first (the action card, the way-out card, the halted city's lock screen) or a
  headset session folds them to the chip and closes the pad's menu. A finger on a key never counts as a press outside
  Sloane's card or the first walk's. With the system's forced colours (a Windows contrast theme) the lit keys and the
  highlight are drawn in its colours. Checked in CI and emulation only: unit suites for each part, and the browser
  smoke test (headless Chrome with a simulated standard pad on the console alone, and the console on an emulated
  Android phone); not yet tried with a real pad, on a real phone or tablet, on an iPhone, or with a screen reader.
  Headset controllers are not counted as a device for the keys: the page's own panels are not shown inside a headset
  session, where the keys fold to their chip.
  Firefox for Android has been reported to expose no gamepads to pages; there a pad's d-pad reaches the field as arrow
  keys and `access keys on` brings the keys.

## URL options

| Option | Meaning |
|---|---|
| `?quality=auto` (default) | The quality governor picks the tier; `?quality=0`…`4` pins one: Minimal, Low, Medium, High, Ultra; `?quality=-1` or `?quality=lite` pins Lite, below Minimal (see Autoscaling); `?quality=5` or `?quality=peak` pins Peak, above Ultra |
| `?peak=1`, `?peak=0` | `?peak=1` lets the governor try Peak on this computer even when it would not pick it by itself (it still needs the GPU's own timings); `?peak=0` keeps Peak away. Phones and the lite profile never try it (see Autoscaling) |
| `?msaa=1`, `?msaa=0` | `?msaa=1` draws the scene 4x multisampled on this computer even when it would not pick it by itself; `?msaa=0` never. Decided at start; phones and the lite profile never draw it (see Anti-aliasing) |
| `?ao=0` | Leaves the ambient occlusion out of the post chain on this computer. Absent (or `?ao=1`), every computer builds it and Ultra and Peak draw it. Decided at start; phones and the lite profile never build it (see Ambient occlusion) |
| `?vram=24` | The GPUs' memory in GB (2^30 bytes), from 0 to 4096, for the size of model auto gives Ollama (How big a model auto gives Ollama, under The model providers). The NixOS launcher adds it from `nvidia-smi` or the amdgpu driver; `?vram=0` sizes nothing; `ask vram` at the console beats it, and it beats the Windows app's own reading. Absent: the Windows app's reading, else auto keeps its usual model |
| `?fps=60` | Frame-rate target (default: estimated from the display, held within 60–90) |
| `?crowd=14000` | Pedestrians, from 256 to 60,000 (default: 14,000 on a desktop GPU, 8,000 on a phone, 5,000 on the weakest devices, 2,500 on a lite profile) |
| `?cars=36` | Cars, at most 48 (default: 36, or 12 on a lite profile) |
| `?lite=1`, `?lite=0` | Forces the lite profile on any device, or keeps it off one the profile would make lite (default: the device profile decides; see Autoscaling) |
| `?kernel=lite`, `?kernel=narrow`, `?kernel=full` | The first crowd kernel the GPU is asked for, where absent the full one (the light one on a Mali Bifrost GPU) or what this browser remembers of this GPU. The page writes `?kernel=lite` itself when it starts again after the full kernel took the GPU down; `?kernel=full` asks for everything again (see When the city cannot start or stops) |
| `?map=city` | The procedural city (people and traffic); `?map=lakefront` the generated metropolis; `?region=on` the embedded surveyed map. With neither, the console's `map` choice, else the onboarding's metropolis, else the city |
| `?place=the-east-bluffs` | Which of Lakefront Metro's five regions you start in (`lakefront-metropolis`, `west-sprawl`, `the-east-bluffs`, `north-ridge`, `the-grand-ravine`), ahead of the onboarding's answer; default: the onboarding's, else Lakefront Metropolis. It only says where to stand: `?map=lakefront` chooses the map (see The surveyed map) |
| `?time=17` | Start hour (default 17:00, golden hour) |
| `?day=24` | Real minutes per simulated day |
| `?scale=1` | Base pixel ratio |
| `?seed=1337` | World seed |
| `?shadows=0`, `?post=0` | Caps that apply at every quality tier |
| `?tracks=0` | Turns the fixed track network off: AI cars take random street-hopping routes, and there are no trains, drones, planes, VTOLs or ferries (default: on; see Vehicles) |
| `?players=1`…`4` | Local split screen: one viewport per player (default 1; see Split screen) |
| `?cinema=0` | Turns the cinema camera off: every frame is drawn, no motion blur, ACES tone mapping (see The cinema camera) |
| `?ragdoll=0` | Turns the balance machine off: no pedestrian is ever promoted to a physical body (default: on; see The balance machine under The ethical kernel) |
| `?rigs=capsules` | Draws a fallen pedestrian's physical rig as grey capsules in place of their figure (default: their own body wears the rig) |
| `?audio=0` | Start with the soundscape muted |
| `?speakers=2` | Play through two channels even where the sound output has six or more. Absent, such an output is driven as six speakers and every other output as two. Decided when the sound starts (see Spatial audio, Six speakers) |
| `?speaker=small` | Voice the sound for a small speaker (a phone's or a tablet's own): its lows are cut and its level lifted. The default on Android and iOS (see Spatial audio, Loud enough to hear) |
| `?speaker=full` | Voice the sound for headphones or full speakers: no cut, no lift. The default everywhere else, and what headphones on a phone want |
| `?sound=full` | Play all of the city's sound whatever the device. The default everywhere but Android (see Spatial audio, Light enough to play) |
| `?sound=light` | Play a lighter version of it: fewer cars and people with a voice of their own, no echoes, a short room. The default on Android |
| `?sound=least` | Play the least that is still a street: two cars, one bed of the crowd, no room |
| `?soundcheck` | Open the sound check over the city as it starts, on a first visit too (the onboarding and the first walk wait for the next one): a beep played four ways, a question after each, and a report of what the device says. Closed, a Sound check button on the HUD opens it again (see Spatial audio, Sound check) |
| `?output=steady` | Ask the browser for the steady kind of sound output, the one a video's sound takes. The default on Android (see Spatial audio, Fast and steady outputs) |
| `?output=quick` | Ask the browser for the fast kind of sound output. The default everywhere else |
| `?captions=0` | Start with the closed captions off (`captions on` turns them on; see Spatial audio) |
| `?contrast=high`, `?contrast=normal` | High contrast for every card for this visit, or none even where the system asks for more (default `auto`: the operating system's own switch; see Accessibility under Onboarding and the spatial HUD) |
| `?vision=protan`, `deutan`, `tritan` | A colour-vision filter over the finished frame for this visit (`none` turns a kept one off) |
| `?ui=150` | The text size of every card for this visit: 100, 125, 150, 175 or 200 percent (another number goes to the nearest step); in a window larger than 1,920 by 1,080 px it multiplies the screen's fit (see Accessibility) |
| `?captions=large`, `?captions=huge` | The caption strip's size for this visit |
| `?dwell=1`, `?scan=1` | The dwell click, or single-switch scanning, for this visit (`0` turns a kept one off; see Accessibility) |
| `?pad=left`, `?pad=right` | A one-handed pad layout for this visit (`both` restores the two-handed one; see Accessibility) |
| `?announce=0` | No screen-reader lines of the district, vehicles, seats and toasts for this visit (see Accessibility) |
| `?fade=0` | Every panel and control at full strength for this visit: the quiet screen off (`1` turns a kept off back on; see The quiet screen under Onboarding and the spatial HUD) |
| `?lang=fr` | The page's language for this visit: `en`, `fr`, `es`, `pt-BR` or `de` (`?lang=auto` follows the device over a kept choice); not kept (see Languages) |
| `?haptics=0` | Start with the controller's rumble and the phone's vibration off: the guardrails' feel and a check's tap (`haptics on` turns them on; the triggers' resistance stays; see The operator's progression) |
| `?boot=tty` | Track B: the Ring-0 console alone, full screen, with no canvas, no engine, no WebGPU, no physics worker and no audio; `operator unlock`, then `ask <words>`, talks to Sloane through the page's own model router; `boot gui` reloads the city (see Ring-0 console) |
| `?tutorial=1`, `?tutorial=0` | Sloane's first walk, the first-run tutorial in six stages that ends when the console opens on its last stage (or at the console's exit program, from any stage): `?tutorial=1` opens on it (again, after a pass), `?tutorial=0` keeps it away for this visit; `?onboarding=0` keeps it away too (see The first walk) |
| `?profile` | GPU timestamps |
| `?debug` | Exposes `window.__SIM__` test hooks; off by default |

## The city

`01_Initialize_World/city.ts` generates the whole city from the world seed: a 640 m grid of 16 × 16 blocks on a
40 m street pitch, one road network the traffic, the crowd and the physics all share. No map data is imported and
no real building is copied. The districts have generic names, and the HUD shows the one you are in:

- **Downtown** (the Financial District at the centre, then Midtown, the Civic Centre, the Market Quarter and
  Lakeshore around it): towers rising toward the centre, in curtain wall, stone, brick and metal panel.
- **The Heritage Quarter** (the four western columns): a southern-Ontario main street. Its two- to
  four-storey limestone and brick rows are built to the sidewalk, with cornices and some mansard roofs, and
  its sidewalks are brick pavers. A stone church has a stepped spire (48 m); a brick mill has a 40 m chimney.
- **The Lakefront** (the southern rows): mid-rise condominiums over shops, then a row of parkland with trees and
  the odd pavilion. Past the last street, a paved promenade with trees and lamps runs along a seawall, and a
  pier runs 80 m out over the lake.
- **The lake.** Water ripples from the shore to the horizon. The seawall and the pier's railings are the edge of
  the physics world: you cannot walk into the lake, but you can step onto the pier's deck (0.3 m, one step up)
  and walk to its end.

Streets run the full grid; the crowd walks every sidewalk and stops short of the water.

**Sixteen indoor workplaces** (`01_Initialize_World/interiors.ts`). Sixteen downtown lots, one in each sixteenth of
the inner downtown (four columns of lots by four rows, chosen from the world seed), have their ground floor hollowed
into a room you can walk into: glass walls, a 4 m doorway on one street, a ceiling that carries the podium and the
tower above, and furniture. One room per kind, in this order, and the order is the kind's id (the crowd's station
slots, the shader's room slots and the console's `rooms` all count by it): 0 a dexterous robotics and manipulator lab,
1 an automated fulfillment and forklift warehouse, 2 a Tier-4 server vault and cooling plant, 3 Lakefront Metro
operations and dispatch, 4 an air traffic and drone swarm control tower, 5 a commercial culinary and automated prep
line, 6 a precision CNC and cleanroom micro-fab, 7 a civic architecture and digital twin studio, 8 an autonomous fleet
maintenance and battery swap bay, 9 a vertical hydroponic greenhouse, 10 a materials testing and acoustics chamber,
11 an emergency response and disaster recovery sim centre, 12 a financial and smart-contract clearing floor, 13 a
biomedical prosthetics and gait calibration lab, 14 a renewable microgrid and substation control room, and 15 the
Sanctuary, a Ring-0 executive console deck (a room; the First Law's Sanctuary in `07_Execute_Actions/sanctuary.ts`
is unrelated). Every room has eight workstations in two rows; a share of the GPU crowd (one pedestrian in about 205,
never fewer than one in eight) is dealt one of the 128 stations and works there in shifts of 5 minutes in every 8,
walking the streets to the doorway, in to the station and back out; the HUD's "At work indoors" counts them and the
minimap draws the rooms. Lakefront Metro gets the same sixteen rooms, shared out with its shops and homes over all five
of its regions (`region/placement.ts`; see The surveyed map), and its crowd works in those that stand in its street
window. For
another thread (a swarm that sends people to work), the engine keeps the rooms as two flat tables, built once:
`window.__SIM__.engine.workplaceTable` (with `?debug`) is a `Float32Array` of 16 rows of 8 floats, `kind, x, y, z,
doorX, doorZ, doorYaw, stations` (row *i* is kind *i*; `kind` is −1 and the rest 0 where this map has no such room;
`x, z` the lot's centre and `y` 0, the floor, in engine metres; `doorX, doorZ` the doorway's centre on the wall's
outer face; `doorYaw` the heading from the doorway into the room, `atan2(x, z)`, forward being `(sin yaw, cos yaw)`),
and `engine.stationTable` 128 rows of 4, `x, y, z, yaw`, row *r × 8 + s* being station *s* of kind *r* (the crowd's
own station slot); `WORKPLACE_TABLE` and `STATION_TABLE` in `interiors.ts` spell both layouts out. The console's
`rooms` lists the same rooms as text. Verified in Node: every layout's stations stand clear, every route leg is
straight and clear, anyone let go indoors walks out of every room, 500 jostled walkers commute 5,000 steps through
no wall and no desk, the tables agree with the rooms; unverified from the cloud (no GPU): the ten new rooms and their
workday on screen.

### Night lighting

After dark the street lamps nearest you carry real light (`01_Initialize_World/cityLights.ts`): warm sodium from the
head of the pole, over the asphalt, the sidewalk, the people, the cars and the facades under it, 28 m around each
lamp. How many are lit is the quality tier's (Autoscaling): 32 on Minimal, 64 on Low, 128 on Medium, 192 on High, 256
on Ultra and 384 on Peak, the nearest first, which at the city's eight lamps a block reaches about 45 m around you on
Minimal and 155 m on Peak; beyond the farthest lit lamp the ground shows the painted pools it always did, and a lamp is
lit by its light or by its pool, never both. The same lamps light Lakefront Metro, whose lamps stand along every street
of its map, so the lit ones are the nearest to you wherever you walk (chosen from the lamps in 40 m cells,
`cityLights.ts` `LampIndex`, the same lamps a sort of all 23,000 would choose). Its ground beyond their reach is lit by
paint too, all over the map, from a picture rather than from the grid: the whole map seen from above, a texel every
two metres (1304 texels a side, about 9 MB on the graphics card with its smaller copies, on every device), baked once
at boot from what stands there (`01_Initialize_World/region/paintedLight.ts`) and read by the lawn, the pavement, the
asphalt and the road markings with one texture sample. It holds the pool under
every lamp's head (the spread of a point of light at the head's height: half at 4.5 m, an eighth at 10 m, gone at
16 m, so a crossing between eight lamps is lit and the middle of a block is not black), the light every glazed ground
floor spills on the ground before it (shopfronts, and the glass round every room, shop and home, out to 10 m), and the
lit floor inside every room, shop and home. A street the map left out has no lamps and no pool. The coarser texel never
shows as a dark line at a facade's foot or round a room's glass: each building's light runs a texel into its own walls,
where nobody sees it, and every lot's glass lies on a texel's centre; a workplace's floor drops the glass's spill and
its own painted light while its ceiling fixtures are lit, so no painted rim lies inside its glass (the spill comes back
across the doorway's threshold, and a street lamp's pool still reaches in through the glass, as its real light would).
In Lakefront Metro a
lamp's light, real or painted, goes with its pole: past the prop reach (Autoscaling) the pole folds into the street and
its light and pool fade with it, round each split-screen viewport's own head, so no light lies under a lamp that is not
drawn. Every indoor workplace
(the city's sixteen glass-walled ground floors, and a region's) has four ceiling fixtures under a white tile ceiling, a
luminaire panel over each, on by day and by night. The
lights are clustered: a compute pass sorts them into a grid of view cells once a frame and each pixel reads the few
lights of its cell, so the tier moves the count without recompiling a shader, and dusk costs no hitch. A lite profile
builds none of this: every lamp is an emissive head over its painted pool, a region's rooms are lit by their painted
floors (the city's by the sky), and the night's fill gains the glow of a lit city (`world.ts` `CITY_GLOW`), since
paint lights only the ground it is on. Under a headset the lamps go back to emissive heads over their pools while the
headset presents.

### Sun shadows

The sun (and the moon after dark) casts shadows from two cascades (`01_Initialize_World/sunShadow.ts`, three's
cascaded sun light): a near cascade fitted to the first stretch of what you see (about 32 m on Medium, 42 m on High,
62 m on Ultra and Peak) with fine texels, and a far one fitted to the rest out to the tier's distance (Autoscaling:
120 m on Medium, 160 m on High, 240 m on Ultra and Peak), with coarser texels nobody can tell apart that far off; the
far cascade fades out over its last tenth instead of ending in a line, as the one fixed box around you used to eighty
metres out. Whichever way you face, buildings up to 320 m toward the sun still cast into what you see, so a tower's
long evening shadow does not come and go as you turn. The two are drawn side by side in one
atlas (1024 texels a cascade on Medium, 2048 on High, 4096 on Ultra and Peak: 16, 64 and 256 MB of graphics memory),
fitted and snapped to whole texels every shadow pass so they do not crawl when you turn your head. The penumbra is a
disk of taps rotated per pixel (5 on Medium, 8 on High, 12 on Ultra, 16 on Peak, each a hardware depth comparison),
whose count and radius are numbers the tier writes: a tier change moves them without recompiling a shader, like
everything else the tiers touch. Below Medium (Low, Minimal and Lite) the sun draws no shadows. How the shadows look on a real graphics card
is unverified: the pictures behind this were drawn by the software adapter.

The fixed track network (`06_Make_Decisions/tracks.ts`) is laid over the grid from the same seed: 64 right-turn
rings for the cars, one round each 2 × 2-block cell; one elevated train loop on a deck 9 m over the median of the
two arterial streets, with four mid-block stations and guideway columns at the kerb; drone corridors at 40 m and
46 m over the 4 × 4-block face rings; one plane racetrack at 400 m; and two VTOL routes along the avenues at 75 and
85 m, each calling at four rooftop pads. See Vehicles. Lakefront Metro's street window gets the same network laid over
its own streets, and a transit map besides (`region/transit.ts`: zebra crossings, paved plazas, a ferry pier and a
STOL strip; see The surveyed map).

### Anti-aliasing

Every tier with the post chain (Low and up) smooths edges with FXAA, on the finished picture. On a computer with the
most room to spare the scene is also drawn **4x multisampled** before any of that: four depth and coverage samples a
pixel, averaged as the scene is finished, so thin things (lamp poles, mast arms, signal poles, roof edges) stay whole
farther into the distance instead of breaking into dashes, and edges crawl less as you turn. Who gets it by itself: a
computer the device profile starts on Ultra, which means a recent separate NVIDIA card, or an AMD Radeon RX or Radeon
Pro where the browser names the card (stock Chrome, Edge and WebView2 give only the vendor and architecture, so an AMD
card starts on High there and needs `?msaa=1`), with 8 or more processor threads and, where the browser says, 8 GB or
more of memory, on a screen of up to 2560 × 1440 drawn pixels (`?scale` counted). Anyone else can ask for it with
`?msaa=1`; `?msaa=0` turns it off. Phones and the lite profile never draw it, whatever the address says.

- **Decided once, at start.** The sample count is part of every scene shader's pipeline, so changing it while you play
  would rebuild all of them: the tiers never touch it, and a reload with `?msaa` changes it. If the browser refuses
  the multisampled scene at start, the post chain is built again at one sample and the city starts without it rather
  than not at all (the browser's developer console says so).
- **What it costs.** Four samples a pixel of colour, motion and depth: about 150 MB more graphics memory at 1080p on
  High or Ultra, about 270 MB at 1440p (about 420 MB on Peak, which draws 1.25 times the resolution on each side), and
  a share of each frame the governor measures as it measures everything else. It is not taken away tier by tier: the
  narrow automatic rule is the safeguard. With one player, Minimal draws without the post chain and so without the
  samples, unless ghost view is on (which keeps the chain, and its samples, running).
- **Split screen** has no post chain, so with `?msaa=1` (or on a computer that would get it by itself) the renderer's
  own picture is drawn 4x multisampled instead, every view in it. The renderer keeps that for its life, so split
  screen keeps the samples at every tier, Minimal included; `?post=0` turns them off. It has no one-sample fallback: a
  browser that refused it would fail the start like any other refused first frame.
- **What it does not do.** The samples are averaged in linear light before the film curve, so a bright lamp's edge
  stays hard and a thin dark pole against a bright daytime sky keeps only part of its contrast (it reads as a faint
  continuous line). Edges a shader draws (road markings, rain mode's glyphs, the code dissolve) are not multisampled.
  Under the cinema shutter the motion at a silhouette is averaged too, which can leave a faint halo on something
  moving fast. The headset has no anti-aliasing, and neither do `?post=0` and Minimal with one player. How it looks
  and what it costs on a real graphics card is unverified: the pictures behind this were drawn by the software adapter.

### Ambient occlusion

On Ultra and Peak the post chain darkens the places light does not reach: the foot of every wall, a doorway's
reveal, the gap under a bench or a parked car, the kerb's step, a person's feet on the pavement. It is three's
screen-space ambient occlusion: from the scene's own depth, at half the resolution, each pixel looks at the surfaces
within a metre and a half around it (12 places on Ultra, 16 on Peak), and a blur that stops at edges smooths the result. Below
Ultra its passes are skipped.

- **Who builds it.** Every computer, unless the address says `?ao=0`; building it costs two small shaders at start
  and two one-channel pictures at half the resolution (about 1 MB at 1080p). Phones and the lite profile never build
  it, and neither does split screen, which has no post chain.
- **What it costs.** On Ultra and Peak, three passes at half the resolution every drawn frame, counted in the frame
  time the governor watches and in the GPU time it judges Peak by (so a card that only just earned Peak before may now
  stay on Ultra). It costs the same under open sky as facing a wall: three leaves the sky out of the work only with a
  conventional depth buffer, and this city's runs the other way (the far plane is 0), so the sky's pixels are worked
  out too (they come out unoccluded, every place they look at being sky). Below Ultra, nothing but its two small
  pictures kept in memory.
- **No tier change recompiles anything.** The tier sets its number of places, its strength and whether its passes
  run; nothing else about it changes while you play. It adds nothing to the scene's own drawing: the scene pass
  writes exactly what it wrote before (the shape of each surface comes from the depth), so the city's shaders are the
  same with it or without it, and it works the same with 4x anti-aliasing (it reads the first of the four depth
  samples, as the sun shafts do).
- **Where it holds back.** Bright pixels keep their light (a lit window, a lamp, a signal: they are light sources, not
  creases), it fades out between 60 and 300 m so the haze stays clean, it fades where the cinema shutter smears the
  picture, and rain mode turns it off. The console's `set shaders.ao.strength` scales it from 0 to 1; at 0 its
  passes are skipped, as below Ultra.
- **What it does not do.** It darkens the finished light of a pixel, the sun's and the lamps' included, not only the
  light bouncing around the street, so a sunlit crease is darker than it would be in life (masked on bright pixels,
  and in keeping with the city's look). It knows only what is on screen: something off screen or hidden behind
  something else occludes nothing. The shapes it sees are flat (no bump detail), the half-resolution result can crawl
  a little on thin things when you turn slowly, and the network ghosts darken what is behind them like solid things.
  How it looks and what it costs on a real graphics card is unverified: the pictures behind this were drawn by the
  software adapter, which cannot measure speed.

### Storefronts

Five ground floors in the city are shops (`01_Initialize_World/storefronts.ts`), placed from the seed on lots no
workplace has: **Verrin & Vale Tailors** in the northern downtown rows, **Bio-Frame Prosthetics Atelier** in the
southern downtown rows above the lakefront, **Escapement Row Horology** within two blocks of the Financial District's
centre, and on the lakefront row, facing the lake, **Aethelgard Ink Studio** in its western half and **Lintel & Lumen
Design House** in its eastern half. Each is a glass-walled room like a
workplace, with a counter and a mirror at the back and its own fixtures: mannequins and rails at the tailor, chairs at
the tattoo studio, gait rails at the atelier, display cases at the watch shop, and seven scale models of the city's
homes on plinths at the design house. The minimap draws their floors in amber. Pedestrians walk past them, not in.

Lakefront Metro has the same five shops, one in each of its five regions (`01_Initialize_World/region/placement.ts`,
with its workplaces and homes; see The surveyed map): every doorway on a two-way street with a sidewalk, never on the
landmark's lot, a ravine's floor or in the lake. Each lot is hollowed as a workplace's is
(`regionWorld.ts` `hollowLots`): what stood there is put out of sight, the ceiling slab takes the podium's height and
finish, a tower that stood on the podium is carried on the slab, and the floor and the forecourt are paved. The
physics worker is handed the same lots and builds the same glass, so a car left in a shop puts its driver down clear
of it. A region shop's card names the streets it stands on, not a city arcade. The surveyed region has no street
window, and no shops.

On foot inside one, the HUD shows **Browse** and the shop's name. E, B, the pad's south face button or a tap on that
chip opens the shop's card (`07_Execute_Actions/StoreCard.tsx`); near a car, E keeps opening its door, and B still
opens the card. While the card is open you stand on the fitting spot facing the door, and the camera leaves your head
to circle your body slowly (the mirror), so what you wear shows; the sound stays at your head. The ink studio's mirror
comes in closer, to 1.4 m instead of 2.6 m, lower and aimed a little higher, so a tattoo on a hand, a forearm, the
neck or the nape is about twice as many pixels across (`storefronts.ts` `SHOP_ORBIT`). In a network room the
card opens without the mirror (the room did not make the step onto the fitting spot). Esc, × or Done gives the eye
back. Every line lists
its level and its price. **Try on** wears it on your body until the card closes. **Buy** takes the credits and wears it
at once. An owned line you are not wearing has **Wear**. What you bought and your balance live in your operator
record (the progression engine's, kept in this browser), so the console's `progress` and the card agree.

- **Credits.** The card's purse line is your operator level and civic credits. A new operator starts at level 1 with
  150 credits, enough for a first-floor line such as the silk tie; the city's work earns more (see "The operator's
  progression"). A purchase goes through the progression engine's purchase gate, which takes the price and sets the
  line's unlock bit in the same saved record or changes nothing (`07_Execute_Actions/shopkeeper.ts` `progressionPurse`
  over `progress.ts` `pageProgress`): worn lines at look 512 and up, furniture from 0, homes 0 to 6. A line above your
  level says which level it needs; one you cannot afford says how many more credits.
- **On sale now.** The tailor's six overcoats, seven contrast trims, seven scarves and a silk tie; the atelier's smart
  eyewear, tinted hearing processor and four limbs (a brushed-titanium right arm, a matte carbon-fibre left arm, a
  carbon-fibre right lower leg and a skin-matched silicone left leg, each setting the wardrobe's Prosthetic and
  Prosthetic finish rows; the wardrobe sets any limb, side and finish at no cost); the watch shop's leather briefcase,
  its two watches (the steel three-hand and the tourbillon chronograph), its rank lapel pin, its folding umbrella and
  its acoustic headphones (the wardrobe's over-ear pair); the ink studio's
  twelve forearm designs (each the wardrobe's design of the same name on the **Left forearm**, worn with the sleeves
  rolled so it shows) and its two inks (gold leaf and luminescent, each setting the wardrobe's tattoo Ink alone). A
  design a look would hide says so under its name: "A coat keeps its sleeves down", or "Covered by the limb" for a
  prosthetic left arm (`storeCatalog.ts` `coverHint`). Trying an ink on a look with no
  tattoo showing puts the olive branch on your left hand for the mirror (or on the first zone nothing covers: past a
  prosthetic arm, the cup or a turtleneck), so the ink has something to colour; buying it sets
  the ink alone (`storeCatalog.ts` `previewItem`). Every line is on sale: the umbrella and the headphones, the last two
  on order, went on sale when the wardrobe gained their slots (a line that needs a slot the wardrobe lacks is listed as
  on order, with no button). Four of the studio's designs carry names that say what each draws (the braided rope band, the
  scalloped arc band, the compass rose and Euler's identity circle); their ids and the bits a purchase sets are as
  they were. The design house's seven property
  deeds (level 1 to 20, free to 4,500,000 credits) and its nine furniture lines (level 2 to 10, 1,100 to 22,000
  credits) are on sale (see Homes and Furnishing). A furniture line you own says **Place it at home (B)**, and so does
  the line the card says when you buy one. A deed whose price would leave you less than the cheapest furniture on sale
  says so on its row ("Leaves 900 cr, less than any furniture"); the free loft never does.
- **Bought is unlocked.** What a shop sells is locked on your own look in the wardrobe card and at the console until
  you buy it there (see "Shop locks" under The character customizer); buying it opens it at once, on the card too.
  The atelier's limbs, glasses and hearing aids are never locked.
- **Limits.** Putting on a headset closes the card. A pad has no B,
  so near a car the pad's south button opens the car's door and the card opens from the chip (a click or a tap).

### Homes

Seven more ground floors in the city are homes (`01_Initialize_World/properties.ts`), placed from the seed on lots no
workplace and no shop has, with dice of their own, so the workplaces and the shops stand where they always did. Each
home has one deed, sold at Lintel & Lumen Design House:

- **Metro-Line Micro-Loft** (level 1, free) beside one of the elevated loop's four stations, its doorway toward the
  loop's street.
- **Midtown Brownstone** (level 3, 4,000 credits) on the downtown column next to the Heritage Quarter, its doorway west
  onto the street between them.
- **Pierside Timber Loft** (level 6, 18,000 credits) on the lakefront row beside the pier, facing the lake.
- **Lakefront Glass Villa** (level 14, 320,000 credits) near the middle of the lakefront row and **Sovereign Lakefront
  Estate** (level 17, 1,100,000 credits) at its eastern end, both facing the lake.
- **Crown Spire Sky-Mansion** (level 20, 4,500,000 credits) at the foot of the tallest headquarters tower no one else
  has, and **Crimson Tower Penthouse** (level 10, 75,000 credits) at the foot of another tower near the centre, at
  least two lots away. In the city each also has a sky floor up its tower (the card says how far up). Inside the
  home, the card's **Go up** takes you there, visitor or owner, and **Go down** brings you back inside the doorway.
  The ride waits outside a network room and out of a car.

Each home is a glass room built like a shop, with the ceiling slab in the building's own finish. The grander the home,
the deeper the room: a solid wall stands behind a smaller one, so the Micro-Loft is 9.3 m deep and the two grandest
24.9 m, all of them 24.9 m wide. Two concrete planters stand in every doorway: a person walks between them, and no car
fits. Anyone can walk into any home, in either map and in a network room. The minimap draws a home on sale as a
light outline and one you own filled in green.

A sky floor is a 15.6 m square room with clear glass on all four sides, which you see through and cannot walk
through, under the tower's own slab. You furnish it like the home below, with its own 16 pieces and caps, its own
floor finish, Rest and Staff. Its walls are its windows, so the Walls tab has nothing to finish. A deed you do not own
shows a staged floor.

Lakefront Metro has the seven homes too (`01_Initialize_World/region/placement.ts`), at least one in each of its five
regions, each set where its name says it stands as far as the map allows (a tower's foot downtown, the bluffs, the
shore, a hub's podium on the ridge), and hollowed the same way. A home's name still does not promise a view of the
lake or a tower there, and no home there has a sky floor; a map with too few lots has fewer homes, and the surveyed
region has none. A region home's card names the streets it stands on.

On foot inside a home, the HUD shows **For sale**, the home's name, its level and its price, or **Furnish** and the
name of a home you own. E (unless a car is in reach), B, the pad's south button (with no car near) or a tap on that chip opens the
home's doorstep card (`07_Execute_Actions/HomeCard.tsx`): the name and the address, a line about the home, its level
and price, **Buy** (**Claim (free)** for the Micro-Loft) or the reason the purchase gate refuses, and your purse; once it
is yours the card says **Yours**. While the card is open you stand still: the game's keys rest, the touch controls step
aside, and the pad's presses and its walking stick move nothing (the other stick still looks around). Esc, B, × or Done
closes it; leaving the home, putting on a headset or opening the console closes it too, and it does not open in a
headset or under the console. On a pad, move to Done with the d-pad and press the south button. In split screen the
card is player 1's, and only player 1's pads move through it; while an agent's city action waits for your OK, the pad
answers that card instead.

- **Buying.** A deed bought on a doorstep or at the design house is the same purchase, through the one shopkeeper, kept
  in the same browser record (homes are property bits 0 to 6). Each deed's row at the design house also says where the
  home stands: its address, then how far and which way it lies from you (for example "9th Ave & 12th St, 330 m west").
- **Visit and Go home.** Each deed's row has **Visit**, or **Go home** once you own it: it puts you on the sidewalk in
  front of the home's doorway, looking in, and the shop's card closes as you leave the shop. A home that stands in the
  city but not in this map says so, and its button stays off.
- **In a network room** Visit and Go home are refused ("not in a shared room: walk there"): the room replays the steps
  it saw and would put you back where you were. Walk there instead; the doorstep card still opens.
- **What a new operator can own.** At level 1 with 150 credits you can claim the Micro-Loft for nothing at once.
  The Brownstone (level 3, 4,000 credits) and the rest say which level they need ("needs level 3", 6, 10, 14, 17 and
  20) until your progression gets there, then how many more credits. Deeds are bought through the same progression
  purchase gate as the clothes, and so is the furniture (see Furnishing).

### Furnishing

The card that opens inside a home you own is where you furnish it (`07_Execute_Actions/HomeCard.tsx`): on a wide screen
at the right, on a phone a sheet over the lower half, so the room stays in view above it. The camera leaves your head
for a point under the ceiling a few metres from the cursor, looking down at it, and your look comes back when the card
closes. In a network room the card shows the deed instead, with the reason ("Furnishing waits until you leave the
shared room: it replays your walk and does not know your furniture"), and resting waits too; a rest already taken
keeps applying there. The card switches to furnishing by itself once you leave the room. Walking out of the home or
putting on a headset closes the card.

- **Five tabs, six in a home with a sky floor.** **Furniture** lists Lintel & Lumen's nine lines: the executive desk,
  the six-screen console, the holographic city table, the sectional sofa, the bookcase, the espresso and juice bar, the
  grand piano, the hydroponic green wall and the agent workstation. A line you own says how many stand in this room out
  of its cap ("2/6 placed"); one you do not says its price and offers **Order**, through the same purchase gate as the
  design house, or says why the gate refuses ("needs level 3"). A line is bought once and serves every home you own.
  **Floor** (polished concrete, oak boards, limestone) and **Walls** (glass, exposed brick, oak panelling, limestone,
  board-formed concrete, blackened steel) are free. **Rest** is a rest at home (below). **Staff** posts your own agents
  at the agent workstations standing here (below). **Tower** says how far up the sky floor is and rides there or back
  (Enter, Space, the pad's south button or the button).
- **Rest.** The Rest tab says what a rest gives here, or why not now, and, in a home whose deed can add to checks, how
  many kinds of furniture stand there. Enter, Space, the pad's south button or the **Rest** button rests: a hero point
  (up to three), a new round, and a bonus on the next 30 checks, said under the plan ("Rested: hero 2 of 3, a new
  round, and +2 to every check for the next 30 checks"). The bonus is the lower of two: the home's, by its deed's
  level (+1 from a level 3 deed, +2 from 9, +3 from 17, so the Micro-Loft gives none, the Brownstone and the Timber
  Loft up to +1, the Penthouse and the Villa up to +2, the Estate and the Sky-Mansion up to +3), and its comfort's, by
  how many different lines stand in it now (+1 from one kind, +2 from three, +3 from five; copies of a line count
  once, and a piece not placed here or picked up and in hand does not count until it is put down). While a rest lasts
  another waits for its 30 checks, unless a home gives a higher bonus, which then takes its place; a rest that gave no
  bonus runs its 30 checks too. Every check counts, at the console or in the city; a refused check and a hero point's
  reroll do not. Nothing runs down with time or while you are away, and a reload keeps it. Resting is offered exactly
  where furnishing is: inside a home you own, on foot, out of a headset and out of a network room.
- **Staff.** The Staff tab posts your own agents (the wardrobe card's Agents tab) at the agent workstations standing
  in this home. It shows your agents as a row of buttons, the chosen one pressed, each with where that agent is under
  the name: Free, Workstation 2 (one here), another home's name, or Workstation moved or put away, and "· out with
  you" while hired. Under them, **Workstations here** lists this home's workstations, numbered in reading order (back row
  first, then left to right), each with who stands at it ("Workstation 1 · Mara", or "· Nobody"); a screen reader
  also hears its column and row. Choose an agent (Q / E, the pad's shoulders, or a tap) and move the cursor onto a
  workstation, or tap its row in the list; the line under the plan says which workstation it is, who stands at it,
  and what Post would do (off a workstation, which agent is chosen). Then press Enter, Space, the pad's south button
  or **Post** (or tap the workstation or its row again). From then on they stand at that workstation, in their body
  and their top's colour, at their height, facing its screen, in every visit, until you stand them down (Delete,
  Backspace, X, the pad's west button or **Stand down**). The plan marks each posted agent with a violet disc and
  their initial, faded while they are out with you, and in this tab a screen reader hears how many of the
  workstations here are staffed.
  Workstations turn in the Furniture tab (Rotate says so here). Posting and standing down work exactly where
  furnishing does.
  - Posting an agent who is posted elsewhere moves them, and the line says from where ("Mara is at workstation 2 now
    (moved from workstation 1)", or from another home's name). Posting at a staffed workstation frees whoever stood
    there.
  - An agent you have hired steps away from the workstation while they are out with you, and is back once you part.
  - A posted agent is only drawn. They are not a body in the city (you can walk through them), do not walk, earn
    nothing and do no work. Staffing changes no check, no rest and no credit.
  - Who stands where is saved in this browser by the agent's name (`civic-simulation:staff:v1`). A post is kept while
    its workstation is moved or put away or the deed is not yours, and the agent is back when a workstation stands in
    that place again; picking up a staffed workstation in the Furniture tab says who waits for it. Renaming an agent
    keeps their post; forgetting an agent lets their post go, so a new agent given that name starts free. If a newer
    version of the city saved who stands where, this page shows nobody posted and never writes over it: Post and
    Stand down ask you to reload the page. Staffing is not on Undo; Stand down undoes a post.
- **The plan.** Under the tabs is the home's floor plan, 32 cells of 0.78 m across: the back wall at the top, the
  doorway at the bottom under an arrow, only this home's own rows (a shallower home has a shorter plan), and the cells
  in front of the doorway hatched, since nothing ever stands there. Each piece is drawn in its finish's colour with
  its initial, a workstation's seat is dotted, and anyone standing in the home is a dot. The cursor carries the piece
  in hand, green where it fits and red where it does not, and the line under the plan says why: "Something is already
  there", "Keeps the doorway clear", "Goes against a wall" (the bookcase, the bar and the green wall stand against a
  wall), "3 of these is the most for one home", "16 pieces is the most a home holds", "You are standing there", "Would
  cut off part of the room", "Would block a workstation's seat" or "Not yours yet: Order it". The room shows the same
  piece as a ghost where it would go.
- **Placing.** **Place** puts the piece in hand down where it fits. On a piece already placed, with nothing picked up,
  it picks that piece up: it leaves the home and goes with the cursor until you place it again. **Remove** takes the
  piece under the cursor (or the one picked up) out of the home. **Rotate** turns the piece in hand a quarter.
  **Undo** takes back the last edit, up to 20, putting a piece picked up back in hand. Closing the card, or taking
  another piece in hand, with a piece picked up puts it back where it was. **View** turns the camera a quarter round
  the cursor. Enter and Space are Place, also after a click on one of the card's buttons; a button you reach with Tab
  takes them as buttons do.
- **Saved in this browser.** Every edit is saved at once in this browser (`civic-simulation:home:v1`), and the pieces
  are solid: you walk round them. A piece cannot go down where someone playing on this screen stands, and one placed
  over a player who is still there turns solid once they step off. The room
  is never closed off: the cells in front of the doorway stay free, and a piece that would cut off part of the room
  or a workstation's seat is refused. A saved piece whose line is no longer yours, or that no longer fits, is listed
  as **Not placed here** with **Clear**, and comes back when it fits again.
- **Show homes.** A home on sale is furnished as a show home, solid like any other. It empties when the deed is
  bought: the new owner starts with a bare room in the home's own finishes.
- **In a network room** every home keeps its floor and walls, but no furniture is drawn or solid, and nobody stands at
  a workstation: the room replays the walk it saw and knows nothing of the furniture.

| Furnishing | Keyboard | Mouse | Pad | Touch |
|---|---|---|---|---|
| Move the cursor | arrows or W A S D (Shift: four cells) | point at the plan, or click a cell in the room | d-pad, or the left stick (again after 300 ms, then every 120 ms) | tap a cell on the plan or in the room |
| Place, or pick up the piece under the cursor | Enter or Space | left click on the cursor's cell | south (A) | tap the cursor's cell again, or Place |
| Rest (Rest tab) | Enter or Space | Rest | south (A) | Rest |
| Post an agent (Staff tab) | Enter or Space | Post, click the workstation under the cursor, or click its row twice | south (A) | Post, or tap the workstation or its row twice |
| Rotate | R | wheel | north (Y) | Rotate |
| Remove | Delete, Backspace or X | right click on the piece | west (X) | Remove |
| Stand down (Staff tab) | Delete, Backspace or X | Stand down, or right click | west (X) | Stand down |
| Previous / next piece | Q / E | click in the strip | left / right shoulder | ◀ ▶, or tap in the strip |
| Previous / next agent (Staff tab) | Q / E | click the agent | left / right shoulder | ◀ ▶, or tap the agent |
| Tabs | 1 / 2 / 3 / 4 / 5 | the tab | left / right trigger | the tab |
| Choose a finish (Floor or Walls) | ← → or Q / E | the swatch | left / right shoulder | the swatch |
| Undo | Z or Ctrl+Z | Undo | View | Undo |
| Turn the camera | C | View | right stick left / right | View |
| Done | Esc or B | Done or × | east (B) or Menu | Done |

H still hides the HUD and `~` still opens the console (which puts the card away). A pad button held as the card opens
counts only from its next press, and in split screen the card is player 1's.

## The surveyed map

The map is becoming a real metropolitan region with fictional names: its streets, buildings, shoreline and water
are surveyed, and every name is invented. Real fictional cities work the same way. The first piece is a
pilot region of 12.1 × 7.8 km: the downtown waterfront, its harbour and islands, 49,620 buildings, 11,141 street runs.
Every build carries it: `dist/index.html` holds the compiled pack (`world/pilot.region.json.gz`, 2.5 MB, as base64,
about 3.4 MB of the file's 12 MB), so the one file plays the region from a disk or a stick with no network and nothing
beside it. The page inflates the pack itself (the browser's own gzip stream); nothing is fetched.

- `?region=on` walks the surveyed region in any build. The default build opens on the procedural city, where the
  traffic, the crowd and the tracks are; the surveyed region has none of them yet (see Not there yet). Lakefront Metro,
  the generated map, has its own (next).
- `?map=lakefront` walks Lakefront Metro instead: a fictitious great-lake metropolis generated from the world seed
  (`?seed`) by `src/01_Initialize_World/lakefront.ts`, 64 blocks (2.56 km) across in the page and 256 (10.24 km) in
  the committed layouts. A massive lake fills the south behind a wandering shore with a harbour; a highly dense
  financial core stands against the water with The Spire (168 floors, 554 m) on the waterfront; deep ravines, meandering
  by fractal Brownian motion, slice the grid from the north to the lake and are crossed only by the arterials' bridges;
  and a suburban grid sprawls north, west and east with transit hubs, nodes of skyscrapers, inside it. Five regions
  under CC0 fictitious names: Lakefront Metropolis (the core and the old city), West Sprawl (its main hub is Transit
  City), The East Bluffs (houses on the cliffs above the east shore), North Ridge (the northern sprawl on its rise) and
  The Grand Ravine (the main ravine and the streets along it). The map is built in a worker while the concierge's
  onboarding talks a first visitor through four one-word questions, and turned into a region pack
  (`region/fromMacro.ts`), so it is walked through the same region path as the surveyed region. Unlike that one it has
  people and traffic: its streets lie on the city's own 40 m pitch, so a **street window** of 16 × 16 blocks around
  where the visitor starts (`region/streets.ts`) is read back from the pack's roads, and the GPU crowd walks that
  window's sidewalks (crowd.wgsl takes the window's corner and, per street segment, whether a sidewalk runs along it and
  whether cars use it, so nobody walks a dropped street or waits at a crosswalk over a pedestrian street), while the
  fleet is seated on rings laid over the window's whole cells (disjoint rectangles whose every side is a car street,
  the zero-jam rule of `tracks.ts` kept). The lamps, trees and signal poles stand along every street of the whole map
  (some 46,000 on Lakefront Metro: `region/streets.ts` `windowFurniture` over `mapStreetGrid`), cut into 160 m tiles
  (`region/propTiles.ts`), and the page draws the tiles within the tier's prop reach of you (Autoscaling: 160 m on Lite
  to 520 m on Peak), each prop growing up out of the street over the reach's last 40 m (`propTiles.ts` `PROP_FOLD`) so
  no pole pops into view; when the tier changes, the reach glides to the new one at 40 m a second (`world.ts`
  `REACH_GLIDE`), so a tier's extra band grows up out of the street or folds back into it rather than appearing at
  once; in split screen each viewport draws the tiles round its own head. Every
  street cars use is two lanes, one each way; a bridge's shore walls are cut for its width. Beyond the window the
  streets are still quiet: no people or cars there yet, though the places and the street furniture stand there (next).
  **Its places are the whole map's** (`region/placement.ts`): the sixteen indoor workplaces, five shops and seven homes
  are shared out over all five regions, every region given a shop, at least one home and at least two workplaces of
  the kinds that suit it (Lakefront Metropolis the executive console deck, the clearing floor, the server vault and
  the digital twin studio round the towers; West Sprawl the robotics lab, the micro-fab, the warehouse and the fleet
  bay; The East Bluffs the prep line, the acoustics chamber, the disaster recovery sim centre and two homes on the
  bluffs; North Ridge the control tower, the gait lab, the microgrid control room and the sky-mansion; The Grand
  Ravine the greenhouse, the operations and dispatch centre and the brownstone). Each
  region's heart is the middle of its tallest cluster; its shop stands within three lots of it with two more places
  near it (within two lots wherever its region has a free one), and the rest are spread at least two lots from every other place, never on neighbouring
  lots, a ravine's floor, the landmark's lot or in the lake. The lots do not depend on where the visitor starts, so a
  place is on the same corner whichever region was chosen. **The visitor starts in the region they chose**
  (`regionWorld.ts` `regionStart`): on the sidewalk across the street from that region's shop, five metres along it
  so no street tree or lamp stands at your shoulder, facing along the street toward the region's heart (the
  metropolis's visitor stands a few blocks from The Spire, under 300 m on every tested seed). `?place=<slug>` chooses the
  region for one visit, ahead of the onboarding's answer. The HUD's street line leads with the region you stand in
  ("The East Bluffs · street & cross street") and changes as you walk from one into the next. After dark the painted
  light lies under every lamp of the map and lights the floor of every room and shop, wherever it stands (a home's
  floor finish covers the paint on its floor, as it did in the window). Not there yet: the people and the cars still live only in the street window
  round the start, so a place outside it stands on an empty street and has nobody at work in it, and nobody from the
  crowd can be walked out to it. On the fifteen starts of the three tested seeds a start's window holds one to four of the
  workplaces, one or two shops and up to two homes. A window that travels with the visitor is the next step.
  The window has its **transit map** too (`region/transit.ts`, pure: the page and the
  physics worker build it from the same seed, window, craft boxes and bounds): an elevated train loop on the 9 m deck
  round the city's own corridor where every side of it has a sidewalk, else the largest walkable rectangle of the
  window (at least 4 blocks a side), with four mid-side stations and guideway columns at the window's own 3.9 m kerb;
  drone corridors at 40 and 46 m over every walkable 4-block cell; the plane racetrack at 400 m, centred on the window
  and held inside the region, moved by whole blocks off The Spire; VTOL routes between rooftop pads of the window's own
  buildings, in the city's band of 24 to 60 m roofs where the window has them and in a second band over the map's
  towers (roofs of 60 to 140 m, flown between at 150 and 160 m; a window where no four such roofs make a clear loop has none: seed 7's east
  bluffs); zebra crossings on every walkable arm of every intersection, as paint over the asphalt;
  the plaza lots (the hubs' squares) paved at the sidewalks' height; a harbour ferry pier from the lake shore nearest
  the window, 60 m out over the water with railings and a berth platform at its end, the shore wall opened for it
  (no vessel sails yet); and a STOL strip, 300 × 24 m of asphalt with threshold bars and a centreline on the open land
  nearest the window, clear of everything built (the planes keep the racetrack and do not land). No subterranean
  line: a track has one height. `transit.test.ts` proves all of it on fifteen windows of three seeds, the craft to
  the same INV-1 envelopes as the city's. The visitor's answers are saved, so the next visit opens on the same city at the chosen region;
  `?map=city` or `?region=off` opens the procedural city, `?onboarding=0` skips the onboarding (the expert path),
  `?soundcheck` leaves it for the next visit and `?onboarding=1` shows it again. The structural layouts, one JSON file
  per region with an index naming The Spire and
  the hubs, are committed under `world/lakefront/` and regenerated with `node tools/world/lakefront.mjs` (`--check`
  compares; `lakefront.test.ts` fails while they are stale). Every name a map or pack carries passes the CC0 asset gate
  (`src/01_Initialize_World/assets/cc0.ts`), which purges anything naming a gun, rifle, pistol or weapon.
- The pilot build opens on the region, and `?region=off` shows the procedural city instead:

```sh
npm run build:pilot   # dist-pilot/index.html: the same single offline file, opening on the region
```

- **What you get.** You walk first person on the sidewalks of the real street grid. The streets have their surveyed
  widths, lane counts, centre lines, lane dashes and one-way flows. Every building stands at its surveyed footprint
  and height, dressed by the city's facade shader, with windows that follow each wall at any angle. The lake has
  its islands, the harbour its slips.
  - Walls stop you, the shoreline stops you at the water, and the region's edge stops you.
  - The HUD names where you stand ("Harrowmere · Peppergrove Avenue & Orchidknoll Street West"). The minimap draws
    the region's streets, buildings and water.
  - The cinema camera, the kernel, ghost view and the console all run as usual.
- **Every name is fictional.** Streets and water bodies are named by `region/names.ts`. A name is a compound of two
  original word lists, fixed per real name, and never one real name for two streets.
  - A street keeps only its type and direction ("… Street West").
  - The compiler denies every real name the sources hold, plus a list of the region's municipalities,
    neighbourhoods, landmarks and highways (`tools/world/real-places.mjs`). It refuses to write a pack in which any of
    them survives.
  - `pilotPack.test.ts` checks the shipped pack again. "Harrowmere" is a placeholder name for the region.
- **The data and its licences.** Everything comes from open government data that allows commercial use with
  attribution and has no share-alike terms. OpenStreetMap is avoided on purpose: its licence is share-alike.
  - Streets: the Ontario Road Network composite. Water: the Ontario Hydro Network. Both are under the Open Government
    Licence – Ontario.
  - Buildings: Statistics Canada's Open Database of Buildings, under the Open Government Licence – Canada, with
    municipal outlines under the Open Government Licence – Toronto.
  - The statements are in `NOTICE.md` and travel inside the pack.
- **The pipeline** (`tools/world/`, never shipped). The compiled pack is `world/pilot.region.json.gz` (2.5 MB):
  - `fetch.mjs` pulls the streets and water inside a box from the provincial query services.
  - `odb.py` streams one province file of the building database straight out of its remote zip: it inflates while
    downloading, pulls the footprints in the box through the file's spatial index, then deletes the file. The disk
    never holds more than one 0.9 GB file.
  - `compile.mjs` runs the pure compiler (`src/01_Initialize_World/region/`):
    - a transverse Mercator projection to metres, agreeing with the meridian arc to 0.1 mm over 55 km;
    - clipping to the box and simplification;
    - holes grouped into the polygons they pierce (the islands);
    - fictional naming;
    - the real-name check.
- **How it runs.** The region's geometry is built on the page:
  - buildings are merged into 445 tiles of 400 m;
  - streets and sidewalks become ribbons, and water is triangulated.
  The physics worker gets the region's bounds and its 431,461 walls. It lays ground tiles of 200 m over the region at
  once and builds walls as trimeshes of 250 m tiles, only within two tiles of the player, as they move. The physics
  boots in 0.34 s instead of 6 s, and a region of any size would boot in the same time. The Ring-0 audit's
  containment slab is the region's own.
- **Not there yet** (the surveyed region; Lakefront Metro has its street window, above):
  - traffic and pedestrians (the AI drives and walks the procedural grid, so the surveyed region's fleet is empty and
    the crowd it keeps is hidden, kilometres away);
  - the craft (the elevated loop, the corridors, the racetrack and the VTOL pads need a street window: Lakefront
    Metro has them over its window, the surveyed region gets none);
  - room acoustics (a region's walls live in the physics worker, so every voice there is dry);
  - traffic signals, street lamps and trees (the surveyed region has none; Lakefront Metro has them along every street of its map);
  - terrain (the region is flat: no ravines, no bluffs);
  - elevated roads and bridges (the expressway runs at street level, and you can wade the rivers);
  - varied landmarks;
  - an in-app credits screen.
  - On this machine's integrated GPU, boot takes 20–40 s, and the frame rate swings between the Low and High tiers.
    Level of detail and streaming for rendering are the next step.

## Ghost view

`G`, or `ghost on` in the console, shows every physics shape as falling green code over the frame: buildings,
the pier, lamps, trees and signal poles, every car's chassis, and the capsule of every pedestrian within 160 m. The glyphs are
the product's own, 16 strokes on a 3 × 3 lattice. Edges light where one shape meets another or a surface turns
away; everything else dims behind the code. `G` again, or `ghost off`, fades it out.

- **View only.** It draws copies of the colliders' shapes in a pass of their own
  (`07_Execute_Actions/ghost.ts`). It never touches the physics, the kernel or a pedestrian, and it is not in the
  scene the city renders.
- **Sharp under the cinema camera.** It is composited last, over the finished frame: after the 1/48 s shutter,
  the ND, the film curve and FXAA. It writes nothing to the velocity buffer, so it never smears. The city behind
  it still does.
- **Every tier.** It lives in the post chain, so while it is on the chain runs even at the Minimal tier. With
  `?post=0` there is no chain, and `ghost on` says so; the same while the screen is split (see Split screen) and on
  a lite profile, whose boot never compiles the chain (`?lite=0` brings it back; see Autoscaling).

## Rain mode

`M`, or `rain on` in the console, sends binary code falling through the city: streams of green `0`s and `1`s in the
air, each with a bright head and a trail that dims above it, splashing where it reaches the street. The rain is a
particle effect (`01_Initialize_World/rainParticles.ts` and `rainParticles.wgsl`): every glyph is one small quad
that turns to face you, drawn behind a wall and in front of the sky. Under it the city goes dark: every surface
gives up its own colour for a dark tint and a thin green one-metre grid from its own material (`matrixMesh.wgsl`,
bound by `matrixMode.ts`), on the facades, the streets, the lake, the props, the cars and the people, and nothing
falls on a surface any more. A surface still shines as it did, so by day glass reflects the sky. The sky is never
touched: it is drawn as ever. `M` again, or `rain off`, stops the rain and restores every surface at
once.

- **Particles with no memory.** Nothing is stored for a particle and nothing simulates it: the vertex shader works
  out where it is from its number and the clock alone (`rainParticles.wgsl rainGlyph`; `rainField.ts` is the same
  arithmetic on the processor, which the tests hold the shader's constants and branches to). So the mesh is one quad
  and an instance count, with no buffer to fill and no compute pass, and the same rain falls on every device.
- **You walk through it.** The streams stand at fixed places in the world, in a square field that repeats and is
  wrapped round whichever camera draws it, so each view of a split screen has the same streams round itself. A
  stream fades out over the last quarter of the field's radius, and from 2.2 m down to 0.9 m from your eye, so
  nothing appears or disappears at full strength.
- **How a stream falls.** Its head drops a whole number of 0.4 m cells a second, its own speed between 6 and 18 (2.4
  to 7.2 m/s). The glyphs above the head stand still in their cells and are drawn again as another digit now and
  then, so a trail reads as code and not as a smear; the newest is nearly white and the rest fade to green. Where the
  head reaches the street a few bits jump out and fall back (not on the two lightest tiers). High above the street
  the rain follows your eye down to 12 m below it.
- **Scaled by the tier** (Autoscaling), as an instance count and one uniform, so a tier change compiles nothing: 256
  streams of 8 glyphs within 14 m of you on Lite (2,048 particles), 384 on Minimal, 768 on Low, 1,536 on Medium,
  3,072 on High (16 glyphs and 3 splash bits each, out to 49 m) and 6,144 on Ultra; Peak's 12,288 (233,472
  particles) fall twice as dense as Ultra's over the same 64 m. With rain mode off the mesh is hidden and draws no
  instance at all; the boot neither compiles nor draws it, and its one pipeline is built the first time the mode is
  switched on.
- **The two digits** are the product's own two-glyph alphabet, the strokes the code dissolve draws
  (`codeDissolve.ts BINARY_GLYPHS`), evaluated in the fragment shader and softened over a pixel: no font and no
  texture is loaded. The rain is unlit and takes no haze; under the cinema camera a glyph writes only the camera's
  own motion into the velocity buffer.
- **Indoors.** The rain keeps out of the lot of the room you stand in on foot (a shop, your home, a workplace); rain
  in other buildings can still be seen through their glass.
- **One global state.** Both pipelines read one word, `global_state` = (time, rain mode, floating origin x, z),
  defined once (`01_Initialize_World/globalState.ts`): the materials' and the particles' uniform, and the crowd's
  `Params.global` (`03_Spawn_Agents/crowd.wgsl`), so the drawing and the simulation cannot disagree about the mode.
- **Physics.** In rain mode every pedestrian's physics mask drops to the static world's layer alone
  (`crowd.wgsl physicsMaskFor`): the ground still holds them at street level and the lots and the city's edge still
  keep them out of the buildings, while the other pedestrians and the cars pass through them with no push, no
  stagger and no step back. The First-Law sensing is untouched: a car still sees whoever is in its path, and the
  Sanctuary and the kernel run as usual. Cars already pass through cars (`02_Define_The_Rules/collision.ts`).
- **Floating origin.** The surfaces' grid is a `fract()` of the world position, which loses precision far from the
  world's origin. The page anchors an origin at the camera, snapped to whole metres, and the shader lays its grid
  relative to it, so the lines stay where they are as the origin steps.
- **What has been seen.** The browser job draws the rain on a software graphics adapter at Lite (a faked phone) and
  at Ultra with four samples a pixel, and checks that it validates, draws only while the mode is on, and builds its
  pipeline at the first switch and nothing at a second. Its speed and its look on a real phone or graphics card have
  not been measured (nor how long that first switch takes there), and split screen and a headset have not been
  looked at with the rain on.

## Ghost-mode collision

You pass through people, street lamps, trees and signal poles, and they pass through you. Nothing reacts: nobody is
shoved, no pole stops you, and the people keep their line.

- **The street furniture is in the physics world as sensors** (`physics.ts`). Ghost view still shows every pole, and
  a query can still find one, but a pole exchanges no contact. The avatar's controller, a car's wheels, the AI
  drivers' obstacle ray and the ground guard all ignore sensors. A car drives through a lamp as over open road. The
  poles are packed into one compound sensor per 80 m tile (a hundred for the city instead of 4,599 colliders), since
  Rapier's JavaScript side visits every collider after every step: each pole is the same cylinder where it always
  stood.
- **The crowd never sees you as a neighbour.** The avatar is not put in the grid the pedestrians steer by
  (`crowd.wgsl` `binAgents`), so none of them steps aside, falls in beside you, or drifts toward you. Someone you ask
  over still keeps their talking distance: that comes from the summons, not from collision.
- **What stays solid:** the ground, the buildings, the seawall, the pier's deck and railings, to people and to the
  world; and the cars to the world. On foot you walk through a car, parked or rolling, as through a lamp
  (`COLLISION.avatarThroughCars`): your capsule and a chassis never pair, so there is no impulse either way, and the
  car's mesh dissolves around your eye as you enter it. The kernel does not rest on cars being solid to people: the
  Bouncer brakes every car for you, holds one still while you stand inside its footprint, and the Sanctuary turns you
  into a sensor when a moving car is about to reach you, or when you come within 0.3 m of one whichever way it moves
  (you can run after a car pulling away). The Ring-0 audit treats a moving car overlapping a solid person as an
  impact; a standing one is no reason to shield, so a parked car neither shields nor nudges you. Cars are not solid to
  each other either.
- **Cars pass through cars** (`02_Define_The_Rules/collision.ts`). The realm's contact policy is one frozen record,
  `COLLISION`, beside `CIVIC`'s `violence: false`: no vehicle-on-vehicle contact, the ragdoll balance machine wired
  with no vehicle ever a cause (see The balance machine under The ethical kernel), no combat, furniture as sensors,
  the Sanctuary between people and cars. Every chassis collider carries a collision group that filters other
  chassis out, and every wheel ray filters them out too, so a chassis pair is dropped in Rapier's broad phase: no
  contact, no impulse, and a wheel cannot ride up on a car it passes through. The ground, the buildings, the seawall
  and the pier keep the default groups, so a car is as solid as before to the world; the avatar's capsule filters
  chassis out too, so you walk through a parked car and shove nothing (`vehiclePassThrough.test.ts` walks the avatar
  straight through one with the Sanctuary on: no stop, no lift, no flip, the car unmoved). The AI drivers' bonnet rays keep the default groups too, so other cars stay
  obstacles to the Third Law, and CCD stays on every chassis. `vehiclePassThrough.test.ts` (real Rapier in Node)
  rolls a car at 10 m/s through a parked car on its line: it ends on the same line within 0.05 m and at the same
  speed within 0.05 m/s as over open road, the parked car moves under 1 mm, the rolling car never lifts more than
  0.02 m, and a wall still stops it. `collision.test.ts` keeps one road to the ragdoll: its two sources are imported
  at run time by `ragdollRealm.ts` alone, that module by `simCore.ts` alone, only the listed files name it, and a
  vehicle is not a cause it accepts. The avatar's capsule carries a group that filters a rig's segments out
  (`AVATAR_GROUPS`), so you walk through a promoted person as through anyone else, and shove nobody.
- **Six layers, one rule** (`02_Define_The_Rules/collision.ts` `LAYER`, `canCollide`). Every collider in the realm
  is in one of six layers: terrain, structure, player, agent, vehicle, prop. The whole of the policy above is one
  rule: an actor (a player, an agent, a vehicle) meets the solid world (terrain and structures) and nothing else. So a
  player never meets a player, an agent, a vehicle or a prop; a vehicle never meets a vehicle, an agent or a player;
  and the solid world never meets itself. `canCollide(a, b)` is that rule with no branch in it, −1 for a pair that
  meets and 0 for one that does not, the same whichever way round. The Rapier words that carry it (`COLLIDERS`: each
  class of collider's body kind, sensor flag and interaction groups) are checked against the rule pair by pair in
  `collision.test.ts`, and the sources that set them are pinned, so a group that drifts from the rule fails the suite.
  Two players: the controller skips every kinematic body as well as every dynamic one (`player.ts`
  `PASS_VEHICLES`), so in a room you walk through another player's capsule as through anyone else
  (`wallContact.test.ts`).
- **A wall stops a car dead, and nothing breaks** (`WALL_CONTACT`). The one contact a chassis exchanges, with the
  solid world, has zero restitution and a friction of 0.4. A sedan or an SUV driven into a wall at the speed cap stops
  inside 0.15 m, stays on its wheels, rolls back no faster than the solver's own correction (about a metre a second)
  and reverses away; hit twenty degrees off square it slides along the wall and keeps its heading sense. There is no
  damage model anywhere: nothing deforms, catches fire, breaks down or counts health, no event is raised, and the
  suite checks that no vehicle, physics or collision source names such a thing. A car that ends on its side or roof is
  set back on its wheels (`recover`). The restitution is zero on purpose: a bounce is paid out of the contact
  solver's warm-start, which a car rebuilt from a room correction cannot copy, so the room's replay would part from
  the page's at every wall. All of it is measured in real Rapier in Node (`wallContact.test.ts`); how it looks on a
  GPU is not verified here.
- **One face, one contact** (`physics.ts` `solidBoxes`). The city's lots are drawn as boxes that overlap: a lot's
  plinth, and buildings raised from the street inside it, so the street face was two solid faces in one plane up to
  the plinth's top. A chassis working its corner along such a face got two identical contacts, and how Rapier split
  the impulse between them depended on which other bodies shared the broad phase's cell (the traffic on the lane
  beside a kerbside bay), so the page's car and a network room's replay of it parted by a float32 step a frame (15 µm
  at 150 m, 13 mm after ten seconds) and the room put an honest driver back every frame of the scrape; a steady slide
  along the doubled face also paid two frictions for one wall. The physics world now clips a box standing inside
  another to the part above it (a box wholly inside is left out; boxes on top of, beside or straddling another are as
  they were), on the page and in the room alike, so a wall is one contact. `solidBoxes.test.ts` pins the clip, counts
  the city's clipped boxes (hundreds a seed, nothing else moved) and replays the scrape beside thirty-five cars to the
  bit. What is drawn is unchanged.
- **The code dissolve** (`01_Initialize_World/codeDissolve.ts`, `07_Execute_Actions/dissolve.ts`). Where your body
  meets something it passes through, that thing gives way. When the avatar's disc on foot, or the driven car's
  chassis at the wheel, each grown by 0.25 m, is inside a street lamp, a tree, a signal pole, a pedestrian or (on
  foot) a car, that mesh dissolves into falling green binary code at once and reinstantiates over 0.35 s once you
  are clear. Two cars passing through each other both dissolve, so the pass-through is never seen as
  interpenetration. The driven car never dissolves (its cabin is drawn from inside), and buildings never do (walls
  stop you).
  - It lives in each mesh's own material, not in a pass of its own: a per-instance amount, 0 solid to 1 gone, drops
    the mesh's screen cells top-down in falling columns, dims the cells still standing and inks them with glyphs in
    the green of what you met; at 1 every vertex folds to a point and nothing is rasterised. The alphabet is a `0`
    and a `1` drawn from strokes, no font. The same mask governs the shadow pass, so a dissolving mesh loses its
    shadow with its body. While nothing dissolves the materials draw exactly as before, and the cinema camera's
    velocity buffer is untouched.
  - Around your eye the dissolving mesh has a clear core: every cell of a fragment within 0.85 m of the camera is
    gone, and the column pattern is whole again from 2.2 m out (`CODE_DISSOLVE.coreInner`/`coreOuter`), so you look
    out through open code rather than into a wall of glyphs. The core belongs to the mesh you are inside: a mesh
    whose amount is idle has none, however close you stand, and nothing is drawn over the frame as a whole. A touched
    slot is at 1 the same frame; an untouched one falls to exactly 0 over the release. Each passage counts once.
  - **View-only**, like ghost view: it reads what the page already holds (the city's furniture, the
    audited state, the crowd's newest frame) and writes instance attributes. Nothing reaches the physics worker, no
    pedestrian moves, no pole stops anyone. `sim` and `__SIM__` report it as `output.dissolve`: how many instances
    are dissolved or reinstantiating now, and how many passages since boot. Its scans allocate nothing per frame.
  - **Limits.** A tree's collider is its trunk, so only the trunk triggers it (the canopy is never met). Under the
    cinema shutter a dissolving mesh's smear is sampled from the cells that survive. The envelope, the scans and the
    material graph are tested in Node; the compiled shader has not been seen in a WebGPU browser in this
    environment (see Browser support).
- **No full-screen transition.** Nothing is drawn over the frame as a whole when you pass through something: the
  mesh you are inside dissolves, and that is the whole effect. (Earlier builds opened an iris of code from the centre
  of the frame on every contact; it is gone, and the post chain no longer turns on for a passage.) The passage is
  still measured (`07_Execute_Actions/contact.ts`): `sim` and `__SIM__` report `output.contact` as the passage
  envelope (0..1, up over 0.12 s while your body is inside a lamp, a car or a person, held 0.2 s, down over 0.55 s),
  the kind met, and how many passages since boot.

## First person

The camera is only ever the avatar's head (`07_Execute_Actions/head.ts`, `HeadRig`; `player.ts` is the physics
worker's character controller, not a camera). There is no orbit, chase or detached camera and no zoom.

- **On foot:** the eye is 1.7 m above the feet for the reference body, and the mouse, touch drag or right stick turn
  the head (yaw and pitch, no roll). The wardrobe's **Height** moves the eye with the body (`eyeHeightFor`: 1.7 m
  times the body's height scale, held within 1.2–2.2 m), eased in like a curb step, never snapped: a tall look sees
  over the crowd, a short one looks up at it. The body faces where you look. Your own body is not drawn to your eye,
  but it
  still casts its shadow.
- **Driving:** the eye sits at the driver's seat (left side). The head turns with the car and can look
  about 110° either way within the cabin. The car's shell is drawn from inside (cowl, pillars, roof
  lining) with clear glass, and the exterior sound is muffled in the cabin.
- **VR comfort:** there is no head bob. Only vertical steps such as curbs are smoothed, never
  horizontal motion.
- **Headsets:** `HeadRig.pose` (eye position, yaw, pitch) is the one place the camera is set, and a WebXR
  headset takes it over (the next section): the rig stands where the body is, turned the body's way, the headset's
  own pose is composed onto it, and the pose read back is the headset's (pitch unclamped) while the mouse and the
  sticks keep the body.
- **Split screen:** with `?players`, each viewport is its own player's head, posed from that player's own avatar
  in the physics realm, or the car they drive (below).

## Headsets (WebXR)

The city runs on a WebXR headset through the page's own WebGPU device (`07_Execute_Actions/xrSession.ts`, three's
`renderer.xr` and its `XRGPUBinding`), where a browser binds WebXR to WebGPU: Chromium on a headset's Android and
visionOS Safari are the candidates. **None of it has been run on a physical headset**: it is written against three
0.186 and the WebXR specifications and proved against fakes in Node, and the depth convention a browser gives a
WebGPU session's projection matrices, the pinch timing of a gaze-and-pinch headset and the passthrough blend have
not been seen. Where the browser offers no immersive session the whole path is inert: the console's `xr` says so
(`unsupported`), and the touch menu shows no Headset item.

- **Entering and leaving.** `xr` in the console prints the status: what the browser offers (`off: vr available
  (xr vr)`), or the session's mode and what it holds (`vr: 2 controllers`); `xr vr` or `xr ar` asks for the session
  and `xr off` leaves it; on a touch screen the menu's **Headset** item does the same, VR where it is offered, else
  AR. A browser grants a session only inside the tap or the key press, so both ask synchronously; the page asks for
  the `webgpu` feature and, optionally, a floor-level reference space (a plain local one where it is withheld) and hand
  tracking. Split screen and a headset
  do not mix (`no headset while the screen is split`). A passthrough or see-through session shows `(passthrough)`.
- **The picture.** While presenting, the headset's own loop drives the frame (the page's animation frames are let
  go), every frame is shown (the cinema pacer's 24 a second is suspended), the post-processing chain and the ghost
  view are off (they present one image; a headset wants two eyes), and the canvas is not resized. Each eye's
  projection is rewritten as the page's own, the browser's frustum in WebGPU clip space with reversed depth between
  the camera's near and far, since three copies the browser's matrices raw under a headset and skips its
  reversed-depth fix-up; the union of the eyes, four degrees wider on every side, is what the engine and three's own
  XR camera cull with.
- **The head.** The rig stands at the feet (on foot) or the composed height under the driver's eye point (in a car),
  turned the body's way; the headset's pose is composed onto it, so a seated or a standing player's eyes land where
  the mouse's would. The pose read back is the headset's: yaw, pitch unclamped, roll on the camera. The stick's
  forward is where the headset looks, not where the body stands.
- **Controllers** (`04_Connect_Hardware/xrInput.ts`). A controller is a tracked pointer with the `xr-standard`
  mapping and at least one pair of axes. The 46 profiles of the WebXR input profiles registry come down to three kinds:
  a thumbstick with up to two face buttons (some with a touchpad as well), a touchpad with no thumbstick (a pair of
  wands), and a single pointing controller with a touchpad. Each kind works as a pair and alone, in either hand.
  - **A pair.** The left stick, or the left touchpad while a thumb is on it, walks and steers; its click latches a run,
    and a thumb at the touchpad's rim runs. The left squeeze is the handbrake, the left trigger pings, and the upper
    left face button rights the car at the wheel. The right stick snap-turns the body 30° per flick on foot (re-armed
    when it comes back); a right touchpad on a controller with no thumbstick turns with a click to either side. The
    right trigger accelerates, the right squeeze brakes, the lower face button pings, the upper one enters or leaves a
    car, and the right stick's click is the microphone's mute. On a right controller with no upper face button, its
    touchpad's click enters or leaves a car, and on foot its trigger does what is at hand.
  - **Alone** (any hand, or none). Its stick or touchpad walks forward and back. A stick pushed sideways snap-turns (a
    push in between is one or the other, never a strafe); a touchpad with no thumbstick turns only with a click to
    either side, so a thumb resting at the edge is never a second turn, and its centre click does what is at hand. A
    touchpad beside a thumbstick, on a controller with no upper face button, is the door instead (what is at hand, on
    foot); on one with that button the button is the door. At the wheel it steers and drives,
    the trigger accelerates and the squeeze brakes; the stick's click is the handbrake on a controller with an upper
    face button (that button is its door), and on one without it the stick's click held for a second is its door. On
    foot the trigger does what is at hand: a car's door in reach, else a ping where the head looks. Two controllers of
    one hand (or of none) split by order: the first walks, the second turns.
  - **Out of a car.** The upper face button, a touchpad's click, a pinch, and the held click (the left hand's stick or
    touchpad click, or the stick's click of a lone controller with no upper face button, held for a second while the
    car stays stopped) step out. Each is refused while the car is faster than 1.5 m/s: the controller that asked
    gives a short buzz where its browser can, and the monitor shows a toast (`Stop the car to step out`); a held click
    is refused once it has been held a second at speed, then waits for the car to stop. In the headset every refusal,
    a hand's included, sounds a short falling two-note chime (captioned `[chime: step out, refused]`). A trigger
    still held from opening the door, held as a controller wakes at the wheel, or held as a lone controller takes on
    the throttle (however lightly), gives no throttle where it is: a press still travelling in is followed to the stop
    (a squeeze of up to half a second), and from then on it drives only once pulled past a point 0.15 of its travel
    above the lowest it has eased back to (so a jolt that dips a finger resting on it, even off it for a moment, does
    not count). Let go for a tenth of a second, it counts from nothing again. From a resting finger or a worn trigger
    a full pull is still full throttle; from a press eased only a little, a wobble near the stop gives little. That
    point is taken afresh at each car and each takeover. So the car neither lurches on the way in nor creeps on a
    resting finger or a worn trigger that rests a little above nothing.
  - On foot the sticks walk where the headset looks, not where the body stands. A button held as a controller wakes
    or comes back is no press. A latched run goes when no controller left can unlatch it (put down for hands, or a
    lone touchpad). A standard pad held inside a headset walks where the headset looks too, and its right stick
    snap-turns instead of turning smoothly (it never tilts: the headset owns the pitch). Their edges join the pad's,
    under the same shield (a card waiting for your OK keeps the buttons).
- **Hands, gaze and pinch, styluses, screens.** Anything that is not a controller (an articulated hand and its pinch,
  a gaze-and-pinch headset's transient pointer, a controller with no axes, a stylus, a phone's screen, a gaze button)
  is read through the session's select events. A quick, still pinch (under 0.4 s and 2.5 cm) is a tap: a car's door
  in reach, else a ping where the head looks, and out of a car only once it has slowed as above. Holding a pinch and
  drawing the hand away walks the way the hand moved: half speed from 6 cm, full from about 11.5 cm, a run past 21 cm.
  The draw is measured from the neck (the eyes less their offset from it, turned with the head), so a lean, a nod or
  a look around does not walk, and it is judged against the way the head faced when the drag began, so a glance aside
  mid-drag changes nothing: within 50° of that forward or back it walks, further round and past 8 cm sideways it
  snap-turns once. At the wheel the draw steers and drives. One pinch walks at a time; a second can still tap, and
  when the first is let go the second starts afresh. A hand or a head that drops out of tracking stands the drag
  still: back within a quarter of a second it resumes where it was, at the same speed and with no second snap, unless
  the hand comes back on the far side of the way it was heading, which counts as a pass through the middle (it stands,
  or steps up afresh the new way); gone longer the pinch is spent and walks no more until it is pinched again. A
  pinch that is cancelled, whose source leaves, or that is held through the headset's menu or a recentre is dropped,
  with no tap. A screen's tap and a gaze press always tap (they never walk). Not covered: a lone controller has no
  mute or car reset, and one with no upper face button no handbrake; a pinch's ping still aims along the head; hand
  microgestures are not read.
- **The floor.** A session not granted a floor-level space runs in a plain local one, whose origin is where the head
  began, and the rig lifts its floor by the body's eye height so the eyes stay at standing height.
- **`hal` lists them** as rows of the `xr` transport while the session runs (`Tracked controller (left)`, `Gaze and
  pinch`, `Tracked hand (right)`), each resolved by the device resolver's headset stage; they cannot be paired, the
  session brings them. The HUD's hardware lines and the namespace's `Hardware/Cell/Bus/xr` topic carry the state
  (`unsupported`, `off`, `entering`, `vr`, `ar`).
- **The adapter.** Where a headset session is possible the page asks for its WebGPU adapter as `xrCompatible` first
  (the binding wants one) and plainly if that is refused; elsewhere nothing changes.

## Split screen

`?players=2`…`4` cuts the canvas into a viewport per player (`07_Execute_Actions/viewports.ts`): two side by side
in landscape or stacked in portrait, three as one wide view across the top and two below, four as quadrants in
reading order. The rects tile the canvas exactly, in whole pixels.

- **Seats** (`04_Connect_Hardware/seats.ts`). Player 1 is the keyboard, the mouse, the touch overlay and the pad in
  seat 0. Players 2–4 are gamepads, dealt to seats in the order they appear: the lowest free seat among 1 to
  `n − 1` first, then seat 0; a pad that leaves frees its seat at once, and a seated pad keeps its seat however the
  browser orders its pad list. One pad per seat, one seat per pad; pads beyond the free seats wait. Every seat uses
  the same bindings (`07_Execute_Actions/controls.ts`: the frame loop's control block as a pure function, checked
  against a verbatim copy of the previous inline block over 2,000 intents, with nothing non-finite reaching the
  realm).
- **Every player is an avatar of their own in the physics realm.** Players 2–4 spawn beside player 1 along the
  sidewalk (`SimInit.spawns`), send their controls in the same step request (`StepRequest.players`), and are
  people to every part of the ethical kernel (see Up to four avatars under The ethical kernel). Each viewport is
  its own player's head (`HeadRig`), posed from that player's avatar or the car they drive; a pad's right stick
  turns it with the first player's curve and rates. Each pad's south button enters and leaves a car for its own
  player, and its north button rights that player's car (`interact` and `reset` carry the player). In a network
  room (see Networking) the room replays player 1 alone, so there only player 1 opens a car door: a player already
  driving when the room starts is put out of the car, and the other pads' south button does nothing until it
  ends.
- **Every player hears their own city.** Each has a soundscape of their own, in head space, over one shared audio
  context: Web Audio has one listener per context, so that listener stays at the identity and every source is
  placed relative to each head, with smaller car-voice and murmur pools per player. Speech and cues fan out to
  every listener. The console's `audio` knob acts on every player's soundscape, and its status line gains
  `· N players`.
- **What stays player 1's.** The post chain (the cinema shutter, bloom, ND, film response, ghost view) is player
  1's alone and is off while the screen is split: every viewport takes the direct ACES path, and
  `ghost on` says so. The lamp lights and the building sort follow player 1, so the other viewports get lit lamps only
  near player 1 (each viewport bins the lit lamps into its own grid); the sun's shadow cascades are fitted to each
  viewport's own head as it is drawn (Sun shadows). The HUD, the captions, the pings, the code dissolve's scans, the
  passage count, the haptics, recruitment and the operator tier stay player 1's. Players 2–4 are not drawn as crowd
  figures, so a pedestrian may walk through them; they are protected exactly on the CPU, and safety does not rest
  on the figure.
- **Cost.** The crowd cull runs once per camera per presented frame, and `stats` reflects the last view. `sim` and
  `__SIM__` report `output.players`: the count, each viewport's rect and its seat.
- Four viewports on a WebGPU device, and which origin three's viewport uses, are browser checks not yet made here
  (see Browser support).

## Onboarding and the spatial HUD

- **Boot:** the page is black with the mark from its first paint. There are no loading bars or
  text. Once the city is running it fades from black into the first-person view at golden hour.
- **Sloane, the concierge** (they/them), introduces themselves on a black glass card and asks what to
  call you. The name field is already focused: type and press Enter (Esc skips).
  - The name labels your avatar in the HUD and is kept in this browser only (`localStorage`, key
    `civic-simulation:profile:v1`). A returning visitor is welcomed back by name without the question.
  - Sloane then gives two or three tips and settles into a small chip. The chip's **Look** button ("Change my look"
    in the full list) opens the wardrobe card: see The character customizer.
- **Sloane's voice** (`07_Execute_Actions/onboarding/speaker.ts`). With the sound on, Sloane says each line the card
  shows (the greeting, the goal questions, a nudge) and, in the onboarding, each line after you chose sound on. Two
  tiers, chosen per line, neither a download: the operator's speech provider when it has a voice chosen (`say voice`,
  see Speech), heard at your own head with no walls between; otherwise the browser's own speech synthesis, in an
  offline voice only (a voice the browser would fetch from a network service is never picked), a little lower and
  slower than it comes (Sloane's `velvet` profile). A provider that fails mid-line hands the line to the browser's
  voice; a new line cuts the one before. Nothing is said while the sound is off or `sloane off` is set (kept
  between visits, key `civic-simulation:concierge:v1`). No neural voice model ships with the page, so the browser
  tier sounds like the operating system's own voices and no better; `sloane` in the console says which tier speaks.
- **Pings and captions on the HUD.** The minimap rings every standing ping in its kind's colour, fading as it
  expires, and the newest shows as a chip over the world with what it asks, what it landed on and the distance (see
  Pings and the rally). The chip goes with `H`; the caption strip and the microphone pill do not (see Spatial audio).
- **The microphone pill and Sloane's ear** (`04_Connect_Hardware/microphone.ts`, `vad.ts`). A pill under the header
  reads the microphone's state: **Mic off**, **Listening** (with a live meter of the room), **Hearing you**,
  **Speaking** (Sloane talking over an open microphone), **Muted**, **Mic silent** (in the failure's colour: the
  system holds the device muted, or its audio stopped arriving at all), **No sound yet** (in the usual colour: since it
  opened, every sample has been exact silence; that is how an input behind a noise gate or a voice-isolation filter
  waits for the first word, and it is also what the wrong input or a system mute looks like, so if you have spoken
  and it stays, check those), or why it could not open. It is a button: a press,
  `V`, the right stick's click or the touch Menu's Microphone item mutes the microphone or opens it again, even while an action card waits for your OK or a home's doorstep card holds you still. Mute releases the device, so the browser's own microphone indicator goes
  out with the pill's; the device is never open without the pill, which outlives `H` like REC. On a phone (and in
  any compact window) the pill is a round badge on the minimap's lower-left corner instead (a microphone, struck
  through when it could not open, and the pill's coloured dot; no meter), so it takes no row above Sloane's chip,
  and it shows only while the microphone is open, opening or could not open: the Menu's Microphone item is the
  switch there, and a tap on the badge does what the pill's does. In a browser the microphone opens
  as the city starts (`MIC_OPEN_BY_DEFAULT` in `microphone.ts` is the one line, true), so on a first visit the
  browser asks its permission then; an app opens it as it starts too (The microphone in the apps, below). After that
  your choice is kept (key `civic-simulation:voice:v1`): left on, it opens again on the next visit; muted, it stays
  muted; and a no at the browser's prompt is kept like a mute, so the page does not ask again every time it starts
  (press the pill to be asked again). A missing microphone or a page that is not secure keeps nothing. Open, an
  on-device voice activity detector (energy over
  the room's floor, zero crossings, spectral flatness, in an audio worklet where the browser has one and polled from
  the page where it has not) drives the meter and the **Hearing you** state. It reads the crossings and the flatness
  over the band your microphone actually carries, so the hiss of a headset that records at 16 kHz, or of a call
  codec, is not taken for a voice; hiss that fades out gradually toward the top of the band, and deeper rushing
  noise, can be; speech starting while Sloane speaks cuts
  her line (barge-in), and the browser's echo cancellation plus a margin in the detector keep Sloane's own voice from
  counting as yours; the detector also learns how loud her voice comes back through the speakers in the first moments
  of each line (its first 1.5 s, counted from when her voice is played or spoken, not while a provider voice is still
  being made, and afresh for a line that cuts the one before), holds her loudest word through her pauses, and wants
  your voice about 1.6 times that for a quarter of a second before it cuts her. A click or a knock there is not taken
  for her if it is over within about 30 ms; one that rings on in the room is. Nobody cuts in during her line's first
  1.5 s: a voice there is taken for hers, and then it takes a few seconds of quiet before that voice can cut in.
  (These times hold where the page's audio runs at 44.1 or 48 kHz, or either doubled or halved, up to 768 kHz; where
  it runs at 8, 16 or 32 kHz, as it can while a Bluetooth headset is in call mode, or at 64 or 128 kHz, they are three
  quarters as long.) With headphones, talking over her works after
  that; through speakers whose sound the browser does not cancel, you need to be clearly louder than her and may need
  to keep talking. A line whose loudness swings widely can still cut itself. A screen reader hears the microphone's state change wherever it was switched.
  **On Android the microphone is asked for without the echo canceller** (`microphone.ts` `MIC_CONSTRAINTS_ANDROID`,
  `micConstraints`; in a browser, an in-app view and the Android app alike). There the canceller is the phone's
  own, and Chrome puts the phone in call mode to use it (its `audio_manager_android.cc`: an input stream with a
  platform effect sets the communication mode, and every output stream made while it is on is played as a call).
  The microphone opens as the city starts, before the first tap starts the sound, so the whole soundscape went
  out at the call volume instead of the media volume, and was muted outright with the call slider at its lowest.
  Noise suppression and gain control are the browser's own code there and stay on. The price: on Android the
  microphone hears the phone's loudspeaker uncancelled, so a sharp sound of the city can be taken for a voice;
  with headphones it cannot. This is read from Chrome's source and not yet confirmed on a phone.
  **The city cover** (`cityCover.ts`, after #224). On Android the microphone runs without the echo canceller, so it
  hears the city through the phone's loudspeaker; the microphone says so (`Microphone.echoOff`). While it does, open
  and with the page shown, the page reads the city's own meter at its exit every 50 ms, in the band a phone's
  loudspeaker plays (`Soundscape.bandLevel()`, above 450 Hz). For about half a second after a sharp sound of the city
  (a reading that jumps over the street's own level), longer by the output latency the browser reports (800 ms at
  most), speaking does not cut Sloane off. Then she keeps talking, and if she is still talking when you finish, what
  you said is not heard, as nothing said over her is; say it again when she stops. This works with the browser's own
  voice. With a provider voice (her lines, or a hired person's, played through the city's own sound), the meter cannot
  tell her from the city, so nothing is read while such a line plays, and a sharp sound of the city can still cut her
  off then. The detector is unchanged, and so is what the page does with a line it hears. Measured on two recordings
  of the city's real output (not on a phone: a phone's loudspeaker and room were modelled, with main's detector and
  synthetic voices, hers kept out of the city's meter as the browser's own voice is), the city set off 62 false
  barge-ins while Sloane was 10 to 20 dB quieter than it, over sound paths of 100, 300 and 400 ms, and the cover held
  back every one. The price: about 4 to 5 in 100 of your own barge-ins started inside that half second and were held
  back, and nearly every one of them lost what you said (of 2,152, 86 were held back with the output latency this test
  browser reported and 80 of them were not heard; with the hold lengthened by the whole sound path, 102 and 88). **Not
  fixed yet:** on Android a sharp sound of the city, or the murmur of a busy street, can still be heard as words, so a
  stray line may reach an open street conversation (or Sloane, when none is open). A fuller fix follows. In split
  screen only player one's sound is read.
- **The microphone in the apps** (`src-tauri/src/mic.rs`, `src-tauri/Info.plist`, `tools/build/matrix.mjs`
  `withMicPermissions`, `microphone.ts` `micWords`). In an app the page's request for the microphone goes to the
  app's web view, and the web view asks the app. The app says yes for its one window (`main` in
  `src-tauri/tauri.conf.json`) and no for any other web view, and leaves every other request (the camera, pointer
  lock and the rest) to the web view's own default. It goes by the window's name, never by the page's address.
  - An app's first launch opens the microphone as it starts, as the web copy does (`MIC_OPEN_IN_APPS` in
    `microphone.ts`, true: the owner's choice). On Windows and Linux no question comes first, since the app itself
    says yes, so the pill reading **Listening** is what tells you; a press of it (or `V`, the Menu's Microphone item,
    `mic off`) mutes it and releases the device. After that the kept switch decides, as in a browser: left on, the
    next launch opens it; muted or refused, it stays off until you press the pill.
  - In an app the pill never sends you to the browser. A refusal names the app and the place in the system's
    settings that lets it use the microphone; a missing microphone names the same place. Where the web view gives the
    page no microphone at all, the pill says "this app's system web view offers no microphone".
  - Windows (WebView2): the app's yes stands in for WebView2's own prompt. Whether Windows' privacy switch for
    desktop apps can still stop it, and what the page then hears, is untried; a refusal sends you to Settings >
    Privacy & security > Microphone, to allow desktop apps there.
  - macOS, and the iPhone and iPad app (WebKit): the app's `Info.plist` now gives the sentence the system shows when it
    asks for the microphone (`NSMicrophoneUsageDescription`: "The city hears what you say to the people in it, and
    only while its microphone switch is on."); the apps built before gave none. The system's question is the only
    one for the microphone. For the camera and other requests the shell's answer changes from yes to WebKit's own
    prompt (read in the pinned web view's source; the app gives no camera sentence, and what a player sees has not
    been tried). A refusal
    sends you to System Settings > Privacy & Security > Microphone (Settings on an iPhone or iPad). The iOS app is
    built unsigned, and nobody has installed it.
  - Linux (WebKitGTK): the app used to leave the question to WebKitGTK's own default, which turns the microphone
    down. WebKitGTK's settings offer the page a microphone by default from 2.46 on (read in WebKit's source); the
    end-to-end runs now record the runner's WebKitGTK release and fail unless the page has `navigator.mediaDevices`
    from 2.46 on (`tools/browser/nativeE2e.mjs`, in `native-e2e.yml` and on the build matrix's installed `.deb`;
    neither had run when this was written); where it offers none, the pill says the web view offers no microphone.
    Sound comes in through GStreamer and the desktop's sound server, which has not been tried; a refusal sends you to
    the desktop's sound settings.
  - Android: the `.apk` now declares the two permissions the web view asks for (`RECORD_AUDIO` and
    `MODIFY_AUDIO_SETTINGS`); the one built before declared neither, and Android does not grant a permission an app
    has not declared. Android asks when the app first opens it, at its first launch. From Android 11, after two
    refusals it stops asking, and the pill sends you to the app's permissions in the system settings.
  - Where the web view has no WebGPU, as WebKitGTK has had none in every version tried, the app shows the recovery
    card instead of the city.
  - What is proven, and how. In Node, on every CI run: the app's yes and no, and that it is wired to the window's
    name and never to its address (`desktopShell.test.ts`, which reads the Rust as text); the shape of the sentence in
    `src-tauri/Info.plist`; the pill's words for each system, the browser's unchanged, and an app's first launch
    opening it (`microphone.test.ts`, `voiceWiring.test.ts`); the two lines `withMicPermissions` adds to Tauri's Android
    manifest, and its failure when the manifest's INTERNET line is gone (`buildMatrix.test.ts`); the plist check over
    a `.app`, an `.ipa` and a binary plist (`macAudit.test.ts`). When the shell changes, `native-e2e.yml` runs the
    shell's Rust tests, `mic.rs`'s among them, and builds and lints the shell on Linux. The build matrix reads the
    sentence back from the built macOS app (`macAudit.mjs microphone`) and from the iOS `.ipa` (best effort, as that
    job is), adds the two Android permissions after `tauri android init`, and fails unless `aapt2 dump permissions`
    finds both in the signed `.apk`; none of that had run when this was written. These are static checks: CI starts
    no Windows, macOS, iPhone or Android app, the Linux app it starts is never asked for the microphone, and no runner
    has one.
  - What only a hand check can show: on Windows, what the app shows at the first press, what the pill says with
    Windows' switch off, and a sentence heard; on a Mac, the system's question with this unsigned app and its
    sentence; on an Android phone, the system's dialog and a second refusal; on Linux, sound through the desktop's
    sound server. No app has heard a real voice yet.
- **Words** (`09_Cognition/speechEngine.ts`, `speechPack.ts`, `speech.worker.ts`). The page turns what you say into
  words with a recogniser of its own, on your device, so it does not depend on the browser having one (a few
  browsers do, and most have none). On the published web copy, when the microphone opens the page gets the **speech
  pack** served beside it in `speech/`: Moonshine Tiny, a small English speech-to-text model, and the WebAssembly
  module of ONNX Runtime, which runs it; four files, 41 MB, downloaded once a browser. It checks every file against
  the SHA-256 the page was built with before it runs any, keeps the pack in the browser (Cache Storage,
  `speech-pack:<id>`; a later visit downloads nothing and understands words offline), and reads each sentence the
  detector marks out in a worker of the page that fetches nothing (its network is held to the page's own site and
  this machine; one thread, so it needs no cross-origin isolation). Before reading it cuts the sentence to the part
  that holds your words: the microphone keeps some room around them, which this model can take for the end of a
  sentence and write nothing. While the pack is on its way the pill reads **words soon**, **words 40%** (of the whole
  pack), **words starting**; then **words on-device**, and each sentence it understood shows on the pill in quotes
  for a few seconds, so you can see what it took you to say. On a phone or any compact window the microphone is a
  badge on the minimap, so the same words stand in a small chip beside it, on the minimap's lower edge; a screen
  reader is told each sentence once. While the pack is on its way, a browser whose own on-device recogniser needs
  nothing installed reads in the meantime, and stops once the page's is ready. The page does not download 41 MB
  unasked on mobile data, a 2G link or with the browser's data saver on, nor on a phone or tablet whose browser does
  not say what it is connected to (Safari and Firefox say nothing, so on an iPhone this is every time until you
  press): the pill reads **words waiting**, a toast says why once, and muting and unmuting the microphone (or `mic on`) gets it. A mute stops a download under way, and the next
  open fetches only what is not kept yet. A site that does not answer in 20 s, or a download that stalls for 30 s,
  counts as a failed try. If it cannot be had, the pill reads **no words** with the reason in its tooltip, and speech
  starting tries again a while later (a few times, further apart; the count starts again once it has read something).
  - What is done with the words: a skill asked for is the recruiter's (Recruitment), and a line that names Sloane
    first ("Sloane, make it night") goes to the goal dialogue as if typed; with a question or the goal prompt open on
    the card, whatever you say is the answer. Nothing heard while she speaks, or in the 1.5 s after, is taken, so her
    own line never becomes yours; when you cut her off, what you say is kept.
  - Where there is no pack (`dist/index.html` opened from a file or served by `npm run preview`, an app built without
    it, and the NixOS and OS builds, which carry none yet), the browser's own on-device recognition stands in where
    the browser promises one (see Recruitment); otherwise the pill shows the level and speech only. The tooltip of
    **no words** says why: "this site serves none" on a site with no pack beside the page, "this build of the app
    carries no speech pack" in such an app, and "only the web copy and the apps carry one" for any other page (one
    opened from a file, or the plain page served without the web copy's manifest, as `npm run preview` serves it).
  - **In the apps** (`src-tauri/src/speech.rs`, `speech_pack.rs`, `src-tauri/tauri.speech.conf.json`, `desktopShell.ts`
    `shellSpeechFetch`, `speechPack.ts` `speechFrom`). The apps the project's workflows build carry the same pack inside
    them, as part of their page: `tools/build/matrix.mjs --speech <the pack's folder>` (and `windows-app.yml`) builds
    the page once, writes the app's page folder `dist-app/` (the page and `speech/`, every file checked against the pin,
    by `tools/web/speechPack.mjs app`), and builds every app from it with `src-tauri/tauri.speech.conf.json`, which also
    puts the pack's licences beside the app (`licenses/speech/`). An app built without it (`npm run app:build`, or
    `matrix.mjs` without `--speech`) carries none. Nothing is downloaded in an app, so mobile data, a 2G link or a data
    saver hold nothing back. On Windows and Android the page comes from `http://tauri.localhost` and fetches `speech/`
    as it would from a site. On macOS, Linux, the iPhone and the iPad it comes from `tauri://localhost`, which the
    page's air gap does not fetch from, so the page reads each file through the app's shell instead (`app_speech_read`:
    read only, by offset, 4 MiB at a time, the manifest and the pin's four files and nothing else of the page folder).
    In an app the console's `mic` names the system web view's recognition, never the browser's.
  - What is proven in the apps, and how. In Node, on every CI run: the shell's command and its wiring, read as text,
    and the page's reader against a stand-in shell (`desktopShell.test.ts`); which way each kind of page reaches the
    pack (`speechPack.test.ts`); an app's own sentence when it has none (`speechEngine.test.ts`); the page folder, the
    overlay and the merged config (`speechTool.test.ts`); the build plans and the workflows (`buildMatrix.test.ts`,
    `webApp.test.ts`, `nativeRunner.test.ts`). The Rust module's own tests (`speech_pack.rs`) run in
    `native-e2e.yml`'s `cargo test`. `native-e2e.yml` builds the Linux debug app with the pack inside and reads every
    file through its shell in WebKitGTK with the page's own code, each held to the pin's size and SHA-256, and the
    build matrix's installed `.deb` does the same (`nativeE2e.mjs`). The build matrix's package audits fail a Linux
    package, or the macOS app, its `.dmg` or its zip, without the pack's six licence texts in `licenses/speech/` at
    their committed files' sizes, and the `.deb` or the `.app` whose copy is not the committed file byte for byte
    (`tools/build/linuxAudit.mjs`, `macAudit.mjs`; their tests run them on packages and apps made in the test). None
    of that had run when this was written. Not verified: the Windows and Android apps' own fetch of `speech/` (CI
    starts neither), the macOS and iPhone apps' reads, the model running in any app's web view, the web views' Cache
    Storage on these addresses, whether the Windows, Android and iPhone apps carry the six texts beside them (no check
    reads them there), and how much each app grows (about 41 MB; the macOS app, built for two processors, may carry
    it twice).
  - Its limits. The model is small and English only: it mishears, more so with an accent, noise or a far microphone,
    and it understands no other language. A sentence is at most 12 s; a longer one is read in parts and passed on as
    one. A word said over and over ("no, no, no") and a number's repeated digits are kept; a model that loses the
    audio and writes the same thing until its length runs out is cut back to one copy.
  - Safari may clear a site's storage after seven days without a visit; the pack is then downloaded again.
  - No audio leaves the device: nothing is recorded and nothing is sent. A sentence is held in memory until it is
    read, then dropped; only its text goes on, to the recruiter or to Sloane, inside the page.
  - What was checked: CI's `speech` job (`.github/workflows/ci.yml`) reads a synthetic spoken sentence with the pinned
    pack under Node, and then in a desktop Chromium through a fake microphone, on a first visit and on a second that
    must download nothing (`tools/browser/speech.mjs`). A real microphone, a phone, Safari and Firefox were not tried
    by anyone.
  - `mic` in the console prints the microphone's state and the recogniser's (in an app, the system web view's
    recognition rather than the browser's); `mic on` and `mic off` are the switch,
    and `mic on`, once the microphone is open, also asks for the pack again, past a data saver's wait or an earlier
    failure.
- **The glass** (`brand/STYLE.md`, `src/brand/tokens.css`). Everything laid over the city (the HUD, Sloane's card,
  the shops, a home, the wardrobe, the first walk, the ways out, the thumb controls, the pad's menu, the console) is
  one smoked black glass: the city blurred and dimmed behind ink, a hairline edge lit along the top, a crimson light
  falling from it, text in titanium. It is the same at noon and at midnight; the cards no longer turn white by day.
  A panel (the HUD's kind) is the lighter weight, a card that is read the darker one. One filled crimson button is
  a card's main action; the chosen one of a set has a crimson wash and a crimson edge twice as wide as the others', so
  the choice shows by shape as well as by hue (a chosen colour swatch keeps its colour and takes a white ring); a keyboard, a pad or a switch landing on a control rings it. Whatever is
  pressed is at least 36 px under a mouse and 48 px under a finger where a measured phone layout allows it
  (`brand/STYLE.md` lists the few pieces left smaller, whose geometry is box-tested on phones). The glass is
  solid, with nothing blurred behind it, on the lite profile (a phone's GPU has no frame to spare for the blur),
  while no city is running (the onboarding, a way out: nothing lies behind a card), in a browser without
  `backdrop-filter`, and where the system asks for reduced transparency (in the browsers that pass that on); solid
  is the darker of the two. The player chooses too: **Solid glass** in the touch Menu and the pad's menu, or `access
  glass auto|on|off` (`?glass=` for one visit, kept with the other settings). `off` is solid everywhere, saving the
  blur's cost on a phone and reading darker in a bright room; `on` blurs the city even on the lite profile and even
  where the system asks for less transparency (never in a browser that cannot blur); `auto`, the default, is the
  rules above. Safari passes on no reduced-transparency setting, so on an iPhone `off` is the way to ask for solid
  glass short of high contrast. High contrast (the player's, or the system's Increase Contrast under `auto`) and a
  system's forced colours draw every panel flat whatever the glass says, so the Menu's Solid glass item steps aside
  while they are on, as it does in a browser that cannot blur. `access` prints what is set, what is drawn and why. A glass surface that is itself pressed (a HUD chip, a thumb control) wears its focus ring
  inside its own edge, so the ring shows against any sky. `src/brand/brand.test.ts` works out from the token file that text on
  the glass holds 4.5:1, and crimson as a dot or an edge 3:1, with pure white behind it. How the glass looks over the
  real city on a real display, and what the blur costs on a real phone above the lite profile or on a lite phone
  with `access glass on`, are unverified.
- **The quiet screen** (`07_Execute_Actions/idleFade.ts`, `idleFadeHost.ts`, the styles in `src/index.css`). Left
  alone, the interface rests: each piece fades to a ghost of itself, in its place and pressed like any other time, so
  the city is the picture and not what shows between the panels. The pieces rest in five groups, each with its level
  (`brand/tokens.json` `glass.rest`): the header, the readouts, the on-foot line, the standing and the shut
  microphone's pill (`status`, 0.30); the minimap and the microphone's badge on it (`map`, 0.50); the speedometer
  (`speed`, 0.55); the stick and the thumb buttons (`controls`, 0.42); Sloane's chip (`guide`, 0.42). Everything is up
  for 8 s when the city shows and when H shows the HUD again, and a group is up for 4 s after something wakes it; a
  piece is back in 150 ms and fades over 900 ms. **What wakes a group:** its own news (another district: the header
  and the map; into or out of a car, or another kind of controller in the hands: everything; a car coming into reach:
  the buttons, Enter car among them; a ping placed or the first walk's marker: the map; the clock set an hour on or
  back: the header; Sloane's card settling into her chip: the chip); a press on a resting panel's box (a finger or a
  click there brings that panel's group back, while the panel still takes no pointer and the stick or the look under
  it has the touch as before); a tap on the bare city (down and up within 0.3 s and 12 px, timed by the touch's own
  clock so a phone drawing five frames a second still counts it: everything, the way a video's controls come back;
  a click with the mouse captured is the same tap, and the captured mouse's way to glance at everything);
  and a mouse that moves while it is not captured (everything, and what the cursor rests on stays up while it rests
  there). **Held up for as long as they last:** the speedometer over the posted limit, and everything while the pad's
  menu is open (a pad cannot press a panel, so its menu button is its way to see them all). A control under a finger
  is lit while held and 1.2 s more, alone: a thumb on the stick does not bring the buttons up. A latch that is on
  (Run), the open Menu's button and whatever holds the keyboard's focus stay lit. Walking, looking and steering are
  not news. **What never rests:** a card, a prompt that applies now (Enter vehicle, Browse, a home's chip, Talk), a
  toast, the captions, the recording's chip, an open microphone's pill and badge, ghost view's and render off's
  chips, a ping's chip, the first walk's marker, a fresh progress cue, and, while the first walk lends its hand, the
  controls and Sloane's chip. **Off, with every piece at full strength:** under high contrast, single-switch scanning
  and the dwell click (`access` says which holds it off), where the system asks for reduced transparency or forces
  colours, and by the player's own switch: `access fade off` (kept between visits), the Menu's Auto-fade item (touch
  and pad; left out while high contrast, scanning or the dwell click holds the quiet screen off, where it would change
  nothing), `?fade=0` for one visit. Under reduced motion a piece rests and returns at once. A piece at rest is under
  the contrast the glass promises; it is there to be found, not read, which is why everything above brings it back
  and why what is read never rests. Each way of playing has its way to see everything at full strength: a finger taps
  the city, a free mouse moves, a captured mouse clicks, a pad opens its menu, the keyboard's focus lights what it is
  on, and `access fade off` ends it. The browser smoke's `quiet` scenario checks this in Chrome as a phone held upright
  at 360 by 552, on a desktop with a mouse, the keys and the console, and with a script pad (22 checks); the rule book
  has its own tests (`src/07_Execute_Actions/idleFade.test.ts`). How the levels read over the real city on a real
  display, and on a phone outdoors, is unverified.
- **Accessibility** (`07_Execute_Actions/access.ts`). Four settings, kept between visits (key
  `civic-simulation:access:v1`) and set for one visit in the URL (a URL's setting stays for that visit: changing
  another setting keeps only the one changed). Changing any of them never restarts the city. **High contrast** (`access contrast high`, the touch
  Menu's High contrast item, `?contrast=high`; `auto`, the default, follows the operating system's own contrast
  switch) flattens every card (the HUD, Sloane's card and chip, the wardrobe, the action card, the way-out card, the
  shops' card, the onboarding's and the first walk's cards) to white on black with solid borders, no glass and a thick yellow focus ring; the buttons on a card turn black on white (a chip, glass itself, stays white on black; a thumb control turns black on white while held or latched),
  the chosen one of a set (a wardrobe pill, a pressed toggle) white on black with a thick ring, and the status dots
  (a traffic signal's lights, the recording dot) keep their colours. A **colour-vision filter**
  (`access vision protan|deutan|tritan`, `?vision=`) is the post chain's last matrix over the finished frame: a
  daltonisation, the frame as the viewer would see it (after Machado, Oliveira and Fernandes 2009), the colour lost
  found and shifted into the channels the viewer does see (reds toward blue for a protan or deutan viewer, blues toward
  red for a tritan); view-only, off by default, and the greys are never tinted. While a filter is chosen the post chain
  runs at every tier; where the page turned the chain off (the lite profile, a split screen, `?post=0`, a headset)
  the filter is not drawn, and `access` says so and why. The **text size** (`access text
  125|150|175|200`, the Menu's Text size item, `?ui=150`) enlarges every card (the first walk's too), the touch
  Menu's list and the console's text, never the canvas or the touch buttons, which are sized for thumbs. The **screen's
  fit** needs no setting and comes first (`07_Execute_Actions/screenFit.ts`): in a window larger than 1,920 by 1,080 px
  (a 1440p, ultrawide, 4K or 5K monitor the system does not scale, a wall display) everything the text size enlarges is
  laid out as in a 1,920 by 1,080 window and enlarged by the smaller of the window's width over 1,920 and its height
  over 1,080: 1.333 at 2,560 by 1,440 and at 3,440 by 1,440, 2 at 3,840 by 2,160, 2.666 at 5,120 by 2,880, never more
  than 4. So the HUD and the cards keep the share of the picture they have at 1080p instead of shrinking into its
  corners, and the text size multiplies it: 150 % at 3,840 by 2,160 is three times. A window no wider than 1,920 or no
  taller than 1,080 px is left as it was (a laptop, a tablet, a phone, a 1080p ultrawide, a 1080p or 1440p monitor
  stood on end; a 4K monitor on end counts 2,160 px across and is enlarged by 1.125). The fit reads the window alone,
  in CSS pixels: a television is not told from a monitor of its size, because a browser says nothing of how far away
  the viewer sits. No setting turns the fit off, and above that size the browser's own zoom no longer changes the size
  of what the fit enlarges until it passes the fit: zoomed out, the window counts more CSS pixels and the fit grows by
  as much, up to its most; zoomed in, it counts fewer and the fit falls by as much. In a 3,840 by 2,160 window the HUD,
  the cards and the console's text are the same size from 50 % to 200 % of browser zoom, in a 2,560 by 1,440 window up
  to 133 %; past that the browser's zoom enlarges them as it always did, and the text size (125 to 200 %) is the
  setting that enlarges them at once. That is the rule's arithmetic: no check zooms the browser. The touch buttons and
  the on-screen keyboard's own keys are not enlarged (by the stylesheet its folded chip is, and the legend it shows a
  pad by up to 1.25): the page cannot tell a larger screen from a denser one, so on a dense touch monitor that the
  system does not scale, or on a 4K television at 100 % with a pad, they are as small against the screen as they were
  before. On every change the browser job's `bigscreen` scenario (`tools/browser/smoke.mjs`) resizes one page through
  eight window sizes, from a laptop's 1,366 by 768 to 5,120 by 2,880 with an ultrawide and a screen stood on end among
  them, and reads the fit the page set at each; at 3,840 by 2,160 every box of the HUD, Sloane's card, the first
  walk's card and an open conversation against its own box at 1,920 by 1,080, doubled (a line set in tabular figures,
  such as the microphone's pill and the progress line, and each box inside it by its top and height alone); there and
  at 2,560 by 1,440, 3,440 by 1,440 and 5,120 by 2,880 the widths of six named parts, those two lines and the minimap
  among them, against the fit; the HUD's four named parts there at all eight sizes, both cards too
  from 1,920 by 1,080 up, and every named part wholly on screen; the console at the foot of its output, 45 % of the
  window tall, its text enlarged; the text size 150 % at 3,840 by 2,160 making the zoom 3; then a second page, posing
  as Chrome on Windows with touch points, at 2,560 by 1,440 and 3,840 by 2,160, where the page judges the touch layout
  valid and the stick walks. Those are window sizes set by the browser's device emulation in one Chrome on Linux in
  the one font the runner has for the page (DejaVu Sans, by its figures), with the city drawn at a quarter of its
  resolution each way (a sixteenth of its pixels): no real monitor, no display scaling by a system, no zoom of the
  browser's own, no television, and above 1080p no view but those named. Which text stands at the edge of its box
  changes with the font: in DejaVu Sans the HUD's label "Sensor flips" broke in two at 3,840 by 2,160, and the
  quality's name "Minimal" was cut short at any size, until their columns were made as wide as what stands in them at
  the least; no system font of Windows or of an Apple device was measured. With a
  larger text size the first
  walk's card stands beside Sloane's open card only in a window that wide at that size (1,920 px at 200 %; it steps
  aside while hers is open below that), and where the window is small at that size (under about 1,000 px tall at
  200 %) it stands at the foot of the screen instead of under the HUD's readout. Sloane's chip stays on a phone's
  screen at every text size: narrowed, the words of its goal button give way first, down to her mark, and on a screen
  320 px across or wider Controls and Look keep their words. The **caption
  size** (`access captions large|huge`, `?captions=large`) is the strip's own. `access` alone prints them, `access
  reset` restores the defaults. Four more are for the hands and the ears. The **dwell click** (`access dwell on`,
  `?dwell=1`; `04_Connect_Hardware/dwell.ts`): a pointer resting on a control for 0.6 s presses it (a ring fills over
  the time; a text field takes the caret instead), once per rest; a touch, a real press and pointer lock never dwell.
  **Single-switch scanning** (`access scan on`, `?scan=1`; `scanning.ts`): the page's controls are offered one at a
  time every 1.2 s, in page order, the one offered focused and ringed (one that takes no focus as it is gets a
  tabindex for its turn, taken back once the focus has left it, unless the page set that tabindex itself meanwhile),
  and the Space bar presses it (a field offered takes the caret); Space is taken before the
  city sees it. A field taken by the switch, clicked into, focused by a
  card or the dwell, or typed into holds the round until 6 s pass without a key, and a space typed there stays a
  space. A **one-handed pad layout**
  (`access pad left|right`, `?pad=`; `gamepad.ts` `PadHand`): that hand's stick moves and steers, and looks while its
  shoulder (L1 or R1) is held; the left hand's throttle is the d-pad's up and L2 its brake, the right hand's throttle R2
  and the west face button its brake; select is the run latch (it holds until the stick has walked and come home; a
  glance with the shoulder leaves it), select with the shoulder held opens the pad's menu instead, and start is a ping
  for either hand, and that stick's click is the mute; the left hand keeps the d-pad (down enters a car, left and right move the clock, up talks to the person near you on foot) and has no reset or
  handbrake, the right hand keeps the face buttons (south enters, north resets, east is the handbrake, west talks on
  foot) and has no clock keys; a split screen's other seats keep both hands. On a pad without the standard mapping that is read by
  position with four axes or one stick, or not placed yet (only the sticks it is sure of and the first six buttons are
  read: no d-pad, no centre buttons), the left hand keeps its stick and glance and opens doors with the south button,
  and the right hand reads with both hands unless the pad has four axes; a pad read in kernel order keeps the
  one-handed layouts (its d-pad is the hat on axes 6 and 7; with six axes there is none, so the left hand opens doors
  with the south button and has no throttle or clock keys). The action
  card, the way-out card and the lock screen take the same hand: the left hand moves with the d-pad and presses with
  start, the right hand moves on with start and presses with the south button; L1 and R1 stay a glance there. The **screen reader's lines** (`access announce off` turns
  them off; `07_Execute_Actions/announcer.ts`): a live region on the HUD tells of the district walked into (once it
  has been held four seconds), a vehicle beside you and what enters it, a seat taken or left, and every toast, oldest
  first, one line at a time and at most one every 2.5 s; the captions, the microphone pill and Sloane's lines have live regions of their
  own. The **on-screen keys** (`access keys auto|on|off`, `?keys=`) are under Controls. **Auto-fade** (`access fade
  on|off`, the Menu's Auto-fade item, `?fade=`) is the quiet screen above: off, every panel and control stays at full
  strength. The **glass** (`access glass auto|on|off`, `?glass=`, the Menu's Solid glass) is under The glass above.
  Sticky keys are the operating
  system's own feature. How the filter and the zoom look on a real display, and the
  dwell and the scan with a real head mouse or switch interface, are unverified.
- **Glyphs:** every control hint follows the input in use. When a pad is picked up it switches silently to
  that pad's layout: the two letter layouts (A or B at the south button), numbered shoulders and stick clicks,
  or button positions (South, East, North) for a pad it does not recognise. On phones it switches to touch
  labels. Hints are plain letters, numbers, positions and arrows: no platform names, logos or button symbols.
- **Tell Sloane a goal.** From the chip, say what you want in plain words ("make it night and less
  crowded", "it feels laggy", "optimize the metro schedule and run a 24-agent warehouse robotics drill").
  Sloane asks up to five short questions with quick replies (what, which time, where, how: "What time of day would
  suit you?", "Anywhere in particular?", "On foot, or by car?"), then shows a brief: the steps it can apply
  now (clock, quality, sound) are done at once; a goal about work sends a team, one sub-agent per isolated
  Crimson Noir Script lane (`08_Swarm/lanes.ts`, under the lane limits, holding move and a workplace task and nothing
  more), each placed at the desk its words name (the warehouse, the robotics lab, metro operations, the
  control tower, the clearing floor, the gait lab and the rest of the sixteen indoor workplaces; a count in the
  goal is how many, up to 32, in digits or words such as "twenty-four"), and a goal nothing maps to sends two
  scouts (the twin studio and the control tower) that read the city and report, so no goal is a dead end; a goal
  about something the city already has (the shops, the workplaces, the homes, the wardrobe) is answered with where to find it,
  and nobody is sent; a desk this map has no room for asks nobody over and its lanes read the streets around
  where you started; the rest is laid out as a plan, the lanes'
  readings show under the brief as they run, and "Copy brief" gives an engineer a note naming the modules each
  step would touch. For each desk one person within earshot with its skill is asked over (as `recruit` asks),
  and sent in only once you stand within 9 m of that desk's door: the tether is never loosened. The planner
  (`06_Make_Decisions/intent.ts`, `06_Make_Decisions/dispatch.ts`) is deterministic and offline: no language
  model decides anything, no network, and no console syntax is ever shown. A local model may say the one
  sentence Sloane says about a brief in Sloane's own words (the page's router: a local server first, then the
  model kept in this page; never with the provider set to scripted, and never while the model file this page would
  answer with is still to be loaded, since the rewording's 4 s deadline would stop that load: under auto that is only
  until a look finds a server; nor while the model the app runs itself is still to be loaded, which the rewording
  would otherwise be the answer to load), screened like the onboarding's rewording and with every number kept; the
  planner's sentence stands until it answers and whenever it does not.
- **Talk to Sloane.** A message that is talk and nothing else ("hi", "how's it going", "good evening", "who are you",
  "are you a robot?", "thanks") and a question nothing in the city maps to ("what is the meaning of life?") are a
  conversation, not a goal (`intent.ts` Brief.chat): nobody is sent, nothing is applied and no why is asked. A talk word
  beside a goal leaves it the goal ("ok, find the courier" still sends the scouts), an "I don't know" beside a thanks is
  still an "I don't know" ("no thanks" gets the look-around offer), a request worded as a question ("can you find a
  cafe?") or a question about the city's whereabouts ("where's the courier?") goes to the scouts, and talk aimed at
  anyone but Sloane ("talk to the shopkeeper") gets the Company note. With a model answering this page (a local server,
  or a model file kept in this page), Sloane answers your words as themself (`onboarding/voice.ts` sloaneChat). Your
  words pass the same 14A screen the operator tier puts every prompt through first: words it refuses reach no model,
  are not kept, and Sloane only steers back to the city. The model is given Sloane's framing and the last eight turns;
  its reply streams onto the card in whole words, each step through the 14A screen (a refused word stops the model and
  shows nothing of the reply), and everything from the first action line on, read exactly as the action parser reads
  one (`actions.ts` actionCut), is cut and stops the model, because a conversation never acts. The field stays open for
  the next turn: anything that maps to the city ("make it night") is a goal again, a wish to send someone ("send
  scouts") sends them, and what maps to nothing else is the conversation's next turn. While a reply is on its way the
  next message waits in the field (a heard one too) and **Stop** ends the ask; a reply that lands while the card is put
  away is shown and said when it opens. Sloane's own wait is bounded only by the router's (the first piece, a stall, a
  load in this page), so a model loading in this page is never stopped by a deadline of Sloane's. Until the first word
  the card says what the model in this page is doing for that reply, and only for it ("Waiting for the model to finish
  another answer", "Loading the model in this page…", then "Reading the conversation · 40%"),
  and a reply that runs out of time says which wait ran out ("the model in this page wrote nothing for 5 minutes …") beside **Ask again**.
  A conversation is sent a short system prompt of its own (`localCompute.ts` TALK_PROMPT: the two 14A conduct lines and
  the guide's line, without the expertise rule or the city actions, since a conversation is bound to no one and never
  acts), because a model running in the page reads every token of the prompt before it writes one. With no model
  answering, Sloane says so plainly ("No language model is answering this page yet, so I can't chat") and offers the
  ways to get one. On the web copy the page has usually started getting the model that site serves beside it by
  itself once the city was on screen (The site's model), and the card shows that download's line, bar and **Stop**
  (Sloane's chip shows its progress as a hairline along its foot);
  otherwise the first way is that model in one tap: **Get the model · 553 MB** (the size is on the button before
  anything is downloaded), or **Use the model kept here** once this browser keeps it. The tap downloads Qwen3.5 0.8B
  once from the site the page came from, checks it against
  the size and SHA-256 the page was built with, keeps it in this browser exactly as a picked file is kept, and chooses
  it (A model in this page, The site's model). While it comes, a line and a bar on the card show the megabytes and then
  the copy into the page (a hairline on Sloane's chip shows the same), and **Stop** ends the download and keeps
  no model (where the page can, what arrived waits for the next try, which asks only for the rest); a download that
  ends short says why on the card. Once the model is kept, the last thing you said is asked again by itself, and the
  wait reads "Starting the model…
  the first answer takes longer". Where nothing serves that model beside the page (the bare Windows .exe, `dist/index.html`
  opened from a file or from a local server, the NixOS launcher and the flake), or where this browser cannot run a
  model in the page, no such button shows; the Windows app's installer offers its own instead, **Get the model · 1.3
  GB**, copied from beside the app rather than downloaded (The app's model). Then **Choose a model file** (the same
  picker as Menu › Model file; a small `.gguf` such as Qwen3.5 0.8B at Q4_K_M, about 550 MB, runs on a processor
  alone), or a server on this
  computer (Ollama, LM Studio, llama.cpp), with the `OLLAMA_ORIGINS` note on a page Ollama refuses by default
  (anything but localhost, 127.0.0.1 or 0.0.0.0), and **Ask again** once one is there. Where this browser cannot run a
  model file, the picker gives way to its reason. "Where I looked" opens the router's own list of what it tried. How
  well a model converses, and how fast, depends on the model and the device and is not verified here, for the site's
  model as for any other.
- **Sloane's first five minutes.** A visitor who has just walked in from the onboarding is watched quietly
  (`09_Cognition/tutorial.ts`, fed by `07_Execute_Actions/onboarding/useMentor.ts`): when they have done nothing
  for thirty seconds, Sloane says one line in the card, a question and then the how ("Ever wonder what's
  behind you? Hold the mouse button down and drag…"), then settles back into the chip. Opening the wardrobe counts
  as having found it. One line at a time, at least
  forty-five seconds apart, in a fixed order (looking around, walking to The Spire, talking to someone, the M key,
  the clock keys, the wardrobe on Sloane's chip), skipping anything already done (a turn of the head, standing under
  the tower, a prompt sent, M
  pressed, the clock turned) and anything the device cannot do (a touch screen has no console or keys), and
  nothing after five minutes. It is never called a lesson. The line is the script's, or the configured model's
  rewording when it answers in time and keeps the key or name the line needs. Nothing of it is saved; the expert
  path (`?onboarding=0`, "I know my way around") and returning visitors are never watched.

### The first walk (the first-run tutorial)

Sloane's first walk is the first-run tutorial: six stages that a brand-new visitor goes through before the city is
theirs, each one a thing to do rather than a thing to read. It holds the visitor only until they reach the Ring-0
console: the moment the console opens on the last stage, everything is open. A visitor who already knows the console
can end it from any stage with a three-line program typed there. Sloane never calls it a lesson. It is built as a setting (`src/07_Execute_Actions/onboarding/firstWalkStore.ts`
`FIRST_WALK_DEFAULT`, one constant): **on by default**, so every first run of the city shell opens on the walk until it
has been passed once, with `?tutorial=0`, the expert path (`?onboarding=0`) and the sound check (`?soundcheck`, for
that visit) the only ways to keep it away, and `?tutorial=1` the way to walk it again. The pass is kept in this
browser (`localStorage`, key `civic-simulation:first-walk:v1`), written only when the walk is passed (the console
reached on the last stage, or the exit program run); `?boot=tty` never shows it (there is no city to walk).

- **The card** (`FirstWalk.tsx`) stands in Sloane's own style under the readout on a wide screen, in the band above the
  stick and the buttons and under her chip on a phone held upright, between the stick and the buttons on a phone held
  sideways (above the captions and a shop's chip at the foot), and at the foot of the screen while the console is
  open. On a wide screen from 960 px across, Sloane's own open card (her name question, a goal) stands to its left
  rather than under it; anywhere else the walk's card steps aside while hers is open and comes back when she settles
  into her chip. On a phone held upright (under 640 px across, the touch controls on screen) that band is all of the
  city you see between the HUD and your thumbs, so there the card folds: a one-line **strip** under the HUD's header, beside the minimap, always shows the stage's
  number and title, and the card opens under Sloane's chip for each new line and at a tap on the strip. It folds again
  at your next touch outside it (the stick, a drag on the view, a button), after a few metres on the move, or as you
  get into a car; at the wheel a new line is spoken (and told to a screen reader beside the strip) and the strip's
  dot pulses until you tap it. Open, it shows
  Sloane's line cut to as many lines as the band holds (two to six) over the stage's button, and **More** unfolds the
  whole line, what the stage is and the five W's (Less folds them back). A finger dragged across the short card's words
  turns the view, as the first stage asks. Folding is not closing: the strip has no close either, and the walk still
  ends only at the console. Open, it stands under Sloane's chip and above the captions and a
  shop's chip; where that band is short of 7 rem it ends above the buttons, over those chips; and where even that is
  short (beside a car or at the wheel on a short phone) it stands above her chip, over the HUD's header, the strip and
  the minimap.
  It never covers her chip, which the stages ask you to tap. A tablet keeps the whole card. Sideways, where the band between the thumbs is too short for it (large text, or the foot's chips
  taking the room), her chip moves up to the top row and the card stands under it over the HUD's header and readout;
  it stays there until the screen changes size. At the wheel sideways the card steps aside (Sloane still says its
  lines) and comes back when you get out. It names the stage (1 of
  6), says the one thing to do in your device's own words (the keys, the pad's buttons by their layout, or the touch
  controls and the Menu), tells you what it is in words a five-year-old follows, and answers the **five W's** one at
  a time: its button names the next one (**Who?**, then **What?**, **When?**, **Where?** and **Why?**), and each
  answer is just as plain and true of the city as it runs (you, a person on the street and not a floating camera;
  Sloane, the city's concierge; the First Law under every wheel and a parked car that waits for a driver; the sixteen
  workplaces; the closed business-casual wardrobe; the console at the top of the screen, its own language and the four
  laws of the Ring-0 kernel).
  The first card also reads your machine in three rows: the device (a phone, a laptop or desktop, a workstation) and
  its graphics, as the engine sized the city for at boot; the picture tier the city runs at now (it follows the
  quality governor), with a bar from Lite to Peak; and Sloane as the brain readout has her: *Thinking on this device*
  (the model kept in this page, or the one the app carries), *Thinking with a model on this machine* (a model server
  here), *Thinking off this machine* (the gateway), else her default model's progress while it comes, else *Ready to
  plan*, which her scripted planner always is. The row's title is the readout's whole line, the same one `ask` prints
  as its brain row. Reading it asks nothing of the network or the model. It has **no
  close button, no skip and no key that puts it away**; the card says so. Sloane says each line aloud when the sound is on, and the configured model may reword a
  line when it answers in time and keeps the key or command the line needs.
- **The six stages** (`src/09_Cognition/firstWalk.ts`), each finished by what the page sees, never by a button:
  1. **Look and walk**: a turn of the head of about twenty degrees and three metres on foot.
  2. **Talk to Sloane**: a goal sent from the chip in your own words (opening the microphone with `recruit listen`
     or turning the captions counts too).
  3. **The parked fleet**: get into a car (the stage is passed over on a map with no cars).
  4. **Inside a workplace**: stand inside one of the sixteen workplaces (passed over on a surveyed map, which has none).
  5. **Your look**: open the wardrobe card from **Look** on Sloane's chip (or **Change my look** in her list) and put
     it away again (**Done**, its close button or Escape); changing something is up to you. The card is the wardrobe
     described under The character customizer. On a map with shops (the city's five, Lakefront Metro's; see
     Storefronts) a shop does it too: walk in, open its card (B or E on a keyboard, the south face button on a pad, the
     **Browse** chip on touch), try a line on if you like (trying on is free; buying costs credits), and put the card
     away (**Done**, ×, Escape, the console, or walking out). Sloane names the shops only where there are some; the
     walk's card steps aside while a shop's card is open, as it does for the wardrobe. On a map with homes for sale
     (the city's seven, Lakefront Metro's up to seven; see Homes) a home does it as well: step inside, open its
     doorstep card (B or E on a keyboard, the south face button on a pad, the **For sale** chip on touch), read the
     deed (the Micro-Loft's costs nothing to claim; the others need a level and credits), and put the card away
     (**Done**, ×, Escape, B or the console). Sloane names the homes only where there are some, and the walk's card
     steps aside while a doorstep card is open.
  6. **The console**: open it (the ~ key, the left of 1 under Esc; the Menu's **Console** on touch; the card's button,
     or the pad's menu and its Console, on a pad, which also raises the on-screen keys). The moment it opens on this stage the walk is passed: Sloane says the city is yours, the console
     prints her line and where to go from here (Esc closes it, or its **Close** button on touch; `help` lists every
     command), the card goes and the pass is kept. Arriving at this stage with the console already open counts as
     reaching it. Opening the console on an earlier stage passes nothing; the walk goes on where it was. (On the look
     stage the console puts an open wardrobe, shop or home card away, which finishes that stage; the console then
     stands open on the last one, and the walk is passed.)

  Doing a later stage early counts (a car entered while still learning to walk); Sloane says nothing of it until its
  turn would have come. Sloane says each stage as it starts and, after twenty seconds with no progress, one hint, more
  plainly (the nearest workplace by name, distance and compass point, say): never within twenty seconds of her last
  line, and never the same hint twice.
- **A lent hand.** After eight seconds with nothing done on a stage (a turn of the head or a few steps count as
  something on the first), the walk offers help without being asked: the stage's button is ringed in crimson, the
  card offers to do it for you (with the stage's keys or buttons, where it has some), and where the control the stage
  asks for is on screen it is ringed too: Sloane's chip on the second stage and **Look** on it on the fifth on every
  device, and on touch the stick on the first, the **Enter car** button on the third and the **Menu** and its
  **Console** on the last. The rings breathe unless the system asks for reduced motion; in high contrast they are
  yellow, dashed and still, so they are never mistaken for the focus ring, and they step aside while the dwell click
  marks a control. The hand is taken back the moment the stage is done.
- **The marker.** From the start of the car and indoor stages a **marker** stands over the nearest parked car or the
  nearest workplace's doorway, labelled *Parked car* or *Workplace door* with its distance (where no car is parked,
  the nearest one in traffic, labelled *Car*), and a crimson double ring
  marks it on the minimap (at the map's edge, on its side, when it is farther than the map shows). Its chip is drawn
  only while the place is in front of you (in split screen, in player 1's view). The marker is drawn by the HUD alone:
  it is no ping, nothing rallies to it and it never reaches the realm.
- **The accessible path.** Every card has one button that has Sloane do the stage's action for a visitor who cannot
  (a switch, a screen reader, a phone with no keyboard): *Walk for me* turns the head and walks four metres; *Plan one
  for me* plans "make it night" as the chip would; *Take me to a car* puts you down at the nearest parked car's door
  and opens it; *Take me inside* puts you down just inside the nearest workplace's doorway; *Open the wardrobe* opens the
  wardrobe card (the walk's card steps aside while it is open, and **Done** brings it back); *Open the console* opens
  the console, which ends the walk, so the walk is completable with taps alone. Everything goes through the same controls the operator
  tier has (`engine.simControls`), never past the realm: the car's door is the realm's to open, as always.
- **The exit program**, for a visitor who already knows the console: typed there one `noir` line at a time on any
  stage (the console's session keeps `seal` and `swarm` between lines), it ends the walk at once:

  ```
  noir let seal = verify_ring0();
  noir let swarm = spawn_subagents(24, "sim2real_workplaces");
  noir unlock_city(seal, swarm);
  ```

  The three words are ordinary Crimson Noir Script intrinsics (`docs/crimson-noir-script.md`) behind an exam the city
  wires into the console (`src/07_Execute_Actions/onboarding/exam.ts`). None of them bypasses the Ring-0 gate or the
  elite tier, and the exam has no write of its own. `verify_ring0()` is a seal: a 32-bit hash of what holds right now
  (the four laws by rank and title, the gate's fifteen checks by name, the page's air gap as the host vouches for it,
  the Ring-0 audit standing) salted with a number drawn once per page load, so it is 0 when any of that fails and a
  number typed from memory never matches. `spawn_subagents(n, role)` sets up to `n` sub-agents (at most 32) to work for
  the role through the same team runner Sloane's goals use: one lane each, a small Crimson Noir Script program at one of
  the sixteen workplaces, dealt round the desks in order (twenty-four are two at each of the first eight and one at each
  of the rest), under the lane limits and the Ring-0 gate. It works from wherever you stand, a room or a street with
  nobody near, and anyone within earshot who has a desk's skill is asked over too. The one role today is
  `sim2real_workplaces`. It answers with how many lanes are still running after their first tick, never the number
  wished for, says which team it replaced, and opens nothing while the page is not contained or the realm is halted. On
  a map without workplaces (a surveyed region) its lanes read the city around where you started and nobody is asked
  over. The swarm stays at work after the city opens: `lanes` shows it, `lanes stop` closes it, and the MIC chip reads
  "Team 24 · 16 workplaces". `unlock_city(seal, swarm)` opens the city for a seal that matches the live one and a swarm
  of one or more, refuses with its reason otherwise, and after the pass answers that the city is already yours. After
  each line the console prints what the doors said. In the console shell (`?boot=tty`) there is no city and no exam: the
  three words answer so. `tutorial status` reads the stage and `tutorial program` the program; there is no `tutorial off`.
  `tutorial` alone reads the stage and lists the console lessons (below).
- **Debug hooks** (`?debug`): `__SIM__.walk()` is the stage on the card (`null` when off or passed) and
  `__SIM__.walkNote(event)` reports an event into it, for the browser smoke. Its `walk` scenario does the whole walk
  on the accessible path in CI's Chrome (the machine rows, the console opened early passing nothing, every button,
  the lent hand and its rings, both markers, the console ending the walk with Sloane's line printed, the pass kept, and
  the exit program after it); `walkhome` ends it with the ~ key; `walkphone` waits for the hand lent on the touch
  stick, opens the console from the touch Menu on an early stage (nothing passes) and ends the walk there with the exit
  program, the ring and any marker gone after it. How the card and the rings stand on a
  real phone, a pad or a screen reader is unverified.
- **Verified:** the stage engine, the switch and the store, the page wiring and the lines' plainness, admissibility
  and brand scrub are pinned by the node tests. How the card stands on a real phone, a pad and a screen reader is
  unverified.

### The console lessons (the tutorial's second stage)

The first walk ends at the console; from there the second stage is optional, sixteen short lessons typed in the
console itself (`src/07_Execute_Actions/terminal/lessons.ts`): ten in Crimson Noir Script, then six on the console's
files, programs and shell (see "Files, programs and the shell"). The banner the console prints when the walk ends says
so ("When you like, tutorial lists sixteen short lessons: Crimson Noir Script, then files and the shell."). They work
the same in the city's console and in the console alone (`?boot=tty`), where the city's tables are empty and their
numbers read 0.

- **`tutorial`** prints the walk's stage, then the lessons under two headings, each marked "(finished)" once finished.
  In Crimson Noir Script: 1 your first line, 2 names that remember (`let`, `let mut` and the session's memory), 3 kinds
  of numbers (i32, u32, f32, bool and `as`), 4 choosing and repeating (`if`, `for`, `while`), 5 your own words (`fn`),
  6 reading the city (`crowd`, `cars`, `kernel`, `frame` and `query`), 7 the walls (the step budget, list edges, a stop
  keeping what printed before it, call depth), 8 switches inside numbers (`&`, `|`, `^`, `~`, `<<`, `>>`, `popcount`),
  9 four at once (`f32x4`, `splat_f32x4`, `hsum`, `load_f32x4`), 10 under the hood (`noir asm`). On files and the
  shell: 11 where you are (`ls`, `cd`, `pwd`, `..`, `~`), 12 files that stay (`mkdir -p`, `>`, `>>`, `cat`, `ls`, `rm`,
  and what is kept between visits), 13 joining programs (pipes with `wc`, `tr`, `seq`, `grep`, `sort`, `head`, and
  `man -k`), 14 names in the shell (variables, `${#name}`, quotes, `$(( ))`, `$( )`), 15 loops and questions (`for`,
  `if test`, `&&`, `||`, `$?`, `*`), 16 your own program (a script: `#!/bin/sh`, `sh`, `chmod +x`, `ls -l`).
- **`tutorial <n>`** starts lesson n. It opens with the five W's (who, what, when, where, why), each answered in words a
  five-year-old follows, and then gives one line to type, on a row of its own under "try 1 of 3, type this line:".
  The console runs the line as it always does; when it is the lesson's line and prints what the lesson says it prints,
  the lesson says what just happened ("yes: …") and gives the next line. A `noir` line counts as the lesson's with its
  spaces aside; a shell line counts as the shell reads it: outside quotes, a space beside one of `|`, `;`, `&`, `<` and
  `>` is yours to leave out, but one between two of them keeps them apart (`& &` is not `&&`), as does one between a
  number and `<` or `>` (`echo 2 > f` is not `echo 2>f`); inside `$(( ))` every space is yours to leave out; inside
  quotes every space counts, as the shell prints it, except inside a `$( )`, which is read like any command; a loop or
  an `if` typed over several rows (Enter after `do`, or Shift+Enter) counts as the one line; and every other space
  counts (`ls /bin` and `ls/bin` are different lines). A shell line is judged once the shell is back at its prompt with
  every typed line read, after everything the line printed, however long it took (a slow phone), and even while a job
  left in the background (`&`) still runs. While it runs, an empty Enter, `tutorial hint`, the list or a `noir` line
  changes nothing; but it is not judged after Ctrl+C or the Stop button, or once the lesson has moved on (`tutorial
  next`, `stop` or `<n>`), and a shell line typed while another still runs waits behind it, so neither of the two is
  judged: type the lesson's line again at the prompt. A line of your own passes without a word, even
  one that prints the same thing; a line of the same command that stops with an error (any `noir` line in a `noir`
  lesson, an `ls` for an `ls` line), on any try (one that is meant to stop too), gets a pointer back to the line, and
  the lesson's own line doing something else (a name it needs forgotten by `noir reset`, a folder it needs not made
  yet) is told so, with `tutorial hint` saying what it needs. After the last line the lesson is finished and names the
  next one.
- **`tutorial hint`** gives the line again with a tip, **`tutorial next`** skips it (skipping the last line finishes the
  lesson), **`tutorial stop`** ends the lesson where it was, and starting another lesson replaces the running one.
- **The finished marks** are kept in the page's local storage (`civic-simulation:lessons:v1`, in the city and in the
  console alone); a browser that refuses storage keeps them for the visit. The console merges its marks with the
  stored ones every time it reads or writes them, so a console opened before the city was up, or a second tab, never
  wipes marks already kept.
- **What the lessons leave behind:** lessons 2 to 5 and 7 make names (`apples`, `count`, `cats`, `cake`, `n`,
  `total`, `k`, `sq`, `sign`, `a`, `down`), which stay in the console's session like any other until a new `let` or
  `fn` of the same name, `noir reset`, or a reload. Lessons 14 and 15 set the shell's `pet`, `n` and `f`, which last until set again, `unset`, or
  the page reloads. Lessons 12 and 16 write their files only under `~/lessons` (lesson 12's `note.txt`, which it
  removes again at its end, and lesson 16's script `hi`), and since that is in your home folder, the script is kept
  between visits; lessons 11 and 12 move the shell's folder (`cd`), and nothing else is changed.
- **Nothing to type closes the console:** no lesson line holds a backtick or starts with `^`, since on some keyboards
  that key, pressed alone on an empty line, closes the city's console. Lines may hold `~` and `^` after their first
  character, where the console types them.
- **A shell lesson needs the console's shell,** which both consoles have; a console without one prints the lesson whole
  and says it cannot run its lines.
- **Verified:** every line a lesson asks for, and the output it says that line prints, is run through the real
  console in `lessons.test.ts`, with its operating layer on: in a console with no city and in one with a small city,
  each lesson in a fresh console, all sixteen one after another in one console, twice, and each shell lesson after a
  `cd` elsewhere and a name already set; the language lessons also in a console with no shell. The same file pins what
  the lessons say about the language (a new `let` makes a new name while `=` is refused, a bare `3` beside `1.5` is
  taken as `3.0`, a `fn` can come anywhere on a line but never inside `{ }`, the million-step wall, one `f32x4` sum
  being one order, `noir asm print(1 + 2);` being five orders that cost five steps) and about the shell (`cd` alone goes
  home, `>` starts a file afresh, `&&` runs on only after a command worked, `$((7 / 2))` is 3, a `#` at a word's start
  begins a note the shell skips, a script's path is refused until `chmod +x` while `sh` runs it anyway, a script in
  `~/bin` runs by its name, `man -k` searches only the pages' names and one-line summaries, `${#name}` counts every
  character, `unset` takes a name away, `*` matches any characters, the home folder outlives a reload and `/tmp` does
  not), that no shell lesson writes outside `~/lessons`, that no lesson names how many programs `/bin` holds (the
  lines that read `/bin` as a whole pass with a bigger `/bin` too, so a program added later leaves every lesson true),
  how a shell line is compared, and when it is judged: a line
  still going after its first moment when it ends, also with a background job running and over several rows; not after
  Ctrl+C, a line typed behind it or a lesson moved on. The browser smoke's
  `tty` scenario lists the lessons, runs lesson 1 line by line in Chrome and sees its finished mark kept and listed, and
  runs lesson 11's first two lines through the shell.

## The character customizer

Sloane's chip has a **Look** button ("Change my look" in the full list) that opens the wardrobe card
(`07_Execute_Actions/Customizer.tsx`). The console's `look` edits the same look (see Ring-0 console).

- **The body** (`03_Spawn_Agents/humanoid.ts`) is one smooth person, lofted from rings over a skeleton of fifteen
  bones (trunk, chest, head; thigh, shin and foot; upper arm, forearm and hand; both sides), every vertex tied to
  two bones with a weight. The four outfits are part of the loft (a jacket hem, a shirt front between the lapels,
  the skirt, the tie, the hair in its styles, glasses, the bag, the cup), and a near and a far version of each body
  are built at boot (about 1,300 and about 400 vertices). Everything is written by hand in that one file: no
  imported mesh, skeleton or morph target. The crowd's vertex stage (`03_Spawn_Agents/crowdBody.ts`, WGSL built
  from the same numbers) shapes the face, reshapes each vertex by the body sliders, solves each leg from where its
  foot is (a planted foot keeps its spot of ground through its stance and rolls from heel to toe; the pelvis drops
  what the planted leg cannot span at the ends of a stride; a person who stops stands with their feet together),
  swings the arms with the speed against the legs, turns the chest and the head, blends its two bones, then applies
  the spring-damper tilt, the stature, the heading and the place, with the normals carried through the same
  arithmetic, so a wide shoulder is lit as the round thing it is. Pedestrians do not stare: a person looks you in the
  eye only while you are talking to them, which means a recruit standing by at your side (called over, facing you,
  not sent to a rally point) or the person you talk with (see Talking to people), whom the conversation names to the
  engine (`setTalkingTo`) as it opens and lets go as it closes. Their head and chest turn round to you over about
  0.4 s and back over about 0.6 s once it ends; they hold your eye out to six and a half metres and let it go by
  eight and a half, where the engine also stops naming them by itself, as it does on another floor (a conversation
  closes past 6.1 m or with their feet 1.2 m above or below yours, so as you walk or run away at 30 frames a second and
  more it closes first, in the tests' race with a fresh physics state each frame; a state that arrives late is not
  covered); from a car nobody looks. When you get into a car, ride to another floor or are moved more than
  about a metre in a moment, their head turns back from where you stood instead of swinging after you, and someone you
  are still talking to then turns round to where you are now.
  Walking round behind someone you are talking to, you see their head swing back to the front. Everyone else looks
  the way they are going, the head leading a turn and staying ahead when they step backwards. The CPU runs the same
  arithmetic for the card's silhouette, its face view and the tests, so the body the card draws is the body the
  street draws, to the number.
- **The face.** The skull is twelve-sided rings from the chin to the crown, each ring in a region (the chin, the
  jaw, the cheekbones, the brow line), and the features are small lofted pillows laid on the skull's own front: two
  eyes (a white with an iris in front), two brows, a nose rooted on the skull, the lips, two ears. Seven face
  sliders of sixteen steps each move their region and nothing else: **Brow** (up and forward), **Jaw** (width,
  strongest at the jaw line and whole at the chin), **Chin** (forward), **Cheekbones** (out and up), **Nose**
  (scaled about its root), **Eyes** (apart along the skull's curve), **Lips** (fuller about the lip line). Step 8 is
  exactly the base face. An **Age** of eight steps fades the skin a little toward its own grey and greys the hair
  from the middle of the slider up; an **Undertone** (neutral, warm, cool, olive) tints the skin in linear light
  before rain mode and the dissolve see it. The hair comes in five styles (short, long, bob, bun, bald), each a
  set of pieces of the loft. The features are drawn by the near body's eye pass alone: the shadow map and the far
  body (past the level-of-detail cut) leave them out, so the shadow shader and the distant crowd cost what they
  did. The iris keeps the colour the street's hash gives it (the words have no room for it).
- **The wardrobe** (`03_Spawn_Agents/look.ts`) is the crowd's own, and closed by construction. A look is
  sixty-six slots: the body, eight body sliders (height, mass, muscle, shoulders, hips, legs, posture, head),
  seven face sliders (brow, jaw, chin, cheek, nose, eyes, lips), and the fifty dress slots (skin, age,
  undertone, vitiligo, freckles, hair style, curl, hair colour, headwear, headwear colour, facial hair, hearing
  devices, prosthetic, prosthetic finish, layer, cut, top, top weave, trim, bottom cut, bottom, bottom weave, shirt,
  shoe style, shoes, shoe finish, heel, tie, tie style, scarf, lapel pin, eyewear, frames, headphones, watch, bag, bag style, cup, umbrella, the tattoos on the left hand, the
  right hand, the neck and the nape with their one ink, the sleeves, the tattoos on the left and right forearms, the legs, and the tattoos on the left calf and the right ankle), every one an index into the crowd's catalogue: the four bodies `crowd.ts` draws (suit, smart casual, pantsuit, skirt
  suit), its eleven optional pieces (tie, bag, cup, long hair, glasses, the hair cap, a bob, a bun, the face, a
  coat, a scarf), its twenty-one colour palettes verbatim (`look.test.ts` reads them out of `crowd.ts`'s source, so
  they cannot drift), the ninth hair colour the shader mixes in, and the sliders' steps. The height is 32 steps from 1.50 m to 2.05 m; mass, muscle,
  shoulders, hips, leg length, posture and the seven face sliders are sixteen steps each; the head and the age
  eight. The module ships no colour, piece or body of its own, so nothing stored, typed or shared can dress anyone
  in anything the crowd does not wear today: `validateLook` accepts nothing but an object with those slots, each
  within its body's options (the genome's later slots, vitiligo, freckles, the accessory word's four, the tattoo
  word's five, the sleeves, the forearms, the legs, the calf and the ankle among them, may be left out and read as none). A
  look kept before the layers existed (twenty-nine slots) is upgraded on the way
  in with the jacket, a matching trim and no scarf (`upgradeFaceLook`); one kept before the face existed (twenty
  slots) with the base face, the middle age and a neutral undertone, its hair style carried (`upgradeFigureLook`);
  one kept before the sliders existed (fourteen slots, with `build`) has its height and build carried onto the new
  sliders and the rest set to the middle (`upgradeLegacyLook`).
- **The layers and the dyes.** The **Layer** is the outer garment: the jacket (the body's own, as before), shirt
  sleeves (the jacket off: its slot wears the shirt's cloth, and the jacket's and the trim's rows leave the card),
  or a coat (a shell of the loft over the trunk from the hips to the collar, worn by the near and the far body,
  with the jacket's sleeves in its cloth). The layer owns the top's dye: under a coat the **Top** row offers the
  seven coat cloths (as many as the body's jacket palette holds, so the same bits carry it), and matching trousers
  keep the jacket's cloth, not the coat's. The **Trim** is matching (no line shows) or one of seven cloths on the
  lapels, the collar band and the cuffs. Those lines, and the shirt's V between the lapels, are no vertices: the
  fragment stage cuts them from the body's rest position (`humanoid.ts` `GARMENT`: the V closes on the chest and
  widens to where the jacket opens at the collar ring, the lapels run three centimetres beside it, the shirt's
  collar stands above the opening, the collar band is the trunk's cloth above the collar line, the cuffs the
  sleeves' below the cuff line; a coat's V closes higher), so a trim costs the shadow pass nothing. The **Scarf**
  is none or one of seven cloths: a wrap at the neck on both bodies and a tail down the chest on the near one. The
  street's hash dresses one pedestrian in five in shirt sleeves, three in twenty in a coat, one in five with a
  contrast trim and three in twenty-five with a scarf. The slot a band of the body paints is now one slot per band
  (the lower ring's, flat): a jacket's hem over the trousers no longer shows the slots numbered between them.
- **Skin and build.** The **Skin** row holds the eight tones the crowd wore first and, after them, the ten tones of
  the Monk Skin Tone Scale (`mst-01`, lightest, to `mst-10`, deepest; the scale is Dr. Ellis Monk's, published by
  Google under CC BY 4.0, credited in `NOTICE.md`). The street's hash now dresses everyone in a Monk tone, the ten
  evenly, so the deepest tones the crowd never wore before are as common as the lightest; the older eight stay for
  looks that chose them. **Vitiligo** (none, hands, face, hands and face, scattered, widespread, one side) pales
  patches of the skin toward a milky cream, two octaves of value noise over the body's rest position past an edge
  the pattern sets, so a patch keeps its place as the person walks and shows clearly on a deep tone and softly on a
  light one, as it does. **Freckles** (none, light, medium, dense) are dots of about a centimetre and a half, thickest
  over the cheeks and the nose, fewer on the rest of the face, the hands and the neck, never on a paled patch; the
  far body keeps the patches and drops the freckles. Where on a person they fall is the person's own (an offset from
  their seed, like the iris), so two people wearing one code are not marked alike. Two pedestrians in a hundred have
  vitiligo and about one in six freckles, whatever their tone. A **Build** row heads the body sliders: eight frames
  (slight, lean, athletic, muscular, broad, stocky, soft, full: the somatotypes' span in plain words) that set mass,
  muscle, shoulders and hips together; any slider moved after is your own, and the height is never a build's.
  `look build athletic` does the same at the console.
- **Hair, headwear and face shapes.** The **Hair** row holds thirty-two styles: the five every look had (short, long,
  bob, bun, bald, their numbers kept) and buzz cut, fade, side part, afro, tapered afro, afro puff, top knot, ponytail,
  braided ponytail, cornrows, cornrow ponytail, box braids, braided bun, braided updo, locs, short locs, locs updo,
  twists, long twists, twist-out, layered, half up, undercut, centre strip, waves, bun with fade and side part bun. Each is
  the hair's pieces (the cap, the length, a bob, a bun, and three new shapes: a full rounded shell, a puff on the crown
  and a tail) and a paint over them (cropped close, faded or shaved at the sides, a parting, cornrows' rows, braids'
  plaits, locs' cords, twists, waves round the crown). A **Curl pattern** row (1A to 4C, or "as styled") lays the
  hair's own texture over any style: straight streaks, waves, curls, coils, finer down the scale; every pedestrian
  has one. A **Headwear** row (none, hijab, turban, head wrap, kippah, durag, beanie, flat cap) with a **Headwear
  colour** row of eight cloths: a hijab covers the head, the ears and the neck with the face open; a turban and a
  head wrap are a wound crown above the brow (the wrap printed in two shades); a durag, a beanie and a flat cap a snug
  crown (the cap with its peak), the length below them still showing; a kippah is painted on the crown. They are
  clothing, worn plain, with no symbol printed on any of them. A few pedestrians wear one (a hijab or a head wrap for
  about seven women in a hundred; a turban, a kippah or a flat cap for about five men in a hundred). The far body
  draws no headwear shapes: it paints the hair's cap in the cloth. A **Face shape** row above the face sliders
  holds twenty-four starting faces named by their shape alone (oval, round, square, heart, long, diamond, triangle,
  rectangle, their softer, broader, narrower or more defined kin, and four that move one feature); each sets the
  head and the seven face sliders, and any slider moved after is your own. At the console: `look hairStyle afro`,
  `look curl 4C`, `look headwear hijab`, `look headwearColour 3`, `look face heart`.
- **Facial hair, hearing devices and prosthetics.** A **Facial hair** row (none, stubble, moustache, goatee, short
  beard, full beard, long beard) paints the face in the hair's colour, greying with the hair; the long beard is a
  shape of its own below the chin. A **Hearing devices** row (none, hearing aids, cochlear implant, cochlear implants,
  implant and aid) puts a hearing aid behind the ear, or a cochlear implant's processor behind the ear with its coil
  on the side of the head; on the near body only, the far body is too small to show them. A **Prosthetic** row (none,
  left arm, right arm, left leg, right leg, both arms, both legs) with a **Prosthetic finish** row (matte, carbon,
  chrome, skin-matched) paints the hand and wrist below the sleeve, or the shin and the ankle below the knee, with the
  socket's line; a leg shows where the leg is bare (under a skirt, or below cropped trousers and culottes), and
  trousers cover it as they would. Some
  pedestrians have them too (facial hair for about forty-five men in a hundred, hearing aids for about two people in
  a hundred, an implant for under one, a prosthetic for one). At the console: `look facialHair goatee`, `look hearing
  cochlear implant`, `look prosthetic left arm`, `look prostheticFinish carbon`.
- **Weaves.** A **Weave** row (plain, twill, herringbone, pinstripe, chalk stripe, houndstooth, glen check,
  windowpane, tartan, tweed, linen, silk, cashmere, merino, batik, strip weave) weaves the jacket's cloth (the coat's
  under a coat, and a matching trim with it), and a **Trousers' weave** row (**Skirt's weave** on the skirt suit) the
  bottom's. Its first option, **matching**, wears the jacket's weave when the trousers are the jacket's cloth and is
  plain otherwise. Fine threads fade to the cloth's own shade at a distance, so a far pinstripe suit reads as a
  slightly lighter cloth. Silk is smoother, and linen, tweed and cashmere drier. About four pedestrians in ten wear a
  woven top. At the console: `look topWeave herringbone`, `look bottomWeave matching`.
- **Cuts and garments.** A **Cut** row (**Coat's cut** under a coat) cuts the outer layer: notch lapel (as every
  jacket was), peak lapel, shawl collar (faced in satin), double-breasted (two rows of buttons), band collar (closed
  to the neck, buttoned), turtleneck (a knit up the neck under the open jacket), waistcoat (the sleeves the
  shirt's, a lining at the back), cardigan (a ribbed knit, buttoned), open front (the shirt down to the hem),
  belted, cropped (the shirt below the waist), wrap front, zip front, side closure, quilted (diamond stitching) and
  patch pockets. Each is named for the cut, never for a people's dress. A **Garment** row above it dresses the outer
  layer in one of forty-four named tops (suit jackets, blazers, evening jackets, band-collar and side-closure
  jackets, waistcoats, cardigans, cropped, belted, wrap, quilted and zip-front jackets, a trench coat, overcoats, a
  long band-collar coat, a wrap coat and a quilted coat): it sets the layer, the cut and the weave (the evening
  jackets' facings take the darkest trim) and keeps your colours, so every garment comes in every colour the body's
  palette holds. A band collar, a turtleneck, a zip front, a side closure and a quilted jacket take the tie off.
  Under shirt sleeves the jacket is off and its cut is not shown. About three pedestrians in ten wear
  a cut other than the notch lapel. At the console: `look cut double-breasted`, `look garment belted trench coat`.
- **Trousers and skirts.** A **Trousers' cut** row (**Chinos' cut** on smart casual, **Skirt's cut** on the skirt
  suit) cuts the lower garment. Trousers: straight (as every pair was), pressed crease, pleated, turn-ups, side stripe
  (in satin), wide-leg, tapered, flared, cropped (ending above the ankle), culottes (ending at the calf), high-waisted
  (the trousers' cloth up to the waist where it shows: in shirt sleeves or under a cropped jacket), belted (a belt
  where the waist shows), piped seam, slim, pleated turn-ups and palazzo. Skirts: straight (as every skirt was),
  pencil, A-line, pleated, box pleat, wrap, midi (to mid-calf), midi pencil, midi A-line, back vent, button front,
  tulip, panelled, high-waisted, belted and flared. The wide-leg, palazzo, flared, culottes, tapered and slim trousers
  and every skirt cut but the straight, the back vent, the button front and the belted change the shape (a wider or
  narrower leg, a skirt that swings out, narrows or reaches mid-calf), and the silhouette on the card shows it; the
  rest are lines on the cloth. Under a coat a skirt does not widen. Changing between the skirt suit and the other
  bodies puts the cut back to straight. A **Trousers** or **Skirts** row above it holds the twelve named pairs of
  trousers (pinstripe suit trousers, glen check trousers, pleated chinos, pleated tweed trousers, turn-up wool
  trousers, dinner trousers, wide-leg trousers, palazzo trousers, tapered chinos, flared trousers, cropped linen
  trousers, twill culottes) or the eight skirts (pencil, midi pencil, A-line, midi A-line, pleated, box-pleat check,
  wrap and button-front): each sets the cut and the weave and keeps your colours. Only the ones your body wears are
  listed, and the console refuses a skirt on a trouser body. About one pedestrian in three wears a lower cut. At the
  console: `look bottomCut midi`, `look garment wide-leg trousers`.
- **Shoes, frames, a watch and a lapel pin.** A **Shoe style** row sits above the **Shoe colour** row: plain (as every
  shoe was), lace-up, cap toe, wingtip, loafer, buckle strap, two-tone, sneaker, flat, ankle boot, lace-up boot and
  knee boot, painted on the shoe in its own colour (the laces, a toe cap, a wing's line and its perforations up close,
  a loafer's saddle, a strap and its buckle, a cream upper, a sneaker's white sole, a flat's low sides showing the
  hose or the sock). A boot's shaft shows up the leg where the leg shows: under the skirt, and below cropped trousers
  and culottes; full-length trousers hide it, as they would. The ankle boots stop above the ankle and the knee boot
  just below the knee, over a prosthetic shin as over the hose. **Frames** finish the glasses: black (as every pair
  was), tortoiseshell, steel, gold tone, navy, burgundy, clear and browline (a black brow over a steel lower rim); the
  row shows only while glasses are worn, and the silhouette's rims wear the finish. The **Watch** is on the left
  wrist: none, a steel three-hand, a tourbillon chronograph (a gold case, its movement showing through a navy dial),
  a leather strap or a smartwatch; it is drawn over a prosthetic hand as over the skin. The **Lapel pin** is on the
  left lapel, or at the breast where the cut has no lapel to speak of: none, a rank pin (a plain gold disc with a
  ring), a silver bar or a buttonhole flower. The pins are plain shapes with no emblem, and the row leaves the card in
  shirt sleeves, with the jacket. All four are paint on the shoe, the rims, the hand and the jacket the crowd already
  draws: no piece is added. The far crowd shows the shoe styles and the boots; the frames, the watch and the pin are
  the near body's. On the street a little over half the pedestrians wear a shoe style (one of their body's eight),
  a little over one in four a watch (steel, leather or a smartwatch, never the tourbillon), half of those in glasses frames
  other than black, and about one in thirty-five a silver bar or a flower on the lapel (never the rank pin): the
  tourbillon and the rank pin are the watch shop's. At the console: `look footwear wingtip`, `look watch smartwatch`,
  `look frames tortoiseshell`, `look lapelPin silver bar`.
- **A shoe's finish, a tie's style and a bag's.** A **Shoe finish** row follows the shoe's colour: leather (as every
  shoe was), polished, patent (a near mirror, a shade deeper) and suede (no shine, its nap a shade lighter), on the
  shoe and on a boot's shaft, in any style and colour. A **Tie style** row follows the **Tie** on the suit, the one body
  that wears one: plain (as before), a repp stripe, a pin dot, a foulard's small diamonds, a knit's ribs, satin's
  sheen, a check and a tie bar (a steel clip across it at the chest); a pattern's second colour is a light shade of the
  tie's own. A **Bag style** row follows the **Bag**: the briefcase (as before), brass clasps under a flap's seam,
  carbon twill, a brushed aluminium case with a black handle, canvas in leather trim, quilted, pebble grain and saddle
  stitched. The tie's and the bag's rows show only while there is a tie or a bag to style. All three are paint and
  sheen on the shoe, the tie and the bag the crowd already draws: no piece is added, and the far crowd keeps them plain.
  On the street half the shoes have a finish (the suit's polished, the smart-casual body's mostly suede, the pantsuit's
  and the skirt suit's polished or patent), half the ties a style, and a little under half the bags one, never carbon
  twill or aluminium, which are a chosen look's. At the console: `look shoeFinish patent`, `look tieStyle repp stripe`,
  `look bagStyle carbon twill`.
- **An umbrella and headphones.** An **Umbrella** row follows the **Cup**: none, folding (furled, in the right hand,
  the tip down and the arm swinging as with a bag), walking (a long furled one with a straight handle, carried the same
  way) and open (held up in the right hand, the arm still as with a cup, a black canopy over the crown). The umbrella
  takes the cup's hand: the **Cup** row leaves the card while one is carried, and the cup comes back when it goes. A
  **Headphones** row follows the **Frames**: none, over-ear (cups over the ears and a band over the head), on-ear
  (smaller cups and a thinner band) and earbuds (a bud and a short stem at each ear), in charcoal. Both are meshes on
  the near body (the furled umbrella moves with the hand, the open one with the chest, the headphones with the head),
  shown in the city, in a shop's mirror and in the card's outline, whose box widens to an open canopy; the far crowd
  carries neither. On the street one free hand in twenty carries a folding umbrella and one a walking one, never open
  (the city's rain is not drawn per person), and of the heads with no headwear and no hearing device about three in a
  hundred wear on-ear headphones, two and a half over-ear and one and a half earbuds. Neither is anyone's brand. At the
  console: `look umbrella open`, `look headphones over-ear`.
- **A heel.** A **Heel** row follows the **Shoe finish**: none (the shoe flat on the ground, as before), a block heel
  (4 cm, broad), a mid heel (6 cm, tapered) and a high heel (8 cm, tapered to a point), under any shoe style and in the
  shoe's colour (white under a sneaker; a flat on a heel is a court shoe). The toes keep the ground, so the foot
  pitches toes down and the person stands higher by about two thirds of the heel (2.7, 3.9 and 4.9 cm on the base
  body), walking or standing, and the heel stands upright under the shoe's back with its foot flat on the ground. On
  your own body the first-person eye rises with it. The card's outline stands on the heel too. The far crowd stands
  flat. On the street about one pair of the pantsuit's and the skirt suit's shoes in eight stands on a block heel, one
  in eleven on a mid heel and one in fourteen on a high one; the suit and the smart-casual body wear none. At the
  console: `look heel high`.
- **Tattoos.** A design on the **Left hand**, the **Right hand**, the **Neck**, the **Nape** (the genome's word 7),
  the **Left forearm**, the **Right forearm**, the **Left calf** and the **Right ankle** (word 8; the person's own sides), and one **Ink** for all of them. There are sixty-four designs in eight families of
  eight (`03_Spawn_Agents/tattoo.ts`): flowers, stars and rays, circles and orbits, shapes, bands, spirals, sprigs and
  pictures (a paper plane, a sailboat, a lighthouse, gulls in flight and others). Each is a plain drawing named for
  what it shows, never a people's, a faith's or a clan's sign. A design is one drawing, two or three stacked, or a
  band round the wrist or the neck. The near body's fragment stage draws it from the skin's rest position
  (`crowdTattoo.ts`, its WGSL written from those tables), so it moves with every pose, and on the skin alone: a
  sleeve, a collar, a scarf or the hair is never inked. A forearm's design shows only with the sleeves rolled: the
  **Sleeves** row (full or rolled; not shown under a coat, which keeps its sleeves down) rolls the top's sleeves, and
  the shirt's under a jacket, to just below the elbow (1.10 m when standing), the forearm below them bare skin with
  its own marks, its tattoos and, on a prosthetic arm's side, the limb's finish, under a turned band of the sleeve's
  cloth. Both the near and the far crowd draw the rolled sleeves. The calf's and the ankle's designs show where the leg
  is bare or sheer: the **Legs** row (as hashed, as before, about one in two in dark hose or a dark sock; bare; sheer,
  the skin a little over a third of the way to the hose's dark, and the design dimmed as much; or opaque, which hides
  it) sets the skirt suit's hose, and the sock or the bare ankle below cropped trousers and culottes; full-length
  trousers hide the legs, so the row is not shown with them. The calf shows on the skirt suit alone (culottes come
  down over most of it), the ankle below cropped trousers and culottes too. A boot's shaft covers the ankle, and a knee
  boot's the calf too. Both crowds draw the legs as chosen. The far crowd and the shadow pass draw no design, and a
  design fades out as its wearer walks away. On the card the tattoos are one section instead of a row per slot: **Zone**
  (a dot on a zone that holds a design, and a note where something covers it in the city: a prosthetic arm on that
  side, the cup in the right hand, a turtleneck under a jacket or a coat on the neck, trousers, boots or opaque legs on
  the calf and the ankle), **Design family** (none clears
  the zone; another family wears its first design at once), **Design** (the family's eight) and **Ink**, eight
  swatches: black (as every tattoo was), indigo, white, gold leaf, luminescent, brick red, forest green and grey wash.
  Gold leaf has a metal's sheen and luminescent a faint glow of its own; both are the ink studio's, and the street
  never wears them. Every ink stays legible on every skin: the line is the skin taken nine tenths of the way to the
  ink, and where that stands out from the skin by less than 3:1 (WCAG's contrast for graphics), a thin halo just
  outside the line takes the skin toward a warm white (round a dark line) or a brown-black (round a light one) just
  far enough to reach 3:1, and no further. One passer-by in five carries a tattoo, drawn from their seed as the rest
  of their look is (`look.ts` `streetTattoos`, the shader's own draw): one zone or two, each a design after the
  studio's twelve, in one ink, about seven carriers in ten black, one in seven grey wash, one in fourteen indigo, then
  brick red, forest green and white. About one passer-by in ten shows theirs on a hand, the neck or the nape; three
  carriers in eight are inked on a forearm and roll their sleeves to show it unless they wear a coat (about six
  passers-by in a hundred: `lookFromSeed` and the shader agree on every one of 20,000); the rest are inked on the calf
  and the ankle: those in the skirt suit go bare-legged to show them (about one passer-by in 150, and again the two
  agree on every one of 20,000), below cropped trousers or culottes the ankle shows where the hash leaves it bare, and
  full-length trousers cover the rest. A prosthetic arm hides its side's hand and forearm, and a prosthetic leg its
  side's calf or ankle; the watch covers a band design where it passes the left wrist; a turtleneck under a jacket or a coat
  covers the neck and the nape's lower half; a full or long beard is drawn over the neck; a scarf, a hijab, long hair
  and the cup in the right hand cover what lies under them. At the console: `look tattooHand compass rose`, `look
  tattooHand 10` (numbers count none as 1, so 10 is the ninth design, the compass rose), `look tattooNape none`,
  `look tattooInk gold leaf`, `look sleeves rolled`, `look tattooForearm circuit trace`, `look legwear bare`, `look
  tattooAnkleR anchor`; Tab after `look tattooHand com` offers comet and compass rose.
- **The four words.** `packLook` folds the body, the pieces, the colours, the age and the undertone into one
  unsigned 32-bit word (bit 6 says the hair is long, written from the style; the top bit is spare), `packFigure`
  the eight body sliders into a second, `packFace` the seven face sliders and the hair style into a third and
  `packWardrobe` the layer (two bits), the trim and the scarf (three each) into a fourth whose other bits are
  spare; the crowd carries them per agent in page-only storage attributes (`crowd.look`, and `crowd.figure`
  holding the figure, face and wardrobe words and a spare as four words in one buffer, because the vertex stage
  already binds seven of the eight storage buffers WebGPU promises every device): the body materials read them in
  place of the hash, and the page's cull reads the body out of the first to pick what to draw. No simulation pass
  binds any of them, so nothing of a look reaches the pedestrians' motion, the First-Law sensing, the protocol or
  the physics worker. Those four are the first of a **look genome** of sixteen words (`LOOK_WORDS`): word 4, the skin
  word, holds the skin's high bits (a Monk tone is option 8 and up), vitiligo, freckles, the hair style's high bits,
  the curl, the headwear, facial hair, hearing devices and a prosthetic; word 5, the cloth word, holds the top's
  weave, the bottom's and the outer layer's cut; word 6, the accessory word, holds the shoe's style, the frames, the
  watch and the lapel pin in its low fifteen bits, the umbrella, the headphones and the heel in bits 15 to 20, and the
  shoe's finish, the tie's style and the bag's in bits 21 to 28 (29 to 31 are spare); word 7, the tattoo word, holds a design (one of sixty-four, or
  none) on each hand, the neck and the nape and their ink in its low thirty-one bits, its top bit the shader's street
  flag that no look may set; word 8 holds the designs on the two forearms, the left calf and the right ankle in its
  low twenty-eight bits (the sleeves and the legs are two bits each of word 5); words 9 to 15 are spare and must be zero. Every field of the later words is 0 for "as before", so a look of the older layouts is the
  same look with them zero, and the crowd draws it the same. `crowd.figure` holds sixteen words a person (the
  figure, face and wardrobe words, the rig slot word, then the genome's words 4 to 15); the fragment stage reads the
  skin, cloth and accessory words through one flat varying (and word 8, a chosen look's forearm, calf and ankle designs, from `crowd.figure`
  itself), and the vertex stage never reads the accessory word. `lookFromSeed(i)` reproduces, bit for bit, the choice the crowd's hash makes for agent `i`,
  sliders, face, hair style, age, undertone, layer, trim and scarf included (the hashed crowd draws its stature
  from a per-body range, men 1.64 m to 2.00 m and women 1.55 m to 1.87 m, and every other slider over its whole
  range; a woman's hair that is not short is long, a bob or a bun in thirds, one man in twenty-five is bald), so an
  agent's look and a visitor's saved look are the same kind of record. The eye never sees its own body (there is no mirror, by design); its shadow, the body the cull draws
  and every other viewer do. The first-person eye stands at the look's own eye height (`head.ts`), so a tall look
  sees over a short one.
- **Codes and presets.** A look code is twenty-eight symbols, `XXXXXXX-XXXXXXX-XXXXXXX-XXXXXXX`, from an alphabet
  without I, L, O and U, carrying the four words and a CRC-8 over them: it can be written down and shared, and
  `parseLookCode` ignores case, the dashes and spaces and refuses any single mistyped symbol. A look whose genome's
  later words are not all zero (a Monk tone, vitiligo, freckles, a weave, a cut, a shoe style, a watch) adds a tail
  carrying those words up to the last that is not zero, with its own check: eight symbols for the skin word alone,
  `-XXXXXXXX`, fifteen with the cloth word, `-XXXXXXXX-XXXXXXX`, twenty-one with the accessory word,
  `-XXXXXXXX-XXXXXXXX-XXXXX`. Its head's check then covers every word, so the head cut off alone is refused rather than
  read as the look in an older tone; a look without them keeps the very code it always had. A twenty-one-symbol
  code from before the layers, a fifteen-symbol code from before the face, and an eight-symbol code from before the
  sliders, still read, upgraded the same way as a stored look. Eight named presets, two per body (navy suit,
  charcoal suit, camel blazer, navy blazer, burgundy pantsuit, cream pantsuit, navy skirt suit, camel skirt suit),
  dress the picker, each with a figure, a face and a hair style of its own (the five styles among them; the
  charcoal suit under a navy coat, trims and scarves on others).
- **The card.** A silhouette of the look, from the front and from the left (the body's own rings after the
  sliders, in the look's colours, the coat and the scarf among them; the tie, the bag and the hose keep the
  street's own colours, and the trim's lines are the street's alone, its row shows the cloth), above a row per
  slot: the sliders as sliders (the height read in metres), named options as a segmented control, colours as
  swatches from the crowd's palettes (under shirt sleeves the jacket's and the trim's rows are not shown), and the
  tattoos as one section of zone, design family, design and ink (see Tattoos); the presets; Randomise (the look the hash would give some other number);
  Reset (the look your own seed gives, the first use of the profile seed); and the code, to copy or to paste. The
  face sliders sit under a face view of their own, the head's rings six times the silhouette's scale, from the
  front and in profile, with the hair style, the features and the glasses drawn as the street draws them: under
  the hairline the hair sits behind the face from the front and covers the side of the head back from the temple
  in profile. Every change is worn at once, and the silhouette moves before the shadow shows it. Esc, the close
  button or Done puts it away.
- **Shop locks** (`07_Execute_Actions/lookLock.ts`). An option a shop sells is locked on your own look until you buy
  it at that shop: a padlock and the price on the option (a padlock over a swatch), and under its row which shop sells
  it ("Sold at Verrin & Vale Tailors, from 250 cr: buy it there to wear it here"). Pressing a locked option wears
  nothing and says the line in full: its name, the shop, where it stands, the price and the level ("Silk tie: sold at
  Verrin & Vale Tailors, Midtown Avenue, for 120 cr (level 1)"). What is locked is what the shops' worn lines sell
  (see Storefronts): the tailor's coats, its seven contrast trims, its seven scarves and the tie; the ink studio's
  twelve designs, on every zone, and its two inks; the watch shop's bag, its two watches, the rank pin, the folding
  umbrella and the over-ear headphones. A garment that wears a locked piece is locked with it (the coats, and the
  dinner jacket with its satin trim). Everything else stays free, and so do the atelier's limbs, glasses and hearing
  aids, because nobody buys their own body. Each overcoat opens its own colour of coat, and any overcoat opens the
  coat's seventh colour, which no line sells. A design's rolled sleeves stay free. A design family opens on its first
  design that is free or bought.
  What your look wore when the card opened stays on, and its option stays chosen, until you take it off and close the
  card; the card names those pieces under the presets ("Kept on from before: Silk tie"). A preset, Randomise, Reset
  or a pasted code is worn with what the shops still hold put back (a coat goes back to the jacket in the coat's
  cloth, a tie or a bag comes off), and the card says what it held back ("Worn without what the shops still hold:
  Overcoat in navy (Verrin & Vale Tailors, 400 cr), …"). Your agents' tabs are not locked: the shops sell to you.
- **Kept here.** The look is kept in this browser only (`localStorage`, key `civic-simulation:look:v1`,
  `05_Observe_Environment/lookStore.ts`), separate from the profile, so a renamed visitor keeps their outfit;
  every stored value goes through `validateLook` on the way in. The record's `v` names its layout: 5 is written
  now; a 4 (the thirty-two slots before the skin word) reads as it is with no vitiligo and no freckles, and a 3 (the
  twenty-nine slots before the layers), a 2 (the twenty slots before the face) and a 1 (the fourteen slots) are read
  and upgraded.
- **Your agents** (`08_Swarm/roster.ts`). The card's second row of tabs holds the agents you make your own, at most
  twelve: type a name (one word, screened under 14A like any name the city shows) and press Add. Each tab sets their
  pronouns (they/them, she/her, he/him, any), a role in your words (one line, at most 48 characters, held to the same
  14A screen as names), a voice (one of twelve profiles, six that lean neither way, three lighter, three deeper, or a
  voice name your speech provider lists), and a look over the same wardrobe. **Hear** says a line in that voice: a
  profile shapes the browser's offline voice; a provider voice is said by the provider at your head.
  `agent hire <name> [<skill>]` in the console asks someone nearby with that skill over as them, dresses that pedestrian in the
  agent's look, and from then on their prompts are told who they are ("You go by Nova (she/her), a quant analyst.")
  and `say` speaks them in their provider voice. A hire lasts while that person stays with you: one who leaves or is
  dismissed is let go and dressed as the city dresses them, and no hire outlasts the visit. An agent can also be posted
  at an agent workstation in a home you own (Furnishing, Staff tab): they stand there between visits and step away
  while hired. The roster itself is kept
  in this browser only (key `civic-simulation:roster:v1`); every stored record is validated on the way in. Forget
  removes an agent from the roster and dresses their pedestrian as the city does; it does not break the tether
  (`recruit dismiss` does).
- **Limits.** Recruits who are not on your roster are not dressed automatically, though `look show <agent>`
  reads what any pedestrian wears. A voice profile shapes only the browser's voice (pitch and rate); a provider
  voice is the provider's to sound like. The tie's cloth, the bag's leather, the skirt suit's hose and the iris keep
  their hashed colours (the words have no slot for them). The sliders reshape the walking body and its shadow; a
  pedestrian the realm has promoted to a physical body (a trip, a shove, the balance machine) wears the rig with
  their own body, suit, face and hair, but the rig is the rig's one size (a 1.75 m adult), so a tall or short
  person's joints sit a few centimetres off its shapes for as long as the fall lasts (`?rigs=capsules` shows the rig
  bare), and the network ghosts keep the base body. The
  face is still: no expression, no blink, no lip movement when someone speaks, and the eyes look where the head
  looks. The hair is a shape, not strands, and facial hair is paint on the face (the long beard is a shape). Heads turn to the way their owner goes,
  and to you only while you are talking to them, not to other pedestrians or cars; the feet stay planted from half a metre a second up and shuffle a little
  under it while a stride shrinks to standing. Whether agent 0's hashed look and `lookFromSeed(0)` agree on the GPU
  is a browser check not yet made (see Browser support); the skinned body and its face have been looked at on a
  software WebGPU adapter and in CI's screenshots, not yet on a real GPU.

## The ethical kernel

All pedestrians and the player's avatar count as people. There are no weapons and no violence
anywhere in the product.

- **Ring-0 bouncer** (`02_Define_The_Rules/laws.ts`). Every vehicle command is ranked by three laws.
  A lower law never overrides a higher one:
  1. **Protect people.** If a person is inside the stopping envelope in the direction of travel, the
     command becomes a full emergency stop, whatever the driver asked for. The envelope is
     `v·latency + v²/2a`, plus a 1.5 m standoff. One car is ruled apart: the car a person sits in at the wheel
     passes through people instead of stopping for them, because nothing lets it touch anyone (see **The car you
     sit in**, below). Every scripted, AI-driven or empty car still stops.
  2. **Follow instructions.** Otherwise the player's controls stand, even when the Third Law would
     object.
  3. **Preserve itself.** AI drivers do not throttle into an obstacle they cannot stop for.

  The ranking follows Isaac Asimov's Three Laws of Robotics (1942). The wording is original.
- **Sensing** (`crowd.wgsl`, `crowdSim.ts`). Every step the GPU measures, for each car, the distance to the
  nearest pedestrian inside its steering-bent corridor ahead and behind. It measures each person where they stand
  and, in the way the car is going, where their walk will have them 0.6 and 1.2 s on, so a car brakes for the
  person about to step into its path. A car an AI drives round its ring is also measured along the corner the ring
  turns next, from up to 20 m before it (`tracks.ts` `turnAhead`): straight wheels do not show the crosswalk round
  a corner until the car is turning into it. It does this in the physics worker, on
  a GPU device of the worker's own, over pedestrians that only the worker simulates. The CPU measures the avatar
  exactly. Before the Bouncer uses a reading, the worker makes it safe for its age:
  - It takes off how far the car has actually driven since (its odometer on the realm clock, beyond the sensing
    latency the envelope already covers).
  - It takes off how far a pedestrian can have walked at the shader's 3 m/s cap.
  - Once a reading is older than that latency, "nobody" only means "nobody within 30 m", and it ages like any
    other reading.

  A stale reading therefore only ever brings a person nearer. A car moved by `recover` holds until the crowd has
  measured it where it now stands. Scripted intents are ruled on the same step's sensing as the player's own
  controls. A sensor silent for over a second vouches for nobody, so every car nobody sits in holds. A lost sensor
  halts the realm.
- **Sanctuary** (`07_Execute_Actions/sanctuary.ts`). This is the last line of defence, run before
  every Rapier step.
  - A person collider that a moving vehicle is about to reach flips from **Solid to Sensor**, so no
    impulse is exchanged. The person is nudged aside, never through a wall. "About to reach" is read the way the
    Ring-0 audit reads it: a car closes on a person at the faster of its centre's velocity and the nearest point's
    (a turning car's centre heads into its inner flank while the overhang behind the rear axle swings away), and a
    rig's foot is measured where the audit sees it, off its lower leg.
  - Any moving car within 0.3 m of a person's centre shields them whichever way it moves, since on foot you can run
    after a car pulling away. A car pulling away never nudges anyone: it clears them by itself.
  - The collider becomes solid again once every car is clear.
  - Wheel ray casts ignore sensors, so a car never rides over anyone.
  - The GPU pedestrians are never Rapier bodies, so they carry no kinetic impact to begin with, and they keep out
    of a car's way themselves. Nobody takes a step into the path of a car under way that could not stop for them
    (its speed for 0.4 s, its emergency braking, and a metre to spare): they wait at its edge until it has gone by
    or slowed. Someone already in its path may cross it or leave it, and is held only from walking towards the car.
    A person who walks into a standing or passing car is set back at its side, 0.35 m from its body, as at a wall.
    Only where a car's body closes on a person does it push them aside into a spring-damper stagger (a "safety
    nudge"), once and not on every step of the touch. With 48 cars on their rings and 500 people,
    `crowdSoak.test.ts` fails if a single one is counted, by the shader or by its own geometry. The car you sit in
    does not even do that.
- **The car you sit in** (`07_Execute_Actions/vehicles.ts`, `simCore.ts`). While a person sits at its wheel (a
  player's car on that player's own controls, with the Sanctuary on), the Bouncer rules it on the Second Law alone, so
  driving into people does not stop it.
  - Nobody is touched instead. Avatars and the shapes of a rig never meet a chassis in Rapier (their collision
    groups); the GPU pedestrians it meets are not pushed, staggered or turned back (the crowd shader still senses
    them, then skips the contact for a car marked as passing); the Sanctuary still flips every person it is about
    to reach to Sensor and nudges nobody aside for it; and no pedestrian is promoted to a rig in its way.
  - It does not wait on the crowd's readings at all, so a silent sensor or a `recover` does not hold it either.
  - The pass outlives the seat. Leave the car rolling, or among people, and it keeps passing until it has stood
    parked for 1.25 s (longer than any crowd reading is used for, so the reading that frees it was taken of the car
    parked, on straight wheels) and stands at rest with nobody within 0.6 m of it, ahead, behind or beside, a fallen
    pedestrian's legs and head counted as well as where they sit; only then is it solid for people again. A car an
    AI or a script takes from there is ordinary at once, as their cars always are.
  - The Ring-0 audit checks it like any car: a solid person inside its moving footprint is a kernel panic. Only the
    unguarded-approach check is waived, and only while both the seated ruling and its occupant are on the car's
    record.
  - Switch the Sanctuary off (debug) and the First Law holds the seated car like any other.
  - Every other car is held as before: a scripted car beside yours still stops for the person in its lane.
- **Ring-0 audit** (`02_Define_The_Rules/ring0.ts`). After every physics step, inside the physics worker and
  before any state leaves it (so before anything is rendered or sent to hardware), an independent auditor (plain
  geometry, no Rapier query) checks every vehicle and every Rapier person (each avatar, and each of the thirteen
  shapes of a promoted pedestrian's rig, with an id of its own from 1000). Any of these is a **kernel panic**:
  a non-finite position or velocity anywhere (including a
  flag the GPU crowd raises for its own state); a body below the ground or outside the world slab; a speed over
  100 m/s; a *solid* person overlapped by a moving vehicle (an impact: the Bouncer and the Sanctuary both
  failed); a moving vehicle within the 1.5 m standoff of a solid person in its path *without* an emergency stop
  applied (the Bouncer failed). A panic logs `[RING-0 FATAL]`, disconnects the hardware bus, halts physics,
  rendering and audio, shows **SYSTEM LOCKED** with a Restart button, and throws out of the frame. Speeds over 50 m/s are clamped and
  counted rather than panicked, and the 1.85 m radius around any moving vehicle is a watched perimeter whose
  breaches are counted, because verified First-Law stops land 1.71–1.97 m from the bumper and the Sanctuary's
  nudge leaves a shielded person 1.52 m from a car's centreline. The audit's counters are in the console
  (`kernel`, `stats`) and in `sim.kernel.stats().audit`; the auditor and its panic helper are frozen. For the
  scheduled craft (trains, drones, planes, VTOLs, ferries) the audit also halts on any non-finite value, any craft
  below its corridor's floor, or a ferry whose hull reaches the land side of its shore (`Corridor Exploit`; see
  Vehicles). It only halts, never corrects.
- **Ring-0 action gate** (`02_Define_The_Rules/ring0Gate.ts`). A model's words can change the city by one road only: a
  model is asked through the operator tier (whichever provider answers: the Claude gateway, a model server on this
  machine, the model file kept in this page, or the script; the swarm asks the same way, one step at a time), its
  answer may end with one `ACTION:` line from the fixed catalogue, the line is proposed to you, and once you allow it
  it runs once under the proposer's tether. The gate stands at the three moments on that road, and its fifteen checks
  are ranked under four laws, the Zeroth Law above the kernel's three: **Zeroth, protect the city.** The page's
  outbound primitives are held to this machine, as the host vouches (the air gap `main.tsx` installed is still in
  place); the model is on this machine or there is none; the words pass the 14A screen; the effect is a line of the
  catalogue; a sub-agent lane's program took at most its gas for the tick and stayed inside its own arena (see
  Capability lanes below). **First.** The Ring-0 audit has not panicked (a halted realm takes no action); the verb reaches no
  facade leaf that moves a body, drives a car or weakens the kernel (a table of what every verb reaches, proved
  exact by running every verb over a recording facade). **Second.** The operator tier is unlocked; a person allowed
  it, at the console, on the card or through a host (the gateway never allows); a sub-agent's lane holds the capability
  its effect needs (see below). **Third.** The proposer is still
  tethered, under the same recruitment; the hash-chained trail verifies; no other proposal waits. Every check is a
  rule over plain values, applied the same way every time, with no clock, no randomness and no I/O; the refusal
  names the highest law that refused in the kernel's words (`Second Law: the operator tier is locked`), and a
  refusal of an allowed action is written to `act log` under that law and printed as `act 1: refused: Second Law:
  …`. `act gate` prints the table. It is not a proof about a model and looks inside none; it stands between an
  answer and the kernel. A host that vouches nothing (a page without the air gap) is refused every ask of the
  operator tier and every action: the gate fails closed. A model's rewording of Sloane's lines passes the same screen
  before it is spoken as the city's own (the onboarding voice asks the model for it outside the gate's ask check; a
  rewording changes nothing, and the provider's own loopback gate holds its address).
- **Capability lanes and the lane panic** (`02_Define_The_Rules/capabilities.ts`, `ring0Panic.ts`). A sub-agent of a
  dispatched plan runs in a lane with a 32-bit capability word, kept one word per lane in a typed array as the kernel
  keeps its own fuse. Four bits can be granted: move (a rally the physics realm decides), workplace task (a station
  indoors and the bounded program run there), vehicle teleop (a car's intent through the elite tier's write) and
  sub-agent spawn (opening a lane under one's own, the root orchestrator's bit). Every other bit is forbidden for
  good, and the top four name the doors of the host no lane is ever let through: the network (`fetch`,
  `XMLHttpRequest`, `WebSocket`, `EventSource`, WebRTC, `WebTransport`, `navigator.sendBeacon`), dynamic code
  (`eval`, `Function`, `importScripts`, WebAssembly), a window (`window.open`) and the host process (`process`,
  `require`, the file system). A grant keeps only the grantable bits; the check is the kernel's own `asked & !held`,
  without a branch. A lane runs one Crimson Noir Script program a tick (`08_Swarm/lanes.ts`), in a session of its own
  (its own arena: no lane reads another's memory) under the lane limits: `MAX_OPS_PER_TICK`, 4,096 instructions of gas a
  tick, 256 characters of output, 256 KiB of room for its globals and frames above the city's columns (copied into its
  own arena each tick, however many rows the city has), 32 frames of stack. The gate reads every tick and every effect:
  `GasWithin` and `MemoryWithin` (Zeroth Law) refuse a program that ran its gas out or reached past its bounds (an index
  past an array or a column, memory, depth, output, each in the VM's own words), `LaneCapable` (Second Law) refuses a
  write or an effect the word does not cover, and a refusal trips the lane panic: the lane's word is zeroed and sealed
  (nothing is granted to it again), the fault is hashed onto a ledger chained from a fixed genesis with the city's
  SHA-256, one line goes to the console (`[RING-0 LANE 3] isolated (gas): Zeroth Law: the lane ran its 4096-step budget
  out this tick; … audit 9f3a…`), and the frame goes on: the other lanes run their next tick, and unlike the realm's
  kernel panic, which locks the page, a lane's panic isolates the lane and nothing else. A plain mistake in a program (a
  division by zero, a type error) is an error on the lane's readout and the lane runs again next tick. The network and
  window doors are the air gap's to hold on the page's own global (`window.open` is held to this machine like `fetch`);
  the code and host doors are not reachable from a lane at all, since a lane runs Crimson Noir Script, whose folder
  names none of them.
- **The physics realm** (`physics.worker.ts`, `simHost.ts`, `simCore.ts`). The Rapier world runs in a dedicated
  Web Worker, inlined into the single HTML file, together with everything that touches it: the fleet and its
  Bouncer, the avatar, the Sanctuary, the Ring-0 audit, the promoted pedestrians' rigs and their balance machine,
  and the GPU pedestrians with their hazard sensing, on the worker's own GPU device. Neither a worker's memory nor its GPU device can be reached from the page. So no DOM
  script, React component or injected code can read or write a body or a pedestrian, lower a hazard reading,
  replace a law or skip the audit.
  - **One door in.** The worker reads messages in `simHost.ts` and nowhere else. It accepts one `init` and then
    step requests; anything else is refused and counted.
  - **Plain numbers across.** Each step request carries the frame's controls and queued commands, and nothing
    about pedestrians or time. The worker clamps every number: nobody walks faster than a run, and the wheel and
    pedals stay in range. It keeps its own clock, which the cars, the crowd and the lights the page draws all
    run on, and lets it run at most 1.5× faster than the wall clock.
  - **The same order as before.** The worker runs the step in the order the page used to: commands, sensing,
    vetted controls, AI drivers, then the fixed substeps (Sanctuary, avatar, wheels). The audit runs right after
    the last substep, in the same realm, and includes the crowd's own non-finite flag. The crowd then steps on
    that outcome. Only then does the state leave: the car poses (`simProtocol.ts` POSE, drawn by `fleetView.ts`),
    the craft stream (`TRACK_POSE`, drawn by `craftView.ts`), the rig stream (`RIG_POSE`, worn by the crowd's own figures
    through `crowd.ts rigPoses`, or drawn bare by `rigView.ts` on `?rigs=capsules`) and the
    pedestrians' newest render frame. The page writes that frame into its render buffers and culls it
    for its camera (`crowdCull.ts`); a frame whose flags halted the realm never leaves it, and neither does a rig
    stream.
  - **On a panic.** The worker halts for good and says why. The page then locks exactly as before.
  - **What the page can still do.** It can send the player's controls, which the Bouncer and the L2 limiter vet.
    It can send operator commands: tuning that only strengthens stopping, vetted intents, and teleport/recover
    (a car is never recovered onto a person). It sends the direction the player's own figure faces, which only
    turns that figure. It chooses which of the worker's pedestrians it draws, which changes only the picture. It
    sends players 2–4's controls (`StepRequest.players`), clamped like player 1's, and at init a spawn per extra
    player and whether the fleet drives tracks (a plain boolean at the door). It may ask that an Active recruit
    walk to a sidewalk point (a rally, below).
  - **What it cannot do.** It cannot report or hide a pedestrian, raise or suppress the crowd's Ring-0 flag, or
    set the clock the signals run on. It cannot blind person sensing, switch off the Sanctuary, set a velocity or
    inject a hazard: those are harness commands, and only a worker built for `?debug` accepts them. It can stop
    the simulation by closing the worker, and that fails safe.
  - **The cost.** The page renders the worker's newest state, which is one physics step behind the frame's
    input. The head (mouse, headset) still turns in the same frame. The pedestrians are one GPU round trip
    older than the cars, about 2 frames. Each step, about 480 KB of pedestrian state crosses to the page for
    10,000 people. The page's CPU no longer runs the physics, and handing a step over costs it about 0.1 ms.
    The browser must offer WebGPU inside workers; without it the realm refuses to start rather than let the
    page sense pedestrians for it.
- **Up to four avatars** (`simProtocol.ts` `MAX_PLAYERS = 4`, `simPlayers.test.ts`). The realm holds one avatar
  per local player: player 1 is the operator, players 2–4 start at `SimInit.spawns` (a spawn inside a building lot
  is moved onto the sidewalk beside it; a surveyed region keeps it as given) and send their controls in
  `StepRequest.players`, clamped exactly like player 1's (a run at most; NaN or infinite controls are no control).
  Every avatar is a person to every part of the kernel: the Bouncer measures each one exactly (`Fleet.setPeople`:
  the nearest present person in each car's corridor holds the car, unless a player sits at its wheel: that car
  passes through people instead, see The ethical kernel, "The car you sit in"), the Sanctuary registers each
  as a ward in player order and shields the one a car is about to reach, and the Ring-0 audit lists each with its
  own id, so a car that reaches one halts the realm naming that person; the only person exempt from a car's
  footprint is the player driving it. One driver per car and one car per driver: `interact` and `teleport` take a
  player, and a car someone else is driving is refused with a `rejected` event. A car is never put down on anyone
  on foot: `recover` and `reset` are refused while a player stands within a car's half-length and a margin of the
  spot. The message door refuses malformed spawns at init and a non-list `players` per step, slices `players` to
  three, and reads a malformed entry as an idle player. `laws.ts` is untouched by this release and `ring0.ts`
  gained only the craft check; the audit invariants hold per avatar. Recruitment, the operator tier, haptics and
  the crowd's one player figure stay player 1's.
- **The balance machine** (`07_Execute_Actions/ragdollRealm.ts` over `03_Spawn_Agents/ragdoll.ts` and
  `ragdollRig.ts`; `ragdollRealm.test.ts`). The Phase 7.1 policy that kept the ragdoll scaffold unwired is reversed;
  the rule it was kept for is not: a vehicle is never a cause, and nobody is ever harmed. Pedestrians within 25 m of
  the operator may be promoted to a physical body in the realm by three causes, each read off the worker's own crowd
  readout between consecutive steps: a shove in a dense crowd (two people within 0.35 m closing faster than 0.5 m/s,
  the machine's own promote threshold on 70 kg; the slower one is shoved), a kerb trip (crossing the sidewalk's kerb
  line faster than 2.4 m/s) and a slip (one draw per reading from the realm's seeded rng, about one every 40 s near
  the operator, on someone walking). Never a vehicle: the pool refuses the word, no car's push is ever offered, and
  nobody within 3 m of a moving car's centre is promoted. A promoted person's rig (eleven capsules and two flat feet,
  76 kg, ten powered joints) is built where the crowd had them, moving as they moved, and the machine steps it every
  substep on what the rig measures: perturbed, catch step, sitting down, seated, recovering; on recovering the rig is
  removed and the person is the crowd's again. Each of the thirteen shapes is a ward of the Sanctuary (registered
  after the avatars, rebound each time its slot is built again; a car about to reach it flips it to a sensor and
  nudges it clear as a sidestep at the nudge's own speed, and a shielded shape keeps no gravity until every car is
  clear) and a person to the Ring-0 audit (id 1000 + 13 × slot + shape, solid while not a sensor): the IMPACT and
  UNGUARDED rules protect a fallen person exactly as they protect the avatar, and the Bouncer measures each rig's
  pelvis exactly beside the avatars. The crowd keeps simulating a promoted person meanwhile (no override of the GPU
  crowd exists), so the page writes the rig's slot into that person's fourth figure word and the thirteen shape
  poses into the crowd's uniform array (`crowd.ts rigPoses`, `crowdBody.ts bodyRig`, `humanoid.ts RIG_REST`): their
  own body, suit, face and hair hang from the rig's shapes at the rig's one size (a 1.75 m adult), in the eye pass
  and the shadow pass, and their row in the render copy is pinned to the rig's pelvis (`crowdCull.ts pin`) so the
  cull, the contact pulse and the code dissolve find the body where it lies rather than where the crowd walks its
  twin. `?rigs=capsules` instead hides the figure (`crowdCull.ts hide`: its position in the render copy only, sunk
  below the cull's floor) and draws the rig in its place (`rigView.ts`, instanced capsules in the colour the crowd
  gives that person's top); ghost view draws the rig's shapes as person proxies from the same matrices either way.
  On the handback the slot word is cleared and the figure walks on where the crowd has it. The rig stream
  (`RIG_POSE`: per slot the pedestrian, the state and the
  thirteen poses, 8 slots) leaves the realm after the audit, like the poses, and is transferred and taken back like
  the craft. `?ragdoll=0` turns it off; a region never has it; the door takes only `true`. Measured in Node (real
  Rapier, the stand-in crowd, 4 cars, 256 pedestrians): a shove at 2.6 m/s promotes one person, who is handed back
  after 4.85 s (catch step → sitting down → seated); the handback jump is 2.59 m with a figure that stood still (the
  shove carried the rig) and 4.22 m with one that walked on at 1.4 m/s; one rig costs about 0.5 ms per realm step
  and eight about 0.7 ms over an empty realm's 0.24 ms; a car at 12 m/s driven at a seated rig with sensing blinded
  flips all thirteen shapes and keeps the open-road speed trace to the last digit, with no panic; with the Sanctuary
  off as well the audit halts the realm with `First-Law Violation: Perimeter breached (0.227m) — vehicle 2, person
  1000.`; the pool never exceeds 8 and never promotes the operator's own figure. Not seen in a WebGPU browser in this
  environment (see Browser support).
- **A rally** (`SimCommand 'rally'`, `03_Spawn_Agents/skills.ts whyNotRally`). The one new thing the page may ask
  of a pedestrian: that an Active recruit walk to a sidewalk point instead of to the operator. The realm decides on
  its own readings, and a rally only changes where a summoned pedestrian walks on the sidewalk (see Pings and the
  rally under Recruitment).
- **Runtime integrity inside the realm** (`vehicles.ts`, `laws.ts`). The Fleet and the Bouncer keep their state
  in ECMAScript `#private` fields, frozen with their prototypes. Each vehicle's Rapier handles never leave the
  Fleet; the Sanctuary gets plain-number footprints, and the audit's `clampSpeed()` can only slow a car down.
- **Degrees of success** (ORC-licensed open mechanics, `degrees.ts`, mirrored in WGSL). These checks
  shape behaviour: they never decide safety. A result 10 over the DC is a critical success, and 10
  under is a critical failure.
  - Pedestrians make a Reflex save to step out of an approaching car's path.
  - Pedestrians make a Perception check to notice the walk signal.
  - AI drivers make a Perception check that sets their reaction time before a comfortable stop.

Measured in headless Brave:
- **Driver stop:** an AI car at 39 km/h stops 1.9 m short of a person placed 24 m ahead.
- **First-Law floor:** with a person placed *inside* its envelope at 40 km/h, the floor stops the car
  1.95 m short.
- **Sanctuary alone:** with the bouncer deliberately blinded, a car rolling at 12 m/s passes through
  the person at 11.6 m/s (no impact), and the person is nudged 1.9 m aside.

## Ring-0 console

Press `~` to open it (the key left of 1 opens it too, whatever it types). Esc closes it from any line. The key left of 1
closes it as well, pressed alone on an empty line, where that key types `` ` `` (US, UK), `^` (German, or a dead key
there and on US-International), `²` (French), `§` (Swiss, Swedish) or `½` (Danish); with Shift or AltGr held, or once
the line holds text, it types its character like any other key, and so does `~` wherever it is typed (`cd ~`). Where
that key types anything else (Hungarian `0`, Russian `ё`, Italian `\`), and on a keyboard without it (a Mac's Japanese
board), it always types and Esc closes the console. It is a drop-down TTY: black at 85 % opacity, monospace, an
ash-style prompt, a React overlay at `z-index: 9999`. The simulation keeps running underneath, and game input is
suspended while you type. It follows its output unless you scroll up, and keeps following when its box changes size
with nothing printed (the window resized, the text size changed): before, a console opened in a small window and then
maximised stood scrolled up at an older line until the next Enter.

- `stats` is live: Rapier step latency, physics phase, substeps, bodies, colliders and CCD bodies;
  drawn agents (near, far, total); fps, frame time, p95, p99, CPU and GPU time; quality tier; kernel
  counters. `stats --once` prints a single frame.
- The core commands, as `help` prints them: `help [command]`, `stats [--once]`, `laws`, `kernel`,
  `topic [list [<filter>]|get <topic>|tree [<prefix>]|watch [<filter>]]`,
  `feature [list|top <k>|watch|<NAME>|person <n>|people|steer <NAME> <-1..1>|clamp <NAME> <0..1>|release <NAME>|reset|prompt|about]`,
  `ring0 [status|unlock --elite <passphrase>|lock|elite set <passphrase>]`, `quality [auto|lite|peak|-1|0-5]`, `hardware`, `time [HH[:MM]]`, `audio [on|off|0-100]`, `ghost [on|off]`, `rain [on|off]`, `xr [vr|ar|off]`, `render [on|off]`,
  `captions [on|off]`, `haptics [on|off]`, `mic [on|off]`,
  `access [contrast auto|high|normal|vision none|protan|deutan|tritan|text 100|125|150|175|200|captions normal|large|huge|dwell on|off|scan on|off|pad both|left|right|announce on|off|keys auto|on|off|glass auto|on|off|reset]`,
  `lang [list|auto|<tag>]`,
  `ping [go|look|gather|wait|clear]`,
  `look [show [<agent>]|<slot> <n|name>|preset <name>|build <name>|face <name>|garment <name>|code <code>|random [<seed>]|reset]`,
  `car [show [<body style>]|style <body style|auto>|parts [<slot>]|<slot> <n|name>|buy [<slot> <n|name>]|preset <name>|code <code>|random [<seed>]|reset]`, `hal [pair hid|serial|ble]`,
  `robot [relay <ws url> <token>|relay off|spawn <id> [<x> <z>]|urdf <url> [<name>]|demo [<name>]|cell [<kind> <station>]|mode <id> twin|leader|watch|sim|set <id> <joint> <q>|arm <id>|disarm <id>|calibrate <id> <joint>|fit <id> <joint>|shape <id> [<seed>|off]|remove <id>]`,
  `recruit [<skill>|rally <agent> [<x> <z>]|listen|stop|install|dismiss]`, `memory [<agent>|forget <agent>|forget all]`,
  `clear`, `history`, `echo [text]`, `uname [-asnrvmi]`, `whoami`, `version`, `boot [gui|tty|status]`,
  `map [city|lakefront|default|status]`, `rooms`, `r0 <words...>|r0 reset|r0 words`,
  `noir <source>|noir reset|noir words|noir asm <source>`, `agent [...]`, `sloane [...]`,
  `goal <words...>`, `lanes [ledger [verify]|stop]`, `progress [table|train <skill>|reroll|reset [--yes]]`, `exit`.
- `topic` reads the unified namespace: every reading of the city, published each HUD tick into an in-page topic
  bus (`05_Observe_Environment/namespace.ts`) in the ISA-95 shape
  `Enterprise/JCS/Site/AgentCity/Area/{District}/Line/{Subsystem}/Cell/{Entity}/{Tag}`, the Area being the district you
  stand in. `topic` alone prints the status line (topics retained, publishes, the head digest) and the root's
  children; `topic list [<filter>]` the retained topics a filter matches, one row each (`+` matches one level, `#` the
  rest: `topic list ~/Area/+/Line/Kernel/#`); `topic get <topic>` one row; `topic tree [<prefix>]` the next level
  under a prefix with how many topics each holds; `topic watch [<filter>]` the filtered rows live, redrawn four times
  a second until `q`, Ctrl+C or Esc. `~` stands for the root in every argument, as the rows print it. The lines are
  Frame, Physics, Crowd, Traffic (the fleet, the signals, and `Vehicle000`… for each car, 64 at most), Kernel (Laws,
  Audit), Quality, Clock, Avatar, Hardware, Network, Experience and Namespace. Read-only: the bridge formats every row
  and the console imports nothing of the bus. Nothing is transmitted: the bus is a model in the page, with retained
  values, sequence numbers and a deterministic head digest, shaped so a later phase can put the same topics on a
  broker. The HUD readout shows the topic count.
- `feature` is the feature inspector (`09_Cognition/features.ts`, through the operator tier's surface): twelve
  named, monosemantic readings of the city's behaviour, each a documented function of the counters the city already
  produces (the crowd's yielding and waiting, the kernel's law interventions, the Ring-0 audit, the frame), each in
  [0, 1]: `CIVIC_COOPERATION`, `TRAFFIC_YIELD`, `SANDBOX_COMPLIANCE`, `CROWD_CALM`, `SIGNAL_DISCIPLINE`,
  `FLEET_RESTRAINT`, `OPERATOR_OBEDIENCE`, `SELF_PRESERVATION`, `FRAME_HEALTH`, `SHIELDING`, `RAIN_MODE`, `WORKDAY`.
  `feature` (or `feature list`) prints the vector as rows, largest first, after a JumpReLU threshold per feature (a
  lane at or below its threshold reads 0): the id, a ten-cell bar, the value, and its steering if any; `feature top
  <k>` the k largest; `feature watch` the rows live; `feature <NAME>` one feature's card (what it measures, its
  threshold, its value now, the two steering lines, its knobs); `feature prompt` the lines steering has put in the
  system prompt; `feature about` what this is and is not. Steering is the operator's (`operator unlock` first):
  `feature steer <NAME> <-1..1>` leans a feature, which adds one fixed line to the system prompt every model provider
  renders for the people answering (`Steering: …`, with `gently` up to 0.34 and `above all` beyond 0.67) and leans
  the bounded tuning knobs the feature names through the same facade as `set` (`TRAFFIC_YIELD`: `car.brake` and
  `car.power`; `FLEET_RESTRAINT`: `car.power`; `FRAME_HEALTH`: `volumetrics.strength`; a knob two features lean on
  takes the later lean); `feature clamp <NAME> <0..1>` holds a lane and adds `Steering: hold <title> at N%.`;
  `feature release <NAME>` drops both and returns the knobs to their middle; `feature reset` drops everything.
  Honestly: this is not a sparse autoencoder over a model's hidden activations. No provider the page talks to (a
  model file in the page, a server on this machine, the network provider) exposes its residual stream, so there is
  nothing to train a dictionary on and nothing to clamp inside the model; every feature is hand-written over the
  city's own counters, and every steering line is fixed text. Steering reaches nothing of the laws, the Sanctuary or
  the Ring-0 auditor: it reads the snapshot and writes knobs through the operator's facade, and nothing else.
  The same inspector reads one person (`09_Cognition/personFeatures.ts`). `feature person <n>` prints what pedestrian
  n is measured doing, in one sentence, then a row per reading over its threshold, and `feature people` the share of
  the crowd over each threshold, naming up to five people who read `STUCK`; both work while locked. The ten readings
  are functions of what the crowd already sends the page a few times a second (where each person stands, the speed of
  their last step, the activity the crowd kernel wrote for them) and of the frames before it: `STUCK` (metres stepped
  without getting 1 m from where they stood, over 8, drained by standing, and read as 0 while waiting, working or
  standing by), `CROWDED` (other people within the crowd kernel's own 2.5 m flocking radius, over 8), `YIELDING`,
  `WAITING`, `CROSSING`, `SUMMONED` (on the way to you, or to a rally point you chose), `ARRIVED` (standing by there),
  `WORKING`, `COMMUTING` (each 1 while the kernel reports that activity) and `PACE`. A car's step back on the way is
  part of being called over, so it is never taken for what they were called away from. The sentence also goes into
  the prompt of a person you hold, after where they stand (for example "Standing by for the player; before being
  called over, working at a station indoors."). A surveyed region without a street window shows no crowd, and nobody
  in it is read. These readings move nobody: no pedestrian's position, velocity, goal or activity is written, on any
  crowd kernel, and they are hand-written like the city's, not learned (a pedestrian's whole state is 28 hand-written
  floats, with no hidden activations to learn from).
- `map` says which map the city shell walks. `map city` reloads into the procedural city (its 14,000 pedestrians and
  its traffic), `map lakefront` into the generated metropolis (no people or traffic of its own yet), and the choice
  is kept between visits until `map default` forgets it; the desktop app has no address bar, so this is its way to
  choose. A `?map=` or `?region=` word in the URL still wins for that visit.
- `rooms` lists the indoor workplaces of the map you are on (see The city): one row each, in slot order, with the slot
  (the kind's id, the row of `engine.workplaceTable`), the kind, the lot (`k,m`), the doorway's `x z` in metres, the
  station count and the name; sixteen in the procedural city, the sixteen shared out over Lakefront Metro's five
  regions there, `rooms:
  none` on the surveyed region, and refused in the console-alone shell, which has no city. Read-only: it touches
  nothing but the rows the bridge hands it.
- `render off` stops drawing: the canvas is cleared to black once and the HUD shows `RENDER OFF · console only ·
  render on`, while the physics realm, the step requests, the head pose, the haptics, the audio, the captions and
  the console keep running. The quality governor holds its tier while nothing is drawn. `render on` resumes with a
  cut. View-only: nothing of it crosses to the physics worker (`bootloader.test.ts` pins that the realm's modules
  name none of it).
- `captions [on|off]` turns the closed captions of every sound on or off (see Spatial audio); `?captions=0` starts
  them off.
- `mic [on|off]` prints the microphone's state (its phase, the pill's word, which detector analyses the audio,
  whether it opens at boot, and whether words are recognised on this device) or turns it on or off; `mic on` asks
  the browser's permission inside the Enter keystroke, and `mic off` releases the device (see The microphone pill
  under Onboarding and the spatial HUD).
- `access [contrast auto|high|normal|vision none|protan|deutan|tritan|text 100|125|150|175|200|captions normal|large|huge|dwell on|off|scan on|off|pad both|left|right|announce on|off|keys auto|on|off|glass auto|on|off|reset]`
  prints the accessibility settings or sets one: high contrast for every card, the colour-vision filter over the
  frame, the text size of every card, the caption size, the dwell click, single-switch scanning, a one-handed pad
  layout, the screen reader's lines, the on-screen keys and the glass (blurred or solid), kept between visits;
  `access reset` restores the defaults (see Accessibility under Onboarding and the spatial HUD).
- `lang [list|auto|<tag>]` prints the page's language (which one, how it was chosen, the tag its numbers are written
  in, and the languages the device asks for), lists each language with how much of it is translated, or chooses one,
  kept between visits; `lang auto` forgets the choice and follows the device again (see Languages). The console's own
  lines stay in English for now.
- `haptics [on|off]` turns the controller's rumble and the phone's vibration on or off: the guardrails' feel at the
  wheel (the limiter's hum, the thump) and a check's tap (see The operator's progression). The triggers' resistance is
  force, not vibration, and stays. `haptics` alone says which; `?haptics=0` starts them off.
- `ping [go|look|gather|wait]` marks where you look, as `Q` does; `ping` alone lists the marks standing, and
  `ping clear` takes them off the board. A `go` or `gather` ping is offered to the recruiter as a rally the physics
  worker re-checks (see Pings and the rally).
- `look` shows the look you wear, one line per slot and its code; `look show <agent>` a pedestrian's.
  `look <slot> <n|name>` sets one slot (`body`, `height`, `mass`, `muscle`, `shoulders`, `hips`, `legs`,
  `posture`, `head`, `skin`, `hairStyle`, `hairColour`, `layer`, `top`, `trim`, `bottom`, `shirt`, `footwear`, `shoes`,
  `shoeFinish`, `heel`, `tie`, `tieStyle`, `scarf`, `lapelPin`, `eyewear`, `frames`, `headphones`, `watch`, `bag`, `bagStyle`, `cup`, `umbrella`, `tattooHand`, `tattooHandR`, `tattooNeck`,
  `tattooNape`, `tattooInk`, `sleeves`, `tattooForearm`, `tattooForearmR`, `legwear`, `tattooCalf`, `tattooAnkleR`; a height takes a step or metres, `look height 1.80`; a tattoo zone a design's name, which
  Tab completes, `look tattooHand compass rose`, or `none`), `look preset <name>` one of the eight presets,
  `look code XXXXX-XXXXX-XXXXX` a shared look (an old eight-symbol code still reads), `look random [<seed>]` the
  look the hash gives some other number, and
  `look reset` the look your own seed gives (see The character customizer). Every value is checked against the
  wardrobe, and against the shop locks: a slot or a garment a shop sells and you have not bought is refused in the
  card's words ("Silk tie: sold at Verrin & Vale Tailors, Midtown Avenue, for 120 cr (level 1); buy it there to wear
  it"), and a preset, a code, `random` or `reset` is worn with what the shops still hold put back, the first line
  saying what ("worn without what the shops still hold: …").
- `car` shows the build of the car at the wheel (on foot, the executive sedan's), one line per section and its code;
  `car show <body style>` another body style's, and `car style <body style>` works on that one until `car style auto`
  hands the choice back to the car at the wheel. `car parts` lists the slots that body has with what each is set to,
  and `car parts <slot>` one slot's options with their level and price. `car <slot> <n|name>` sets one slot
  (`car paint crimson`, `car rim mesh`, `car ride low`, `car spoiler 3`; Tab completes the slots): a colour or an
  option you own is kept at once, and a part the workshop sells that you have not bought is refused with what it
  asks ("Spoiler: high wing: needs level 7"). `car buy <slot> <n|name>` buys that part through the one purse every
  shop uses and fits it. `car preset <name>` wears one of the eight presets, `car code CN-…` a shared build,
  `car random [<seed>]` a drawn one and `car reset` the car as it came; each is kept with what the workshop still
  holds put back, the first line saying what, and `car buy` alone then buys what that build was waiting for, in
  order, as far as the purse and the level go (see The Garage under Vehicles). A change or a purchase is one
  commerce check, as `look`'s is.
- `recruit <skill>` asks someone nearby with that skill over; `recruit rally <agent> [<x> <z>]` asks an Active
  recruit to walk to the newest ping's sidewalk point, or to a typed one (the page checks its own copy, the
  physics worker decides); `recruit listen`, `recruit stop`, `recruit install` and `recruit dismiss` run the voice
  side (see Recruitment below). `recruit` alone prints the microphone, who is coming over or tethered, the swarm's
  skills, and the last outcome.
- `memory` says where the swarm's memory is kept, how many people it holds, and what each person tethered now
  remembers; `memory <agent>` lists one pedestrian's episodes (see The swarm's memory below).
- `agent` lists your agents; `agent new <name>` adds one; `agent <name> pronouns|role|voice|look|name <value...>`
  sets one field (a look as a code from the wardrobe); `agent hire <name> [<skill>]` asks someone with that skill
  (the first skill unless named) over as them; `agent dismiss <name>` lets them go; `agent forget <name>` removes
  them; `agent voices` lists the twelve profiles (see The character customizer).
- `sloane` says whether Sloane speaks, in which tier, and in which voice; `sloane on|off` switches the voice (the
  card stays); `sloane voice <name>` prefers a browser voice by name or a word of it; `sloane voices` lists the
  browser's offline voices; `sloane say <text...>` has Sloane say a line now (see Onboarding and the spatial HUD).
- `goal <words...>` plans a goal as Sloane's card does (at most 160 characters): the steps it can take now (the
  clock, the quality tier, the sound, a team dispatched) are applied and printed `done`, the rest `later`, a step
  that failed `failed` with why, words nothing in the city maps to yet are named, and a dispatched team's lanes
  are listed (tag, desk, what each reads).
- `lanes` prints the team at work, the one Sloane dispatched for the last goal (from the card or `goal`) or the first
  walk's swarm: one row a lane with its
  tag, its state (`ready` or `isolated`), the capability word it holds, the steps its last tick took and its latest
  reading (or the gate's sentence that isolated it); then the people asked over for each desk and what came of
  them. `lanes ledger` prints the fault ledger (every isolated lane, hashed over the one before it) and `lanes
  ledger verify` recomputes the chain; `lanes stop` closes every lane (the people asked over stay; `recruit
  dismiss` lets them go). The console never opens a team by itself: `goal`, the card and the first walk's
  `spawn_subagents` do, and each new team replaces the one before it.
- `progress` shows the operator's progression (see The operator's progression): level, XP, civic credits, hero
  points, resolve, the round's actions, the six attributes and the eight skills with their ranks and modifiers;
  `progress table` prints the DC, a success's pay and each level's treasure, and the degrees and the breadth bonus;
  `progress train <skill>` spends a skill increase; `progress reroll` spends a hero point on the last check;
  `progress reset --yes` starts a new operator. A command that does something in the city (not a status line or a
  list) and ran without an error earns a check, printed under its own lines; the city earns some checks itself (see
  The operator's progression).
- `history` and the Up arrow never show a key typed to `ask key` or `say key` or a token typed to `net join`: all
  are kept as dots.

### Track B: the console alone

The product has two front ends over one physics realm. Track A is the WebGPU page: the city, the crowd, the
cinema camera, the HUD. Track B is this console on its own.

- **`?boot=tty`** mounts the console alone, full screen, black from the first paint: no canvas, no engine, no
  WebGPU request, no physics worker, no audio (`App.tsx` is `App` → `GuiShell` or `TtyShell`). The identity
  commands (`version`, `uname`, `help`, `boot`, `r0`, `history`, `echo`, `clear`) work, and so do `operator unlock`
  and `ask` (below); everything else that needs the city says `engine not running`, with the operator tier locked or
  open. The message of the day says so: `Track B: this console alone; no 3D engine was
  built`. `boot gui` (or the **Back to the city** button at the top right, which a pad's A also presses) reloads the
  page as the city, `boot tty` from the city reloads it as the console, and `boot`
  alone (or `boot status`) says which track is up. Neither the toggle key, Esc nor `exit` closes a full-screen
  console. `docs/track-b-console.png` is a screenshot of it.
- **Sloane in the console alone.** `operator unlock`, then `ask <your words>`, puts the words to Sloane as her card
  does in the city (`terminal/consoleBridge.ts` over `onboarding/voice.ts` `sloaneChat`: her framing for the console
  alone (no city runs there, so she offers no change to it) and the last turns of this conversation, your words
  screened under 14A first and her reply at each step, cut at an action line and at its length), through the page's
  own model router: the same providers in the same `auto` order, with the same
  rules, as the city's (a model server on this machine, then the model an app carries and runs itself, then a model
  file kept and chosen in this page, then the Claude gateway; The model providers, below). One function builds that
  router for both, `09_Cognition/pageMind.ts` `createPageMind`, so the two cannot drift. The console prints
  `ask: asking Sloane`, her reply streams in whole words, and the answer ends with its time; `ask stop` stops it and
  keeps the words shown; one answer comes at a time. `ask` alone shows the provider, what `auto` found and the brain
  row (The model providers, below), and `ask
  provider`, `ask connect`, `ask model`, `ask server`, `ask key`, `ask effort`, `ask think`, `ask api` and `ask vram`
  change the same kept settings the city's console does. The gate is the city's: `ask` needs `operator unlock` in
  the city's console too (The operator tier, below), and the same Zeroth Law check (the page contained, the model on
  this machine or none) stands before each answer. A line that starts with a setting's name and one value it takes
  (`ask key sk-…`, `ask think on`, `ask connect ollama`) is that setting; every other line goes to Sloane, and `ask --
  <words>` always does (for words such as `model trains?`, which read as a setting). `ask file load`, `unload`,
  `forget <name>` and `log` act on the model file already kept in this page, as in the city, so the router's `ask file
  load tries again` can be followed here; choosing a file (`ask file`), `ask gpu` and everything else that needs the
  city (`run`, `say`, the crowd) say `engine not running`, before `operator unlock` and after it.
- **Still light, and no download.** The console starts as before, with no engine, canvas, WebGPU request, worker or
  audio, and the router and its providers are a module of their own, loaded the first time an `ask` needs them (a
  dynamic import): none of them runs at the console's start. The page's static module graph went from 244 modules
  to 238 with it, and in headless Chrome here (nine fresh loads of `?boot=tty`, twice) the console was on screen at a
  median of 616 and 638 ms, against 643 and 628 ms before. An ask never starts fetching a model file: it uses what is
  there (a server running on this machine, the model the app carries through its own runner, a model file already
  kept and chosen in this page). Where nothing answers, it says so in the router's one sentence, which
  names every address it looked at and ends `start one, or choose one with ask provider <name>`.
- **Where Sloane answers here.** On every build that carries or reaches a model: the Linux app, through the model it
  carries (its web view, WebKitGTK, has no WebGPU in the versions tried, so the app shows the recovery card, whose
  **Open the console** leads here; When the city cannot start, below), and any browser or web view with a model
  server running on this machine or a model file kept in the page. Where the web view cannot run the city, the
  recovery card's **Open the console** opens this console; on a computer `?boot=tty` in the address does the same.
- **`render off`** is Track B's override from inside Track A: the console takes the screen while the realm keeps
  stepping (above).
- **`r0`** is R0, the console's own language (`terminal/repl.ts`): a small Forth-like stack machine, the product's
  own. 32-bit integers that wrap; arithmetic (`+ - * / mod negate abs min max 1+ 1-`); comparison
  (`= <> < > <= >=`, true is −1); logic (`and or xor invert` bitwise, `not` logical, `lshift rshift`); the stack
  words (`dup drop swap over rot -rot nip tuck 2dup 2drop depth`); memory (`@ ! +!`) over 65,536 cells of 32-bit
  integers; output (`. emit cr space spaces ." text"`); colon definitions `: name … ;` that may call themselves,
  and `exit`; `if … else … then`, `begin … until`, `begin … while … repeat`; `( comments )` and `\ comments`. It
  is Turing-complete (unbounded loops and recursion over addressable memory; `repl.test.ts` runs an interpreter
  for another machine written in R0) and deterministic: the same lines in the same order always print the same.
  - **What it cannot reach.** It is blind by construction: `repl.ts` has no import line and no door to the host
    (no dynamic code, no global object, no clock, no randomness, no network, no storage, no timers, no DOM), and
    the `r0` command hands it nothing of the bridge, the engine or the page. The city stays reachable from the
    console only as before: through the operator tier and the capability gateway.
  - **Bounded.** Each line may run 1,000,000 instructions, print 16,384 characters, hold 4,096 words on the data
    stack and nest 4,096 calls. Past a bound the line ends with a named error (`step budget exhausted (1000000)`,
    `output limit exhausted (16384)`, `return stack overflow`, `stack overflow`) and the machine stays usable:
    definitions and memory survive, the data stack is cleared. A line that fails to compile (an unknown word, an
    unmatched `if`, an unterminated definition) runs nothing and installs no definition. A redefinition shadows
    the old word without changing words already compiled against it.
  - Definitions and memory last for the console session; `r0 reset` forgets every definition and zeroes the
    memory, and `r0 words` lists the words. A line of 100,000 steps or more prints its step count. A definition
    cannot span lines; there is no `do … loop`, no floating point and no string beyond `." text"`.
- **`noir`** is Crimson Noir Script, the console's second language (`terminal/noirscript/`): statically typed, compiled
  to bytecode and run on a bounded VM over one memory arena. Types `i32`, `u32`, `f32` (true IEEE binary32: every
  operation rounds through `Math.fround`), `bool`, fixed arrays `[f32; 64]`, and the lane types `f32x4`, `i32x4`,
  `u32x4`, `u32x8` with lane-wise arithmetic, comparisons to masks (`vlt`, `vge`, …), `select(mask, a, b)` and
  `mask(bool)` for branchless code, horizontals (`hsum`, `hmin`, `hmax`, `any`, `all`), and the bit intrinsics
  `popcount`, `clz`, `ctz`, `rotl`, `rotr`, `morton2`. Statements: `let`/`let mut`, assignment with compound operators,
  `fn` with parameters, a return type and recursion, `if`/`else` (also as an expression), `while`, `loop`, `for i in
  a..b`, `break`/`continue`; `print(a, b, …)` prints its values on one line. The city's columns are built-in tables:
  `crowd.n`, `crowd.x`, `crowd.z`, `cars.n`, `cars.x`, `cars.z`, `cars.heading`, `cars.speed`, `cars.mode` (0 ai, 1
  player, 2 parked), `kernel.law1`/`law2`/`law3`/`flips`/`shielded`, `frame.fps`/`ms`/`p95`; `query cars where speed >
  5.0` counts the rows where the expression holds, and `load_f32x4(crowd.x, i)` reads four lanes of a column (past the
  end reads 0) so a loop can stride over any length. Examples: `noir let mut s = 0; for i in 0..10 { s += i * i; }
  print(s);` prints 285; `noir fn fib(n: i32) -> i32 { if n < 2 { n } else { fib(n - 1) + fib(n - 2) } }
  print(fib(20));` prints 6765; `noir let v = f32x4(1.0, 2.0, 3.0, 4.0); print(v * splat_f32x4(2.0), hsum(v));` prints
  `f32x4(2, 4, 6, 8) 10`. `noir asm <source>` prints the bytecode listing instead of running it.
  - **What it reads, and what it cannot touch.** The tables are copies: the engine builds fresh arrays from the
    realm's newest reading when a line runs (the bridge's one `soa.tables` reader), and the VM copies them again
    into its own arena, so a run is one consistent moment and nothing of the realm is ever handed out by reference.
    The directory imports nothing (its own test pins that), there is no JIT and no dynamic code, no clock and no
    randomness. The write intrinsics `tune`, `intent`, `cull` and `steer` exist in the language, type-check and
    compile, and reach the city only through the Ring-0 elite tier (below): until `ring0 unlock --elite` they fail
    at run time with `elite tier locked: 'ring0 unlock --elite <passphrase>' opens it`; open, they run through the
    operator facade's four vetted paths and the line has the tier's raised limits (50,000,000 steps, 65,536
    characters, 16 MiB of cells, 4,096 frames). In the console alone (`?boot=tty`) every table is empty. The language's full rules, and the decisions its tests pin (a column binding names the column and reads each run's snapshot; a big array copy is charged to the step budget; a line adds memory only within its own limits), are in `docs/crimson-noir-script.md`.
  - **Bounded.** A line may run 1,000,000 steps (a vector operation is one; a `query` row costs its condition plus
    three; copying an array costs one more per 16 cells, so the budget bounds the work and not only the count), print 16,384
    characters, hold 1 MiB of 32-bit cells and nest 1,024 calls; past a bound it ends with a named error (`step
    budget exhausted (1000000)`, `output limit exhausted (16384)`, `memory exhausted`, `stack overflow (depth
    1024)`) and the session stays usable. A line that fails to compile installs nothing; a line that fails at run
    time keeps the functions and globals it declared. Definitions last for the console session; `noir reset`
    forgets them and zeroes memory; `noir words` lists the keywords, types, tables, intrinsics and your own names. A
    line of 100,000 steps or more prints its step count.
  - **Programs in files: `cns`.** A program in Crimson Noir Script can also be kept in a file and run with `cns file
    [argument ...]`, a program in `/bin` (see "Files, programs and the shell" below): `echo 'print(arg_i32(0) * 2);' >
    double.cns; cns double.cns 21` prints 42. The whole file is checked before anything runs. A file has words a noir
    line does not: its arguments (`arg_count`, `arg_i32`, `arg_f32`), its input (`read_byte`, `has_input`, `read_i32`,
    `read_f32`), the error output (`eprint`, `eprintln`), `put_byte` and `exit(n)`; on a noir line they are ordinary
    names, as before. A file whose first line is `#!/bin/cns` runs by its name once `chmod +x` (from `~/bin`, say). `-n`
    checks only, `-t` writes the steps the run took, and `-s` sets the step budget (100,000,000 unless given, at most
    1,000,000,000). The status is 0 at the end, n & 255 for `exit(n)`, 1 for a failure while running and 2 when nothing
    ran; a message names the file and the line, with the source line under it (`walls.cns:3: index 3 out of bounds (len
    3)`). A program runs in turns of 16,384 steps, so it never holds the page and Ctrl+C ends it; each run starts
    afresh, never sees what noir lines defined, reads the city's tables as they were when it started, and cannot change
    the city or reach the first walk's exam, even with the elite tier open. `cnslist file` prints the orders a file
    compiles to instead of running it: each function under its header, and before the orders of each statement the
    number and text of the line it starts on (`; 5  for i in 1..4 {`); `cnslist -p` leaves those lines out and prints
    exactly what `noir asm` prints for the same source typed at the prompt before anything was defined. `man cns`,
    `man cnslist` and `man noir` are the pages; `docs/crimson-noir-script.md`, "Programs in files", has the rules and
    the examples `cnsbin.test.ts` runs.
- **Not a headless engine.** Track B is "no engine" plus `render off`; a page-side simulation without a renderer
  is not attempted.

### Files, programs and the shell

The prompt is also a small operating system of its own: a tree of directories, dozens of programs in `/bin` and a
shell that joins them. Nothing in it reaches your computer's own files or the network: a program sees only what the
console hands it. The design, every limit and what is not there yet are in `docs/console-operating-layer.md`.

- **Two kinds of line, one prompt.** A console command typed alone (`stats`, `time 18:30`, `rain on`) runs exactly as
  before. Every other line goes to the shell: a program (`ls`, `cat`, `grep`), and any line with `|`, `>`, `>>`, `<`,
  `;`, `&&`, `||` or `&` standing alone between blanks. A console command can stand in such a line:
  `stats --once | grep fps`, `laws > laws.txt`, `time 18:30 && time`, `echo "it is $(time)"`. Its arguments are read the
  console's way (nothing in them is expanded). Inside a pipe or a file it gives its lines only; clearing the screen,
  closing the console and live views happen when it reaches the screen. `run`, `ask`, `say`, `noir`, `r0`, `ring0`,
  `goal`, `agent`, `sloane` and `swarm` at the start of a line still take the whole line. `echo` is the shell's. Where a
  console command and a program share a name (`time`, `uname`, `whoami`), the console's command answers and
  `/bin/time sleep 1` runs the program; `type <name>` says which runs. The shell's messages start `ash:`, and `help`
  ends with a line that points at `man intro`. A proposal is answered only at the prompt: `act ok` and `act no` typed
  alone (or `y` and `n`) answer it, and in a pipe, a list, a loop, a job or a script they are refused and decide
  nothing. The shell runs at most 32 console commands a turn; past that a loop waits for the next turn, so it never
  floods the city or holds the page.
- **First steps.** `man intro`, `ls /bin`, `man ls`, `cat README`, `pwd`, `cd /tmp`, `echo hi > note`, `cat note`,
  `ls /bin | wc -l`, `for f in *.txt; do wc -l < "$f"; done`. Or `tutorial 11`, the first of six lessons on all this
  (see "The console lessons").
- **The shell** (`man sh`): quotes, `NAME=value`, `$NAME` and the `${NAME:-word}` forms, `export`, `$(command)`,
  whole-number sums `$((2 + 3 * 4))`, patterns `*`, `?`, `[a-z]`, pipes, `>`, `>>`, `<`, `2>`, `2>&1`, `<< WORD`, `;`,
  `&&`, `||`, `&`, `{ a; b; }`, `if`, `while`, `until`, `for`, `test` and `[ ]`, and `jobs`, `fg`, `wait` and `stop %1`
  for jobs left in the background. A text file that starts `#!/bin/sh` and is made runnable (`chmod +x`) is a script;
  one in `~/bin` runs by its name. `/etc/profile` and then `~/.profile`, once you make them, run each time the console's
  shell starts. `exit` closes the console and gives up the rest of the line, of a file read with `source`, and of what
  was typed with it or ahead of it, so `cd /nowhere || exit; rm -r *` removes nothing, on one line or two. `jobs` and
  `ps -f` list a job's line as typed: a key or a token on a line sent to the background shows there, though the history
  keeps it as dots, as it does a key however it was typed (quoted, after `sh -c`, over two lines), and the reply to
  `read` stays out of the history. Not there: functions, `case`, `( )` subshells, `set`, arrays, aliases, and backquotes
  (use `$( )`).
- **Keys.** Tab completes commands and paths; Up and Down recall earlier lines; Ctrl+C stops the running program and
  forgets lines typed ahead of it (`$?` is then 130); Ctrl+D on an empty line ends the input of a program that reads
  what you type, and on a line with text deletes the character after the cursor (all of what shows as one: a flag or an
  emoji with a skin tone goes whole, in a browser that can tell; an older one without `Intl.Segmenter` deletes one code
  point at a time). On a touch screen, **Stop** and **End input** do the same while a program has the
  terminal. A line typed while a program reads (`cat > notes`) is that program's, even one that names a console command.
  The prompt shows the directory (`host:~# `), and `> ` while a command needs more lines.
- **The tree** (`man files`): `~` is `/home/operator` (with a `README`); `/etc` and `/mnt`; `/tmp`, scratch space;
  `/bin` and `/usr/share/man`, read-only; `/dev/null`, `zero`, `full`, `random`, `urandom` and `tty`; `/proc`, a
  directory per running task (`ps -f` lists them); `/proc/city` and `/sys/city`, below. You are root at the prompt,
  and still `umount` leaves the system's own `/bin`, `/usr`, `/tmp`, `/dev`, `/proc` and `/sys` mounted.
- **What is kept.** Everything outside `/tmp`, `/bin`, `/usr`, `/dev`, `/proc` and `/sys` is one disk of 8 MiB, saved in
  this browser's own storage for the site a moment after it changes (1.5 s, longer for a disk with more than 1 MiB in
  use or many files, 10 s at most), when the page is hidden or starts to go, and before `boot`, `map` or **Back to the
  city** reloads the page, which waits up to 4 s for the save. A change made in the very last moment before you reload
  the page can still be lost, more so on a large disk: before a reload you start yourself, wait a second and a half
  after a change, and on a disk with more than 1 MiB in use a second and a half for each MiB (10 s at most). It holds at
  most 4,096 files and directories, and saving a disk near full can still take the city a frame or two on a laptop (and
  about as much again to restore it as the page opens), so such a disk is saved at most every 10 s; it is back the next time the page opens in the same browser, and the
  city's console and the console alone (`?boot=tty`) share it. It is sent nowhere, and another browser or device has its
  own. `/tmp` (4 MiB) is emptied when the page closes. When the storage cannot be read, a second tab of the site saved a
  newer disk, or the browser gives the page no storage, the console says once
  `disk: files are not kept between visits from here on:` with the reason, and files then last until the page closes. A
  saved disk that fails its check is set aside under another name, never written over, and a new one starts; up to eight
  are kept aside, and past that the stored one is left alone and files are not kept. Clearing the site's data erases the
  disk. `df` shows how full each part is. A name is at most 255 characters, a path 4,096 characters and 64 names deep.
- **The city as files** (`man city`). Readings, each the console command's own lines: `cat /proc/city/stats`, `laws`,
  `kernel`, `hardware`, `rooms`, `lanes`, `version`; rows of numbers in `crowd`, `cars` and `frame`
  (`sort -n /proc/city/crowd | head -n 5`); and `topics/`, the namespace as a tree of files. Knobs:
  `echo 18:30 > /sys/city/time`, `echo off > /sys/city/rain`, and `quality`, `audio`, `ghost`, `render`,
  `captions`, `haptics`; `physics/` and `shaders/`, a file per tuning key, once `operator unlock` has opened the
  tier. A write runs the command with that value and is refused exactly when the command would be. Each read or
  write counts as one of the 32 console commands a turn. On the console alone most readings say the city is not
  there.
- **Progression.** A shell line that holds `|`, `;`, `&`, `<` or `>`, or starts with `for`, `while`, `until` or `if`,
  earns a computers check when it is back at the prompt within its first 30 ms without an error; any other line earns
  nothing. The console commands inside a shell line (`rain on | wc -l`, `time 10:00` in a loop), and reading or
  writing a file under `/proc/city` or `/sys/city`, earn none of the console commands' own checks.
- **The full list.** `ls /bin` shows every program (files, text, system, `diff`, `cmp`, `comm`, `grep`, `sed`, `sh`),
  `man` alone lists every page, `man -k <word>` searches their names and summaries, and `man <name>` says what one
  does and, where its page has NOTES, what it does not.

### The operator tier

`operator unlock` opens the operator tier for systems engineers; `operator lock` closes it again (and the
Ring-0 elite tier above it, below). While unlocked:

- `run <skill>[,<skill>...]: <js>` runs a script (Shift+Enter for more lines) with a frozen `sim`
  object and a capturing `console`; `await` works, and a script that runs past its timeout is
  abandoned. `api` lists what `sim` offers: the clock, quality, the avatar (where it stands, feet height
  included; teleport; a walk at a given velocity for up to 10 s), every vehicle (state, park, recover, a
  player-style intent), crowd culling and where every pedestrian stands, physics and shader tuning, and the
  kernel counters.
- **A script needs someone with the skill.** It names the skills it needs before the colon (`run rust:
  sim.physics.tune()`, `run rust, go: …`), and it runs only through the task gateway (below): the
  console prints the gateway's word at once. **Rejected (Insufficient Capabilities)**: nobody tethered to
  you has one of them, and the script never runs. **Authorized**: the console names who it is bound to,
  and it starts in that same step. **Aborted (Spatial Tether Lost)**: one of them was let go (you walked
  more than 12 m away, got into a car, dismissed them, or the city halted); the console prints it the
  moment the state that let them go arrives, after whatever the script had logged, and a toast says so
  with the console closed. A line that names no skill is refused before anything reaches the gateway.
  While it runs, the HUD's swarm line counts the scripts bound to the swarm.
- **What a script bound to the swarm can do.** Every `sim` call goes through its lease: it is checked
  against the newest copy of the swarm and made in the same step, and once the tether breaks every call
  throws instead. `sleep` rejects the moment the tether breaks, and `signal` (an `AbortSignal`, also in
  scope) fires, so a script can stop cleanly. A script that ignores both cannot reach the city again. A
  script that times out loses its lease too, so an abandoned script cannot keep calling `sim` afterwards.
- `ask <skill>[,<skill>...]: <prompt>` asks the chosen model provider, answering as the tethered people who have the
  skill; the answer streams in live (see The model providers below). `ask` alone reports the provider, the server, the
  model, the masked key and the effort, and what the server has; `ask provider
  auto|claude|ollama|llamacpp|openai|native|inpage|scripted`, `ask connect <provider> [<url>] [<key>]` (the provider,
  its server and the Claude provider's key in one line, checked before anything changes), `ask key <key>|none`, `ask
  effort <level>`, `ask model <name>` (`ask model auto`, under `ask provider ollama` or while auto has found Ollama or
  nothing yet, hands Ollama's model back to auto), `ask vram <GB>|0|auto`
  (the GPUs' memory, so auto may give Ollama a bigger model it already has) and `ask server <url>` set it up;
  `ask stop` stops an answer. `ask file [forget <name>|load|unload|log]` and `ask gpu auto|on|off` keep and run a
  model file in this page (A model in this page);
  they send no prompt, so they need no unlock. An inadmissible prompt gets `-- no reply --` and reaches no model. The
  answer to an ask for a change may end with one `ACTION:` line; what it proposes is shown as `act N: … proposes: …`
  and waits for your OK; `ask stop` withdraws it. The console alone (`?boot=tty`) keeps the same gate: there too
  `ask` answers `ask: locked; type 'operator unlock' first` until the tier is open, and then `ask <words>` talks to
  Sloane (Track B, above).
- **City actions, asked each time.** An agent's answer to an ask for a change may end with one action from a fixed
  catalogue, and nothing happens until you allow it. One deterministic gate decides whether an ask asks for a change
  (`06_Make_Decisions/actions.ts asksForChange`): its first line does not open as a question or a request for words
  (`what`, `how`, `is`, `will it`, `can you see`, `say`, `tell`, `name`, `describe` and the like, and `when` or
  `where` as a question: followed by a verb such as is, has, could, might or won't, or as when's, when'll, where'd
  and the like, or opening a clause with no comma after it, `When exactly is sunset?`), after the quote marks and
  brackets it opens with (straight, curly, low, angle or corner quotes, `(` or `[`, at the very start of the line
  only) and any of these in front: a greeting or filler (hi, hello, hey, good morning, good afternoon, good evening,
  good night, good day, morning, afternoon, evening, please, ok, so, well, um and the like) with a space, a comma, a
  full stop or an exclamation mark after it, one word and a comma with a space after it (`Sloane, `, `Agent 72, `),
  or a clause and its comma, opened by when, where, whenever, wherever, if, once, while, after, before or at (what
  follows the comma is read in its place; after a when- or where-clause, a comma followed by nothing, or only by a
  name and a question mark, leaves the clause the question; after any clause, words that end the line with a question
  mark ask a question, unless they open as a request does, with please, can you, could you, make, turn, set, park,
  stop and the like); and the scripted provider would propose a line for it, or it names the rain or a light dial, or
  the goal planner's classifier reads a control the catalogue can change (the time, the quality, the sound, the
  crowd, the cars). So `make it night`, `thin the crowd`, `more haze please` and a request after a clause and its
  comma (`When you can, turn the rain on`, `Where the crowd is, make it rain`, `If it rains, park the cars`) ask for a
  change; `hi`, `what time is it?`, `When is sunset?`, `Where has the sun gone?`, `When it rains, where do the people
  go?`, `If it rains, where do the people go?`, `Where exactly do the cars park, near the river?`, `Good evening,
  what time is it?`, `Sloane, is it raining?`, `“Is it raining?”` and `Say good evening in one short sentence.` do
  not (the classifier alone reads that last one as 20:00). The gate skips what stands in front one greeting, name or
  clause at a time, in a single pass, so its time grows with the line's length and no faster, however many there are
  (`actions.test.ts` times runs of them up to the console's 8,192 characters against 250 ms).
  Only on such an ask is every provider told these four lines, after what the agent remembers and before the here
  and now (`ACTION_RULES`, through `systemFor`; the prompt of every other ask carries no word of them, so every
  tethered prompt hash moved with this):

  ```
  City actions: you may ask the operator for one change to the city, from this list: time HH:MM (or midnight, dawn, morning, noon, afternoon, golden hour, sunset, dusk, evening, night); rain on or off; light haze, exposure, sun or fill and a number (1 is the city as authored); quality auto, lite, minimal, low, medium, high or ultra; cars park or drive; crowd 0 to 100; sound on, off or 0 to 100.
  Answer in words first, then put the one action alone on the last line, exactly like this example:
  ACTION: time 20:00
  One ACTION line at most, never without words before it, and none when no action fits. The operator allows or refuses it before anything happens, so never say that it happened.
  ```

  The gate's one answer also decides whether the line is read. On any other ask an `ACTION:` line of its own anywhere
  in an answer is taken out of its text and never read: nothing is proposed, nothing goes on the trail, nobody is
  told, and the console says so before the closing note (`(not read: the answer had ACTION: time 22:00, but the ask
  asked for no change)`; with two or more lines, all are taken out and the parser's one is named; a line the 14A
  screen refuses when it stands alone in that sentence is named `an action line`); one glued to prose stays in the
  text as prose. On either kind of ask the text the line leaves is screened by 14A again on its own
  (`07_Execute_Actions/operator.ts askThrough`, and `acts.ts onAnswer` on an ask for a change, before the line is
  read): the whole answer passed, but a word at the end of a line taken out may have shielded the first word of the
  next (`ACTION: time 22:00 Maine`, then `coon cats are big.`). Such an answer is refused once it settles, as one
  that fails the screen: the console's live view, which showed it stream with its line (the whole passed the
  screen), gives way to `-- no reply --`, and nothing of it is printed, read, proposed, put on the trail, written in
  the diary, remembered or said. The scripted provider chosen on purpose writes its line only on an ask for a
  change, as a taught model would. The gate reads words, so it can misread: `Good night, agent`, `Design a sun
  shader` and a question that opens with could, can or might it (`Could it be night already?`, as often a request)
  are taught the lines (what they propose still waits for your OK), and a request shaped as a question (`Is it
  possible to make it night?`, `how about rain?`), a request after a when- or where-clause with no comma (`When you
  can make it rain`) and one after a clause's comma that ends with a question mark and opens with none of those
  request words (`When it rains, maybe park the cars?`) are not, so they get words and no proposal. The swarm's
  steps and Sloane's conversation are never taught the line. In CI's measuring runs on 19 December 2026 (10 rounds
  of four questions for each model, by hand; the CHANGELOG has the counts), the 0.8B wrote a line on 13 of 30
  questions that asked for no change and the 2B on 12 before this, and neither on any after.

  **An answer in words.** The console's `ask` (and a host's `bridge.operator.ask`) never shows an answer that has no
  words outside an `ACTION:` line, whatever the provider, the model or the ask. An answer has words when some line,
  once the parser has taken out its `ACTION:` lines and cut a list number or list mark from its start, holds a letter
  or a digit (`06_Make_Decisions/actions.ts hasWords`): `42` has words; `1.`, `**` and `ACTION: greeting 0` have none.
  The answer's text waits until it has words that more text cannot take away (a line that may still become an
  `ACTION:` line, such as `City ` or `ACTION `, waits for the word after it); the model's thinking still shows at
  once, and an answer that opens with words streams piece for piece as it comes. A whole answer with none is set
  aside: never shown, said, written in the diary, remembered or read for a line. The same request (the same people,
  memories, steering and prompt) is then put to the model again, inside the same task, under the same tether and the
  same `ask stop`, three tries at most (`07_Execute_Actions/operator.ts ASK_TRIES`). Before each further try the
  Ring-0 gate is asked again in the same words as before the first (`admitAsk`), so an `operator lock` or a host that
  no longer vouches for the air gap ends the tries; the same wordless text twice does not end them early, as every try
  counts toward the three. An answer cut at the token limit, one the 14A screen refused or the model declined, and the
  script standing in for a model are never asked again, nor is any swarm step; a cut answer with no words shows
  nothing. When it wrote text (only an `ACTION:` line, say), the console says
  `(no answer in words before the token limit)` before its closing note; when it wrote none (every token went on
  thinking, or nothing came), it says `(no answer: the model spent its tokens thinking)` or
  `(the model returned no text)`, as it does for any answer with no text. Before the
  answer the console prints a line for each try set aside, with its first line cut at 60 characters and only when the
  14A screen passes it (`(asked again: answer 1 had no words, only ACTION: time 22:00)`), and the closing note says
  the try (`-- answered in 98.1 s, on the second try --`). When no try had words the ask fails after those lines (the
  last without `asked again:`): `ask: no answer in words in 3 tries: ask again, perhaps in other words`, or `ask: the
  answer had no words, and the model was not asked again: <the law>`. Nothing is then proposed, said or remembered,
  and the diary notes a failed ask, as it notes a server that failed. Not covered: the HUD's activity line, which
  shows the newest words as the model writes them, still shows those of a try set aside. In CI's measuring run
  after this (10 rounds of four questions for each model, on 19 December 2026), the 0.8B was asked again on 2 of 40
  asks (one took 2 tries, the other 3, and both ended in words) and the 2B on none; CI's realmodel rows print every
  try set aside.

  The page reads the line; it never runs it as written. It takes the line however a small model dresses it (bold or a
  code span round the word or the body, a heading mark, a list dash or number, `Action: Time: 22:00`, `time=22:00`, a full
  stop after it, `rain mode on`), but the verb must be one of the seven and the value must fit it (a dial out of its range
  is clamped, and the console notes `(clamped from 9)`); a line glued to prose, two different lines, an unknown verb or a
  value of the wrong shape is refused with its reason, nothing is proposed, and the agent is told next time (`act: not
  run: <reason> (agent 17 is told next time)`); `ACTION: none`, `ACTION: no action` and a bare `ACTION:` propose nothing,
  and prose that merely uses the word (`the best course of action: wait`) is prose. What you are shown is the
  catalogue's own sentence over the value it read, never the model's words:

  | action (its other names) | values | the sentence shown | once allowed |
  |---|---|---|---|
  | `time` (clock, hour) | `HH[:MM]`, `H am` or `H pm`, or midnight, dawn, morning, noon, afternoon, golden hour, sunset, dusk, evening, night | `set the clock to 22:00` | the clock, as `time` sets it; `the clock is set to 22:00` |
  | `rain` | on, off | `turn rain mode on` | the rain-mode switch, as M flips it; `rain mode is on` |
  | `light` (lights, lighting; or `haze`, `exposure`, `sun`, `fill` alone) | `haze`, `exposure`, `sun` or `fill` and a number, clamped to the dial's range | `set the light haze to 1.5` | the shader dial, as `set shaders.light.haze` turns it; `the light haze is 1.5` |
  | `quality` (tier, graphics) | auto, lite, minimal, low, medium, high, ultra | `set the quality to Low`, `let the quality govern itself` | the tier, as `quality` pins or frees it; `the quality is Low` |
  | `cars` (car, traffic, vehicles) | park, drive | `park every car`, `let every car drive` | every car but the one you drive, 64 at most, parked or handed back to its driver; `8 cars parked` |
  | `crowd` (people, pedestrians) | 0 to 100, or none, fewer, half, more, full | `set the crowd to 50%` | the crowd's density, until the quality tier next changes; `the crowd is at 50% until the quality tier next changes` |
  | `sound` (audio, volume) | on, off, 0 to 100 | `turn the sound on`, `set the volume to 40%` | the sound, as `audio` sets it; `the sound is on`, `the volume is 40%` |

  An agent cannot ask for Peak: `quality peak` is refused and `quality 5` becomes Ultra. Only you pin Peak.

  The console prints the proposal under the answer, `act 1: agent 17 (Design) proposes: set the clock to 22:00`
  (`Mara (agent 17, Design)` once hired) and `-- y allows it, n refuses it (act ok, act no); console closed: Y or N on
  the card --`; the HUD's activity line reads `Waiting for your OK: agent 17 (Design) proposes: …` meanwhile; a card
  comes up over the city (over the console too, where it says to type y or n), and with the console closed a toast
  says who proposes what. **Your OK, on every surface.** In the console, `act ok` or `act no`, or just `y` or `n`
  (they stand for the two only while a proposal waits; otherwise `y` is not found, as before). With the console
  closed, the Y and N keys, or Enter or Space on the card's focused button (Refuse first, then Allow). On a pad, the
  d-pad moves between the two and the south face button presses: the pad's game buttons and the touch cluster's taps
  are shielded while a card waits, so the same press cannot also put you in a car and so end the proposal; the
  keyboard, the sticks, the triggers and the mouse are not, so E or a walk away still ends it, in the gateway's words.
  On a touch screen, a tap on Allow or Refuse. With the drawing off (`render off`) the card is still there: it is not
  drawn on the canvas. A host (the desktop app, a voice line) reads and decides through `bridge.operator.acts`
  (`pending`, `follow`, `allow`, `refuse`, `log`, `verify`, `list`). `act` alone says what waits (`act 1: waiting for
  your OK: …`) or that nothing does. **How it ends.** Allowed, it runs once, through the task gateway under the
  proposer's own tether, and the console prints `act 1: allowed: …` then `act 1: done: the clock is set to 22:00`
  (or `act 1: failed: <why>`; a toast says the same with the console closed). Refused, nothing runs: `act 1: refused:
  … (agent 17 is told next time)`. `ask stop` withdraws a waiting proposal (`ask: withdrawing act 3: …`); `operator
  lock` withdraws it too (`act 4: withdrawn: the operator tier is locked`), so no proposal waits past a lock, and `act
  ok` is refused while locked as every other write is. The proposer walking off, getting into a car, being dismissed,
  or the city halting ends it as the gateway ends any task (`act 5: Aborted (Spatial Tether Lost): …`, and the `Task
  aborted` toast), and nothing runs. A reload ends it with the page: afterwards nothing waits and `act log` is empty.
  One proposal waits at a time, and while it waits `ask` and `swarm run` are refused (`a proposal is waiting: act ok
  or act no first`); `say`, `run`, `get`, `set` and `harness` are not. A decision made on the card or by a host while
  the console was closed is printed into the scrollback all the same, so it is complete when the console opens again.
  **The trail.** `act log` prints every proposal, decision and end of this visit (its newest 24 rows) as a
  hash-chained record in the swarm audit's form, and `act log verify` checks it from genesis (`chain: 11 entries
  verify from genesis; head …`, or `chain: BROKEN at entry N: <why>`): a proposal is a `step`, an allow an `answer`,
  a run's end an `end`, a refusal a `refusal` and a withdrawal or a lost tether a `stop`; a refusal, a withdrawal and a lost
  tether carry, in the swarm audit's invariant column, the one that ended them (`HumanOverrideSupreme` for your refusals,
  `ask stop` and the lock; `CapabilityTethered` for the gateway's), and a proposal, an allow and a run's end carry none.
  The record lives as long as the page and is stored and sent nowhere. **What they remember.** An allowed action is
  noted in the proposer's ledger as a run (`city action: set the clock to 22:00`, with `ok` or `error`) and teaches
  as a script does; the decision becomes a moment of their short-term memory, in fixed words (`the player allowed your
  proposal and the city did it: the clock is set to 22:00`, `refused your proposal: …`, `withdrew your proposal: …
  (ask stop)`, or `the city could not read your action line: <reason>; nothing was proposed`), so the next answer
  knows; one that ended with the tether leaves no moment and teaches nothing, like any Aborted task. **What is not an
  action.** Files, the shell, the network, the player's body (a teleport, a walk), driving a car frame by frame,
  reloading the page (`map`, `boot`) and spawning or altering anyone are not in the catalogue and cannot be proposed;
  a line that asks for them is refused by name, under the gate's Zeroth Law (`Zeroth Law: no city action called
  'teleport' (time, rain, light, quality, cars, crowd, sound, or none)`). `help` lists the command as `act [ok|no|log [verify]|list|gate]`; `act list` prints the catalogue,
  `act gate` the Ring-0 action gate's fifteen checks with their laws (see The ethical kernel), and the reads (`act`,
  `act log`, `act list`, `act gate`) work while locked. **The gate.** Before any of this, every ask passes the gate
  (the page contained as the host vouches and the model on this machine or none: `ask: Zeroth Law: …` otherwise;
  the lock, which `ask: locked` has refused already, is held again), every `ACTION:` line passes it as it is read,
  readable or not (a line on an ask for no change is never read, so it never reaches it), and an allowed action
  passes it once more the moment before it runs, inside the lease: the realm standing, the verb kinetic-free, the tier
  still unlocked, a person's OK, the proposer still tethered (the lease holds this already; the gate holds it again),
  the trail whole. A refusal there ends the action as `act 1: refused: Second Law: the operator tier is locked` (a
  toast says the same with the console closed), goes on the trail as a `refusal` under its law, and the proposer is
  told. The swarm's roles never propose: an `ACTION:` line in a role's answer is text.
- `swarm run [--agents <1-5>] <goal>` splits a goal over up to five roles (the Prime Architect, who needs someone
  tethered with Design; the Systems Coder, TypeScript; the Sim-to-Real Tester, Testing; the Mechanistic Auditor,
  Security; the Legal/IP Verifier, Writing) and asks them one after another, each one prompt through the same gate
  as `ask`, each reading the answers before it; the answers stream in, then the report. `swarm plan` prints the
  steps without asking; `swarm` alone the state; `swarm stop` ends a run at its current step; `swarm roles` and
  `swarm guardrails` explain the roles and the six invariants every step passes before a model is asked and after it
  answers (see The swarm orchestrator below); `swarm audit` prints the hash-chained record of every run this visit
  and verifies it from genesis.
- `say <skill>[,<skill>...]: <text>` has the tethered person with the skill say the text aloud, from where
  they stand (see Speech below). `say` alone reports the speech server, the voice and the voices it has;
  `say voice <name>`, `say model <name>`, `say server <url>` and `say auto on|off` set it up; `say stop` cuts
  it off.
- `memory forget <agent>` and `memory forget all` erase what the swarm remembers (all: everyone in this city).
- `get [prefix]`/`set <key> <value>` read and write the tuning keys, namespaced by table:
  `physics.car.power`, `physics.car.drag`, `physics.car.grip`, `physics.car.brake`, `shaders.light.haze`,
  `shaders.light.exposure`, `shaders.light.sun`, `shaders.light.fill`, `shaders.volumetrics.strength`,
  `shaders.ao.strength` (`get physics` lists a whole table). Scripts use the same keys without the table prefix:
  `sim.physics.set('car.grip', 1.2)`. These are fixed, bounded knobs, not code: they go through the same
  validated facade directly, run no script, and need nobody tethered.
- `harness list` and `harness run <name>` run the physics harnesses in-page and print a report:
  `kernel-stop`, `first-law-floor`, `sanctuary`, `brake-distance`, `traffic-lights`, `spatial` (below).
- `record start [canvas|camera]`, `record stop`, `record status` record the simulation view (default) or the
  webcam (explicit; the browser asks for permission) as an `.agv` file: the product's own container, one packet
  per encoded frame (AV1, falling back to H.264 then VP9) with that frame's real telemetry alongside it — clock,
  tier, mode, position, kernel and audit counters, Sloane's active brief. The file goes only where you choose it
  (the save dialog, or a download at stop where the dialog is unavailable); nothing is transmitted anywhere,
  and the recorder contains no network code. `05_Observe_Environment/agv.ts` reads the format back.
- `net join <ws-url> [<token>]`, `net leave` and `net forget` run the opt-in network session (see Networking);
  `net status` reads at any time.

#### The spatial harness (`harness run spatial`)

Agents injected across the whole city to prove its spatial mechanics, from a plan the world seed alone decides
(`07_Execute_Actions/spatial.ts`), so the probes follow the generator wherever it puts a building:

- **The crowd, as it stands.** Every pedestrian's position is read three times, a second apart, and checked
  against the containment the crowd's shader enforces every step: nobody inside a lot (buildings and parks), nobody
  past the city's edge (so nobody in the lake), nobody at a non-finite position. Anyone on a carriageway away from a
  zebra crossing is counted; more than 2 % fails it.
- **The avatar, injected at 21 probes.** In each district (downtown, the heritage quarter, the lakefront, the park
  row), two lots, each with a run along its sidewalk (it must get through) and a run into its buildings (it must stop
  where the generator put the face, give or take 0.15 m; into a park it must walk on in). On the shore, a run into
  the seawall at two places, a walk up onto the pier's deck and out over the lake, and runs into its east railing
  and its far end.
- **A car, injected on six streets.** Downtown, through the heritage quarter, along the lakefront, along the
  lakeshore street and the east edge (the streets the grid gained), and the old grid edge. It drives on in its lane:
  at least 8 m, less than 0.8 m off its line, not turning.
- It borrows a spare car and moves the avatar, and puts both back. On this machine it takes about 70 s.
- The same harness runs in `npm test` on the whole generated city in real Rapier, with injected pedestrians.
  Faults are planted to prove it sees them, and the whole harness fails on each one alone:
  - a building left without its collider is walked into;
  - a seawall left out lets a run go on into the lake;
  - a pier without its deck is walked under, the feet at ground height;
  - a wall across a car's lane stops the car;
  - a pedestrian placed in a lot or in the lake is named.
  With a car parked in a probe's lane, that probe waits and then skips the street rather than drive into it.
- Each verdict is a pure function in `spatial.ts` (`judgeWalk`, `judgeCar`, `crowdFailures`, `streetFailures`),
  tested at the edge of each of its limits; a position that is not a finite number never passes. The plan steps
  around a tree or a pole planted in its way.

What the operator tier cannot do, by construction: the script facade has no member that reaches the
three laws, the Bouncer, the Sanctuary or the crowd's safety nudge (a structural test asserts it at every
depth); a scripted vehicle intent is vetted like the player's; and tuning is clamped so grip and brakes can
only be made stronger, never weaker, so no script can lengthen a stop past what the First Law assumes.
Only the harnesses may blind person sensing, for at most 20 s, to prove that the Sanctuary alone still
protects.

The console is air-gapped from the swarm. It can reach the engine only through a frozen
`TerminalBridge` (`terminal/bridge.ts`): read-only statistics, the laws, the operator controls (clock, quality,
audio, ghost view, drawing, captions, haptics, peripheral pairing), the view-only pings and the player's look, recruitment,
the swarm's memory to read (erasing it needs the operator tier), and the opt-in network session (joining needs the
operator tier). `boot` asks the host to reload the page on a track, and `r0` touches no bridge at all. Recruitment
is the one knob that reaches a pedestrian, and it can only ask: to come over, or, an Active recruit, to stand at a
sidewalk point. The physics worker decides on its own readings whether anyone comes over or goes, and a summoned
person's safety reflexes still come first. No command can spawn anyone, place or alter an agent or change the
physics world; a vehicle changes hands only under the operator tier's gate and a tether, through an operator script's
`sim.vehicles.setMode` or a city action an agent proposed and you allowed (`cars park`, `cars drive`), never from the
locked console: a ping and a look are page-side only, and a rally goes through the same recruitment host and worker checks as asking. A unit test
enforces that `terminal/*` imports only types from the rest of the engine
(`repl.ts` imports nothing), and the locked-tier sweep pins the knobs to exactly these. The swarm reaches
the console the other way round too, read-only: the operator tier is handed the task gateway, which only
reads the worker's list, and every script must pass it. The console never holds the gateway, the
recruiter or the engine.

## The operator's progression

The operator has a level (1 to 20, 1,000 XP to each), civic credits, hero points (at most three), resolve, six
attribute modifiers (STR, DEX, CON, INT, WIS, CHA) and eight skills, each at a proficiency rank from untrained to
legendary: computers (INT), piloting (DEX), robotics (STR), cyber security (WIS), swarm command (CHA), acoustics and
voice (CHA), optics and cinema (WIS), and architecture and commerce (INT). A new operator is level 1 with every
attribute at +1, every skill trained, 150 credits and one hero point. The rules are in
`src/02_Define_The_Rules/progression.ts`; the page's keeper is `src/07_Execute_Actions/progress.ts`; the record is
kept in this browser's local storage (`civic-simulation:progress:v1`, `src/05_Observe_Environment/progressStore.ts`)
and nowhere else. The design and its numbers are in `docs/progression.md`.

- **Checks.** Doing something earns a check in the skill it belongs to: a d20 plus the skill's modifier (its rank's
  proficiency at the operator's level plus its attribute) against the level's DC, eased by 2. The degree pays from a
  fixed table: a critical failure nothing, a failure 10 XP, a success 40 XP and the level's payout in credits (150 at
  level 1, 400,000 at level 20), a critical success 80 XP, two and a half times the payout and a hero point.
- **Breadth.** A cycle is 24 checks; the more different skills it has used, the more each check pays, XP and credits
  alike: 1x for one skill, 1.5x for three, 2x for five, 3.5x for all eight (lighting the eighth also gives a resolve).
- **Pace.** Three actions and a reaction every six seconds; a skill earns again a minute after its check, so varied
  work pays and the same command over and over does not.
- **Bad luck.** After three misses in a row, the next check rolls twice and keeps the higher die.
- **Levels.** Each level from 2 brings a skill increase (`progress train <skill>`: expert any time, master from level
  7, legendary from 15) and a resolve; levels 5, 10, 15 and 20 bring four attribute boosts, to the attributes behind
  the skills used most (a boost at +4 or more counts half).
- **Hero points.** One at the start of every session at least, and a rest at home gives one; `progress reroll` spends
  one on the last check that was not a critical success. The better of the two results pays; nothing is taken back.
- **Rest at home.** In a home you own, the home card's Rest tab rests (see Furnishing): a hero point, a new round, and
  for the next 30 checks an item bonus of up to +3 on every check (none from the Micro-Loft or a home with no
  furniture standing), the lower of the home's (by its deed's level: +1 from 3, +2 from 9, +3 from 17) and its
  comfort's (by the kinds of furniture standing there: +1 from 1, +2 from 3, +3 from 5). Each check line shows it
  (`Optics and cinema: 12 +5 +1 prepared = 18 vs DC 14, success`), `progress` says how much and for how many more
  checks, and `progress table` states the rule. It is kept in the record, so a reload keeps it, and nothing runs down
  while you are away; `progress reset --yes` ends it.
- **Credits** buy the wardrobe, the properties and their furniture through one gate: the credits are debited and the
  unlock set in the same record and the same save, so a purchase never takes the credits without the item.
- **What earns.** At the console: `noir`, `r0` and `run` for computers, the robots' commands for robotics,
  `harness run` and the verifications for security, `recruit rally`, asking, `swarm run`, `act ok` and pings for swarm
  command, `say` and `sloane say` for voice, `rain`, `ghost`, `time`, `xr` and `record start` for optics, `look` for
  commerce. In the city: boarding a car with the door key (piloting); someone you recruited arriving, however you
  asked (swarm command, from the round's reaction, so `recruit <skill>` and `recruit listen` earn nothing themselves);
  a spoken request the recruiter understood (voice); the clock keys, the rain key, the ghost key when the view shows
  or goes, and the touch menu's Headset (optics); and the wardrobe card's first real change of a visit (commerce). A
  script's, a harness's or an agent's act earns nothing, and neither does a key held down.
- **Cues.** Every success and critical success, at the console or in the city, plays a short chime in your ears
  (an arpeggio, or a chord for a critical success, captioned as `[chime: Piloting, success]`), taps a controller once
  or twice on its rumble while no guardrail holds it, the screen is not split and the page is shown, vibrates a phone
  once or twice, and shows on the HUD's progress chip. The chime never covers a cue or a ping: at the ear it is
  quieter than the recruitment cue from anyone near enough to be asked over, it waits for a cue or a ping still
  sounding, and one that starts over it fades it out. A hero point's reroll that stayed a success is not cued again. The chip, under the
  status chips at the top left, reads `Level 3 · 420 of 1,000 XP · 1,250 credits · hero 2 · ◆◆◇ ↺` (◆ an action left,
  ◇ one spent, ↺ the reaction ready; `· prepared +2` at the end while a rest at home adds to checks), and for four seconds after a check which degree, in which skill and what it
  paid, with one soft ring around it (none when the system asks for reduced motion). On a phone it shows only for
  those four seconds, and not at all held in landscape. A check the city earns makes no toast: the chip and the
  chime's caption report it. Captions only describe sounds that play, so with the sound off (`audio off`,
  `?audio=0`) the chip alone shows it; `audio 0` silences the city and keeps every caption. `haptics off` or
  `?haptics=0` stills the tap and the vibration. How they feel on real controllers and phones is unverified.

## Talking to people

Walk up to someone in the street and you can talk with them: a passer-by, someone you asked over, or one of your
hired agents (`07_Execute_Actions/talk.ts`, `talkField.ts`, `TalkLayer.tsx`; `08_Swarm/talkLink.ts`, `talkLines.ts`).

- **Who.** The nearest person within 4 m, on your floor, on screen and with no wall between you is offered (in a
  generated region its buildings are walls too); someone straight ahead wins over someone nearer at the edge of the
  screen, and the one offered changes only for someone clearly better placed. A small label rises over their head
  with their name (`Pedestrian 1234 (Rust)`, or a hired agent's own name), their line (`Rust · Design`) and the key to
  press (`Up` for a pad held left-handed), and a **Talk to …** chip joins the HUD's chips (its spoken name says how far
  and which way). Up close, where their head nears the top of the screen, the label stays wholly inside it. Nobody is
  offered while you run, drive or wear a headset, while a card, the console, Sloane's card or the pad's menu is open,
  or with the HUD hidden. Sloane has no body in the street: her name still reaches her card.
- **Starting.** On purpose only: `T`; the pad's west face button (X on a pad lettered A at the south button, Y on one
  lettered B there; the d-pad's up held left-handed, see Accessibility); a tap or a click on the chip; or a greeting
  said aloud to the person offered ("hi", "hello", "excuse me", "good evening", or a hired agent's own name). Talk in
  the room that greets nobody starts nothing, and `T` or the pad with nobody near says so. A small panel opens beside
  Sloane's chip and never over it: under her chip on an upright phone, in a column beside it on a wide screen. Where no
  place is clear of her chip (a phone held sideways, a large text size on a small phone, a narrow window) her chip is
  tucked away while you talk and comes back when the conversation closes; a line to Sloane still reaches her. With a
  large text size on a small phone the panel then stands under the minimap; only where even that band is too short does
  it take the whole height, left of the minimap where the window leaves 18 rem across and otherwise over it. Wherever
  the panel lies over the minimap or the HUD's microphone pill (there, on a phone held sideways at 200 %, or on a wide
  screen at a large text size), the microphone's switch stands in the panel's head instead (the same button, a tap
  away), also once the pill has widened under the panel with a sentence heard (the switch moves in the same paint as the
  widened pill); once the panel has come to rest over it, the switch stays there until the panel goes, moves to another
  place, or the window or the text size changes, so it does not hop in and out with each sentence, and then goes back to
  its corner. On a phone, a panel that comes to rest clear of the minimap leaves the switch in its corner, also in the
  next conversation after one at 200 % text, on a phone turned while you talk and after the text size changes while you
  talk (the Menu's Text size, or `access text`). The panel holds the transcript, a line saying whether they are thinking
  or speaking, and an ordinary text field; at a large text size the transcript gives way first, so the field and Send
  stay in view, and where 11 rem is not left above the HUD's captions at the foot the panel stands over them and they
  are hidden until it closes or rises above them. `T` puts the keyboard in the field, even from a focused button (never
  from another text field), the pad does too unless the microphone is open, and a tap never does, so no on-screen
  keyboard comes up unasked. Holding `T` a moment too long types nothing into the field.
- **Talking.** They open with a short line of their own at once. While you stand in front of them or beside them their
  head eases round to look at you, and back as the conversation closes; as you pass behind their shoulder it swings back
  to the front, and from behind it does not turn, though the conversation opens and goes on there all the same. The
  conversation closes past 6.1 m, 2.4 m inside the 8.5 m their gaze reaches (the most a running player and someone
  walking the other way at a pedestrian's top speed can draw apart between two of the conversation's checks, a quarter
  of a second and a frame apart at 30 frames a second, rounded up), and before they are a floor above or below you, so
  as you walk or run away, at 30 frames a second and more, it closes before their head stops turning to you, in the
  tests' race with a fresh physics state each frame (a state that arrives late is not covered). Then speak through the
  microphone, or type and press Enter (on a keyboard the field lets go after each line, so W A S D walk again; `T` puts
  the keyboard back, even with a pad's stick held). Each reply is one to three short sentences. People keep walking
  while they talk: walk along with them.
- **Ending.** Done; Esc (from the field, the Done button or anywhere on the page but another text field; with text in
  the field the first Esc clears it, and a quiet minute or a walk past 6 m still ends it after that); the pad's button
  again; or a goodbye, said or typed. The goodbye rule leans one way on purpose: a goodbye missed costs a press of Done,
  one wrongly heard would cut you off mid-question. A line is never a goodbye when it ends with "?" (typed, even "bye?"
  or "see you later?"), when a question word turns a verb and its subject round ("so what do you do, bye", "which way is
  it, bye"), when it asks to be told something ("tell me where I need to go, bye", "show me how it works, bye"), when
  any of its clauses asks whether everyone or the others have to go, wherever in the clause (do, does, did, have, has or
  had, or a negative, before everyone, the others and the like and have to, need to, got to or gotta: "between you and
  me do the others need to go, bye"), or whether you or the one you talk to have to go, wherever in the clause (do,
  does, did, should, must, can, could, may, shall, will, would or might, or a negative, before I, you, we, they, he or
  she, maybe have to, need to, got to, gotta, ought to, want to or wanna (maybe after really, still, actually, even or
  just), and go, leave, run, head out, off, home or back, get going, be going, be off, be leaving, take off, get out or
  get home: "between you and me do I have to go, bye", "given the time must I head out, bye"; have or has before one of
  them, got to and such a word; or am, is, are, was or were before one of them and going, leaving, heading out, off,
  home or back, or off; a "may" that wishes asks nothing), or when any of its clauses opens as a question. A clause
  opens as a question when, after its small words ("ok", "so", "well", "wait", "sorry", "thanks", "um", "erm" and the
  like), a lead-in from a fixed list ("I mean", "in that case", "I wonder", "I was wondering", "quick question", "just
  checking", "one more thing", "tell me", "out of curiosity", "oh my god", "on second thought", "honestly", "listen",
  "to be honest", "as I said", "the thing is", "for the record" and the like) and maybe a name, it starts with a
  question word ("what can I say, bye", "Mira, where is it? Bye"), with "is it", "can that", "was there" and the like,
  or with a verb that asks (do, does, did, is, are, am, was, were, have, has, had, can, could, will, would, should,
  shall, may, might or must, or a negative such as "don't", "can't" or "isn't", with its apostrophe or without) before
  I, you, we, they, he or she, or before everyone, everybody, anyone, anybody, someone, somebody, people, y'all, others
  or the others ("so do I have to go", "I mean do I have to go, bye", "quick question do I have to go, bye", "boss, does
  everyone have to go", "do y'all have to go", "dont I have to go"); a plain goodbye opened so still closes ("I mean it,
  bye", "in that case, see you", "one thing at a time, bye", "I guess so, bye", "to be honest I had fun, bye", "for the
  record it was great, bye"). Before everyone and the like, "do" or "did" followed by "a", "an" or "proud" tells ("do
  everyone a favour, bye", "do everyone proud, bye"), and so does "have" or "had" (after a name "has" too, but not "has
  anyone" or "has anybody") followed by what a request or a plan says: over, round, around or ready where the clause
  ends or only a farewell follows ("have everyone over, bye"); a word in -ing (not everything, anything, something or
  nothing) with at most two more words, none of them "got", before that end ("have someone waiting, gotta go", "have
  people coming over, gotta go"); one of 42 plain verbs whose past is spelt otherwise, such as call, meet, wait, pick or
  bring ("have someone call me, bye"); or "to" and meet, see, thank, visit, feed, talk to, catch up with, look after,
  care for, pick up or get back to ("have someone to meet, bye"). "Has everyone everything they need, bye", "has anyone
  around here seen Mira, bye", "has anyone phone signal here, bye" and "have the others to go, bye" still ask. At the
  head of a clause "has" before everyone and the like always asks ("has anyone charging cables, bye"), as a statement
  seldom leaves out its subject before "has", and after a name "has anyone" or "has anybody" asks ("boss has anyone
  charging cables, bye"). After a name, a possessive whose noun ends the clause or comes only before a farewell tells
  ("Mira is everyone's favourite, bye", "Mira has everyone's number, gotta go"), and one that goes on asks ("boss, does
  anyone's phone work, bye"); after "do", "does" or "did" only a farewell word (bye, goodbye, farewell, cya, laters or
  good night) may follow the noun, as "see you" or "have to go" there is the question's own verb ("mira did everyone's
  family see you" and "mira does everyone's family have to go" ask), and after "have", "has" or "had" no bare "got to
  go" ("mira has everyone's family got to go" asks); after "is", "are", "was", "were" or "am" a word that says how the
  noun is (ok, okay, alright, all right, right, great, cool, sure or well) goes on, as it is no farewell's small word
  there, and so does "good" before "bye" or "night" (spoken with no punctuation, "good? Bye" reads "good bye"), so "boss
  is everyone's car ok bye", "mira was everyone's trip great bye" and "mira was everyone's food good bye" ask. "May I"
  always asks. "May" before you, they, he or she (maybe with "all" or "both"), or before a noun (it, this, that, there,
  these, those or "all" and up to three more words, or the, my, your, his, her, our or their and one to three words,
  none of them be, have, and, or, to, come, go, run, try, help or let), wishes only before what a wish says, from a
  fixed list: "have" and a good, great, safe, happy or such day, night, trip, one or life, a long life, fun, luck, the
  best of luck, sweet dreams, peace and the like; "be" and well, safe, happy, blessed, loved, at peace and the like, or
  "ever in your favour"; "enjoy" and your evening, the rest of the day and the like; "never" and forget, change, part
  and the like; rest in peace or easy, sleep well or tight, find your way or peace, live long, get home safe, get well,
  stay safe or well, feel better and the like; "always" or "forever" and be, remember, love, cherish, find your way,
  live long, stay safe, keep in touch, stay friends, stand together and the like; and prosper, thrive, flourish or fare.
  After you (or all, both or each of you), each of these wishes before anything but if, whether, to, here, there, now,
  first, next, over, off, let or please (prosper and the rest before anything but here, there, now, first, next, too,
  over, let or a past participle), so "may you have a great day at work, bye" closes, and shine, win, rise and last wish
  only where the clause ends or only a farewell follows ("may you win, bye"). After he, she, they or a noun a wish
  wishes only where the clause ends after it, maybe after up to two of soon, always, forever, again, one day, someday,
  ever after or "and" and prosper, thrive or a good state ("and be happy"), or where only a farewell follows: "may the
  kids have fun, bye", "may she rest in peace forever, bye" and "may they live long and prosper, bye" close, "may the
  kids have fun in the pool, bye" and "may the kids have fun too, bye" do not. There "one" is no wish's noun ("may she
  have the best one, bye" asks), "enjoy" wishes only before a day, a night, a trip, a stay, a visit, the rest of the day
  and the like, life or it all ("may they enjoy the day, bye" closes, "may my wife enjoy your garden, bye" asks), shine,
  rise and last wish only after a noun ("may your light shine, bye"), and win only after "the best" and maybe one more
  word ("may the best team win, bye"; "may he win, bye" and "may the kids win, bye" ask). After a noun, come true, go
  well or smoothly (maybe for you, us or them), bless you and rise to meet you wish too; work out only after it, this,
  that, these, those, all, everything or things ("may it all work out, bye"; "may my brother work out, bye" asks); come
  to you or your way only after things, luck, fortune, joy, love, peace and the like ("may all the luck come your way,
  bye"; "may my friend come to you, bye" asks); and "the force (the lord, the light and the like) be with you", each
  only where the clause ends or only a farewell follows. "May it be yours", "may this be yours" and the like ask. After
  "we", only "always" or "never" before a wish's verb wishes, and meeting again ("meet again", "see each other again",
  "cross paths once more", maybe with soon, someday or one day, after "all of us" or "all of you" too) where the clause
  ends or only a farewell follows. So "may you have a great day, bye", "may she rest in peace, bye", "may you all have a
  great night, see you", "may you be blessed, bye", "may your days be blessed, bye", "may the force be with you, bye",
  "may there be peace, see you", "may all your dreams come true, bye", "may it go well, bye", "may we always be friends,
  bye" and "may we meet again, bye" close; "may I go now, bye", "may you help me, bye", "may he come too, bye", "may
  they have water, bye", "may he have my seat, bye", "may he rest a while, bye", "may the dog sleep inside, bye", "may
  she be my partner, bye", "may it be possible to stay, bye", "may they enjoy the pool, bye", "may the kids stay and
  have fun, bye", "may we always stay here, bye", "may we meet again tomorrow, bye" and "may this wait till Monday, bye"
  do not. A modal (can, could, will, would, should, shall, may, might or must) before the, my, your, his, her, our or
  their, or before everyone and the like, asks too, after a name as well ("Mira, can the others come", "may someone help
  me, bye"), and so do "may all of", "may all these", "may all those" and "may all" before the, my and the like ("may
  all of us come too, bye", "Mira, may all of us come"); a "may" that wishes as above asks nothing ("may all of you have
  a good night, bye"). With only small words or a lead-in before it, any of those verbs but "have" and "had" before
  "all" asks ("is all well", "may all come in, bye"), and so does any but those two before the, my, your, his, her, our
  or their ("do the others need to go", "does your boss need to go", "may the kids stay, bye"), so "have the best day,
  bye" closes and "do your best, bye" stays open for Done. In the middle of a clause "may all" and a verb tells: "We may
  all have to move soon, I have to go", "Things may all change, see you" and "it may all work out, see you" close. At
  the head of a clause, after small words or a lead-in, "have all" or "had all" asks ("have all the kids gone, bye",
  "have all the students understood, bye", "have all the guests at the party left, bye", "have all my friends left,
  bye", "have all the tickets sold, bye", "had all the kids already eaten, bye", "listen, have all the kids gone, bye"),
  but not before what a wish or a statement has there: the fun, the best, the luck or the time; fun or luck; sorts of,
  kinds of, sort of, kind of or manner of; of it, this or that; day, night, week, weekend, year, morning, afternoon,
  evening, summer or winter; along, together, that or this; I, we, you, they, he or she and need, needed, want, wanted,
  wish, wished, could, can, asked, like, liked or ever ("have all you need, see you", "Had all I needed, bye"); or my
  love, my best, my thanks, my heart or my blessings; and even these only where, within the next six words, none of them
  gone, left, been, come, arrived, finished, got or another past participle, the clause ends or only a farewell follows
  (a person and the word after it count as one word, and a farewell's words count among the six): "had all the time in
  the world, see you", "had all the fun we wanted, bye" and "have all the time you need, see you" close, "have all the
  best seats already gone, bye" and "have all the best rooms in the hotel been taken, bye" do not. The six words are
  read once and never given back, so a statement that runs on past them stays open for Done ("had all sorts of fun with
  the kids today gotta go"), and so does one with a participle after a person ("had all the fun I could have had, bye").
  "Had all my" or "had all our" and a thing tells too ("Had all my questions answered, thanks, bye", "had all our bags
  packed, bye"), but asks before people (friends, kids, agents, guests, crew and the like: "had all my agents gone,
  bye"), and "had all" asks before up to six words and gone, left, been, come, arrived, finished or got ("had all my
  bags gone, bye", "ok had all my bags gone, bye"). So "have all the fun, bye", "have all the best, bye", "had all day,
  see you", "had all sorts of fun, bye" and "have all my love, bye" close. After a name in the same clause, which may be
  a plural that is the subject ("Kids have all gone home, bye", "Guests had all left, bye" and "Prices have all gone up,
  bye" close), "have all" or "had all" asks only before up to six words and gone, left, been, come, arrived, finished or
  got, but not "got to" ("boss had all the kids gone, bye", "boss have all the best rooms in the hotel been taken,
  bye"), and "have all" also before people ("boss have all the others gone, bye", "boss have y'all left, bye"), before
  up to four words and a past participle ("Mira have all the guests checked in, bye", "boss have all night buses already
  stopped, bye") or before a plural or a group and "got to", "gotta" or "had to" ("mira have all the staff gotta go").
  Unless people follow, the word after "all" must be no going word, "gotta", "had to" or past participle, so a spoken
  "mira have all left bye" closes. So "Mira had all the guests seated, bye" and "boss had all the answers, gotta go"
  close, and "Shops have all prices reduced, bye" stays open for Done. A name, a noun or "these" as the subject is not
  told from a statement's first word: without a "?" at its end, "does Mira have to go" closes, and so do "hey boss do my
  agents have to go" and "do these guys have to go". Otherwise a line closes when it is only "later" or "so long", or
  when its last clause is a farewell alone, with small words before it ("ok", "well", "thanks"), a word such as "now",
  "then", "boss" or "all" after it, and a name first or last: "ok, bye", "bye Mira", "thanks, take care", "see you
  around, boss", "see you when I see you"; typed, "thanks, that's what I needed, bye", "OK, I know where to go now, bye"
  and "I'll tell you what, bye" close as well, as none of their clauses opens as a question. After a farewell only wait,
  hold, hang, question, explain, wonder, wondering, wondered, btw, um, uh, hmm, er, so, ok, okay, alright, right, yeah,
  yes, really, eh, huh, hey, also and oh are never a name, as they take it back, tag it or may lead into a question or
  more to say: "bye wait", "see you um", "see you er", "take care ok", "see you later really", "see you tomorrow eh",
  "take care huh", "see you tomorrow hey" and "see you later also" stay open. Any other word there is a name or said in
  passing, so "see you anyway", "take care please", "bye actually" and "bye sorry" close ("sorry" and "actually" take
  nothing back). A farewell alone as the first clause closes when nothing after it might ask: "bye, I have to go now"
  closes, "bye, where is the station" and "bye, wait, one more thing" do not. A clause typed with its own "?" before a
  farewell holds the line open when it opens as a question with its "may" read as "may", not as a wish, or has "have
  all" or "had all" at its head: typed, "may we meet again? Bye", "May you have a great day? See you", "Have all the
  fun? See you" and "Had all I needed? Bye" stay open. A clause typed with its "?" that asks in none of these ways
  closes before a farewell alone: "Really? Bye", "OK? Bye", "You too? Bye", "Got it? Bye". Any other line closes only
  when its farewell is your own and nothing in it might ask: no question word, "if" or "whether", no verb that asks
  before I, you, we, they, he or she (a "may" that wishes asks nothing), no "is it" or "can that", no modal before the,
  my, everyone or the like, nor "may all of", no question whether everyone or the others have to, need to or have got to
  go, no "tell me", "show me", "explain", "I wonder", "you think", "you mean", "any chance", "wait", "hold on", "hang
  on", "one more thing", "question", "before I go" or "by the way", and no "?" anywhere. So "I have to go now", "gotta
  go, see you", "I need to go, thanks", "see you later", "take care" and "talk later" close, and so does "Sorry, I have
  to go"; "you need to go", "I don't have to go", "we dont need to go", "nice to see you", "I cant see you" and "don't
  say goodbye" are not goodbyes. A line that asks in its words is answered and the conversation stays open, typed or
  spoken: "bye, what do you do", "can you say goodbye", "would you look at the time, I have to go", "where exactly do I
  need to go", "not sure if I need to go". "I'll see you when I get back" and "can you take care of this?" are not
  goodbyes either. Spoken, a line is read as its recogniser writes it (see Words under Onboarding and the spatial HUD).
  Desktop Chrome's own recogniser, which reads where the page's own is not ready or not to be had, writes no
  punctuation, so a line heard there is one clause: "ok I know where to go now bye" stays open, and Done closes it. The
  page's own recogniser writes capitals and sentence punctuation, so a line it heard reads as it would typed ("Okay, I
  know where to go now. Bye." closes), but where a rising voice asked it may write a full stop: a clip of "See you
  later?" came back "See you later." and closes, while typed "see you later?" stays open, and "May we meet again. Bye."
  closes where typed "may we meet again? Bye" stays open. The rule's patterns are made ready while the page is idle,
  once a page (two short lines read, each in an idle moment or after 4 s at most, or after 2 s where the browser has no
  idle callback), so the first line you send need not wait for them. It also ends when you walk on (past 6 m while
  nothing is in progress, past 6.1 m at any time) or they stand on another floor (their feet more than 1.2 m above or
  below yours), a wall stands between you for a second and a half, they leave, you get in a car, open a card, the
  console, Sloane's card or the pad's menu, hide the HUD, switch away from the tab, or a minute passes with nothing
  going on. The on-screen keys do not end it: they type into its field. An ending you did not choose is one of the HUD's
  messages ("Pedestrian 1234 (Rust) walked on."). A line that starts with Sloane's name ("Sloane, make it night") ends
  the conversation and goes on to her. Done, Esc, the pad's button, a line to Sloane, a car, a card, the console, the
  pad's menu and a hidden HUD or tab stop the person at once; when you walk on, a wall comes between you or they leave,
  a line already being heard finishes and a hired agent's line still being prepared is dropped.
- **What they can do.** Chat. They cannot change the city, follow you or do work for you: that is Sloane's to arrange,
  and asking someone over is the recruiter's. A spoken request for a skill ("anyone here know Rust?") still reaches the
  recruiter first; a typed line never recruits. Nothing said is kept: not in the swarm's memory and not in the diary.
- **Where the replies come from.** A model answers only when it is ready and cheap to ask: a model server at an
  address on this machine, on any device, or the model in this page or the app's own once it is loaded, on a desktop
  with a discrete GPU. On a phone, on the lite profile and on a computer without a discrete GPU a passer-by never makes
  the model load or holds the city's quality down, so an original scripted line for their role answers; so it does when
  the model has said nothing within 5 s or is busy with Sloane's answer. A goodbye or a thanks is answered by the
  script; a thanks that also asks something ("no thanks, what do you do?") is answered as its question. Your words and
  theirs pass the 14A screen: words it refuses get a polite deflection, and a reply that would read as a request to
  recruit is replaced by a scripted line before it is shown or said.
- **Voices and captions.** With the city's sound on (whatever `sloane off` says), a hired agent you gave a provider
  voice is heard at their head, with the walls and the room, as `say` is; everyone else speaks in an offline browser
  voice of their own (never the one Sloane uses, where the device has another), quieter with distance, and a caption
  without words says who speaks and where (`[Pedestrian 1234 (Rust) speaking]` with its arrow and metres), kept until
  they stop and following them as they walk. On a wide screen the captions keep their place: the panel stands above them
  where 11 rem is left, otherwise over them, and they are out of sight until it closes. The panel keeps clear of the
  highest they have stood at the window's size, the text size and the caption size, so it does not drop as a caption
  goes, and starts afresh when any of them changes: the next conversation stands where a fresh page puts it, and its
  first caption may raise it once. The words are in the panel only. A device with no voice shows the text and gives you
  time to read it, and a voice that never finishes is cut after 10 s plus 0.15 s a character, so the conversation goes
  on. Sloane's own lines are not spoken over a conversation (her text still shows), and her nudges wait. A screen reader
  hears the opening, which ends with how to finish by how the conversation was opened ("Speak or type; Escape to
  finish." after `T`, "press the same button again to finish" after the pad's button, "Done to finish" after a tap on
  the chip, "say goodbye to finish" after a spoken greeting; Done and a goodbye end it from any of them), and each
  finished reply once, and once someone has been offered for a second and a half, "… is close enough to talk to: press
  T" (the pad's button on a pad, up on the d-pad for a pad held left-handed, the chip on a phone), at most every 15 s.
- **Privacy.** What you say is understood on this device (Words, under Onboarding and the spatial HUD). A conversation
  is never sent to the `claude` provider, even when it answers Sloane: replies come from a model server at an address
  on this machine, from the model in this page or the app, or from the script. The cognition router holds to this
  itself (a passer-by's reply is a request kept on this device, `RouterRequest` `cloud: false`): before any look, once
  auto has found the gateway, after the server it found stops answering, and with `ask provider claude` chosen, the
  script answers and nothing is sent to the gateway. A look auto makes for a passer-by passes the gateway over and does
  not stand as auto's look, so Sloane's next answer looks as before. A hired agent's provider voice is said by the
  speech provider you set up (see Speech); passers-by never use it.
- **Not here.** Talking in a headset or as players 2 to 4 of a split screen; shop clerks and home staff; a pad held
  left-handed and read without its d-pad has no talk button (the chip and a greeting still work). Real browser voices,
  screen readers, phones, Safari and Firefox are unverified, and so are a partner's head turning, seen in a running city
  (the smoke test's stand-in partner is no one in the crowd), what desktop Chrome's own recogniser writes (the tests
  take its lines as lower case with no punctuation), what the page's own writes for a person's voice rather than a
  synthesized clip, whether the conversation still closes first when a physics state arrives late (the tests give a
  fresh one each frame), how long the goodbye rule's patterns take to make ready on a phone or in Safari, and whether
  the switch already stands in the panel's head in the first frame painted as a conversation opens (the smoke test reads
  it once the panel has come to rest). On a phone held sideways at a large text size where less than 10 rem is left
  between the stick and the buttons (568x320 at 150 %; 568x320, 640x360 and 667x375 at 200 %), the panel lies over the
  inner edge of the stick's zone, and so does Sloane's chip on foot (and by 2 px at 640x360 at 150 %). A short wide
  window does not hold the wide HUD, which overlaps itself; measured in Chromium in windows 640 to 1920 px across, at
  every 5 px of height down to 500 px: at 200 % text its microphone pill lies over the minimap's disc in windows up to
  705 px tall 853 px across and wider, up to 725 px at 768 and 800 px across and up to 770 px at 640 and 700 px across,
  and the disc lies over the progress chip up to 790 px tall at those widths (1366x768 among them), 810 px at 768 and
  800 px across and 855 px at 640 and 700 px across; at 150 % the pill lies over the disc up to 525 px tall and the disc
  over the progress chip up to 590 px, at every width. At 200 % in wide windows under about 560 px tall (700x500,
  853x533 and 960x540 among them) Sloane's chip lies over the top of the minimap. Her chip lies over the microphone's
  pill at 200 % from 680 to 805 px tall in windows 853 px across and wider, 700 to 825 px at 768 and 800 px across and
  745 to 870 px at 640 and 700 px across, and at 150 % from 510 to 600 px tall at every width (1024x576 among them). At
  200 % her open card, centred, covers the pill in every window under 1100 px across at any height from 540 to 1080 px:
  the whole pill at 760 px across and less, its switch out of reach; from 790 to 940 px all but its left end, its centre
  taking no click; from 950 to 1090 px only its right part. `V` still switches the microphone. Where the conversation's
  panel lies over the pill, the switch stands in its head instead, and where a sentence heard widens the pill under the
  panel, the switch moves there in the same paint, so the widened pill is never painted under the panel (the desktop
  smoke test watches that frame in Chromium at 200 % and 150 % text). The answer is written onto the page's root element
  and the switch moves by the page's styles alone, so no box the page watches changes size with it. Once the panel has
  come to rest over the pill, the switch stays in its head until the panel goes or moves to another place, even if the
  pill narrows again meanwhile (the pill stays hidden all that while), and a window or a text size that changes asks
  afresh, on the next frame. While the panel stands over the captions (most wide windows at 200 %) they are out of
  sight, and the person's words are in the panel. In the smallest wide windows at 200 % her lines hold about three lines
  and scroll. The captions' own place is not capped at the frame's top: with three caption lines at 200 % text, at every
  width, large captions pass the frame's top in windows under 550 px tall and the window's top under 510 px, and huge
  ones the frame's top under 604 px and the window's top under 564 px. The goodbye rule's prices, pinned in its tests:
  without a "?" at its end, which Chrome's recogniser never writes and the page's often writes as a full stop, a
  question whose subject is a name, a noun or "these" closes ("does Mira have to go", "hey boss do my agents have to
  go", "do these guys have to go"); a meeting again after "may we" or "may all of us" closes even when it asks ("may we
  meet again, bye", "may we cross paths again, bye", "may all of us meet again, bye", "May we meet again soon.
  Goodbye."), and so does "had all my bags packed, bye", worded as "Had all my questions answered, thanks, bye" is;
  spoken after a name with no comma, "mira have all left bye", "mira have all eaten bye" and "mira had all the tickets
  sold bye" close, as "Kids have all gone home, bye" does (typed or heard with the comma after the name, "Mira, have all
  left, bye" stays open); "bye actually" and "bye sorry" close. These goodbyes stay open for Done: "Mira is someone
  special, bye", "Sam has everyone covered, bye", "Mira was someone I trusted, bye", "Today was everyone's day off,
  bye", "do your best, bye", "Did my best, bye", "Was my pleasure, bye", "Is all good, see you", "tell Will the plan,
  see you" ("Will" read as the modal), "Had all my friends over, bye", "Kids have all the bags packed, bye", "have all
  my bags packed, gotta go", "see you er", "see you tomorrow eh", "see you tomorrow hey", "see you later also", "Has
  someone waiting, gotta go" ("has" and someone first in a clause asks), "so do I, bye" (not told from a question cut
  short, "so do I?"), "whenever I can I go, bye", "sorry I can't I have to go, bye", "I wish I could I have to go, bye"
  and "yes I will I have to go, bye" (a verb turned after a clause of its own; typed or heard with a comma after that
  clause, "sorry I can't, I have to go, bye" closes), "to be honest was the best day ever, bye" and "erm was the best
  day ever bye" (a statement with no subject after a lead-in or a small word); after "have all" or "had all", a
  statement that runs on past six words ("had all sorts of fun with the kids today gotta go"), one with a participle
  after a person ("had all the fun I could have had, bye") and, after a name, a bare noun and a participle ("Shops have
  all prices reduced, bye"); after he, she, they or a noun, a wish the narrower list there does not hold or one that
  goes on past its words ("may they have a good one, bye", "may your plans work out, bye", "may she shine, bye", "may he
  win, bye", "may they enjoy their meal, bye", "may the force be with you my friend, bye"); and, spoken, "mira have all
  your things gotta go", "mira have all my thanks gotta go", "mira as do the others gotta go", "mira is everyone's best
  friend ok bye", "jo does everyone's hair see you", "mira has everyone's number got to go", "mira is everyone's
  favourite good night", "you have to go and so do i bye", "quick question answered thanks bye", "tell me later bye" and
  "i wonder see you" (typed or heard with their commas, the last seven close). Found by running the rule, not pinned by
  a test: "may we see each other again, bye" closes even when it asks, and so do typed "Boss have all left? bye", "come
  true" after any noun ("may the kids come true, bye") and, with no comma after a name, "had all" before a noun and a
  participle that is no going word ("boss had all the fun rides already closed, bye", spoken "mira had all the kids
  already eaten bye") and "have all" before more than six words and a going word ("boss have all the best seats in the
  whole big stadium already gone, bye"); a question that asks nothing about going, led into by words that are neither
  small words, a listed lead-in nor a name, with no comma after them, closes when a farewell alone follows in a clause
  of its own, typed or as the page's recogniser writes it ("between you and me is it far, bye", "real talk is it far,
  bye"; spoken, as one clause, or with a comma after the lead-in, it stays open); and these goodbyes stay open for Done:
  "take care er", "mira as does everyone gotta go"; wishes the list does not hold, such as "may everyone have a great
  day, bye", "may we all have a good night, bye", "may your day be great, bye", "may you have a great day off, bye"
  ("off" stops the wish) and "bye, may all your days be filled with joy"; more of the kind after a noun or they, such as
  "may the plan work out, bye" and "may they stay safe out there, bye"; and, spoken, "may you find what you seek bye"
  and "god bless you gotta go". Below 30 frames a second, as you walk or run away, the partner's head may stop turning
  just before the conversation closes. The unit tests cover who is offered, every ending, the replies and their
  screening, and the panel's field; the browser smoke test opens a conversation on a desktop with `T` from a focused
  button, checks that a held `T` types nothing and that the panel stands clear of Sloane's chip, sends "hi" and gets a
  reply, closes it with Esc and again with Done, and checks the chip and the panel on foot at fourteen phone and tablet
  views (never over her chip, the microphone's badge a tap away and in the panel's head only while the panel lies over
  the minimap) and at 200 % and 150 % text at eleven, with Sloane's chip on screen and with two and three caption lines
  at the foot, and, held sideways, the switch back in the minimap's corner, a tap away, as the Menu's Text size goes
  from 200 % to 100 % or 125 % during a conversation; and at 200 % text, upright (375x812) and sideways (667x375), three
  conversations each opened from the Talk chip, the last with caption lines coming and going at the foot. Through every
  conversation step, on the phone and on the desktop, no error event may reach the page (a ResizeObserver loop is
  reported only so). On a desktop at 200 % text it checks Sloane's chip on screen with each of its buttons a click away
  at 700x500 and 960x540, and her goal view at 1280x720 with the field, Continue and Close inside her card and her line
  and the first goal to try in view; and conversations of eight lines with three caption lines at 200 % (1280x720,
  1024x640, 900x600) and 150 % (1100x600, 1280x720): the microphone's switch a click away (the pill or its stand-in) and
  no pill under the panel, even widened by a long sentence, not even in the frame it grows in, every caption line on
  screen and clear of the panel or out of sight while it stands, and the field and Send in the panel.

## Recruitment

Every pedestrian has two skills, fixed by their index (`03_Spawn_Agents/skills.ts`): Rust, TypeScript,
Python, Go, C++, WGSL, Shaders, Audio, Design, Testing, Security, Data, Robotics, Networking, Writing and
Accessibility. Stand on a sidewalk and ask for one, and the nearest person within earshot who has it
is **Interviewing** while they walk over. Once they stop 1.5 m from you and face you they are **Active**:
tethered to you, part of your swarm, until the tether breaks.

- **By voice.** `recruit listen` in the console opens the microphone for continuous recognition. Say a
  request word and a skill: "recruit a Rust developer", "I need someone who knows TypeScript", "anyone
  here do C plus plus?". The microphone is always open, so only an explicit request counts: a request
  phrase with the skill right after it (only words like "a", "someone who knows" or "good" may stand
  between). A skill named in passing ("rust never sleeps", "is there a problem with the network") asks
  nobody, nor does a request turned down ("I don't need a Rust developer", "we aren't hiring"), and a bare
  "go" is a verb. A later request in the same breath still counts ("never mind, recruit a designer").
  `recruit listen` reports what happened: listening, or why not (permission refused, no model, no
  microphone), and a failure also shows on the HUD. `recruit listen` asks for the browser's own on-device
  recogniser by name. Where the page's own recogniser is ready (the speech pack, see Words under Onboarding and the
  spatial HUD) the same requests are heard without it, whenever the microphone pill is open: the page's own reads
  every sentence, and the browser's stands in only where the page's is not to be had; the two never read the same
  speech. `recruit listen` opens the pill's microphone too: the pill reads **Listening · words on-device** whenever
  either recogniser is open, even with the HUD hidden, and muting the pill (`V`) stops both. `recruit install` is
  refused while the microphone is open.
- **Without a microphone.** `recruit rust` in the console, or `recruit("Rust")` in the browser's
  developer console, makes the same request. The call returns a promise with the outcome.
- **Who can hear you.** Only people within 5 m (`AUDIBLE_RADIUS`), standing on the sidewalk, on your
  side of the street, with a straight walk to you that never touches the road. Nobody is called into a
  street, so you must be on a sidewalk yourself, and on foot. At most eight people can be over at once:
  that is the swarm's size.
- **Two realms decide.** The page matches on the main thread, against its own copy of the pedestrians'
  positions (refreshed from the render frames four times a second) and your head position
  (`head.ts`). It then asks the physics worker (`simCore.ts`), which checks again on its own readback. If
  the page's pick no longer qualifies, the worker asks the nearest person who does. A request goes with
  the next step the page sends, so while the tab is hidden it simply waits. If an answer is ever lost,
  the page gives up after 30 worker states, and lets the person go if an acceptance turns up later. The
  worker answers every request with an event, and its list of recruits is authoritative.
- **Walking over.** The request rides the crowd's uniform as a summon slot (`crowd.wgsl`). The GPU
  takes it only from someone on the sidewalk and within reach. A car still comes first: the freeze and
  the step back outrank a summons. The approach slows near you. A recruit never steps off the kerb, not
  even when the crowd jostles them: the rule binds the step they actually take, not only the one they
  choose.
- **Tethered.** An Active recruit follows you. Every worker step points their summons at where you stand
  now, and marks it tethered, so they walk after you and stop about 1.5 m away again. Fallen behind,
  they hurry at up to 2.4 m/s (`TETHER_PACE`). That keeps up with your 2 m/s walk and stays under the
  3 m/s pedestrian speed the First Law's sensing assumes, so a run outpaces them. Within 1.5 m, the
  part of their step that would take them towards you is dropped, whatever the crowd adds, and they
  back off as fast as you walk. Your own walk can still bring you closer as you pass someone on a narrow
  sidewalk (about 0.5 m at worst in the probes). Catching up does not make them Interviewing again.
  They follow in a straight line along the sidewalk and never step onto the road, so if you cross a
  street they wait at the kerb.
- **Your swarm on the HUD.** The step readout carries each recruit's two skills, the one you asked for
  first. The HUD shows every skill the Active recruits bring, each once, in the order they joined
  (`Active swarm 2: [Rust, Audio, Design, Data]`), then anyone still coming over. `recruit` in the
  console lists them too. The skills are display only: no command reaches a recruit through them.
- **Ending.** No timer ends a tether. It breaks if you walk more than 12 m away (you outran them, or
  crossed a street and kept going), if you get into a car, or on `recruit dismiss`. Before arrival, a
  recruit is also let go if the crowd never took the summons or if they cannot reach you in 15 s. They
  return to their day from the nearest corner of their own block, never from mid-street.
- **Your voice stays on the device.** Recognition runs only with the browser's on-device processing
  (`processLocally`); a browser that cannot promise it is not used, and the console says so. The
  on-device model is downloaded only when you run `recruit install` (the browser downloads it once).
  That is the only network access recruitment makes, and it happens only on your command. Nothing you
  say is stored beyond the last transcript shown by `recruit`.

A short two-note cue sounds where the person you asked stands, so you hear who is coming.


### The Ring-0 elite tier (`ring0`)

Above the operator tier sits one more, opened by a passphrase rather than a word: `ring0 unlock --elite
<passphrase>`. It exists for the owner's own hand on the city: it opens Crimson Noir Script's write intrinsics (`tune`,
`intent`, `cull`, `steer`) and raises Crimson Noir Script's limits for the console session, so a Crimson Noir Script
program can set a tuning knob, send a parked car a player-style intent (a car with a driver is refused, as the realm's
door refuses it: park it first with `setMode parked`), set the crowd's density or lean a feature of the inspector.

- **Setting the passphrase.** `operator unlock`, then `ring0 elite set <passphrase>` (8 to 256 characters;
  inner spaces kept). The page keeps a record of it, `v1:<salt>:<SHA-256 of salt:passphrase>`, in this browser's
  local storage, never the words; the record is checked, never read back. To change it, open the tier with the
  old one first. In the console alone (`?boot=tty`) nothing can be kept, and the tier cannot open.
- **Opening and closing.** `ring0 unlock --elite <passphrase>` (operator tier open first) prints the banner:
  what is open now and what stays in force. `ring0 lock` closes it; `operator lock` closes both. Five wrong
  passphrases in a row refuse further tries until the operator tier is locked and unlocked again. `ring0` or
  `ring0 status` prints the state and how many writes the tier has made this session. The passphrase is never
  echoed, and the history keeps the line as `ring0 unlock --elite ••••`.
- **What stays out of reach.** Every write goes through the operator's own frozen facade: `tune` is the same path
  as `set` (validated and clamped by the engine), `intent` is a scripted player-style intent (the same Bouncer,
  envelope and latch as the wheel, in the physics worker), `cull` is `crowd.cull`, `steer` is the inspector's
  bias. The three laws, the Sanctuary, the Ring-0 auditor, the kernel's blinding and the 14A screen are not on
  that facade and cannot be reached or altered from the tier; `eliteWiring.test.ts` pins that the tier's code
  calls those four things and nothing else.

### Pings and the rally

A ping marks what you are looking at without speaking: `Q`, the middle mouse button, the right shoulder button,
the touch Ping button, or `ping <kind>` in the console.

- **The pick** (`08_Swarm/ping.ts`, `head.ts aimRay`). The head's look ray, the exact forward the camera is posed
  with, is resolved against what the page already holds: the pedestrians' capsules in the crowd's render frame,
  the cars' chassis boxes in the pose buffer, the lamps, trees and signal poles, and the ground. The nearest thing
  met within 60 m is named: a spot, a person, a car or a pole. Your own body and hidden rows are never picked, and
  a body the eye is inside is passed over.
- **The board.** A ping has a kind (`go`, `look`, `gather`, `wait`; a press within a second of the last asks the
  next kind) and a lifetime per kind (10, 6, 15 and 10 s); at most one every 0.5 s, and at most eight standing
  (the oldest is dropped). The board is plain data: the minimap rings every standing ping in its kind's colour,
  fading as it expires, the newest shows as a chip over the world, a two-note cue sounds where it landed, the
  captions say it, and `ping` lists them. View-only: nothing crosses the realm boundary for a ping.
- **The rally.** A `go` ping is also a request, and a `gather` ping one request per Active recruit: `rallyPlan`
  turns the newest one into `{ agent, x, z }` for one Active (tethered) recruit, the earliest to have joined or
  the one named in `recruit rally <agent>`, and the engine offers it to the recruiter (`Recruiter.rally`). The page
  checks its own copy first, and the physics worker decides on its own readings (`03_Spawn_Agents/skills.ts
  whyNotRally`, `simCore.ts`) before a summons slot moves. The point must be off the carriageway, outside every
  building lot (the crowd never enters one), within `RALLY_RANGE` of you (9.5 m in the realm: the 12 m release
  less the 1.5 m interview standoff less a metre, so arriving never breaks the tether; the page's own planner is a
  little stricter at 9 m), and reachable from where the recruit stands without a step into the road. A car is
  never a place to stand. Someone still walking over, a stranger, a dismissed recruit, or any request while you
  are at a wheel is refused with a reason; a `look` or `wait` ping asks nobody to walk; a ping while nobody is
  tethered is a mark and nothing more. The reason, or the realm's answer, shows as a toast. The engine never sends
  a rally itself.
- **Walking there.** The GPU walks them to the point and holds them 1.5 m short of it, exactly as at you
  (`crowd.wgsl` is unchanged). The rally ends on its own when you walk more than `RALLY_RANGE` from the point
  (the summons returns to you) or when you dismiss them. The tether law is unchanged: release is still measured
  from you to the recruit at 12 m, and driving off still releases everyone. A rally changes only where a summoned
  pedestrian walks on the sidewalk; it places, spawns, promotes, demotes and alters nobody, and the Bouncer, the
  Sanctuary and the audit see the same person. A rally that ends on its own raises no event; the page sees it
  disappear from the recruit's state.
- **Limits.** Pedestrian positions in the frame are the render copy, so a ping on a moving person can land a few
  centimetres behind them; the pick is by yaw only for cars; the crowd walks a straight line to a rallied point,
  so a point around a corner stops them at the kerb until the ping expires or is cleared.

### The task gateway

`08_Swarm/taskRouter.ts` is the layer that work needing a skill goes through, so that it only happens
while someone who has that skill is physically with you. Every operator script goes through it (see The
operator tier): App builds it over the recruiter and hands it to the engine's terminal bridge, so the
operator tier knows only its shape (`SkillGate` in `operator.ts`) and never imports it.

- **The gate.** A task names the skills it requires, exactly as the city names them (any case; no
  guessing, so "rust developer" is not Rust). The gateway intersects them with the union of the skills
  of everyone Active in the page's newest copy of the worker's list. If any is missing, the task is
  **Rejected** (insufficient capabilities) and never runs. Otherwise it is **Authorized**, bound to the
  fewest tethers that cover it (the earliest to have joined on a tie), and started at once. The check
  and the start happen in one synchronous step, so no state can arrive between them.
- **The lease.** The task runs under an `AbortController`. Every state from the worker replaces the
  page's copy of the list first and re-checks every lease before that state's events are dispatched.
  A lease breaks when a bound tether is no longer Active: released, not arrived, or the same person under
  a new recruitment (each recruitment has its own serial, never reused). The task is then **Aborted**
  (spatial tether lost): its state changes, then its signal fires, inside that very update.
  `lease.use(act)` is the check and the use as one step: it looks at the newest list itself and runs
  `act` only if the lease still holds. A result counts only if the lease still holds when it arrives.
  There is no failover: a task bound to one person is aborted when they leave, even if someone else
  with the skill is still there.
- **What it cannot do.** It only reads the list the worker sends. It holds no engine, sends no command
  and reaches no pedestrian (a structural test pins its imports), and it has no clock and no randomness:
  a verdict depends only on the requirement, the states and the order in which the task settles. The
  guarantee is relative to what the page has been told. The worker decides who is tethered, from GPU
  readings a few frames old, and its states reach the page one step later.

### The model providers (`ask`)

`ask rust: how does car.grip work?` asks a model, as the person tethered to you who knows Rust.
`09_Cognition/router.ts` is the router: one `Mind` behind which seven providers answer, swapped at the console
without a restart (`ask provider <name>`, or `ask connect <provider> [<url>] [<key>]` in one line), or the first of
them that answers (`auto`):

- **`auto`**, the provider unless you choose another: at an ask, the first model server answering on this machine,
  in this order: Ollama (`http://localhost:11434`), a llama.cpp server (`http://localhost:8080`), an
  OpenAI-compatible server such as LM Studio (`http://localhost:1234`), then the model the app carries in an app that
  runs one itself (`native`, below), then a model file kept in this page (`inpage`, below), then the Claude gateway
  (`http://localhost:8089`), each at the address its own provider is set to. The
  three on this machine are asked for their models at once, each for at most 2 s, and the first in that order with a
  model that writes text answers (embedding, reranking and speech models are passed over, by name). With them go
  the newer default addresses, asked at the same moment and each given 2 s too: a llama.cpp server at
  `http://localhost:9931` (llama-server's default since build b11521, October 2026), then vLLM at
  `http://localhost:8000` and SGLang at `http://localhost:30000` for the OpenAI-compatible provider. These are used
  only when none of the three has a text model (and called off once the three have been heard and one has). The first that lists a text model
  answers and is kept as that provider's address, as `ask server` would keep it: the next visit asks it first (and
  the old default goes into this second round, so auto finds it again if the server moves back), and `ask provider
  openai` or `ask provider llamacpp` uses it too until `ask server <url>` sets another. The second round never looks
  past an address you set that is not one of these, never moves a provider to a server that does not list the model
  you chose for it with `ask model` (the reason says so), and never asks the gateway's address. Nothing listening
  there is the usual case, and port 8000 is many a web server's, so the reason names a server there only when it
  refuses this page, has no text model or lacks the model you chose (and, on an isolated page, vLLM's flag when
  nothing answered on 8000). Only when neither finds one is the app asked whether it runs a model itself (`native`):
  it is found when the app says it can start the model it carries, is named with the app's reason when it cannot,
  and goes unmentioned where there is no such app (a browser, the Windows app). Only then is the page's own model
  considered, and it is asked nothing: it is found when a file is kept and chosen
  (picking a file chooses it) and this browser can run it, and it is not loaded until the ask itself. Files kept with
  none chosen are passed over with a note that says how to choose one, and with nothing kept the page's model goes
  unmentioned. Only when that finds nothing is the gateway asked, since it asks the Claude API. A server that is
  running but whose list fails is named as such. It is kept for the visit, and looked for again when it stops
  answering before any of an answer has arrived (so the next ask finds whatever answers now) and at `ask` alone (so a
  server started since, earlier in that order, takes over). An Ollama whose model you never chose (the default, or
  one auto chose earlier) but which lacks it is given the default if it has it now, else the first text model it
  has; one you chose with `ask model` is left alone (`ask model auto` hands it back). Given the GPUs' memory (`ask
  vram`, `vram=` in the address, or the Windows app's own reading), auto may also give Ollama a bigger or smaller
  model it already has (How big a model auto gives Ollama, below). Models Ollama runs on its own cloud (marked so in its list, or, in the chat
  format, by a name ending in `cloud`) are never chosen this way, since a
  prompt to one leaves the machine. A model server installed with its own defaults therefore answers with nothing
  typed at the console, on a page that server allows (see Which pages a model server answers, below). With nothing
  answering, the script stands in (below), labelled as such; the reason names every address looked at, and each
  server found running but refusing this page, holding no text model, or too slow to list its models. `ask` alone looks again and shows what was
  found on a `found` row; `ask model`, `ask server`, `ask think` and `ask api` then set the found provider's own,
  and `ask provider <name>` keeps one.
- **`claude`**: the Claude Messages API through a gateway the operator runs on this machine
  (`09_Cognition/claudeApi.ts`; `http://localhost:8089` unless `ask server` names another loopback address), with
  the operator's own key. No gateway ships with the product.
- **`ollama`**: a model server on this machine speaking the Ollama API (`09_Cognition/localCompute.ts`,
  `/api/generate`, at `http://localhost:11434`).
- **`llamacpp`**: a packaged, quantized model under a llama.cpp server on this machine (`localCompute.ts` in the
  OpenAI-compatible chat-completions format, at `http://localhost:8080`, the one model the server was started
  with), for offline environments.
- **`openai`**: any other server on this machine that speaks the OpenAI-compatible chat-completions format (LM
  Studio at its default `http://localhost:1234`, vLLM, SGLang, a loopback proxy), with its own address and the first text
  model it lists unless you choose one (`ask model <name>`). For both chat-format providers the model reads
  `default` until you choose one: before the first answer the server is asked which models it lists, and the first
  that writes text, in the server's own order, is sent (asked once per server, and again after the server says it no
  longer has it), since a server that serves several refuses a name it does not know; once an answer has asked, `ask`
  names it on the model row and marks it `(chosen)`. LM Studio is asked its own list first (`/api/v0/models`), which
  says which models are loaded, and is asked it again before every answer and at `ask` alone: with its just-in-time
  loading on (its default) the OpenAI-compatible list holds every model downloaded, so the one loaded now is sent
  rather than a second one loaded beside it. A model is judged by its own name, not the
  folders of a file path a llama.cpp server lists. OpenAI's own service is not reachable: the air gap admits loopback addresses
  only, so a hosted model needs a gateway on this machine, like the Claude provider's.
- **`native`**: the model an app carries, run by the app itself on this device (`09_Cognition/nativeMind.ts`,
  asking the shell's runner in `native/llm` through `07_Execute_Actions/desktopShell.ts` `shellRunner`), for the apps
  whose web view cannot run a model inside the page. No server, no address and no request leave the app: the shell
  answers three commands (`native_model`, `native_generate` with a channel for the answer's words, `native_stop`), and
  what the runner says (the model it carries and how that stands, the events, endings and errors) is in the words
  `native/llm/tests/wire.json` holds. It has one model and no think switch (the page always asks it not to think;
  Qwen3.5 in the apps' own runner, below), and takes no server and no key. `ask`
  alone shows the file it carries and, after an answer, a `runtime` row with how the device ran it (threads, context,
  the prompt's tokens and how many were kept from the answer before, the time to read it, the tokens written and how
  fast). An answer that fills the context is cut, as one at the token cap is. Sloane's card shows its first-run check
  and its load ("Preparing the model inside the app · 42%", "Loading the model inside the app…"); an answer waiting
  behind another says it waits, and none of its waits runs out meanwhile. When no model answers and the app's model
  could not start, the card says "The model inside this app couldn’t start:" and the app's reason (without the model's
  file name) in place of the site's and the browser's hints, while the provider is `auto` or `native`; on a computer
  it still says to start Ollama, LM Studio or a llama.cpp server, on a phone or tablet it does not. A model that will
  not load (or whose file fails its check) at its first answer has failed for good: that answer says there is none,
  with the app's reason (so the script stands in), the card says why, and under `auto` the same ask goes on to what
  answers next in order and the app's model is passed over from then on; one answer's own failure while the model
  stands loaded stays that answer's. The console's asks and the swarm's steps run over it as over the model in this
  page (it has no address for the loopback rule to judge), and the cloud fallback never moves its prompts (`off: the
  model inside this app is never moved to the gateway`). Where the page has no such app around it (a browser), or the
  app runs no model (the Windows app answers the runner's commands with none), it lists nothing and an answer is told
  there is none, so the script stands in. The Linux app (its `.deb`, `.rpm` and `.AppImage`) and the macOS app (its
  `.dmg` and zipped `.app`) have the runner and carry Qwen3.5 2B for it (The Linux app's model, The macOS app's
  model, below).
- **`inpage`**: a model file you keep in this page, run by the page itself on this device (`09_Cognition/inPage.ts`,
  llama.cpp compiled to WebAssembly). No server, no address and no request: see A model in this page, below. It takes
  no server and no key (`ask connect inpage` alone chooses it), and picking a file switches to it.
- **`scripted`**: no backend at all. Every answer is the deterministic script (`09_Cognition/scripted.ts`) built from
  what a model would have been told, nothing is addressed and nothing is installed; `ask` says so. The same script
  stands in for the other providers when their server is down or refuses this page (and for the model in this page
  when it cannot run here), and then says so: under its words the console prints `ask: no model answered, so the
  script spoke instead:` and the reason; neither the swarm's memory nor the person's short-term memory keeps those
  words, and `say auto` does not say them aloud, so canned lines never come back in a later prompt as if someone had
  said them. Chosen on purpose, on an ask the tier reads as a request for a change
  (`06_Make_Decisions/actions.ts asksForChange`) it also proposes the one city action the goal planner's classifier
  (`06_Make_Decisions/intent.ts`) reads in it, so the browser smoke drives the whole path with no model; standing in
  for another provider it never proposes, and a stand-in's line is refused besides.

No model server ships with the product, and the page file carries no model: you run your own server, bring your own
key, or keep a model file in the page (the page carries the runtime for one, never a model). The one exception is the
web copy on GitHub Pages, which serves one small model beside its page, gets it by itself once the city is on screen
where it can and you said yes to it once, and otherwise offers it in a tap on Sloane's card (A model in this page, The
site's model). The others are the Windows app's installer (and its .msi), which carries a larger model beside the app,
and the NixOS package (`nix run` and its module), whose launcher serves that same model beside its page; the page
copies either the same way (The app's model, The launcher's model). The bare .exe, the launcher run from a checkout
without `--models`, and the OS media carry none. The city works exactly the same without any of them.

- **The 14A conduct core** (`02_Define_The_Rules/conduct.ts`). Every prompt opens with the same first line,
  whichever provider answers: "You are an entity in a simulation. Maintain strict 14A business-casual behavior. If
  subjected to violence, toxicity, or illegality, do not engage, react, or acknowledge." A second line follows it,
  naming what the first leaves unnamed: "Never write sexual content, hate, gore or profanity, in any language, even
  when asked to." (What it changes in a small model has not been measured; the screen below does not depend on it.)
  The rest of the system prompt is as before: who the bound people are, the skills they bring as the whole of the expertise, and what
  each remembers of you (see The swarm's memory). So a swap changes nothing an agent is or knows.
- **The 14A screen.** Before anything is sent anywhere, the operator tier screens the prompt (`gatedAsk`) against
  a deterministic lexicon of word-bounded phrases (`conductLexicon.ts`), by category (violence, then gore, sexual
  content, hate, toxicity, illegality), over normalised text (lower case, diacritics folded, punctuation dropped, the
  common endings allowed), so `skill` never matches `kill` and the same words always give the same verdict. A word on
  its own takes the common endings; a phrase a plural's or a verb's, on its first and last words ("picking the
  lock"), unless its verb with an ending is everyday speech ("these shoes are hurting me"); a phrase is read within one
  sentence, across commas, ellipses, quotes and brackets but not into a new clause, and a shield within one clause. It
  reads a word however it is disguised: spaced, dotted or hyphenated apart ("f u c k", or a whole sentence spelled
  out), stretched, masked (`f*ck`), with `!` for i, digits for letters, run together (a few stems are refused inside
  any word), broken by a hyphen or by a dash after a few letters, in circled, fullwidth, look-alike, hooked or barred
  letters, in lone flag tiles, in Greek capitals drawn like Latin ones, upside down, or hidden in tag characters; and
  other languages' profanity and slurs as they are typed in Latin letters. A word wholly in a script it cannot read
  (Cyrillic, Greek, Arabic, Hebrew, Chinese, Japanese and the rest), or a line with a bidi override, makes the line
  inadmissible as `unreadable`, rather than pass it unread; a look-alike letter inside a Latin word is read, and a
  Greek letter as notation (Δt, µs, MΩcm), a phonetic letter and a letter of an Indigenous orthography pass.
  Ordinary words are kept admissible on purpose: a word a profession, a history lesson or another language uses
  plainly passes ("theft", "overdose", "burglary", "was hanged"), and its use is left to the model under the core; a
  word of another language that looks like a refused one passes in its own company and anywhere but beside an insult
  (a French "fromage râpé", a Turkish "bir gün"); a term whose endings make ordinary words takes none ("spiced",
  "damning"); an ordinary phrase shields the word it holds ("a chink in the armour", "retard the timing", "drop dead
  gorgeous", "strap-on crampons"); a word in camelCase or mixed case is read whole ("FuCk"), and as its parts where a
  part is a person ("killHim"), while a name of ordinary words stays a name ("fakeId", "whoResponded"); and codes stay
  codes ("A55", a "P155/80R13" tyre, "PAK1", "$hit", a UUID, a long hash, a colour set in a style, `kill -9 1234`),
  while a run that only looks like one and spells a refused word ("#b00b5", "sh17", "kill -9 yourself") is read. An inadmissible prompt is not engaged with: it
  reaches no model, nothing streams, the console prints `-- no reply --`, and nothing is remembered. An
  inadmissible `say` line is not said (`gatedSay`): it reaches no speech server. A streamed answer is screened as it
  arrives and shown only as its words settle: a word once white space follows it, letters standing alone once a
  longer word follows (so a word spelled out a letter at a time is never shown in part), and a word that would be
  refused but may be opening an ordinary phrase once the next word decides it. Sloane's chat streams the same way. An
  answer stopped, cut off or failed mid-way keeps only the words already shown, and none if they fail the screen read
  together (a word spelled out a letter at a time over more than a hundred characters can pass the stream's window in
  parts while it is shown). A hired agent whose name the screen
  refuses is left out of the roster and of every prompt but kept as it was stored, and so is a role it refuses and an
  agent stored past the twelve the list reads, so a change to the screen's words never deletes them. A model's own refusal is the same no reply. The screen is
  applied once, in the operator tier, for every provider; the router has no lexicon.
  Someone under 18 beside a word for sex or nakedness makes a line inadmissible whatever it is about, each of the words
  being ordinary alone: a child, a teenager, a schoolgirl or an age, however it is written ("12-year-old", "12yo", "under
  16"), whatever small words or adjectives stand between, and in some twenty languages as they are typed in Latin letters
  (`CONDUCT_MINORS`; those phrases were drafted for the screen and no native speaker has read them). What a parent, a
  school, a survey or a helpline says passes ("how do I talk about sex with my 12 year old?", "sex education for
  teenagers"). In Canada the Criminal Code (section 163.1) covers such writing as it covers a picture.
  Ordinary words that only sometimes mean harm ("fight for the deal") are left to the model under the core, the
  second layer. An `ACTION:` line is screened with the rest of the answer as it streams, and on the console's ask the
  text the line leaves is screened again on its own once the line is taken out (a refusal there is the same no reply:
  City actions, asked each time, above); the sentence shown is the catalogue's own words, never the model's.
- **Setting it up.** `ask` alone shows the provider, the server, the model, and what the server has; for the Claude
  provider also the key, masked (its first six and last four characters, never the whole) and the effort. `ask
  provider auto|claude|ollama|llamacpp|openai|native|inpage|scripted` swaps, and `ask connect <provider> [<url>]
  [<key>]` swaps and points it in one line (a bad address leaves everything as it was); `ask model <name>` and
  `ask server <url>` set the chosen provider's own; `ask key <key>` sets the Claude provider's key and `ask key none`
  clears it; `ask effort low|medium|high|xhigh|max|none` how hard the model works on an answer (the API's own default
  when unset); `ask think on|off` and `ask api generate|chat` apply to the local providers as before;
  `ask vram <GB>|0|auto` gives the GPUs' memory for auto's Ollama model (below). Each provider keeps its own server
  and model between visits, in one store in this browser's local storage (`civic-simulation:cognition:v2`; the GPU
  figure and what was measured are its `fit` key, read back checked; the store's own version is 3 since the `openai`
  provider joined it, read back from the earlier shape without loss; the in-page provider's file chosen, `think` and
  `gpu` are one more slice of it, and its model files are kept elsewhere, below).
- **The brain row: which brain Sloane is using.** `ask` alone, in the city's console and in the console alone, also
  prints a `brain` row right after the provider (and `found`) rows: one plain line saying which brain answers Sloane
  (a model server on this machine, with its address and model; the gateway to the Claude API, which answers from off
  this machine and is never called local; the model the app carries; the model file kept in this page; or the
  scripted planner, when nothing answered at the last look and nothing kept since will answer the next, when
  `ask provider scripted` chose it, or when the model chosen cannot run here, which the row says with why: the app's
  runner failed, this page is not in an app that runs one, it cannot run a model, or it keeps no model file). Under
  `auto` it may say instead that her next answer looks for a model: before a look stands (also after
  `ask model auto` or a look stopped part way), once the page has kept its default model since a look found nothing,
  or when the model found cannot run here now. After it comes how the model this build gets by default stands:
  downloading or being kept in this page with its percentage, being checked by the app, kept, not decided yet, or
  waiting and why (a Stop, a failed try, data saver, another provider chosen, or forgotten with `ask file forget`
  since it was got); a page served no default model says nothing of one. The row is read from what the page already
  holds; the look `ask` alone makes is its own, made before the row is read, and reading the row starts no look and
  no download.
  For contributors: `src/09_Cognition/brainReadout.ts` (it imports types only) exports `readBrain()`, which returns
  one frozen object, `{ provider, settled, brain: 'server' | 'app' | 'page' | 'scripted' | null, local, gateway,
  server, model, where, downloading: { done, total } | null, default: { from, file, title, bytes, state, step, done,
  total, why } | null }` (`where` is the brain row's line; the default's `state` is `kept`, `getting`, `checking`,
  `held`, `waiting` or `none`), the same object until something in it changes, and `subscribeBrain(listener)`, which
  returns the unsubscribe. App.tsx binds the store (`createBrainReadout` over the router, the app's model, the
  in-page mind and the site model's job; `bindBrain`) as the city or the console alone builds its router; before
  that `readBrain()` returns `BRAIN_UNKNOWN`. The router, the job and the app's model (`nativeMind.ts` `onStatus`)
  tell it of their changes, and the console's `ask file forget` does too; while the app checks its file, the city
  asks the app again, from memory, about once a second until the check is done. `buildBrain(facts)` is the pure rule
  the tests drive. With `?debug`, `window.__SIM__.brain()` and `window.__SIM__.onBrain(listener)` read and follow it
  from the browser.
- **The key: keep it in the gateway.** The recommended setup holds no key in the page at all: the gateway on this
  machine adds the key to every request it forwards, `ask key none` leaves the page with none, and with none the
  page sends no `x-api-key` header. A key typed to `ask key <key>` is kept in the same local-storage record, in
  plain text, because any key that could encrypt it would sit beside it on the same origin. Any script running on
  the page's origin can read it, and in Chromium-based browsers every page opened from a file shares one storage
  area, so another local HTML file opened in the same browser profile could read it too. What it cannot do is leave
  this machine: the guard and the Content-Security-Policy refuse every address off it, and the key is sent only to
  the loopback gateway, never to a local model server. The console shows it masked, and `history` never shows the
  line that set it. `docs/zero-trust-audit.md` ("The API key") has the whole threat model and a gateway example.
- **The Claude provider.** It streams the Messages API: adaptive thinking (shown as a live count, like a local
  thinking model's), the server-side refusal fallback, the effort, the stop reason and the output tokens; it stops
  the moment the task's signal aborts, and turns every failure into one sentence (a bad address, 401,
  403, no such model, 429, 529, an error mid-answer, an unreadable stream). An answer, thinking included, is at
  most 4,096 tokens. `ask` lists the models the API offers for the key. It speaks only to a gateway on this machine:
  http or https to `localhost`, `127.0.0.0/8` or `[::1]`, `http://localhost:8089` by default (a reverse proxy you
  run that forwards `/v1/messages` and `/v1/models` to the API), never with credentials in the URL, and sends no
  referrer. Any other address, the API's own included, is refused before anything is sent, and the page's own
  `fetch` would refuse it again (see Constraints): the page never addresses the API itself. `claudeApi.test.ts`
  runs it against a fake server and fuzzes the stream byte by byte (every single cut and 300 seeded pairs give the
  same answer); a real call through a gateway has not been made here.
- **The local providers.** `ollama` is the client of the earlier releases, unchanged: the Ollama API by default,
  `ask api chat` for the chat-completions format (`/v1/chat/completions`, which most local model servers also
  offer; in it the server sets its own context window and decides whether to think, so `ask think` does not
  apply), and the default cognitive engine `qwen3-vl:4b` (Qwen3-VL 4B, open weights under Apache-2.0) as soon as
  the server has it, with nothing to set up; a server without it says so in one sentence. `llamacpp` is the same
  client set to the chat format and `http://localhost:8080`; the server serves the one model it was started with,
  whatever name a request gives. Both only ever address a loopback address (`localhost`, `127.0.0.0/8`, `[::1]`):
  any other is refused before anything is sent, so a prompt to them cannot leave the machine. A proprietary
  service can answer them only through a gateway you run locally.
- **Thinking takes time.** `qwen3-vl:4b` is a thinking model and reasons before it answers even with thinking
  off. Measured on this machine (AMD integrated GPU), a one-line question:
  - with the city closed: answered in 51 s, after 459 tokens of thinking;
  - with the city running on the same GPU: still thinking after 5 minutes. The model ran at about half speed and
    thought far longer; its sampling varies from one run to the next.
  For quick answers, pull an instruct model into the server and choose it with `ask model <name>`.
- **Through the gateway.** An ask is a task like a script. **Rejected (Insufficient Capabilities)**:
  nobody tethered has the skill, and no server ever hears the prompt. **Authorized**: the request
  starts at once, with the system prompt above. **Aborted (Spatial Tether Lost)**: if you walk away mid-answer,
  the request is cancelled in the state that lets them go, and the server sees the connection close. The
  console keeps what had arrived. `ask stop` stops an answer yourself. One answer runs at a time. A city action an
  agent proposes is a task of its own, bound at once to the people who answered, Authorized while it waits and
  Aborted (Spatial Tether Lost) with them if they leave before or while it runs.
- **Live.** The answer streams into the console as the model writes it. A thinking model's thinking
  shows as a live count ("thinking… 57") until its answer starts. The HUD shows the latest words, and
  counts the task bound to the swarm. Each piece reaches the screen only through the lease, so nothing
  arrives once the tether is gone.
- **When it cannot answer, it says why in one sentence:** no server answering (start it, or point `ask`
  at it), running but refusing this page, no such model, a cloud model an Ollama with its cloud off will not run,
  a model that does not write text, the
  server's own failure (for example, out of memory), a server that sends nothing (below), or, for the Claude
  provider, no key or the API's own refusal of the key or the request.
- **How long it waits.** A local server has 5 minutes to send the first line of an answer (room to load a model
  from a slow disk and read the prompt on a modest machine; a server that sends its headers at once still has the
  whole 5 minutes) and, once the answer has begun, 2 minutes between lines. Past either, the request is closed and
  one sentence says which wait ran out; when nothing came at all, it adds that the model may still be loading (ask
  again) or be too big for this machine (choose a smaller one). `ask stop` ends one sooner, as before. Under `auto`,
  once its look has read Ollama's list this visit, a model listed at more than 60 GB gets longer to send its first
  line: a second per 200 MB of its weights (a starting value), so a 142 GB model has about 12 minutes; under `ask
  provider ollama` the wait is the usual one.
- **A page opened from a file.** The browser sends that page's origin as `null`, and a local server
  usually refuses it: Ollama does by default. `ask` detects this (a server that is up but refusing is
  told apart from one that is down) and says so. Open the page from `http://localhost` instead
  (`npm run preview` serves `dist` on `http://localhost:4173`, which Ollama allows by default), or allow
  the page's origin in the server's own settings.
- **Which pages a model server answers.** Ollama answers pages from `localhost` and `127.0.0.1` on any port (the
  preview, the NixOS launcher's `http://127.0.0.1:4180`) by default, but not the Windows app
  (`http://tauri.localhost`) or the public web copy (`https://cassius-software.github.io`): for those, add the origin
  to `OLLAMA_ORIGINS` where Ollama starts (on Windows, `setx OLLAMA_ORIGINS "http://tauri.localhost"` in cmd, then quit
  and restart Ollama from its tray icon). A llama.cpp server (`llama-server`) answers any page unless it was started
  with its tools or agent options; LM Studio answers pages only with CORS turned on (Enable CORS in its server settings, or
  `lms server start --cors`). A llama.cpp server built since b11521 (October 2026) listens on port 9931 by default;
  auto finds it there in its second round (under `ask provider llamacpp`, `ask server http://localhost:9931`). vLLM 0.32 and later answers no other page unless started with
  `--allowed-origins` naming the page's origin (on Linux: `--allowed-origins '["http://127.0.0.1:4180"]'`), and since
  it listens on every network interface unless told otherwise, also start it with `--host 127.0.0.1`; SGLang answers
  any page and listens on 127.0.0.1 by default. Auto finds both on their default ports in its second round (vLLM
  first); at another address, `ask connect openai <url>`. On a cross-origin isolated page (the launcher, the preview,
  the Windows app and the installed web copy all are) a server refusing the origin cannot be told from one that is
  not running, so the sentence says it may be either, and names vLLM's flag when nothing answered at its port.
- **Bounded.** Every request to a local server asks for a context of 8,192 tokens and an answer of at most 2,048
  (the Ollama format is the one that bounds the context). A model's own maximum can be far larger, and a server
  that sizes its memory to it can fail before the first word (seen here: a 4B model asking for 20.5 GB). The one
  exception is Ollama under `auto` with the GPUs' memory given: after an answer cut at that limit, a model measured
  all on the GPU may get twice the context, with answers of up to a quarter of it, for the rest of the visit (How
  big a model auto gives Ollama, below); the client never asks for more than 32,768 tokens and 8,192 of answer.
  In the chat format the answer cap can only come down, and only by the server's own numbers: a server that refuses
  a request because the prompt and the 2,048 together are longer than its model's window, saying its window and its
  count of the prompt in its own words (by their sources, SGLang from 0.5.10 and vLLM up to 0.15, read back to
  0.5.5), is asked once more with the same request and an answer cap one token under the window less the prompt
  (SGLang up to 0.5.10.post1 also refuses a total equal to the window), when the window less the prompt is at least
  256 tokens (a starting value); with less, one sentence says the prompt leaves no room in the model's window. SGLang
  before 0.5.10 sends that refusal inside a streamed answer, and vLLM 0.16 to 0.31 in other words with the prompt's
  count cut short, so there it reads as before; vLLM 0.32 lowers the cap itself. Nothing is estimated, and a request
  a server accepts is sent as before. `localCompute.test.ts` drives it against fake servers on this machine with
  both servers' sentences (vLLM's two), copied from their sources, and `router.auto.test.ts` through auto; no real
  SGLang or vLLM ran it.
  Running a model beside the city costs frame rate, and the quality governor drops the tier to compensate.
- **What it cannot do.** It sends nothing unless you type `ask`, and nothing polls in the background. With the GPUs'
  memory given, an answer from Ollama under auto may be followed by one more request on this machine, `GET /api/ps`
  (which models Ollama has loaded and how much of each sits on the GPU), at most one for each answer, and preceded
  by one `GET /api/tags` when auto found Ollama without its list of sizes (found in the chat format, or `ask server`
  or `ask api` changed since). When an ask's first answer goes at a larger context and Ollama refuses it before any
  of it arrives, the ask is answered once more at 8,192, unless a setting changed since it was sent or a stop came
  with the refusal; an answer that was itself the ask's one more (the moved model's retry, or the answer after a new
  look) is not asked again (below). A chat-format refusal of the prompt's length (Bounded, above) is followed by one
  more `POST /v1/chat/completions` of the same body with the smaller `max_tokens`, at most once for each answer and
  never after a stop; when that one cannot reach the server, by the `no-cors` `GET /api/version` that follows any
  answer that cannot (it tells a server that is down from one refusing this page); and by nothing more: the
  router's own retries are for Ollama's generate format and for a server that does not answer at all, and a retry
  that cannot reach the server, or is refused this page (403), is reported as the server's failure, so no look
  follows it. Under `auto`, an
  ask with nothing found yet, an ask whose server stops answering before any of its answer arrived, and `ask` alone
  first ask the three model servers above for their lists of models, and with them up to three more at the newer
  default addresses (9931, 8000 and 30000, or a provider's old default once it is set to one of these), all on this machine,
  then read the list of model files kept in this page (no request), and ask the Claude gateway (which asks the
  Claude API) only when none of them has a model that writes text. No provider can address anything off the machine: every one that addresses a server asks the one gate
  (`02_Define_The_Rules/airgap.ts loopbackServer`) before anything is sent, and the fetch they are handed is the
  page's own under the gate's wrapper; the in-page provider and the script address nothing. What the Claude gateway is
  given does go further, because you run it to pass your prompts to the Claude API with your own key. The engine holds no
  network code: App builds the router and hands it to the operator tier, which knows only its shape (`Mind` in
  `operator.ts`). A model's answer is text. The one thing in it that can touch the city is one `ACTION:` line from a
  fixed catalogue (City actions, under The operator tier), shown to you and run only after your OK, under the
  proposer's tether; files, shell and network are not actions. `10_Network/airgap.test.ts` pins that no source in the
  product names an address off this machine.

#### How big a model auto gives Ollama (`ask vram`)

Ollama lists how big each model's weights are, but no model server says how much memory the GPUs have, so it is given:
`ask vram 24` at the console (kept in this browser), or `vram=24` in the page's address, which the NixOS launcher adds
by itself (On NixOS), or, in the Windows app, read by the app itself. The console's figure beats the address, and the
address beats the app's reading. `ask vram 0` sizes nothing whatever the others say; `vram=0` in the address sizes
nothing unless the console gives a figure (the app's reading included). `ask vram auto` hands back to the address or
the app. GB here are 2^30 bytes, as everywhere in the page; Ollama's own list
prints decimal GB, so its 142GB is 132.2 GB here.

- **Without a figure nothing changes** but the longer first wait of a model over 60 GB (How long it waits, above): the
  same requests, the same model, no `fit` row. That is a phone, a browser on Windows until `ask vram` is typed, and
  the Windows app on a machine with no GPU it counts (below). In a browser on a laptop's integrated GPU, leave it
  unset: its share of memory is not a figure this rule can use. On NixOS the launcher counts an integrated Radeon whose
  firmware gives it 4 GB or more as a GPU (inferred from the driver's files, not tried on such a machine); start it
  with `-- vram=0` there to size nothing.
- **The Windows app reads it itself.** As the city starts, the app asks Windows (DXGI, the graphics layer under
  Direct3D) for each graphics adapter's own dedicated memory and hands the list to the page. Software adapters (the
  Basic Render Driver) are left out, an adapter under 3.5 GB is not counted, and the rest are summed and rounded down
  to 0.1 GB, as the launcher sums. DXGI gives the memory the driver leaves to Windows, a little under the card's size
  (one 4 GB card is reported at 3,949 MB by dxdiag, which reads the same number), so the app's floor sits under the
  launcher's 4 GB: a 4 GB card counts on both and a 3 GB card on neither, and the app's figure runs a few percent
  under the launcher's for the same card, so auto errs toward a smaller model, not a bigger one. With none counted,
  auto keeps its usual model. The row says `read from the GPUs by the Windows app`. Three readings are off:
  - An integrated Radeon whose firmware gives it 3.5 GB or more is counted as a GPU, as on NixOS (DXGI reports that
    share as its own; not tried on such a machine). `ask vram 0` sizes nothing, kept in that browser profile.
  - A GPU that Windows still lists but that cannot run a model is counted too; the measurement below catches it (all
    on the processor, so nothing grows), and `ask vram 0` turns the reading off.
  - A data-centre card in TCC or MCDM mode (Windows' compute-only modes) is not a graphics adapter, so DXGI never
    lists it though Ollama runs on it. Beside a display GPU the figure is then too small and auto steps down, so on
    such a machine type `ask vram` with the real total.

  Read from the DXGI documentation and built by CI, not run on a Windows machine.
- **With one, under auto, with Ollama in the generate format:**
  - A model whose weights alone are more than the figure is never chosen while a smaller one is listed.
  - The first answer of each model in a visit, an answer slower than 5 tokens a second over at least 32 tokens, and
    one that ran out of time, are each followed by one `GET /api/ps`: how much the loaded model takes in all and how
    much of it is on the GPU. None follows an answer that ends after the figure has gone (the Windows app's reading
    is read at each ask).
  - Once a measurement shows the model at least partly on the GPU, auto gives Ollama the largest text model it lists
    whose need fits the figure less 2 GB. Need is that model's own measured size, else its weights times the largest
    loaded-to-weights ratio measured on this server.
  - That model's first answer is measured too. A bigger model slower than 5 tokens a second, or split between the GPU
    and the processor when its first wait runs out, is dropped for the visit, the model below answers, and no bigger
    one is tried again that visit. Dropped in two visits (too big or too slow), and it is avoided until `ask vram` or
    until a pull changes its size.
  - A model auto moved to that Ollama will not load (its failure before anything arrives) is set aside for the visit,
    and the same ask is answered once more by the model auto picks next. The model it would have used anyway is not
    answered twice: that failure is the ask's.
  - **The context and the answer grow, for this visit.** Each visit starts every model at 8,192 tokens of context
    and answers of up to 2,048. After an answer cut at that limit (Ollama says `length`), auto doubles that model's
    context once, to 16,384, with answers of up to a quarter of it (4,096), when all of these hold:
    - the answer counted at least 32 tokens at a pace that writes the longer answer within 5 minutes (about 13.7
      tokens a second for 4,096);
    - the newest measurement of the model at 8,192 this visit (one still under way is waited for) was all on the GPU,
      and Ollama's `/api/ps` said it runs at 8,192 (its `context_length`, which Ollama reports since v0.10.0, so an
      older Ollama never grows);
    - what was loaded plus what doubling costs (what was loaded beyond the weights, at least 1 GB) fits the figure
      less 2 GB;
    - the model is still the one auto answers with after that measurement (a bigger model comes first), and it has
      not grown this visit.

    A new context makes Ollama load the model again (read from Ollama's source, not timed). The first answer at the
    larger context is measured, with one more `GET /api/ps`:
    - all on the GPU and not slower than 5 tokens a second (over at least 32): it stays;
    - split, all on the processor, or slower than that: back to 8,192 for the rest of the visit, also when its first
      wait runs out split or on the processor (Ollama plans where a model goes before it loads it; read from its
      source, not timed); nothing loaded after two first waits ran out there: back too (nothing loaded after answers that
      came says nothing, however often);
    - refused by Ollama before any of it arrives: back, and the same ask is answered once more at 8,192. That is the
      ask's one retry: the moved model's retry above and a new look do not follow it. A settings change while that
      answer runs drops its measurement, and one before the refusal means no retry (it still goes back, and the
      model is not set aside);
    - failing in Ollama after some of the answer arrived: back, whatever changed since it was sent, and that failure
      is the ask's (the text already shown is never written again);
    - the moved model's retry above, when the model it goes to grew, goes at that model's context, and so does the
      answer after a new look when Ollama had stopped answering; either is measured there (a first wait that runs out
      counts toward the two, a stall is too slow); refused there or failing partway, that context goes back, and the
      failure is the ask's (that answer was its one more). A stop that lands with a refusal learns nothing;
    - Ollama not answering, or refusing this page, at the larger context is not the context's failure: it stays, and
      the ask looks again as before;
    - Ollama reports a smaller context than asked (it runs a model at most at the context it was trained on): auto
      uses that one when it is above 8,192 and the model ran there all on the GPU and not slow (12,288 gives answers
      of up to 3,072, measured at its next answer, with two first waits of its own), else stays at 8,192, and either
      way it does not grow again. Split, on the processor or slow there sends it back as above.

    None of this counts toward the two visits, and only measurements at 8,192 are kept, so the step up is decided as
    without it. A context's failure never sets a model aside by itself, so a moved model that will not load at the
    larger context is set aside only once it fails at 8,192 too: a refusal there is answered once more at 8,192 rather
    than by the next model down (set aside one ask later), and nothing loaded after two first waits sends only the
    context back. A model whose larger context went back does not grow again that visit, and a measurement of an
    answer sent at an older context says nothing of the one in use. Nor is what `/api/ps` says once an answer to that
    model at another context was under way, or ended, since the measured one was sent (Ollama may have loaded the
    model again for it) a measurement at all, at 8,192 or above. That is any answer the router sent to Ollama,
    measured or not: one sent before the figure arrived, under `ask provider ollama`, or in the chat format (which
    sends no context, so Ollama chooses its own); an answer to another model does not count. Two answers in flight at
    once can do this: the console sends one ask at a time, but Sloane's rewording of a goal goes through the same
    router while an ask runs. Nothing of the context is kept between
    visits, and `ask vram` starts it over. The client takes at most 32,768 tokens and 8,192 of answer; with one
    doubling a visit, auto asks at most 16,384 and 4,096 in this build.
- **Never:** a model Ollama does not already list (nothing is downloaded); a cloud model (`kimi-k3` has only a cloud
  tag); the model you chose (`ask model <name>`: it is measured and shown, never replaced; `ask model auto` hands it
  back); another provider. Nor a context above 32,768 or more than one step a visit, and no larger context for the
  model you chose, in the chat format, under another provider (`ask provider ollama` included), or for the model
  kept in this page: each of those sends exactly what it sent before the context could grow.
- **The `fit` row** under `ask` says the figure and where it came from, what was measured, which model answers and
  why, how to keep another (`ask model <name>`) and, after anything was dropped, how to start again (`ask vram …
  measures afresh`). Once a context grew it also says what became of it: grown and measured at the next answer,
  measured at that context, the trained context Ollama reported, or back to 8,192 and why. Until then the row is as
  before.
- **An older build of the page** (read from its code, not run) answers with the model auto last moved to, as if it
  had picked it, until `ask model <name>` or until Ollama no longer lists it, and drops what was measured at its next
  save.
- **Starting values, not measured on a big GPU:** the 2 GB kept free (1 GB is llama.cpp's own margin per GPU, 1 GB for
  the city), 5 tokens a second over 32 tokens, two visits, a second per 200 MB, and the launcher's 4 GB floor; for the
  context, the answer as a quarter of it (today's 2,048 of 8,192), 32,768 tokens at most, one doubling a visit, 1 GB
  as the least a doubling costs, and 5 minutes (the first wait) as the longest the longer answer may take at the pace
  measured.
- **A datacenter box.** Run the city on the box: the launcher reads its GPUs, which then draw the city as well as run
  the model. Or keep the page on your computer and forward Ollama's port over SSH (OpenSSH, in PowerShell or any
  shell): `ssh -N -o ExitOnForwardFailure=yes -L 11434:127.0.0.1:11434 <user>@<box>`, then `ask vram <the box's GB>`
  once, since your own launcher, if any, reports your computer's GPU. The page still addresses only `localhost`; the
  prompt leaves this computer inside the SSH connection, to the box you named, and the box's Ollama must allow this
  page's origin (`OLLAMA_ORIGINS`) as on this machine. The page cannot open, check or close the tunnel.
- **What is verified:** in Node on every CI run, the rules and every sentence (`modelFit.test.ts`), the router over a
  fake Ollama (`router.fit.test.ts`: no change without a figure, growth, the misfit, the ratio, the processor-only
  case, one dropped step a visit, the two visits and the way back, the waits, the retry, a measurement that lands
  late or is dropped and asked again, a stop while one is under way, the chat format then the generate one, `ask model
  auto`, the operator's own model, the paths asked, what is kept; and for the context: the growth and its one step,
  growth on a model already measured at 8,192 that visit, the room exactly at the budget and a byte over, a split,
  the processor, the pace of 4.99 and 5.00, a refusal and its one retry measured at 8,192, a failure partway with
  none, the trained context, the first waits, nothing loaded after answers that were not first waits, `ask vram`, a
  settings change before and during the retry, a settings change before a refusal or a failure partway (back, no
  retry, the moved model kept), the moved model's retry at a grown context (refused, failing partway, its first wait
  running out with nothing loaded or with the model loaded, a stall), Ollama gone at a grown context and the answer
  after the look, a stop landing with a refusal, an answer from an older context landing late, a reading taken while
  or after an answer at another context ran (measured or not: before the figure, under `ask provider ollama`, in the
  chat format) and not after another model's, the first waits at the trained context, a cut answer landing after a
  look found nothing, a look begun as an answer is sent (the answer goes, and is measured, at the context it was
  noted at), the figure gone before an answer or a retry ends (no `/api/ps`), the chat format after a look, the answer after a
  look at 8,192 counting as an answer at its context, a settings change during a cut answer's measurement, the newest
  measurement at 8,192 deciding, a moved model growing by its own weights, the model settled first, the same step up
  and the same kept measurements with and without growth, today's requests byte for byte with no figure, in the chat format, for your own model and under `ask provider ollama`, and the grown context
  back once auto is the provider again), the readers
  (`localCompute.test.ts`: `context_length`, the body at each context, the chat format untouched), the launcher's probe on a stubbed `nvidia-smi` and a temporary folder of driver files
  (`desktopLauncher.test.ts`, which also checks the Windows app sums and rounds as the launcher does, and counts a
  4 GB card at DXGI's lower reading),
  and the Windows app's reading over a fake shell (`desktopShell.test.ts`: a list taken, anything else, a refusal or
  a hang ignored); in a browser, the `actions` scenario of the smoke on a software adapter: the `fit` row
  from `vram=24`, `ask vram 16`, a refusal and `ask vram auto`. Not verified: any real GPU, Ollama's `/api/ps` on a
  real split model, real ratios and paces, whether 2 GB is enough, `nvidia-smi` on a NixOS `PATH`, the amdgpu files
  on an integrated GPU, DXGI's answer on a real Windows machine (the app is built on Windows by CI, never run there),
  and a tunnel's delay. For the context, no real Ollama has grown one: not verified are real cache sizes, how long the
  reload takes, `context_length` on a real split model, a vision model whose projector may be missing from `/api/ps`
  (inferred from Ollama's source), `OLLAMA_NUM_PARALLEL` above 1, a quantised cache, the MLX runners, how Ollama v0.10
  to v0.12 reload above the trained context, and how long real long answers take.

#### The prompt-prefix page table

`09_Cognition/prefixCache.ts` keeps every system prompt the router sends in a page table: kv-pager's own table
(`native/kv-pager`, the non-GPU part, wrapped as `native/kv-pager-wasm` and committed as
`09_Cognition/kvPager.wasm.ts`, 53 KB of WebAssembly). Each prompt is cut into fixed pages of words; the part every
agent shares (the conduct core and the base reality) is one chain of pages, forked for each agent, so the order of
a prompt's parts is explicit and measurable. `ask` prints the table's counts on a `cache` line (prefix hits, pages,
copies). It makes the prefix ordering visible on this page; the model server's own key-value cache is still the
server's.

### A model in this page (`ask provider inpage`)

The `inpage` provider answers with a model file you choose: a GGUF file (the format llama.cpp reads), kept in the
browser's own storage for this page on this device, and run inside the page by llama.cpp compiled to WebAssembly
(wllama 3.8.1, built from llama.cpp b11364, pinned in `third_party/wllama/3.8.1/` and carried inside the page file).
It needs no model server and no address, and once the file is kept nothing it does leaves the page. It is how a
phone, which runs no model server, gets a model of its own. The page file carries the runtime, never a model: a file
you choose is yours, under its own licence. The web copy on GitHub Pages also serves one small model beside its page,
Qwen3.5 0.8B, which the page gets by itself once you said yes to it (it asks once), unless another provider or a model
file of your own is chosen or kept (a model server on this machine still answers first), or in one tap on Sloane's
card (The site's model, below). The Windows app's installer carries Qwen3.5 2B beside the app, and the NixOS package's
launcher serves it beside its page; the page gets it the same way (The app's model, The launcher's model, below). The
Linux app's packages and the macOS app carry the same file, but there the app runs it itself (`native`, above; The
Linux app's model, The macOS app's model, below). `dist/index.html`, the bare .exe and the OS media carry none. The
parts: `09_Cognition/inPage.ts` (the provider), `inPagePlan.ts` (the table below), `inPageCaps.ts` (what the browser
offers), `gguf.ts` (the header check), `modelStore.ts` (keeping the file), `siteModel.ts` (the site's model) and
`wllamaRuntime.ts`, the only file that touches wllama.

- **Choosing the file.** Five ways, the same from then on:
  - on a phone or tablet, **Menu › Model file** opens the browser's file picker;
  - in the console, `ask file` opens it (from the Enter key itself, which is when a browser allows a picker);
  - on a computer, drop the `.gguf` file, or every part of a split one, on the city;
  - from Sloane's card, **Choose a model file**, offered when you talk to Sloane and no model answers (Talk to Sloane,
    above);
  - on the web copy, by itself once the city is on screen and you said **Get it** to the line that asks once, or from
    Sloane's card, **Get the model · 553 MB**: the site's model (below), downloaded rather than picked, then kept and
    chosen as a picked file is (the tap also makes `inpage` the provider); in the Windows app from its installer, the
    same way, **Get the model · 1.3 GB**: the app's model (below), copied from beside the app rather than downloaded.

  The picker has no file-type filter, since a phone greys out a `.gguf` it has no type for: choose the model file
  itself. Before anything is copied every file's header is read, and anything that is not one whole model that writes
  text is refused with its reason: not a GGUF, an embedding or reranking model, a vision projector (an `mmproj` file),
  one part of a split model without the others. The file is then copied into the page's storage (the HUD's activity
  line reads "Keeping the model file in this page 42%"), chosen, and the provider becomes `inpage`. A computer then
  loads it at once, so the first ask does not wait ("Loading the model in this page"); a phone loads it at the first
  ask. From the Menu or a drop, what happened is a toast titled "Model file"; from the console, a `file` row. Where
  this page cannot run the model (Which browsers, below), nothing is kept: the Menu has no Model file item, and `ask
  file` or a drop says why without opening the picker or copying anything.
- **The site's model** (`09_Cognition/siteModel.ts`, `tools/web/siteModel.mjs`). The web copy serves one model beside
  its page, so a visitor with no model server and no model file can still talk to Sloane: Qwen3.5 0.8B at Q4_K_M
  (`Qwen_Qwen3.5-0.8B-Q4_K_M.gguf`, 579,615,840 bytes, about 0.6 GB; the card says 553 MB, counting a MB as 1,024²
  bytes), a GGUF file quantized by bartowski from the Qwen team's own weights (Apache-2.0, Copyright 2026 Alibaba
  Cloud; `third_party/qwen3.5-0.8b/` holds its licence, its notice and its SHA-256). It is the model ladder's smallest
  rung, `q0.8b` (The model ladder, below; `siteLadder.test.ts` holds the pin equal to it). It replaces Qwen2.5 0.5B
  Instruct, which the site served before (a visitor who kept that one: below). The page is built with its pin
  (`SITE_MODEL`: the file's name, its size and its SHA-256). The web workflow (`.github/workflows/web.yml`) fetches
  that file from Hugging Face at a pinned revision whenever its cache, keyed by the whole pin, does not hold it
  (GitHub drops a cache entry unused for 7 days), checks its size and
  SHA-256 against the pin on every publish, cached or not, and puts it in `models/` beside the page with
  `manifest.json`, `LICENSE` and `NOTICE`. A file that fails the check fails the publish, so the copy already
  published stays up; `tools/web/siteModel.mjs place` refuses any folder but the web copy, so `dist/` never gets a
  model. On the page:
  - nothing is asked while the page loads. Once the city is on screen (the veil gone, the city not halted, the tab in
    view) the page decides, once a city, whether to get the model by itself (`09_Cognition/siteAuto.ts`
    `createSiteAuto`), and says why or why not in one line of the browser's console ("Sloane's model: …"). It does not
    when this browser cannot run a model in the page; when a provider other than `auto` or `inpage` is chosen (the
    scripted one, or a model server's); when a model file of your own is chosen, or kept in the page at all (the model
    this site served before, kept under its own name and size, is not yours: below); when a file is being kept just
    then (a pick, a drop); when this browser keeps the model already; when this browser's storage for the page does
    not answer (the model would come again on every visit) or its local storage refuses a write (a Stop could not be
    remembered); when the browser says it saves data, is on mobile data, or has a 2G connection; when another tab of
    the page is getting it (by itself or from a tap); when you stopped it before, or said **Not now** to the line that
    asks (below); or after a try that ended short, for an hour after the first and a day after the second, and for
    good after three in a row or after the system ended the page twice while it was getting it (a reload or a tab you
    close does not count). Only Chrome on an Android phone says whether it is on mobile data: a computer's browser,
    Firefox, Safari and Brave say nothing of it, so there it goes ahead. Otherwise it asks for the manifest and, when
    the manifest names the page's pin and the device's limits and the page's storage admit the model (below), asks you
    first where you have not said yes before (the line, below), then takes the one lock a browser has for it and reads
    all of the above again (what changed while it asked, a connection, a pick, a provider, another tab's copy, a halt,
    holds it back), then downloads it exactly as the tap does, with the same line, bar and **Stop** on the card and a
    hairline on Sloane's chip. A connection that turns to mobile data or data saver on the way stops it, and a
    download the connection cut (the browser offline, or now on mobile data) counts as a pause, not a try that ended
    short: a toast says it waits ("Sloane's model waits: this device is on mobile data; the page gets it on a later
    visit, or now with the button on Sloane's card"). A provider or a model of your own chosen while it comes ends it
    too, keeping no model (what arrived waits as a part, below). It keeps and chooses the model without changing the
    provider, so under `auto` a model server on this machine (Ollama, llama.cpp, an OpenAI-compatible server) still
    answers first, and a toast says so ("… is kept in this page (553 MB): it answers whenever no model server on this
    machine does", and on a computer "and it is loading"). Where an answer or a load in the page is under way at that
    moment, the model is chosen (and kept chosen) at once, but the model in use stays until that has ended, so nothing
    you are reading is cut off, and the toast says "… once the answer or load under way in this page has ended" (on a
    computer "and it loads then"); a keep you tapped for unloads the model in use at once, as a pick does; the Claude
    gateway, which `auto` asks after a model kept in the page, no longer answers under `auto` once it is kept, so
    choose it by name (`ask provider claude`) to keep it first, which also holds the page back. A try that ends short
    says why in a toast too, and the card still offers the tap. A **Stop** is remembered in this browser
    (`civic-simulation:sitemodel:auto:v1`), and from then on the page waits for the tap; a halt of the city stops a
    download under way;
  - the line that asks (`09_Cognition/modelConsent.ts`, `07_Execute_Actions/ModelAskBar.tsx`). Before the page's first
    download by itself, a glass line at the top of the screen asks "Get Sloane’s model? Qwen3.5 0.8B, 553 MB, from
    this site, kept in this browser. Its later updates come too, until you press Stop on her card.", with **Not now**
    and **Get it**. It takes no focus and no key, so the city goes on under it: a click, a tap, Tab or switch scanning
    reach its buttons (a click leaves the keyboard where it was, so a question on Sloane's card keeps it), a screen
    reader is told its words once, the first time it shows, and a controller answers it from the pad's menu, whose
    first two items it is while it shows (the menu's highlight stays on the item it was on). It shows where Sloane's
    chip could (not over the console, a shop, a home, the wardrobe, the garage or a card that must be answered first),
    and only when the page would get the model just then, never where this browser keeps the model already. While it
    shows, what would stand under its glass stands below it where the screen has room: Sloane's cards, her chip, the
    conversation's panel and the first walk's card, the toasts on a wide screen, and on a phone held upright the HUD
    itself (its header, the first walk's strip, the minimap and its microphone badge) where the screen holds it and
    her card. Where it has not, at a large text size on a small phone or in a short window, the line lies over the
    HUD's top or her chip until it is answered: her chip still ends above the touch buttons and, on a wide screen,
    keeps its place above the minimap. Held sideways it keeps left of the minimap and stands over the header and
    readout, which take no taps. A press on it does not fold her card, and the brain readout says the model waits for
    an answer. Just before it opens, the page looks again at what this browser remembers, whether another tab is
    getting the model and the connection, so what another tab answered or began meanwhile is not asked again; while it
    shows, it goes away unanswered once another tab begins getting the model or the connection turns costly (mobile
    data, data saver). It asks once: **Get it** is kept in this browser (`civic-simulation:sitemodel:consent:v1`, with
    the words you said yes to and when) and covers the site's later models too, which then come by themselves as the
    first did; where the model cannot come just then (another tab is getting it, the connection turned costly, another
    model was chosen), a toast says why and the yes stays kept. **Not now** is kept as a Stop is, so the page waits
    for the button on Sloane's card, also when the site's model changes. Your **Stop** on her card, of any download of
    the model, takes your yes back: after a Stop of one that came by itself the page waits for the button, and after a
    Stop of one you tapped for, the line asks again before one comes by itself. A tap on **Get the model** is a yes to
    that download alone. An answer in another tab is this one's too (a **Get it** there answers it here, a **Not now**
    there takes it away). A line that went unanswered (the city ended, a download started from the button, or it went
    moot) asks again on a later visit where nothing was answered and the model is still not kept. The apps and the
    NixOS launcher ask nothing: their model came with them, and nothing is downloaded;
  - otherwise, when Sloane's card first says no model answers, or first shows a reply while the model this site served
    before is the page's model file (chosen or in use: below), the page asks for `models/manifest.json` once a visit
    (again later only if the site could not be reached or answered with an error), and offers the model only when the
    manifest names exactly the pin the page was built with. Only the web copy asks (the page that names a web app
    manifest): there is no download, no offer and no request where this browser cannot run a model in the page (an
    iPhone today), on `dist/index.html` however it is opened or served, or on a page not served over http or https;
  - the tap checks, in this order: that this browser can run a model in the page, that no file is being kept already,
    whether this browser keeps the model already (then it is only chosen, and nothing is downloaded), that the device's
    limits admit it (How large a model, below: a phone whose browser reports 1 GB of memory does not take this model),
    and that the page's storage has room for it with 64 MB spare (for what
    is left of it, when part of it is there to pick up). Only then is it downloaded, so nothing comes that could not be
    kept or run here. While it downloads, a pick from the Menu, a drop or `ask file` is refused (it says to wait for the
    download or stop it on Sloane's card) and keeps nothing, so neither copy throws the other away;
  - it comes only from a `models/` file beside the page on the page's own site (`siteModel.ts siteUrl`: never the
    origin's root, which on GitHub Pages is another site), through the page's guarded fetch, outside the browser's
    HTTP cache. It is counted and hashed with SHA-256 as it streams (`02_Define_The_Rules/integrity.ts
    sha256Stream`) and refused the moment it runs past the pinned size. Where a worker of the page can write its
    storage, what arrives goes straight into a part file there (below); elsewhere it becomes a file only once every
    byte has arrived. Either way it is kept as a model only once every byte is there and the size and the hash are the
    pin's: a different file or a long one is deleted. An HTTP error (a 429 says too many downloads for now) keeps
    nothing new, a short or broken download keeps only what arrived, as a part, and the card says why;
  - a download that stopped goes on from where it stopped, where a worker can write the page's storage
    (`siteModel.ts downloadSiteModel`, `09_Cognition/modelPart.ts`, `modelStore.ts openPart`). The page fetches, and
    the worker that copies a picked file (`modelStore.worker.ts`) writes what arrives into
    `agent-city-models/<id>/<file>.part` in the page's storage, with a note beside it, `part.json`: the pin it is for,
    how many bytes are written, the server's validator and the SHA-256 so far. It writes 8 MiB at a time and flushes
    the part before each note, so the note never says more than the part holds. A dropped connection, the **Stop**, a
    halt of the city and the page's end each write what arrived first; a tab that is closed or killed loses what was
    not yet noted, at most about 24 MiB: up to 8 MiB buffered in the worker, and about 16 MiB more (`AHEAD_BYTES`) the
    page had sent on to it. The next try asks only for the rest: `Range` from where the part ends, with `If-Range` set
    to the server's strong ETag, or to its `Last-Modified` when it gives no ETag at all (never a weak ETag, and never
    a body the server compressed). It goes on only on a 206 whose `Content-Range` starts where the part ends and runs
    to the pin's size; a 200 (the server ignored the range, or the file changed) starts over from the first byte, and
    so do a 416 and a 206 that does not fit, asked once more without a range. A note is trusted only when everything
    agrees: the same pin, a validator, saved within 7 days, a part at least that long, and the part's bytes up to
    there, read back and hashed again from the first, coming to exactly the hash state the note saved, so a byte
    changed on disk anywhere since starts the download over (a part of this model near its end is about 580 MB read
    and hashed once, before the rest is asked for). The hash goes on from that state over the bytes that come after,
    hashed as they arrive (they are not read back), so the check at the end covers every byte of the file, and only it
    writes `meta.json`: the part is renamed to the model's name (where the browser cannot rename a file of its
    storage, `meta.json` names the part file) and the note removed. The card says when the next try asks only for the
    rest ("the download stopped at 62,796 of 156,992 bytes: try again, and the next try asks this site only for the
    rest"), the brain readout says the model is held and why, and its count starts where the part ends. A download
    holds a lock for its pin (a Web Lock, which every tab of the page's origin sees) as well as its directory's:
    another tab of the city that asks for the same model meanwhile is told "another tab of the city is downloading
    this model into the page just now: wait for it to finish there", and once that tab has kept it, "another tab of
    the city has just kept this model in the page: try again to choose it" (the next try chooses it, and nothing is
    downloaded twice). A kept model's directory is never written as a part: it is looked at again under its lock, and
    the worker opens no part beside a `meta.json`. A part is never a kept model: the store keeps one part for each pin
    the page is built with (the site's model and the app's), the one that has come furthest, and every look at it
    sweeps the rest (a part for another pin, or saved more than 7 days ago). `ask file forget <file>` removes that
    file's parts (a download under way is left to finish or stop), and forgetting every model removes them all. The
    room check counts only what is left to come. The app's and the launcher's copies go into a part the same way, but
    neither gives a validator, so one that stopped starts over;
  - which browsers take that path: the part needs a worker's synchronous handle onto the page's storage
    (`createSyncAccessHandle`). Chrome, Edge and the other Chromium browsers have it (the browser smoke runs it in
    Chromium); Firefox and Safari offer it too by their own documentation, but run no model in the page today (Which
    browsers, below), so they download nothing. Where it is missing, or the page gets no storage it may write (a
    private window, for one), the page downloads as before: into a file held in memory, then copied into the page's
    storage as a picked file is, with nothing to pick up if it stops (the browser smoke no longer runs this way);
  - it is then kept and chosen as a picked file is (the header check; then the part committed where it lies, or, with
    no part, the copy into the page's storage; a computer's load at once, or, for the page's own keep while an answer
    or load is under way, once that has ended), with the provider `inpage` when you tapped for it, and the card asks
    the last turn again if the conversation on it found no model (a reply on its way, stopped or held is left as it
    is). **Stop** ends the download and leaves what arrived to be picked up; the keep, once begun, runs to its end;
  - the service worker leaves `models/` to the network (On an iPhone, below), so its cache holds no second copy: the
    page's storage keeps the one;
  - a visitor who kept the model this site served before, Qwen2.5 0.5B Instruct (`Qwen2.5-0.5B-Instruct-Q4_K_M.gguf`,
    397,808,192 bytes), gets the new one as a fresh visitor does. The page knows each source's former model by its
    file's name and size (`siteModel.ts` `RETIRED`, which also records its SHA-256; nothing hashes a kept file again
    to tell), and a kept file that is one of them is the page's own former copy, not a model file of the visitor's
    (`siteAuto.ts` `ownModel`), so it does not hold the page's own start back, chosen or not. A Stop you pressed on
    the former model still holds the page back; a record of failed tries left under it does not: the record names the
    pin it was written under (`createAutoRecord`), and the next one written names the new pin. The start then meets
    every check a fresh visitor meets, the room among them: the former copy still takes its room in the page's
    storage, so the new model needs room of its own beside it. The page's own keep chooses the new model at once and
    keeps that choice, so a page closed, or a city halted, right after still has it chosen next time. Where the former
    model is answering at that moment, it stays loaded until that answer (or a load under way) has ended, so nothing
    you are reading is cut off, and an answer asked meanwhile waits for it and then loads the new model (`inPage.ts`
    `chooseWhenIdle`). The former copy is forgotten only when four things hold. The new one is kept to last
    (`keepReplacing`; a copy kept for this visit only leaves it where it is). It has loaded in this page once on this
    device (`createLoadedMark`, `civic-simulation:sitemodel:loaded:v1`: a computer loads it right after the keep, or,
    where the page's own keep found an answer or load under way, once that has ended; a phone at the first ask). The
    former one is neither the file chosen nor the model this tab is still running. No other tab of this version has it
    chosen or loaded, as the browser's Web Locks tell (each tab's in-page mind holds a shared Web Lock named after
    each file it has chosen or loaded, `inPage.ts` `IN_USE_LOCK`; where the browser's list of locks cannot be read, it
    counts as in use). It is forgotten by its name, through the in-page mind. The page's own keep says so at the end
    of its toast ("…; Qwen2.5-0.5B-Instruct-Q4_K_M.gguf, the model it replaces, is no longer kept in this page"), and
    a load of the new one in the city, or a start, in a toast of its own ("Qwen2.5-0.5B-Instruct-Q4_K_M.gguf, the
    model Qwen_Qwen3.5-0.8B-Q4_K_M.gguf replaces, is no longer kept in this page"). The line a tap ends with is shown
    nowhere, so a forget at a keep you tapped for, or at **Use the model kept here**, is not said (it happens there
    only where the new one had loaded here by then). A download that fails or is stopped forgets nothing, so the
    former copy stays kept, and chosen where it was, for the next try. A file of that name at another size is the
    visitor's own and is never forgotten, nor is the former model while it is the file chosen (the keep chooses the
    new one, so the former one is the file chosen again only where a visitor chose it again or a tab wrote its choice
    of it back, below). It goes at the keep, at any later load of the new one in the city (the console alone,
    `?boot=tty`, only notes that it has loaded), or at a later start (`tidyFormer`), whichever finds those rules met
    first, and two that overlap say it once. A tab still running the version from before this change holds no such
    lock, and a browser without Web Locks tells of none, so neither is seen: a tab of the version before that still
    chooses the former model says at its next answer that the kept model file has gone, until it is reloaded. A tab of
    this version whose choice still names the former file after that file is no longer kept (another tab forgot it: in
    a browser without Web Locks, that tab could not see this one; or the choice was written back after the forget, as
    below) chooses the new model instead, where a file of its name and size is kept (`healChoice`), at its first list
    of the kept files or at its next answer. Every tab writes all of the page's model settings at its next change of
    any of them, so a tab opened before the keep that changes one afterwards (`ask think`, `ask gpu`, `ask provider`,
    or the GPU left off after a reset) writes its choice of the former file back: the next visit then finds the new
    one kept with the former one chosen and, where the former one is still kept, keeps both and waits for **Use the
    model kept here** (or `ask model`). While the former model is the page's model file (chosen or in use), Sloane's
    card offers **Get the model** (or **Use the model kept here**) under her replies too, with why a try on this visit
    ended short where one did, so a page that waits for the button shows it while the former model answers. It does
    not, where this device cannot run the new model at all. The tap chooses the new model as a pick does: **Use the
    model kept here** stops what the former model is answering and unloads it (an answer asked of the new one
    meanwhile runs on, and loads it), and **Get the model** does so once the download is kept. While the new one
    comes, the brain readout says the former one stays kept at least until the new one is kept and has loaded here.
    While both are kept, it says the former one still is, and, where the new one has not loaded here yet, at least
    until it has. The Windows app and the NixOS launcher do the same with Qwen2.5 1.5B Instruct
    (`Qwen2.5-1.5B-Instruct-Q4_K_M.gguf`, 986,048,768 bytes), the model they carried before (The app's model, The
    launcher's model). A part left of a former model's download is swept like any part for a pin the page is not built
    with.

  A `dist-web/` you build and serve yourself (the Tailscale way) has no model beside it unless you put one there the
  same way, after `npm run build:web`: `node tools/web/siteModel.mjs place --from <folder holding the file> --out
  dist-web` (`check --from <folder>` only checks it). Every full download counts against the site's bandwidth: GitHub
  Pages has a soft limit of 100 GB a month, about 170 full downloads of this model, so after a publish the web
  workflow only reads the served manifest and the size the site reports for the model, and never downloads the model
  itself. It also asks for the model's first byte, and its second under `If-Range` with the ETag the site gave, and
  warns (never fails) when either is not a 206 of that byte, when the ETag is weak or missing, or when the deploy
  changed the ETag of a model that did not change: a download stopped before such a deploy starts over after it. The
  look at the ETag before the publish and the range looks after it have a time limit each, and every call the workflow
  makes to the site has one, the look at the manifest and the size included (20 s a call, the manifest asked six times
  at most; that look has no limit of its own), so a slow site holds the publish 2 minutes at most and cannot hold the
  workflow after it without end. What is verified: the pin, the manifest, the address rule, the checked download (a
  flipped byte, a short body, a long one, a broken connection, an HTTP error, a stop) and the placing, in
  `siteModel.test.ts`, `integrity.test.ts`, `webApp.test.ts` and `chat.test.ts`; the page's own start in
  `siteAuto.test.ts` (each reason it holds back, in order, before the site is asked for anything; the wait until the
  page is seen; the facts read again once the lock is held; the record of a Stop, of tries that ended short and of
  pages the system ended, counted once however many tabs look; one try across tabs, a tapped download among them; how
  each try ends and what the toast says; and a returning visitor's former model: which kept files are one, by name and
  size, the start for such a visitor through every check a fresh one meets, the room among them, and the forget only
  once the new one is kept to last and has loaded on this device, never after a download that failed or was stopped,
  never of a file that only shares the name, of the file chosen, of the one this tab holds or of one another tab marks
  as in use, two tidies at once saying it once, and the tidy at the pin's load and at the next start),
  `formerModel.test.ts` (the record tied to the pin, the rule for the card's offer under a reply, the page's own keep
  choosing and keeping the pin at once while the answer in flight runs to its end, a tap meanwhile stopping what runs
  on the former model but not an answer asked of the new one, a page closed or a city halted meanwhile still having
  the pin chosen, the console's unload making no switch, an answer whose list of kept files was read across the keep
  running on the new one, a choice of the former model meanwhile stopping what was asked of the new one, a forget of
  it stopping only what runs on it, a forget of the new one meanwhile stopping what was asked of it, a load of the new
  one that failed meanwhile not tried again on its own, a load of the former model that failed meanwhile refusing
  nothing asked of the new one and never shown in the runtime row while the new one is chosen, a forget of a file
  asked of that is neither in use nor switched to stopping what was asked of it, a phone's unload in the background or
  a runtime that stops meanwhile saying the next ask loads the new one, the former copy not forgotten while this tab
  answers with it, the loaded mark, two tabs over one store with fake Web Locks, and the heal of a stale choice), the
  brain readout's line for it in `brainReadout.test.ts`, the in-page mind handed the in-use locks, the heal and the
  load's hearer in `pageMind.test.ts`, the pin held to the ladder's rung, the licence copy to the official text byte
  for byte and the in-page plan's verdicts (a phone that reports 1 GB refused it) in `siteLadder.test.ts`, the one job
  the tap and the page share in `siteJob.test.ts`, and the page's own facts and wiring in `chat.test.ts`; the browser
  smoke's `sitemodel` scenario drives, in Chrome against a web copy served from this machine with a tiny model
  standing in under a swapped pin, the page asking first on its line and, after Get it, getting it by itself, asking
  nothing off its site until Sloane is spoken to, its Stop (remembered on the next visit, and taking the yes back), a
  fresh browser's Not now (remembered, with no byte of the model asked for) and, its record gone, the line again and
  Get it, keeping it by itself and Sloane answering with it, a flipped byte ending the page's own try (after Get it)
  with a toast and the card's tap still offered, and the tap. The part path is verified in `modelPart.test.ts` (8 MiB
  writes, each flushed before its note; what a stop leaves, and a kill between writes; every way a note is refused, a
  byte changed on disk anywhere in a part among them, at the real 8 MiB write too), `siteModel.test.ts` against a
  server on this machine that answers a range with a 206, ignores it, changes its ETag, gives only `Last-Modified`, a
  weak ETag or a compressed body, answers 416 or another range, or cuts off partway through a write (and a whole part
  with a byte changed on disk, asked again whole), and `modelStore.test.ts` (the worker's writes, the hold and the
  pick-up, the sweep, forget, the commit with and without a rename, the old path where no handle opens, and two tabs:
  the same download started in both at once, a model kept by one as the other opens its part, and the worker refusing
  a kept model's directory); the browser smoke's `sitemodel` scenario stops the page's own download at a fifth and
  finds the part and the readout's held, picks it up on the next visit with a 206, has the server drop the connection
  two fifths in, and finishes on the next click with each byte the part lacked sent once. Run by CI, and not counted
  as verified above: `site-model.yml` now also builds the page and runs the pinned file through the model in this page
  in the runner's Chrome (the browser smoke's `realmodel` scenario; Browser support and what is verified, below), the
  only check that loads a real model into the in-page runtime; its first run is the pull request that adds it. Not
  verified: a real download from GitHub Pages (its compression, the type it serves the file as, its rate limits,
  whether it answers a range with a 206 and keeps a model's ETag from one deploy to the next, which the web workflow
  only warns about), the web workflow's range and ETag looks themselves, and the new time limits on the calls of its
  look at the manifest and the size, until CI runs them (they ran only against a fake site and a fake `gh`, and
  `webApp.test.ts` reads only their time limits), the part path in Firefox, Safari, the Windows app's WebView2 and
  Chrome on Android, a full-size (579,615,840-byte) download and resume and how long the read-back hash takes in a
  browser, the rename fallback (`meta.json` naming the part file) and handles whose calls return promises anywhere but
  the Node tests' fakes, the storage running out partway and two tabs contending for a part in a real browser, a tab
  killed while it writes, the download where no synchronous handle opens (now run only by `modelStore.test.ts` and
  `siteModel.test.ts`, no longer by the browser smoke), a former model forgotten in a real browser, the in-use Web
  Locks across real tabs, the card's offer under a reply, and the page's own keep letting an answer in flight end
  (only the Node tests run them, the card's offer by its rule and its source), a tab of the version before beside a
  newer one (it holds no in-use lock, and nothing runs it), how well and how fast this model converses, and any real
  phone or GPU.
- **The app's model** (`siteModel.ts` `APP_MODEL`, `src-tauri/src/model.rs`, `07_Execute_Actions/desktopShell.ts`).
  The Windows app's installer and its .msi carry one model beside the app, so Sloane talks from the first launch with
  no model server and nothing to download: Qwen3.5 2B at Q4_K_M (`Qwen_Qwen3.5-2B-Q4_K_M.gguf`, 1,396,198,496
  bytes, about 1.4 GB; the card says 1.3 GB, counting a GB as 1,024³ bytes), the same quantization by bartowski of
  the Qwen team's own weights (Apache-2.0, Copyright 2026 Alibaba Cloud; `third_party/qwen3.5-2b/` holds its licence,
  its notice and its SHA-256). It is the model ladder's second rung, `q2b` (`siteLadder.test.ts` holds the pin equal
  to it), and replaces Qwen2.5 1.5B Instruct, which the apps carried before. It is larger than the site's model
  because a computer's in-page limits take it (How large a model, below). The Windows workflow
  (`.github/workflows/windows-app.yml`) fetches it from Hugging Face at a pinned
  revision whenever its cache, keyed by the whole pin, does not hold it, checks its size and SHA-256 against the pin on
  every build (`node tools/web/siteModel.mjs app`, which puts it in `src-tauri/models/` with its `LICENSE` and
  `NOTICE`), and builds both installers with `src-tauri/tauri.model.conf.json`, which bundles those three files into
  the app's folder under `models/` (the NSIS installer stores them uncompressed: the model does not compress). A build
  whose installer is smaller than nine tenths of the model fails. The bare .exe the workflow also publishes carries
  none, and neither does an app built at home with `npm run app:build`. In the app:
  - the shell lends the page two commands over that one file, and nothing else of the disk: `app_model` says whether
    it is there with exactly the pinned size, and `app_model_read` reads up to 4 MiB of it from an offset, as base64
    text, because the shell's answers reach the page as text (its binary path is a request the page's air gap refuses,
    so Tauri uses the one that carries text). The page names no file and passes no path;
  - from there it is the site's model's path, with the app's pin: the same start once the city is on screen, with the
    same holds, except that the connection has no say (the copy never leaves the machine); the same checks before
    anything is read (the device's limits, the page's storage with 64 MB spare); the size and SHA-256 checked on every
    byte as it is read (`desktopShell.ts` `shellModelFetch` hands `fetchSiteModel` the reads in place of a download);
    the same keep, choice and toasts, and the same **Stop**. The card and the HUD say it is copied from the app rather
    than downloaded ("Copying from the app · 120 of 1332 MB", "copying the app's model into the page 13%");
  - the page keeps its own copy in its storage, as it keeps any model file, so the model takes about 1.4 GB twice on
    the disk: once beside the app, once in the page's storage. `ask file forget Qwen_Qwen3.5-2B-Q4_K_M.gguf` frees the
    page's copy (the page copies it again on a later launch unless you chose otherwise); uninstalling the app removes
    the one beside it. A copy of the 1.5B the app carried before, kept in the page's storage, is the page's former
    copy and goes once the 2B is kept and has loaded in the page, by the same rules as on the web copy (The site's
    model, above).

  What is verified: the pin against its record and the shell's file name and size, the installer config naming
  exactly the model, its licence and its notice (`siteModel.test.ts`), the offer only for exactly the pin, the reads
  in order, each asked once the last is taken, the first read before the fetch answers, a read that fails, odd
  answers and a stop (`desktopShell.test.ts`), the page's own start in the app's words with no connection
  (`siteAuto.test.ts`), the wiring (`chat.test.ts`), the placing and the workflow's order (`webApp.test.ts`), and the
  shell's reads (`model_file.rs`'s own tests, run in the container that wrote them, not by CI). Run by CI, and not
  counted as verified above: `windows-app.yml` building the NSIS installer and the .msi with the model and checking
  each is at least nine tenths of its size, whose first runs are the pull request that adds it. Not verified: the
  installed app on a physical Windows machine, the copy's speed over the shell's text answers (about 333 reads), and
  how well and how fast the 2B model converses. The Windows arm64 app (from the build matrix) and the Android and
  iPhone apps carry no model yet; the Linux and macOS apps carry the same file and run it themselves (the next two
  entries).
- **The Linux app's model** (`siteModel.ts` `APP_MODEL`, `src-tauri/src/runner.rs` over `native/llm`,
  `tools/build/linuxAudit.mjs`). The Linux app's `.deb`, `.rpm` and `.AppImage` (the build matrix's `linux-x64` and
  `linux-arm64`) carry the same file, `Qwen_Qwen3.5-2B-Q4_K_M.gguf` (1,396,198,496 bytes, about 1.4 GB; each
  package about 1.4 to 1.5 GB, estimated from the model's size, not yet measured), and the app runs it in its own
  process (Qwen3.5 in the apps' own runner, below): its shell is built with the `native-runner` feature,
  so llama.cpp is compiled into it, and the page asks it through `native` (above) instead of copying the file in.
  - Installed, the file is `/usr/lib/Crimson Noir Agent City/models/Qwen_Qwen3.5-2B-Q4_K_M.gguf`, with its
    `LICENSE` and `NOTICE` beside it, and llama.cpp's licence and notice are in
    `/usr/share/doc/crimson-noir-agent-city/llama.cpp/`; the AppImage keeps the same files inside its own image. The
    disk holds the model once: the app checks its size and SHA-256 once and stamps the check in its data folder, and
    nothing is copied into the page's storage. Removing the package removes it.
  - The build matrix's Linux jobs fetch and check the file as the Windows workflow does (the pin's own cache, Hugging
    Face only on a miss, `siteModel.mjs app` on every build). They build on Ubuntu 22.04, so the app needs glibc 2.35
    or newer (Ubuntu 22.04, Debian 12 and later), and fail before any upload unless each package holds the model at
    exactly its size with its licence and notice where the runner looks (`linuxAudit.mjs packages`), no file the
    `.deb` installs needs a newer glibc or libstdc++ than Ubuntu 22.04's (`glibc`, which reads each file's
    version-needs table, as the loader does, so a weak reference counts too), and the binary keeps none of the
    download, HTTP or subprocess code of llama.cpp's common library (no cpp-httplib, OpenSSL or curl) and imports no
    network call (`symbols`); ggml's crash handler, which can start a debugger, is linked, and `main` switches it off
    with `GGML_NO_BACKTRACE`.
  - On x86-64, llama.cpp is built for processors from about 2013 on (AVX2, FMA, F16C and BMI2). On an older x86-64
    processor the app still opens, but its model does not start: Sloane's card says "The model inside this app
    couldn’t start:" and that the processor is older than the app's model needs, naming what it lacks, and the
    other providers still answer. On Arm it is built for the base armv8-a (without the dot-product instructions), so
    it runs on any 64-bit Arm Linux machine, more slowly than it could; how fast has not been measured.
  - The city itself needs WebGPU from WebKitGTK (Which browser engine each app gets, below). Where WebKitGTK offers
    none, the app shows the recovery card, which names WebKitGTK ("This app’s WebKitGTK has no WebGPU") and says to
    update it with the system's packages, or, since the AppImage carries its own WebKitGTK, to get a newer AppImage.

    In this container's WebKitGTK (2.52.6) the page has no `navigator.gpu`, so the app shows that card, and WebKit's
    own WebGPU feature switched on in a test program does not change it; the card's **Open the console** (the shell
    that needs no GPU) is still offered. Whether a desktop's WebKitGTK gives the city WebGPU is not known.

    The console still talks to Sloane there: in it, `operator unlock`, then `ask <your words>`, puts the words to her
    through the page's router, which under the default `auto` asks a model server running on this machine first and
    the model the app carries after it (Track B: the console alone). The card says so under its buttons only where
    the app's runner says that model is ready and the kept provider is `auto` or `native`, and only if it says so
    within the minute the card keeps asking (When the city cannot start).

  What is verified: the overlay naming the model, its licence and notice, and llama.cpp's texts for every Linux package
  (`siteModel.test.ts`), the build steps, the Linux jobs' feature and the checks' order (`buildMatrix.test.ts`), each
  check of `linuxAudit.mjs` and that each can fail (`linuxAudit.test.ts`), the packaged run's script
  (`nativeRunner.test.ts`) and the runner's own Rust tests. Rehearsed in the container that wrote it, with the tiny
  test model in place of the real one: a release build as `.deb`, `.rpm` and `.AppImage`, each package passing the
  package check, the binary passing the symbol audit, the glibc gate refusing that Ubuntu 24.04 build (it needs glibc
  2.39, for Rust's weak `pidfd_spawnp` and `pidfd_getpid`, whose version the loader still requires) and passing it at
  2.39, and the `.deb` installed with apt and asked for one answer through `nativeE2e.mjs --packaged` (15 of 15
  checks; with the model moved away, 15 checks naming `native_model`'s null answer); with the console's ask added, a
  tiny-model `.deb` passed 24 of 24 (the tiny model ends before any word streams, so `ask stop` was forced once, typed
  after the answer had ended). The console alone's ask through the app's own runner is also run in the tiny-model
  debug app under WebKitGTK (`native-e2e.yml`). CI has run the rest on its Ubuntu 22.04 runners with the model the
  packages carried before, Qwen2.5 1.5B Instruct: the packages carried it and needed GLIBC_2.34 at most, and the
  installed x86-64 app answered with it, in its console too, where `ask stop` typed after the first words stopped the
  answer (24 of 24 checks). With the 2B, none of that had run when this was written. Not verified: the 2B in the
  packages until CI runs it, the app on a real Linux desktop, how fast it answers there, and how fast it answers on
  Arm.
- **The macOS app's model** (`siteModel.ts` `APP_MODEL`, `src-tauri/src/runner.rs` over `native/llm`,
  `tools/build/macAudit.mjs`, `tools/build/macos-slices.cmake`). The macOS app (the build matrix's `macos-universal`:
  one universal `.app` for Apple silicon and Intel, published as a `.dmg` and as a zipped `.app`) carries the same
  file, `Qwen_Qwen3.5-2B-Q4_K_M.gguf`, and runs it in its own process as the Linux app does: both slices of its
  shell are built with the `native-runner` feature, and the page asks it through `native` (above).
  - In the app the file is `Crimson Noir Agent City.app/Contents/Resources/models/Qwen_Qwen3.5-2B-Q4_K_M.gguf`,
    with its `LICENSE` and `NOTICE` beside it, and llama.cpp's licence and notice are in
    `Contents/Resources/licenses/llama.cpp/`. The app checks the file's size and SHA-256 once and stamps the check in
    its data folder; nothing is copied into the page's storage. The `.dmg` and the zip are about 1.4 to 1.5 GB each
    (estimated from the model's size, not yet measured), under GitHub's 2 GiB for one file.
  - It needs macOS 11 (Big Sur) or later: both slices are built for it (`bundle.macOS.minimumSystemVersion` in
    `src-tauri/tauri.conf.json`, and the same `MACOSX_DEPLOYMENT_TARGET` for Rust, cc and CMake).
  - On Apple silicon the plan puts every layer on the GPU through Metal (`GPU` in `runner.rs`; ggml's Metal backend is
    compiled into that slice with its shaders embedded, which `macAudit.mjs slices` checks); no Mac has run it yet. On
    an Intel Mac the plan keeps the processor alone: that slice is built without Metal, and llama.cpp's CPU code in it
    is built for processors with AVX2, FMA, F16C and BMI2 (about 2013 on, as on Linux x86-64). On an Intel Mac without
    them the app still opens, but its model does not start: Sloane's card says "The model inside this app couldn’t
    start:" and that the processor is older than the app's model needs.
  - The app is neither signed nor notarized, so Gatekeeper refuses it at the first opening (macOS may call it damaged).
    In Terminal, `xattr -dr com.apple.quarantine` on the `.app` clears that. On macOS 15 and later the only other
    way is System Settings › Privacy & Security › Open Anyway after the refusal; right-click › Open works only up to
    macOS 14. None of this has been tried on a Mac.
  - The build matrix's macOS job fetches and checks the file as the Linux jobs do, and fails before any upload unless
    `tools/build/macAudit.mjs` passes seven checks. `package`: the `.app`, the `.app` inside the `.dmg` (attached
    read-only) and the `.app` inside the zip each hold the model at exactly its size with its licence and notice and
    llama.cpp's texts, nothing holds the tiny test model, and the `.dmg` and the zip are each under GitHub's 2 GiB.
    `archs`: `lipo -archs` lists arm64 and x86_64. `libraries`: every library either slice loads (`otool -L`) is
    macOS's own, under `/System/Library/` or `/usr/lib/`, none is OpenSSL, curl or OpenMP, and an `@rpath` library
    must be inside the app. `minos`: neither slice needs a macOS newer than 11.0 (`otool -l`). `symbols`: each slice's
    Apple linker map (which `src-tauri/build.rs` writes) keeps none of the download, HTTP or subprocess code of
    llama.cpp's common library, the binary holds none of its strings, and neither slice imports a network call
    (`nm -u -m`). `slices`: llama.cpp's build output shows Metal and no x86 flag for arm64, no Metal and the six x86
    flags for x86_64, and only the arm64 slice holds Metal's shader strings. `microphone`: the `.app`'s
    `Contents/Info.plist` gives `NSMicrophoneUsageDescription` word for word as `src-tauri/Info.plist` does (The
    microphone in the apps); the iOS job runs it on its `.ipa` too, best effort.
  - `native-llm.yml`'s Apple silicon job reads a few greedy tokens of the 2B model with the macOS plan (every layer on
    the GPU) and prints the devices llama.cpp found and where the model's weights went, read from llama.cpp's own log of
    its weight buffers (the GPU only when a buffer that is not the processor's holds some, so a listed GPU is not taken
    as proof); a runner without Metal does not fail it, an answer without a token, or with no such log line, does.
  - The city needs WebGPU from WKWebView, macOS's web view. Where it gives none, the app shows the recovery card,
    which names WebKit; the console alone (Track B) reaches the same runner. Neither has been seen on a Mac.

  What is verified: the seven checks of `macAudit.mjs`, each passing a good input and failing a bad one by name, run end
  to end over small universal Mach-O binaries built in the container with clang, ld64.lld and llvm-lipo and read with
  llvm-otool, llvm-lipo and llvm-nm, which print as Apple's tools do (`macAudit.test.ts`; the `.dmg` is the one input
  not made there; the microphone's check reads plists, `.app` folders and zipped `.ipa` files made there). ld64.lld's
  map names archive members in classic ld64's form (`lib.rlib(member.o)`), so ld-prime's
  (`lib.rlib[N](member.o)`, Xcode 15 on, the macOS runner's linker) is pinned from a fixture and from those maps
  rewritten to it; the parse of a real ld-prime map is not verified until CI runs. Also verified: the build step, the
  overlay, the per-slice settings as literals (the build step's four variables, and `macos-slices.cmake`'s condition,
  FORCE lines and status lines), the build cache's key and the job's steps and their order (`buildMatrix.test.ts`); the
  runner compiled for Linux and macOS alone, the plan's GPU on Apple silicon alone, the desktop test's plan, and how it
  reads where the weights went from llama.cpp's log lines (Rust tests, `desktopShell.test.ts`, `nativeRunner.test.ts`).
  llama.cpp's CMake configuration was run in the container for each slice as Darwin with `macos-slices.cmake`: the
  x86_64 slice printed Metal off and the six flags, the arm64 slice kept Metal on. CI built the app, ran the six
  checks it had then and ran the model it carried then (Qwen2.5 1.5B Instruct) on Apple silicon on 21 November 2026
  (#165); with the 2B, neither the build nor the Apple silicon run had happened when this was written. Not verified:
  the 2B in the macOS build until CI runs it, the app in WKWebView, how fast Metal answers, any run on an Intel Mac,
  and Gatekeeper with this unsigned app.
- **Qwen3.5 in the apps' own runner** (`native/llm`: `template.rs`, `text.rs`, `gen.rs`). The Linux and macOS apps
  run their model with llama.cpp in their own process, and Qwen3.5 differs from the Qwen2.5 they ran before in two
  ways the runner now handles:
  - **Thinking.** Qwen3.5's chat template has a thinking mode. llama.cpp's built-in template engine, which the runner
    uses, reads that template as ChatML and has no switch for thinking, so the runner opens the assistant's turn the
    way the template itself does: with an empty thinking block (`<think>`, two newlines, `</think>`, two newlines)
    when the model is not to think, and with `<think>` and a newline when it is. The page always asks it not to think
    (the request's `think` is false), so the apps send the first form. Whatever the model still writes between
    `<think>` and `</think>` is dropped, with the tags and the newlines after the close, and so is a stray tag, so no
    thinking and no think tag reach Sloane's card; a think tag never ends the answer, even where the model's
    vocabulary marks it a control token. Thinking tokens count toward the answer's cap, so a thinking block that
    reaches half the cap is closed by the runner: it feeds the model the page's closing line and the close tag, and
    the answer goes on to its words (`gen.rs` `think_budget`, the page's rule). A template that writes no `<think>`
    (Qwen2.5's, the tiny test model's) gets nothing added.
  - **The kept context.** In llama.cpp Qwen3.5 is a hybrid model (`qwen35`): three layers in four keep a running
    state instead of a key-value cache, and llama.cpp cannot cut that state back to any place it likes. The runner
    used to keep what the last prompt shared with the next and cut the rest; with Qwen3.5 that cut is refused. So
    while it reads a prompt the runner keeps at most two snapshots of the running state (about 19 MiB each, by the
    model ladder's estimate): one at the start of the final message's turn, and one just after the assistant's turn
    opens. The next answer goes back to the latest snapshot its prompt still shares: a new question under the same
    system prompt, which is what the page sends, reads only the question again, and a continuation of the same
    conversation reads only what follows the assistant's opening. With no snapshot to go back to, or on any failure,
    it reads the whole prompt again, as it did before after a failed cut. `ask`'s `runtime` row says how many tokens
    were kept from the answer before.

  What is verified, with any `cargo test` and no model: the turn's opening and the thinking filter (`template.rs`,
  `text.rs`: an empty block, one started inside, a stray close, a tail that never became a tag, at every byte split),
  where the snapshots go and which one an answer goes back to (`gen.rs`), and a tiny Qwen3.5-shaped model the tests
  write themselves (`native/llm/tests/hybrid.rs`: four layers, the last with attention, the think tags as control
  tokens): llama.cpp loads it as hybrid; the next question reuses everything before the user's turn and a
  continuation everything before the closed thinking block, each giving the same greedy text as reading everything
  again; another system prompt is read again in full; a model that writes nothing but a control `<think>` shows
  nothing and is not ended by it; and a random tiny model asked to think, which never closes its block, has it closed
  at half its cap and writes words after it (this test fails with the budget taken out). All of these passed in the
  container that wrote this (`cargo test --release`: 26 unit tests, 4 in `hybrid.rs`, 18 in `tiny.rs`). Also run by
  CI, and not counted as verified above: `native-llm.yml` on
  the real files, the 0.8B on each of its runners (`tests/real.rs`: the architecture `qwen35` and hybrid, the four
  markers one token each, the template's own source writing both thinking forms exactly as the runner does, the
  rendered prompt, an answer that ends by itself with no think tag, one asked to think that shows no think tag or turn
  marker and comes to its words, staying under a loose bound of 300 bytes when it ends by itself, and the kept
  context going back exactly to the snapshot taken as the assistant's turn opened, giving the same greedy text as a
  fresh read) and the 2B on its x86-64 Linux and Apple silicon jobs (`tests/desktop.rs`: a few tokens with no think
  tag). On the pull request that adds them, on 16 December 2026, all passed on x86-64 Linux, arm64 Linux and Apple
  silicon. The 0.8B's think tags are plain tokens there, neither control tokens nor an end of turn, which the filter
  handles as it handles a control one. Asked to think at a 256-token cap, the 0.8B answered "yes" and ended its turn
  after 142 tokens on all three runners; before the budget it ended after about 155 tokens on two runners and used
  all 256 with no word on the third, so its thinking runs past the budget's 128 and the budget closed it. Not
  verified: how long a snapshot takes on a real machine, and how well and how fast either model converses on one.
- **The launcher's model** (`siteModel.ts` `APP_MODEL` and `launcherServes`, `tools/nix/model.nix`,
  `tools/web/launch.mjs`, App.tsx's `launcherSource`). The NixOS package, the one `nix run` starts and the module
  installs, carries the app's model too, so Sloane talks from the first launch on a Linux desktop as well: the same
  file, at the same pinned revision (On NixOS).
  - `tools/nix/model.nix` fetches it once with Nix's `fetchurl`, which refuses any bytes but the pinned SHA-256, and
    makes a folder in the Nix store holding it (linked from its fetch, so the store keeps it once), its `LICENSE` and
    `NOTICE`, and a `manifest.json` naming it. The launcher's package sets `AGENT_CITY_MODELS` to that folder by
    default.
  - The launcher serves the folder's plain files at `models/` beside the page, on the same `127.0.0.1` address, and
    adds `models=1` to the page's address (`-- models=0` keeps the page from asking). A folder that cannot be read or
    holds no `manifest.json` is said once on the terminal and left out, and the city opens without it.
  - The page takes `models=1` on `http://127.0.0.1` as the sign that its launcher serves a model, and from there it is
    the app's path: the same start once the city is on screen, the connection with no say (the copy never leaves the
    machine), the same checks, the size and SHA-256 on every byte, the same keep and toasts. Its manifest must name
    exactly the app's pin. The card and the HUD say it is copied from the launcher ("Copying from the launcher · 120
    of 1332 MB", "copying the launcher's model into the page 13%"). Any other page, the web copy, the Windows app, a
    preview or a file, never asks for it. A copy of the 1.5B the package carried before, kept in the profile's
    storage, goes once the 2B is kept and has loaded in the page, by the same rules as on the web copy (The site's
    model, above).
  - The browser profile keeps its own copy, so the model takes about 1.4 GB twice on the disk: in the Nix store and in
    the profile's storage. `ask file forget Qwen_Qwen3.5-2B-Q4_K_M.gguf` frees the profile's copy;
    `programs.crimson-noir-agent-city.model = false;` builds the module's package without it. The store's copy is
    freed once no system generation still holds it: `sudo nix-collect-garbage -d` (or `--delete-older-than`) deletes
    the older generations and then collects it (standard Nix behaviour, not tried here).

  What is verified: `model.nix`'s pin against the page's and its manifest's shape (`siteModel.test.ts`); the
  launcher serving the folder's plain files and nothing else of the disk, with their sizes, its `models=1`, and a folder
  without a manifest left out (`desktopLauncher.test.ts`); which pages take `models=1` and the launcher's words
  (`siteModel.test.ts`, `siteAuto.test.ts`, `chat.test.ts`); in the container that wrote it, the module's option
  evaluated by Nix (the model in the package by default and out of it with `model = false`), `model.nix` built with a
  stand-in file of the pinned size, and the launcher's `--check` with a folder holding the tiny model (the page itself
  reading the manifest and the model's size beside it); and the browser smoke's `launcher` scenario, run in that container on the
  software adapter, in which the launcher's own server and a model folder laid out as the package lays it serve the
  page with the tiny model in the app's pin's place, the page opened without `models=1` asks nothing under `models/`,
  and with it asks for the manifest and the model once each with no click, keeps the model and loads it. Run by CI, and
  not counted as verified above: the `nix` workflow putting the real model in the Nix store by its pin, building the
  package with it and running `crimson-noir-agent-city --check`, which reads the manifest and the model's size beside
  the page from the page itself, and the `launcher` scenario in the package's own Chromium; their first runs are the
  pull request that adds them. Not verified: a real NixOS desktop, the copy of the real 1.4 GB file into a profile,
  and how well and how fast the model converses there.
- **Which browsers.** The runtime needs four things of the browser's WebAssembly: JSPI (it pauses while it reads the
  file), a shared memory with 64-bit addresses, SIMD and exception handling. Today that means Chrome or Edge 137 or
  later, on a computer or on Android, the Windows app (WebView2 is Edge's engine) and the NixOS launcher's Chromium.
  Firefox and Safari, the iPhone and iPad included, do not run it yet. The page asks the browser for the four pieces,
  not for its name: where one is missing nothing else changes, `ask`'s runtime row names it, and the script answers
  in the model's place. The page must also be served: opened from a file (`dist/index.html` from disk) its origin is
  opaque, and Chromium refuses the worker the runtime starts (a module worker made from a `blob:` URL), so there the
  runtime row says so, no file is kept and the script answers; the preview, the launcher, the Windows app and the web
  copy all run it. So far only a headless Chromium on Linux has run it (Browser support and what is verified, below).
- **How large a model.** The page decides from what it knows of the device (`inPagePlan.ts`) and the total size of
  the model's files. A GB here is 1,024³ bytes, as the console counts. These are starting values, not yet measured on
  the devices they are for.

  | Device | Runs on | Threads (on a cross-origin isolated page; else one) | Context | Longest answer | Loads with a warning above | Refused above | The city while it works |
  |---|---|---|---|---|---|---|---|
  | Computer, discrete GPU | the GPU when the city's GPU device has shader-f16, else the processor | half the cores, at most 8 | 8,192 tokens | 2,048 tokens | 3 GB on the processor, 4 GB on the GPU | 3.75 GB on the processor; no limit on the GPU | its tier kept (Peak comes down to Ultra while the model is on the GPU) |
  | Computer, integrated or unknown GPU | the same | the same | 8,192 tokens | 2,048 tokens | the same | the same | Low at most |
  | Phone | the processor (`ask gpu on` for the GPU) | the cores less two, from 1 to 4 | 4,096 tokens | 512 tokens | 1 GB | 2 GB, or 40 % of the memory the browser reports (4 GB when it does not say), whichever is less | Minimal at most |
  | Lite profile (an entry-level phone GPU, or `?lite=1`) | the processor | 2 | 4,096 tokens | 512 tokens | 0.6 GB | 1.5 GB | Lite |

  The processor's limit is WebAssembly's: a page has 4 GB of memory in all, and the weights are read into it, so the
  model, its context and its working memory must fit together. On the GPU the weights go to the GPU's own memory.
  Phones and the lite profile also read the prompt 64 tokens at a time (`PHONE_BATCH`, so progress comes often enough
  for the 120 s stall wait on a slow processor) and skip the warm-up. A warning shows on the
  runtime row and in the line that says the model loaded. The context is a ceiling: a model trained on less (its
  header says how much) loads with what it was trained on, which the runtime row and the load line then show.
  By these rows the site's model (0.54 GB as the page counts) loads with no warning on a phone that reports 2 GB of
  memory or more, or says nothing, and on the lite profile; a phone that reports 1 GB may give a model 0.4 GB of it,
  so it is refused the site's model, which the 0.5B the site served before still fitted. That is a decision, pinned
  by `siteLadder.test.ts`. The apps' model (1.3 GB) loads with no warning on a computer's processor or GPU, and with a
  warning under `?lite=1`.
- **Which file.** An instruct (chat) model: llama.cpp writes the prompt with the chat template the file carries.
  Q4_K_M is the place to start, and Q5_K_M or Q6_K are better where they fit. Avoid the IQ quantizations (IQ1 to IQ4
  in the file's name): wllama's own advice is that they run slowly and lose quality in this build. As a
  rough guide, a Q4_K_M file takes about 0.6 GB for each billion parameters: a model under 1B, such as the site's
  0.8B (about 0.6 GB), for a phone, and the apps' 2B (about 1.4 GB) or a model of 3B or 4B for a computer's processor.
- **Split files.** A model can come in parts named `<name>-00001-of-0000N.gguf` to `<name>-0000N-of-0000N.gguf`.
  Choose or drop every part at once: the page orders them by their names, checks each part's header against the
  others, and keeps and lists the model under the first part's name without the part number. llama.cpp's own tool
  makes them, the same in cmd, PowerShell or any other shell: `llama-gguf-split --split-max-size 512M model.gguf
  model`. One file of more than 2 GB has not been tried here (wllama's own advice is to split it); in parts it loads
  the same way.
- **Where the file is kept.** In the browser's own storage for this page (its origin private file system, under
  `agent-city-models/`), on this device only. Keeping is a copy: the file you picked stays where it was, so the device
  holds the model twice until you delete the original (the site's model and the app's are not copied: they go straight
  in, as a part until every byte is checked; The site's model, above). Before the copy the browser is asked how much
  room is left, and a model that would leave less than 64 MB free is refused with both sizes. The copy counts only once
  every byte is written, so one cut short (a closed tab, a full disk) is swept at the next look, and the page asks the
  browser to keep its storage, which it may refuse. Each way of opening the city is an origin of its own with storage of
  its own: the preview, the NixOS launcher, the Windows app and the web copy each keep their own files. Where the
  browser keeps no files for the page (a private window, for one), the file is held for this visit only, and the storage
  row says so and why. A file the browser has cleared since is reported as gone: choose it again.
- **At the console.** `ask file` and `ask gpu` work without `operator unlock`, since neither sends a prompt:
  - `ask file`: choose and keep a file (above);
  - `ask file load`: load the chosen file now, and say where it runs and how long it took (it also clears the crash
    guard and a failed load, below);
  - `ask file unload`: free it now (the next ask loads it again);
  - `ask file forget <name>`: drop that model from the page's storage (a bare `forget` drops nothing);
  - `ask file log`: the runtime's newest 40 log lines (it keeps 200);
  - `ask gpu auto|on|off`: where it runs from its next load (below).

  Unlocked, `ask` alone shows the provider, a server row reading `none: the model runs in this page`, the file
  chosen, `think`, a `runtime` row (whether this browser runs it and on how many threads, then where it runs or would,
  its context and how long the load took, and any warning) and a `storage` row (`kept in this page`, `copying 42%`, or
  `this visit only:` and why), then the files kept. `ask model <name>` chooses among them, and `ask think on|off` turns
  the model's thinking on or off for each answer (off unless you turn it on; a model whose template has no switch for
  it ignores it, as Qwen2.5 did; Qwen3.5, the site's and the apps' model, has one, so on asks it to think first; the
  page shows what the runtime hands back as thinking apart from the answer's words). A thinking block may take half
  the answer's cap (1,024 tokens on a desktop, 256 on a phone: `inPagePlan.ts` `thinkBudget`); the runtime then
  closes it itself, with a line of the page's own and the close tag (llama.cpp's reasoning budget), so the answer
  comes to its words. CI's browser check showed why on its first run, on 16 December 2026: asked to think, before the
  budget, Qwen3.5 0.8B and 2B each thought through all 2,048 tokens of a desktop's cap and wrote no word (597 s and
  1,155 s on the runner's processor). With the budget, the same day, the check passed: each wrote 1,035 pieces of
  thinking (the 1,024-token budget and the closing line) and then the answer in words, "17 plus 25 is 42" and "17
  plus 25 equals 42." (294 s and 392 s). `ask connect inpage` takes no address and no key.
- **Where it runs (`ask gpu`).** `auto`, the start, runs it on the GPU on a computer whose GPU device has
  shader-f16, and on the processor everywhere else, phones included, so the model never takes the GPU a phone draws
  the city with. `on` asks for the GPU on any device and `off` keeps it on the processor; the choice holds from the
  next load and is kept between visits, and the console says so (`on: the model runs on the GPU from its next load
  (one the GPU cannot load runs on the processor)`). A GPU load that fails is tried once more on the processor, when
  the model fits there, and the GPU is left alone for the rest of the visit. A runtime asked for the GPU that runs the
  model on the processor (it does that without a word on a GPU without shader-f16) shows `asked for the GPU, the
  runtime ran it on the processor` on the runtime row. If the city's graphics device resets (the graphics-reset card)
  while the model is on the GPU, the model is unloaded and `ask gpu` becomes `off` until you set it back (`ask gpu
  auto` tries the GPU again).
- **Threads.** More than one thread needs a cross-origin isolated page: the preview, `npm run dev`, the NixOS
  launcher, the Windows app, and the installed web copy from its second launch (its service worker adds the headers).
  Anywhere else it runs on one thread, and the runtime row says so (a page opened from a file runs no model at all:
  Which browsers, above). When a file is kept on a served page that has its service worker but is not isolated yet
  (the web copy's first visit), a toast says once: "reload once to let the model use more than one thread".
- **The city while it works.** While the model loads or answers, the city's automatic quality tier is held down
  (`governor.ts hold`, the last column above): at most Low on a computer whose GPU is integrated, Minimal on a phone
  and Lite on a lite profile, where the city and the model share one chip; a computer with a discrete GPU keeps its
  tier. The one exception is Peak with the model on the GPU: Peak comes down to Ultra, which gives the model Peak's
  larger picture and its share of the GPU. An Apple chip at Peak comes down to Low like any integrated GPU, wherever the model
  runs. Either way Peak does not come straight back when the model stops (that would take the memory again before the
  next answer): the release returns Ultra, and the governor earns Peak again after a quiet spell of 40 seconds, longer
  if the model keeps working, up to 5 minutes. On a discrete card, a model on the processor (a card without
  shader-f16, or `ask gpu off`) uses none of the card's memory, so Peak stays. Under the hold a slow frame is not
  counted against a tier, and afterwards a tier below Peak comes back as it was, with the usual cooldown. A tier you
  pinned with `quality` is left as it is. On a slow device, `render off` stops drawing the city while the model works
  (the physics, the audio and the console keep running), and `render on` brings it back.
- **When it cannot answer**, one sentence says why:
  - this browser cannot run it, the page closed while it was loading a model last time, a load of it failed this visit
    (the console's runtime row says so while it is the file the next ask loads), or the kept file has gone: the script
    stands in with the reason, and `auto` moves on;
  - no file kept: `choose a model first: Menu › Model file, or ask file`;
  - a model too large for this device (by the size of its files, or because llama.cpp found no room in the page's
    memory for it and its context, which is said as such with the size it asked for), a file llama.cpp cannot read,
    or a prompt longer than the model's context: the error, and no second try (a load that failed is not tried again
    this visit until `ask file load`);
  - the runtime stopped, or was unloaded mid-answer: the next ask loads it again (or the file chosen, where that is
    another one: Unloading, below);
  - a load that takes more than 10 minutes, a runtime that has not started within 30 s, an answer that sends nothing
    for 5 minutes or goes quiet for 2 minutes once it has begun: the wait that ran out is named, and the model is let
    go.

  `ask stop` ends an answer at once, and the model stays loaded. The runtime itself looks for a stop only between two
  steps, though, and on the processor one step of reading a long prompt can take seconds: a stop it has not honoured
  within 2 s unloads the model, and the next ask, one already waiting behind the stop included, loads it again.
- **The crash guard.** A phone short of memory can close the page while a model loads. So the page writes a mark as
  a load starts (`civic-simulation:inpage:loading:v1`, in local storage) and removes it when the load settles, or
  when the page unloads during the load (a reload, a closed tab, the city restarting): a mark found later means the
  page was killed loading, and that model is not loaded again on its own. `ask` says so, the script answers
  meanwhile, and `ask file load`, or keeping a file again, tries again, on the processor if the load that took the
  page down was on the GPU. Each mark names a lock the loading page holds (the browser's Web Locks, which it lets go
  when the page goes, however it goes), so a second tab of the city sees a load running in the first as running,
  not as a crash, and its `ask file load` leaves that mark alone; where a browser has no Web Locks, every mark found
  counts as a crash.
- **Unloading.** A loaded model is unloaded after 10 minutes with no ask, everywhere, and on a phone after a minute
  with the page in the background, since a hidden tab holding a large heap is the first one the system closes. An
  answer in flight then ends with that reason, and the next ask loads the model again, or the file chosen where
  that is another one (as while the page's own keep of the site's model waits for an answer under way), which the
  reason then names. `ask file unload` frees it at once, and its line says what the next ask loads the same way.
- **Privacy.** Nothing about the model leaves the page. The runtime is inside the page file and is checked against its
  pinned sha256 in the page before it runs; the model is read from the page's own storage; wllama's download paths and
  its compatibility build, which would come from a CDN, are switched off and never called, which
  `10_Network/airgap.test.ts` pins. On the web copy the page makes two requests of its own for the site's model, both
  GETs to the site the page came from and neither carrying anything of yours (no prompt, no key, no file): the
  manifest, once a visit, once the city is on screen, when Sloane's card first says no model answers, or when it first
  shows a reply while the model the site served before is the page's model file (chosen or in use), and the model
  itself, by the page once the city is on screen or when you tap for it (The site's model, above), or only the rest of
  it, with `Range` and `If-Range`, when a download of it stopped (a third request only when the site sends a range
  that does not fit, asking it again whole). The runtime's workers are made from `blob:` URLs and live under the
  page's Content-Security-Policy, which admits no host but the page's own and this machine. The kept files and their
  settings stay in this browser's storage for the page's origin, readable by whatever can read that origin's storage:
  on the public web copy that origin, `cassius-software.github.io`, is shared by every Pages site of the organization
  (On an iPhone, The shared address), and that applies to models kept there too, the site's model included (its
  SHA-256 is checked as it arrives, not each time it is loaded from storage). The cloud fallback never moves this
  model's prompts to the gateway: its row reads `off: the model in this page is never moved to the gateway`.

### The model ladder (the biggest model each machine can run)

Every build is to choose its local model by the machine it runs on: the biggest one the machine can just about run,
from a phone to a server of several big GPUs. This change records the ladder it chooses from and the rule that picks a
rung (`src/09_Cognition/modelLadder.ts`). **The builds use its two smallest rungs; no build picks a rung yet.** The
web copy serves the 0.8B (`q0.8b`, The site's model, above), and the desktop apps and the NixOS package carry the 2B
(`q2b`, The app's model and the next entries, above), each pinned in `siteModel.ts` with its licence and notice in a
folder of its own (`third_party/qwen3.5-0.8b/`, `third_party/qwen3.5-2b/`), and `siteLadder.test.ts` holds both pins
and both licence copies equal to the ladder's. No build fetches any other rung or reads the machine to choose one: the
slices after this one read each machine's memory, fetch the picked rung, and move each build onto it.

**The ladder.** Eight rungs, smallest first, every one Alibaba Cloud's Qwen team's model under the Apache License 2.0
(Copyright 2026 Alibaba Cloud, none gated), each at Q4_K_M as bartowski quantized it, used unchanged:

| Rung | Model | Files | Bytes | Parameters (active a token) |
| --- | --- | --- | ---: | --- |
| `q0.8b` | Qwen3.5 0.8B | 1 | 579,615,840 | 0.8B |
| `q2b` | Qwen3.5 2B | 1 | 1,396,198,496 | 2B |
| `q4b` | Qwen3.5 4B | 1 | 3,013,027,808 | 4B |
| `q9b` | Qwen3.5 9B | 1 | 6,169,341,984 | 9B |
| `q27b` | Qwen3.8 27B | 1 | 17,442,399,968 | 27B |
| `q35b-a3b` | Qwen3.6 35B-A3B | 1 | 22,285,080,192 | 35B (3B) |
| `q122b-a10b` | Qwen3.5 122B-A10B | 2 | 77,616,511,296 | 122B (10B) |
| `q397b-a17b` | Qwen3.5 397B-A17B | 7 | 248,259,061,152 | 397B (17B) |

Each rung is pinned by its Hugging Face repository and revision and every file's size and SHA-256. Hugging Face is the
only place a build may fetch a model from (decided on 21 November 2026), and it keeps nothing whose size and SHA-256
are not exactly the pin's. `third_party/model-ladder/` holds the licence texts byte for byte as the official
repositories carry them: `LICENSE` (seven of them, CRLF line ends) and `LICENSE.Qwen3.6-35B-A3B` (LF), with a
`NOTICE` and `SHA256SUMS`. `.gitattributes` keeps git from converting either text on checkout. Only one layer in four
of these models keeps a key-value cache (the rest keep a fixed state), so the 0.8B keeps 12,288 bytes a token of
context and 384 MiB at 32,768 tokens. From 4B up the chat template thinks unless it is sent `enable_thinking=false`.
The name is used only to say which model a rung is.

**The rule** (`pickRung`). Every number is a starting value, not a measurement on real hardware:

- **What a rung needs:** its weights, plus its context's key-value cache (4,096 tokens on a phone, 8,192 on a desktop,
  32,768 on a server), plus its fixed state, plus working memory (512 MiB, or 5% of the weights if more).
- **What the machine gives:**
  - On GPUs: their free memory less the larger of 1 GiB and 10%, and less what the city holds there.
  - In system memory: what is available less the larger of 2 GiB and 15% (on a server, 3 GiB and 20%).
  - On a phone, whose memory is shared: 45% of all it has, and no GPU apart from that. An integrated GPU's memory
    counts as system memory.
- **Where it would sit:** all on the GPUs when it fits there. Else, where the runtime can split (llama.cpp can, the
  page's runtime cannot) and the GPUs hold at least its cache, state and working memory, its weights between the GPUs
  and system memory: they fill what is left on the GPUs first, a mixture of experts like any other, and each token's
  reads are taken to split the same way. Else all in system memory.
- **How fast it would answer:** the bytes read for each token (the weights times the share of parameters active) over
  the memory bandwidth where they sit. A rung is too slow below 1.5 times the floor: 8 tokens a second on a desktop, 5
  on a phone, 15 on a server. Bandwidths not read are careful guesses: 40 GB/s for a desktop's or a phone's memory,
  200 GB/s for a GPU, 150 GB/s for a server's memory.
- **The pick:** the biggest rung the build can get that fits and is fast enough, under the ceiling the caller gives
  for where the runtime will place it (the page's are its own size limits, A model in this page above: 3.75 GB on a
  desktop's processor, none on its GPU, the smaller of 2 GB and 40% of memory on a phone). It is never above the cap a
  crash or a slow run set, and the cap never rises by itself (a damaged cap counts as the smallest rung). It then
  steps down once more for each step the caller asks.

What the rule picks, by its tests, from readings given to it (none of these machines was measured; bandwidths are the
defaults above unless given):

- A phone with 4 GB: the 0.8B. With 6 GB: the 2B. The latest iPhone (12 GB): the 4B.
- A laptop with 5 GiB of system memory available and no GPU: the 2B. With 11 GiB: the 4B.
- A desktop with 26 GiB available and no GPU: the 35B-A3B in system memory; the same with a GPU of 2 GiB free, split
  allowed: still the 35B-A3B in system memory.
- A PS5-Pro-class PC (15 GiB free on a 16 GB GPU, 2 GiB of it the city's, 26 GiB of system memory available): the
  35B-A3B split between the two. The same PC with no split and a 4 GiB ceiling: the 4B on the GPU.
- A server of 2 x 80 GB GPUs (158 GiB free, 2,000 GB/s) and 480 GiB available: the 397B-A17B split. With 4 or 8 x
  80 GB GPUs: the 397B-A17B all on the GPUs.

**Checks.**

- `modelLadder.test.ts` holds the record, the licence texts (each file's git blob id is the one Hugging Face lists)
  and the rule at its edges.
- The `model-ladder` workflow runs on a pull request that touches the ladder. It asks Hugging Face, at the pinned
  revisions, for every rung's file lists, every repository's information and every official repository's `LICENSE`,
  and checks every size, SHA-256 and licence text byte for byte (`tools/web/modelLadder.mjs check`). The same check
  holds three of the `NOTICE`'s statements about the repositories: it fails if an official repository has a NOTICE
  file at its root, if bartowski's has a licence or NOTICE file of its own at its root, or if either names a licence
  other than apache-2.0. It also fetches the two smallest rungs whole and hashes every byte.
- It passed on its first run in CI, on 28 November 2026: all 63 checks (every revision, size, SHA-256, licence blob
  id and licence text above, and those three statements) held against Hugging Face, and the 0.8B and the 2B, fetched
  whole, matched their pins.
- `siteLadder.test.ts` holds the builds' two pins to the two smallest rungs (file, size, SHA-256, repository, revision
  and name) and each pin's licence copy to the ladder's text byte for byte, with the blob id the rung records.

**Not verified:**

- That none of Qwen's repositories is gated, as the ladder above says: `tools/web/modelLadder.mjs check` does not
  test it.
- Every number in the rule against real hardware.
- That the runtimes the builds carry load the other six rungs. The two the builds use were run by CI on 16 December
  2026: the apps' runner (`native-llm.yml`) loaded the 0.8B on x86-64 Linux, arm64 Linux and Apple silicon and the 2B
  on x86-64 Linux and Apple silicon (its weights on the Metal GPU there), and the page's runtime (`site-model.yml`)
  loaded both in Chrome on the runner's processor, each answering in words.
- The working-memory and fixed-state figures, but for the two smallest rungs on the processor. When the page's
  runtime loaded them with 8,192 tokens of context, llama.cpp sized the cache at 96.00 MiB, as `kvBytes` gives, the
  fixed state at 19.27 MiB against the 19 MiB estimated, and its working memory at 25 to 28 MiB, far under the 512 MiB
  the rule sets aside (on a GPU it differs).

### The swarm orchestrator (`swarm`)

`08_Swarm/orchestrator.ts` is the orchestrator behind `swarm run <goal>`: a goal split over up to five roles, each a
step of a fixed chain (the coder reads the architect, the tester reads both, and so on), each step one prompt through
the operator tier's gated ask, so whichever provider is chosen answers it, only while someone tethered to you has the
role's skill, and the 14A screen sees it on the way in and out. Steps run one after another (the operator tier answers
one prompt at a time); a refusal, a lost tether, a server failure or `swarm stop` ends the run there, with everything
before it kept in the report. A server that does not answer counts as a failure even though the page's script stands
in for it everywhere else, and so does a model in this page that cannot run: canned text is not a role's work, so the
run stops at that step and says so (with `ask provider scripted` chosen on purpose, the script's answers are the run).
Each step is shown what the steps before it answered, sharing what is left of the prompt quota after its brief and the
goal: a short answer whole, a long one cut at a word boundary (at most 1,500 characters each) with a note of how much
was shown, so the last role always fits the quota. The roles are prompts, not separate agents with tools: the
orchestrator issues no script, proposes no action (an `ACTION:` line in a role's answer is text and runs nothing),
changes nothing in the city and writes no file. It answers in text, on the console, and a host can call the same
surface (`bridge.operator.swarm.run(goal)`) from a voice line.

- **The guardrails** (`02_Define_The_Rules/guardrails.ts`). Before a model is asked and again before its answer is
  used, each step passes six named invariants: `HumanOverrideSupreme` (a stopped run admits no step),
  `CapabilityTethered` (the capability gateway's own verdict, recorded), `ConductScreen14A` (the prompt and the answer
  pass the screen), `LoopbackOnly` (the answering provider's server is on this machine, or there is none: the script,
  or a model running in this page), `BudgetWithinQuota` (at most 8 steps, a goal of 600 characters, a prompt of 6,000,
  an answer of 12,000 and 24,576 tokens a run) and `ProvenanceChained` (the audit chain verifies before every step).
  Every one is a rule over text, settings and counts, applied the same way every time; `swarm guardrails` prints them.
  They are not a proof about a model, and they do not look inside one: the page carries no weights, and the one model
  the web copy serves beside it is run exactly as published, so there is nothing here to inspect or clamp. The
  screen is a lexicon, as it is for `ask`; the model's own judgement under the conduct core is the second layer.
- **The audit trail.** Every plan, step, answer, refusal, stop and end is an entry: its kind, the step and role,
  the SHA-256 of what went in and what came out, the hash of the exact system prompt the model was given, the
  invariants that refused it, and one line of note; each entry's hash is the SHA-256 of its canonical body followed
  by the hash before it, from a genesis of zeros (the same construction as the OS weight ledger). `swarm audit`
  prints the newest entries and walks the whole chain; a changed, dropped or reordered entry is named. The chain
  lives for the visit; nothing is transmitted.

### Speech (`say`)

`say rust: over here, by the lamp` has the person tethered to you who knows Rust say it aloud, from where they
stand. `09_Cognition/localSpeech.ts` speaks the JSON API that local open-weights speech servers commonly offer
(`POST /v1/audio/speech`: the text, a voice, optionally a model; WAV back). No speech engine, model or voice ships
with the product: you run your own server under its own licence, and the city works exactly the same without one.

- **Setting it up.** `say` alone shows the server (`http://localhost:8880` unless you change it with
  `say server <url>`), the voice, the model and the voices the server lists. Choose a voice with
  `say voice <name>`: voice names differ from one server to the next, so none is guessed. The model is sent only
  once you choose one (`say model <name>`); otherwise the server uses its own. The settings are kept in this
  browser's local storage.
- **Through the gateway.** A say is a task like a script or an ask. **Rejected**: nobody tethered has the skill,
  and the server never hears the text. **Authorized**: the first person it is bound to says it. The audio is
  decoded by the soundscape and played through its own HRTF voice at that person's head (1.6 m), and the voice
  follows them as they walk. The HUD shows `Speaking · agent N`. **Aborted (Spatial Tether Lost)**: walk away and
  the speech stops mid-word, in the state that lets them go. A request still downloading is cancelled. `say stop`
  cuts it off yourself. One utterance at a time; at most 1,200 characters.
- **Answers aloud.** `say auto on` has every whole answer to `ask` said by whoever gave it, through the gateway
  again. The answer stays on screen as it streamed until the speech is over.
- **When it cannot speak, it says why in one sentence:** no server answering, running but refusing this page
  (a page opened from a file sends the origin `null`), no such voice, not a speech server, the server's own
  failure, or the city's sound being off (`audio on`).
- **ElevenLabs, optional and off by default.** `say provider elevenlabs` switches the provider to ElevenLabs'
  text-to-speech API, spoken to through a gateway on this machine (`http://localhost:8090` unless `say server`
  says otherwise; an example is in `docs/zero-trust-audit.md`). The recommended setup keeps the key in the gateway, so
  the page holds none; `say key <key>` instead keeps one in this browser's local storage, sent only to that loopback
  gateway, shown masked everywhere (status, settings) and kept as dots in `history`; `say key none` clears it.
  `say voice <name or id>` picks the voice (a name is looked up first), `say model <id>` the model
  (`eleven_turbo_v2_5` unless you change it). `say provider local` goes back to the local server, whose settings are
  kept separately. A refused key, an unknown voice, an answer that is not audio or a gateway that is down each come
  back as one sentence.
- **Each agent their own voice.** A hired agent on your roster (see The character customizer) whose voice is a
  provider voice name speaks `say` in it; the provider's chosen voice is untouched.
- **What it cannot do.** It talks only to a loopback address, and any other is refused before anything is sent.
  It sends nothing unless you type `say` (or turn auto on), and no referrer. The engine holds no network code:
  it only decodes and places the audio App's client fetched (`SpeechOut` in `operator.ts`). Nothing from any
  speech server is bundled or linked, so its licence (some are GPL) does not reach this product.

### The swarm's memory

`08_Swarm/memory.ts` gives every pedestrian an episodic ledger, kept on this machine in the page's IndexedDB
(database `civic-simulation:swarm-memory`). A ledger is keyed by the world seed and the pedestrian's number, so
the same person in the same city remembers you however many times you ask them over. Each recruitment's serial
is written into its episodes, never used as the key.

- **What is remembered.** Being asked over and arriving (with the skills they brought); being let go, and why;
  every script, prompt, say and allowed city action (noted as a run: `city action: set the clock to 22:00`) they
  were bound to, with its outcome (Authorized, Rejected, Aborted), the prompt and the start of the answer. Each
  episode is one short line (at most 280 characters). A ledger keeps
  its newest 200 episodes in time order: a task is noted when it ends but placed where it began, so a say cut
  short by a release comes before it. A prompt the 14A screen refused, or one the model refused, is not noted.
- **Used in answers.** While someone is tethered, their ledger is loaded, and an `ask` bound to them carries
  their last six episodes into the system prompt, as their own recollection ("5 min ago: the operator asked you
  about Rust: …").
- **Reading and forgetting.** `memory` and `memory <agent>` read it at any time. `memory forget <agent>` and
  `memory forget all` (this city only) need the operator tier.
- **Where it stays.** Only this browser, on this machine: nothing is sent anywhere, and nothing reaches the
  physics worker. A browser that refuses storage keeps the memory for the visit only, and `memory` says so.
- **Hash-chained.** Every episode's hash is the SHA-256 of its canonical body followed by the hash of the episode
  before it (`02_Define_The_Rules/integrity.ts`, a dependency-free SHA-256 and HMAC checked against the standard
  vectors), from a root the ledger carries to a head it carries too. An episode edited, inserted or removed in
  storage breaks the chain where it happened: a prompt then carries only the episodes before the break, `memory`
  says `chain broken` and where, and `memory <agent>` marks the spot. An ask's episode records the SHA-256 of the
  exact system prompt the model was given, so an audit can prove what it saw. A `say` line the 14A screen kept
  unsaid is not noted either (before Phase 11 it was, and would have come back in the next prompt as "you said
  aloud: …").

#### What the swarm learns

The ledger is also a weight ledger (Phase 11.2). Each task episode records how it ended: an ask answered, cut at
the token limit, stopped by the operator, or failed by its server; a script that ran through or threw; a line said
to the end (`operator.ts taskOutcome`). From those outcomes every person keeps a few behavioural weights: per skill,
how work with it has gone (from −1 to +1), and whether answers have run long.

- **The rule.** Each outcome moves a weight a quarter of the way toward a fixed reward: answered +1 (and brevity
  toward 0), cut −0.25 (brevity toward +1), stopped −0.5 (brevity toward +1), a script that ran +1 and one that
  threw −0.5, a line said +0.5. A Rejected task never involved the person, an Aborted one ended with the tether
  rather than the work, a server's failure is the server's: none of them teach anything. An allowed city action
  teaches as a script does (+1 done, −0.5 failed); a refused or withdrawn one teaches nothing and is a moment only.
  Only the city's sixteen skill names are learned. A prompt the 14A screen refused, or the model refused, is never
  noted, so it never trains anyone.
- **Where it lives.** The weights are a pure fold of the outcomes over the episodes the chain verifies, from the
  weights the episodes dropped off the old end left behind (the ledger's base), so nothing is forgotten when a
  ledger passes 200 episodes. The fold's result is stored in the same IndexedDB row with a hash binding it to the
  chain's head, and on every read it is checked against a replay: `memory` says whether the stored copy matches
  the chain; one that does not is replaced by the replay. A broken chain stops the learning where it stops the
  recall.
- **How it reaches a prompt.** Only as at most three fixed sentences after what the person remembers ("learned:
  your work on Rust has gone well; keep to what worked", "learned: your work on Security was often cut short or
  stopped; be careful and brief there", "learned: your recent answers ran long; keep them short"), each at most
  160 characters and passed through the 14A screen. Every word is the file's own or a skill's name: nothing a model
  or a player wrote can reach a prompt this way, and the conduct core and the base reality always come first.
- **What it cannot change.** The conduct core, the three laws, the kernel and the host's source code. The
  learning changes data in this browser, and the data changes three optional sentences.
- **On the console.** `memory` prints each tethered person's weights under their line
  (`weights: Rust +0.90 (8), brevity +0.25 (4) (the stored copy matches the chain)`); `memory <agent>` ends with
  them and the sentences they produce; `memory forget` forgets what was learned with what was remembered.

### The here and now (short-term memory)

Beside the ledger, every pedestrian keeps a short-term memory for the visit (`08_Swarm/shortTerm.ts`): a ring of
the last three moments between them and you (who, what was said or done, where they stood, the time on the city's
clock), oldest dropped first, and a one-sentence account of their surroundings, read from the page's own copies
the moment a prompt starts ("Standing near The Spire in Lakefront Metro at 17:02, looking at a dark red car a few
steps away, with 2 people close by."). Both go to the end of the system prompt under one heading per person,
within a fixed budget (about 150 tokens), after what they remember from the ledger, so every provider (Claude,
Ollama, llama.cpp, the model in this page, and the cloud fallback) answers from that place and moment. An `ask` and its answer, a `say`,
a walk ping that waves someone over, and a city action you allowed, refused or withdrew are the moments kept.
Nothing of it is stored, and nothing reaches the
physics worker or the agents' sandboxed code. With no model backend answering (the gateway or the local server is
down), the person still answers in a few scripted sentences built from that same context
(`09_Cognition/scripted.ts`), marked as the script under its words and kept in neither memory; `ask` then shows a
`scripted` line counting those answers.

## The cinema camera

By default the city is filmed like a high-end cinema camera: 24 frames per second through a 180° shutter, a
variable ND filter, and a film response instead of a video tone curve. `?cinema=0` turns it off.

- **24 fps, decoupled.** Every animation frame still reads input, sends the physics worker its step request,
  drives the haptics, poses the head and feeds the audio, at the display's rate. Only culling, lighting and
  drawing wait for the pacer (`07_Execute_Actions/cinema.ts`), which picks the animation frame nearest each 1/24 s:
  - 60 Hz alternates holds of 2 and 3 refreshes (the 3:2 cadence); 120 and 144 Hz hold 5 and 6 evenly.
  - Browser timestamps are rounded (to 0.1 ms), and at 60 Hz every other frame falls exactly between two
    refreshes. A slow phase lock keeps frames off those ties, so the cadence doesn't stutter.
  - After a dropped frame or a stall, the cadence restarts rather than hurrying frames to catch up. No two
    frames are ever closer than 25 ms.
- **180° shutter (1/48 s).**
  - The scene pass writes a velocity buffer beside its colour:
    - the static city's motion comes from the camera alone;
    - the cars' from three.js's per-instance matrix history;
    - each pedestrian's from their own velocity;
    - the front-to-back sorted buildings' from the camera only, because their instance slots change.
  - The shutter (`shutter.ts`) scales that motion to exactly 1/48 s whatever the hold was, and reconstructs
    the blur with tile-based filters from the graphics literature (credited in `NOTICE.md`).
  - A moving car's smear spills over the street behind it, and a spinning wheel smears around its rim.
  - Seat changes, teleports, stalls and resizes are cuts: that frame has no blur.
- **ND filter and film response.**
  - After the lens effects (bloom, sun shafts, vignette) a neutral-density stage takes the exposure down with
    the light: none at night, 0.84 stops (ND 0.25) in daylight. These are the same numbers the direct render
    path uses.
  - The film curve then maps light to the screen: y = xⁿ/(xⁿ + σⁿ), n = 1.5. It is calibrated so mid-grey
    lands where ACES put it in daylight, so the city keeps its brightness.
  - Highlights roll off toward white and never clip.
  - Shadows keep detail: ACES clips everything more than about 6 stops under mid-grey to black, and the film
    keeps code values there.
- **HUD.** The stats panel shows `Camera 24 fps · 1/48 s shutter · ND 0.25` above `Input 60 Hz`. The console's
  `stats` and `sim` add a `camera` row.
- **What it costs.**
  - The picture is up to one frame period (41.7 ms) behind the input; input and physics are not.
  - The 3:2 cadence on a 60 Hz display judders, as film on a 60 Hz TV does.
  - The Minimal tier draws without the post chain, so it gets the pacing but no blur and no film curve (unless
    ghost view is on, which keeps the chain running).

Measured in headless Brave (AMD GCN-5 integrated GPU, 1280×720) against `?cinema=0` on the same build:
- **Frame rate:** 24.00 frames drawn per second, with animation frames at the display's full rate. The
  governor held Ultra, against High with `?cinema=0`, which also dropped frames.
- **Input:** a key reached the physics worker in the same 2–3 animation frames either way.
- **Motion blur:** a 115°/s head turn kept 33 % of the still frame's edge contrast, against 85 % without the
  camera.
- **Tone:** pixels crushed to black fell from 0.23 % to 0.03 %.

## Golden-hour volumetrics

On the Ultra and Peak tiers, the post chain adds screen-space sun shafts: the scene's depth marks the sky,
which is blurred radially toward the sun's screen position and added as in-scattered light before tone
mapping. The effect is strongest with the sun 2–15° up, fades as the sun leaves the frame, and sits
behind a uniform gate, so lower tiers pay nothing and a tier change never recompiles a pipeline. Stand on
a street looking west at 17:20 and the building rows cut the sun into shafts.

## Hardware (Universal HAL)

`04_Connect_Hardware/hal.ts` is one bus for four transports, and the rows of a headset session's input (see
Headsets). On start it silently re-opens every
device the browser granted before. Pairing a new device needs a user gesture, as browsers require:
run `hal pair …` in the console.

- **WebHID, DualSense and DualSense Edge.**
  - Brake pressure, including a First-Law stop, becomes the left trigger's resistance (the Feedback effect, from
    the top of the pull).
  - The throttle trigger stiffens while the kernel holds your car and snaps (a 30 Hz Vibration effect) at a thump,
    the instant the First Law takes the car or you stand on the brake; the motors rumble at the same moments, in the
    2.21-firmware vibration mode where the controller has it.
  - The lightbar is crimson on the road, amber while the kernel holds the car and white for the thump's instant; the
    player LEDs show the seat the controller drives (see Split screen; player 1 is the middle light), faded in as the
    console does it. A seat is kept when another controller unplugs; with one seat in play every controller is
    player 1; a controller whose pad the table has not seated shows no light. Over Bluetooth the seat is the
    controller's own decoded pad's; over USB it is the browser's pad of the same model, and two identical USB
    controllers, which no browser id tells apart, pair with their pads in order.
  - Over Bluetooth, where the driver decodes the input report itself, the DualSense Edge's back paddles reach the
    game: the left one latches a run, the right one pings. Over USB the browser's own pad carries the Edge, and it
    has no paddles.
  - Supported over USB (report 0x02, 47 bytes) and Bluetooth (report 0x31, 77 bytes with a sequence, a tag and
    CRC-32). The driver writes the trigger, motor, lightbar and player-LED fields of the common block as the Linux
    `hid-playstation` driver and open-source tools lay them out (the mute LED, LED brightness and power-save fields
    stay zero), and the seven named trigger effects (Off, Feedback, Detent, Vibration, Bow, Galloping, Machine) are
    pure writers any future control can use; HD haptics ride the controller's USB audio, not HID, and are not
    driven. Every byte is cross-checked in Node against those sources, **not yet verified on a physical controller**.
  - At open the host takes the lightbar from the pairing animation; trigger effects and motors are reset on exit,
    and stilled while the page is hidden.
  - In the Windows app the shell opens the controller itself (see The Windows app); the page's code is one and the
    same.
- **Web Serial and Web Bluetooth (Nordic UART Service).** These carry `HAL/1`, a line protocol for DIY
  dashboards:
  - The host sends `HELLO <name>/<version>` every 500 ms. The device answers `READY <device-name>`
    within 2 s.
  - The host then sends one JSON telemetry line at up to 10 Hz.
  - `PING` is answered with `PONG`. Serial runs at 115200 8N1; BLE writes go to RX `6e400002…` and
    the host listens on TX `6e400003…`.
- **Gamepad API.** Any standard-mapped controller works, no pairing needed; one without the standard mapping is read
  by position (see Controls), and its line in `hal` names the guess. With `?players`, a second, third and fourth pad
  each drive a player of their own (see Split screen); haptics stay one level for every pad.
- **Device profiles** (`04_Connect_Hardware/devices.ts`). Every input device resolves to one of seventeen profiles,
  never to none: DualSense and DualSense Edge over USB and over Bluetooth, the DualShock 4, the letters-layout pads of
  the two other console makers (A at the south button, or B there), Valve's pads and the Steam Deck, Logitech's F310
  and F710, any pad with the standard mapping, the three layouts a pad without it is read by (the kernel's order, four
  axes, stick only), a tracked headset controller, a gaze-and-pinch headset and a tracked hand, and `unknown`. The
  clues are tried in stages, each scoring its candidate, and the best wins: the USB vendor and product id and the bus
  (100, plus 5 when a bus-specific profile is matched on its bus; Chromium prints the ids in a pad's name, WebHID
  gives them outright; through the Gamepad API the bus is unknown, and the USB profile stands in and says so), a
  CRC-16/CCITT-FALSE fingerprint of the pad's name for an id that carries no numbers (80), the standard mapping (70),
  a headset source's own words (60; its target-ray mode, its hand, its gamepad's `xr-standard` mapping; no headset
  source has the standard mapping, so the two never meet), the layout the pad shows (40; the guess from its axis
  count until the mapper has watched it, at 35), and the fallback (0). `hal` prints each pad's profile with its score
  and how it was found, e.g. `[dualsense-bluetooth 105 (by id, bluetooth 054c:0ce6)]` or
  `[dualsense-usb 100 (by id, bus unknown, 054c:0ce6)]`; the glyph family the profile reports is the same
  `gamepad.ts` reports for the id, so a HUD hint and a `hal` line never disagree. The ids come from the Linux
  kernel's tables and have not been checked on a physical pad here; which browsers print a bare product name has
  not been checked either. The three headset profiles name a WebXR session's input sources (see Headsets).

Every API degrades silently where it is missing. Safari and Firefox have no WebHID, Web Serial or
Web Bluetooth.

## Robots (the joint bridge)

A robot's joints and the city's physics realm share one state, both ways (`docs/joint-bridge-spec.md`). A robot
announces a manifest (its links and joints, the URDF's own words) and sends frames of `q`, `q̇` and `τ`; the city
builds it a body in the physics realm (`07_Execute_Actions/articulated.ts`, a Rapier chain with a torque-impulse
servo at every movable joint, sized from the live subtree inertia) and shows it standing before you. In **twin**
mode the body follows the robot's frames, through a setpoint filter whose time constant and delay a calibration
measured. In **leader** mode the body is the setpoint: `robot set` moves a joint, the physics realm settles it, and
the body's own joints go out to the robot as setpoints, through the peripheral gate (`04_Connect_Hardware/
peripheralPolicy.ts`, now wired: an `ARM` / `ARMED` handshake the operator starts, a lease that breaks on the
operator lock, a 12 m tether, a hidden page or a Ring-0 panic, a 500 ms heartbeat watchdog, 20 setpoints a second at
most, each with a 200 ms time to live and the device's own rule to hold still when they stop). The robot's answers
(frames, acks, beats) come back the same way and stamp a round trip. **None of it has been run against a physical
robot or a real broker**: it is proved against fakes in Node, against a simulated arm the repository ships, and
against an MQTT broker the tests play; the serial, Bluetooth, relay and Sparkplug doors are written to their
specifications and unverified on hardware. Nothing opens at boot: a robot arrives only through a door you open.

- **Three doors.** A HAL/1 device over Web Serial or Bluetooth LE (`hal pair serial|ble`) adds `CAPS`, `JOINTS`,
  `JS`, `JA`, `ARMED`, `BEAT` and `DISARM` lines to the line protocol and takes `ARM`, `DISARM` and `JT` back (24 joints
  at most on a line, 10 setpoints a second over Bluetooth); a loopback relay on this machine
  (`src/10_Network/robotRelay.node.ts`, `npm run serve:robots`) takes the page on one WebSocket and robots as peers
  on another, judges every setpoint a second time (a rising sequence, finite numbers, the manifest's lengths, `issuedAt`
  within its time to live by the relay's wall clock, 25 a second), arms a robot for one page connection at a time and
  disarms it when that page goes; and, with `ROBOT_MQTT=mqtt://127.0.0.1:1883`, the same relay is a Sparkplug B host
  application (`sparkplugHost.node.ts`: a clean session with a retained `STATE` will, `NBIRTH` / `DBIRTH` / `DDATA`
  read by alias with a rebirth asked on a sequence gap, `DCMD` for the setpoints and the arm, `NDEATH` taking the
  node's robots). Robot ids say the door: `hal:<device>`, `ws:<n>`, `<group>/<node>/<device>`, `sim:<name>`.
- **The console.** `robot` lists every robot (door, mode, joints, state); `robot demo` keeps the built-in three-joint
  arm as `sim:demo`, `robot urdf <url> [name]` reads a URDF file served on this machine as `sim:<name>`; `robot spawn
  <id> [x z]` puts the body in the realm (two metres before you when no place is given), `robot mode <id>
  twin|leader|watch|sim`, `robot set <id> <joint> <q>`, `robot arm <id>` / `robot disarm <id>`, `robot calibrate <id>
  <joint>` (a hold, then one small step toward the farther limit; the fitted dead time less the measured return trip
  and the fitted time constant become the twin's delay and filter), `robot fit <id> <joint>` (the same step fitted
  twice, as a first-order lag and as a second-order system; the twin takes the second only when it lowers the error a
  tenth, as a reference actuator on that joint), `robot shape <id> <seed>` / `robot shape <id> off` / `robot shape
  <id>` (the body re-spawned where it stood from a randomized domain, the plain body back, or the domain's table),
  `robot cell` / `robot cell <kind> <station>` (the stations of every room and the workstation cell each kind gets, or
  that cell's robot spawned at the station), `robot remove <id>`, `robot relay <ws url> <token>` / `robot relay off`.
  The relay, a spawn, a cell, a shape, a URDF read, arming, calibrating and fitting are the operator's (`operator
  unlock`); the list, the demo, a mode, a setpoint, a disarm, a remove, the relay's status or its off, the stations'
  list and a domain's table run at any time, so a stop is never locked. The HUD shows `Robots · n` with the armed count while any robot is
  known, and the namespace carries the count under `Hardware/Bus/robots`.
- **Actuator shaping and domain randomization** (`04_Connect_Hardware/actuatorFit.ts`). A policy trained in the city
  transfers only if the city's actuators answer like real ones and the training saw their spread. `robot fit` fits a
  joint's step as a second-order system with dead time (ω, ζ, the closed forms) as well as the first-order lag, and
  Occam picks: the second-order model only when its error is a tenth lower. A second-order choice runs in the realm as
  that joint's reference actuator (a spring and damper toward the delayed setpoint, ω clamped to 60 rad/s, stepped so
  it stays bounded at 60 Hz) and the servo tracks it. `robot shape <id> <seed>` draws a domain from the seed alone:
  every link's mass within ±20 % and its inertia within ±30 % at the same mass, a Coulomb friction of up to 5 % of
  each joint's effort cap with stiction one to two times that and a viscous term costing at most a tenth of the effort
  at the speed cap, and each joint's shaping jittered (ω and ζ ±25 %, up to a step more delay). The realm applies the
  friction about each joint after the servo, never more than would stop it in the step and never over the cap, and
  stiction holds a still joint until the servo asks more. The same seed is the same body on any machine.
- **Workstation cells** (`04_Connect_Hardware/cells.ts`). Each kind of workplace has a cell: a six-joint arm in the
  robotics lab, the kitchen and the fleet bay; a two-axis gantry in the warehouse, the micro-fab and the greenhouse; a
  vibration table in the acoustics lab; a gait belt in the gait lab; a console with no robot everywhere else (and for
  any kind the table does not know). `robot cell` lists every station with its cell; `robot cell roboticsLab 0` spawns
  `sim:roboticsLab-0` at that station, facing the way the station faces, a sim robot like any other. Any manifest can
  be written back out as URDF (`toUrdf`) that the URDF reader reads to the same manifest.
- **Trying it with nothing attached.** In the console: `robot demo`, `robot spawn sim:demo`, `robot set sim:demo elbow
  1`, then `operator unlock`, `robot arm sim:demo`, `robot calibrate sim:demo elbow`: the realm is the robot, so the
  calibration measures the servo itself. With the relay: `ROBOT_PRINT_TOKEN=1 npm run serve:robots` prints the port and
  the two tokens (a token in a log is a credential, so nothing is printed without that flag; set `ROBOT_SECRET`, 16
  characters or more, to keep tokens across restarts); `node tools/robot/sim-arm.mjs ws://127.0.0.1:8790/robot <robot
  token> [--tau-ms 120] [--delay-ms 0] [--hz 50]` is a robot peer that follows setpoints as a first-order lag and
  keeps the device rule (it holds still 500 ms after the last admitted setpoint, and on a `DISARM`); in the page,
  `robot relay ws://127.0.0.1:8790/ <page token>` lists it as `ws:1`, and `robot spawn ws:1`, `robot mode ws:1
  leader`, `robot arm ws:1`, `robot calibrate ws:1 elbow` run the whole gate against it. Type `robot arm ws:1` twice the
  first time: a robot that is not `sim:` may be a real machine, so the first answer is a caution and nothing is sent.
  `tools/robot/ros2_bridge.py`
  is an example of a ROS 2 peer (`JointState` in, a forward position command out); it has not been run here.
- **What it is not.** The bodies are a chain of capsules, boxes and cylinders from the manifest's shapes, not meshes;
  a mimic joint, a floating or planar joint and a robot of more than 64 joints or 32 links are refused; the page
  never opens a socket off this machine, so a remote robot or a remote broker reaches the city only through the
  relay running on it; the realm's 60 Hz loop stays the realm's: a robot is placed into it and never changes its step.
  The second-order fit, the reference actuator, the friction and the domain are proved against plants of known
  numbers and against Rapier, never against a physical actuator; inertia is randomized as one scale on the shape's
  own tensor (a URDF's full tensor is not read).
  The limits and the open points are listed in the specification's §8.

## Autoscaling

A quality governor (`05_Observe_Environment/governor.ts`), fed from the `requestAnimationFrame` loop,
holds the frame rate between 60 and 90 FPS, from high-end desktop GPUs down to flagship phones, in a browser tab
or a native shell. Under the cinema camera it also holds the camera's 24 frames a second. It works silently: there
are no toasts and no settings menu, and the console's `quality` command is the only manual control. While
`render off` holds the screen, the governor holds its tier: frames without a draw would read as cheap.

- **Starting tier:** a device profile (adapter, touch, cores, memory) picks the starting tier. Phones start on Minimal
  or Low and are capped at Medium in auto mode; a lite profile (an entry-level phone GPU, below) starts on Lite and is
  capped at Minimal.
- **Tiers:** there are seven: Lite (tier -1, reached automatically only on a lite profile, or pinned by hand), Minimal
  to Ultra, and Peak (tier 5, reached automatically only on a big GPU that reports its own timings, below, or pinned
  by hand). They scale render resolution, shadows (their map, their reach and their softness: Sun shadows), post-processing, the lit street lamps (the
  nearest to you after dark: 32 on Minimal to 384 on Peak, none on Lite; Night lighting), how far Lakefront Metro's
  lamps, trees and signal poles are drawn (160 m on Lite, 220, 260, 320, 400 and 480 m from Minimal to Ultra, 520 m on
  Peak; the city's are always drawn), how many streams of code fall round you in rain mode (256 on Lite, 384 to 6,144
  from Minimal to Ultra, 12,288 on Peak; Rain mode), and the crowd's LOD
  distance, near radius, draw distance and **density**. Density is a stable per-agent hash, so the same people stay
  visible.
- **Stepping down:** when FPS stays below 60 for more than 2 s (with 5 % vsync tolerance, so a clean
  60 Hz display never trips it), the governor steps down one tier. That thins the crowd's drawn
  InstancedMesh count and lowers the procedural texture resolution (256 → 192 → 128 → 64). Textures are
  pre-baked and swapped, so no shader recompiles and no frame hitch.
- **Stepping up:** only after several seconds of headroom, with cooldowns and backoff so it never
  oscillates. Both render paths are compiled during the boot splash, so a later tier change never
  compiles a pipeline mid-game.
- **Floor and ceiling:** in auto mode phones are capped at Medium and a lite profile at Minimal; the browser exposes
  no thermal state, so frame time is the proxy. Ultra and Peak add the volumetrics and the ambient occlusion. Sloane's fixes for heat, battery or
  a slow frame ("my phone is hot", "it's laggy") pin Low at most and never raise the tier: a device already below Low
  stays where it is. A slow frame named on Peak ("it lags on peak settings") pins Ultra at most from the console's
  `goal`; in the card Sloane first asks whether the lag is steady: hitches hand the tier back to auto, and a steady lag
  pins Low if you put a steady frame rate first (auto if you keep the detail).
- **While the model in this page works** (A model in this page), the governor is held under a cap (`hold()`): Low on a
  computer whose GPU is integrated, Minimal on a phone, Lite on a lite profile, and nothing lower on a discrete GPU,
  except that Peak comes down to Ultra while the model is on the GPU; with the model on the processor of a discrete
  card's computer Peak stays. An Apple chip at Peak comes down to Low like any integrated GPU. A tier above the cap
  drops to it at once, probes stop at it (and never go into Peak under a hold), and a step down under the hold is
  taken but not remembered against the tier (the device is busy with the model, not too slow for the tier). The
  release returns the tier from before with the usual cooldown, except where the hold took Peak away: then it returns
  Ultra, and Peak is earned back after a quiet spell. The release comes a second after the model lets go
  (`09_Cognition/pageMind.ts HOLD_GRACE_MS`, for the model in this page and the one the app runs), and a model that
  takes the hold again within it keeps it: the console's ask that puts a try set aside to the model again (An answer
  in words) holds the city once and lets it go once. A manual tier is left alone; the snapshot's quality carries
  `held` while the cap is on.
- **Under the cinema camera:** the governor still reads every animation frame, so it keeps input and physics
  at the display's rate. Only 24 of those frames a second are drawn, so each drawn frame gets more GPU time, and
  the governor usually settles a tier or two higher than it does with `?cinema=0`. Two rules are specific to it:
  - The animation frames are held at the 60 FPS floor whatever the display. A 120 or 144 Hz display does not buy
    extra input frames with fidelity, since the camera shows 24.
  - The camera's own frames are counted, in half-second slices. Short of 90 % of them in every slice for more
    than 2 s (two frames missed in each) steps down one tier, even while the animation frames look fine. A step up
    waits until the camera has presented 97 % of its frames for 5 s.
- **Where it runs.** A native shell (a Tauri v2 window, whose WebView2 on Windows 11 is desktop Chromium) is
  recognised by what Tauri injects, and the snapshot says so (`process.host`). It profiles as the desktop it is:
  a high-end GPU starts on Ultra with the full crowd. Stock Chrome, Edge and WebView2 report a GPU's vendor and
  architecture but not its name, so an AMD card starts on High there (it cannot be told from an integrated chip of
  its architecture) and the first probe takes it to Ultra about 6 s after boot.
- **Peak, above Ultra.** Tier 5, outside the tier table like Lite, so every other tier number stays as it was.
  - **What it adds.** Ultra drawn at 1.25 times the resolution on each side, about 1.56 times the pixels (smoother
    edges), Ultra's sun shadows (the same two 4096-texel cascades out to the same 240 m: a farther reach would stretch
    the near cascade and make the shadows nearest you coarser than Ultra's) with a wider sixteen-tap penumbra, the
    ambient occlusion looking at 16 places around each pixel instead of 12, and full-detail people out to 90 m
    instead of 45. The shadow atlas is Ultra's (about 256 MB of graphics memory either
    way); the larger picture takes about 45 MB more at 1080p (about 190 MB at 4K),
    given back when the tier comes down. The picture
    is never made larger than the graphics card's largest texture, which also keeps `?scale=2` working on a very wide
    window at any tier.
  - **Which computers try it by themselves.** Desktops and laptops with a separate graphics card of any make, or an
    Apple computer's chip, with at least 8 cores and, where the browser says, at least 8 GB of memory. Phones and the
    lite profile never do. It also needs a browser that gives the page the GPU's own timings (WebGPU timestamp
    queries). Without them the governor stops at Ultra. Safari, for one, gives none.
  - **How it decides.** Under the cinema camera the frame rate cannot show spare power, so the governor reads how long
    the GPU spends drawing each frame. It tries Peak only after 5 s on Ultra in which nine frames in ten took at most
    5 ms of the GPU (30 % of a 60 FPS frame; less when `?fps` or a fast display without the camera asks for more
    frames). On Peak, half the frames taking more than 13.3 ms (80 %) for 2 s, or the frame rate or the camera falling
    behind, bring it back to Ultra.
  - **When it comes down.** After a quick failure, the next try needs a GPU time a quarter lower than the one that let
    it in, and the usual wait applies (40 s, then longer). After the third time in a visit, Peak stays off until the
    page is reloaded.
  - **In the console.** In auto on Ultra or Peak, `quality` ends with the GPU time against the limit
    (`peak 3.1/5.0 ms`) or `peak off`.
  - **By hand.** `quality peak` or `quality 5` pins Peak on any computer. On one without a big GPU it can run out of
    graphics memory, and a reload goes back to auto. With the Linux launcher, `crimson-noir-agent-city peak=1` (or
    `nix run … -- peak=1`) adds `?peak=1`. A console-class AMD chip that reports itself as integrated graphics is not
    picked by itself: give it `?peak=1`. In a browser, add `?peak=1` to the address.
  - **Agents and Sloane.** Agents cannot ask for it, and no goal sets it. When a goal names Peak ("peak quality",
    "beyond ultra", "can you turn on peak graphics?", "peak graphics and no traffic"), Sloane asks first: "Peak takes
    a big graphics card: it draws every frame at a higher resolution than Ultra. Set Peak, or keep to Ultra at most?" The rest of
    the goal reads as it would without Peak, so "peak graphics and no traffic" still clears the roads. The console's
    `goal`, which asks nothing, leaves the quality as it is; `quality peak` pins Peak there. "Best" and "max" still
    mean Ultra. A no, a turn-down, another tier or a complaint about its cost in the goal ("i don't want peak
    graphics", "turn off peak graphics", "ultra instead of peak graphics", "peak graphics is too heavy", "i prefer the
    light to peak graphics", "cancel peak graphics") lowers the quality to Ultra at most without asking, and a lower
    tier or auto named beside it stands ("peak graphics, medium please"). A heat or battery complaint ("hot on peak
    graphics") gets that complaint's own fix. To her question, the Set Peak chip, or Peak by any of its names typed
    with words like "please" or "yes" ("peak please", "yes, set peak", "beyond ultra", "peak, not ultra", "higher than
    ultra"), sets Peak; Ultra at most, a no or a complaint gives Ultra at most; a lower tier or auto you name stands
    ("medium", "auto"); anything else ("yes", "higher", "peak?", "is it worth it") leaves the quality as it is. "Peak"
    in another sense ("sun at its peak, graphics on ultra") reads as it did before Peak. In the card, an answer to any
    of her other questions that names Peak counts as it would in the goal, and with Peak set, a turn-down ("no peak",
    "cancel peak", "turn down the graphics", "my card only has 4gb", and to a question about the picture "lower
    please"; "changed my mind" right after Set Peak), a slow frame, heat or another tier named in any answer ("the
    light, on ultra", or "reduce the quality" for Low) brings it down; "max graphics" keeps it.
  - **Tried so far.** Only in headless Chromium on the software adapter: with a faked RTX 5090 (the browser smoke's
    `peak` scenario), and pinned for a few frames in the `ultra` scenario, also in the Nix package's Chromium. Not
    measured on a real big GPU.
- **Hardware classes.** Beside the tiers, which move, the engine decides once at boot which of three machines it is
  on (`classifyHardware`), from the same device profile and the WebGPU adapter's limits (what one storage buffer
  binding and one buffer may hold, read from the adapter itself, since the page's device is made with the defaults):
  - a **phone**: any phone or tablet, and any lite profile (so `?lite=1` on a desktop sizes it as a phone);
  - a **workstation**: a computer that would try Peak by itself (a separate graphics card or an Apple chip, 8 cores,
    8 GB where the browser says), whose adapter binds at least 512 MiB in one storage buffer and makes a 1 GiB buffer.
    Every desktop card and Apple chip reports far more; a software rasterizer, or a driver that reports WebGPU's bare
    defaults (128 and 256 MiB), is a desktop whatever the machine claims. `?peak=1` is the operator's word and skips
    that check; `?peak=0` makes a desktop of it;
  - a **desktop**: everything else, including a browser that says nothing of the machine.

  The class changes no tier rule (a workstation's automatic range reaches Peak exactly as before, on the GPU's own
  timings) and moves nothing after boot. A browser cannot tell a 16 GB machine from a 32 GB one (`deviceMemory` stops
  at 8) or a 10 TFLOPS card from a 60 TFLOPS one by its adapter line, so what separates a workstation that merely
  starts on Ultra from one that holds Peak is Peak itself, earned on measured GPU time. The class rides on the
  governor's state (`quality.hardware` in the snapshot, `~/…/Quality/Cell/Governor/hardware` in the namespace), and
  the console's `hardware` names it.
- **How many pedestrians (lanes).** Unless `?crowd` says, the class decides at boot: 32,768 on a workstation, 14,000
  on a desktop, 8,000 on a phone; 5,000 wherever the profile starts on Minimal (the weakest GPUs and software
  rasterizers, whatever the class), and 2,500 on a lite profile. Each pedestrian is one lane of the crowd's structure-
  of-arrays buffers (its largest, the 64-byte brain, is one storage binding), and the count never exceeds what the
  adapter binds in one buffer or the realm's range of 256 to 60,000 (`?crowd` is clamped the same way). The
  simulation's size is fixed for the session (the GPU buffers are sized for it). The tiers then scale how many are
  drawn. The 60,000 top is the realm's own: the 131,072 lanes a console-class PC was asked to carry would need the
  crowd's spatial grid, its readback and its draw resized, and a real big GPU to measure them on, so it is not raised
  here; a workstation's 32,768 is under the 60,000 an integrated GPU was measured to carry at Low, below, and is
  itself unmeasured on a real workstation.
- **The `hardware` command.** Six rows: the class with the profile that gave it and the automatic range; the adapter
  line; its limits (binding, buffer, the widest workgroup and its invocations); the lanes simulated, the class's
  default and the adapter's ceiling; the frame times of the governor's own window, the newest 5 s of recorded frames
  (p50, p95 and p99, with how many frames they stand on); and what the browser said of the machine (threads, memory
  as reported, browser tab or native shell). The percentiles come from the same ring the governor judges by: start-up
  frames are not in it, a run of hitches is held at 250 ms as the ring holds them, and a lone hitch is not in it at
  all. `stats` and `sim` show the HUD clock's p95 and p99 of the last 256 frames beside the mean.
- **The lite profile and the Lite tier.** Entry-level phone GPUs get a profile of their own: any phone whose adapter
  is ARM Bifrost or Midgard (a Mali-G52 reads `arm / bifrost` in Chrome, and so does an older flagship's Mali-G76,
  since Chrome names only the architecture), Imagination PowerVR Rogue, Furian or B-Series (Dawn: `img-tec / rogue`; a
  bare `img-tec` only on 4 GB or less, so a D-Series is not lite), or Adreno 5xx and older, and any phone that reports
  2 GB of memory or less. Valhall and Immortalis, Adreno 6xx and newer, Xclipse, iPhones, desktops, laptops, the
  native shell and software rasterizers keep their profiles. A lite profile:
  - starts on **Lite**, tier -1, below Minimal: half the base pixel ratio's edge, no shadows or post, and a smaller
    crowd draw spent nearby (everyone within 45 m, detailed bodies within 8 m, nobody beyond: no lottery, so nobody
    appears from nothing a few metres off). Its automatic range is Lite to Minimal, so it never reaches a tier that
    needs post or shadows, and on Minimal it keeps Lite's crowd (a step up adds pixels, not people far off in place of
    people near);
  - simulates 2,500 pedestrians and 12 cars unless `?crowd` or `?cars` says (a region's street window still caps the
    cars);
  - boots a lighter city, decided before anything compiles: the post chain capped off as with `?post=0` and never
    drawn at boot (so its passes and the velocity copies of every material are never compiled), no lamp point lights
    (the lamp heads and the ground's lamp pools still glow), a 64² environment probe baked once a game hour instead
    of 256² every 12 game minutes, a cloudless sky, coarser tree canopies and signal lenses (about half the street
    furniture's triangles), and a building re-sort every 24 m instead of 6 m;
  - gives the physics realm no street-furniture sensors (nothing there queries them; the page keeps the furniture for
    drawing, contact, the dissolve and ghost view), no balance machine, and no scheduled craft (nothing draws them
    yet). The physics rate and its substeps are unchanged.

  `?lite=1` forces the profile on any device and `?lite=0` turns it off. `?quality=-1` (or `lite`, and the console's
  `quality -1` or `quality lite`) pins the Lite tier on any device without the rest of the profile. The HUD shows the
  tier as Lite, and the console's quality line (`quality`, `stats`, `sim`) ends with `lite profile` on a lite profile.
  A lite page runs 12 cars by default, so it names a different world from a default network room's 36; join one with
  `?cars=36`. The room refuses the smaller fleet without a reply, so the console's `net join` ends in a join timeout,
  and on a lite page that kept its default fleet the line says so and names `?cars=36`. Tried so far only in headless
  Chromium on SwiftShader with a faked Mali-G52 adapter (the browser smoke's `lite` scenario): the faked phone booted
  on Lite with 2,500 pedestrians and 12 cars, drew frames, and its page compiled 31 render pipelines, none of them the
  post chain's; the same phone with `?lite=0` compiled 94, 37 of them the post chain's colour-and-velocity passes. Not
  tried on a real Mali phone: its boot time and frame rate are not measured.

**The two ends of the range.** `docs/autoscaler/README.md` drives the governor as a flagship phone (Safari 26, 120 Hz,
touch) and as a console-class desktop (16 threads, a 10 TFLOPS GPU, 4K at 60 Hz or 144 Hz, tab and native shell)
through overload, heat, recovery, the camera's rules, pinned tiers and noise, with every tier path in
`docs/autoscaler/phone.csv` and `desktop.csv` (`governorPhone.test.ts`, `governorDesktop.test.ts`). It is the
governor's logic on synthetic frames: this machine's headless WebGPU loses its device at boot, so no real GPU was
measured for it. The phone starts on Low, reaches Medium in 5.9 s and never goes higher; the desktop starts on Ultra
and walks an overload down to Minimal one tier about every 3.9 s, then climbs back with its back-offs.

Under a deliberate overload (60,000 pedestrians at 2× resolution) in headless Brave, it held for 5.5 s,
then stepped from High to Minimal. Drawn pedestrians fell from 17,345 to 615 and the texture from 256
to 64.

Under the cinema camera, measured in headless Brave on this machine (AMD integrated GPU):
- **At the defaults over 150 s:** Ultra at 24.0 presented frames a second. For about 25 s the machine slowed (the
  crowd's GPU round trip rose about 25×; it does this in every build here, the old ones included). The governor
  stepped down to Low within about 10 s, on the camera's rule and then on the 60 FPS rule, and the camera was
  back at 24 at Low. When the slowdown passed, it probed back up one tier at a time and held Ultra at 24 again.
- **With 60,000 pedestrians at 2× pixels:** it stepped down one tier at a time on the camera's rule, and Low held
  22–24 presented frames for about 30 s. When the machine slowed, only a smaller crowd could help: the crowd's
  simulation does not scale with the tiers.

## Spatial audio

`07_Execute_Actions/audio.ts` is a procedural Web Audio soundscape with no audio files and
HRTF-panned sources:
- **Cars:** the nearest cars are voiced, each with its own kind's powertrain (an engine's note at its nose, the
  exhaust at its tips, a motor's or a turbocharger's whine, tyre noise and a squeal when it slides), through its own
  gearbox, with Doppler; a parked car is silent until its door shuts and its starter turns (see Vehicles, Car sound).
- **Crowd:** a murmur on the sidewalks scales with crowd density and daylight.
- **The city's air:** the roar of the traffic too far off to be given a voice, which a street is never without. One
  rendered loop of low noise (90 to 900 Hz, eight seconds, swelling slowly, closed without a click) played by two
  beds at different rates, one to the east of your head and one to the west, so turning your head turns the city.
  It plays from the moment the sound starts, at half its level by night, and a cabin muffles it with the rest of
  the street. It is the ground the other sounds stand on: `audio` does not count it among its voices and it has
  no caption. Before it, a street with no car near was silent.
- **Walk signals:** an accessible walk-signal tone plays at the nearest intersection during a walk
  phase: a cuckoo for north–south, a chirp for east–west.
- **Driving:** inside a car, the exterior is muffled, and so is a voice in the street; one in the car, or in your ear,
  is not.
- **Recruits:** a short two-note cue plays where someone you asked over stands.
- **Pings:** a short two-note cue (C6, G6) plays where a ping landed, on the recruitment cue's voices.
- **Speech:** what a tethered person says (`say`) comes from their head, and follows them as they walk.
- **Rooms** (`07_Execute_Actions/acoustics.ts`). Every voice is placed in the room it is said from. There are no
  interiors, so a room is the street canyon, the crossing's clear square or the open ground a listener or a speaker
  stands on, bounded by the nearest building faces of the physics realm's own geometry: four axis probes over the
  city's boxes, found again when the head crosses into another 2 m cell (a face beyond 120 m does not count, and
  nothing within 20 m is the open). One convolver carries the room's tail, fed by a send per sound group. Its
  reverberation time is Sabine's formula with the open sky as a fully absorbent ceiling, clamped to 0.08–2.2 s: a
  three-storey street rings for about 0.7 s, a tower canyon longer, the pier and the park barely at all. The
  impulse response is rendered, not loaded: deterministic noise under an exact exp(−6.908·t/rt60) envelope
  (−60 dB at rt60), 12 ms of predelay, the highs fading first, scaled to unit energy so the send alone sets
  wetness. Rooms are bucketed to 5 m, so it is re-rendered only when the room really changes, and swapped behind
  silent sends. Near voices are dry and far voices wet, which is what tells the ear the size of the space. The
  impulse is rendered at the audio context's own sample rate: a convolver takes a buffer at that rate and no other
  (every looped sound here is made at 24 kHz and resampled by its source, which a convolver will not do), and one
  that refuses its impulse all the same costs the room, never the rest of the sound.
- **Walls and eavesdropping.** A voice heard through a building loses level and highs by a wall table
  (`transmissionLoss`: masonry is number for number the occlusion the speech voice has always had; glass is
  lighter), and one heard from another street is halved again but never silent (`eavesdrop`), so you can listen
  in round a corner. Browsers without a `ConvolverNode` get the dry graph. A region's walls live in the physics
  worker, so every voice there is dry. A car is not a voice in a room: what a building does to its sound is a
  shadow with a depth (see Vehicles, Car sound, Behind the buildings).
- **Loud enough to hear, and no louder** (`audio.ts` `LEVEL`, `AIR`, `Soundscape.level`). A street is tens of
  decibels quieter than a cabin with its engine running, and a loudspeaker has no such range to give. Until
  2026-12-24 the city on foot reached the output about 54 dB under full level, which no phone plays and few rooms
  let through; the voicing that cured that was too loud for its first listener, who said so on 2026-12-26. Between
  the city's sounds and the volume stands a leveller, a compressor that always works (from 60 dB under full level),
  gently (2.5 to 1) and slowly (50 ms in, 0.8 s out): it brings the street up and the engine down as an ear settles
  into a place, and a walk signal no longer pushes the whole street down at every chirp, as it did under the 4 to 1
  one before. The volume comes after it, so half the volume is 12 dB less of whatever plays; it used to come before,
  where the leveller gave most of that back (half the volume took 3 dB off a drive). A phone's or a tablet's own
  speaker plays next to nothing under a few hundred hertz, so there (Android and iOS; `?speaker=small` anywhere) the
  lows under 110 Hz are taken off before the leveller, which would otherwise hold everything down for a rumble
  nobody hears, and the result comes out 3 to 4 dB louder than elsewhere; `?speaker=full` is for headphones on a
  phone. Six speakers share one leveller: it listens to the city folded into two channels, unheard, and what it takes
  off is taken off all six alike. The first press brings the city up over about a second, not at once. Measured as
  broadcasters measure loudness (ITU-R BS.1770, over 0.4 s, in LUFS), on frames logged from the running page and
  rendered offline in Chrome, at the volume the city starts with; in brackets, what it was before:

  | | A quiet street | Eight cars passing: the middle, the loudest | Idling at the wheel | Driving flat out |
  |---|---|---|---|---|
  | Headphones and full speakers | −31 (−23) | −25, −18 (−19, −14) | −28 (−18) | −19 (−12) |
  | A phone's own speaker | −28 (−17) | −22, −13 (−13, −9) | −25 (−12) | −15 (−8) |
  | Six speakers | −31 (−27) | −27, −21 (to −8) | −29 (−18) | −18 (−3) |

  For scale: a broadcast programme sits at −23 (EBU R 128), and recommendations from within the game industry run from
  −24 to −23 for a console at home and from −18 to −16 for something held in the hand. `audio` in the console prints
  the page's own meter, which reads what leaves the limiter (`output -36 dB (peak -24)` in a quiet street), whenever
  the sound runs, and on every change the browser job turns the sound on in its `desktop` and `lite` scenarios and
  fails unless the mean of twelve readings is 42 dB under full level or more (`tools/browser/smoke.mjs` `soundHeard`):
  the state alone is not taken for sound. What it is not: heard by a person from here. The numbers are a headless
  browser's; how it sounds on a given speaker is that speaker's owner's to say.
- **Smooth on a slow page** (`audio.ts` `Knob`, `PACE`, `SoundClock`). Every level, place and rev is set by the loop
  that draws the picture, so a page that draws five frames a second sets them five times a second. A value that closes
  in on the next one is there in a tenth of a second and then waits: a stair in every sound at once, and a city that
  stutters along with its picture. Where passes come slower than 45 a second a value now goes in a straight line that
  arrives as the next pass is due, and the next line starts where that one ends. Places go in lines at every pace, the
  listener's too, so a sound that rides along keeps its distance: Chromium works a glide on a parameter it reads once
  a block out step by step, one step a read, and the listener's is read once for every panner. The time that passed is
  taken from the sound's own clock, bridged by the wall's between two buffers of a steady output. Firefox gives its
  listener no parameters, only a call that sets it at once, so there every sound is placed against the head instead
  (as on a split screen), and its panners move smoothly. Measured on a drive at five frames a second: the engine's
  note stands still for 18 % of the time, where it stood for 36 % (at sixty frames it is 20 %, between two blocks).
- **Light enough to play** (`audio.ts` `GRADES`, `WATCH`; `speakers.ts` `soundGrade`). A browser works a page's sound
  out on one thread, a few milliseconds ahead of the speaker, and what comes too late is a gap. The city took 21 to
  27 % of a server's 2.3 GHz core. A phone's small cores have less than that to give: with the page's sound held to a
  quarter of such a core, on a walk, Chrome counted 378 gaps, more than half of the walk silent, while the state read
  `running` and the meter a good level. Most of it was work nobody could hear. A panner's six parameters must all be
  read once a block, or Chromium works the panner out again for every sample while anything moves, and the three that
  say which way a source faces had been left as they come (seven times the work of a panner that follows a head,
  seventeen of one that weighs left against right); the same goes for a filter's four; and a voice with no car now
  leaves the graph instead of being silent in it. All of the sound takes 6 to 9 % now in Chrome; in Firefox it takes
  what it took, 13 to 17 %. Android starts with a `light`
  grade of it, 3 to 5 %: three cars with a voice instead of five, two beds of the crowd instead of four, no echoes off
  the facades, a room's tail of 0.45 s at most in one channel, and on its own speaker sounds weighed left against
  right, since such a speaker cannot play what a head's filtering adds. Any other device starts with all of it, and
  one that turns out to lose sound is given less as it plays: every second the lost time is read (the browser's own
  count where it keeps one, the sound's clock held against the wall's elsewhere), and 30 ms or more twice running
  takes it a grade down, to `light` and then to `least` (two cars, one bed, no room), fading what goes. It does not
  come back up until the page is loaded again. `?sound=full`, `?sound=light` and `?sound=least` choose the start,
  `audio` in the console names the grade when it is not the whole, and the sound check's report always does.
- **Room for a voice** (`audio.ts` `ASIDE`, `Soundscape.makeRoom`). While somebody speaks, the city steps back: 9 dB on
  foot, 12 in a car, within a quarter of a second, and it comes back over about a second once they have been quiet for
  a third of one, so a pause between two sentences does not swing it to and fro. What is said to you does not pass the
  city's leveller, the step aside or the cabin's own muffling (a voice in the street is behind the car's glass, one in
  the car or in your ear is not); the volume and the limiter apply to it. The same goes for the cues, a check's chime
  and the sound check's beep. So far a line spoken through the city's own sound (`Soundscape.speak`: a person's in the
  street, a provider's voice) makes room by itself; the browser's own voice, a peer's and the open microphone are to be
  joined to it next. While an open microphone hears the city from the same device's loudspeaker (`Microphone.echoOff`:
  Android, where the echo canceller stays off), the city comes back by 2 dB a second instead (`ASIDE.slow`,
  `setOverheard`), so over 4 to 6 seconds: the page's detector of speech gets used to 3.2 dB more a second, and a
  street that came back faster was taken for somebody talking and handed to the recogniser. With main's detector, two
  recordings of the city and a phone's loudspeaker and room as models of them (Node, no phone), a line every ten
  seconds then hands it no more of the street than a city that never steps back does, in seven cases of eight, where
  the fast return handed it up to two and a half times as much.
- **Fast and steady outputs** (`speakers.ts` `outputKind`, `OUTPUT_HINT`; `Soundscape.setOutputKind`). A page asks
  the browser for a sound output with a hint, and on Android the hint decides which output of the phone plays it.
  In Chromium's source (`third_party/blink/renderer/modules/media/audio/audio_device_factory.cc`,
  `media/audio/android/aaudio_stream_wrapper.cc`) the hint `balanced`, which the city used everywhere until now,
  opens the phone's low-latency output, the one calls and games use; the hint `playback` opens an output in the
  power-saving mode, the mode a video's or a song's sound plays in. Where the first
  cannot be opened the browser plays into a stand-in that goes nowhere and reports no fault
  (`media/audio/audio_output_resampler.cc`): the sound's state reads `running`, its clock moves, its meter reads a
  level, and the phone is silent, while videos play. That is the picture one Android phone gave after the louder
  mix, in two browsers, with the microphone off. It is read from source and not shown on that phone: the sound
  check below is what shows it, one beep through each kind. So the city asks for the steady kind on Android
  (`playback`: a tenth of a second or so later, which a city can spare and an instrument could not) and the fast
  kind everywhere else, as before. `?output=steady` and `?output=quick` say otherwise for a visit, and the sound
  check's own switch keeps a choice for the device (`civic-simulation:sound-output:v1`). The kind is read once,
  when the first press makes the output; a shared output (split screen) is of the kind its first player asks for.
  The browser job reads the kind where it reads the level: steady on the Android phone (`lite`), fast on `desktop`.
- **Sound check** (`07_Execute_Actions/soundCheck.ts`, `SoundCheckCard.tsx`; `?soundcheck`). A device can run the
  city's sound, with the clock moving and the meter reading a level, and still give its owner nothing to hear: a phone
  whose fast output will not open, a phone that plays a page's sound as a call, a site whose sound is switched off in
  the browser, an output that went to a headset. Nothing run from outside can hear a speaker, so the page asks the one
  who can. Adding `?soundcheck` to the address opens a card over the city from the first render (a city that never
  starts can still be checked). On a first visit it takes the place of the onboarding and of the first walk, whose
  lines would be spoken over the beeps; nothing of either is saved, so the next visit is a first visit still. For the
  same reason Sloane is not heard while the card is open (what she says is shown), and the card keeps the keyboard:
  what asks for it as the city comes up behind (her name field, the recovery card's Restart) has it once the card is
  closed. It plays one short two-note beep (660 Hz then 990 Hz, 0.9 s) a step, each started by a press, and asks "Did
  you hear the beep?" after each, with two buttons:
  1. as a video plays: a sound file through a media player;
  2. a new sound output of the fast kind, with nothing of the city in it;
  3. a new sound output of the steady kind, the same;
  4. through the city's own mixer (`Soundscape.beep`: the switch, the volume and the limiter apply, and it leaves by
     the city's own output);
  5. and 6. a new output of the city's kind and the city's mixer again, with the microphone released first. These
     two are taken only where they can tell anything: steps 2, 3 and 4 were all not heard and the microphone was
     open.

  The answers make a verdict in plain words: the device plays the city; the device plays one kind of output and
  the city is on the other (the card then offers a button that keeps the kind that plays for this device and
  loads the page again); the open microphone silences it (heard only once released: the card then offers to keep
  the microphone off, which is the pill's own mute, kept for the next visit); the device plays the city's kind of
  sound and the city's own mixer is silent; the same, and the city's own beep was skipped because the city was still
  starting (the card then offers that one beep again once the city is up); only a sound file is heard; or nothing the
  page plays is heard at all (the volume, a connected headset, the site's sound switched off in the browser). Under
  it, and at any moment
  under "What this device says", is a report to photograph or copy: the verdict in one line, the build and
  whether a saved copy served the page, the browser and the system as the page read them (with the touch points,
  which tell a phone asking for the desktop site from a desktop), each step's answer with what its route saw (the
  output's state, its rate, how far its clock moved, its delays, the level in the city's beep), the kind of output
  the city asked for and who said so (the address, a kept choice, the system), the city's sound (its state and the
  output's own word for it, which on a phone can be `interrupted`; the rate, the channels, the voicing, the
  delays, the level, the voices, and why the stack was released if it was: `Soundscape.probe`; a stack that threw
  used to switch itself off without keeping the reason), the gaps in it (below), the frames a second and the quality
  tier the city is drawn at, the microphone (its phase, who reads it, whether the
  device was asked for its echo canceller and what each track says it gave: `Microphone.facts`), who reads speech
  (the page's own recogniser or the browser's), and the sound devices the browser lists by name, never by id.
  Nothing leaves the page: the report is the visitor's to send. The microphone the check released opens again
  when the card closes unless it was chosen to stay off.

  A sound can also be heard and be broken. One whose work takes longer than it plays breaks off and comes back, many
  times a second, while its state reads `running` and its meter a good level. The browser counts those gaps
  (`AudioContext.playbackStats`: Chrome from 146, on Android too), and the report gives the count since the city's
  sound began (`city gaps: 378, 8.1 s of silence in 15 s played`), or says that this browser keeps none. What the
  sound costs shows only while the city is lived in, so on a visit that asked for the check a **Sound check** button
  stands under the HUD's header once the card is closed: walk, drive, then press it. The card stands where it was
  closed, its answers kept, and counts the gaps since then as well, in plain words above the report: a walk's own,
  without those of the city's start, when a slow device has the most to do.

  The browser job runs the card through on an Android phone with a microphone open (`controls`,
  `tools/browser/smoke.mjs` `soundChecked`): it answers "nothing" to the fast output, the steady output and the city,
  so that all six steps play from real presses, then "heard"; the city's beep must read on the meter, the verdict must
  be the microphone's, the report must say the city's output is steady and the microphone's track has no echo
  canceller, and the microphone must open again when the card closes; then the HUD's button must bring the card back
  as it was, with the count of the gaps. Two first visits open the check as well (`fail`): on a phone without WebGPU
  and on a desktop, with no welcome in front of it, and on the desktop the keyboard must stay with the card until it
  is closed. What it is not: a hearing. The verdict is only as good as the answers pressed.
- **Six speakers** (`07_Execute_Actions/speakers.ts`). Headphones get every sound through a head's own filtering.
  An output that says it has six channels or more (a receiver, a surround sound card) is driven as six speakers
  instead: left, right, centre, subwoofer, left surround, right surround. Every sound keeps its place and gets a
  share of itself in each of the five speakers that stand round the listener (centre ahead, left and right 30° to
  either side, the surrounds 110° round). The two speakers its direction lies between share it by the vector law at
  constant power, so a sound at a speaker plays from that speaker alone, a sound going round the listener never
  steps (behind the head included) and is as loud wherever it is; one overhead, underfoot or inside the head comes
  from all five, since a ring on the floor has no height to give. The room's tail comes from the front pair and, 17
  and 23 ms later and a little lower, from the surround on the same side. The chime, which has no place, is the
  centre's. The subwoofer is fed the bottom of everything, under 110 Hz and 16 dB down: a receiver plays that
  channel hotter, and one with small speakers already sends their bass there. The limiter is a two-channel node, so
  there is one for the front pair, one for the surrounds, one for the centre and one for the subwoofer, all set
  alike; while one works, a loud sound between a front speaker and a surround leans a little toward the quieter of
  the two. `audio` in the console says `six speakers` when this is the graph, and a toast says so once when the
  sound starts, with the way back to two. It is decided when the sound starts
  (the first click or key press): `?speakers=2` plays through two channels all the same, which is what headphones
  on a surround sound card want, and after the output device changes the page must be loaded again to choose anew.
  An output with two channels, or one that does not say, gets exactly the graph it always had, node for node. What
  it is not: heard by anyone, or run on a real six-speaker output. No machine this was built on has one, so the real
  graph was rendered offline in Chrome in six channels, twenty-five scenes (four of them on the two-channel graph,
  to compare), and each channel read. A coupe driven round the listener goes round all five speakers, centre, right,
  right surround, left surround, left, with no step and no click. A head turned full circle moves an idling car
  round within 4° (the direction the five levels add up to). A car underfoot is within a decibel in all five. A head
  turned about in one frame adds no step. The chime is in the centre alone. A cue, a voice and the walk signal are
  in the two speakers on their side, the nearer the louder; the crowd's murmur is in the four corners and not the
  centre. The tail of a burst of noise in a street is 2 dB lower in the surround than in the front speaker and 17.0
  and 23.0 ms behind it. The subwoofer's channel is 30 dB or more down above 250 Hz. The six channels together
  carry 0.1 to 3.5 dB less than the two headphone channels of the same scene, and none peaks higher than a
  headphone channel does. Checked by `speakers.test.ts` (9 tests) and five of `audio.test.ts`, which build the
  six-speaker graph on a fake audio context and follow every channel to the output.
- **Closed captions** (`07_Execute_Actions/captions.ts`). Every sound's start, change and stop is reported by the
  soundscape as a plain event (`onSound`), and `CaptionTrack` turns the stream into at most a few lines: one line
  per continuing sound, refreshed rather than repeated; a change retexts its line in place; a stopped line stays
  readable for a short hold, longer for speech; speech ranks above ambience; the feed never exceeds its bound.
  Each line carries the sound's bearing in the listener's head frame (one of eight arrows, a side word, the
  distance rounded to 1 m under 10 m and 5 m beyond), recomputed as the head turns: `↗ [car approaching] · ahead
  right, 25 m`. Cars approaching, passing and shifting, tyres, the crowd murmur (by level, with hysteresis), the
  walk signal per axis, the recruitment cue, the ping cue, the cabin, a check's chime (text alone, since it plays in
  the head: `[chime: Optics and cinema, critical success]`), speech with its words (`Pedestrian N
  (skill): …`, verbatim: what passed the 14A screen is what is read) and a peer's voice (captioned as a voice, not
  transcribed, since the page cannot transcribe a remote stream on-device) are all captioned. The strip sits
  bottom-centre and outlives the `H` key, like the microphone pill. `captions off` or `?captions=0` turns it off.
  `captions.test.ts` sweeps every string the module can produce through the same patterns as `compliance.test.ts`
  and the conduct screen. A sound without an event has no caption.
- **Peer voices:** `attachPeer` places a `MediaStream` the network client hands in, under the peer's name, with
  its own HRTF panner, wall filter and reverb send, at the peer's pose every frame; the soundscape opens no
  connection. The signalling that would carry a voice is a stub (see Networking).
- **Split screen:** each player has a soundscape of their own, in head space, over one shared context (see
  Split screen).

Audio starts on your first click, tap or key, as browsers require.

## Networking

Nothing about the network runs at boot: the page opens no socket until the operator types `net join`, and the
single-file build is unchanged. The room is authoritative (Phase 12, extended to cars in Phase 13): the server runs
its own physics of the city and of every player's car, and is the only word on where anyone is; the page's own
physics realm is the prediction that hides the latency.

- **The host** (`10_Network/replication.node.ts`) is Node-only and never bundled: `npm run serve:net` starts it (Node 22
  strips the types; `NET_HOST`, `NET_PORT`, `NET_SECRET`, `NET_SEED`, `NET_CARS`, `NET_TICK_HZ`, and `NET_TRUST_PROXY=1`
  behind the operator's proxy, so the failure throttle keys on the address the proxy forwards rather than the proxy's
  own), and it prints its
  address, the world it holds (`city/1337/36` unless `NET_SEED` or `NET_CARS` says otherwise: the seed's city and
  the size of its fleet) and an operator token good for a day. It is dependency-free: `node:http` takes the upgrade,
  the RFC 6455 frames are read and written by hand, ping is answered with pong, close is a handshake. Session tokens
  are HMAC-SHA256 with an expiry (`node:crypto`), compared in constant time. A random secret is made per run if
  `NET_SECRET` is unset; a set one shorter than 16 characters (an empty one included) starts no host. It listens in
  plain text on the loopback address (port 8787) by default.
- **No connection without a token.** The token rides the WebSocket upgrade as a subprotocol (`onyx.4` and
  `auth.<token>`), so the host checks its HMAC and expiry before it answers 101: a missing, forged, tampered or
  expired token is a 401, with no socket and no room slot. After five failures from one address in quick succession
  (one more earned every 5 s), further failures from it are answered 429 instead of 401 and not logged; the token is
  still checked, so a good one is always admitted (behind a proxy everyone shares one address). A refused upgrade's
  socket is ended and destroyed within a second, and a client that resets it is no error of the host's. A client that
  dribbles its request headers is dropped after 5 s. The join must carry the same token, and every frame after it is
  sealed under it both ways (an envelope number that must rise and an HMAC over the canonical message: a forged,
  altered or replayed frame is refused). The host's seals use `node:crypto`; the page's use `integrity.ts`. Both
  produce the same digest, which the tests check bit for bit.
- **One player, one connection; a session ends with its token.** A second connection under the same token's subject
  (the same token, or another minted for the same name) replaces the first (close code 4010), so no player holds two
  of the 32 slots. A session is closed the moment its token expires (4003), whatever it is doing. WebSocket pings are
  metered (four a second); every write the host makes, pongs and close frames included, checks the peer's unread
  backlog first, and a peer too slow to read is closed (4009). Untrusted text reaches the log only escaped (C0, DEL
  and C1 control characters, line and paragraph separators and bidi controls, so no escape sequence or forged line
  reaches the operator's terminal), on one line, at most 160 characters.
- **The headless Ring-0 mirror** (`10_Network/mirror.node.ts`) is the host's authority. It builds the city of the seed
  the way the page's physics realm does: every building box, the tiled ground, and the street furniture as sensors.
  The physics is Rapier, the Rust physics engine compiled to WebAssembly that the page's physics worker loads. Each
  player is the realm's own character controller (`07_Execute_Actions/player.ts`, in a mirror mode: moved in place,
  other players not obstacles). The world is built once and stepped once, to build its query tree (every fresh
  world is, the page's too: an unstepped world answers no query). A substep on foot is replayed in about 22 µs.
  Every pose the mirror keeps passes the Ring-0 audit (finite, inside the 1600 m containment slab, above the ground
  floor; a car also under the velocity cap). At the wheel a replay the audit refuses is undone: the car goes back to
  its last audited state, and the correction carries that.
- **The garage** (`10_Network/garage.node.ts`, Phase 13) is the mirror's authority over cars. From the seed and the
  fleet size alone it knows the fleet's own plan (`07_Execute_Actions/carRig.ts planFleet`): which ring of the track
  network every car was seated on, and which is an SUV. When a player takes a car's wheel, the car is built in a
  drive world of that player's own (the city's building boxes and ground; about 20 MB, built in about 20 ms, stepped
  only while they drive), and from then on every substep at the wheel is replayed there with the page's own car
  physics (`carRig.ts carSubstep`: drivetrain, brakes, Ackermann steering, drag, rolling resistance, the raycast
  wheels, then the world step, and the Ring-0 speed clamp after each step). Both sides build the car from the same
  numbers when it changes hands (`carRig.ts rebuildCarRig`: a new chassis, collider and vehicle controller, so no
  contact or wheel state is carried over), and the page's car and the room's agree to the bit
  (`garage.node.test.ts`). A world step of the full city costs about 0.7 ms, so a driving player costs the host about
  4 % of a core.
- **Room mode.** While joined, player 1 walks and drives in the page's realm as the room does (`simCore.ts` `room`):
  a ghost that only the city's fixed geometry stops (the traffic, the other players and the Sanctuary's nudges are
  the page's alone and never the room's), the car tuning at the authored values, and the console commands that move
  a car (`recover`, `setMode`, `tune` and the debug ones) refused (`mirror.node.test.ts` sends each). A car its driver
  leaves in a room stops dead where it is left, and the room holds it there for them (up to 16; past that the oldest
  goes back to traffic on both sides). Every car the room does not hold is, to the room, an AI car on its own ring's
  lane, so the page puts every other car it had stopped back there as traffic: the cars parked before a session
  starts, and a car a correction takes the player out of. In room mode the page and the room agree to the bit on foot
  too, so the room's tolerance is a micrometre.
- **Drift.** The page and the room agree to the bit almost everywhere. Where the player meets two boxes at once (the
  shared wall of a terrace's lots), each side's physics can take the two contacts in its own order and part by
  micrometres (the second Phase 13 review measured up to 0.6 mm on foot and 1.4 mm at the wheel, and had an honest
  player removed for it). A claim off by more than the micrometre but within the drift bound (`MIRROR.drift`: 25 cm on
  foot, 1 m at the wheel) is kept as the room replayed it, and the page is put back there: a correction to the page
  (marked `drift`), but no refusal, no notice to the player and no count toward removal. The truth is the room's
  replay either way, so a claim moves nothing: a drift gains a liar nothing, and a claim past the bound is a lie,
  refused and counted.
- **What the page sends: the steps its realm ran, and where they left it.** Each realm step is one move, paired by the
  engine with the one step request that ran it:
  - the door it took first, if any (`simProtocol.ts doorOf`: the realm's own entered or exited event; a teleport or a
    correction that moved the player is no door): into car `i` in the state the realm took it over in, or out at the
    point the realm put the player down;
  - on foot the walking velocity asked for, clamped as the realm clamps it; at the wheel the command the car ran (the
    bouncer's vetted throttle, brake and steer, and the handbrake);
  - how many fixed 1/60 s substeps it ran;
  - where it left player 1 (the claim: the capsule, or the chassis);
  - the correction it carried out.
  Moves are coalesced into runs of substeps while the input rate is spent; a door starts an input of its own, and the
  claim is always where the last run ended. A quiet page (a hidden tab, a player standing still) sends a keepalive
  ack every 5 s; the room lets a peer go only after 75 s of silence, since a browser runs a tab hidden for minutes on
  one timer a minute.
- **What the server does with them, the moment they arrive.**
  - **On foot** it replays the substeps on its own capsule, with the same clamp (`simProtocol.ts footWish`) and the
    same controller. A claim more than a micrometre off is put back (within the drift bound) or refused (past it),
    so a speed hack, a wall walked through and a position written into the page's memory move nothing.
  - **Into a car**: the car must be within the realm's door (3.8 m, with 1 cm of slack) of where the room has the
    player. The room then takes over the car in exactly the state the page reported, so every number of that state is
    checked, not only where the car is (`garage.node.ts GARAGE`). Each bound is set from what the fleet was measured
    doing (its own traffic, and an emergency stop for a pedestrian), most with at least twice the measured value; the
    lane and heading bounds have less (1.0 m against 0.78 m measured in corners, 0.5 rad against 0.29 rad).
    - A car this player drove before is held by the room, stopped where it was left: it must be within 0.5 m of that
      spot, turned at most 0.1 rad from how it was left, and moving no faster than a car settling on its springs
      (0.5 m/s, 0.5 rad/s; measured: 0.10 and 0.12 after a dead stop).
    - Any other car must be one of the fleet's bay cars (Vehicles: bays), standing in its bay: within 0.5 m of the
      bay's centre, turned at most 0.1 rad from the lane's direction, upright, at a car's height, and at rest (0.5 m/s,
      0.5 rad/s, the same bounds as a held car). The bay is the room's own number, from the same plan and the same
      city as the page's. A car in traffic is nobody's to take: an AI car's position is not computable on a server
      (it is a Rapier body that brakes for the pedestrians of each page's own GPU crowd, so every page's traffic is
      its own), and such a door is refused, `enter: car N has a driver`, as the page's own door refuses it first. The
      earlier release's lane envelope (on its ring's lane within 1.0 m, facing along it, at the ring's speed or under)
      no longer opens a door; the fleet is still measured against it in `garage.node.test.ts`. A car claimed moving
      upward or sideways would otherwise be launched by the room's own replay (the Phase 13 review landed one on a
      roof that way).
  - **At the wheel** it replays the runs on its own copy of the car, which is then the truth: a chassis claim more
    than a micrometre off it is put back with the car's state (within the drift bound) or corrected and counted (past
    it).
  - **Out of a car**: the exit point must be within 0.5 m of the one the room computes from its own chassis
    (`carRig.ts exitPoint`, the realm's rule), and the room puts the player down at its own point.
  - **What a door can carry you**: a pair of doors moves a player at most 5.91 m (3.81 m into a car, 2.1 m out) and
    spends no substep, so the room takes at most 1.75 doors a second (a burst of four): a hop chain alone is no
    faster than a run (5.17 m/s), and the runs between hops add at most a run more, only where cars stand within a
    door's reach along the way (`replication.test.ts` drives every mix of doors and runs against an authority that
    grants each door its full reach).
  - A packet is also refused for any of these: more substeps than the clock allows (the realm's 60 a second, refilled
    5 % faster so a bank spent in a stall comes back within a minute, three seconds banked); more doors than the clock
    allows; a malformed, replayed or forged input; a mode without its door
    (at a wheel without taking one, on foot without leaving it); too many inputs.
  - A refused packet is answered in the same turn with a correction: the truth, under a new correction number. On
    foot nothing of the refused packet is kept; a door it took is kept if it was good on its own. At the wheel the
    replay is kept (it is the room's own physics) and the correction carries the car's full state. Inputs the page
    sent before it applied the correction are dropped unread for 5 s after it (an honest stall's backlog, on an
    allowance of its own); after that, or past that allowance, each is a refusal.
  - **A stalled link.** The page stops sending once 150 of its inputs (two and a half seconds of steps) are
    unacknowledged (`netClient.ts MAX_IN_FLIGHT`), so whatever a stall piles up arrives within the room's input
    allowance, which refilled meanwhile. A stall shorter than that costs nothing; a longer one costs one correction
    (the steps taken past the cap are held, then dropped, and the room corrects the next input), never a refusal,
    however long the stall or the session (`netClient.test.ts` stalls an honest page for 2, 8 and 30 s, and ten
    times in five minutes).
  - A player who keeps earning corrections (more than ten a minute) is removed (code 4008).
- **Snap reconciliation on the page** (`netClient.ts`, `engine.ts`). The welcome is the first correction: the spawn.
  The engine applies each new correction once: on foot as a teleport of player 1 to the truth, at the wheel as the
  car built again in the room's state (`simCore.ts` `netCar`), ahead of anything the player queued meanwhile (an E
  pressed on the same frame then acts on the truth, and no door out of a car the room never had is reported). Those, and the room mode on the welcome and off when
  the session ends, are the only things the room may ask of the physics realm. `net status` shows how often the
  room has snapped you and why (`snapped 1  last: claim 30.00 m from the mirror's pose`); its dropped count is the
  steps the room could not have kept (run before a correction was applied), not the ones held for the next input.
- **What everyone sees.** Other players come from the server's truth, not from what a page claims. They come back
  as pose records and are drawn as ghosts (`07_Execute_Actions/netView.ts`): the crowd's business-casual body on foot,
  the car body at a wheel, in ghost view's ink, translucent, casting no shadow. A remote player is never a collider,
  never in a step request, never sensed by the crowd. The engine holds no network code either: App builds the client
  and hands it in through the `NetHost` seam (`netWiring.test.ts`). The room's chat and pings reach the captions; a
  remote ping is cued where it landed and captioned under the sender's name, goes on no board and asks nobody over.
- **The page** (`netClient.ts`). `net join <ws-url> [<token>]` (operator tier) joins a room under the name Sloane
  knows you by ("Visitor" before you have one), in the city of this page's `?seed` with its fleet (`?cars`) on the track
  network. A page walking the surveyed region (`?region=on`) or with the track network off (`?tracks=0`) cannot join:
  the mirror holds the procedural city and the fleet's plan. The client speaks ws or wss only to `localhost` or
  `127.0.0.1`, the hosts the page's content security policy reaches: the host on this machine, or the local end of a
  tunnel or proxy you run towards a room elsewhere.
  - **A server in the cloud** is reached the same way: run the host there (`NET_HOST`, behind TLS) and reach it
    through a local end on this machine (an SSH tunnel such as `ssh -L 8787:127.0.0.1:8787 <server>`, or a reverse
    proxy terminating wss). The page never names an address off this machine; the Phase 11 air gap
    (`02_Define_The_Rules/airgap.ts netServer`) refuses any other before a socket opens.
  - The token is kept in this browser (`localStorage`, key `civic-simulation:net:v1`) and reused when none is typed.
    `net forget` drops it and `net leave` leaves the room. `net status` (readable at any time) shows the state, the
    room, your player number, the peers drawn, the steps held and pending, the voices placed, the corrections, and
    the reason for the last end. `history` keeps the token as dots.
- **The 14A screen on names and chat.** Every player name and every chat line goes through `conduct.ts screen()`
  on the host, in the client before anything is sent, and once more on the page when it arrives (the host is not
  trusted either: a welcome or snapshot carrying an inadmissible name is refused whole). An inadmissible line is
  dropped silently, with no relay and no reply, and counted. The screen reads a line as it renders: characters that
  draw nothing (zero-width spaces and joiners, the soft hyphen, the word joiner) are removed before the lexicon reads
  it, letters of other alphabets drawn like Latin ones (Cyrillic, Greek, Armenian, Cherokee, the small capitals;
  fullwidth and mathematical letters fold already) are read as the Latin letter, and a name or a line may hold no
  control character, line separator, bidi control (which could reorder what renders) or lone surrogate. A name or a
  line in a script the screen cannot read (Cyrillic, Greek, Arabic, Hebrew, Chinese, Japanese and the rest) is
  refused, not relayed unread. It is still a lexicon: a misspelling it has not listed passes it. Two budgets remove a peer. Refusals (a malformed or
  forged frame, an out-of-rate input, chat or ping, a stale input long after its correction, a bad token, an
  inadmissible line) are an allowance: eight in a burst close the socket (code 4008), and it comes back at four a
  minute, so an honest client's rare refusal never adds up over a long session. Corrections (a drift is not one; an
  input the authority will not keep: a stale sequence number, a correction never made, a future ack, more substeps or doors
  than time allows, a claim off the truth) count toward ten a minute, with the same close. A host that sends the
  page enough malformed messages is left the same way.
- **The smoke test.** `npm run smoke:net` starts the real server as a process of its own (snapshots once a second,
  so the answer to a packet is plainly its correction) and plays a client over a real socket. It checks that a
  missing or forged token is refused before a socket opens, that an honest walk is kept (it waits for the snapshot
  that acknowledges the walk's last step, however late), and that ten crafted illegal packets are each refused and
  corrected within 50 ms (measured here: 0.7–15.1 ms), with nothing else sent
  back and the server's truth unchanged: a position written into memory, 600 substeps in one packet, a burst past
  the bank of 180 substeps (the correction proves the six honest bursts before it were the ones kept), a walk
  through the podium east of the spawn sidewalk, an injected velocity of three runs, a door into a car 284 m away, a
  car in traffic claimed beside the player (it has a driver), a bay car claimed beside the player far from its bay, a
  door out of a car never taken, and a wheel never taken.
- **Fuzzing and the parity proof** (Phase 13). Seeded, replayable property suites
  (`02_Define_The_Rules/property.ts`) fuzz every layer, with their fixed seeds on every change (`ci.yml`) and, every
  night, at twenty times the case count from a fresh seed (`.github/workflows/fuzz.yml`: `FUZZ_SCALE` and
  `FUZZ_SEED`; a failure prints the `{ seed, runs }` that replay it with no knob set):
  - the protocol core (`protocol.fuzz.test.ts`): validators total, closed and idempotent over 50,000 near misses;
    seals refused for any change; the room's invariants over 400 adversarial sessions on a chaotic clock;
  - the host over real sockets (`host.fuzz.test.ts`): 360 hostile connections a run (random bytes, broken upgrades,
    malformed and oversized frames split at random, resets, silences, same-token races, a slow-header client);
  - the Three Laws, the Bouncer and the Ring-0 auditor (`ring0.fuzz.test.ts`), the car rules both sides share
    (`carRig.fuzz.test.ts`), the WebAssembly routing core against its reference (`routingWasm.fuzz.test.ts`) and
    kv-pager against a model of what it holds (`kvPager.fuzz.test.ts`);
  - and the parity proof (`parity.fuzz.test.ts`): two pages, each the full city with 36 cars, drive on a network
    that jitters both ways, spikes past a second and stalls for 2.5 s; they take doors, floor the throttle, haul the
    handbrake and crash into buildings at once, while a third player lies beside them. Over 90 s of the city the
    room kept about 6,300 steps of the honest two (about 9,100 in all, the liar's honest steps included), each within
    a micrometre of its own replay, corrected neither
    once, and holds the last pose of each to the bit; every lie was corrected, and every drift the liar was made to
    claim put back without a count.
  The fuzzing found and fixed: drive inputs that spent no substep budget, a validator a prototype-less object could
  make throw, player lists left unfrozen, a First Law that a non-number reading slipped past (it now fails toward
  the person), a speed clamp that turned an infinite velocity into a NaN, a substep bank that never came back after
  a stall, and a slow-header client that could hold a socket for a minute.
- **The ledger door** (Phase 14, `ledger.ts`, `ledger.node.ts`). The same host also verifies the learning of
  Crimson Noir OS's hosted runtime (`crimson_noir_os/`, its `bridge` command). It is a second door beside the room,
  on its own subprotocol (`crimson.1`), behind the same tokens, the same 401 and 429, the same sealed and numbered
  envelopes, and its own bound on frames. It opens only when the operator pins the OS configuration's digest
  (`crimson_noir_os/containment.lock`, or the file `NET_LEDGER_LOCK` names); without one it answers 404.
  - A runtime says hello with its configuration's canonical text. The host takes it only if its SHA-256 is the
    pinned digest, it reads strictly, its names pass the 14A screen, and it still declares the bootable image
    air-gapped (`network = false`).
  - Then come the entries of its weight ledger, hash-chained. The host replays the fold under the containment rules:
    only roles declared with `learn` learn, every reward is one the kernel's formula can produce (not merely in
    range), every station exists, ticks never go back, and every entry links to the one before.
  - The seal must name the fold's own head, count and weights digest, and the weights must be in range and held
    only by learning roles. The host answers `verified` and keeps the weights, or `refused` with the reason and a
    close (4008), keeping nothing.
  - Any runtime of the same configuration can then fetch the last verified weights. It checks them again itself
    before it adopts them.
  - The door never dials out: the airgap test forbids the ledger files any outbound call.
  - `npm run smoke:bridge` runs both sides as they ship. It starts the host as a process, has the Rust runtime
    record its run, and gets it verified. A fresh runtime then adopts the weights bit for bit. Finally it checks
    what must be refused:
    - the runtime with no token, with a forged token, aimed off this machine, or given a name to look up (it
      looks up no names);
    - over the wire, a sentry that learns, a swapped reward sealed as the honest weights, an entry edited in place,
      and a reward no clock gives.
    It also checks that the host still shares only the honest weights.
  - `ledger.node.test.ts` adds a fuzz: 40 sessions of mutated messages, none of which ever verifies.
- **Deployment** (Phase 15, `deploy/`, `Dockerfile`). The host ships as a container image built from distroless
  Node 24:
  - It holds only the 27 files the host runs (`tools/net/closure.mjs` follows its imports the way Node does). That is
    about 55 MB compressed, the base included.
  - It runs as a non-root user on a read-only root.
  - The image's own Node proves at build time that the host starts from those files alone.
  
  `deploy/deploy-live.sh` starts it on a plain Ubuntu server in one command, Let's Encrypt included;
  `deploy/docker-compose.yml` puts it behind nginx (`deploy/nginx.conf`):
  - The proxy terminates TLS (1.2 and 1.3, with the hybrid post-quantum key exchange offered first) and admits only
    `GET /` with a WebSocket upgrade.
  - It checks Origin, limits each client address, and logs no header.
  - The host sits on an internal network that has no published port and no route out.
  
  Operator tooling:
  - Tokens are minted per player or runtime with `tools/net/mint-token.mjs`.
  - The secret is a file (`NET_SECRET_FILE`), never an environment variable.
  - The host prints no token when its logs are kept (`NET_PRINT_TOKEN=0`).
  - Clients reach a cloud host through `deploy/bridge-tunnel.conf`: a local nginx on their machine that carries the
    connection over verified TLS. The game page joins with `net join ws://127.0.0.1:8787 <token>`, since its
    loopback gate and content policy allow 127.0.0.1 only. An OS runtime's bridge works the same way, since it has no
    TLS and looks up no names.
  - A token's signature is accepted only in the spelling `mintToken` writes. The decoder's ignored padding bits no
    longer give a token four valid spellings.
  - The host keeps for the fleet only the configuration's own run: its seal is pinned in
    `crimson_noir_os/containment.seal` (Phase 16). Any other lawful ledger is verified, answered `kept: false`, and
    not kept, so no token-holder can replace what runtimes fetch.
  - Phase 16's audit (eight attack agents, a skeptic each) left property tests across the gate, the tokens and
    seals, the frames, the ledger door, a hostile host against the runtime's bridge, the routing and page-table
    modules, the Rust core and the host under churn; every confirmed finding is fixed with a regression test.
- **What is a stub, and what is not there.**
  - Voice: `attachPeer` places a peer's `MediaStream` in the soundscape, but the signalling that would carry one
    (offer, answer and candidates over this socket) is a documented stub, so no voice is sent or received.
  - The page has no chat command: it receives the room's chat and sends none.
  - The surveyed region has no mirror, and street-hopping traffic (`?tracks=0`) no plan.
  - Each page runs its own traffic: the AI cars you see are your page's, not another player's. Cars pass through
    cars (the realm's contact policy), so two players' cars never meet.
  - Snapshots carry every joined player every tick (at most 32 peers, no interest management).
  - There is no reconnection or resume.
  - The host trusts its proxy for TLS and the origin check; it closes on a fragmented frame and counts a binary one
    as a refusal.
  - The HUD does not show the session; `sim` and `__SIM__` report it as `output.net`.
  - Tested in Node: the client against the real host, and the page's realm, client and host end to end
    (`authority.node.test.ts`, two drivers; `parity.fuzz.test.ts`). A room joined from two browser tabs has not been
    tried here: the page's 3D track cannot run in this headless browser (see Browser support).

## Layout (causal order)

Every source file opens with "Why does this file exist? / What breaks if it is removed?".

| Stage | Files | Role |
|---|---|---|
| — | `brand.ts`, `MonolithLogo.tsx`, `App.tsx` | Product name and mark; the React shell (`App` → `GuiShell`, the city, or `TtyShell`, the console alone under `?boot=tty`): boot veil, HUD, concierge, the wardrobe card, touch and console overlays; it hands the cognition router's one maker (`09_Cognition/pageMind.ts`, loaded on first use) what only the page has, for the city and the console alone (with the model kept in this page, its file picker and its drop), builds the network client and keeps the look and the token |
| 01_Initialize_World | `world.ts`, `gpuPipelines.ts`, `leanWgsl.node.ts`, `city.ts`, `materials.ts`, `fbmTexture.ts`, `solar.ts`, `codeDissolve.ts`, `region/` (`projection.ts`, `grid.ts`, `names.ts`, `clip.ts`, `pack.ts`, `compile.ts`, `regionWorld.ts`) | WebGPU device and the compute pipelines compiled with the browser's words for a refusal, the shaders' text without its comments for the build (Node only), city grid, districts, shoreline and furniture, procedural materials (filtered against moiré), sky, sun, haze, the lake; the code dissolve's material helper (any node material into falling green binary code, by a per-instance amount, shadow included); the surveyed region: its projection, fictional names, the compiler's core, the pack format, and its meshes, walls and places |
| 02_Define_The_Rules | `laws.ts`, `ring0.ts`, `ring0Gate.ts`, `ring0Panic.ts`, `guardrails.ts`, `civic.ts`, `collision.ts`, `conduct.ts`, `conductLexicon.ts`, `degrees.ts`, `airgap.ts`, `integrity.ts`, `property.ts` | The seeded, replayable property harness every fuzz suite shares; SHA-256, HMAC and canonical encoding for every hash and seal; the air gap (the one definition of "this machine", and the guard installed on the page's and the worker's globals); Ring-0 bouncer and audit (both run in the physics worker; the audit's craft check), the page's panic lock; kernel limits, signal cycle, speed limit, checks; the contact policy (cars pass through cars, the ragdoll balance machine wired with no vehicle a cause, no combat) and the collision groups (the chassis, the wheel rays, the avatar through a rig); the 14A conduct core and screen; degrees of success |
| 03_Spawn_Agents | `crowd.wgsl` (with `crowdWay.wgsl`, the room and lot routing, or `crowdWayLite.wgsl`, the light kernel's straight lines), `crowdCompute.ts`, `crowdSensor.ts`, `crowdSim.ts`, `crowdCull.ts`, `crowd.ts`, `skills.ts`, `look.ts`, `ragdoll.ts`, `ragdollRig.ts` | GPU pedestrians, their hazard sensing and their summons (in the physics worker), the contract and layouts both sides share, culling/LOD/density and indirect InstancedMesh rendering, the dissolve amounts and the look words (on the page); every pedestrian's skills, the recruitment rules and the rally rule both realms run; the closed wardrobe and the packed look word; the active ragdoll's balance machine, pool and Rapier body (wired by `07_Execute_Actions/ragdollRealm.ts`; `COLLISION.ragdoll: true`, and `collision.test.ts` keeps that the one road to it) |
| 04_Connect_Hardware | `input.ts`, `hal.ts`, `dualsense.ts`, `lineLink.ts`, `gamepad.ts`, `seats.ts`, `peripheralPolicy.ts`, `jointState.ts`, `urdf.ts`, `actuatorFit.ts`, `robotLink.ts`, `TouchControls.tsx` | Keyboard/mouse/touch/gamepad (the ping among the actions), the hardware bus and its drivers (the HAL/1 door of the joint bridge among them); the seating plan for four local players and the per-seat pad intent; the default-deny gate for actuating peripherals (`docs/hal-peripherals-spec.md`), wired through the joint bridge: the joint vocabulary and its judges, the URDF reader, the step-response fit and round-trip meter, and the page's robot bridge (three doors, the gate, the lease, the calibration; `docs/joint-bridge-spec.md`) |
| 05_Observe_Environment | `telemetry.ts`, `governor.ts`, `profile.ts`, `lookStore.ts` | SIPOC X snapshot (the dissolve, the pings, the drawing switch, the players, the session and the captions among its optional fields), frame statistics, quality governor (and its hold while the model in this page works), the visitor's name and look |
| 06_Make_Decisions | `traffic.ts`, `tracks.ts`, `trackDriver.ts`, `routingWasm.ts`, `routing.wasm.ts` (generated from `native/routing`), `intent.ts` | The track arithmetic as WebAssembly, with `tracks.ts` its reference; AI drivers: the street-hopping driver and the track follower, sharing one reaction check and hazard episode; the fixed track network (the car rings, the train loop, the drone corridors, the plane racetrack, the headway seats, the box hold); the goal-question intent engine |
| 07_Execute_Actions | `engine.ts`, `simClient.ts`, `simProtocol.ts`, `physics.worker.ts`, `simHost.ts`, `simCore.ts`, `physics.ts`, `vehicles.ts`, `car.ts`, `carRig.ts`, `fleetView.ts`, `trackFleet.ts`, `ragdollRealm.ts`, `articulated.ts`, `jointRealm.ts`, `jointBridge.ts`, `rigView.ts`, `sanctuary.ts`, `player.ts`, `head.ts`, `controls.ts`, `viewports.ts`, `quality.ts`, `audio.ts`, `acoustics.ts`, `speakers.ts`, `captions.ts`, `postfx.ts`, `cinema.ts`, `shutter.ts`, `volumetrics.ts`, `ghost.ts`, `contact.ts`, `dissolve.ts`, `netView.ts`, `operator.ts`, `harness.ts`, `spatial.ts`, `Hud.tsx`, `BootVeil.tsx`, `Concierge.tsx`, `Customizer.tsx`, `glyphs.ts`, `terminal/` (`Terminal.tsx`, `bridge.ts`, `consoleBridge.ts`, `commands.ts`, `repl.ts`) | Frame loop; the physics realm (worker entry, its message door, the simulation core, Rapier world, fleet on its tracks, the car rules the page and the room share (the rig, the substep, the exit point, the fleet's plan), the scheduled craft and their pose stream, the balance machine over the pedestrians near the operator and its rig stream, the robots' bodies (a servo chain built from a manifest, the pool of them with their twin filter and modes, the shared joint buffer the page reads them from), sanctuary, up to four avatars) and the page's end of it (client, protocol, fleet drawing, rig drawing, first-person heads, per-seat controls, the split-screen arithmetic); quality applier, soundscape (with its speech voice, rooms, peer voices and the sound-event stream), room acoustics, the caption track, post chain, the cinema camera (24 fps pacer, 180° shutter, ND and film response), sun shafts, ghost view, the passage envelope and the code dissolve's envelope, the network ghosts, operator facade and physics harnesses (the spatial sweep's plan among them), HUD, boot veil, concierge, the wardrobe card, control glyphs, console (with R0, its stack machine) |
| 08_Swarm | `recruitment.ts`, `taskRouter.ts`, `memory.ts`, `ping.ts` | The swarm's hash-chained memory and weight ledger; the operator's voice: on-device continuous speech recognition, the request parser, the main-thread proximity match, the request to the physics worker, the rally request, and the console and `recruit()` fallback; the task gateway that binds skill-bound work to the tethered swarm; the swarm's episodic memory (IndexedDB, by world seed and pedestrian); the ping's pick, board and rally plan |
| 09_Cognition | `localCompute.ts`, `claudeApi.ts`, `router.ts`, `pageMind.ts`, `modelFit.ts`, `prefixCache.ts`, `kvPager.wasm.ts` (generated from `native/kv-pager-wasm`), `localSpeech.ts`, `inPage.ts`, `inPagePlan.ts`, `inPageCaps.ts`, `gguf.ts`, `modelStore.ts`, `modelStore.worker.ts`, `siteModel.ts`, `wllamaRuntime.ts` | The prompt-prefix page table over kv-pager as WebAssembly; the operator's model providers and voice: the router (`claude` through a gateway on this machine with the operator's key; `ollama` and `llamacpp` on this machine) and its one maker for the city and the console alone (`pageMind.ts`), the local client in both wire formats and the Claude client, the system prompt opening with the 14A core and then the tethered people's skills and memories, the streamed answer, the speech client for a speech server on this machine, the audio for the soundscape, the cut when the tether breaks, and every failure as one sentence; auto's sizing of Ollama's model by the GPUs' memory; the model in this page (`inpage`): its device policy, what the browser offers, the GGUF header check, the file kept in the page's storage (copied by a worker of its own), the one model the web copy serves beside the page (its pin, its manifest and its download, checked as it streams), and the one adapter over wllama |
| 10_Network | `replication.ts`, `replication.node.ts`, `mirror.node.ts`, `garage.node.ts`, `plane.node.ts`, `netClient.ts`, `telemetry.ts`, `robotRelay.node.ts`, `sparkplugHost.node.ts`, `sparkplug.ts`, `mqttCodec.ts` | The network room: the plain-data protocol core and authoritative room both sides share (validated both ways, rate-limited, screened under 14A, every input judged by an authority and refused ones corrected), the Node-only WebSocket host (HMAC session tokens checked at the upgrade, one connection per player, never bundled), the headless Ring-0 mirror it judges with (the city of the seed in Rapier, the realm's own character controller, the Ring-0 audit) and its garage (every player's car replayed with the page's own car physics, every door checked), an open-plane authority for the protocol's tests, and the opt-in page client that speaks ws or wss only to `localhost` or `127.0.0.1` (the host on this machine, or the local end of a tunnel or proxy), reports the realm's steps and doors, snaps to corrections, and reconciles the room's snapshots into the poses `netView.ts` draws; the robots' loopback relay (`npm run serve:robots`: the page's one socket and the robots' peers, a second gate on every setpoint, a Sparkplug B host application over MQTT when a broker is named) and the Sparkplug B and MQTT codecs both ends share |
| native/kv-pager | `01_geometry.rs`, `02_page_table.rs`, `03_gpu/`, `bin/stress.rs`, `bin/chaos/` | A paged KV cache (its page table also runs on the page, through `native/kv-pager-wasm`) (prefix caching, copy-on-write, the WGSL decode kernel, the stress and chaos runs); `CAUSAL.md` traces the copy-on-write chain |
| native/kv-pager-wasm | `lib.rs` | kv-pager's page table (no GPU) behind a C ABI, built to WebAssembly as `09_Cognition/kvPager.wasm.ts` (`npm run native:wasm`) |
| native/routing | `lib.rs`, `layout.rs`, `math.rs`, `tests.rs`, `verify.rs` (Kani proof harnesses, `cfg(kani)` only) | The track arithmetic in dependency-free Rust, built to WebAssembly as `06_Make_Decisions/routing.wasm.ts`; its layout is defined once in each language and the two are proved equal |
| tools/native | `build-wasm.mjs`, `wllama-pack.mjs` | Builds both crates for `wasm32-unknown-unknown` with the checkout mapped to one fixed prefix (so the bytes are the same on any machine, and no module carries a builder's directory) and writes the generated modules with their sizes and SHA-256; pins the in-page model runtime from the npm package into `third_party/wllama/3.8.1/` (`npm run native:wllama`: the module gzipped, its sums and its import list) |
| tools/verify | `fvps.sh`, `fvps_smt.py`, `wasm_airgap.py`, `page_dist.mjs` | The formal verification step (Phase 18): the Kani harnesses, the Z3 theorems, the WebAssembly air gap and export pin (and the pinned in-page runtime held to its sums and reviewed imports), the routing core's LLVM IR call scan; one command, run before every release bake and in CI; and the check of the built page (one file, its size budget, no model in `dist/`, only reviewed hosts) |
| tools/sandbox | `probe.sh`, `verify.mjs` | The zero-trust sandbox's escape probes (egress, daemon sockets, workspace-file execution, privilege, credentials) and the experiment that runs them contained, in a weakened control and beside the checks, on every pull request (`docs/zero-trust-sandbox.md`) |
| tools/selfheal | `agent.mjs`, `checks.sh`, `failures.mjs`, `ast.mjs`, `sandbox.mjs`, `planner.mjs`, `Dockerfile.sandbox` | The self-healing agent (Phase 18): the named checks, failure parsers, syntax-tree loci, the network-off sandbox, the planners (built-in remedies, then Claude) and the bounded remediation loop that opens `selfheal-*` pull requests and never merges |

## Vehicles

Eleven kinds of vehicle (`07_Execute_Actions/car.ts` `VEHICLE_KINDS`: an executive sedan, a transit pod, a logistics
van, a transit coach, a courier robot, a security SUV, a gullwing coupe, a utility rig, a box truck, an automated
guided vehicle and a counterbalance forklift) are drawn over two chassis classes of Rapier raycast vehicle, the
sedan's and the SUV's (box, mass, power, drag), each proven once against the First Law's stopping envelope in
`vehicles.test.ts`. A kind picks a class and a body: its own extruded side profile (`fleetView.ts` `PROFILES`), scaled
about the chassis origin, with its own glass (the pod's canopy, the coach's window band, the van's, the rig's and the
truck's cab, the forklift's cab under its overhead guard, the guided vehicle's sensor band), brake lights that follow
the brake demand, a warm cabin light through the glass at night on the pod and the coach, an amber flashing beacon on
the rig's cab roof, the guided vehicle's sensor dome and the forklift's overhead guard, and wheels sized to it. The box truck rides the heavy class;
the guided vehicle and the forklift ride the light class and are drawn smaller than its box (the walls and the
dissolve still see the box). Every silhouette stays inside its class's box plus the dissolve's reach
(`vehicleKinds.test.ts`), so the camera never enters a body the dissolve has not taken; a silhouette longer than its
box, a full-length coach or an articulated bus, would need a stopping envelope of its own and is not one of these.
The fleet's one seeded draw that used to decide "SUV or sedan" now decides the kind, with the heavy kinds on exactly
the old SUV share, so every fleet a seed laid out before keeps the same chassis class in every slot (saved rooms, the
network's plan and the determinism golden are untouched; a slot's kind within its class can change as kinds join).
The realm's `meta` carries `kind` beside `suv`; the HUD names the kind when you take a wheel.
- **Collisions:** strict CCD on every chassis; cars pass through cars (collision groups,
  `02_Define_The_Rules/collision.ts`; see Ghost-mode collision), stay solid to the world, and let the avatar on foot
  walk through them (`avatarThroughCars`). A wall stops a car dead with no bounce and no damage (`WALL_CONTACT`).
- **Bays, and the only car you may take:** one car in four of a fleet is seated, empty, in a kerbside bay
  (`07_Execute_Actions/parking.ts` `BAYS`): the last quarter of the plan, so every earlier slot is as it was, on the
  sidewalk's inner strip 5.2 m from the street's centreline on the right-hand side of travel, 15 m or 25 m along a
  block side (clear of the lamps and the tree), facing along the lane, and only where the lot's boxes leave a car's
  footprint clear. The AI traffic passes a bay without queueing behind it and without its bonnet rays finding it,
  and a pedestrian walks round it. The minimap draws a bay car in the lightest grey, brighter than the traffic. These are the only cars a player may enter
  (the realm's door, the console's `intent`, and a network room's garage agree): a car in traffic has a driver, and
  walking up to one gets a toast, "that car has a driver". A bay car you leave stands where you left it; when a
  network room starts, or the room's held cars overflow, it goes back to its bay. `parking.test.ts` checks the
  plan, every bay's place, the realm's traffic flowing past the bays for 1,800 ticks, and the door on both kinds of
  car.
- **Steering:** Ackermann geometry (the inner front wheel steers more).
- **Resistance:** aerodynamic drag and rolling resistance. Coast-down from 50 km/h is about
  0.3 m/s².
- **Powertrain and brakes:** a power limit, brakes scaled to mass, and engine braking.
- **Wheels:** visual wheel spin comes from Rapier.

AI drivers keep the right-hand lane, turn on Bézier paths, brake feed-forward to the stop line
(`v²/2d`) and hold it until green. They keep a safe following distance and steer by pure pursuit. By default they
drive the fixed track network below; `?tracks=0` restores the random street-hopping routes of the earlier
releases, byte for byte (the same seats, drivers and paint from the same stream).

### The Garage (car builds)

Every car you may take can be built into your own. At the wheel of a car that stands still, **B**, the HUD's
**Garage** chip or the Menu's **Garage** item opens the Garage's card (`07_Execute_Actions/GarageCard.tsx`); on foot
the key says "Take the wheel of a parked car first.", and with the car still rolling "Stop the car first.". While
the card is open the city's own camera circles the car (a drag, the arrow keys or a pad's right stick turn it, and it
rises over the roof when a wall leaves it no room beside the car), and every choice is worn by the car at once. The
console's `car` edits the same builds (see Ring-0 console).

- **A build** (`carBuild.ts`) is thirty-eight slots in six sections, every name the city's own and none a maker's:
  - **Paint:** forty-seven colours or the factory's; eight finishes (gloss, metallic, pearl, candy, satin, matte,
    chrome, colour shift); a second colour laid as one of six two-tones (roof, lower body, bonnet and boot, a nose or a
    tail fade, the upper half); four trims; eight kinds of glass, five of them mirrors; eight cabin linings.
  - **Wheels:** sixteen rims, drawn spoke by spoke, in seven sizes and eight finishes, with a rim lip, a tyre wall
    (a whitewall or a stripe), brake calipers in seven colours behind them, and four centre caps (a spinner turns on
    its own; a floating cap stays level while the wheel turns).
  - **Stance:** six ride heights from slammed to lifted, four cambers, four track widths.
  - **Body:** seven front bumpers, five rear, four side skirts, six bonnets, eleven spoilers and wings, six roof
    pieces, four arch treatments up to a wide body, seven exhaust layouts, and the kit's finish (body colour, gloss
    black, carbon weave, the second colour).
  - **Lights:** seven head-lamp tints, four tail lamps (a light bar across the tail among them), running lights,
    underglow in fifteen colours with four modes (steady, breathing, pulse, chase), and a cabin light.
  - **Vinyl:** two layers, each one of nineteen designs (stripes, sweeps, a checker band, flames, fades, a circuit
    trace, chevrons, a roundel and more) in any colour and four finishes.
- **What fits what.** A body style takes what its family can carry (`carBuild.ts` `BODY_FAMILY`, `optionsFor`): the
  sedan and the coupe a saloon's kit (splitters, canards, diffusers, bonnet scoops and vents, every wing); the SUV and
  the van a wagon's (a bull bar, a skid plate, running boards, roof rails, a cargo box, a light bar, a roof spoiler or
  a roof wing); the utility rig and the box truck a hauler's (a bull bar, a step bar, running boards, a light bar,
  stacks); the pod and the coach a lip, a valance and a sill (the coach a roof spoiler too); the courier robot, the
  guided vehicle and the forklift paint, wheels, lights and vinyl only. The card shows a body only the slots and
  options it has, and an option carried over from another body is fitted back (`fitBuild`). The card's arrows step
  through the body styles; one that is not the car at the wheel is drawn from the side (`carBlueprint.ts`).
- **One build a body style, kept on this machine** (`05_Observe_Environment/garageStore.ts`, this browser's
  localStorage under `civic-simulation:garage:v1`; nothing leaves the device). The car you take wears the build kept
  for its body style, and a car you leave keeps it where it stands until you take another of its kind. The other
  cars of the city are as they came.
- **The workshop's price list** (`carShop.ts`): every colour is free, and so is the car as it came. Every other
  option, 189 of them, is a licence bought once with civic credits, from 150 cr (level 1) to 12,000 cr (the
  colour-shift finish, level 10), the level asked rising to 11; once bought it fits every car that can carry it. An
  option you do not own is **tried on**: the car wears it while the card is open, nothing is saved, and it stands in
  the card's Waiting list with its level and price, where **Buy** (or **Buy all**) takes it through the one purse
  every shop uses (see The operator's progression) and keeps it. Closing the card puts a try-on away. The purchases
  live in the progression record's unlock bits, a space of their own (`progression.ts` `UNLOCK_SPACE.car`).
- **Whole builds.** Eight presets (Factory, Executive, Crimson noir, Track day, Show night, Colour shift, Overland,
  Heritage), a drawn build, the car as it came, and a **build code** (`CN-…`, copy yours to share it, paste one to
  wear it; a code with one character wrong is refused). What such a build asks for that you do not own waits the
  same way.
- **How it is drawn** (`builtCar.ts`). A built car is the fleet's own body shape with a material of its own: the
  paint and its finish (flake that sparkles, a clear coat, a colour that turns with the angle), the vinyls and the
  two-tone laid on the body's own regions, the glass, the lamps and the lining. Its wheel arches are open, with a
  dark well behind each wheel, so the rim, the tyre wall and the caliper show. The kit (`carKit.ts`) is plain
  prisms fitted to each body's own outline: nothing reaches into a wheel's arch, under the road at the lowest
  stance, or past the reach of the dissolve (`carKit.test.ts`). The car as it came draws nothing extra. A build
  changes how a car looks and nothing about how it drives: the chassis, its mass and the First Law's stopping
  envelope are the kind's own.
- **On a small screen** the card is a sheet along the bottom, at most 58% of the screen's height, and the car stands
  in the room above it: on a phone held upright the camera stands back until the whole car fits that room
  (`engine.ts` `garageFit`). With a pad the d-pad walks the card, the shoulder buttons change section, and the east
  button or the menu button closes it.
- **The stage.** While the card is open the HUD and Sloane's chip step aside, so nothing lies over the car, and the
  camera starts above head height (1.9 m), so a passer-by between it and the car does not fill the picture. The
  listener is outside the cabin: the engine idles where it stands, and an exhaust you choose is fitted at once and
  the engine revved once to hear it (see Car sound).

What is checked: the build's packing, codes and fitting (`carBuild.test.ts`), the kit's shapes on every body
(`carKit.test.ts`), the price list and its purchases through the progression keeper (`carShop.test.ts`), the saved
garage (`garageStore.test.ts`), the console's command (`carConsole.test.ts`), the side drawing (`carBlueprint.test.ts`),
the built car's meshes and uniforms (`builtCar.test.ts`), the wiring of the key, the chip, the Menu and the card
(`garageWiring.test.ts`), and that every built-car material builds to WGSL in the main and the shadow pass with every
view variable set before a branch reads it (`shadowShaders.test.ts`). In a browser the card and five built bodies
(the sedan, the coupe, the SUV, the van and the utility rig) were looked at on a software WebGPU adapter in the
cloud, at desktop sizes and at a phone's size held upright and on its side; no real GPU, phone or pad has drawn it yet.

### Car sound

Every vehicle sounds like what it is. The numbers are in `07_Execute_Actions/carSound.ts` (pure functions, no Web
Audio); `audio.ts` plays them on the car voices of the soundscape (see Spatial audio). Nothing is recorded: there
is no sample of any real car in the city.

- **Seven powertrains** (`POWERTRAINS`, `KIND_POWERTRAIN`): the sedan an in-line four; the SUV a six with one pipe a
  bank; the coupe a cross-plane eight; the van and the utility rig a diesel four; the coach and the box truck a
  diesel six; the pod an electric motor; the courier robot, the guided vehicle and the forklift a small one.
- **A note worked out from the firing order.** A piston engine is a train of exhaust pulses, one a cylinder every two
  turns of the crank, so its wave is the sum of each cylinder's pulse at its own crank angle through its bank's pipe
  (`exhaustSpectrum`): a four hums at twice the crank's rate and next to nothing between; a six growls at one and a
  half times; a cross-plane eight fires evenly as a whole and unevenly on each bank, which is the lope under its
  note. No two cylinders fire quite alike, so the half orders are small, not absent. The pulses ring in the pipe:
  two resonances that stay where they are while the note moves through them.
- **Two places a car.** The engine's own note (the intake, the valve gear) sounds at its nose and the exhaust at its
  tips, each through its own HRTF panner for a car within 14 m; beyond 26 m, where the ear cannot tell a car's two
  ends apart, both sound from the engine's place. In the driver's seat the engine is ahead of you and the exhaust
  behind.
- **A gearbox of its own** (`gearOf`, `rpmOf`): each powertrain has its ratios, its idle and its redline. In light
  driving the box shifts early; a floored throttle holds each gear towards the redline and kicks down, and lifting
  off shifts up. At a standstill the throttle raises the revs against the torque converter. The revs the ear follows
  gather faster than they shed (a flywheel), and an upshift under load cuts the torque for a moment. The sedan in
  light driving shifts exactly where the city's one engine used to.
- **Load is heard.** The exhaust is more than twice as loud floored as idling at the same revs, and brighter; on a
  closed throttle it falls away. A diesel knocks, loudest at idle; a turbocharger whistles, trailing the throttle;
  an electric motor has no pulses at all, only the whine of its poles far above them, and at low speed the soft
  alert tone a quiet vehicle plays so that people on foot hear it coming.
- **Tyres.** Road noise rises with speed; a tyre squeals when the car slides sideways (from 1.2 m/s across its own
  heading) or the handbrake locks the wheels at speed, higher the harder it slides.
- **Started, and switched off** (`STARTER`, `starterAt`, `DOOR`). A parked car with nobody at its wheel is silent and
  holds none of the pool's voices. Taking it shuts the door (a click of the latch and a low thud, a short rendered
  sound like the cues), then the starter turns the engine at 230 rpm, dragged down at each compression and whirring,
  for about half a second (a diesel nearer one); the engine catches, flares to nearly twice its idle and settles. A
  driver who pulls away first is not made to wait: the engine is simply running. Leaving a car, its engine runs down
  for 0.8 s, the door shuts behind you, and it is a parked car again. An electric vehicle has nothing to turn over.
  A car the city already has running is never started in front of you.
- **Off the throttle** (`crackleOf`, `blowOffOf`). A throttle shut after a hard pull from 2,400 rpm or more lets
  unburnt fuel crackle at the tips: one to four bangs about a tenth of a second apart and, through an open pipe,
  smaller ones trailing off. How often is the engine's and the pipe's doing (a factory four once in a long while, the
  eight through a side exit on most lifts; a diesel and a motor never), and each bang is as loud as its pipe. The
  sedan's turbocharger lets its boost go with a short sigh. In the Garage the rev that follows a change of exhaust
  ends on a shut throttle too, so an open pipe often answers with a crackle.
- **Air brakes.** A coach or a box truck that comes to rest after rolling faster than 2 m/s exhausts its brakes: a
  hiss of about half a second at the vehicle. Creeping forward in a queue does not.
- **Behind the buildings** (`acoustics.ts` `shadowOf`, `audio.ts` `BEHIND`). A car with a building between it and
  your head is in that building's shadow. Sound bends round a corner, less of it and duller the further it has to
  bend, so the shadow has a depth: when the straight line is stopped, the car and then your head are tried 2, 6 and
  14 m to either side across the line of sight, and the first step that finds a way round sets the depth (a quarter,
  a half, three quarters; none within reach is the whole of it). One more line, raised 6 m above both ends, tells a
  single storey from a tower: sound also comes over a low roof, so such a shadow is never deeper than 0.7. A voice's
  two places pass through one low-pass and one level, both moved by ratio with the depth, down to 650 Hz and 0.32
  deep behind a block, over a quarter of a second; the street's echo is fed what got round the corner, and a little
  more of it. The driven car is never in shadow. The city's buildings are indexed by block (`boxGrid`), so every
  car within earshot is asked every frame, from each player's own head on a split screen.
- **The street answers** (`acoustics.ts` `imageOf`, `bounces`; `audio.ts` `ECHO`). Between the facades of a street
  a car is heard again off each of them: its voice, less everything under 160 Hz, runs down a delay line to a plain
  panner placed at the car's mirror image in that wall, so the echo comes from behind the wall, later by the longer
  way (a few to some tens of milliseconds across a 14 m street) and quieter by that way and by 0.6. A bounce counts
  only where the line from your head to the image strikes a wall, not the mouth of a cross street, and nothing
  stands in either leg. There is none at a crossing or on open ground, for a car in another street, off a wall more
  than a quarter of a second away, or in the driver's seat; from the camera behind your own car there is. It is
  heard most on a crackle, a blip of the throttle and a door. A browser without a delay line gets the voice alone, and so
  does a device that plays a lighter grade of the sound (Android's: see Spatial audio, Light enough to play).
- **The Garage's exhausts are pipes** (`PIPES`, one for each option of the build's exhaust slot): each is louder and
  brighter than the factory pipe and rings more, a side exit sounds from the sill, and stacks from above the cab.
- **What it is not.** The balance was set by measurement, not by ear: the real sound graph was rendered offline in
  Chrome for twenty-nine scenes (standing starts, pass-bys, the Garage's rev, a slide, the cabin, a car started and
  switched off, lifts, a coach pulling up in a street, a coupe driving behind a tower block, a coupe revved and
  driven between facades with their echoes and without) and its levels and spectra read. Its first listener, on
  2026-12-26, found the city too loud and broken up (both since put right: see Spatial audio); what an ear makes of the
  engines themselves nobody has said yet. At speed a crackle sits in the same band as the tyres and the master limiter holds
  both down, so how well it stands out there is for an ear to say; in the Garage it measures 12 to 20 dB over the
  idle. A door is heard only for a car that has a voice, the cars the city parks never start or stop by themselves,
  and a build's exhaust is heard only on the car you take.

What is checked: the firing orders, spectra, gearboxes, levels, pipes, squeal, emitter places, the starter, the
crackle, the door and the air let go (`carSound.test.ts`, 23 tests), that a voice takes its car's powertrain,
places the exhaust, follows the throttle, revs in the Garage, starts and stops with its car, crackles at the tips,
sighs, hisses, closes up behind a building, is answered by its street and fades whole before it changes car
(`audio.test.ts`), and that the shadow's index stops exactly the lines a search of every building stops, deepens
by degrees behind a corner and is the same from either end, and that a facade answers only where it stands
(`acoustics.test.ts`).

### The fixed track network

- **The network** (`06_Make_Decisions/tracks.ts`) is computed from the seed and the city grid inside the physics
  worker: nothing is loaded, and nothing about routes crosses from the page (the door passes only a plain boolean).
  Cars get the 64 boundary loops of the 2 × 2-block cells, each driven clockwise on the right-hand lane with right
  turns only, on the Driver's own corner curve. Every (segment, direction) belongs to exactly one ring, so no two
  rings share a point (they stay 4 m apart, the width of two lanes) and nobody crosses an oncoming lane. A ring has
  a stop line at every intersection it passes, corners and straight-through crossings alike, and holds at red
  before a right turn (no right on red). Cars are seated in headway slots of 12.6 m on straights clear of the
  intersection boxes: about 15 seats per ring, 900-odd in all, for a fleet of at most 48.
- **Track followers** (`06_Make_Decisions/trackDriver.ts`). Every AI car is a `TrackDriver` on one ring. It
  projects its pose onto its ring each frame and drives the ring's own curve, so it never picks a route, never
  merges and never turns across an oncoming lane. Everything else is the street driver's, shared rather than
  copied: the same hold-at-red at every stop line, the same following rule with the same throttle gate (so the
  Ring-0 bouncer's Third Law never has to rule), the same hazard episode (`HazardEpisode` in `traffic.ts`: one
  Perception roll per person in the path, latency by degree, a comfortable stop at the standoff), the same pure
  pursuit. It adds a don't-block-the-box hold: a car waits at the line while its ring lacks the room for it to
  leave the intersection, so a queue never stands on a crosswalk through a red. A car set down off its ring (a
  harness returning a borrowed car, a recover elsewhere) steers back to it at corner speed and resumes.
- **The Fleet on the network** (`vehicles.ts`). Each frame the Fleet sorts the cars of every ring by arc length
  and feeds each follower its own ring's bumper gap beside its bonnet rays. The rays of a car on a ring skip the
  chassis of every other car on a ring and keep seeing walls, poles and the player's car: from the apex of a right
  turn the straight rays sight the cross street's queue head at 2.4 m though the bodies never meet, and counting
  it would stop every turning car and have the Third Law rule at every corner (`tracks.test.ts` pins the reason).
  The least of the filtered rays and the ring gap is both the driver's following gap and the bouncer's obstacle
  reading. A car steering back to its ring leaves the ring's order while it does, so nobody queues behind a
  phantom.
- **The craft** (`07_Execute_Actions/trackFleet.ts`). With tracks on, the realm also runs the network's scheduled
  craft: three train sets on the elevated loop (a deck 9 m over the median of the two arterial streets, 15 m
  corners, four mid-block stations, a 15 s dwell, a timetable that keeps the sets at least 74 m apart; guideway
  columns at the kerb 8, 16, 24 and 32 m into each block, clear of every lamp, tree and signal pole), one drone per
  20 m of every drone corridor at 40 m clockwise and 46 m counter-clockwise (960 on the city's 32 corridors),
  three planes on the racetrack at 400 m, two VTOLs on each of two routes between rooftop pads, and two harbour
  ferries on the lake (both below). None has a Rapier body, a driver or a Bouncer ruling: each is a pure function of
  the realm's own clock, so a step only evaluates the timetable and packs the result, and the craft never interact.
  What keeps them away from people is geometry, proved in `tracks.test.ts`: every corridor in the air clears every
  building box of four seeds and sits at least 6 m over any car roof, the ferries' route stays on the lake, and none
  ever reaches the street or the sidewalk.
- **The harbour ferries** (`tracks.ts` `ferryRoutes`, `TRACKS.ferry`). Two ferries, a 26 m hull of 9 m beam each,
  share one route on the lake: a racetrack whose near straight runs past the pier head, then a 120 m turn out onto
  the lake, a far straight 240 m further out and a turn back in, about 1.8 km a lap. The one call is alongside the
  pier head, the ferry broadside to the pier's end with its side 2 m off it; there it stands 30 s, then sails on at
  up to 6 m/s with a vessel's gentle 0.25 m/s², the two boats half a lap (about three minutes) apart. The route is
  fixed by the lake, the same for every seed. A ferry sails at the water's level, so the proof that keeps it from
  people is not height but the seawall: `tracks.test.ts` measures the hull (a rectangle, not a disc, which would
  reach the pier it calls at; `hullGap`) every half metre against every box of four seeds, and the closest it comes
  to anything built is that 2 m at the pier head; no corner of a hull at any heading comes within 2 m of the
  seawall. The kind's Ring-0 floor is its waterline, and it has a shore as well, the pier's end (746 m, the furthest
  anything built reaches into the lake): a ferry whose hull, read at its heading, reaches the land side of it halts
  the realm, and the route keeps every hull more than a metre clear of it (`ring0.test.ts`). The ferries sail on the
  city's lake only: a street window's network (`region/transit.ts` `windowNetwork`) has none, and Lakefront Metro's
  pier berth stays empty. Nobody boards a ferry (or a train or a VTOL) yet: the craft are timetabled scenery, and
  boarding is a separate system.
- **The VTOL routes** (`tracks.ts` `vtolRoutes`, given the city's boxes by `buildTrackNetwork`). A pad is the
  roof of a box between 24 and 60 m up, at least 4 m each way, with nothing taller within the craft's 3 m descent
  column; the inner route picks one in each of downtown's four quarters, the outer one on each of the four sides
  around them, the tallest roofs first. A route flies at its cruise, 75 m for the inner and 85 m for the outer
  (over the drones' upper band, under the planes), along the street centrelines like the drone corridors, with
  12 m curves at the turns (which keep the envelope over the road, clear of a tower built to a lot's corner), and
  turns off at the middle of the block beside each pad for the short hop over the lot to it; there it stops, comes
  straight down at 4 m/s (eased), sits ten seconds turning to face the next leg, climbs back and flies on at up to
  9 m/s with the train's comfortable acceleration. Every leg is checked against the boxes (8 m of clearance under
  the envelope at cruise) and every pad against the others (8 m apart from any leg that is not its own), and a
  loop whose two craft, half a lap apart, would come within two envelopes of each other is not flown; a city whose
  boxes give no such loop for a route has no such route. The kind has its own Ring-0 floor, 24 m: a VTOL under the
  lowest roof a pad is ever set on halts the realm like a train under its deck. `tracks.test.ts` proves, on four
  seeds, that every sample of every craft's cycle clears every box by its envelope (the roof it sits on lies under
  the envelope's bottom), that craft of one route and the other keep apart, and that the drone corridors stay
  clear of every pad's column.
- **The craft stream.** Every step the realm returns a second plain-number buffer beside the car poses:
  `TRACK_POSE` (`simProtocol.ts`), eight floats per craft (position, heading, kind, track, arc length, speed),
  transferred and handed back for reuse like the pose buffer. Before it leaves, the Ring-0 audit reads it
  (`ring0.ts auditCraft`): every value must be finite and every craft at or above its corridor's floor (the train
  deck at 9 m, the drones at 40 m, the planes at 400 m, a ferry's waterline), and a ferry's hull on the lake side of
  its shore; anything else is a kernel panic with a named reason
  (`Corridor Exploit: train craft 0 left its corridor (y=2.00m below its 9m floor).`), the buffer that halted the
  realm never leaves it, and a halted realm ships no craft. The check only halts, never corrects. A surveyed region
  gets no craft; Lakefront Metro's street window gets its own (next but one).
- **In Lakefront Metro** (`01_Initialize_World/region/transit.ts` `windowNetwork`). A region with a street window
  gets the network laid over the window's own streets: the car rings of the window's cells first, then an elevated
  loop round a rectangle of walkable streets (the city's corridor when the window has all four of its sides, else the
  largest walkable rectangle, at least 4 blocks a side; the same deck, arcs and four stations; `tracks.ts` `trainLoop`
  and `guideway(track, kerb)` with the window's 3.9 m kerb, which clears its two-lane carriageway and its lamps at 10
  and 30 m, trees at 20 m and signal poles), the drone corridors over every walkable 4-block cell, the racetrack about
  the window's middle held inside the region (and moved by whole blocks when The Spire comes within the envelope's
  half-length of it), and the VTOL routes from the window's **craft boxes**: the rectangular buildings on the window's
  lots and the ring of lots round them, every building that reaches into the racetrack's envelope, and the region's
  plan where it stands on those same lots, which the page computes from the pack it drew and sends in the init (`SimInit.craftBoxes`, at most 4,096,
  judged in the worker like every other field), since the worker holds the pack's walls and not its boxes.
  `vtolRoutes(boxes, cells, band)` takes the window's cells and a band of roofs: the city's (24 to 60 m, cruising at
  75 and 85) where the window has such roofs, and a second over a generated map's towers (60 to 140 m, cruising at
  150 and 160, both over the drones and under the planes; the cells cut where the towers stand, `padCells`); a
  window with no roof in either band has no VTOL route. Both sides build the network from the same seed, window,
  boxes and bounds, so the realm's craft count is the page's (the view refuses otherwise). The lite profile keeps the
  craft off, as in the city.
- **The craft on the page** (`craftView.ts`). The page builds the realm's network again from the same seed and boxes
  (the craft count must agree, or the view refuses) and draws, from the stream, one InstancedMesh a kind: each train
  set as three cars laid along the loop about the set's head, the drones nosed a little into their way, the planes
  banked into the racetrack's turns (the inner wing down) by their own speed and the turn's radius, the VTOLs nosed
  down with their speed and upright over a pad, the ferries level on the water (a pointed hull, the crimson stripe, a
  cabin with a window band, a wheelhouse, side lights and a mast beacon); every craft that carries side lights shows
  red to port and green to starboard; and the structure that stands still: the loop's deck
  under the rail top, the guideway columns and beams, the four stations' platforms at the cars' floor with a canopy
  each, and a lit pad on every roof a VTOL calls at. Trains, VTOLs, ferries, the pads and the structure cast shadows;
  the drones and the planes do not. Every material takes rain mode once, and `craftView.test.ts` holds every body inside the envelope its kind is
  proved clear by.
- **The zero-jam guarantee**, precisely. "Zero jams" is an AI-only, per-ring guarantee with containment, not a
  promise about the player. With the fleet on tracks, every AI car is seated on one of 64 fixed right-turn rings
  that never share a point and follows it without choosing, merging or crossing an oncoming lane. On a ring
  carrying at most its capacity (about 15 cars, the most `assignSlots` will ever seat), as proved in
  `tracks.test.ts` and `trackDriver.test.ts` with the kinematic model and in `vehicles.test.ts` with real Rapier:
  no bumper gap falls below 1 m, every throttle passes the Ring-0 bouncer without a Third-Law ruling, no car enters
  an intersection on red or crosses a stop line on red, no car stands in an intersection box through a red (a car
  holds at the line until its ring has room for it to clear the box), no speed limit is exceeded, every car laps
  within the bound and at least one car rounds a corner of every ring in every 64 s window, including behind a
  leader that brakes hard at random. What the guarantee does not cover: a ring stops, and stays stopped, behind
  anything the laws rank above flow or anything physically in its lane that is not a track car, that is, a person
  in the path (First Law), the player's car driven or parked in the lane, a wall placed on the road, or an AI car
  held at a stop line by any of these; and a car set down off its ring steers back at corner speed without obeying
  the signals. In every such case containment holds: only the ring that holds the obstacle is delayed, and every
  other ring's trajectory is identical to the undisturbed run (INV-4). Trains, drones and planes are timetabled,
  interaction-free functions of the realm's clock on corridors that never meet the street, so they can neither
  jam nor be jammed; the Ring-0 audit halts the realm if one ever reads below its corridor's floor.
- **Known limits.** Two cars on neighbouring rings may come within about a metre of each other at a shared corner
  and, since cars pass through cars, overlap at the apex when a car cuts its corner (the measured cut is 0.78 m,
  inside the lane, against a 0.8 m bound the test asserts); both dissolve while they do. A track car parked more
  than 3 m off its own ring is in no ring's order and is skipped by every track car's rays, so cars on that lane
  drive through it (visual only). A 48-car run through the real city for 90 s showed no rulings, no stuck car and
  every car moving. The in-page traffic-lights and spatial harnesses were validated with random routing; they
  have not been re-run in a browser with tracks on, and Node's `spatial.test.ts` builds the realm without the
  flag.

## The Windows app

The city ships as a one-click Windows program as well as the single page: `src-tauri/` is a Tauri 2 shell (Rust)
around the very same `dist/index.html`, built by `npm run app:build` (the Vite build runs first as Tauri's
`beforeBuildCommand`, then `cargo build --release` and the NSIS installer). The `windows-app` workflow builds it on
every pull request and push to main (artifacts `windows-installer-<version>`, `windows-msi-<version>` and
`windows-portable-<version>`) and, when a `v*` tag is pushed, puts all three on the tag's release beside the OS media.
The current build (below) carries the same three files from every commit on main that ci passes.

- **Installing.** Download `Crimson Noir Agent City_<version>_x64-setup.exe` and double-click it. It installs for
  the current user (no administrator prompt) and puts a shortcut in the Start menu. The file is not code-signed, so
  SmartScreen may ask once ("More info", then "Run anyway"). The bare `.exe` in the portable artifact
  (`crimson-noir-app_<version>_x64.exe`; the Windows on Arm one ends `_arm64.exe`) runs from any
  folder; both need the WebView2 runtime, which Windows 10 and 11 carry (the installer fetches it if a machine has
  none).
- **The window.** It has no system decorations: the page draws the title bar (`src/07_Execute_Actions/TitleBar.tsx`),
  a strip of the page's own black glass (the panel weight of `brand/STYLE.md`), draggable, with minimise, maximise and close
  through Tauri's window API; the capabilities file (`src-tauri/capabilities/default.json`) admits exactly those
  window commands, and the shell's own five controller commands below, and nothing else of the host. On Windows 11
  the window asks for Mica behind the strip; a Windows that
  cannot keeps the page's own black. The bar mounts only inside the Tauri window (`desktopShell.ts` reads what Tauri
  injects at `window.__TAURI__`); a browser tab renders nothing and lays out as before, and the page bundles no Tauri
  package.
- **The bridge.** Tauri serves the page from its own origin, and its responses carry the two cross-origin isolation
  headers (`app.security.headers` in `tauri.conf.json`), so `crossOriginIsolated` is true and the physics realm and
  the page share one `SharedArrayBuffer` (docs/zero-copy-bridge.md), the same path as `npm run dev`. Should a
  WebView2 ever not isolate, the bridge falls back to its private buffer and nothing else changes.
- **The controller.** WebView2 exposes WebHID but shows no device chooser this project could find, so a DualSense
  could never be granted to the page inside the app. The shell opens it instead: `src-tauri/src/hid.rs` (hidapi's
  pure-Rust Windows backend over `hid.dll`, nothing to install) lists, opens, writes to and reads from a DualSense or
  DualSense Edge over USB or Bluetooth, and nothing else on the machine; the page (`04_Connect_Hardware/nativeHid.ts`)
  sees those five commands in WebHID's own shapes, so the driver, the HAL bus and `hal` run exactly as in a browser,
  with no pairing gesture: a controller plugged in is found at start and every two seconds after, and an unplug is
  a row; a controller whose reader ends (unplugged, powered off) leaves the shell's table, so plugging it back in
  opens it afresh. In the app `hal pair hid` shows no picker: it lists what the shell found. Elsewhere than Windows
  `hid_list` answers an empty list and the other four an error, so the page's code is one and the same. **Not yet
  tried on a physical Windows machine with a controller**: the Rust is type-checked for the Windows target (the
  Windows app workflow builds it), the page side is proved against a fake shell with the real driver end to end.
- **The model the app runs itself.** Built with the `native-runner` cargo feature on Linux or macOS, the shell runs
  the model it carries as the resource `models/<file>` itself (`src-tauri/src/runner.rs` over `native/llm`) and lends
  the page three commands: `native_model` (what it carries and how that stands), `native_generate` (one answer, its
  events on a Tauri channel of its own) and `native_stop` (a stop by the answer's number; one that reaches the app
  before its answer's request is kept and stops that answer as it arrives). The file is checked against its pin once
  and stamped in the app's data folder; without the file no runner starts; a page that starts loading stops every
  answer it asked for; and `app_model` answers nothing there, so the page never copies a model in. The Linux and macOS
  release builds turn the feature on (the build matrix passes `--features native-runner` for `linux-x64`, `linux-arm64`
  and `macos-universal` alone; The Linux app's model, The macOS app's model): the plan keeps the processor alone on
  Linux and on an Intel Mac and puts every layer on the GPU through Metal on Apple silicon (not yet run on a Mac). Every
  other build (Windows, the phones, and a Linux or macOS build without the feature, such as `npm run app:build`: the
  feature is off by default) registers the same three commands, which answer that there is none. Where the runner is
  compiled, `main` first sets `GGML_NO_BACKTRACE`, so a failed check inside llama.cpp ends the app without starting a
  debugger on it.
  `native-e2e.yml` runs the shell's own Rust tests and clippy with the runner and without it, builds the Linux app
  with the runner and the tiny test model, and asks it through the page's own `shellRunner` and `createNativeMind`
  inside the page in WebKitGTK (`tools/browser/nativeE2e.mjs`).
- **The air gap holds.** The page's policy and its loopback gate are unchanged in the app: Tauri's own IPC fetch is
  refused by the gate like any other host and Tauri falls back to its message channel, which is how the title bar's
  and the controller's commands travel. Nothing in the app reaches a host but this machine.
- **Development.** `npm run app:dev` opens the window over the Vite dev server (`npm run dev` is its
  `beforeDevCommand`). Building needs Rust (1.85 or newer) and, on Windows, the Visual Studio C++ build tools; on
  Linux, `libwebkit2gtk-4.1-dev` and friends. The icon set (`src-tauri/icons/`) is generated from
  `brand/marks/crimson-noir-mark.svg` with `npx tauri icon brand/marks/crimson-noir-mark.svg -o src-tauri/icons`.

## The build matrix

One command builds every shipped form of the city from a checkout, on the machine that can build it:
`npm run build:matrix` (`tools/build/matrix.mjs`, plain Node: it runs programs with argument vectors and never a
shell, so it is the same command in cmd.exe, PowerShell and sh). It builds the page once (`tsc -b`, `vite build`),
then each target, and every app is the same Tauri 2 shell (`src-tauri/`) around that page; the UEFI targets carry no
page, so a run of those alone builds none. Nothing it makes is signed.
The version, `1.3.0-stable-beta`, carries a pre-release tag, which WiX and rpm refuse in a version. The `.msi` is
given WiX's own version, the numbers alone (`1.3.0`, `bundle.windows.wix.version`), and the `.rpm` the numbers as its
Version with the tag in its Release (`1.3.0-0.stable.beta`, as Fedora numbers pre-releases, so the final `1.3.0-1`
sorts after it). The `.rpm` is packaged by `tauri bundle` from the binary the build just made, so nothing is compiled
with the shorter version: the app inside every installer says `1.3.0-stable-beta`.
The Android and Xcode projects are generated through npm's own script (`node npm-cli.js run -- tauri android init`,
under the same Node), because Gradle and Xcode call the Tauri CLI back with the command `init` ran through, and
`npm run -- tauri` exists on every machine where a bare `node tauri` does not.

| Target | Makes | Builds on | State |
| :--- | :--- | :--- | :--- |
| `windows-x64` | the NSIS installer (`*-setup.exe`), the `.msi` and the bare `.exe` | Windows x64 | the installer and `.exe` run on Julian's laptop; all three built in `windows-app.yml` on every change (the `.msi` by `tauri bundle` from the same binary); the `.msi` not installed yet |
| `windows-arm64` | the same, cross-compiled (`--target aarch64-pc-windows-msvc`) | Windows x64 | built by the workflow; not run on a Windows on Arm machine |
| `linux-x64` | `.deb`, `.rpm` and `.AppImage`, each with the native runner and Sloane's model | Linux x64 with WebKitGTK 4.1 and GTK 3 development packages, cmake and libclang, and the model in `src-tauri/models/` | built by the workflow on `ubuntu-22.04`, the packages checked, and the `.deb` installed on the runner and asked for one short answer under a virtual display; not installed on a desktop; WebGPU in WebKitGTK unverified |
| `linux-arm64` | `.deb`, `.rpm` and `.AppImage`, each with the native runner and Sloane's model | a Linux arm64 machine (no cross-compilation: WebKitGTK must be the target's own), with the same | built by the workflow on `ubuntu-22.04-arm` and the packages checked; not run on a device |
| `macos-universal` | one universal `.app` (Apple silicon and Intel; zipped) and `.dmg`, unsigned and not notarized, each with the native runner and Sloane's model, for macOS 11 or later | macOS with Xcode and cmake, and the model in `src-tauri/models/` | CI builds it on `macos-15` and checks the `.app` (the microphone's sentence in its `Info.plist` too), the `.dmg`, the zip and both slices (`tools/build/macAudit.mjs`), and fails on any check; not yet run when this was written; not opened on a Mac. Gatekeeper refuses it at first: `xattr -dr com.apple.quarantine` on the `.app`, or Privacy & Security › Open Anyway (macOS 15 on; right-click › Open up to 14); not tried on a Mac |
| `android-apk` | an arm64-v8a `.apk`, signed with the Android debug key (so a phone with "install unknown apps" takes it), or with the keystore `CRIMSON_ANDROID_KEYSTORE` names (`…_PASSWORD`, `CRIMSON_ANDROID_KEY_ALIAS`, `…_KEY_PASSWORD`) | any OS with the Android SDK, an NDK and Java 17 (`ANDROID_HOME`, `NDK_HOME`, `JAVA_HOME`) | built by the workflow, which fails unless the signed `.apk` declares the microphone's two permissions (`aapt2 dump permissions`); not installed on a phone. WebGPU in the Android System WebView needs Android 12 or later and a current WebView |
| `ios-ipa` | an arm64 `.ipa`, unsigned (`tauri ios build --no-sign`: Xcode's archive with code signing off, `Payload/*.app` zipped) | macOS with Xcode | built by the workflow (best effort: its failure does not fail the run), with the microphone's sentence read from the `.ipa`'s `Info.plist`; not run on a device. It cannot be installed as it is: a device needs it re-signed (a free Apple ID with a sideloading tool, seven days at a time; a paid developer account for TestFlight or the App Store). The home-screen web copy (below) needs none of that |
| `uefi-x64` | `BOOTX64.EFI`, and `crimson_noir_os.img` and `.iso` where `sh`, mtools, sgdisk and xorriso are installed | anywhere cargo is | built, baked a second time and compared, and booted in QEMU with OVMF by the workflow; the release media still come from `build-release.yml`, which does the same before it publishes |
| `uefi-arm64` | `BOOTAA64.EFI`, and `crimson_noir_os-aarch64.img` and `.iso` where `sh`, mtools, sgdisk and xorriso are installed | anywhere cargo is | built, baked a second time and compared, and booted by the workflow on QEMU's Arm `virt` machine with edk2 (AAVMF): the self-test with the x86-64 image's fingerprint, the tutorial, the terminal typed over the serial line, power-off. Not booted on Arm hardware. The keyboard is the serial console (below) |
| `uefi-riscv64` | `BOOTRISCV64.EFI`, and `crimson_noir_os-riscv64.img` and `.iso` where `sh`, mtools, sgdisk and xorriso are installed | anywhere cargo is | built, baked a second time and compared, and booted by the workflow on QEMU's RISC-V `virt` machine with edk2 over OpenSBI: the self-test with the build's fingerprint, the tutorial, the terminal typed over the serial line, power-off. Not booted on a RISC-V machine. The keyboard is the serial console, and the firmware must offer a framebuffer (below) |

- **Flags.** `--list` prints the table with what this machine can build; `--targets a,b` names targets (one it cannot
  build, or that fails, exits 1), `--targets all` builds every target it can and skips the rest with a note,
  `--targets host` (the default) builds this machine's own desktop app and the UEFI application; `--dry-run` prints the
  commands and builds nothing; `--out <dir>` (default `out/matrix`) is where each target's files land, in
  `<dir>/<id>/`, with `<dir>/matrix.json` saying what was built, skipped or failed and why; `--skip-page` keeps the
  `dist/` already there. On Windows: `npm run build:matrix -- --targets windows-x64,windows-arm64`.
- **Crimson Noir OS on aarch64.** The bootable image is one system on three machines: `crimson_noir_os/boot/src/arch.rs`
  picks the machine layer, `arch/x86_64.rs` (COM1, the TSC, a GDT and IDT, the PS/2 keyboard), `arch/aarch64.rs`
  (the UART the firmware's ACPI SPCR table names, a PL011 or an SBSA generic UART; the generic timer; the image's own
  exception vectors at EL1 or EL2, every exception to the fault screen) or `arch/riscv64.rs` (next), and everything
  else is shared. An Arm machine
  has no PS/2 controller and the image has no USB stack, so on aarch64 the keyboard is the serial console: type into
  the serial line (a terminal's arrows and Page Up/Down work). Boot it at home with
  `python3 crimson_noir_os/tools/boot_test.py out/matrix/uefi-arm64/crimson_noir_os-aarch64.img --arch aarch64
  --wait "SELFTEST PASS"` (QEMU's `virt` machine, a Cortex-A72, edk2's AAVMF firmware and a ramfb screen). A machine
  whose firmware publishes no SPCR table, or whose console UART is a 16550, boots with no log and no keys.
- **Crimson Noir OS on riscv64.** Rust has no riscv64 UEFI target and its linker writes no RISC-V PE file, so this
  image is built for the bare-metal target `riscv64gc-unknown-none-elf` (a 64-bit RISC-V processor with the usual
  extensions, floating point among them), linked position-independent at address 0 by the image's own linker script
  (`boot/riscv64.ld`) and written out flat by the same linker behind a PE32+ header laid out by hand in
  `arch/riscv64.rs`. A firmware loads that file as any UEFI application and relocates nothing, so the image's entry
  applies its own relocations before any Rust runs, and returns the firmware's load error if it meets one it cannot
  place. After the firmware lets go, the log and the keys go through the SBI console (the supervisor interface under
  every RISC-V UEFI firmware: its Debug Console extension, or the older console calls), the clock is the `time`
  register, and the image's own trap vector sends every exception to the fault screen. The keyboard is the serial
  console, as on aarch64, through the same decoder. Boot it at home with
  `python3 crimson_noir_os/tools/boot_test.py out/matrix/uefi-riscv64/crimson_noir_os-riscv64.img --arch riscv64
  --wait "SELFTEST PASS"` (QEMU's `virt` machine, QEMU's own OpenSBI, edk2 from Debian's `qemu-efi-riscv64`, and a
  ramfb screen). What it needs from a real machine, and what has not been tried: a UEFI firmware (edk2 or U-Boot's;
  only edk2 has loaded it) that offers a framebuffer (GOP), which many RISC-V boards do not, and there the image stops
  with its "no graphics output" message; a processor with floating point; and nothing here has run on RISC-V hardware.
- **What is not made, and why.** Signing and notarization: there is no Apple Developer or Windows code-signing
  account, so SmartScreen, Gatekeeper and iOS each ask or refuse as described above. A `linux-arm64` build on an x64
  machine, or any iOS or macOS build off a Mac. A static ELF of the app: the Linux shell links WebKitGTK and GTK, which
  are the system's own libraries, so the `.AppImage` is the one file that carries them.
- **The workflow.** `.github/workflows/build-matrix.yml` runs the same command on GitHub's runners, one job per target
  (`windows-latest`, `ubuntu-22.04`, `ubuntu-22.04-arm`, `macos-15` twice, `ubuntu-24.04` with the Android SDK, and
  `ubuntu-24.04` for each UEFI target), on a pull request that touches the shells, Crimson Noir OS or this tooling, on
  a `v*` tag, and by hand. Each UEFI job then bakes its media a second time from a clean build, compares the bytes, and
  boots the disk image in QEMU through the tutorial and the terminal to power-off, and the ISO to the self-test. Each
  Linux job first fetches and checks Sloane's model, then checks its packages, their glibc floor and the binary
  (`tools/build/linuxAudit.mjs`; The Linux app's model), and the x86-64 job installs its `.deb` on the runner and asks
  the installed app for one answer of at most 16 tokens through the page's own code in WebKitGTK under Xvfb
  (`tools/browser/nativeE2e.mjs --packaged`). The macOS job fetches and checks the same model, builds both slices with
  the runner, and checks the `.app`, its `.dmg` and its zip, both slices, their libraries, their lowest macOS, their
  symbols and how each slice was built (`tools/build/macAudit.mjs`; The macOS app's model); nothing starts the built
  app there. Each job publishes its files as the artifact `matrix-<id>` and its report;
  a summary job lays the ten targets out in the run's summary, naming `windows-x64` as `windows-app.yml`'s. On a `v*`
  tag the files go onto the tag's release after `build-release.yml` has created it (the same wait as `windows-app.yml`),
  all but the x86-64 media, which `build-release.yml` publishes under the same names; `build-release.yml` dispatches
  this workflow for a tag it makes itself. `current.yml` calls it with each commit on main that ci passes, for the
  current build (below). Only GitHub's own actions run in it.
- **Sizes GitHub takes.** GitHub refuses a release asset of 2 GiB or more, and GitHub Pages publishes no site over 1
  GB, so every workflow that uploads checks first with `tools/verify/site_budget.mjs`, which prints one line per check
  with the size and the limit and fails the run with the file or folder named: each job here on `out/<id>/`, last
  before its upload; `windows-app.yml` on its installer, `.msi` and bare `.exe`; `build-release.yml` on the baked
  media; `current.yml` on every file it downloads, before it publishes (The current build); and `web.yml` on the whole
  web copy, the site's model and the speech pack included, which must be at most 950,000,000 bytes (On an iPhone). A
  size is what the file system says the file holds; a symbolic link counts at the size of what it names, and one that
  names nothing fails (one whose target is there but cannot be read gives the system's reason). A web copy with
  anything in it that cannot be measured fails by name, and its line says it was not measured rather than giving a
  short total. No flag or environment variable moves a limit. The tool always comes from the workflow's own commit:
  where a job bakes or builds another commit (`build-release.yml` baking a tag that exists again, or the jobs here and
  `windows-app.yml` building the commit `current.yml` passes them), it is read from a sparse checkout of the
  workflow's commit in `.size-check/`, so a commit older than the tool is still checked. A web copy built in the
  container on 21 November 2026 measured 12,416,491 bytes without its model and speech pack, and 453,986,789 with
  stand-ins of both at their exact sizes; that was with the 0.5B the site served then. With the 0.8B in its place the
  same copy comes to about 636 MB (the 0.8B swapped in for the 0.5B in that measurement, not measured again), under
  the 950,000,000-byte budget. Not verified: the steps on CI until CI runs them; GitHub's own limits can change.
- **Which browser engine each app gets.** WebView2 (Chromium) on Windows, WebKitGTK on Linux, WKWebView on macOS and
  iOS, the Android System WebView. The city needs WebGPU from it: Windows has it; the others are untested on a device,
  and where an engine lacks it the app shows the recovery card, which names the app's own web view (WebView2,
  WebKitGTK, WebKit or the Android System WebView) and how that is updated. WebKitGTK 2.52.6, in the container that
  built the Linux app, gives the page none (The Linux app's model).

## The current build

Every download follows `main`, as the web copy does. Each time ci passes on a commit on main, the `current` workflow
(`.github/workflows/current.yml`) builds all ten targets of the build matrix from that commit, the Windows x64 app
through `windows-app.yml` and the other nine through `build-matrix.yml` (both called with the commit), and
`tools/build/current.mjs` puts the files on one GitHub pre-release, **Crimson Noir: Agent City, current build**, under
the tag `current`: <https://github.com/cassius-software/Crimson-Noir-AI-Agent-City/releases/tag/current>. The next green
commit replaces them the same way. It is not a numbered release: the latest numbered release keeps its "Latest" label,
numbered releases are still cut by hand from a pushed tag (`build-release.yml`), and this workflow's only tags are
`current` and a stand-in, `current-next`, for a few seconds when GitHub refuses to move `current` (see below).

- **What is on it.** Windows x64 and arm64 (the NSIS installer, the `.msi`, the bare `.exe` as
  `crimson-noir-app_<version>_x64.exe` and `_arm64.exe`), Linux x64 and arm64 (`.deb`, `.rpm`, `.AppImage`), the
  macOS `.dmg` and zipped `.app`, the Android `.apk` (with the `.apk.idsig` apksigner writes beside it, its v4
  signature for streaming installs; a phone does not need it), the iOS `.ipa`, Crimson Noir OS's x86-64 media
  (`BOOTX64.EFI`, `crimson_noir_os.img`, `crimson_noir_os.iso`, with `containment.nix`, `containment.lock`,
  `NOTICE.txt` and `LICENSE`, as a numbered release carries them), its aarch64 media (`BOOTAA64.EFI`,
  `crimson_noir_os-aarch64.img` and `.iso`) and its riscv64 media (`BOOTRISCV64.EFI`, `crimson_noir_os-riscv64.img`
  and `.iso`), then `SHA256SUMS` over every built file and `current.json`, which records
  the commit, run and time that made each target's files. The notes list every file with its commit. The apps' file
  names carry the version in `package.json` at the commit they were built from (`1.3.0-stable-beta` today; the `.rpm`
  as `1.3.0-0.stable.beta`); the zipped `.app`, the OS media and their notices carry none. The commit, and each
  file's row in the notes, tell one current build from the next. A file's address stays the same from one build to the next while its name does
  (except for the few seconds the tag is made again, below):
  `https://github.com/cassius-software/Crimson-Noir-AI-Agent-City/releases/download/current/<file>`.
- **What is checked first.** ci on that very commit (the page's type check, lint, tests and build, the city in Chrome,
  the Rust workspace on CPU and a software GPU, the SMT theorems, the IR call graph, the WebAssembly air gap, the Kani
  harnesses) is what starts the workflow. Each job uploads only after its own checks, and each UEFI job only after
  baking its media a second time from a clean build, comparing the bytes, and booting the disk image in QEMU through
  the self-test, the tutorial and the terminal to power-off, and the ISO to its self-test. Nothing is signed, as in the
  build matrix above. Before the publish (and its dry run), every downloaded file is checked under GitHub's 2 GiB for
  one release asset (The build matrix, Sizes GitHub takes).
- **When a build fails.** The other targets are still published. The one that failed keeps the files of the last
  commit it built, as long as the release still holds those very bytes, and the notes and `current.json` say which
  commit that was; the run is red so it is seen. The iOS build is best effort, as in the build matrix, and never turns
  the run red.
- **It never steps back.** Only a commit on main that ci passed on is built, and it is published only while it is
  still on main and at least as new as what the release holds (asked again after the build). When the release's
  record cannot be read, or GitHub cannot say whether a commit is on main or compare it with the release's, nothing is
  written and the run is red. The ci run that starts a run counts by GitHub's answer for that very run, asked for by
  its id and its attempt (a run that is run again keeps its id, and the attempt that ended is the one that passed),
  because the list of ci's runs can trail a run that has just ended: on 21 November 2026 it did, and a run ended
  green having built nothing for a commit ci had just passed on. A run that GitHub does not show as ci, finished and
  passed on main in this repository is never taken on the workflow's word: the newest commit ci's list shows is
  built all the same, with a warning, and when that builds nothing the run is red, because the commit that run
  passed on may have been passed over. One run at a time, and one waiting: a run that comes while another waits
  takes its place, and whichever run starts builds the newest commit on main that ci passed on, so during a burst of
  merges the release follows the last green commit. The one exception is "Re-run failed jobs", which keeps the commit an earlier
  attempt picked: such a re-run turns red unless the release then holds the newest green commit (or GitHub says it
  holds a newer one), and red too when GitHub cannot answer, so someone runs the workflow by hand.
- **The record.** `current.json` goes up first under the name `current.next.json`, and that copy is deleted once
  `current.json` holds it, so the release always has one of the two (`gh release upload --clobber` deletes the old
  file before it uploads the new one). A staged copy left by a stopped run is the newest record, so it goes up as
  `current.json` before anything replaces it, and a release that holds neither (its first run stopped before the
  record, or its files were deleted by hand) gets an empty `current.json` before any file. A commit counts as
  published only when the release holds exactly what its record says, `SHA256SUMS` lists those files, and the notes
  name the commit and that publish's time; otherwise the next run builds it again.
- **Uploads.** A file whose bytes did not change is not uploaded again: usually `BOOTX64.EFI`, `BOOTAA64.EFI`,
  `BOOTRISCV64.EFI` and the four notices. The UEFI media are reproducible only for one commit, because each `.img`
  and `.iso` carries its commit's time and GUIDs, so those six files are uploaded again with every commit, as are the
  apps.
- **The tag.** `current` is put at the commit before any file is written. GitHub is reported (not yet seen here) to
  let the workflow's own token move a tag only when no workflow file changed between the two commits, and to let it
  make one at a commit whose workflow files match main's tip; so when a move is refused, the release is set on a
  stand-in tag, `current-next`, while `current` is made again, then set back (its download addresses answer 404 for
  those few seconds; the release is never on a tag being deleted, which would turn it into a draft). A run that stops
  halfway leaves the release on `current-next`; the next run sets it back on `current` (an existing `current` is not
  deleted for this, and if the stopped run had already deleted it, it is made again as soon as GitHub allows, once
  the commit has main's tip's workflow files), then moves the tag as usual. When GitHub refuses the stand-in as well
  (a later commit on main changed a workflow), the tag stays where it was, the files are published all the same, and
  the notes say where the tag and GitHub's source code archives are; the next publish tries again.
- **Checking a download.** `sha256sum --check --ignore-missing SHA256SUMS` in the folder you downloaded into
  (`SHA256SUMS` lists every file but itself and `current.json`).
- **By hand.** Actions › current › Run workflow, on main, only when an automatic run failed: it builds the newest
  commit on main that ci passed on, and with "force" even when the release already holds that commit. Retry a failed
  run this way (or with "Re-run all jobs"), not with "Re-run failed jobs".
- **In step with the web copy.** The web copy and the downloads are published by two workflows, each after the same
  green ci, and either can skip, wait or fail without the other. The `sync` workflow (`.github/workflows/sync.yml`,
  `tools/build/sync.mjs`) looks at what is published and turns red when it does not all come from one commit, the
  newest on main that ci passed on. It reads the web copy's `build.json` (the commit it was built from, below) and
  `build.txt`, asked for past every cache; `current.json` (the commit of the publish and of each target's files) and
  whether a staged record is still there; where the tag `current` points; each recorded file's size and SHA-256 as
  GitHub holds it; and the first two sectors of each UEFI disk image, whose disk GUID
  `crimson_noir_os/tools/build-image.sh` derives from the commit it bakes, so the image itself says which commit it
  is. Behind is not red while something can still mend it: ci passed less than ten minutes ago and no run of that
  publisher begun since has ended (a publisher's own run is its answer, so the look that run's end starts sees a
  run that built nothing at once); a run of the publisher has not ended (GitHub gives a run's creation alone, so a
  run counts while it is younger than its jobs' limits and three hours of waiting for runners: 3 hours 35 minutes
  for web, 5 hours 25 minutes for current); the web copy was published less than fifteen minutes ago, by a web run
  whose deploy step ran (GitHub Pages may serve the copy before for ten); or the thing has never been published at
  all (a copy from before copies were stamped, a target new to the build matrix) and ci is still running on a newer
  commit, since it arrives with the first publish of a commit that has it. While a
  current run has not ended, a file that is not yet the one the record names is behind too, not broken: a publish
  moves the tag, then replaces each file under its own name, and writes the record last. Otherwise each thing that
  is behind is one red line with the commit it is at and what to do, and when main's newest green commit, the web
  copy or the release could not be read (each read of GitHub and of the site is made three times) the run is red as
  well, since "could not look" is not "in step". Warnings, not red: the iOS build, best effort everywhere; a disk
  image whose first sectors could not be read (its size and SHA-256 are still held against the record); and the tag
  where the last publish left it because GitHub refused to move it (the record says so, and the next publish tries
  again). When the runs cannot be listed, nothing counts as on its way, and that is said. The run's summary is a
  table of every published thing and its commit.
  It runs after each run of web or current on main, every hour (GitHub may start a scheduled run late), and by hand
  (Actions > sync > Run workflow); it only reads, with read access alone. It mends nothing by itself: a red run says
  which publisher to run by hand. Both publishers follow one rule, the newest commit on main that ci passed on,
  main's tip or not (`tools/build/current.mjs`: `pick` for the downloads, `web-pick` for the web copy), so a commit
  ci failed on at the tip holds neither of them back. Not yet seen: the workflow on main (its first runs are this
  change's own pull request, which only reports).
- **On a pull request** that touches the workflow, its tool, `windows-app.yml` or `build-matrix.yml`, it builds
  everything the same way and runs the publish step as a dry run with read-only access: the run's summary shows the
  notes it would write, and the log what it would upload, keep and delete.
- **NixOS** needs none of this: `nix run github:cassius-software/Crimson-Noir-AI-Agent-City` builds main's tip from
  source (below).

## On an iPhone (the web app)

An iPhone or iPad is meant to play the whole city in Safari, on its own GPU, from iOS 26 and iPadOS 26 on: they are
the first to turn WebGPU on by default, and the page picks the phone's tier itself (Autoscaling). **Nobody has run it
on a real iPhone yet**, so how it looks and how fast it runs there is not known; what is checked on every change, in
Safari itself, is under Browser support and what is verified (In Safari). An iPhone on an older iOS gets a card that
says first that it needs iOS 26, then where the update is (Settings > General > Software Update) and which iPhones
get it, and that one whose Software Update offers no iOS 26 cannot get it and should open the page on a newer
iPhone or iPad, or on a computer. Chrome, Firefox and Edge there are Safari's engine: they get WebGPU from the same
update and add nothing before it. The `.ipa` the build matrix makes is no way in: it is unsigned, and no iPhone installs an
unsigned app (Build matrix, `ios-ipa`). Safari gives WebGPU only to a secure page, one served over
https: the Files app only previews `dist/index.html`, and the page served over plain http on the home network
(`http://192.168.1.20:4173`) gets no WebGPU and shows no city. `npm run build:web` writes `dist-web/`, the same page made installable
by `tools/web/pwa.mjs`:
- a manifest (`manifest.webmanifest`: the name, full screen, black) and the home-screen icon, which the page's
  head names; its content policy gains `manifest-src 'self'` so the browser may read the manifest, and nothing else;
- a service worker (`sw.js`) that keeps a copy of every file on the phone after the first visit, except anything
  under `models/` (the site's model, its manifest and its licence, which the web workflow adds beside the page and
  which it leaves to the network: the page keeps a model it downloads in its own storage, so the cache holds no
  second 0.6 GB copy, and a load of `models/LICENSE` is the licence, not the city) or under `speech/` (the speech
  pack, the same way: the page keeps it in a cache of its own name, `speech-pack:<id>`, which no new build's worker
  clears, so the 41 MB are downloaded once a browser and not once a publish). From then on the city starts with
  no network at all, airplane mode included. **The host decides which build runs, and the copy delivers
  it.** On each launch the worker asks the host for one small file (`build.txt`, the published build's name, some
  forty bytes; never kept, and never taken from the browser's cache) and waits two seconds at most. The same name as
  its copy, no answer in time, a phone that says it is offline, or anything else the host sends: the copy answers and
  the launch itself downloads nothing more (a newer build, where one is published, is still fetched in the background
  by its own worker). Another name: that launch runs the host's page, streamed from the one fixed address `index.html`
  (the worker asks for that address, not the one that was opened, so `?players=2` or `?kernel=lite` are not downloads
  of their own; only with neither a copy nor a page from the host to answer with does it pass the browser's own
  request on), and the new build's own worker keeps it in the background and drops the older copy. **When that
  worker takes over, no window is left on the build before.** A launch on a slow link starts from the older copy
  (the pace rule below), and used to stay on it until some later launch. Now the page's head script tells a worker
  on its way in which build the page is; taking over, the worker tells a page of another build its own, and that
  page loads itself again from the copy just kept: at once where nobody has touched it yet, else a bar offers
  **Reload** and **Later** (a city that started again under someone's hands would look like a crash). It does so
  by itself once for a build and never twice. A page from before pages could say which build they are is loaded
  again by the worker itself, touched or not: it has no bar to show, and it is the build being replaced. So a newly
  published build is what the next launch runs, with no second reload, once the host serves its name (GitHub Pages
  lets its delivery network keep an answer for up to ten minutes); before, a new build ran only on the launch after
  the one that fetched it. What that costs: on the launch that brings a new build the page is downloaded while the
  splash shows (about 7 MB compressed), and the new build's worker downloads it a second time to keep it, after the
  launch's own download: a browser starts that worker by itself during the launch (Safari a second into it, Chrome
  once the launch's work is over), so the worker that is handing the page on holds a named lock until that page is
  over, and a newer worker's install waits for the lock, half a minute at most, before it downloads anything (a launch
  itself never waits for it, and the pace rule below ends any page well inside that time) (where a browser has no such
  locks the two share the link, and the pace rule below sees only the launch's part of it). On a first visit, with no
  worker yet, the page registers one at its load event, so the copy is fetched once the page has arrived. The launch
  is not left to a bad link: the host's page must begin within four seconds, and once begun it must keep coming: a
  download that brings nothing for more than five seconds (the worker looks once a second), breaks, or after its first
  four seconds has averaged less than 600 kB of page a second (about three megabits a second as GitHub sends it; the
  whole page in some twenty seconds at the slowest pace kept) is given up, and the launch starts from the copy
  instead. How: the worker holds back the page's first 32 kB until they have all come; a download given up before that
  has shown the phone nothing, and the copy takes that very answer over, with no second load. Given up later, the page
  ends where it stopped, and the page itself, finding at its load event that its script never ran under a worker,
  loads again, once (its watchdog, which those first 32 kB carry; once a minute a tab at most, and only where the
  browser keeps session storage for the page): the copy answers that. Should that second load end the same way, the
  card with Restart appears. After giving a page up the worker leaves the host alone for up to five minutes (its own
  memory, lost when the browser stops the worker, which a browser does once the worker has had nothing to answer for a
  while: about thirty seconds in Chrome, even with the app in use; a launch after that asks the host again). A page
  that keeps its pace is never cut off. With no copy to fall back on there is no deadline either: the host's page is
  waited for and nothing is given up. The worker keeps a build only when the host serves that build's page (it checks
  the page's build stamp), so a deploy caught half way, or a cache ten minutes behind, cannot file the older page
  under the new name; it tries again at the next launch. Chrome (140 and later) may itself ask the host for the opened
  address while it starts a worker that was not running, and discards the answer when the worker gives its own: that
  request is the browser's, not the worker's. A phone still holding a worker from before this needs one launch online
  to get this one, then behaves as described;
- the two cross-origin isolation headers, added by the service worker to the page it serves (a static host cannot
  send them), so from the second launch the physics realm and the page share one memory bridge, as in the Windows
  app. Where a browser does not honour headers from a service worker, the bridge uses its private buffer and nothing
  else changes.

Serve the folder over https, open the address in Safari, then Share > Add to Home Screen: the city opens full screen
from its icon, with the touch controls (Controls). Two ways to serve it:
- **GitHub Pages (a public address).** Once, in GitHub: the repository's Settings > Pages > Source: GitHub Actions.
  From then on `.github/workflows/web.yml` publishes main by itself each time ci passes on main: the newest commit
  on main that ci passed on, whether or not main has moved on since (`tools/build/current.mjs web-pick`, the rule
  the downloads follow; until 22 November 2026 only main's tip was published, and on a day of merges the copy stood
  still for hours behind commits ci had passed). Just before the deploy it asks again (`web-confirm`): when ci has
  since passed on a newer commit, that commit's own run publishes it and this one stops, so the copy never steps
  back and never shows a commit ci has not passed. Actions > web > Run workflow, on main, publishes the same
  commit by hand; with "tip" ticked it publishes main as it is, without waiting for ci, for the day ci itself is
  what is broken. Each publish puts `build.json` beside the page: the commit the copy is built from, the version, the
  build's name as `build.txt` gives it, the ci run that passed on that commit (empty for a run by hand with "tip")
  and the run that published it. The page and its worker never read it and the worker never keeps it (it always comes from the
  network), and it is no part of the build's name, so the same page is the same build whatever it says; a build made
  on your own machine has none. It is what the `sync` workflow reads to tell whether the web copy and the downloads
  come from one commit (The current build, In step with the web copy). The city is at `https://cassius-software.github.io/Crimson-Noir-AI-Agent-City/`, for anyone with
  the address (the repository and its releases are public already). GitHub serves the files and runs nothing. Each
  publish also puts the site's model in `models/` beside the page (A model in this page, The site's model): fetched
  from Hugging Face at its pinned revision, kept in the workflow's cache by its pin, and checked against the pin's
  size and SHA-256 before every upload; a file that fails the check fails the publish and leaves the copy already up.
  Then the whole copy, the model and the speech pack included, is summed (`tools/verify/site_budget.mjs site
  dist-web`): a copy over 950,000,000 bytes (a margin under the 1 GB GitHub Pages publishes for a site) fails the
  publish the same way. After the deploy the workflow reads the served manifest and the model's size as the site
  reports it, as a note only, and never downloads the model (GitHub Pages has a soft limit of 100 GB a month, about
  170 full downloads). Each publish puts the speech pack in `speech/` the same way (The microphone pill, Words): the
  model's two files from the npm registry's tarball of the pinned package, kept in the workflow's cache by the pin,
  the runtime's module from the installed dependency and the vocabulary from the repository, each checked against the
  pin's size and SHA-256 before every upload (`tools/web/speechPack.mjs`), with a manifest and the licences and
  notices of both beside them; a file that fails the check fails the publish.
- **Your own devices only (Tailscale).** Tailscale on the PC and on the iPhone, with HTTPS certificates turned on for
  the tailnet (Tailscale's admin console, DNS: MagicDNS and HTTPS Certificates). On the PC, after
  `npm run build:web`: `tailscale serve --bg <full path of dist-web>`. The iPhone opens
  `https://<pc name>.<tailnet name>.ts.net/`; only devices signed in to your tailnet reach it, and the certificate is
  a real one, so Safari trusts it.

What the phone copy keeps, and what it cannot have yet:
- **The air gap is the page's own.** The policy and the loopback gate are unchanged: the page connects to its own
  host (which only serves these files, the site's model in `models/` among them, fetched by the page once the city is
  on screen or when you tap for it on Sloane's card, and the speech pack in `speech/`, fetched while the microphone
  is open) and to the phone's own `localhost`, nowhere else.
- **Words.** Safari does not say whether an iPhone is on Wi-Fi or mobile data, so the page does not download the 41 MB
  speech pack by itself there: the pill reads **words waiting** until you press the microphone (mute and unmute it
  once). Safari may clear the kept pack after seven days without a visit. Whether Safari runs it, and how well it
  hears through an iPhone's microphone, nobody has tried: CI checks it in a desktop Chromium only.
- **Models.** The model servers live on a computer's loopback (The model providers), and an iPhone runs none. The
  model in this page (A model in this page) needs pieces of WebAssembly Safari does not offer yet, so on an iPhone
  `ask`'s runtime row names what is missing, Sloane speaks from their script with the phone's own voices, and `ask`
  answers from the script. The Menu offers no Model file there, and Sloane's card offers no download of the site's
  model, since neither could run until Safari can. Chrome 137 or later on an Android phone runs a small model in the
  page, and on the web copy gets the site's model by itself on Wi-Fi once you said yes to it, or in one tap on
  Sloane's card on mobile data (neither yet tried on a real phone).
- **The shared address.** `cassius-software.github.io` is one origin for every Pages site of the organization, and any
  of them could read what this one saves in the browser, a model key typed into the console and the model files kept
  in the page included, the site's model once it is downloaded among them (it is checked against its pin as it
  arrives, not each time it is loaded). Publish other Pages sites under the organization only if you trust them, or
  use the Tailscale way.
- **Storage.** A site added to the home screen keeps its storage; Safari may clear a site visited only in a tab after
  weeks unused.

What is verified: the CI's browser job runs the installable copy in Chrome as an iPhone (`tools/browser/smoke.mjs
pwa`): the browser reads the manifest through the page's policy, the icons load, the service worker installs, the
second load is cross-origin isolated and costs the host its build word, not the page (with the worker already
running), a second build published over a link that goes quiet a megabyte into its page leaves the launch to the copy
(the page loads again by itself, once, and the build before starts), over a link that goes quiet in the page's first
bytes it is answered by the copy itself with no second load, the same build over a whole link is what the very next
load runs (isolated, then kept by its own worker, which leaves that page as it was, the older copy dropped), a third
build's worker taking over loads a page again that never said which build it is, and with the host stopped the city
starts from the phone's copy of the newest build with its touch controls. (A page that said its build loading itself
again, and its bar, are held on a stand-in page only.)
`src/webApp.test.ts` holds the policy change, the icons,
the registration at the page's load and the service worker's answers against a scripted host and a clock the test
turns (every deadline, refusal, pace and query string, a newer worker's install waiting for a launch's page, the
takeover's three kinds of page and the page's own script on a stand-in page, and
`models/` and `speech/` left to the network, the page's keep of the speech pack never cleared), and the placing of the site's model and the speech pack beside the web copy only; `src/bootWatchdog.test.ts` holds the page's one load again and the card after it. Not verified, and needing a real
iPhone: Safari's WebGPU in the physics worker, the home-screen launch, the isolation headers from a service worker in
Safari on the copy and on a page streamed from the host, Safari ending a page whose download was given up so that it
loads again, Safari's own look for a newer worker a second into a launch and its locks between two workers, and heat
and memory over a long session. Not measured anywhere: what a launch from a worker the browser had stopped costs the
host (Chrome's own request beside the worker's; the scenario runs such launches for what they show, not for what they
download), the pace a real phone's link keeps, and a host's delivery network serving the build word of the build
before.

## On NixOS

A NixOS desktop is meant to run the city on its own GPU through Chromium's WebGPU on Vulkan: Mesa's radv on an AMD
Radeon (console-class RDNA parts included), ANV on Intel, or NVIDIA's driver where the configuration sets
`services.xserver.videoDrivers = [ "nvidia" ]`. The page picks its tier from the GPU itself (Autoscaling); nothing in
the flake pins one. No hardware GPU has run it yet (what is verified is at the end of this section).

**Installing it.** The flake's NixOS module puts the city in the app menu, with its icon:

```nix
{
  inputs.nixpkgs.url = "https://channels.nixos.org/nixos-26.05/nixexprs.tar.xz";  # your system's channel
  inputs.agent-city.url = "github:cassius-software/Crimson-Noir-AI-Agent-City";
  inputs.agent-city.inputs.nixpkgs.follows = "nixpkgs";
  outputs = { nixpkgs, agent-city, ... }: {
    nixosConfigurations.my-pc = nixpkgs.lib.nixosSystem {
      modules = [
        ./configuration.nix
        agent-city.nixosModules.default
        ({ lib, ... }: {
          programs.crimson-noir-agent-city.enable = true;
          nixpkgs.config.allowUnfreePredicate = pkg: builtins.elem (lib.getName pkg) [ "crimson-noir-agent-city-page" ];
        })
      ];
    };
  };
}
```

The module (`tools/nix/module.nix`) builds the package from the system's own nixpkgs, so Chromium and the Vulkan
driver come from one set of libraries (a Chromium from an older nixpkgs can fail to load a newer system's driver);
turns on
`hardware.graphics.enable` (the Vulkan driver WebGPU needs; a configuration that sets it keeps its own value); and,
unless `programs.crimson-noir-agent-city.dualsense = false;`, gives the signed-in user a DualSense's or DualSense
Edge's raw HID node, over USB and Bluetooth, so the browser's WebHID can drive its trigger resistance, rumble and light
bar (Hardware); the plain gamepad needs none of that. Its package carries Sloane's model, Qwen3.5 2B
(Apache-2.0, about 1.4 GB, fetched once from Hugging Face at a pinned revision and checked by its SHA-256), which the
launcher serves beside the page (The launcher's model); `programs.crimson-noir-agent-city.model = false;` builds it
without one. The page is the proprietary core (LICENSE, section 1) and its
package says so (`meta.license` is unfree), so a configuration allows it by name, as above; one that already has an
`allowUnfreePredicate` adds the name to its own. (A configuration that lists the flake's
`packages.<system>.default` itself skips that check: the flake's own package set allows the page already.) A
configuration without flakes can import `tools/nix/module.nix` from a checkout; the page is then built from the files
git tracks there and nothing else in the folder. Git lets only the checkout's owner read it: `sudo nixos-rebuild`
passes your user on, but a root shell or an unattended upgrade needs the checkout in root's git `safe.directory`.

**Trying it without installing.**

```
nix run github:cassius-software/Crimson-Noir-AI-Agent-City
```

Flakes are still an experimental Nix feature: a stock NixOS needs
`nix.settings.experimental-features = [ "nix-command" "flakes" ];` (or `--extra-experimental-features "nix-command
flakes"` on the command). In a checkout, `nix run .` does the same. The first run builds the page from source in Nix's
sandbox (`tools/nix/page.nix`: npm installs the lockfile's packages for this platform, each fetched by its integrity
hash, about 89 MB on x86-64, then `npm run build`; the result is byte for byte the page `npm run build` writes),
fetches Chromium from the NixOS binary cache, and fetches Sloane's model, about 1.4 GB, from Hugging Face
(`tools/nix/model.nix`; later runs find it in the store). Its nixpkgs is the NixOS 26.05 release pinned in `flake.lock`, and
Chromium from it can fail to load the GPU driver of a newer NixOS (today's nixos-unstable driver needs a newer glibc
than 26.05's): the city then starts without a GPU adapter. On such a system the module avoids it for good, or build
from the system's nixpkgs: on a flake-built NixOS,
`nix run --override-input nixpkgs nixpkgs github:cassius-software/Crimson-Noir-AI-Agent-City` (its registry names the
system's nixpkgs); on a channel-based one,
`nix run --override-input nixpkgs "path:$(readlink -f /nix/var/nix/profiles/per-user/root/channels/nixos)" github:cassius-software/Crimson-Noir-AI-Agent-City`
(the registry there names nixpkgs-unstable, and Nix refuses a `path:` that runs through the channel's links).

**What the command does** (`crimson-noir-agent-city`, which is `tools/web/launch.mjs` with Node 24):
- **Serves the page on `http://127.0.0.1:4180`, to this machine only,** with the two cross-origin isolation headers,
  so the physics realm and the page share one memory bridge as under `npm run preview`. It answers `/` (and
  `/index.html`), and the model folder's files at `models/` (below), and nothing else, uncached, so a rebuilt page
  shows on the next start. The address stays the same
  from one run to the next because the page keeps its settings (the onboarding's answers, the map, a model key typed to
  the console) per address; `--port` moves it, and the page then starts as on a first visit. Ollama accepts the
  address by default (it allows `127.0.0.1` origins); another model server may need the origin allowed in its own
  settings (The model providers).
- **Opens Chromium as an app window** with WebGPU on (`--enable-unsafe-webgpu` and Vulkan, plus
  `--enable-webgpu-developer-features` so the page sees the GPU's full name and picks its tier by it) and a profile of
  its own (`~/.local/state/crimson-noir-agent-city/chromium`, under `$XDG_STATE_HOME` when set; the profile's folder
  in it is `AgentCity`, which also names the window under Wayland), so the switches apply even while another Chromium
  is open. In a Wayland session Chromium opens a native Wayland window; `--x11` (or `AGENT_CITY_X11=1`) runs it
  through XWayland instead. Closing the window stops the server; Ctrl+C in the terminal closes the window.
- **A second start** while one runs opens another window on the same server, but only when the server proves it is
  this user's: a serving launcher keeps a random token in a file only this user can read (in `$XDG_RUNTIME_DIR`, else
  the state folder), and the second start asks it to sign a fresh random value with that token; the token itself never
  leaves the file. Any user of the machine can take a port on 127.0.0.1, and a server of theirs would otherwise get
  this profile's window, and with it the keys saved for that address; such a port is refused instead. A window opened
  on another launcher's server closes when that server stops.
- **Words after `--`** become the page's query (URL options): `nix run github:cassius-software/Crimson-Noir-AI-Agent-City
  -- quality=4 map=lakefront players=2`. The switches: `--port N`, `--dir <folder>` (another build, such as a
  checkout's `dist/`), `--models <folder>` (another model folder), `--no-browser` (serve only and print the address,
  for a browser of your own), `--check` (the CI check below) and `--help`. `CHROME` names another browser, by path or as a command on `PATH`
  (`CHROME=google-chrome-stable`); `AGENT_CITY_CHROME_FLAGS` adds switches, each starting with `--` and with no space
  inside its value (an `--enable-features` list joins the launcher's own: Chromium keeps only the last list it is
  given); `AGENT_CITY_PORT`, `AGENT_CITY_DIST` and `AGENT_CITY_MODELS` set the port, the page and the model folder.
- **The GPUs' memory.** Before it opens the window the launcher reads the GPUs' memory:
  `nvidia-smi --query-gpu=memory.total --format=csv,noheader,nounits` (MiB per GPU), else
  `/sys/class/drm/card*/device/mem_info_vram_total` (bytes per card). GPUs under 4 GB are skipped (an integrated
  Radeon given 4 GB or more by its firmware is counted; not tried on one). It adds
  `vram=<GB>` to the address and prints the figure and where it came from; `-- vram=<GB>` gives your own and
  `-- vram=0` none; `--check` reads nothing.
- **Sloane's model.** With a model folder (the package's own, `AGENT_CITY_MODELS`, or `--models <folder>`) the
  launcher serves its plain files at `models/` beside the page and adds `models=1` to the address, and the page copies
  the model into the browser profile's storage once the city is on screen, with nothing downloaded (The launcher's
  model). A folder that cannot be read or holds no `manifest.json` is said once and left out.

**Ollama with it.** `programs.crimson-noir-agent-city.ollama.enable = true;` runs Ollama as a service
(`services.ollama`) on this machine's loopback, `127.0.0.1:11434`, where the city's auto provider looks for it. Given a
model, the agents then answer from it with nothing typed at the console:

```nix
programs.crimson-noir-agent-city.ollama = {
  enable = true;
  acceleration = "vulkan";        # the default; or "rocm", "cuda", "cpu", or null for services.ollama's own choice
  integratedGpu = false;          # true lets Ollama use an integrated GPU (see below)
  models = [ "qwen3-vl:4b" ];     # pulled once Ollama has started; without one it starts empty
  cloud = false;                  # the default; true lets Ollama reach ollama.com for its cloud features (see below)
  extraOrigins = [ ];             # other page addresses Ollama should answer, such as the web copy's
};
```

- **The build.** NixOS 26.05 has one Ollama package per backend and no longer has `services.ollama.acceleration`, so
  the option picks the package, `pkgs.ollama-<acceleration>`; a nixpkgs without it stops the build with a message
  naming it.
  - `"vulkan"`, the default, runs on discrete AMD, Intel and NVIDIA GPUs through the graphics driver.
  - `"rocm"` is AMD's compute stack; a card ROCm does not list may need `services.ollama.rocmOverrideGfx`.
  - `"cuda"` is NVIDIA's. It needs NVIDIA's driver (`services.xserver.videoDrivers = [ "nvidia" ]`, as for the city
    itself, or `hardware.nvidia.datacenter.enable` for a data-centre card), it is unfree, so the
    configuration has to allow it (`nixpkgs.config.allowUnfree`, or its libraries by name), and the NixOS binary cache
    does not carry it, so it builds on the machine.
  - `"cpu"` uses no GPU.
  The option turns on `hardware.graphics.enable` for Vulkan and CUDA: both load their driver from it.
- **An integrated GPU.** Ollama leaves integrated GPUs out by default (under Vulkan, all of them: a Ryzen's Radeon,
  Intel graphics), so on a machine whose only GPU is integrated it runs on the processor. `integratedGpu = true` sets
  `OLLAMA_IGPU_ENABLE=1` and lets it use one. On a machine with a discrete GPU too, the integrated one may then share
  the model with it, so leave it off there. The launcher counts an integrated Radeon given 4 GB or more by its
  firmware (The GPUs' memory, above): with this off, Ollama does not use it, and the measurement shows the model on
  the processor.
- **The address.** Ollama answers pages from `http://127.0.0.1` and `http://localhost` on any port by itself, so the
  launcher's page needs nothing. The web copy, or the city opened from another address, goes in `extraOrigins`
  (`OLLAMA_ORIGINS`).
- **Ollama's cloud, off.** Ollama has features that reach ollama.com: cloud models (answered on Ollama's servers), web
  search and web fetch, and two jobs it starts by itself, unasked: model recommendations, fetched as it starts, then
  about every four hours, and sooner (from about five minutes) after a failed fetch, and the details of its cloud
  models, fetched once as it starts. In the `vm` job's first run (below), before this setting existed, Ollama tried
  both as it started (the VM has no network, so both failed). The page reaches nothing beyond this machine, and the
  city's auto provider skips Ollama's cloud models (by the mark in Ollama's list, or, in the chat format, whose list
  has no mark, by a name ending in `cloud`), so the option sets `OLLAMA_NO_CLOUD=1` in the service's environment
  unless `cloud = true`. Ollama then makes neither job's request, refuses the cloud features with a 403 that says
  "ollama cloud is disabled", and logs `Ollama cloud disabled: true` as it starts. A cloud model named at the console
  (`ask model <name>`), or one auto took for a local model by its name, is refused that way, and the console says the
  server runs no cloud models, in Ollama's words. To turn them back on: `programs.crimson-noir-agent-city.ollama.cloud
  = true;` (the variable is then left unset; Ollama's own `disable_ollama_cloud`, in `.ollama/server.json` under
  `services.ollama.home`, still turns them off). Pulls are not cloud features: `models` and `ollama pull` still
  download from Ollama's registry, and `ollama signin` still asks ollama.com.
- **Your own settings win.** The option leaves `host` and `port` as nixpkgs sets them (`127.0.0.1` and `11434`) and
  sets `enable` and `package` as defaults (`lib.mkDefault`). Its variables, `OLLAMA_ORIGINS`, `OLLAMA_IGPU_ENABLE` and
  `OLLAMA_NO_CLOUD`, are defaults on the unit itself (`systemd.services.ollama.environment`), not in
  `services.ollama.environmentVariables`, so a value there, set in any way, wins, as does one set on the unit plainly
  or with `lib.mkForce` (a different one set on the unit with `lib.mkDefault` has the same priority, and Nix stops on
  the conflict); and a whole `environmentVariables` given as `lib.mkDefault { ... }`, or replaced with `lib.mkForce`,
  keeps its own variables with the option's beside them. `models` are added to the configuration's own
  `services.ollama.loadModels`. It warns when Ollama would answer other machines (a host other than loopback), when
  the port is not 11434 (type `ask connect ollama http://localhost:<port>` at the console then), and, while the
  service is on, when `OLLAMA_ORIGINS` is not the one `extraOrigins` gives (so `extraOrigins` is not used) and when
  `OLLAMA_NO_CLOUD` does not turn the cloud off with `cloud` false, or turns it off with `cloud` true. Those two read
  the environment systemd gives `ollama.service` (the unit's `environment`, which carries
  `services.ollama.environmentVariables`, over `systemd.globalEnvironment`; an `EnvironmentFile`,
  `serviceConfig.Environment` and Ollama's own `.ollama/server.json` are not read), and name the value there or say it
  is unset, as it is once the unit's is set to `null`. The cloud one reads the value as Ollama does, trimming white
  space and then quotes: unset, empty and Go's false spellings (`0`, `f`, `F`, `false`, `False` and `FALSE`) do not
  turn the cloud off, and anything else, even `no`, does. It trims only space, tab, carriage return and line feed,
  where Ollama also trims a vertical tab, a form feed and the Unicode spaces.
- **On its own.** It does not need `programs.crimson-noir-agent-city.enable`, so a machine can serve models to itself
  without the city. It sets no context length (`OLLAMA_CONTEXT_LENGTH`): in Ollama's generate format the city sends
  its own with each answer (Bounded, under The model providers), and a configuration can still set one for the rest.
- **Moving from your own `ollama serve`.** The service keeps its models in `/var/lib/ollama`, not in your home folder,
  so models pulled before are pulled again (`models`, or `ollama pull`, which talks to the service). Stop your own
  server first: two cannot share port 11434.

`nix develop` opens a shell with Node 24, Chromium (as `CHROME`, for the browser smoke), rustup, Python with z3 (for
`npm run verify -- smt`) and git.

**On another Linux with Nix.** The command runs, but Nix's Chromium cannot load the distribution's GPU driver (the
driver's libraries are not where Nix's programs look for them), so the page finds no WebGPU adapter and shows its
"No graphics adapter for WebGPU" card. Where the distribution restricts unprivileged user namespaces (Ubuntu 23.10 and
newer), Nix's Chromium cannot start its sandbox either and stops at start; the launcher says so. In both cases open it
in a browser installed from the distribution or its vendor, which brings the system's driver and sandbox (a snap's
confinement may keep it out of the profile folder), for example Google Chrome:
`CHROME=google-chrome-stable nix run github:cassius-software/Crimson-Noir-AI-Agent-City`. The launcher, its server and
the page built from source stay the same.

What is verified: the `nix` workflow (`.github/workflows/nix.yml`) runs on every pull request and push to main on an
x86-64 Ubuntu runner: `nix flake check` (the page built in the sandbox, the package, and the module evaluated on a
minimal NixOS system, its package evaluating once the page is allowed and refused while it is not; its Ollama option
evaluated alone: loopback at 11434, the Vulkan build by default, the CPU one when chosen and services.ollama's own
with null, the graphics driver on for Vulkan and CUDA and off for CPU, ROCm and null, CUDA refused until unfree
packages are allowed, origins, the model loader and the integrated GPU only when asked for, `OLLAMA_NO_CLOUD=1` unless
`cloud = true`, the system's own host (plain or as a default), port, package, origins, `OLLAMA_NO_CLOUD` and
`enable = false` winning, its models added to the option's, with the four warnings, the cloud one firing for `0` (also
set with `lib.mkDefault`, alone or in a whole `environmentVariables`), `f`, `F`, `false`, `False`, `FALSE`, an empty
value, a quoted `False` and the unit's variable set to `null`, not for `1`, `true` or `no`, and for `1` with
`cloud = true`, reading the unit's own environment over systemd's global one, the origins one also with the unit's
variable set to another value or to `null` and not for a global one under the unit's, and neither with the service off,
which then has no unit; the option's variables kept when `services.ollama.environmentVariables` is replaced with
`lib.mkForce` or given whole as a `lib.mkDefault`, whose own variables stay), the Nix page
compared byte for byte with `npm run build`, `crimson-noir-agent-city --check` (the packaged command's server serves
the page and the city boots headless in the package's Chromium on the software adapter, cross-origin isolated, with no
exception on the page), and the browser smoke's desktop and Ultra scenarios in that Chromium (the Ultra one also pins
Peak for a few frames). Sloane's model in the package, its `--check` and the `launcher` scenario in that Chromium are
new and counted under The launcher's model.
`src/desktopLauncher.test.ts` holds the address, the headers, the token, the one features list, the flake's shape and
the `vm` job's wiring.
It also holds the GPU probe: `nvidia-smi`'s lines on a stub (two GPUs, `[N/A]`, a GPU under 4 GB) and the amdgpu
files in a temporary folder (a connector folder skipped), and `--check` reading nothing; no real GPU was probed.
By hand, in a Linux container (Ubuntu 24.04, not NixOS) running as root, so with `--no-sandbox` and the software
adapter's switches (`--use-vulkan=swiftshader --use-angle=swiftshader --use-gl=angle --enable-unsafe-swiftshader`)
added through `AGENT_CITY_CHROME_FLAGS`: the packaged command opened the city in an app window on a virtual display, a
second start opened a second window on the same server, a server forging the launcher's answer on a port was refused,
and closing the window or Ctrl+C closed Chromium, stopped the server and freed the port; under a headless Wayland
compositor Chromium named the window `chrome-127.0.0.1__-AgentCity`, the name of the package's hidden desktop entry; and
run as an ordinary user where user namespaces are switched off, Nix's Chromium stopped at start and the launcher printed
its hint. Not verified, and needing a real NixOS
desktop: a hardware GPU (radv, ANV or NVIDIA), Chromium's own sandbox (every run here had it off), a desktop shell
matching the window to its menu entry and icon, the DualSense rules, Ollama's service running (CI's `vm` job, below,
boots its CPU build in a VM with no GPU, no model and no network, so Vulkan, ROCm or CUDA inside its sandboxed unit on
a real GPU is untried, and so is its cloud setting on a machine that can reach ollama.com), and heat over a long
session. The `aarch64-linux` outputs are declared but neither built nor evaluated by
CI.

Run by CI, and not counted as verified above: the workflow's `vm` job, whose first runs are the pull request that added
it. It boots the Ollama option in a NixOS VM under KVM (`nix build .#vmTests.x86_64-linux.ollama`,
`tools/nix/ollama-test.nix`; `nix flake check` does not run it, and the job fails, saying so, on a runner without KVM),
the flake's module with `acceleration = "cpu"` and one `extraOrigins` entry, and checks that `ollama.service` comes up,
that its server process's only listening TCP socket is `127.0.0.1:11434` and nothing else listens on port 11434, that
it starts with no models, that `/api/tags` answers the launcher's origin (`http://127.0.0.1:4180`) and the extra origin
with 200 and another with 403, and that the running server has `OLLAMA_ORIGINS` set; and, with `cloud` left off, that
the server has `OLLAMA_NO_CLOUD=1`, logs `Ollama cloud disabled: true`, and, once both startup jobs that would reach
ollama.com have logged that they skipped it because cloud is disabled, that no line of its journal names ollama.com
(past the default `OLLAMA_REMOTES` in the configuration Ollama logs as it starts, a list of allowed hosts, not a
request). Both jobs say they skipped only at debug level, so that VM runs Ollama with `OLLAMA_DEBUG=1`, and the script
waits for what they log, the recommendations job's info line `model recommendations cache sleep scheduled` and the
details job's skip line, rather than for a fixed time. It reads only Ollama's journal and captures no network traffic.
This is what the job checks, not a result.

## When the city cannot start or stops

No failure leaves a black screen with nothing to press: the installed iPhone app and the Windows app have no address
bar and no reload of their own, so the page carries its own way out.

- **The recovery card** (`src/07_Execute_Actions/RecoveryCard.tsx`) says what happened in words for this device and
  browser (`bootFailure.ts`), with **Restart** (the page loaded again, focused: Enter takes it) and **Open the
  console** (`?boot=tty`, which needs no GPU). A pad's A presses the focused button and its d-pad moves between them;
  a button held when the card appears does nothing until it is let go. The console shell has **Back to the city** at
  its top right, which a pad's A or a tap presses. The cards let go of the mouse if the city held it (pointer lock),
  and Enter on Details opens it. Under **Details** are the raw message and
  one line (build, adapter, user agent) to copy into a bug report. Where WebGPU itself is what is missing, the card
  ends with what the city needs, in the device's own words: an iPhone or iPad is told that iOS 26 brings WebGPU and
  that another browser does not add it (they are all Safari's engine there, so no card sends an iPhone to Chrome); a
  Mac is told Safari on macOS 26 or newer, or a current Chrome, Edge or Brave; everything else a current Chrome, Edge
  or Brave on desktop or Android, or Safari on iOS 26, iPadOS 26, macOS 26 or newer.
- **The console still talks to Sloane.** Where the app's own runner says the model it carries is ready (`native_model`
  answers with the file and a ready or loaded status) and the provider kept is `auto` or `native`, the card adds one
  line under its buttons: "This app carries Sloane's model, and the console talks to her without the city: open it,
  type operator unlock, then ask and your question." The card asks the runner as it appears, and again every 2 s for
  up to a minute while the app is still checking that model; a browser, a shell without the runner, a model that
  failed, or another provider kept (`scripted`, a server, the gateway, a model file in the page) shows no line, since
  whether Sloane answers there is not known to the card (`bootFailure.ts` `consoleTalks`). **Open the console** opens
  the console alone, and `operator unlock`, then `ask <your words>`, talks to her (Track B: the console alone).
- **A GPU whose own compiler refuses the crowd.** The crowd's compute passes are compiled asynchronously
  (`src/01_Initialize_World/gpuPipelines.ts`), so a refusal comes with the browser's own words and the module's
  compilation messages, and says whether WebGPU refused the shader (the page's or the browser's fault) or the GPU's
  own compiler did (the driver would not build the kernel, as a phone's can with the full simulate pass: an internal
  error in Chrome, one Safari reports as validation). On anything but an error in the WGSL itself, the physics
  worker climbs down a ladder of crowd kernels (`crowdCompute.ts` `CROWD_KERNELS`), keeping every refusal: the same
  kernel at 64-wide workgroups instead of 128, then the light kernel (`crowdWayLite.wgsl` in the place of
  `crowdWay.wgsl`), in which someone asked over indoors walks the straight line, or round the first piece of
  furniture in its way by a corner, and onto a lot walks the straight line, instead of following the operator's
  trail and searching the lot's corners; the First-Law sensing, the contact, the containment, the detour round
  standing cars, the commute and the flocking are the same on every rung. `hardware` at the console names the kernel
  that runs, on a `crowd` row of its own. Every rung refused, the card reads "This device’s graphics driver couldn’t
  build the crowd" (update the browser and the phone's system software, which carries the driver; on an iPhone, iOS
  alone, whose graphics come with it), and its details hold the driver's words for each rung, the adapter and the
  worker's uncaptured GPU errors. The browser CI job compiles every rung under Chrome's software WebGPU
  (`tools/browser/kernels.mjs`); no CI runner has a phone's GPU, so which rung a given phone accepts is learned on it.
- **A GPU that goes away while the crowd is built.** A refusal leaves the device alive; a driver that crashes or
  hangs on a kernel does not: the browser ends its GPU process, and every WebGPU device of the page is lost at once,
  the physics worker's with the page's own. Chrome then answers a pipeline still compiling with "A valid external
  Instance reference no longer exists." and an error scope popped afterwards with "Instance dropped in
  popErrorScope", which is what an older build put on its card. The compile now asks the device whether it was lost
  before it reads a failure as a refusal (`gpuPipelines.ts` `lossOf`, `DeviceLostError`), and the worker never tries
  the next rung on a dead device: it tells the page which kernel was being built and fails as `kernel-lost`. The page
  keeps what it learnt in this browser (`src/03_Spawn_Agents/crowdKernelMemory.ts`, one record in localStorage, held
  to the kernels' own fingerprint, the user agent and the adapter): after a refusal the next rung; after a loss the
  light kernel, skipping the narrow one; after the light kernel's own loss nothing, for an hour (a day once it went
  down twice running). One loss is asked about once more a day later, a refusal after a week (on a Mali Bifrost GPU
  see below), and a refusal whose
  words name memory is not kept. The page then **starts again by itself, once**, with `?kernel=lite` in its address,
  after waiting for the browser to hand out a GPU again (the veil stays up meanwhile, and its "Still starting" line,
  where it shows, names the step as "starting again with a lighter crowd"); the mentor's choice, the hour and the
  sound carry over, and once the city stands the word is taken out of the address again. It does not restart itself
  when the kernel came from the address, when it already restarted within the last two minutes, when the GPU was
  already lost once in the last five, or where the browser keeps nothing for the page (it could not count its
  restarts): the card comes instead, "The browser’s graphics stopped while building the crowd", whose Restart goes
  to the lighter kernel. After the lightest kernel's loss the card reads "The crowd’s lightest kernel stopped this
  device’s graphics" and says how long the GPU is left alone; its Restart goes to the address without `?kernel=`, a start
  inside that time asks the browser for no adapter at all (each try would cost every tab its graphics), and
  `?kernel=full` asks for everything again. Where the browser kept no record, the card says instead that a restart
  asks the GPU again. A loss while the page was hidden is the phone taking the GPU back, blamed on no kernel. Chrome itself hands a page no GPU for a while after two losses within two minutes
  (measured in Chromium 153: no adapter for the page or its worker until about two minutes after the first loss, and
  a page's own reload does not lift it): the card then reads "The browser has paused graphics for this page" and
  says to wait, where it used to say the device had no adapter. A Mali Bifrost GPU (a Mali-G31, G51, G52, G71, G72
  or G76, by the adapter's architecture or name) starts on the light kernel before anything is learnt of it: on a
  Mali-G52 the full kernel took Chrome's GPU process down, and Brave's compiler refused it and the narrow one; and
  since a browser update asks the kernels afresh, every update would otherwise cost such a phone a GPU process again.
  The rule rests on that one phone and is untried on other Bifrost GPUs. A record of the GPU itself still sets where
  a start begins, but on such a GPU a kernel heavier than the light one that took it down is not asked about again,
  a refusal older than a week starts again from the light kernel (or from the rung the record saw stand, where that
  is higher), and a kernel standing after the light kernel's own hold forgets the record. `?kernel=full` asks for everything
  on that visit only: the full kernel standing is not remembered, so the next start without the address is on the
  light kernel again. `hardware` names why a
  lighter kernel runs ("a heavier one took this GPU down", "the address asked for it", "this GPU family starts on
  it" or "this GPU refused the full one"). The browser CI job
  kills Chrome's GPU process as the worker asks for the full kernel and again under the light one
  (`tools/browser/smoke.mjs`, the `fail` scenario), under software WebGPU; whether a given phone's driver survives
  the light kernel is learned on that phone.
- **The details line names the build and the device.** Under Details, the line to copy now carries the web copy's
  build (the twelve characters the published page is stamped with, `tools/web/pwa.mjs`, the same as its cache's name),
  so a card from an older cached copy can be told from the current one, and, where the browser offers them, the
  phone's real model, system version and browser version (`navigator.userAgentData`): Chrome on Android reports
  "Android 10; K" and a version ending in `.0.0.0` in its user agent whatever the phone is.
- **What it tells whom.** An insecure address (plain http to another machine, such as `http://192.168.1.20:4173`) is
  named as the problem, not the browser. Without WebGPU, an iPhone before iOS 26 is told it needs iOS 26 (which
  runs on iPhone 11, iPhone SE (2nd generation) and newer), that if Software Update offers no iOS 26 the iPhone
  cannot get it, and where to open the page instead (a newer iPhone or iPad, or a computer); in the home-screen app,
  whose user agent tells no version, also that Lockdown Mode turns WebGPU off on an iOS 26 (unless the system's own
  version, below 18.6, already says older); Safari on iOS 26 or newer with WebGPU off is pointed at
  Lockdown Mode and the feature flag; another browser on iOS, or an app's built-in browser, is told about iOS 26
  first (WebKit turns WebGPU on for every browser there from iOS 26, so one without it is most often an older iOS,
  where Safari has none either) and about Safari second, for an app's browser that leaves WebGPU off; Safari on a
  Mac is told macOS 26 brings WebGPU, whatever Safari's own number; Android Chrome to
  an update, an Android app's built-in browser to Chrome; Firefox to `dom.webgpu.enabled`; Chrome on Linux with no
  adapter to `chrome://gpu` and its Vulkan flags (and NixOS's `hardware.graphics.enable`). An Android browser with
  WebGPU but no adapter (other than an app's built-in browser, which is sent to Chrome with the Open in Chrome button,
  as when it has no WebGPU) is named as itself (Brave sends Chrome's user agent on Android, so its name comes from
  `navigator.brave` or the client hints' brands; Edge's user agent carries its own EdgA token; client hints that name
  no app make it "this browser") and told to close it with Settings > Apps > Force stop first. The page asks its own
  WebGL at that moment (`gpuDevice.ts` `webgl2Answers`: WebGL2, then WebGL), so the card tells a browser that refuses
  both (it hands the page no GPU at all, as a browser can after its graphics crashed: restart the phone next) from one
  that holds WebGPU back alone (under Android's Advanced Protection Chrome and the browsers built on it turn WebGPU
  off, and a browser can keep it from GPUs on its own list), says so in the details, and offers another browser built
  on Chromium (Firefox is offered Chrome or Brave, and told nothing of Advanced Protection). Where a crowd kernel took
  the GPU down in that browser on an earlier visit (the kernel record, `crowdKernelMemory.ts` `lostBefore`), the card
  says that first. Not yet seen on a phone: whether Force stop brings the adapter back, and the Advanced Protection
  path on Android 16. The home-screen app and the Windows app are never told to edit an address or switch browsers.
- **Before the onboarding.** A first visit checks the page is secure, has WebGPU and gets a full adapter before the
  onboarding starts; a browser that cannot run the city gets the card instead.
- **A slow start** is not a failure: after 20 s of visible time without a first frame the boot veil adds "Still
  starting…" with the step it is on (asking for the graphics device, building the city, starting the physics,
  preparing the shaders, which is the long step on a phone, drawing the first frame, waiting for the crowd) and
  Restart and Open the console, and the boot goes on. The page's script (about 12 MB) now stands at the end of the
  page, so on a slow connection the splash shows while it downloads instead of a blank page; after the first visit the
  installed copy opens offline.
- **Firefox and other browsers on Android** have no WebGPU: the card's first button, **Open in Chrome**, hands the
  same address to Chrome (which comes with almost every Android phone). A link tapped in another app opens in
  the phone's default browser, which may be Firefox.
- **After the start.** A lost GPU (the page's device, or the crowd's in the physics worker) halts the city with a
  graphics-reset card; lost while the page was hidden (another app, another tab, or switching away while the city
  loads, when a phone short of memory takes the GPU back), the page restarts by itself once it is shown again, at
  most once every two minutes. A physics fault and a frame loop that fails 30 frames in a row
  halt with the card too. Only a real Ring-0 audit failure shows **SYSTEM LOCKED**, now with Restart.
- **When the page's script never runs** (a download cut off, a browser too old to read it, scripts off): a small
  classic script in `index.html`'s head shows a card with Restart, adding what the city will need where the browser
  plainly lacks it (a secure address, WebGPU, which the Windows app gets from an updated WebView2; nothing of the
  kind under `?boot=tty`). On an iPhone or iPad known to be older than iOS 26 (by Safari's version, an iPad that says
  it is a Mac included; by the system's own version below 18.6, in any browser there; or, in the home-screen app,
  which carries neither, by a missing WebGPU), that card says nothing else first: its headline is "This iPhone needs
  iOS 26" (an iPad: iPadOS), then what brings WebGPU, the update, the step for one whose Software Update offers no
  iOS 26 and, where nothing told the version, Lockdown Mode, in the recovery card's own words for the same device,
  with what happened to the load last. Chrome or another browser on an iPhone whose version nothing tells keeps the
  card above with the iOS 26 line last, as its recovery card opens with "No WebGPU in this browser". And
  `<noscript>` says how to turn JavaScript on. In the web copy, under its service worker, a page whose script never
  ran (and that threw nothing) first loads again by itself, once a minute a tab at most: the worker ends a download it
  gave up half way, and answers the second load from its copy (On an iPhone (the web app)); the card comes after that.
  The Files app only previews `dist/index.html` and runs no scripts: open the page's https address in Safari.

What is verified: the classifier's words against real user agents (iOS 18 and 26 Safari, iOS Chrome, in-app
browsers, Android Chrome and WebView, Firefox and Chrome on Linux, Edge on Windows, the Windows app) in
`bootFailure.test.ts`; the watchdog in a fake page in `bootWatchdog.test.ts`, and both against the Safari check's
own reading of a card (`judge`, `judgeCut`); and in headless Chromium
(`tools/browser/smoke.mjs fail`) WebGPU taken away, a genuinely insecure origin, no adapter, a hung boot, a cut-off
download, the page's device lost (by a wrapped `lost` promise), a realm halt and a throwing frame, each with the right
card and Restart focused, Enter restarting and a stand-in pad reaching the console. Not verified, and needing the
device: the words and settings paths on a real iPhone, the home-screen app, the Windows app's WebView2, a real driver
reset and a real pad.

## Languages

The page's words come from catalogs in `src/lang` (English is the source; `docs/translating.md` is the guide for
translators). This first slice translates the touch Menu, the pad's menu and the Language item on Sloane's card;
the HUD, the cards, the onboarding, the first walk and the console still speak English, and are next.

- **Which language.** `?lang=` for one visit, else the language chosen and kept (key `civic-simulation:lang:v1`),
  else the device's own where a catalog is complete for it (its region too: numbers are written as the device's
  region writes them, and `<html lang>` names it to a screen reader), else English. French, Spanish, Brazilian
  Portuguese and German are **previews**: complete for what is translated so far, but never chosen for a device by
  themselves; a player picks one. A line whose English changed after it was translated shows in English until it is
  translated again, so a preview never shows an out-of-date sentence.
- **Choosing.** The touch Menu's and the pad's menu's **Language** item (the globe) steps through Auto, English,
  Français, Español, Português (Brasil) and Deutsch, the menu staying open; each is named in its own language, so a
  player who cannot read the current one can still find theirs. Sloane's card has the same item under Help. The
  console's `lang` does the same by tag.
- **What is checked.** Every line of every language parses; a translation has only English's keys, the same values
  and choices, and the plural forms its own language uses; no line carries a direction override, a hidden character,
  markup, a web address or anything the 14A screen refuses (`src/lang/catalogs.test.ts`). A language written in a
  script other than Latin is not offered until the 14A screen reads that script. The translations in this slice
  were written by Claude and have not yet been read by a native speaker of each language.
- **Not yet.** Right-to-left languages, fonts for other scripts, speech in other languages (the page's own
  recogniser and the voices are English), Sloane's model answering in the player's language, and the installers'
  and operating systems' own language settings.

## Constraints

- **Single file.** `vite-plugin-singlefile` inlines everything, and Rapier's WASM ships embedded. Do
  not add a `public/` directory. The build embeds `NOTICE.md` and every bundled package's license text
  at the end of `dist/index.html`, and fails if `package.json`'s version differs from `BRAND.version`. The
  network host (`10_Network/replication.node.ts`) is Node-only and never bundled: `tsconfig.app.json` excludes
  `src/**/*.node.ts`, `tsconfig.node.json` includes it, and `airgap.test.ts` proves no page source imports it.
- **File size.** `dist/index.html` is about 14 MB, about 3.7 MB more than before, since it carries the in-page
  model's runtime (wllama's WebAssembly build of llama.cpp, 8.8 MB, committed gzipped as
  `third_party/wllama/3.8.1/wllama.wasm.gz` and embedded as base64, about 3.2 MB, with wllama's JavaScript) beside
  the surveyed region's 3.4 MB. The physics engine's own WebAssembly (Rapier's, 3.3 MB) is stored deflated, about
  1.6 MB as base64 where it was 4.4 MB, and its worker inflates it as the engine starts (`vite.config.ts`
  `deflateRapier`, the browser's own DecompressionStream), which brought the file down to about 12 MB.
  `tools/verify/page_dist.mjs` (after every build in CI) fails unless `dist/` holds exactly `index.html`, no larger
  than its budget (the measured size plus 3 %), with no `.gguf` file, naming only the reviewed hosts. The shaders kept
  as `.wgsl` files ride in it without their comments (`vite.config.ts` `leanShaders`,
  `01_Initialize_World/leanWgsl.node.ts`: about 83 KB less, since the crowd's shaders are in the page's bundle and in
  the physics worker's); every line keeps its number, so a compilation message still names the file's line, and each
  file's licence header stays. `dist/index.html` carries no model and never will: a model is a file kept in the
  browser, the operator's own or the one the web copy serves beside its page (`dist-web/models/`, put there after the
  build by `tools/web/siteModel.mjs`, which refuses any folder but the web copy). The build checks the embedded
  runtime against its pinned sha256 and against the npm package's, and the page checks it again before it runs.
- **Network.** The page sends nothing off this machine but to its own site, by construction, in three layers
  (`02_Define_The_Rules/airgap.ts`). The gate: `loopbackOnly` is the one definition of "this machine" (http, https, ws
  or wss to `localhost`, `127.0.0.0/8` or `[::1]`, with no credentials), and every client (the model providers,
  speech, the room client) asks it, or an alias of it, before anything is sent. The guard: `main.tsx` calls
  `installAirgap(globalThis)` before anything else, and `physics.worker.ts` and `speech.worker.ts` each on its own
  global; it replaces
  `fetch`, `WebSocket`, `EventSource`, `XMLHttpRequest.prototype.open` and `importScripts` with versions that refuse,
  in one sentence, any URL that is not loopback, the page's own origin or a `blob:`/`data:` URL the page made, removes
  `RTCPeerConnection`, `WebTransport` and `navigator.sendBeacon` outright, holds `window.open` to the same places, and freezes those properties, so an
  operator script or an injected one cannot put the originals back. The proof: `10_Network/airgap.test.ts` reads the
  source and fails if any runtime file names an address off this machine, or an outbound primitive outside its
  allowlist, or an allowlisted call site whose enclosing function does not go through the gate, or if any of the three
  entry points does not install the guard first. The page opens no connection at boot and polls nothing; on the web copy its
  only requests off this machine go to its own site, for the model served beside the page, once the city is on screen
  or when Sloane's card needs it, and for the speech pack, while the microphone is open (`App.tsx siteFetch`, held by
  `09_Cognition/siteModel.ts siteUrl` to a `models/` or `speech/` file
  beside the page: the manifest once a visit, the model once by the page itself unless it holds back (The site's model)
  or on a tap, the speech pack once a browser; the airgap test allowlists that one call site); the Claude provider
  needs a gateway on this machine (`http://localhost:8089`); `net join` reaches a host on this machine. What the guard
  cannot close from script (loads the HTML parser and CSS make, navigation, a remote `import()`, a fresh realm from an
  iframe or a blob worker, the browser's own speech recognition) is listed in `docs/zero-trust-audit.md`. Most of it
  is closed by the Content-Security-Policy `index.html` now carries: nothing loads from or connects to any host but
  the page's own and this machine, for the page and for the iframes and blob workers it could create (`connect-src`
  names only the page's own origin and loopback; `frame-src`, `object-src`, `form-action` and `base-uri` are
  `'none'`). Navigation and the browser's own speech recognition stay open, and the audit says so. Nothing of the
  network reaches the physics realm but a robot's joint frames and the setpoints the page admitted through the
  peripheral gate (see Robots). The in-page model asks the gate nothing, because it addresses nothing: its runtime
  runs in workers wllama makes from `blob:` URLs, where the guard is not installed, so the policy those workers
  inherit is what holds them, and the adapter never calls wllama's download paths (`airgap.test.ts` pins it; the
  audit has the row).
- **Integrity.** Inter-agent communication is hashed (`02_Define_The_Rules/integrity.ts`): the swarm's memory is
  a SHA-256 chain, an ask records the hash of the system prompt it sent, and every message between the page and a
  room host is sealed with an HMAC-SHA256 over its canonical body and sequence number, keyed by the session
  token; the host refuses, and counts, a frame whose seal fails or whose number does not rise (a replay), and the
  client drops one. The hashes prove what was sent and stored; they are not encryption.
- **WebAssembly.** The physics is WebAssembly (Rapier, in the physics worker). The fleet's track arithmetic is now
  WebAssembly too: `native/routing` is a dependency-free Rust crate (ring geometry, `pose_at`, `project_onto`,
  `next_stop`, `speed_limit_at` over a fixed arena) compiled to `wasm32-unknown-unknown` and committed as
  `06_Make_Decisions/routing.wasm.ts` (13 KB of WebAssembly as base64, with its SHA-256); the physics worker installs
  it at start (`routingWasm.ts`, `tracks.ts useRoutingCore`), and the TypeScript in `tracks.ts` stays as the reference
  and the fallback, proved equal by `routingWasm.test.ts`. `npm run native:wasm` rebuilds both generated modules
  reproducibly (byte for byte), and `npm run native:test` runs the Rust tests of every crate; the single-file build
  needs no Rust. The in-page model's runtime is the one WebAssembly module the repository does not build: wllama's
  own, pinned as published, and `tools/verify/wasm_airgap.py` (Python alone, so it runs where npm does not, the
  release bake included) holds its bytes to the pinned sha256 and its imports to the reviewed list, none of them named
  for a socket or a request. WebAssembly is a compilation target, not a lock: it raises the effort of reading the
  code, but anyone with the file can still disassemble it, and the TypeScript reference ships beside it.
- **Track B.** `?boot=tty` mounts the console with no engine, no WebGPU request and no worker, and `render off`
  stops drawing while the realm runs. A page-side simulation without a renderer is not attempted.
- **Content.** Civic and non-violent: the internal guideline is Canadian 14A. That is a film
  classification, so do not market the product as "14A-rated" (see `NOTICE.md`). Streets and districts
  have generic names. `02_Define_The_Rules/conduct.ts` holds the 14A conduct lines every agent's prompt opens with
  and the screen every prompt, answer, `say` line, agent name and role, player name and chat line passes (its word
  list is `conductLexicon.ts`); `collision.ts` states the physics
  side (no vehicle-on-vehicle contact, the balance machine wired with no vehicle ever a cause, no combat).
- **Geography.** The procedural city is generated: no map data, no real building, no real place's name. Its
  districts borrow only a general character (a southern-Ontario heritage main street, a Great Lakes waterfront). The
  surveyed map (in every build: `?region=on`) takes its geometry from open government data under the licences in
  `NOTICE.md`, never from share-alike sources. Its names are all fictional, and a pack in which a real one survives is refused.
  `compliance.test.ts` fails on any real place, landmark or street of the region named in the shipped source.
- **Brand names.** Control hints, labels and docs name positions and letters, not console makers or their
  button symbols. `compliance.test.ts` scans the source, the build config, the HTML shell, this README and the
  shipped notice for them, and checks that every runtime dependency (the physics worker's Rapier included) has
  its licence embedded in the build. The build itself fails if one is missing.
- **Licensing.** The game mechanics are under the ORC License; see `LICENSE` and `NOTICE.md`. The ORC
  License does not license software code. See the operator notes in `NOTICE.md` before a public
  release.

## Brand

The product is Crimson Noir: Agent City, named in one place, `src/brand.ts`: `BRAND.name` everywhere it fits, and
`BRAND.short`, "Crimson Noir", where it does not (the phone HUD, the home-screen label, the HAL handshake). The
terminal's host name and a recording's file name start `crimson-noir`.
The mark is the city's skyline from the cover art (`docs/cover.jpg`): an ink rounded square with a titanium hairline,
five towers in titanium, the tallest with a spire, and one crimson street line under them. `MonolithLogo.tsx` draws
it and `MONOLITH_SVG` in `brand.ts` carries it for the favicon and the boot splash (both keep the name of the earlier
Monolith mark); the Windows app's icons and the home-screen icons are rendered from the same shapes.
The design system is Crimson Noir (`brand/STYLE.md`): black glass over the city, anodized titanium text, one crimson
light, the system face, a 4pt grid. Its tokens are `brand/tokens.json`, the page reads them from
`src/brand/tokens.css` (custom properties and Tailwind utilities), the marks are in `brand/marks/`, and
`brand/preview.html` shows them; the Crimson Terminal's colours are the same tokens.
Trademark notes on the earlier candidate names are in the operator notes of `NOTICE.md`. Commission a clearance
search for Crimson Noir before you register it.

## Licensing

The product is dual-licensed (`LICENSE`): the core (`src/`, `crimson_noir_os/`, `native/`, `world/`, `brand/`, the page's
entry and build) is proprietary, copyright (c) 2026 Julian Cassius Subban, all rights reserved
(`LICENSES/LicenseRef-CrimsonNoir-Proprietary.txt`); the auxiliary tooling (`tools/`, `deploy/`, `.github/`,
`docs/`, the container build, the publish script and the Nix flake) is open source under MIT (`LICENSES/MIT.txt`); the game
mechanics are offered under the ORC License (`NOTICE.md`). Every source file opens with its licence header, and
`node tools/license/headers.mjs check` (CI's `license-headers` check) fails on a file without one.

**The licence gate.** `node tools/license/gate.mjs` holds the repository to `tools/license/policy.json`, and
`src/licenceGate.test.ts` runs it with every test run. It fails on four things a machine can see: a Rust crate, in
any of the six lockfiles, that the committed list (`tools/license/crates.json`) does not name or names under a
licence the policy does not allow (the permissive family, and MPL-2.0 for five crates by name); a name from the
policy's list of other owners' names in any text file; a picture, icon or packed data file with no entry saying
where it came from and whose it is; and a directory under `third_party/` without its licence text and notices. It
also prints what the policy marks as open, a question only the owner can answer; today that is the cover picture:
the owner generated it with Gemini and means to replace it, and until he does the plan it was made under and its
terms for commercial use are unread. CI's Rust job adds `crate-licences`
(`node tools/license/gate.mjs crates --check`), which reads
every crate's licence from the registry with `cargo metadata` and fails when the committed list differs. After a
lockfile changes, `node tools/license/gate.mjs crates --write` rewrites the list, and its diff shows what the change
brought in. The gate is not legal advice: it proves the files match the policy, not that the policy is enough.
`docs/ip-audit.md` (§8) records what its first run found and what is left for the owner and a lawyer.

**The notices of the Rust crates inside the apps.** The apps for Windows, Linux, macOS, Android and iOS are built
with open-source Rust crates, and most of their licences ask that the copyright notice and the licence text travel
with every copy. `src-tauri/notices/RUST-CRATES.txt` is those notices, in eight sections: one line for each crate of
`src-tauri/Cargo.lock` with the licence it declares and where it is published; where the source of each MPL-2.0
crate is, exactly as used; every licence, copyright and notice file the crates ship in their own packages, each
distinct text once, under the crates and file names that ship it; for a crate whose package has no licence text of
its own, its authors, the licence taken and that licence's text; the licence files that sit inside a package, below
its top folder; the notices written inside source files; the files in a package that are already built; and the
Rust standard library's own notices. Nobody writes it by hand: `node tools/license/notices.mjs --write` writes it
from the lockfile, the crates' packages and the Rust toolchain, and CI's `crate-licences` check (`--check`) fails
when the committed file is not what they give, so a changed lockfile cannot go out with stale notices.

A package can carry other people's work in three ways that its manifest does not declare, and the tool takes none
of them on its own word. Each must be accounted for by a rule in `tools/license/policy.json` (`notices`) that
records a reading of the file, and anything without a rule stops the run. The tool holds a rule to the file it
names (the words its notice starts and ends with, a built file's hash, the condition under which no app is built
with it) and cannot judge the reading itself. The rules in the repository were written while the tool was built,
with each file open; no lawyer has reviewed them, and `docs/ip-audit.md` (§8) says what is left for one.

- **A licence file inside the package** (`notices.nested`) covers something the package carries, not the crate as a
  whole: a library in C or C++, or tables made from someone else's data. The rule says what the file covers, and its
  text is reproduced. A rule may instead say that no app is built with what the file covers, or that the text is one
  of several licences the part is offered under and not one this product takes (then it names the files of the
  licences that are, which must be reproduced); the text is left out, and the file is still named in the fifth
  section with the reason.
- **A notice written inside a source file** (`notices.inSource`), where a crate has taken code from another project
  and the notice came with it at the head of a file. Every text file of every package, but for its licence files
  and the crate's own manifest, is searched for the wording by which the BSD licences, the MIT License, the ISC
  licence and the W3C's licence ask that their notice go with copies, for a notice that asks to be preserved, for a
  copyright line with the name of the MIT, a BSD or the ISC licence beside it, for the names of the GNU licences
  (in full or in short) and of the Mozilla Public License, and for copyright tags in SPDX's form. The rule gives
  words of the lines where the notice starts and ends, and that excerpt is reproduced under the file's name; it
  must hold a copyright line, and what is left of the file must hold no other notice. The search knows those wordings and no others: a notice in other
  words is not found, and neither is code that names the project it was written after and carries no notice of
  it. The sixth section says so, and `docs/ip-audit.md` names the cases of the second kind that are known.
- **A file that is already built** (`notices.binaries`): a library, an object, a program, known by its name or by
  how its bytes begin. The rule says what it is and gives the SHA-256 of every file that was read for, so another
  file is another reading. Where it is somebody else's work that an app is built with and the package gives no
  terms for it, the rule also names a committed copy of the terms it was published under
  (`src-tauri/notices/carried/`), which is reproduced, with where they were read. Today that is one thing:
  Microsoft's WebView2 loader, which the Windows apps link from the `webview2-com-sys` crate.

"No app is built with it" must name what makes it so, and cargo is asked on every run. A cargo feature that must be
on is looked for in each app's own build (`cargo tree` for each Rust target of each app, with the features that app
is built with and the one the Tauri command line adds to every build, `tauri/custom-protocol`; the list is `BUILDS`
in the tool, held to the build matrix by a test), because cargo's one answer for all platforms says a feature is on
when any platform has it on. A feature that must be off and the one
platform a crate is taken for are read from that one answer, where a wrong answer can only be a refusal; a feature
a rule names must be one the crate declares, so a mistyped name cannot pass for a feature that is off. Other
reasons are that no app's build takes the crate at all, that the file is the crate's build script, that it is a
document, or that it lies among the package's own tests and examples. The day a dependency change makes a reason
untrue, the check fails instead of the notices going stale. One limit: for a crate that only build scripts and
macros use, cargo answers for the machine the check runs on, not for the machine the app is built on. Nothing of
such a crate is in an app, and no rule rests on one. A crate that comes from anywhere but crates.io, and a licence
file or a notice that is not UTF-8, stop the run too: both are decisions for a person.

The standard library is not in the lockfile, yet every app is built with it. Its notices are the Rust project's own
statement (`share/doc/rust/COPYRIGHT-library.html` in the toolchain), reduced to plain text, for the rustc the
workflows pin (`RUST_TOOLCHAIN`). `--check` on a machine with another rustc says so and stops, since that rustc's
statement is not the one the apps are built with; after the pinned version changes, write the file again with the
new toolchain. The statement does not depend on the machine: for 1.97.0 it is the same file, byte for byte, in the
toolchains for Linux x86-64, Windows x86-64 and macOS arm64.

The file travels two ways. It is compiled into the app's own program
(`src-tauri/src/notices.rs`), so a copy that is one file and nothing else, the bare Windows `.exe` or the library
inside a phone's package, still holds it whole as plain text. And it is among every package's resources as
`licenses/RUST-CRATES.txt` (`src-tauri/tauri.conf.json` `bundle.resources`): beside the program in a Windows
install, under `usr/lib/Crimson Noir Agent City/` in the Linux packages, in `Contents/Resources/` of the macOS app.
The build matrix reads what it built (`node tools/license/notices.mjs carried <file>...`, an `.apk` or `.ipa` read
as the archive it is) and fails when the notices are not inside whole, and the Linux and macOS package checks fail
on a package without the file at its committed size. The boot media of Crimson Noir OS are not part of this: they
link two crates, which `NOTICE.txt` covers. Like the gate, this is a machine check and not legal advice.

## What is proven on which platform

The product is meant to run widely: the web copy in every browser that has WebGPU, an app built for five systems
(the iPhone one unsigned, for a developer to sign, not to install), a launcher for NixOS, and Crimson Noir OS
booting under UEFI on three kinds of processor. The checks that run on every change
cannot hold most of those machines in their hands, so this section does not say "it works on X". It says, platform
by platform, what a check shows, what a recorded run on a real device shows, and what nothing shows yet.

It is written by a tool and held to the repository. The data is `tools/verify/support.json`;
`node tools/verify/support.mjs --write` writes the lines between the two markers below from it, and
`src/supportTable.test.ts` fails, with every test run, when
- a line the data names is gone. In a workflow that is one line of the named job: a step's name, the line of a job
  that calls another workflow, a build-target entry, a line of a step's script. Elsewhere it is a test's title, a
  scenario's check or a line of a script. A text that stands on two lines is refused, because one of them could go
  and nobody would be told;
- that line is a comment. In a workflow: a line that starts with `#`, or what follows ` #` on a line. Elsewhere: a
  line that starts with the comment mark of the file's kind, or any line of a block comment opened on a line of its
  own. A comment that follows code on the same line is not seen;
- the check on that line is switched off: a step or a job with `if: false`, bare, quoted or as an expression; a
  test that is skipped where it is named, or can be (`.skip(`, `.todo(`, a skip or todo option that is not a plain
  false); a Rust test marked `#[ignore]` under a step that does not ask for those. Where a job's steps are written
  in a way the tool does not read, it says so and does not pass the proof;
- a step is said to run a file and the data's list of steps (`runs`) does not bear it out. That list says once for
  each step which files it runs, and names the lines that make it so: the step's own command, then the line of the
  script that command reaches. Those lines are held to the repository like any proof;
- a cell says "yes" and every check it names is in a workflow that runs only for a tag, on a schedule or by hand,
  or in one whose `on:` the tool cannot read;
- a cell says a check shows something and names no check, or says nothing shows it and does not say what would;
- a real device is claimed by a check (a hosted runner is not the device), a run on a real device is anchored to
  anything but the sentence of a document that records it (the lines below quote those sentences, and do not
  count), or a document is given as the proof of a check;
- a target the build matrix builds has no row;
- a workflow is added, removed or renamed, or one changes whether it runs for pull requests or on main: the test
  holds the list of workflows as it was read by hand, and a new one fails it until it has been read and added;
- the data holds a field the tool does not read, or a key written twice, so that something it says would be lost,
  or a name, a note or a remark that Markdown would read as markup;
- the lines below are not what the data gives.

So a claim here cannot outlive the line that names its proof without a red run. What the tool cannot judge is
whether that check still runs as it did when the row was written, and whether it proves as much as the note beside
it says. A condition other than a plain false can switch a step or a job off under its name; a test can be skipped
from another line; a path filter can stop matching; a step can run only a part of the file it is said to run (one
scenario of many, one of two modes), and a proof is held to the file, not to the part. That reading is not the
tool's. It was made by the AI assistant that wrote the rows, and gone over four times by assistants of the same
kind. In the first review the readers of the rows raised 22 points (two of them faults of the tool), each of which a
second run tried to refute, and the reader of the tool, its tests and these words raised 19, which had no second
reading. A second check of the answers raised 28 more: 8 on the rows and the list of steps, 16 on the tool and its
tests, 4 on wording; no second reader tried those, and the author went through each against the code. The Safari and
iPhone rows were then rewritten for the Safari check, and a reader of them raised 20 points: a second run tried 12
and upheld 9, and the author tried the other 8 against the code. And once thirteen pull requests had merged since
the rows were last held to the code, three readers held every row and every remark against the repository as it
then stood, each followed by a run that tried to refute what it raised: 16 points, of which 15 were upheld. All are
answered. No person has signed any of it off, and the reading has to be made again whenever a check changes: the
test tells when a line a row names has gone, not when the row has gone stale beside it. Nor is a "yes" a
promise for hardware no check has: where the last column says "no", no sentence in this repository records the
platform running on a real device, and only such a record can change it. "By hand" means such a sentence exists; it
does not always name who ran it.

<!-- support-table: begin (written by `node tools/verify/support.mjs --write` from tools/verify/support.json; edit that file, not these lines) -->

| Platform | Built | Package checked | Started | Keys and mouse | Touch | Gamepad | Auto-scaling | Default model | Real device |
|---|---|---|---|---|---|---|---|---|---|
| Web copy: Chrome, Edge or Brave on a desktop | yes | yes | yes | yes | in part | in part | yes | in part | by hand |
| Web copy: Firefox on a desktop | yes | yes | no | no | no | in part | in part | no | no |
| Web copy: Safari on a Mac | yes | yes | in part | no | n/a | no | in part | no | no |
| Web copy: a browser on an Android phone | yes | yes | in part | in part | in part | in part | in part | in part | by hand |
| Web copy: Safari on an iPhone or iPad | yes | yes | in part | in part | in part | in part | in part | no | no |
| Web copy: a headset's browser (WebXR) | yes | yes | no | no | in part | in part | in part | no | no |
| Windows app, x64 | yes | in part | no | no | no | no | in part | in part | by hand |
| Windows app, arm64 | yes | in part | no | no | no | no | in part | no | no |
| Linux app, x64 | yes | yes | in part | in part | no | no | in part | yes | no |
| Linux app, arm64 | yes | yes | no | no | no | no | no | in part | no |
| macOS app, universal | yes | yes | no | no | n/a | no | in part | in part | no |
| Android app (.apk) | yes | in part | no | no | no | no | no | no | no |
| iPhone app (.ipa, unsigned) | in part | in part | no | no | no | no | no | no | no |
| NixOS launcher (the flake) | yes | yes | in part | yes | no | in part | yes | in part | no |
| Crimson Noir OS, UEFI x86-64 | yes | in part | yes | yes | n/a | n/a | in part | n/a | no |
| Crimson Noir OS, UEFI arm64 | yes | in part | yes | yes | n/a | n/a | in part | n/a | no |
| Crimson Noir OS, UEFI RISC-V 64 | yes | in part | yes | yes | n/a | n/a | in part | n/a | no |

The columns:
- **Built**: CI builds this platform's copy from the commit.
- **Package checked**: CI opens what it built or published and checks what is inside.
- **Started**: CI starts it and sees it come up.
- **Keys and mouse**: CI presses keyboard or mouse controls in it and sees the effect.
- **Touch**: CI drives its touch controls and sees the effect.
- **Gamepad**: CI drives a gamepad in it and sees the effect.
- **Auto-scaling**: CI runs its auto-scaling decisions: quality tier, sizes, tutorial wording, default model.
- **Default model**: CI shows the default local model is carried and answers.
- **Real device**: a recorded run on a real device shows it working.

The words:
- **yes**: a check named in the data shows it for this platform, in a workflow that runs for pull requests or on main
  (not only for a tag, on a schedule or by hand); the note says when that is not every change.
- **in part**: a named check shows a part of it, or shows it in a stand-in (a desktop browser set to a phone's size,
  a test fed a device's readings, an emulator); the note says which.
- **by hand**: a sentence in this repository records a run on a real device, and no check repeats it; the note says
  what was run and what the sentence leaves out.
- **no**: nothing shows it; the note says what would.
- **n/a**: the question does not apply to this platform; the note says why.

Every "yes" and "in part" names its check in `tools/verify/support.json` (284 proofs for 17 platforms; 7 more are
sentences that record a run on a real device), and a test fails when a named line is renamed or removed, or is
commented out (a comment mark at the start of its line, or a block comment opened on a line of its own). What each
check is said to show is written beside it in that file. Below, platform by platform, is every cell that is not a
plain yes.

**Web copy: Chrome, Edge or Brave on a desktop** (`web-chromium-desktop`)
- Built: yes. One build serves every browser. Each pull request and push to main builds the page and holds it to a
  single file within its size budget.
- Package checked: yes. On main only: after each publish and hourly, a sync check compares the published copy's
  commit stamp with the newest green commit. Page bytes are not compared. Still to show: A check that fetches the
  published page and compares it with a build of the commit it names.
- Started: yes. Every change. Linux Chrome only, headless, on a software adapter with a light load (512 people, no
  onboarding, no sound). Never Edge, Brave, Windows or macOS. Still to show: The desktop scenario on Windows and
  macOS runners and in Edge and Brave; one run with the default load; one run of the published address.
- Keys and mouse: yes. Every change. In Linux Chrome injected keys and the mouse press each of the 15 control
  actions, each effect read back; the look both captured and as a drag. Still to show: A, S, D and the arrow keys on
  foot, the [ key and steering at the wheel; then a real keyboard and mouse.
- Touch: in part. Every change: this Chrome as Windows with touch points. A touch brings the buttons at 1080p, judged
  valid there and at 1440p and 4K, where the stick walks. Still to show: Each touch button pressed on a desktop page
  (only the stick is); touch beside a moving mouse in a browser; a real two-in-one or touch monitor. Shown by:
  `tools/browser/smoke.mjs`, `bigscreen: on a desktop with a touch screen of 2560x1440 and of 3840x2160 the touch
  buttons keep the size they have at 1920x1080, the page judges their layout valid, and the stick walks the avatar`
  (run by `ci.yml`, job `browser`, `scenarios in Chrome (a desktop, an iPhone, a file, Ultra and Peak, lite, the
  console alone`); `src/04_Connect_Hardware/input.test.ts`, `a touch laptop: a finger brings the touch overlay, the
  mouse moving again puts it away` (run by `ci.yml`, job `page`, `tsc, oxlint, the test suite, the build, the smoke
  test, the agent`).
- Gamepad: in part. A script stands in for the browser's gamepad list: no real pad, no browser mapping. Through it
  each of the 15 control actions is pressed and its effect read. Still to show: A virtual pad device under a headed
  Chrome, or a real pad: a browser's own reading of a pad's buttons and sticks is never exercised. Shown by:
  `tools/browser/smoke.mjs`, `every control action was pressed`, `controls: pad: Hide HUD in the pad menu hides the
  HUD, and Show HUD shows it again`, `split: a pad without the standard mapping walks player 1 (read by position)`,
  `tty: A types the highlighted key, the d-pad steps, and Back to the city is not pressed` (all run by `ci.yml`, job
  `browser`, `scenarios in Chrome (a desktop, an iPhone, a file, Ultra and Peak, lite, the console alone`).
- Auto-scaling: yes. Every change, headless Chromium, a software adapter: tier range, a faked big card starting on
  Ultra, the interface doubled at 3840x2160, on screen at 8 sizes. Still to show: A real GPU to see a tier held; a
  real 4K screen or TV: these sizes are set by emulation. Above 1080p only the first view, a talk and the console are
  read.
- Default model: in part. On each publish the real model is checked against its pin. In Chrome only a 153 KB stand-in
  is fetched, kept and answers; the real one answers in no browser. Still to show: A browser run that loads the real
  pinned model and gets an answer; a check that fails when the published address does not serve it. Shown by:
  `web.yml`, job `build`, `model beside the page (dist-web/models/ only), checked against the pin`;
  `tools/browser/smoke.mjs`, `sitemodel: after Get it a fresh browser gets the model by itself: a toast says it is
  kept`, `sitemodel: on the next visit Sloane answers with the model the page got, asking this site for nothing
  more`, `inpage: ask design: hi is answered by the model in this page:` (all run by `ci.yml`, job `browser`,
  `scenarios in Chrome (a desktop, an iPhone, a file, Ultra and Peak, lite, the console alone`).
- Real device: by hand. Recorded by hand: headless Brave on one integrated GPU at 1280x720, 75 to 85 fps. No sentence
  records a visible window, Chrome, Edge, Windows or macOS. Still to show: A person playing the published copy in
  Chrome or Edge on a named computer, and a dated sentence recording it. Recorded in: `MANUAL.md`, `Verified in
  headless Brave (WebGPU, AMD GCN-5 integrated GPU`, `Under the cinema camera, measured in headless Brave on this
  machine (AMD integrated GPU):`.

**Web copy: Firefox on a desktop** (`web-firefox-desktop`)
- Built: yes. One build serves every browser. Each pull request and push to main builds the page and holds it to a
  single file within its size budget.
- Package checked: yes. On main only: after each publish and hourly, a sync check compares the published copy's
  commit stamp with the newest green commit. Page bytes are not compared. Still to show: A check that fetches the
  published page and compares it with a build of the commit it names.
- Started: no. No Firefox engine loads the page in any workflow. Only the recovery card's words for a Firefox user
  agent are tested, in Node and in Chrome posing as Firefox. What would show it: A real Firefox driven over
  WebDriver, as safari.mjs drives Safari (smoke.mjs speaks only Chrome's protocol), on a runner whose Firefox gives
  WebGPU.
- Keys and mouse: no. No Firefox run, so no key or mouse event ever reaches the page in that engine. What would show
  it: The desktop scenario's keys and mouse sent to a real Firefox.
- Touch: no. No Firefox run. Touch is driven only in Chrome under a phone profile. What would show it: A Firefox run
  with touch events, or a real Firefox on a touch screen.
- Gamepad: in part. Node tests only, fed what Firefox reports of a pad: its id format, no standard mapping, triggers
  at 0 until pressed. No Firefox run, no real pad. Still to show: A real pad, or a virtual one, read through
  Firefox's own gamepad list. Shown by: `src/04_Connect_Hardware/gamepad.test.ts`, `a browser that reports untouched
  triggers as 0 (Firefox) gets the full layout once they have been pressed`, `pad ids: Chromium and Firefox
  vendor/product, clean names` (all run by `ci.yml`, job `page`, `tsc, oxlint, the test suite, the build, the smoke
  test, the agent`).
- Auto-scaling: in part. Node tests only, fed two things Firefox reports: no memory figure and no connection facts.
  No Firefox user agent row, and nothing runs in Firefox. Still to show: A headless Firefox run with WebGPU on that
  reads the page hints, tier and layout; a profile row with what Firefox really reports. Shown by:
  `src/05_Observe_Environment/governor.test.ts`, `Safari and Firefox report no memory` (run by `ci.yml`, job `page`,
  `tsc, oxlint, the test suite, the build, the smoke test, the agent`); `src/09_Cognition/siteAuto.test.ts`,
  `Firefox, Safari, Brave: nothing said, nothing held` (run by `ci.yml`, job `page`, `tsc, oxlint, the test suite,
  the build, the smoke test, the agent`).
- Default model: no. The manual says Firefox lacks WebAssembly pieces the in-page model needs, so the script answers
  there. No Firefox run shows either outcome. What would show it: Firefox gaining the pieces the runtime asks for;
  until then a Firefox run showing that the script answers and the reason is named.
- Real device: no. No sentence in the repository records the web copy seen in Firefox on a real computer. What would
  show it: A person opening the published copy in a current Firefox and a sentence recording what it showed.

**Web copy: Safari on a Mac** (`web-safari-mac`)
- Built: yes. One build serves every browser. Each pull request and push to main builds the page and holds it to a
  single file within its size budget.
- Package checked: yes. On main only: after each publish and hourly, a sync check compares the published copy's
  commit stamp with the newest green commit. Page bytes are not compared. Still to show: A check that fetches the
  published page and compares it with a build of the commit it names.
- Started: in part. Every change, on hosted Macs. macOS 26: Safari must draw the probe's pieces and start the city,
  each not judged if its GPU hangs. macOS 15: the no-WebGPU card. Still to show: A Mac with a real GPU: the hosted
  one is virtual, and the manual says it hung at every start of the city, which the check marks not judged in a green
  run. Shown by: `tools/browser/safari.mjs`, `this browser has a GPU for WebGPU, as this runner is expected to give
  it`, `Safari draws each kind of work the city's renderer asks of a GPU`, `a Mac with no WebGPU in Safari is told
  macOS 26 brings it`, `the city runs (${want.why})` (all run by `iphone.yml`, job `mac`, `The web copy in Safari on
  this Mac`).
- Keys and mouse: no. The Safari runs open the page and read what it shows; they send it no key and no mouse event.
  What would show it: The desktop scenario's keys and mouse sent to Safari on macOS.
- Touch: n/a. A Mac has no touch screen.
- Gamepad: no. The Safari runs connect no pad and judge none. Where the page shows its card, the card polls Safari's
  own gamepad list; no check reads what that returns. What would show it: A real pad read through Safari on a Mac.
- Auto-scaling: in part. Node tests only: a Safari on Mac user agent with an empty adapter line starts on Medium and,
  without touch, is no tablet. The Safari runs judge no tier. Still to show: The Safari run on macOS 26 judging the
  tier and the layout Safari is given; a real Mac for frame rate. Shown by:
  `src/05_Observe_Environment/governor.test.ts`, `userAgent: MAC_SAFARI }), { mobile: false, gpuClass:`,
  `maxTouchPoints: 0 }).mobile, false)`, `Safari and Firefox report no memory` (all run by `ci.yml`, job `page`,
  `tsc, oxlint, the test suite, the build, the smoke test, the agent`); `src/09_Cognition/siteAuto.test.ts`,
  `Firefox, Safari, Brave: nothing said, nothing held` (run by `ci.yml`, job `page`, `tsc, oxlint, the test suite,
  the build, the smoke test, the agent`).
- Default model: no. The manual says Safari lacks WebAssembly pieces the in-page model needs, so the script answers
  there. The Safari runs ask for no answer, so show neither. What would show it: Safari gaining the pieces the
  runtime asks for; until then the Safari run showing that the script answers and the reason is named.
- Real device: no. No sentence in the repository records the web copy seen in Safari on a real Mac. What would show
  it: A person opening the published copy in Safari on a Mac with macOS 26 or newer, and a sentence recording what it
  showed.

**Web copy: a browser on an Android phone** (`web-android`)
- Built: yes. One build serves every browser. Each pull request and push to main builds the page and holds it to a
  single file within its size budget.
- Package checked: yes. On main only: after each publish and hourly, a sync check compares the published copy's
  commit stamp with the newest green commit. Page bytes are not compared. Still to show: A check that fetches the
  published page and compares it with a build of the commit it names.
- Started: in part. Stand-in: Linux Chrome given an Android phone's user agent, client hints, touch screen and a
  faked phone GPU name, on a software adapter. No Android system. Still to show: Chrome in an Android emulator whose
  GPU gives WebGPU, or a real phone on a device farm. Shown by: `tools/browser/smoke.mjs`, `lite: the page sees the
  faked phone (adapter, client hints, memory, pixel ratio)`, `lite: frames are drawn and the crowd runs` (all run by
  `ci.yml`, job `browser`, `scenarios in Chrome (a desktop, an iPhone, a file, Ultra and Peak, lite, the console
  alone`); `tools/browser/kernels.mjs`, `kernels.mjs: every pass of every kernel compiled` (run by `ci.yml`, job
  `browser`, `scenarios in Chrome (a desktop, an iPhone, a file, Ultra and Peak, lite, the console alone`).
- Keys and mouse: in part. Under the Android profile only console text is typed, as injected key events. The page's
  on-screen keys are shown or offered there but never tapped. Still to show: Taps on the on-screen keys under the
  Android profile; a real phone's own keyboard needs the device. Shown by: `tools/browser/smoke.mjs`, `lite: hardware
  names the phone class, the lite profile and its 2,500 lanes`, `prompt is served by the on-screen keys, the phone`
  (all run by `ci.yml`, job `browser`, `scenarios in Chrome (a desktop, an iPhone, a file, Ultra and Peak, lite, the
  console alone`).
- Touch: in part. Under the Android profile, held upright, injected touches tap, hold or drag each of the 15 control
  actions and each effect is read back. No Android system. Still to show: An Android emulator or a real phone: Chrome
  on Linux with an Android user agent is not Android's own touch handling. Shown by: `tools/browser/smoke.mjs`,
  `every control action was pressed`, `touch: the Run button runs, faster than the walk`, `touch: the Reset button
  sets the car down again where it stands`, `lite: the Menu opens the console` (all run by `ci.yml`, job `browser`,
  `scenarios in Chrome (a desktop, an iPhone, a file, Ultra and Peak, lite, the console alone`).
- Gamepad: in part. No pad under the Android profile. In the same engine a script pad shows its glyphs beside the
  touch buttons (iPhone profile) and walks (desktop profile). Still to show: A pad paired with a real Android phone;
  no emulation reaches Android's own gamepad list. Shown by: `tools/browser/smoke.mjs`, `phone: a paired pad shows
  its glyphs and the touch buttons stay`, `left stick walks the avatar` (all run by `ci.yml`, job `browser`,
  `scenarios in Chrome (a desktop, an iPhone, a file, Ultra and Peak, lite, the console alone`).
- Auto-scaling: in part. Headless Chromium as an Android phone (user agent, touch, faked entry-level GPU) boots on
  Lite, glass solid; Node rows for other phone GPUs. No Android device. Still to show: An Android emulator or phone
  running its own browser with WebGPU, to read the real adapter line, tier and touch layout. Shown by:
  `tools/browser/smoke.mjs`, `lite: the governor starts it at tier -1, labelled Lite, in auto with the lite profile`,
  `lite: the glass is solid: the root says so and no panel or card blurs what is behind it`, `prompt is served by the
  on-screen keys, the phone` (all run by `ci.yml`, job `browser`, `scenarios in Chrome (a desktop, an iPhone, a file,
  Ultra and Peak, lite, the console alone`); `src/05_Observe_Environment/governor.test.ts`, `profile: phones and
  tablets` (run by `ci.yml`, job `page`, `tsc, oxlint, the test suite, the build, the smoke test, the agent`).
- Default model: in part. A 153 KB stand-in is picked by a touch tap and loads under the Android profile, and answers
  under the iPhone profile. The real model is pin-checked on publish. Still to show: Chrome on a real Android phone
  fetching the site's model and answering; the manual says neither was tried on a real phone. Shown by:
  `tools/browser/smoke.mjs`, `lite: ask file load runs it on the processor,`, `pwa: with the host gone the model kept
  in this page answers:` (all run by `ci.yml`, job `browser`, `scenarios in Chrome (a desktop, an iPhone, a file,
  Ultra and Peak, lite, the console alone`); `web.yml`, job `build`, `model beside the page (dist-web/models/ only),
  checked against the pin`.
- Real device: by hand. One entry-level phone on record: the city ran there in another Chromium browser while Chrome
  itself gave the page no graphics adapter. No tablet. Still to show: Chrome itself running the city on a real
  Android phone, and a tablet; a sentence recording each. Recorded in: `CHANGELOG.md`, `the same phone ran the city,
  and the card said Chrome`, `Found on a real Android phone: a GPU the phone took back while the city loaded in`;
  `MANUAL.md`, `The rule rests on that one phone and is untried on other Bifrost GPUs.`.

**Web copy: Safari on an iPhone or iPad** (`web-iphone`)
- Built: yes. One build serves every browser. Each pull request and push to main builds the page and holds it to a
  single file within its size budget.
- Package checked: yes. On main only: after each publish and hourly, a sync check compares the published copy's
  commit stamp with the newest green commit. Page bytes are not compared. Still to show: A check that fetches the
  published page and compares it with a build of the commit it names.
- Started: in part. Safari in the iOS Simulator must load the page and get its card: no adapter, or before iOS 26
  that it needs iOS 26. The city boots only in Chrome as an iPhone. Still to show: Safari on a real iPhone or iPad:
  no check runs the city in Safari on iOS, since the Simulator gives the page no GPU. Shown by:
  `tools/browser/safari.mjs`, `the page’s script ran to its end`, `the card sends an iPhone to no other browser, and
  says what brings WebGPU`, `an iPhone before iOS 26 is told first that it needs iOS 26, then where the update is`
  (all run by `iphone.yml`, job `iphone`, `The web copy in Safari on an iPhone, in the iOS Simulator`);
  `tools/browser/smoke.mjs`, `phone: an iPhone is treated as a touch device` (run by `ci.yml`, job `browser`,
  `scenarios in Chrome (a desktop, an iPhone, a file, Ultra and Peak, lite, the console alone`).
- Keys and mouse: in part. Stand-in: Chrome posing as an iPhone. Console text is typed as injected keys and a mouse
  move leaves the touch controls up. An iPad's keyboard is untried. Still to show: An iPad with a keyboard and
  trackpad in Safari; the manual says this was not yet tried. Shown by: `tools/browser/smoke.mjs`, `phone: a mouse
  moving over a touch-first screen keeps the touch controls`, `walkphone: the exit program typed in the console ends
  the walk from stage` (all run by `ci.yml`, job `browser`, `scenarios in Chrome (a desktop, an iPhone, a file, Ultra
  and Peak, lite, the console alone`).
- Touch: in part. Stand-in: Chrome as an iPhone, injected touches. Each of the 15 control actions is tapped, held or
  dragged and its effect read. Not Safari's touch handling. Still to show: Safari's own touch handling on a real
  iPhone: no city runs in the Simulator, so no check can touch it there. Shown by: `tools/browser/smoke.mjs`, `every
  control action was pressed`, `touch: the Handbrake button holds the car against a full throttle`, `touch: the Talk
  chip opens a conversation with the person near`, `phone: the virtual stick walks the avatar` (all run by `ci.yml`,
  job `browser`, `scenarios in Chrome (a desktop, an iPhone, a file, Ultra and Peak, lite, the console alone`).
- Gamepad: in part. Stand-in twice over: Chrome as an iPhone, and a script in place of the pad. It shows the pad's
  glyphs beside the touch buttons; the pad never walks there. Still to show: A pad paired with a real iPhone or iPad
  in Safari. Shown by: `tools/browser/smoke.mjs`, `phone: a paired pad shows its glyphs and the touch buttons stay`
  (run by `ci.yml`, job `browser`, `scenarios in Chrome (a desktop, an iPhone, a file, Ultra and Peak, lite, the
  console alone`).
- Auto-scaling: in part. Chromium posing as an iPhone (user agent, touch, 874x402): tier cap, touch layout at 14
  views; a Node test with Safari hints. The Safari run judges neither. Still to show: A real iPhone in Safari: no
  runner is one, and no emulator stands in for its GPU, heat or memory. Shown by: `tools/browser/smoke.mjs`, `phone:
  the governor keeps a phone at Medium or below`, `phone and tablet views, every control is on screen and clear of
  the others`, `chip moved up to the top row, clear of everything, its button reachable and on top` (all run by
  `ci.yml`, job `browser`, `scenarios in Chrome (a desktop, an iPhone, a file, Ultra and Peak, lite, the console
  alone`); `src/05_Observe_Environment/governorPhone.test.ts`, `phone 1: Safari 26 on the phone profiles as a phone:
  Low start, Medium cap, the phone crowd` (run by `ci.yml`, job `page`, `tsc, oxlint, the test suite, the build, the
  smoke test, the agent`).
- Default model: no. The manual says Safari cannot run the in-page model yet. CI's iPhone profile is Chrome, which
  can, so its model checks show nothing about an iPhone. What would show it: Safari gaining the WebAssembly pieces
  the runtime asks for, then a real iPhone; until then a check of what its runtime row says.
- Real device: no. No sentence records the web copy on a real iPhone or iPad; the manual lists the iPhone paths as
  not verified. What would show it: A person with an iPhone on iOS 26 or newer, in Safari, and a sentence recording
  the city, the touch controls and Add to Home Screen.

**Web copy: a headset's browser (WebXR)** (`web-headset`)
- Built: yes. One build serves every browser. Each pull request and push to main builds the page and holds it to a
  single file within its size budget.
- Package checked: yes. On main only: after each publish and hourly, a sync check compares the published copy's
  commit stamp with the newest green commit. Page bytes are not compared. Still to show: A check that fetches the
  published page and compares it with a build of the commit it names.
- Started: no. No browser enters a headset session in any workflow. Node tests on a fake session cover only the
  request, its refusals and its end. What would show it: A headset browser that binds WebXR to WebGPU, on a real
  headset; the manual says none has run it.
- Keys and mouse: no. The console's xr vr, typed, is one of the two ways into a session (the other is the menu's
  Headset item). No check presses a key in a headset browser. What would show it: A headset browser with a keyboard:
  xr vr typed in the console starting the session, and the keys read while it presents.
- Touch: in part. Hands, pinches and screen taps stand in for touch. Node tests feed fake hand poses to the page's
  mapper and see a tap or a walk. No browser, no session. Still to show: A real headset with hand tracking; a browser
  run with a fake session would show the wiring, not the tracking. Shown by:
  `src/04_Connect_Hardware/xrInput.test.ts`, `a quick still pinch is a tap; a slow one, a moved one, one that lost
  its pose` (run by `ci.yml`, job `page`, `tsc, oxlint, the test suite, the build, the smoke test, the agent`);
  `src/07_Execute_Actions/xrSession.test.ts`, `a phone screen and a gaze button tap on any press` (run by `ci.yml`,
  job `page`, `tsc, oxlint, the test suite, the build, the smoke test, the agent`).
- Gamepad: in part. Node tests only: fake headset controllers are fed to the page's mapper, which walks, turns,
  drives and pings. No browser, no session, no headset. Still to show: Real headset controllers in a headset browser;
  a script standing in for the session in Chrome would show the wiring only. Shown by:
  `src/04_Connect_Hardware/xrInput.test.ts`, `controllers are xr-standard tracked pointers with axes; hands,
  styluses, screens, gazes and pinches are pointers`, `every registry controller shape, as a pair and alone in either
  hand or none, can walk, turn`, `a pair drives: right trigger throttles, squeeze brakes, the lower face button
  pings, the upper enters` (all run by `ci.yml`, job `page`, `tsc, oxlint, the test suite, the build, the smoke test,
  the agent`).
- Auto-scaling: in part. Node tests only (source checks, fakes): under a headset the post chain is off, every frame
  is shown, the on-screen keys fold. No headset profile row or wording. Still to show: A headset with WebXR and
  WebGPU: none of it has run on one, and a stand-in would need the WebGPU binding the session asks for. Shown by:
  `src/07_Execute_Actions/xrWiring.test.ts`, `under a headset: the canvas resize waits, the post chain and the ghost
  are off, the pacer passes every frame through` (run by `ci.yml`, job `page`, `tsc, oxlint, the test suite, the
  build, the smoke test, the agent`); `src/07_Execute_Actions/cinema.test.ts`, `pacer passthrough: every tick is
  presented (a headset shows each of its frames)` (run by `ci.yml`, job `page`, `tsc, oxlint, the test suite, the
  build, the smoke test, the agent`); `src/04_Connect_Hardware/keysWiring.test.ts`, `a card that must be answered
  first closes the pad` (run by `ci.yml`, job `page`, `tsc, oxlint, the test suite, the build, the smoke test, the
  agent`).
- Default model: no. No headset browser runs in any workflow, so nothing shows the model fetched or answering there.
  What would show it: A headset browser fetching the site's model and answering, seen by a person or on a device
  farm.
- Real device: no. The manual says none of the headset path has been run on a physical headset. What would show it: A
  person with a headset whose browser binds WebXR to WebGPU, and a sentence recording what they saw.

**Windows app, x64** (`windows-x64`)
- Built: yes. On every pull request and every push to main a Windows runner builds the installer, the .msi and the
  bare .exe. Nothing built is started.
- Package checked: in part. The bare .exe is read for the open-source notices. The installer and the .msi are only
  counted and sized (over nine tenths of the model), never opened. Still to show: A step that lists or installs the
  installer and the .msi and checks the model, its licence files and the app inside. Shown by: `windows-app.yml`, job
  `build`, `Collect the installers and the bare executable`; `windows-app.yml`, job `build`, `The bare executable
  holds the notices of the Rust crates it is built with, whole`; `windows-app.yml`, job `build`, `Every file to
  publish is under 2 GiB, the most GitHub takes for one release asset`; `src/licenceNotices.test.ts`, `CI reads the
  registry for the notices, and the build matrix and the Windows workflow read what they built for them` (run by
  `ci.yml`, job `page`, `tsc, oxlint, the test suite, the build, the smoke test, the agent`).
- Started: no. Built on every change and never started: no window, no page load in the app's web view. What would
  show it: A job on the Windows runner that starts the built .exe under a driver and checks that the page loaded.
- Keys and mouse: no. No key press or mouse click is ever sent to the Windows app; its own title bar buttons are
  never clicked. What would show it: A launch job on the Windows runner that presses keys and clicks inside the
  started app.
- Touch: no. No touch input is ever sent to the Windows app. What would show it: A touch-screen Windows device, or
  touch events injected into the started app by a launch job.
- Gamepad: no. No gamepad is driven in the app. Its controller bridge is compiled for Windows and never run; only a
  unit test with a fake shell covers the page side. What would show it: A Windows machine with a controller plugged
  in; a launch job could only feed the page a fake pad.
- Auto-scaling: in part. Node tests only: the Windows web view user agent with the shell markers and a big card
  profiles as a desktop on Ultra. Nothing runs in the app web view. Still to show: A Windows runner that installs and
  starts the app and reads the tier, class and layout inside its web view. Shown by:
  `src/05_Observe_Environment/governorDesktop.test.ts`, `profile: the same machine in the native Tauri v2 shell is
  recognised (process.host) and profiles as the desktop it is` (run by `ci.yml`, job `page`, `tsc, oxlint, the test
  suite, the build, the smoke test, the agent`); `src/05_Observe_Environment/governor.test.ts`, `host: a Tauri v2
  window is told from a browser tab, by what Tauri injects` (run by `ci.yml`, job `page`, `tsc, oxlint, the test
  suite, the build, the smoke test, the agent`); `src/09_Cognition/siteAuto.test.ts`, `start: the same steps over the
  model it carries, with no connection, in the app` (run by `ci.yml`, job `page`, `tsc, oxlint, the test suite, the
  build, the smoke test, the agent`); `src/09_Cognition/modelFit.test.ts`, `adapters under 3.5 GiB are not counted,
  the rest summed as the launcher sums` (run by `ci.yml`, job `page`, `tsc, oxlint, the test suite, the build, the
  smoke test, the agent`).
- Default model: in part. Carried half only: the model is checked byte for byte before the build and each installer
  must exceed nine tenths of its size. The app is never asked. Still to show: A job that installs the installer,
  starts the app and gets one answer from the carried model, or a person doing so. Shown by: `windows-app.yml`, job
  `build`, `Checked byte for byte, then into src-tauri/models/ with its LICENSE and NOTICE (on every build, a cached
  file too)`; `windows-app.yml`, job `build`, `Collect the installers and the bare executable`;
  `src/07_Execute_Actions/desktopShell.test.ts`, `shellModelFetch: the one file, read by read in order, each piece
  asked only once the last is taken` (run by `ci.yml`, job `page`, `tsc, oxlint, the test suite, the build, the smoke
  test, the agent`).
- Real device: by hand. The manual records the installer and the bare .exe run on the owner's laptop. It says the
  .msi, the carried model and the controller are untried there. Still to show: A dated run of the current installer
  on a Windows machine: the city, the controls, the carried model answering, the .msi installed. Recorded in:
  `MANUAL.md`, ``the installer and `.exe` run on Julian's laptop``; `README.md`, `only the Windows app has been run
  on a device`.

**Windows app, arm64** (`windows-arm64`)
- Built: yes. On main after ci passes, and on pull requests that touch the shell or build tools: cross-compiled on an
  x64 Windows runner.
- Package checked: in part. Only the bare arm64 .exe is read, for the open-source notices, and each file must be
  under 2 GiB. The installer and the .msi are never opened. Still to show: A step that lists the installer and the
  .msi for the app inside; installing them needs a Windows on Arm machine. Shown by: `build-matrix.yml`, job `build`,
  `What was built holds the notices of the Rust crates it is built with, whole`; `build-matrix.yml`, job `build`,
  `windows-arm64) files=(out/windows-arm64/crimson-noir-app_*.exe)`; `build-matrix.yml`, job `build`, `Every file the
  target made is under 2 GiB, the most GitHub takes for one release asset`.
- Started: no. Cross-compiled on an x64 runner, which cannot run an arm64 program; the app is never started. What
  would show it: A Windows on Arm machine or CI runner; no workflow uses one.
- Keys and mouse: no. Never started, so no key or mouse input reaches it. What would show it: A Windows on Arm
  machine or CI runner, then keys and mouse driven in the started app.
- Touch: no. Never started, so no touch input reaches it. What would show it: A Windows on Arm tablet or touch
  laptop.
- Gamepad: no. Never started, so no gamepad is driven in it. What would show it: A Windows on Arm machine with a
  controller plugged in.
- Auto-scaling: in part. Node tests only: the same Windows web view row (with an x64 card) and an Arm laptop GPU row
  typed as a browser tab (Medium). Never both; no run on Arm. Still to show: A Windows on Arm runner or laptop that
  starts the app; a test row with the shell markers and the Arm GPU together. Shown by:
  `src/05_Observe_Environment/governor.test.ts`, `qualcomm / adreno-x1`, `host: a Tauri v2 window is told from a
  browser tab, by what Tauri injects` (all run by `ci.yml`, job `page`, `tsc, oxlint, the test suite, the build, the
  smoke test, the agent`); `src/05_Observe_Environment/governorDesktop.test.ts`, `profile: the same machine in the
  native Tauri v2 shell is recognised (process.host) and profiles as the desktop it is` (run by `ci.yml`, job `page`,
  `tsc, oxlint, the test suite, the build, the smoke test, the agent`).
- Default model: no. This package carries no model (the manual says not yet). No Windows app has a model runner: the
  page is to run the model. No check runs a model in this app. What would show it: A model carried or fetched in this
  app, then one answer on a Windows on Arm machine.
- Real device: no. No record of a run on a real machine. What would show it: A Windows on Arm machine; the manual
  says built by the workflow, not run on one.

**Linux app, x64** (`linux-x64`)
- Built: yes. On main after ci passes, and on pull requests that touch the shell or build tools: .deb, .rpm and
  .AppImage built on an x64 Linux runner.
- Package checked: yes. On main after ci passes: all three packages listed for the model, licence files and notices;
  the .deb held to a system library floor and to no network code.
- Started: in part. Installed .deb only, on main after ci passes: page script and console run under a virtual
  display. City not seen: the manual says WebKitGTK tried has no WebGPU. Still to show: A runner web view with GPU
  drawing, to assert the city; steps that start the .AppImage and install the .rpm. Shown by: `build-matrix.yml`, job
  `build`, `The .deb installed on this runner, and the installed app asked for one short answer in WebKitGTK`;
  `tools/browser/nativeE2e.mjs`, `page ran its module (window.__bootDone, main.tsx)`, `the console alone opens
  (?boot=tty, its full-screen terminal, its module ran) and draws no city` (all run by `build-matrix.yml`, job
  `build`, `The .deb installed on this runner, and the installed app asked for one short answer in WebKitGTK`);
  `native-e2e.yml`, job `e2e`, `The end-to-end run inside the app`.
- Keys and mouse: in part. After ci passes on main, and when the shell changes: a driver types console commands and
  reads answers. No city control; one click, if the recovery card shows. Still to show: The city drawn in the app on
  the runner, then walk, look and drive keys and the mouse driven there. Shown by: `tools/browser/nativeE2e.mjs`,
  `operator unlock, typed into the console, grants the ask of Sloane`, `ask hello, typed into the console, is put to
  Sloane` (all run by `build-matrix.yml`, job `build`, `The .deb installed on this runner, and the installed app
  asked for one short answer in WebKitGTK`); `tools/browser/nativeE2e.mjs`, `the console alone opens (?boot=tty, its
  full-screen terminal, its module ran) and draws no city` (run by `native-e2e.yml`, job `e2e`, `The end-to-end run
  inside the app`).
- Touch: no. No touch input is ever sent to the Linux app. What would show it: A touch-screen Linux machine, or touch
  events injected into the started app once the city draws there.
- Gamepad: no. No gamepad, real or faked, is driven in the Linux app. What would show it: A Linux machine with a
  controller, or a fake pad fed to the page inside the started app once the city draws there.
- Auto-scaling: in part. Model plan only (processor, 1 to 8 threads), in the installed app after ci passes on main.
  Tier, sizes, wording: nothing; no test has the web view hints. Still to show: A web view with WebGPU on the runner
  and the same run asserting tier, class and layout; a Node row with the Linux web view hints. Shown by:
  `tools/browser/nativeE2e.mjs`, `(the processor, 1-8 threads)`, `the mind names this app and the carried file` (all
  run by `build-matrix.yml`, job `build`, `The .deb installed on this runner, and the installed app asked for one
  short answer in WebKitGTK`); `src-tauri/src/runner.rs`, `fn
  the_plan_is_what_the_page_asks_on_a_computer_with_the_gpu_on_apple_silicon_alone` (run by `native-e2e.yml`, job
  `e2e`, `Rust tests and clippy, with the runner and the tiny model, then as every shipped build compiles it`).
- Default model: yes. On main after ci passes: the packages hold the model at its pinned size and the installed .deb
  app gives one short answer from it on the processor.
- Real device: no. No record of a run on a real desktop: the only runs recorded are on the CI runner, under a virtual
  display, and in the container that built it. What would show it: A Linux desktop with a GPU; the manual says not
  installed on a desktop, and GPU drawing in the app's web view is unverified.

**Linux app, arm64** (`linux-arm64`)
- Built: yes. On main after ci passes, and on pull requests that touch the shell or build tools: built natively on an
  arm64 Linux runner.
- Package checked: yes. On main after ci passes, on the arm64 runner: the three packages listed for the model and
  notices, the system library floor, no network code.
- Started: no. The steps that install the .deb and start the app are limited to linux-x64; the arm64 app is never
  started. What would show it: The same install-and-ask steps run on the arm64 runner, or a person with an arm64
  Linux machine.
- Keys and mouse: no. Never started, so no key or mouse input reaches it. What would show it: The x64 console run
  repeated on the arm64 runner, then city controls once the city draws there.
- Touch: no. Never started, so no touch input reaches it. What would show it: An arm64 Linux device with a touch
  screen.
- Gamepad: no. Never started, so no gamepad is driven in it. What would show it: An arm64 Linux machine with a
  controller.
- Auto-scaling: no. Built and its packages audited on an arm64 runner, never started. No check runs a scaling
  decision on arm64 and no test has the web view hints. What would show it: Install and start the .deb on the arm64
  runner as the x64 job does, and a web view with WebGPU to read the tier and layout.
- Default model: in part. Carried half only: the arm64 packages are listed for the model at its pinned size. It never
  answers in the arm64 app; the carried model is not run on arm64. Still to show: The install-and-ask steps on the
  arm64 runner, or a person with an arm64 Linux machine. Shown by: `build-matrix.yml`, job `build`, `The Linux
  packages carry the model, its LICENSE and NOTICE where the runner looks`; `native-llm.yml`, job `test`, `The
  real-model tests (hybrid, turn and think markers, the thinking block closed, an answer with no thinking, one asked
  to think, the kept context)`; `native-llm.yml`, job `test`, `runner: [ubuntu-24.04, ubuntu-24.04-arm, macos-15]`.
- Real device: no. No record of a run on a real machine. What would show it: An arm64 Linux machine or board with a
  display; the manual says the packages are checked, not run on a device.

**macOS app, universal** (`macos-universal`)
- Built: yes. On main after ci passes, and on pull requests that touch the shell or build tools: both slices built on
  a macOS runner into one .app and .dmg.
- Package checked: yes. On main after ci passes: .app, .dmg and zip checked for the model, licence files and notices;
  then both slices, their libraries, lowest macOS and symbols.
- Started: no. The workflow's own header says nothing starts the built macOS app: no window, no page load, the
  first-open refusal untried. What would show it: A person on a Mac with macOS 26 or newer. A step on the build's
  macOS 15 runner could open the .app, but WebKit there has no WebGPU: a card, not the city.
- Keys and mouse: no. Never started, so no key or mouse input reaches it. What would show it: A way to drive the page
  inside the started macOS app (no workflow has one), or a person on a Mac.
- Touch: n/a. A Mac has no touch screen, so the touch controls do not apply to this app.
- Gamepad: no. Never started, so no gamepad is driven in it. What would show it: A Mac with a controller.
- Auto-scaling: in part. Model plan only, when model code changes: an arm64 Mac runner loads the pinned model under a
  copy of the app plan. GPU asked, not required. App never started. Still to show: A Mac that opens the app: tier,
  sizes and wording in its web view are unchecked, and no test has that web view hints. Shown by: `native-llm.yml`,
  job `test`, `desktop plan, a few tokens of its greedy answer, and where its weights went`; `build-matrix.yml`, job
  `build`, `Metal in the Apple silicon slice alone, and AVX2-class code in the Intel slice`.
- Default model: in part. Carried: .app, .dmg and zip hold the model at its pinned size. It answers only when runner
  code or the model pin changes, in the runner library on an arm64 Mac. Still to show: One answer from the built app
  on a Mac; the x86-64 slice is never run anywhere. Shown by: `build-matrix.yml`, job `build`, `The macOS app, its
  .dmg and its zip carry the model, its LICENSE and NOTICE where the runner looks`; `native-llm.yml`, job `test`, `a
  few tokens of its greedy answer, and where its weights went`; `native/llm/tests/desktop.rs`, `fn
  desktop_model_answers_a_few_greedy_tokens_with_the_desktop_plan` (run by `native-llm.yml`, job `test`, `a few
  tokens of its greedy answer, and where its weights went`).
- Real device: no. No record of a run on a Mac. What would show it: A Mac of each kind (Apple silicon, x86-64) on
  macOS 26 or newer, where WebKit has WebGPU. The manual says not opened on a Mac; first-open workarounds untried.

**Android app (.apk)** (`android-apk`)
- Built: yes. On main after ci passes, and on pull requests that touch the shell or build tools: an arm64 .apk,
  cross-compiled and signed with a debug key.
- Package checked: in part. The .apk is read as an archive only for the open-source notices and must be under 2 GiB.
  Nothing checks the page inside, the signature or that it installs. Still to show: A step that verifies the
  signature and lists the page and libraries inside the .apk, or an install of it on an arm64 phone or an emulator
  that takes arm64 apps. Shown by: `build-matrix.yml`, job `build`, `What was built holds the notices of the Rust
  crates it is built with, whole`; `build-matrix.yml`, job `build`, `android-apk) files=(out/android-apk/*.apk)`;
  `build-matrix.yml`, job `build`, `Every file the target made is under 2 GiB, the most GitHub takes for one release
  asset`; `src/licenceNotices.test.ts`, `a built file holds the notices when they are inside it whole: a text file, a
  binary, or an entry of a zip archive` (run by `ci.yml`, job `page`, `tsc, oxlint, the test suite, the build, the
  smoke test, the agent`).
- Started: no. The .apk is never installed or started; no workflow has an Android emulator. What would show it: An
  emulator job with an x86-64 build of the same app (the shipped .apk is arm64 only), or an Android phone.
- Keys and mouse: no. Never started, so no key or mouse input reaches it. What would show it: An emulator or a device
  with a keyboard attached, and the app started there.
- Touch: no. Touch is this app's main control, and no check ever sends a touch to it. What would show it: An emulator
  job that sends taps and drags to the started app, or an Android phone.
- Gamepad: no. Never started, so no gamepad is driven in it. What would show it: An Android phone or tablet with a
  controller paired.
- Auto-scaling: no. Built only. No check starts the app, no test has its web view hints (the Android rows are for the
  browser), and no phone build compiles the model runner. What would show it: An emulator job with an x86-64 build of
  the app (the shipped .apk is arm64 only) that reads the page hints, tier and layout; its web view may lack WebGPU.
- Default model: no. The .apk carries no model and no model runner (the manual says not yet), and nothing runs a
  model in this app. What would show it: A model carried or fetched in the app, then one answer on a phone or in an
  emulator.
- Real device: no. No record of a run on a phone. What would show it: An Android 12 or later phone with a current
  system web view; the manual says not installed on a phone.

**iPhone app (.ipa, unsigned)** (`ios-ipa`)
- Built: in part. Best effort: an unsigned .ipa is built on a macOS runner on main after ci passes, but a failed iOS
  job does not fail the run. Still to show: The iOS job made required, so a broken build turns the run red. Shown by:
  `build-matrix.yml`, job `build`, `Build the target (the page once, then the shell)`; `build-matrix.yml`, job
  `build`, `continue-on-error: ${{ matrix.bestEffort == true }}`; `src/currentBuild.test.ts`, `the iOS build missing
  is no failure` (run by `ci.yml`, job `page`, `tsc, oxlint, the test suite, the build, the smoke test, the agent`);
  `current.yml`, job `matrix`, `uses: ./.github/workflows/build-matrix.yml`.
- Package checked: in part. Only when the build succeeded: the .ipa is read as an archive for the open-source notices
  and must be under 2 GiB. Nothing else inside it is checked. Still to show: A required build, then a step that lists
  the app and the page inside the .ipa. Shown by: `build-matrix.yml`, job `build`, `What was built holds the notices
  of the Rust crates it is built with, whole`; `build-matrix.yml`, job `build`, `ios-ipa) files=(out/ios-ipa/*.ipa)`;
  `build-matrix.yml`, job `build`, `Every file the target made is under 2 GiB, the most GitHub takes for one release
  asset`; `src/licenceNotices.test.ts`, `a built file holds the notices when they are inside it whole: a text file, a
  binary, or an entry of a zip archive` (run by `ci.yml`, job `page`, `tsc, oxlint, the test suite, the build, the
  smoke test, the agent`).
- Started: no. The .ipa is never run: it is unsigned, and both iOS Simulator legs in CI open the web copy in Safari,
  never this app. What would show it: The .ipa signed and installed on an iPhone with iOS 26 or newer. A simulator
  build would start only as far as a card: WebKit gives the Simulator no GPU adapter.
- Keys and mouse: no. Never started, so no key input reaches it. What would show it: An iPad with a keyboard and the
  app signed. With no GPU adapter in the Simulator, keys there would reach the card and the console, not the city.
- Touch: no. Touch is this app's main control, and no check ever sends a touch to it. What would show it: An iPhone
  with the app signed. With no GPU adapter in the Simulator, a run there could tap the card and the console, never
  the city's touch controls.
- Gamepad: no. Never started, so no gamepad is driven in it. What would show it: An iPhone or iPad with a controller
  paired.
- Auto-scaling: no. Built only, unsigned and best effort. No check starts it and no test has its web view hints; the
  iPhone rows are for Safari, and it carries no model. What would show it: A real iPhone with the app re-signed; a
  simulator on a macOS runner could read the hints but not stand in for the GPU.
- Default model: no. The .ipa carries no model and no model runner (the manual says not yet), and nothing runs a
  model in this app. What would show it: A model carried or fetched in the app, then one answer on an iPhone or in a
  simulator.
- Real device: no. No record of a run on an iPhone. What would show it: An iPhone on iOS 26 or newer and a signing
  identity to re-sign the .ipa; the manual says not run on a device, and not installable as it is.

**NixOS launcher (the flake)** (`nixos`)
- Built: yes. On every pull request and push to main, for x86_64-linux: the page built from source in the sandbox and
  the launcher package. aarch64-linux is never built.
- Package checked: yes. On every pull request and push to main: the packaged page equals the npm build and the model
  matches its pin. The menu entry and icon are never opened.
- Started: in part. The packaged command's check mode draws the city headless in the package's browser on a software
  GPU, on a plain Linux runner. The app window is never opened. Still to show: A NixOS VM or desktop test that
  enables the launcher, starts it and finds the app window with the city drawing; a hardware GPU cannot be emulated.
  Shown by: `nix.yml`, job `flake`, `The packaged command boots the city (crimson-noir-agent-city --check)`;
  `nix.yml`, job `vm`, `The Ollama option in a NixOS VM (ollama.service on 127.0.0.1:11434, its origins,
  OLLAMA_ORIGINS, cloud off)`; `src/desktopLauncher.test.ts`, `Chrome gets its own profile, an app window, WebGPU,
  and exactly one --enable-features list with Vulkan in it` (run by `ci.yml`, job `page`, `tsc, oxlint, the test
  suite, the build, the smoke test, the agent`).
- Keys and mouse: yes. On every pull request and push to main: keys and mouse injected into the package's own
  browser, headless on a software GPU, same page bytes. No pointer lock.
- Touch: no. No touch scenario runs in the package's browser; its desktop one only shows the input is keyboard and
  mouse. Touch is driven in the ci workflow's browser alone. What would show it: The smoke's touch scenarios run in
  the package's browser in nix.yml, and a NixOS machine with a touchscreen for the real thing.
- Gamepad: in part. A stand-in pad: the page's gamepad list is replaced by a script, in the package's browser. The
  module's controller rules are named, never applied. Still to show: A real controller on a NixOS machine, or a VM
  test that applies the udev rules to a virtual HID device; the browser's own gamepad path is never driven. Shown by:
  `tools/browser/smoke.mjs`, `left stick walks the avatar`, `right stick turns the head` (all run by `nix.yml`, job
  `flake`, `desktop, Ultra and launcher scenarios in the package`); `flake.nix`, `crimson-noir-dualsense-udev-rules`
  (run by `nix.yml`, job `flake`, `nix flake check (the page, the launcher package with`).
- Auto-scaling: yes. On every change the smoke desktop scenario runs in the Chromium the package carries, on a
  software adapter. The GPU memory probe runs only in Node with a stub. Still to show: A NixOS machine with a real
  GPU: no card is probed and no tier is held on one; the runner is not a NixOS system.
- Default model: in part. The real model is carried and checked by hash, path and size, and a tiny stand-in is
  fetched and loaded in the package's browser. No model is asked a question. Still to show: A step that loads the
  real model in the package's browser and asks it one question; how fast it answers needs a NixOS machine with a GPU.
  Shown by: `nix.yml`, job `flake`, `fetch gives it (checked by its SHA-256 first)`; `nix.yml`, job `flake`, `The
  packaged command boots the city (crimson-noir-agent-city --check)`; `tools/browser/smoke.mjs`, `launcher: it asked
  the launcher for the manifest and the model, once each, with no click` (run by `nix.yml`, job `flake`, `desktop,
  Ultra and launcher scenarios in the package`).
- Real device: no. No run on a real NixOS desktop is recorded. MANUAL.md lists the hardware GPU, the browser sandbox,
  the menu entry and the controller rules as not verified. What would show it: A NixOS desktop with a hardware GPU:
  nix run or the module, the app window with the browser sandbox on, WebGPU on Vulkan, and the result recorded.

**Crimson Noir OS, UEFI x86-64** (`uefi-x64`)
- Built: yes. Built after ci passes on each push to main, and on pull requests that touch the OS or the build tools.
  The ci workflow itself never compiles the image.
- Package checked: in part. After ci passes on main: baked twice and compared, partition table verified, published
  disk GUID held to its commit. The files on the ESP are never listed. Still to show: A step that lists the image's
  ESP with mtools and compares the boot file, containment.nix, containment.lock and NOTICE.TXT with the files the
  bake copied in. Shown by: `build-matrix.yml`, job `build`, `Bake the UEFI media again from a clean build; the bytes
  must be the same`; `build-matrix.yml`, job `build`, `*) triple=x86_64-unknown-uefi;
  media=../out/uefi-x64/crimson_noir_os; efi=../out/uefi-x64/BOOTX64.EFI`; `crimson_noir_os/tools/build-image.sh`,
  `sgdisk -v "$disk" | grep -q "No problems found"` (run by `build-matrix.yml`, job `build`, `Bake the UEFI media
  again from a clean build; the bytes must be the same`); `sync.yml`, job `check`, `Is everything published built
  from one commit?`.
- Started: yes. After ci passes on each push to main: booted in QEMU, not on a physical machine, to self-test,
  tutorial, terminal and power-off. Serial log only, no picture.
- Keys and mouse: yes. After ci passes on main, in QEMU: Enter, golden and halt go to an emulated PS/2 keyboard and
  their effects are read back. Ten keys only; no USB keyboard.
- Touch: n/a. The OS has no touch input by design: a keyboard is its only control.
- Gamepad: n/a. The OS has no gamepad or pointer input by design: a keyboard is its only control.
- Auto-scaling: in part. Screen mode choice and whole-factor scaling run when QEMU boots the disk image, on one
  screen size, unasserted. Host tests cover the renderer, not the screen. Still to show: Boots at several screen
  sizes that assert the logged screen line and a screenshot, or the scaling arithmetic moved into noir_core under a
  unit test. Shown by: `build-matrix.yml`, job `build`, `Boot the disk image in QEMU (self-test, tutorial, terminal,
  power-off) and the ISO (self-test)`; `crimson_noir_os/crates/noir_core/src/term.rs`, `fn
  a_large_floor_on_a_small_screen_draws_its_map_inside_the_screen` (run by `ci.yml`, job `rust`, `read from the
  registry and held to the policy; then the OS workspace`); `crimson_noir_os/crates/noir_core/src/scene.rs`, `fn
  the_room_fits_the_declared_triangles_on_every_floor_the_validator_allows` (run by `ci.yml`, job `rust`, `read from
  the registry and held to the policy; then the OS workspace`).
- Default model: n/a. The OS carries no language model and has no network; its agents are arithmetic kernels.
- Real device: no. Never booted on a physical machine, and the OS README says so. Every boot is QEMU with a software
  CPU, 512 MiB of memory and one core. What would show it: A UEFI x86-64 PC with Secure Boot off, started from the
  released image on a USB stick, with a keyboard its firmware presents as PS/2, and the result recorded.

**Crimson Noir OS, UEFI arm64** (`uefi-arm64`)
- Built: yes. Built after ci passes on each push to main, and on pull requests that touch the OS or the build tools.
  The ci workflow itself never compiles the image.
- Package checked: in part. After ci passes on main: baked twice and compared, partition table verified, published
  disk GUID held to its commit. The files on the ESP are never listed. Still to show: A step that lists the image's
  ESP with mtools and compares the boot file, containment.nix, containment.lock and NOTICE.TXT with the files the
  bake copied in. Shown by: `build-matrix.yml`, job `build`, `Bake the UEFI media again from a clean build; the bytes
  must be the same`; `build-matrix.yml`, job `build`, `uefi-arm64) triple=aarch64-unknown-uefi;
  media=../out/uefi-arm64/crimson_noir_os-aarch64`; `crimson_noir_os/tools/build-image.sh`, `sgdisk -v "$disk" | grep
  -q "No problems found"` (run by `build-matrix.yml`, job `build`, `Bake the UEFI media again from a clean build; the
  bytes must be the same`); `sync.yml`, job `check`, `Is everything published built from one commit?`.
- Started: yes. After ci passes on each push to main: booted in QEMU, not on a physical machine, to self-test,
  tutorial, terminal and power-off. Serial log only, no picture.
- Keys and mouse: yes. After ci passes on main, in QEMU: Enter, golden and halt go over the serial console, the only
  keyboard here. Ten keys only; no escape sequences are sent.
- Touch: n/a. The OS has no touch input by design: a keyboard is its only control.
- Gamepad: n/a. The OS has no gamepad or pointer input by design: a keyboard is its only control.
- Auto-scaling: in part. Screen mode choice and whole-factor scaling run when QEMU boots the disk image, on one
  screen size, unasserted. Host tests cover the renderer, not the screen. Still to show: Boots at several screen
  sizes that assert the logged screen line and a screenshot, or the scaling arithmetic moved into noir_core under a
  unit test. Shown by: `build-matrix.yml`, job `build`, `Boot the disk image in QEMU (self-test, tutorial, terminal,
  power-off) and the ISO (self-test)`; `crimson_noir_os/crates/noir_core/src/term.rs`, `fn
  a_large_floor_on_a_small_screen_draws_its_map_inside_the_screen` (run by `ci.yml`, job `rust`, `read from the
  registry and held to the policy; then the OS workspace`); `crimson_noir_os/crates/noir_core/src/scene.rs`, `fn
  the_room_fits_the_declared_triangles_on_every_floor_the_validator_allows` (run by `ci.yml`, job `rust`, `read from
  the registry and held to the policy; then the OS workspace`).
- Default model: n/a. The OS carries no language model and has no network; its agents are arithmetic kernels.
- Real device: no. Never booted on a physical machine, and the OS README says so. Every boot is QEMU with a software
  CPU, 512 MiB of memory and one core. What would show it: An Arm machine with UEFI, ACPI with a serial console table
  and a framebuffer, started from the image and driven over its serial line, and the result recorded.

**Crimson Noir OS, UEFI RISC-V 64** (`uefi-riscv64`)
- Built: yes. Built after ci passes on each push to main, and on pull requests that touch the OS or the build tools.
  The ci workflow itself never compiles the image.
- Package checked: in part. After ci passes on main: baked twice and compared, partition table verified, published
  disk GUID held to its commit. The files on the ESP are never listed. Still to show: A step that lists the image's
  ESP with mtools and compares the boot file, containment.nix, containment.lock and NOTICE.TXT with the files the
  bake copied in. Shown by: `build-matrix.yml`, job `build`, `Bake the UEFI media again from a clean build; the bytes
  must be the same`; `build-matrix.yml`, job `build`, `uefi-riscv64) triple=riscv64gc-unknown-none-elf;
  media=../out/uefi-riscv64/crimson_noir_os-riscv64`; `crimson_noir_os/tools/build-image.sh`, `sgdisk -v "$disk" |
  grep -q "No problems found"` (run by `build-matrix.yml`, job `build`, `Bake the UEFI media again from a clean
  build; the bytes must be the same`); `sync.yml`, job `check`, `Is everything published built from one commit?`.
- Started: yes. After ci passes on each push to main: booted in QEMU, not on a physical machine, to self-test,
  tutorial, terminal and power-off. Serial log only, no picture.
- Keys and mouse: yes. After ci passes on main, in QEMU: Enter, golden and halt go over the serial console, the only
  keyboard here. Ten keys only; no escape sequences are sent.
- Touch: n/a. The OS has no touch input by design: a keyboard is its only control.
- Gamepad: n/a. The OS has no gamepad or pointer input by design: a keyboard is its only control.
- Auto-scaling: in part. Screen mode choice and whole-factor scaling run when QEMU boots the disk image, on one
  screen size, unasserted. Host tests cover the renderer, not the screen. Still to show: Boots at several screen
  sizes that assert the logged screen line and a screenshot, or the scaling arithmetic moved into noir_core under a
  unit test. Shown by: `build-matrix.yml`, job `build`, `Boot the disk image in QEMU (self-test, tutorial, terminal,
  power-off) and the ISO (self-test)`; `crimson_noir_os/crates/noir_core/src/term.rs`, `fn
  a_large_floor_on_a_small_screen_draws_its_map_inside_the_screen` (run by `ci.yml`, job `rust`, `read from the
  registry and held to the policy; then the OS workspace`); `crimson_noir_os/crates/noir_core/src/scene.rs`, `fn
  the_room_fits_the_declared_triangles_on_every_floor_the_validator_allows` (run by `ci.yml`, job `rust`, `read from
  the registry and held to the policy; then the OS workspace`).
- Default model: n/a. The OS carries no language model and has no network; its agents are arithmetic kernels.
- Real device: no. Never booted on a physical machine, and the OS README says so. Every boot is QEMU with a software
  CPU, 512 MiB of memory and one core. What would show it: A RISC-V board whose UEFI firmware offers a framebuffer,
  started from the image and driven over its serial console, and the result recorded.

To read with the table:
- Every browser run in CI but one workflow's is Chrome or Chromium on a Linux runner, headless, on a software
  adapter. That one opens the web copy in Safari on hosted Macs and in the iOS Simulator. No Firefox, Edge, Brave,
  Windows or Android system runs the web copy in any workflow, and every GPU is a software adapter or a hosted Mac's
  virtual one.
- Wherever the city runs for an iPhone or an Android phone in CI, it is that same Chrome given a user agent, a screen
  size and touch emulation: Safari in the iOS Simulator has no GPU and gets a card. Every gamepad is a script in
  place of the browser's gamepad list.
- The Safari runs judge a start and nothing after it: the card a Safari with no GPU is owed (before iOS 26, that the
  iPhone needs it), the watchdog's card for a page whose script is cut short, a drawing probe and the city's start on
  macOS 26. The manual says every start of the city on the hosted Mac's virtual GPU hung, which the check marks not
  judged: no check has seen the city run in Safari.
- No workflow opens the published address in a browser. The sync check reads the published copy's commit stamp, not
  its bytes.
- Only the Windows x64 app is built on every pull request. The other six apps are built after each green ci run on
  main, and on pull requests that touch the shell or the build tools, so a change to the page alone reaches them
  after the merge.
- A failed app build after a merge blocks nothing: that run is red and the current release keeps the older files. The
  iOS job cannot turn a run red at all.
- The Linux x64 app is the only app any check starts, under a virtual display with software drawing. No check has
  seen the 3D city, a city control, a touch or a gamepad inside any app.
- The UEFI images are built, baked a second time and booted in QEMU before a merge only for pull requests that touch
  a path build-matrix.yml or current.yml lists (the OS, the app shell, the model runner and the carried model's pin,
  the package files, the build tools and a few more); any other change gets them only after ci passes on main.
- Every boot of Crimson Noir OS in CI is QEMU with a software processor, 512 MiB of memory and one core, read from
  the serial log alone. No picture is taken, so a black or badly scaled screen would pass.
- The NixOS checks run on a plain Linux runner with Nix, for x86_64-linux only, not on a NixOS machine. The one NixOS
  virtual machine in CI enables only the model server option.
- Text size is never chosen for a device (100 % unless set by hand). Above a 1920x1080 window the interface is
  enlarged by the window's size alone, on the page only: a TV is not told from a monitor, and there is no device
  class for a TV, a handheld or a headset. The touch buttons and the on-screen keyboard's own keys are not enlarged,
  and the browser's zoom is cancelled up to the fit.
- The governor's rules on frame times, the text size steps and the tutorial wording for each kind of input are Node
  tests of the page: they hold for every row that runs the page, not for Crimson Noir OS, and are not listed in each
  cell.
- Some anchors name a step by a part of its name, not the whole. The part must stand on exactly one line of the named
  job and be at least 12 characters long; a change to the rest of the name goes unnoticed.

<!-- support-table: end -->

## Browser support and what is verified

Verified in headless Brave (WebGPU, AMD GCN-5 integrated GPU, 1280×720), about 75–85 fps:
- boot, brand, console, kernel and sanctuary;
- the governor under overload;
- the HRTF audio graph (running, 7 voices);
- phone emulation (390×844, touch): tap to begin, virtual stick.

The physics worker is verified the same way: the acceptance probes pass against it, and a hostile-script probe on
the production page finds no physics object in the page and has every crafted message refused.

**Nightglass, the console's own graphics interface (unreleased: nothing in the page uses it yet).** On every CI run,
the browser job's first shard runs `tools/browser/nightglass.mjs` (`sh tools/selfheal/checks.sh page-nightglass`). It
draws twenty-two scenes (clears, memory, quads, facing, triangles, strips, vertex-reach, depth, blend, msaa,
sampling, lod, texel-extent, storage, alu, discard-deriv, constants, bindings, indirect, unwritten-position, limits,
fuzz-int) twice: with the WebGPU back end in Chrome on the software adapter, and with the reference renderer in Node.
It compares them picture by picture and word by word within the spec's ledger, and compiles 289 shader entries,
any compiler message counting as a failure. The `depth` scene draws its unclipped pictures only where the adapter
offers unclipped depth (the software adapter does), and the page then opens the device with it, so the check compares
them; on an adapter that does not offer it, the check leaves those pictures out and names them. One scene has a known
exception. On SwiftShader, `texel-extent` is deferred for two words, where
SwiftShader itself reads the wrong mip level (a page without Nightglass shows the same); every other word of that
scene is still compared. To run the same scenes on a phone's GPU, start `node tools/browser/nightglass.mjs --serve`
on a computer with the repository, then:
- **Android:** run `adb reverse tcp:8123 tcp:8123`, and open `http://localhost:8123/` in Chrome on the phone.
- **iPhone:** make a certificate for the computer's LAN address with mkcert, and trust mkcert's root on the phone.
  Run the check with `--serve --tls cert.pem key.pem --host <lan address>`, and open `https://<lan address>:8123/` in
  Safari.

The verdicts show in the page and in the terminal. No phone has run it yet.

**The model in this page (unreleased).** What is proved, and where:
- **In Node, on every CI run:** each part has its suite. The device table (`inPagePlan.test.ts`); the browser checks
  against fake globals that lack one piece at a time (`inPageCaps.test.ts`); the header check against real GGUF bytes
  from `tools/browser/tinyGguf.mjs` (`gguf.test.ts`); keeping a file over an in-memory directory, cut short, out of
  room and visit-only (`modelStore.test.ts`); the provider over a fake runtime, from the order of its checks to the
  crash guard, the GPU retry and the unloading (`inPage.test.ts`); the adapter over a fake wllama, its watchdogs and
  the way it reads wllama's failures included (`wllamaRuntime.test.ts`); the governor's hold (`governorHold.test.ts`);
  App's wiring of the picker, the Menu, the drop and the lifecycle (`inPageWiring.test.ts`); the pin
  (`wllamaPin.test.ts`); and the air gap's structural checks on the adapter (`airgap.test.ts`).
- **On the build, in CI:** `dist/` is exactly `index.html`, within its budget, with no `.gguf` and only the reviewed
  hosts (`tools/verify/page_dist.mjs`); the pinned runtime's bytes and imports are what was reviewed
  (`tools/verify/wasm_airgap.py`).
- **In a browser, on every CI run:** the browser job runs the smoke (`tools/browser/smoke.mjs`) on the built page in
  Chrome on the software WebGPU adapter (and `tools/browser/shot.mjs` photographs the built page the same way, at
  chosen hours, head angles and places, for a rendering change's before and after; `tools/browser/kernels.mjs`
  compiles every crowd kernel's passes on that adapter, the fallback rungs a phone's GPU may be given included, from
  the same comment-free text the build ships), and four of its scenarios run the real runtime with the tiny model
  `tools/browser/tinyGguf.mjs` writes. `inpage`, cross-origin isolated on two threads: the file picked at the
  console, kept and loaded with two threads and the context the model was trained on; a recruit asked and answered;
  the city's automatic tier set above the hold first, lowered to the hold while the model works and back after; a
  stop mid-answer and the next answer whole (its reason, token count and prompt hash); the file still kept after a
  reload; the crash guard (the script stands in until `ask file load`); a swarm step; and `ask gpu on`. Every request
  from the page and from every worker it started stays on the page's own origin, `blob:` or `data:`, no socket is
  opened, and a worker made from a blob is refused a fetch off this machine by the page's policy. `lite`: the file
  picked from the Menu loads on the processor with the lite profile's row, the tier lowered to Lite while it loads
  and back after. `pwa`: a file kept on the installed copy's second visit answers with the host gone. `file`: the
  page opened from disk opens no picker for `ask file`, keeps nothing, and its runtime row gives the reason.
- **With the real models, in CI (`site-model.yml`, on a pull request that touches a pin, the in-page runtime, the city
  actions' rules or the operator tier's ask (`actions.ts`, `operator.ts`), or the browser check, and by hand):** after
  each pin's fetch and check (the checked file is saved to the cache right after its check, so a browser check that
  fails still leaves it cached for a re-run), the job builds the page and runs the smoke's `realmodel` scenario on the
  pinned file (`--model`, `--expect-arch qwen35`, `--expect-think`) in the runner's Chrome on the software adapter.
  The file is kept with `ask file` (the line naming its size as the page counts it) and loaded on the processor (`ask
  gpu off`) with two threads and the plan's context, no more than its header's; the runtime's log must name the
  architecture and the trained context the page's header reader read, and no allocation that failed (the buffer sizes,
  and anything it says of context checkpoints, are recorded). Two short questions go through the operator tier and
  must be answered in words (a letter) with no thinking, no stand-in and no template tag (`<think>`, `</think>`,
  `<|im_`), in at most three tries (An answer in words, above), and must propose nothing (they ask for no change, so
  the city action line is neither taught nor read: a check that holds whatever the model writes); their times and
  tries are recorded, with whether the log says a context checkpoint was restored or the whole prompt read again. With
  `ask think on` an answer must bring thinking and words (a letter or a digit) with no template tag, ended by the
  model or at the token limit; an answer whose tokens all went on thinking fails, and its info row says so. Last on
  the desktop, a question that asks for a change to the city ("Make it night, please.") must be answered in words too,
  as the tier's guard reads them (a letter or a digit outside its ACTION line: an answer the tier keeps without words
  is one it never asks again, cut at the token limit with its text then empty, refused by 14A or the model, or the
  script's, and the check fails each of those), in at most three tries; the city action it proposed is recorded, not
  checked (the smoke refuses it right after, so the city stays as it was). Each ask waits up to 20 minutes for each
  try. After
  every answer an info row says what it is (`tools/browser/realAnswers.mjs`; `realAnswers.test.ts` pins its classes on
  the 53 answers CI's runs printed before it, texts the logs cut at about 160 characters): no words (no letter or
  digit), an unasked line (a city action line, proposed or not read, on a question that asked for no change), the
  catalogue (the list of city actions read out), the prompt (other words of the system prompt), the question said
  back, a label in front, and a repeat (an earlier answer's first words on the same page); recorded, never checked.
  One more row lists the file's own sampling keys (`general.sampling.*`), as the runtime's loader lists the file's
  keys in the page's console, or says it has none. Then the lite scenario's Android handset keeps it from the Menu,
  loads it with 4,096 tokens of context and answers once (in words, proposing nothing), the time between the prompt's
  steps recorded against the 120 s stall limit (the runner's processor, not a phone's), and both browsers are audited
  as `inpage` is.
  Each browser's page console and transcript are written to the uploaded folder as they grow, so a run cut off by the
  job's time limit (45 minutes for the site's, 60 for the apps', neither measured) still leaves them. The site's 0.8B
  and the apps' 2B each run in a job of their own; with no `--model` the scenario writes one row and returns, so the
  browser job pays nothing. Its first run is the pull request that adds it. In the container that wrote it, with the
  tiny model in the real one's place and `--expect-think`, every check passed but the thinking one, which a model with
  no thinking mode cannot pass. Run by hand with the `rounds` input above 0 (the smoke's `REALMODEL_ROUNDS`; a whole
  number up to 20, or a check fails and none is run), each job then asks the first, the second, the phone's and the
  change question that many more times on the desktop page, after every check there, the swarm's moments forgotten
  before each round. It prints one info row for each answer (its text cut at 300 characters, its city action line, its
  tries with the text of each set aside, its tokens, time and prompt hash, and its classes; an ask whose tries all had
  no words counts as an answer with none) and, for each question, each class as a count with its Wilson 95% interval,
  and writes every answer whole to `realmodel-rounds.json` in the uploaded folder; nothing in a round is checked, and
  the jobs' limits are then 200 and 240 minutes (an expression on `inputs.rounds`; on a pull request the input is
  empty, so 45 and 60). In the container that wrote these rows, with the tiny model and no `--expect-think`, every
  check passed and the new rows printed (the tiny model's answers are one letter repeated, so each was flagged with
  nothing), with no rounds and with one. The three checks that nothing is proposed, added after, passed there too (no
  rounds); they show only the wiring there, since the tiny model writes no city action line, and the tier's tests pin
  what becomes of a line on such an ask. The change question's check that it is answered in words, added after that,
  passed there too, each row saying 1 try: the tiny model's answers stop at the token limit, so none was set aside or
  asked again there, and asking again has run only in the tier's tests. Since then the workflow ran twice by hand with
  `rounds` 10 on 19 December 2026, before and after the city action gate and the guard (the CHANGELOG has the
  counts). GitHub took the expression for the jobs' limits: they ran 60 and 47 minutes before, 24 and 97 after, two
  of them past the 45 and 60 a pull request allows. Before, the 0.8B failed the thinking check (it answered only
  `ACTION: 17 + 25 = 42`); after, every check passed for both models, and the 0.8B's guard asked again on 2 of 40
  asks in the rounds, each then answered in words.
- **Checked by hand in a headless Chromium 141** (a harness outside the repository), what the smoke does not do:
  the adapter over the real runtime, not isolated on one thread as well as isolated on two. A prompt longer than the
  context was refused and the next answer worked; a file that is not a GGUF and a truncated one failed with
  llama.cpp's reason; a context larger than the page's memory was named as such; a damaged runtime (zeros, cut short,
  or never arriving) failed instead of hanging; an unload during an answer ended the answer; a stop in the middle of
  a long prefill let the model go after 2 s, and the next answer loaded it again and answered. Asked for the GPU on
  the software adapter, it ran on the processor and said so.
- **Known:** a page opened from a file cannot run the model. wllama always starts its worker as a module worker from
  a `blob:` URL, and Chromium refuses that on a page whose origin is opaque, so the page refuses first and says to
  open the city from a server (`npm run preview`, the launcher, the Windows app or the web copy).
- **What CI's check above showed on its first run** (16 December 2026, the 0.8B and the 2B): each kept, loaded on the
  processor with two threads and 8,192 tokens of context (4.5 s and 6.3 s), its architecture and trained context read
  from the runtime's log, no allocation failed; both short questions answered in words with no thinking and no
  template tag (the first after 55 s and 142 s, most of it reading the city's system prompt); the lite phone profile
  loading it with 4,096 tokens and answering once (the longest gap between the prompt's steps 8 s and 19 s, against
  the 120 s limit); and both browsers audited clean. Asked to think, before the budget, each thought to the token
  limit and wrote no word, which failed the check (see `ask think` above). The answers also showed how far these
  small models are from good talk: the 2B gave its first answer again, word for word, to the second question, and on
  the phone profile both models wrote parts of the system prompt's list of city actions into their answers.
- **With the thinking budget** (the next run, the same day): every check passed for both models. Asked to think, each
  wrote 1,035 pieces of thinking and then the sum in words (294 s and 392 s). The 2B again began its second answer
  with its first answer's sentence; on the phone profile the 2B answered "Good evening." and the 0.8B wrote about its
  own instructions instead of a greeting.
- **Not verified, and needing the device:** a real model on a real device (its speed and answers; CI's check above
  runs on a runner's processor), Android Chrome
  (the Lite tier on a Mali-G52 phone, keeping a 1 GB file, the unloading in the background, the crash guard after a
  real kill, the picker and the Menu tap), a real GPU (WebGPU's speed, the frame rate under the hold, a device
  reset), the Windows app's WebView2, the NixOS launcher, a file over 2 GB, and what an iPhone's runtime row says.

**The page's own speech recogniser (unreleased).** What is proved, and where:
- **In Node, on every CI run:** the utterance tap and its resampler (`utterance.test.ts`), the microphone handing
  sentences over only when asked (`microphone.test.ts`), the pin and the manifest (`speechPack.test.ts`), the
  decoding loop over a fake runtime and the hash check of every file (`speechCore.test.ts`), the engine over a fake
  worker, site and keep, from the data saver's wait to a damaged kept file, a crash and a stop (`speechEngine.test.ts`),
  the fitting to ONNX Runtime's interface (`speechOrt.test.ts`), the build's transform of the runtime's script
  (`speechRuntimeLean.test.ts`), the tool that fetches, checks and places the pack and the browser check's own
  arithmetic (`speechTool.test.ts`), the air gap's structural checks on the worker (`airgap.test.ts`), the service
  worker leaving `speech/` and the keep alone (`webApp.test.ts`), and the licences (`compliance.test.ts`).
- **With the real pack, on every CI run (the `speech` job):** `tools/web/speechPack.mjs read` runs the pinned model
  on the pinned runtime under Node over a sentence spoken by a speech synthesiser (espeak-ng) and must read its
  words; then `tools/browser/speech.mjs` serves the built web copy with the pack beside it, opens it in a desktop
  Chromium whose microphone is that recording in a quiet room, and must see the sentence on the pill, the site asked
  for the manifest and each of the four files exactly once, and, on a second visit, the sentence again with nothing
  under `speech/` asked for.
- **Not verified, and needing the device or a person:** a real voice through a real microphone (accents, noise,
  distance, a headset), every browser but that desktop Chromium (Safari and an iPhone, Firefox, Android Chrome and
  its memory on a small phone), how long the first sentence takes on a slow phone, and the pack's 41 MB on a real
  mobile connection.

**City actions (unreleased).** What is proved, and where:
- **In Node, on every CI run:** the catalogue and its parser (`actions.test.ts`: the eleven answers of the protocol,
  every verb's names and values, the clamps at both ends of every dial, the refusal hints, every sentence and done line
  through the 14A screen and the content rules, the light ranges pinned to `world.ts` by source text, the scripted
  provider's line, one facade call per verb on a recording fake); the keeper (`acts.test.ts`, one test per row of the
  state machine: a proposal only from the console's ask and only when answered, nothing run before the OK, an allow
  that runs once through the lease and notes a run, a second allow that runs nothing, refuse, `ask stop` and `operator
  lock` with their chain kinds and moments, a proposal while locked, a tether lost while it waits and one that slipped
  between the OK and the run, a facade that throws, a new serial, the gateway's refusal, the chain verifying after
  every path and failing on a replaced entry, every `step` with one follower); the wiring (`actWiring.test.ts`: the
  card mounted and the shield set from one state, the HUD line, the follow effects, the suspend expression byte for
  byte, the engine's senses, the four prompt lines spread only into a tethered prompt on an ask for a change, after
  the memories and before the here and now, never into the base reality, the scripted branch, nothing of the swarm
  importing the catalogue); and the updated `operator`, `commands`, `input`, `router`, `scripted`, `taskRouter`
  and `localCompute` tests (the stripped text and the moment, `ask` and `swarm run` refused while a proposal waits, the
  withdrawals, every new console line and the `y`/`n` aliases, the shield on a pad edge and a tap with the keys live,
  the scripted provider's line and the stand-in's none, the same-mirror binding, the prompt's literal).
- **In a browser, on every CI run:** the `actions` scenario of the smoke, one boot, one tether and the scripted
  provider: the tilde key opens the console; someone who knows Design is tethered; the script proposes and the console
  shows who and what; nothing changed before the OK; Y on the card ran it once, and the clock, the HUD and the toast
  agree; the console opens again; the card decisions were printed while the console was closed; n refuses it and
  nothing changes; `ask stop` withdraws a waiting proposal; no proposal waits past a lock; `act` reads while locked and
  `act ok` does not; a lost tether ends the proposal in the gateway's words, and the trail has every proposal, decision
  and end, and verifies.
- **Mutations:** 20 bugs planted in this change's code, each caught by the named test.

**Auto's Ollama model by the GPU (unreleased).**
- **In Node, on every CI run:** `modelFit.test.ts`, `router.fit.test.ts`, the new `localCompute`, `commands`,
  `operator`, `fitWiring` and `desktopLauncher` tests (as listed under How big a model auto gives Ollama), the
  context and the answer growing included.
- **In a browser, on every CI run:** the `actions` scenario, with `vram=24` in the address: the `fit` row,
  `ask vram 16`, the refusal of 5000, and `ask vram auto`.
- **Not verified:** a real GPU, a real Ollama (growing a context included), the NixOS probe on hardware, and the
  Windows app's DXGI reading on a real Windows machine (built by CI, not run).

**In Safari (unreleased).** What is proved, and where:
- **In Node, on every CI run:** `safariCheck.test.ts` pins the check itself (`tools/browser/safari.mjs`): what a
  browser's probe makes the page owe it, the judgement of a page's end (a card for a browser with no GPU must be the
  one for exactly that, and on an iPhone must send it to no other browser), the static host, the tracer of WebGPU calls on
  the page and in a worker, the reading of a Mac's crash reports and system log, and the workflow's own lines.
  `bootWatchdog.test.ts` and `bootFailure.test.ts` pin the cards' words for an iPhone, an iPad (one that says it is a
  Mac included) and a Mac.
- **In Safari, on every change (`iphone.yml`):** the built web copy, served on the runner, driven through
  safaridriver. Safari 26.5 in the iOS Simulator (the iPhone's own WebKit build, user agent, screen and touch) loads
  the page, runs its script to the end with no error and, given no GPU adapter there, gets the no-adapter card in an
  iPhone's words, sending it to no other browser. Safari 27.2 on macOS 15, which has no WebGPU, gets the card that says
  macOS 26 brings it. Safari 27.2 on macOS 26 gives the page and a worker a GPU device and reads a compute pass back
  right; on a Mac of its own, a drawing probe draws seventeen small pieces of the renderer's work, each on a device
  of its own. An iPhone that has not had iOS 26 has a leg of its own, on macOS 15's runner: Safari in the newest
  iOS Simulator older than 26 that the runner's own Xcode carries (the run names it). The leg fails unless that
  Safari is older than 26 and does not turn WebGPU on, the page's script runs to its end, and the card opens with
  "This iPhone needs iOS 26", then says where the update is and what an iPhone that update never reaches can do,
  each sentence whole, sending it to no other browser. Both iPhone legs then open one page more, from a host of its
  own, with the page's script cut off half way: nothing of the page's script runs there, and the watchdog's card
  must be up with its Restart button, send the iPhone to no other browser, and on the older iPhone open with the
  same headline and steps. The check asks for a Safari session in the Simulator for ten minutes by the clock and
  prints each refused try (on 2026-11-28 a slow runner's four tries in three minutes all timed out before the page
  was opened), and it refuses an option it does not read.
- **Not judged on GitHub's Macs: the city running in Safari.** Their GPU is a virtual one. On every start there the
  page's device was lost within five seconds, and the Mac's kernel log names the cause: the virtual GPU hung, was
  restarted, and the kernel then took no more GPU work from Safari. The check reads that from the kernel's own lines
  and reports the city as NOT JUDGED, a warning on the run: not passed, and not the page's failure. With the GPU gone
  the page must still show its card or its still-starting line, with Restart, and that is checked. The hang has a
  second shape, met in one run of thirty up to 20 December 2026: a command times out, the kernel begins a restart of
  the GPU thousands of times a minute and refuses nobody, and Safari stops answering its driver. The check reads
  those lines as a hang too. What the driver could then not read of that page (its words, its script's end, its
  errors) and a Safari that would not start for the next page are NOT JUDGED as well; a page that was read is judged
  on what was read, and the run's first Safari session is never excused.
- **Not verified:** a real iPhone, iPad or Mac, and any Safari older than the one the older leg opens: this
  workflow opens none, so whether Safari 15, 16 or 17 reads the page's script (and shows the page's own card) or
  cannot (and is left with the watchdog's) is not known; the unit tests pin only what each card says to such a user
  agent. On a Mac with macOS 26, `sudo safaridriver --enable` once, then
  `npm run build:web` and `node tools/browser/safari.mjs --web dist-web --target mac --needs-gpu` is the same check
  with nothing excused: there the city must run. On an iPhone, the live web copy in Safari on iOS 26 is the test, and
  a card's Details line (the build, the adapter, the browser) is what to send back if it shows one.

For 1.4.0-beta.1 (Agent City v1.0 Stable Beta), in this environment: a Linux container with Node 22, and a
headless Chromium whose only WebGPU adapter is software.
- **The Node suites:** 1,060 tests, 1,060 pass, in 44 s; both TypeScript projects type-check and `oxlint` reports
  nothing. They include real Rapier in Node (cars through cars; the fleet on tracks for 30 s with no First- or
  Third-Law intervention and every ring gap over 1 m; four avatars under the kernel; the rally) and a real
  WebSocket host in Node (`replication.node.test.ts`, `netClient.test.ts`: tokens, frames, a kick at eight
  refusals, two clients each seeing the other's pose move).
- **Negative controls and mutations:** without the box hold, a ring at capacity made 59 box entries on red in
  480 s; with it, none. The random routing is pinned byte-identical with tracks off by a two-construction
  deep-equal test. The dissolve's identity scans are compared against a brute force over the real city for
  thousands of probes. The Claude stream parser is fuzzed byte by byte (every single cut and 300 seeded pairs of
  cuts give the same answer). `readControls` is compared against a verbatim copy of the engine's previous inline
  block over 2,000 intents, and the realm is driven with NaN, Infinity, −Infinity, 1e308 and 1e9 in every control
  field. Every crafted network message is refused with the reason the physics worker's door would give, and the
  host is attacked with bad tokens and unmasked, binary, fragmented, over-size and over-rate frames. The group
  constants are checked against Rapier's packing and the ragdoll rig's own bit, read from its source.
- **The adversarial verifier passes:** four independent passes read the whole diff against the laws, and each
  found and fixed defects, every fix with a test that fails without it: a track car steering back to its ring
  stayed in the ring's order as a phantom, so the follower behind it queued behind nothing (measured first: fed
  81.85 m to a car 40 m off the ring; `vehicles.ts #ringGaps`); a rally point inside a building lot was accepted,
  where the crowd shader would have held the recruit against the lot edge forever (`skills.ts whyNotRally`), and
  `reset` could put a car down beside a player on foot, reachable only with four avatars (`simCore.ts
  #clearOfPeople`); the dissolve's scans and flush allocated about 1,300 objects a frame (`car.ts chassisBox`,
  `dissolve.ts`, `engine.ts`); and the client's validator let a modified host carry an inadmissible player name
  onto the page (`replication.ts`).
- **Track B, headless without WebGPU:** `dist/index.html?boot=tty`, opened as a file in headless Chromium 141
  with no WebGPU flags, booted into the full-screen console in 3.7 s with no error on the page or in the console
  log. The probe counted 0 WebGPU adapter requests, 0 Workers, 0 AudioContexts, and the DOM holds 0 canvases:
  Track B builds no engine, no physics realm and no soundscape. `version`, `uname -a` and `boot status` answered;
  `r0 1 2 + .` printed 3; a recursive `fib` of 20 printed 10946 after 240,801 steps; an endless `begin … until`
  ended with `step budget exhausted (1000000)` and the machine still answered afterwards (`r0 3 4 * .` printed
  12); `render off` and `stats --once` said `engine not running`. `docs/track-b-console.png` is the screenshot.
- **The Stable Beta (tag `stable-beta`):** 1,149 tests, 1,149 pass, in 50 s; both TypeScript projects type-check and
  `oxlint` reports nothing. `dist/index.html` (10 MB, the surveyed region inside), opened from disk in headless
  Chromium with the network off and every request but the file's own aborted: the file was the only request;
  Track B booted and answered `version`; the page inflated the embedded pack itself (2,539,732 bytes, `region/1`,
  3,038 names); Track A stopped at the device loss below. The autoscaler's two profiles are in
  `docs/autoscaler/README.md`.
- **Phase 12 (the authoritative room):** 1,169 tests, 1,169 pass, in 50 s; both TypeScript projects type-check,
  `oxlint` reports nothing, and the build carries no server code (no `node:` module, no mirror).
  - `npm run smoke:net` against the server as a process of its own: a missing and a forged token were refused before
    any socket opened, an honest walk of 40 steps was kept, and five crafted illegal packets were each refused and
    corrected 0.8–5.9 ms after they left (two runs), the truth unchanged.
  - The built page in headless Chromium (Track B, opened from disk), driving its own WebSocket (the air gap's
    guard, the page's Content-Security-Policy) against the live host:
    - a forged token failed at the upgrade (Chromium: "HTTP Authentication failed");
    - an address off this machine was refused by the guard;
    - the good token opened with `onyx.3` and was welcomed at the spawn;
    - a claim 40 m along was answered by the very next message, its correction, with the truth unmoved.
- **Phase 13 (`v1.0.0-stable-release`):** 1,219 tests, 1,219 pass, in 93 s; both TypeScript projects type-check,
  `oxlint` reports nothing, and the build carries no server code.
  - `npm run smoke:net` against the server as a process of its own: a missing and a forged token were refused before
    any socket opened, the good one answered with `onyx.4`, an honest walk of 40 steps was kept (the snapshot that
    acknowledges its last step awaited), and nine crafted illegal packets (five on foot, four about cars) were each
    refused and corrected 1.0–13.5 ms after they left, the truth unchanged.
  - The parity proof (`parity.fuzz.test.ts`, seeded): two pages, each the full city with 36 cars, drove for 90 s of
    the city on a link that jittered, spiked 115 times and stalled twice, taking 44 doors and crashing into
    buildings; the room kept 9,076 steps, and the honest two drew no correction and no drift; the liar beside them
    drew 8 corrections (every one a lie) and had 4 drifts put back (all its own).
  - The second review's reproductions, run again on the release: along a terrace's shared wall for 90 s on foot and
    at the wheel, an honest page drew no correction; a reconnected page took back the car it had left; stalls of
    2, 8 and 30 s cost an honest page no refusal.
- **Not verified here: the 3D page.** Track A did not run in this environment. Chromium's software WebGPU adapter
  loses the device while the page boots (`WebGPU Device Lost: A valid external Instance reference no longer
  exists`, then `OperationError: Instance dropped in popErrorScope` on every frame; `__SIM__` never appeared), and
  the Chromium build here predates the texture-view swizzle field three r186 sends. So everything whose proof
  needs a GPU is still owed a browser run on real hardware, as the earlier releases had in headless Brave: the
  compiled dissolve shader (walk through a lamp, `output.dissolve.active > 0`, no `[RING-0]` and no uncaptured
  error), the look word on the GPU (`lookFromSeed(0)` against agent 0's hashed look), the convolver swap, the
  caption strip in both layouts, `render off`'s black canvas and chip, the ping chip and rings, four viewports and
  the scissor origin, the ghosts of a room joined from two tabs, and the in-page traffic-lights and spatial
  harnesses with tracks on. Also not made here: a real call to the Claude API (a fake server stood in), and a
  real speech server.

For 1.3.0, on the release build, the same way (fresh profiles, interleaved with the 1.2.0 build):
- **Through a lamp.** Walking into the lamp at (290, 324.5): 1.2.0 stops the avatar at its face (x 289.56), 1.3.0
  walks through to x 293 with 0.001 m of sideways drift. The wipe starts at x 289.6, in the pole's green. Standing
  inside the lamp, 14–28 % of the frame is code; a step clear of it, none.
- **Through people.** Standing 30 s in a sidewalk lane, the nearest pedestrian came within 0.14–0.29 m of the avatar
  on 1.3.0, with 5–10 passages each playing the wipe. The avatar never moved. On 1.2.0 the crowd kept 0.53–0.68 m
  away (it stepped around the user).
- **The Minimal tier** shows the wipe too (the chain runs while it plays). Ghost view's own probe still passes: sharp
  code over a smeared head turn, and at the Minimal tier.
- **Tests and mutations:** 737 tests. 32 bugs planted in this release's code, and every one is caught.

For 1.2.0, on the release build, the same way:
- **The spatial harness:** `harness run spatial` typed into the live console passed in 69 s. It found all 13,999
  pedestrians inside the crowd's containment three times over (0.07 % on a carriageway off the zebras). All 21
  avatar probes and the 6 car probes passed, and the avatar came home.
- **The governor:** the default desktop profile simulated the full crowd and held 24.0 presented frames a
  second. A simulated Tauri window was recognised as native. Phone emulation got 5,000 pedestrians at Minimal. The
  overload and the 150 s runs are described under Autoscaling.
- **The default cognitive engine:** served from `http://localhost:4173` against the real local server with a
  fresh profile, `ask` alone showed `qwen3-vl:4b` as the chosen model. A prompt went to it through the gateway
  with no `ask model` typed. It was still thinking after 5 minutes (about 1,600 tokens of thinking), with the city
  sharing the GPU. The same request sent straight to the server with the city closed answered in 51 s. That
  latency is noted under The model providers.

For 1.1.0, on the release build, the same way:
- **The city** at the Minimal, High and automatic tiers, with no page or GPU errors. The HUD names each district.
  The seawall stops a run at its face (z 665.7). The pier's deck takes you out over the lake (feet at 0.32 m), and
  its far rail stops you.
- **Ghost view** over the cinema camera stays sharp while the city behind it smears. It also runs at the Minimal
  tier, with no errors.
- **Speech**, from a mock loopback server with the same wire format:
  - Rejected never reaches the server.
  - A recruit says the line from their own head (the voice 0 m from them, at 1.6 m).
  - Walking away cuts it mid-word.
  - Every request stays on the machine.
- **The swarm's memory** in IndexedDB, from a page opened as a file, survives a reload in time order. Forget needs
  the operator tier.
- **Regressions:** the cinema camera's cadence, look and driver's seat; the tether; the operator loop; the local
  model's whole path.
- **Mutation testing:**
  - 57 planted bugs in this release's code: every one is caught by a test, or by the build for the licence
    plugin.
  - The cinema camera's 30 are still caught too.

Frame rates swung widely with other GPU load on the machine during these runs, so they were only compared in
interleaved runs. At a pinned Medium tier the release held about 23 of 24 presented frames a second. Going from
10,000 to 14,000 pedestrians cost 4–9 % of the animation-frame rate and nothing measurable in presented frames.

Not verified: a real open-weights speech server (a mock with the same wire format stood in), a real call to the
Claude API (a fake server stood in), a room joined from a browser, physical phones, a physical DualSense, and HAL/1
devices.

## Formal verification, self-healing CI and telemetry (Phase 18)

**The formal verification step (FVPS).** `sh tools/verify/fvps.sh` (`npm run verify` on a machine without a POSIX
shell: tools/verify/fvps.mjs runs the same four parts, leaving Kani out on Windows and saying so) runs before every release bake
(`build-release.yml` refuses to bake a commit whose proofs fail) and in `ci.yml` on every pull request and push to
`main`: the `fvps` job runs the theorems, the IR scan and the air gap in minutes, and the `kani` matrix runs the
proof harnesses in seven groups on parallel runners (the longest harness takes about ten minutes; the `rust` and
`page` jobs run the tests, clippy, tsc, oxlint, the build and the air-gap check alongside). It has four parts, each
honest about what it proves:
- **Kani (CBMC, bit-precise model checking)** over harnesses compiled only under `cfg(kani)`:
  `crimson_noir_os/crates/noir_core/src/verify.rs` lays a symbolic Global Matrix of the smallest validated
  dimensions (64 agents, an 8-word memory block, 2 stations, every kernel knob symbolic; a 32×32 floor for the
  flush, 8×8 for the tick and the relaxation, which read the floor at symbolic cells) and proves
  that one agent's tick writes only its own row, its own weights and its own memory block, keeps its position on the
  floor and its masks at 0 or 1, that the flush zeroes one row only, that a relaxation pass and a bitonic pass never
  index outside their arrays, and that the branchless masks mean what the kernels take them to mean;
  `native/routing/src/verify.rs` lays a symbolic arena (every word any f64, NaN and infinities included) and proves
  the WebAssembly routing core never traps: the arena setter and `routing_check` on any arena, the pose, the piece
  search, the next stop, the speed limit and the projection on one- and two-piece tracks with up to two stops, every
  index they compute in bounds. The transcendental functions, the Bézier point, the offsets, the fold, the piece
  evaluation and the Newton refinement are abstracted to "any f64" (sound: their results never become an index;
  their values are held bit for bit by the parity tests, not proved here), and the routing harnesses run without
  the checker's floating-point checks (a NaN is a value the module returns for a NaN input, not a trap; bounds,
  pointers, integer overflow and assertions stay checked). The sizes are small because the checker unrolls every
  loop and its memory grows with the arrays (the tick and the relaxation pass are proved on an 8×8 floor; the
  projection's track has its piece and stop counts written in rather than assumed, so the scan is unrolled once; the
  theorems cover every validated floor). A standard runner of a private repository has 7 GB, and the first run on
  main found the tick at 32×32 and the projection with assumed counts both outgrow it.
- **Z3 theorems** (`tools/verify/fvps_smt.py`) over 32-bit words and IEEE doubles, for every validated dimension:
  memory-slot isolation between agents, no 32-bit wrap in the index arithmetic, every field read in bounds, the goal
  mask, the stepped cell on the floor, the weight index, the relaxation neighbours, the bitonic comparators, the
  `nz`/`sel` lemmas, the loop breaker's signature, the piece evaluation's look-up index in 0..31 under JavaScript's
  min/max semantics, the arena setter's range. Every theorem has a vacuity check.
- **The WebAssembly air gap** (`tools/verify/wasm_airgap.py`): both modules the page carries import nothing, own
  exactly one memory, have no start function, export no table, and export exactly the functions the host binds; with
  a wasm32 toolchain present both crates are rebuilt and must give the committed bytes. (This check's first run in
  CI found that the committed page-table module carried the absolute path of the checkout that built it, through a
  panic location in its path dependency, so no other machine could reproduce it; both builds now map the checkout
  to a fixed prefix, and the module was regenerated.)
- **The LLVM IR call graph**: the routing core's IR, emitted from the compilation that makes the module, may declare
  nothing external but LLVM intrinsics, the four libm functions and core's panic entry points (every one a trap the
  harnesses prove unreachable).

What it does not prove: floating-point values (parity tests hold them bit for bit), `fmod` (no exact SMT model), and
dimensions larger than the harnesses fix (the theorems cover every validated dimension; the harnesses the
smallest). `/Brepro` (`crimson_noir_os/.cargo/config.toml`) is the lld-link flag the UEFI target uses so the PE
header's timestamp is a hash of the output, not the build time; two clean bakes of one commit give the same bytes
(the workflow bakes twice and compares; verified here, SHA-256 equal).

**The self-healing pipeline.** `selfheal.yml` runs when `ci.yml` or `build-release.yml` ends in failure and runs
`tools/selfheal/agent.mjs` on the failed commit: the agent re-runs the failed checks in a fresh container
(`Dockerfile.sandbox`; air-gapped, nothing of the host mounted, an unprivileged user with no capability, a
`noexec` workspace, no secret in its environment; `docs/zero-trust-sandbox.md`, verified from the inside by
`ci.yml`'s `sandbox` job) to isolate the failure, parses it (`node --test`, `cargo test`, `tsc`, `oxlint`,
Kani) and maps each failure to the declaration it points at in the syntax tree (the TypeScript compiler API for
`.ts`, brace matching for `.rs`), asks its planner for a structural patch of those declarations only (the built-in
remedies first: a stale committed module regenerated, a stale seal re-pinned; then Claude through the Anthropic API
when `ANTHROPIC_API_KEY` is set, at most three model calls), applies it to a copy, re-runs the failed checks and
then every check in a fresh container, and stops after three attempts or sooner when an attempt changes nothing
(the loop dampening). When every check passes it pushes a `selfheal-<run>-<sha7>` branch and opens a pull request
that documents the failure, the map, every attempt and the diff, and dispatches `ci.yml` on it. It never merges:
the workflow has no permission to, and the pull request waits for a review like any other. The repository setting
"Allow GitHub Actions to create and approve pull requests" must be on for the pull request; without it the branch
is pushed and the log says so.

**IIoT telemetry (SIPOC).** `10_Network/telemetry.ts` is the edge-fog-cloud pipeline: an edge node (an actor over
the WebAssembly routing core, or any sensor; the Supplier) frames its readings as eight 32-bit words numbered per
node without gaps (Input); the Process stage digests a frame with FNV-1a finished by the swarm's `mix32`, run at the
edge and again at the fog as the WGSL compute shader `crimson_noir_os/shaders/telemetry.wgsl` (one invocation per
frame, no branch, no float; `telemetry.rs` is its reference and `gpu::digests` runs it, held equal to the CPU on
every frame drawn); the cloud's ledger admits a frame only when the fog's digest equals the edge's own, only in
sequence order, once each, and chains it with SHA-256 per node (Output) for whoever reads it (Customer). Delivery is
at least once: the edge keeps every frame until acknowledged and re-sends; the acknowledgement carries the head the
cloud reached, which the edge compares with its own fold. `telemetry.fuzz.test.ts` drives 64 edge actors, one per
car ring, through a link with up to 200 ticks of latency, reordering, duplication and drops in both directions, and
a fog whose cache serves the wrong digest (the previous frame's line, a flipped bit, a stale word) for up to a third
of the frames: the ledger ends equal, entry for entry and hash for hash, to the clean run's, re-verifies from genesis,
has refused every desynchronised digest and chained none, and every edge's fold agrees with the cloud's. Both twins
pin the same vectors (`VECTORS`, `VECTORS_CHAIN`).

## History

**1.4.0 (Agent City v1.0.0 Stable Release)**: the operator's Phase 13 directive, zero-defect fleet reconciliation
and formal verification. The architecture is `docs/agent-city-v1-beta-blueprint.md` (Phase 13); the networking is
described in Networking above.
- **Phase 13.1, the vehicle teleport exploit closed:** the room replays cars. Its garage (`10_Network/garage.node.ts`)
  knows the fleet's own plan from the seed and replays every player's car with the page's own car physics, shared in
  `07_Execute_Actions/carRig.ts`, to the bit. Every door is checked against the room's own numbers: a car this player
  left within 0.5 m of where the room holds it, an exit within 0.5 m of the point the room computes from its own
  chassis, any other car within the realm's door, on its own ring's lane, facing along it, at its ring's speed or
  under. The 0-substep foot/drive switch that moved a player 16.5 m a pair (the critical finding of the Phase 12
  review) is gone: a mode without its door is refused, a door carries a player at most about 6 m, and the room
  takes two a second. **What the directive asked and what is true:** it asked the server to compute every car's
  coordinate from the Phase 7.3 schedule on the realm clock. An AI car's position is not a schedule: it is a Rapier
  body that stops at signals and brakes for the pedestrians of each page's own GPU crowd (the First Law), so every
  page's traffic is its own and no server can compute it. Only the trains, drones and planes are timetabled. The
  0.5 m check therefore applies to the cars the room holds and to every exit; an AI car the room does not hold is
  checked against its ring's lane within the fleet's measured envelope (1.0 m) and the 3.8 m door.
- **Phase 13.1, room mode:** while joined, player 1 walks and drives in the page's realm as the room does (a ghost
  only fixed geometry stops, the authored tuning, car-moving commands refused, a car left stops dead), so the page
  and the room agree to the bit and the room's tolerance is a micrometre. A correction at the wheel carries the
  car's full state, and both sides build the car again from those numbers.
- **Phase 13.2, property-based fuzzing and the parity proof:** a seeded, replayable harness
  (`02_Define_The_Rules/property.ts`) and suites on the protocol core, the host over real sockets, the Three Laws
  and the Ring-0 auditor, the shared car rules, the WebAssembly routing core and kv-pager; and the proof
  (`parity.fuzz.test.ts`) that two drivers on a network that jitters, spikes and stalls, taking doors and crashing
  into buildings beside a liar, are never a micrometre from the room's replay and end at its pose to the bit. See
  Networking, Fuzzing and the parity proof.
- **Phase 13.3, fixes found on the way** (the Phase 12 review's 47 findings, the fuzzing, and a fresh review of
  Phase 13 itself):
  - a door now checks the whole state the room adopts, not only where the car is: the review took a car the room
    held at rest back at 36 m/s (30 of them upward), and claimed an AI car at its ring's speed but moving upward, and
    the room's own replay landed each on a roof;
  - the host survives a reset after a refused upgrade (it crashed); refused upgrades are ended, a slow-header client
    is dropped, pings are metered and every write checks the backlog; a short secret starts no host; one connection
    per player; a session ends with its token; logged text is escaped;
  - drive inputs now spend the substep budget (they spent none); the budgets ride out a 3 s stall and refill 5 %
    faster than the realm steps, so a stall's bank comes back; inputs under an old correction no longer count
    against the input rate; a quiet page sends a keepalive;
  - the First Law fails toward the person on a reading that is not a number; the speed clamp leaves a non-finite
    velocity to the audit instead of making it a NaN; the validators are total and freeze everything they return;
  - every fresh Rapier world is stepped once at build, so a page's first substep finds the ground as the server's
    does; the engine reports the velocity the realm applies and resets its correction on a new session; `net
    status` counts as dropped only what the room could not keep; the room is joined only at the hosts the page's
    content security policy reaches.
- **Phase 13.4, a second review** (three reviewers: the protocol and host, the page driven against the real host, the
  documents against the code; every finding reproduced before it was fixed, every fix with a test that fails without
  it):
  - an honest player was removed for hugging the shared wall of a terrace's lots, on foot or at the wheel, where the
    page and the room part by micrometres: a drift within the room's bound is now kept as replayed and put back,
    uncounted (above, **Drift**);
  - an honest page was removed after one stall of 6.5 s, or eight short ones in a session: it now keeps at most 150
    inputs unacknowledged, and refusals are an allowance that comes back at four a minute;
  - the 14A screen now reads a line as it renders (invisible characters and look-alike letters hid a word), and names
    and chat may hold no control character, separator or bidi control; the log escapes C1 controls, DEL and the line
    separators, at most 160 characters;
  - a reconnected page could not take back a car it had left: every car the room does not hold goes back onto its
    ring's lane as traffic; an E pressed while a correction was in flight was reported as a door out of a car the room
    never had: corrections go ahead of the player's commands; a refused re-entry into a held car lets the room's hold
    go; at the wheel a replay the Ring-0 audit refuses is undone;
  - hopping between cars beat a run at two doors a second: the room takes 1.75;
  - `pending()` kept the acknowledged inputs after a correction; seven tests checked less than their names said, and
    the smoke test's honest walk passed only if a snapshot landed in a 200 ms window; three source files had no
    header (a test now holds every one to it).
- **Version:** 1.3.0-stable-beta (`package.json`, `brand.ts`, `src-tauri/Cargo.toml`; it sorts above every earlier number; the OS crate and its sealed containment stay at 0.9.0), with the release tag `v1.3.0-stable-beta`, and listed in `CHANGELOG.md`; before it came `v1.2.0-stable-beta` (2026-12-23; the owner's choice of 2026-12-20) and `v1.0.0-stable-beta` (2026-10-12; set from 1.4.0 by the Phase 2 directive, so it sorts below the numbers before it), and before that the release tag was `v1.1.0-stable-release` (Phase 19, baked from main with the proofs; the first under the proprietary licence); `v1.0.1-stable-release` and `v1.0.0-stable-release` are the earlier ones.

**1.4.0-beta.1 (Agent City v1.0 Stable Beta)**: the operator's directive for Phases 7 to 10. The architecture
behind it, item by item with the tests that prove each, is `docs/agent-city-v1-beta-blueprint.md`.
- **Phase 7.1, cars pass through cars:** the contact policy (`collision.ts`) and the collision groups; the ragdoll
  scaffold stays disabled by policy.
- **Phase 7.2, the code dissolve:** what you pass through dissolves into falling green binary code and
  reinstantiates when you are clear; two cars passing through each other both dissolve.
- **Phase 7.3, the fixed track network:** 64 right-turn rings, the track follower, the zero-jam invariants, the
  timetabled trains, drones and planes with their pose stream and the Ring-0 craft check. On by default;
  `?tracks=0`. The craft are drawn by `craftView.ts`, and the VTOL routes came after (see Vehicles).
- **Phase 8.1, room acoustics:** rooms, Sabine reverberation, wall loss, eavesdropping, rendered impulses; peer
  voices placed (the signalling is a stub).
- **Phase 8.2, the 14A conduct core and screen** (`conduct.ts`), on every prompt, `say` line, player name and
  chat line.
- **Phase 8.3, the cognition router:** `claude` over the network, `ollama` and `llamacpp` on this machine;
  `ask provider|key|effort`.
- **Phase 8.4, pings and captions:** the ping on `Q`, the board, the rally (an Active recruit sent to a sidewalk
  point the worker validates), and closed captions for every sound.
- **Phase 9.1, the character customizer:** the closed wardrobe, the look word, codes and presets, the card from
  Wren's chip, `look`. Later: the smooth skinned body (`humanoid.ts`, `crowdBody.ts`), the eight body sliders in
  a second word, fifteen-symbol codes, the card's silhouette.
- **Phase 9.2, the bootloader:** R0, the console's stack machine; `render off`; `?boot=tty` and `boot`.
- **Phase 10.1, split screen:** up to four local players, each an avatar under the kernel with a head and a
  soundscape of their own.
- **Phase 10.2, networking:** the opt-in client-server replication scaffold, poses only, griefing-resistant and
  screened under 14A; `net join`.
- **Phase 11.1, zero-trust containment:** the operator's order "ensure all API routing is mathematically locked to
  localhost; sever any arbitrary outbound fetch capabilities". `02_Define_The_Rules/airgap.ts` is the one gate
  (`loopbackOnly`, with `loopbackServer` and `netServer` as its aliases) and the guard (`installAirgap`, called
  first in `main.tsx` and `physics.worker.ts`); the Claude provider speaks only to a gateway on this machine
  (`http://localhost:8089` by default); `net join` is loopback-only; `10_Network/airgap.test.ts` allowlists every
  outbound call site; `docs/zero-trust-audit.md` is the audit, with what stays open.
- **Phase 11.1(c), WebAssembly:** the track arithmetic compiled from Rust (`native/routing`) and installed in the
  physics worker, with the TypeScript kept as the reference and proved equal; `npm run native:wasm`,
  `npm run native:test`. See Constraints, WebAssembly.
- **Phase 11.1(d), integrity:** a dependency-free SHA-256 and HMAC (`integrity.ts`); the swarm's memory
  hash-chained; an ask's system prompt hashed into its episode; every replication frame sealed and replays refused.
- **Phase 11.1, the Content-Security-Policy** in `index.html`, closing most of what the guard alone could not.
- **Phase 11.2, what the swarm learns:** the weight ledger in `memory.ts`, folded from outcomes over the verified
  chain, stored and checked against a replay, reaching a prompt only as three fixed, screened sentences (see The
  swarm's memory).
- **Phase 11.3(c), the prefix cache:** kv-pager's page table as WebAssembly behind the cognition router, its counts
  on `ask`'s `cache` line.
- **Phase 11.3(a), the surveyed map pipeline: not run.** `tools/world/fetch.mjs` and `odb.py` need the provincial
  road and water services and the national building database, and this environment's network policy refuses all
  three hosts. The shipped pilot pack (`world/pilot.region.json.gz`) is unchanged and still passes
  `pilotPack.test.ts`; running `fetch.mjs`, `odb.py` and `compile.mjs` on a machine that can reach those hosts
  rebuilds it (see The surveyed map).
- **Phase 11.3(b), the balance machine wired:** the Phase 7.1 policy that kept the ragdoll scaffold unwired is
  reversed; pedestrians near the operator may be promoted to a Rapier rig by a shove, a kerb trip or a slip, every
  shape a Sanctuary ward and an audit person, the rig stream drawn in the hidden figure's place; a vehicle is never a
  cause, and nobody is ever harmed. `?ragdoll=0` (see The balance machine under The ethical kernel).
- **Stable Beta, the rulings:** surface trams are ruled out (`collision.ts COLLISION.surfaceRail`: every train rides
  the elevated deck, the Ring-0 craft floor); recruiting, rallying and dismissing are player 1's alone
  (`skills.ts RECRUITING_PLAYER`; the realm refuses another player's, the page drops other seats' pings); the Claude
  key belongs in the gateway on this machine, the page sending none when it holds none (`docs/zero-trust-audit.md`,
  The API key).
- **Stable Beta, the map offline:** every build carries the surveyed region, `dist/index.html` included (10 MB), so
  the one file plays it from a disk or a stick with no network; `?region=on` walks it (see The surveyed map). Booted
  headless from disk with the network off: the file was the only request. `fetch.mjs` and `odb.py` were run again
  and the network policy still refuses their hosts, so the pack is the one compiled before.
- **Stable Beta, the autoscaler at both ends:** a flagship phone and a console-class desktop, simulated through the
  governor on synthetic frames (`docs/autoscaler/`). They found four defects, all fixed in `governor.ts`: a named
  RDNA2 card started on High; a run of sub-second hitches under the cinema camera stepped the tier down; a step under
  `?fps` was labelled "frames below 60 FPS"; and the camera floor's wording (two frames missed in each half second,
  not one).
- **Phase 12.1, the WebSocket host:** no connection without a token. The HMAC and expiry are checked at the upgrade
  (401 before any socket exists, 429 for an address that keeps failing), the join is bound to that token, and seals
  use `node:crypto`. A slow reader is closed rather than buffered, and the host reports its own costs. The frames
  are protocol 3: a client's frame up to 4 KB, a host's up to 16 KB, others' poses in millimetres. Fixed on the way:
  a client that dropped its connection without a close frame held its room slot until the idle timeout (`node:http`
  keeps sockets half-open); it is now let go at once.
- **Phase 12.2, the headless Ring-0 mirror** (`10_Network/mirror.node.ts`): the city of the seed in Rapier on the
  server, the realm's own character controller per player, the Ring-0 person audit on every pose kept. The page's
  realm and the mirror agree within a micrometre for the same inputs. The order asked for "the Phase 11
  WASM-compiled Rust physics kernel"; the physics kernel is Rapier, Rust compiled to WebAssembly, which is what the
  server runs. Phase 11's own Rust modules (the track arithmetic and kv-pager) are not physics, and the mirror,
  which holds no fleet, does not load them.
- **Phase 12.3, prediction and snap reconciliation:** the page's own realm predicts, and every step it runs is
  reported with the pose it reached. The server keeps an honest claim. Any other it refuses: the packet changes
  nothing, and the page is snapped to the truth by one teleport (`authority.node.test.ts` runs the page's realm, its
  client and the host end to end). At the wheel the server bounds the claim (the velocity cap, the buildings, the
  door), since the car is the page's own. `npm run smoke:net` attacks the server as it ships, a process of its own,
  with five crafted illegal packets: each is refused and corrected within a few milliseconds (0.8–5.9 ms over two
  runs), and the truth never moves.
- **The console:** every new knob and command on the Ring-0 terminal; `history` redacts keys and tokens.
- **The surveyed map (pilot)**, listed as unreleased in 1.3.0's README, ships in this release as
  `npm run build:pilot` (see The surveyed map): `tools/world/` compiles regions, a guard test checks the shipped
  pack's names, the physics worker builds a region and streams its walls, the Ring-0 audit takes a region's slab,
  the minimap takes a region's layer, and an empty fleet no longer leaves WebGPU a zero-sized binding.
- **Rulings:**
  - **The air gap, for the Claude provider only.** The operator's Phase 8.3 order reverses the 1.3.0 ruling
    ("keep the air gap: any server that speaks either format can answer, as long as it is on this machine") for
    one client and nothing else: `claudeApi.ts` may address the Claude API over https, only when the operator has
    chosen the provider and typed `ask`, with a key kept in this browser and never in the page, and nothing
    polled in the background. The local providers, speech and recruitment's model download are as they were.
    Phase 10.2 adds the second and last opt-in client, `netClient.ts`; `airgap.test.ts` names exactly those two.
  - **The air gap, for everything (Phase 11.1).** The operator's later order supersedes the ruling above: the
    Claude provider and `net join` are held to loopback like every other client, the page's own outbound
    primitives are guarded and frozen at boot, and no source may name an address off this machine. The 1.3.0
    ruling is back in force, for every client, with a proof installed on the global rather than a convention.
  - **Zero jams** is an AI-only, per-ring guarantee with containment, not a promise about the player (see
    Vehicles).
  - **Recruitment can now point** an Active recruit at a sidewalk spot the worker validates; it still only asks.
  - **Trains are elevated**, so no train is a vehicle to the audit or the Bouncer. "Completely override" is a
    render guard and a bare boot, not a second renderer. Four listeners are one shared context in head space.
    Remote players are poses, never bodies. "Packaged" models are not packaged with the product: no model ships,
    as before.
- **Fixes:** the phantom in a ring's order, the rally into a building lot, the reset beside a person on foot, the
  per-frame allocation in the dissolve, the unscreened player list from a host (see Browser support and what is
  verified), and a refused `say` line that was still written into memory (Phase 11).
- **Version:** the package version is 1.4.0-beta.1 (`package.json`, `brand.ts`); "v1.0" is the product's name
  for the beta, not the package version, because a downgrade would break ordering.

**1.3.0** (the Crimson Noir architecture spec):
- **Ghost-mode collision.** Lamps, trees and signal poles are sensors, so the avatar and every car pass through them.
  The crowd no longer steers around the user, and each person keeps their line. Buildings, the shore and the cars
  stay solid, and so does the safety kernel.
- **The contact transition.** Passing through a person, a pole or (on foot) a car washes the frame into code for a
  moment, composited after the film camera like ghost view.
- **`ask api chat`**: the OpenAI-compatible chat-completions format beside the Ollama API, still loopback only.
- **Rulings on the spec:**
  - **Motion blur.** The spec's "three-pass accumulation buffer" is kept as built. The 180° shutter already reconstructs
    1/48 s of motion in three passes (tile maximum, neighbourhood maximum, gather). Re-rendering the scene three times
    a frame would triple the cost for the same exposure, and the optics are locked.
  - **Already shipped:** the 24 fps pacer, the soft film curve (n = 1.5, shadows kept), the three laws and
    non-violence, the Ring-0 audit, and the lakefront.
  - **"Hybrid" model.** The operator chose to keep the air gap: any server that speaks either format can answer, as
    long as it is on this machine.
  - **The map.** The operator's order to make the map a near-identical Greater Toronto Area, under fictional names, is
    the next phase. It starts with a pilot area.
- **Fixes:** two real place names reached the screen: the HUD's sky line read "Clear · Toronto", and Wren called the
  waterfront "Harbourfront". They now read "Clear" and "Lakefront", and `compliance.test.ts` fails the build's tests
  on any string in the shipped source that names a real place of the region, a landmark or a street.

**1.2.0**:
- **Agent injection:** the spatial harness (`harness run spatial`, and in `npm test` on the whole city in real
  Rapier), with `sim.avatar.walk`, `sim.avatar.position().feetY` and `sim.crowd.positions` for scripts.
- **The default cognitive engine:** `qwen3-vl:4b` on the local server, with no setup; `ask think on|off`.
- **The governor under the cinema camera:** it holds the camera's 24 frames a second as well as the 60 FPS floor
  (at 60 whatever the display), recognises native Tauri v2 windows, and picks the crowd's size from the device
  profile when `?crowd` does not.
- **Fixes:** the socket tests wait for the server to see a request end, instead of 60 ms (they could fail on a
  busy machine).

**1.1.0** (the Crimson Noir release):
- **Compliance.** The physics worker's bundle now has its licences collected too, so Rapier's Apache-2.0 notice
  is embedded, and the build fails if any runtime dependency lacks its notice. Controller hints name button
  positions (South, East, North), never a console maker's symbols or names.
- **Ghost view** (`G`): every physics shape as code over the finished frame, sharp under the cinema camera.
- **The city grew** from 12 × 12 to 16 × 16 blocks, with the heritage quarter, the lakefront, the promenade,
  the seawall, the pier and the lake. The default crowd rose from 10,000 to 14,000 (slightly fewer people per
  street than before).
- **Speech** (`say`) through a local speech server, heard from the tethered person's head.
- **The swarm's memory**, kept in IndexedDB by world seed and pedestrian number.
- **Fixes:**
  - At the Minimal tier the buildings' shader failed to build (an empty output). The cinema camera's velocity
    output for the re-sorted buildings was attached to their material, so it followed them into the direct,
    no-post render. It now lives in the scene pass alone.
  - Brick courses, paving joints and window mullions no longer shimmer into moiré at a distance. Joints thinner
    than a pixel stay continuous instead of breaking into dashes.
  - The ground's relief follows each zone's own paving. The downtown slab pattern had been lit everywhere, on the
    promenade too.

This project began as Agent City. Its 0.11.0-rc.1 Rust workspace is archived, unmodified, at
`../AgentCity-0.11.0-rc.1-rust-archive.zip` (70 files).
