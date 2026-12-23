# Crimson Noir style guide

Copyright (c) 2026 Julian Cassius Subban. All Rights Reserved. The marks, palette and trade dress here are Reserved
Material (NOTICE.md).

This is the design system of Crimson Noir OS and Agent City: the page (`src/`), the Crimson Terminal
(`crimson_noir_os`) and everything printed about them. The tokens live in `brand/tokens.json`; the page reads them
from `src/brand/tokens.css` (as custom properties and as Tailwind utilities); the terminal's constants in
`crimson_noir_os/crates/noir_core/src/term.rs` are the `terminal` group of the tokens, value for value. The marks
are in `brand/marks/`. `brand/preview.html` shows all of it in one page. `src/brand/brand.test.ts` holds the
stylesheet to the token file and holds the glass to its contrast.

## Principles

1. **Minimal.** One accent, two materials, one face. A screen shows what the operator needs and nothing it does not.
2. **Black glass, one crimson light.** Everything laid over the city is smoked black glass: ink over the city
   blurred and dimmed behind it, a hairline edge lit along the top, a crimson light falling from that edge. Text is
   anodized titanium. Where there is no city behind a surface (the boot veil, the console alone, print) it is solid
   ink. No second tint, no glow, no texture, one soft shadow under the glass.
3. **Business casual.** Calm, plain, a little warm: sentence case, short lines, no shouting. Corners share the mark's
   family of radii on a 4pt grid. Crimson is a line, a dot, an edge, the one filled button of a card, or the wash of
   the chosen one of a set; never a paragraph and never a wall.
4. **Readable anywhere.** With anything behind the glass, a white sky included, text holds 4.5:1 and crimson as a
   mark holds 3:1. Whatever is pressed is at least 36 px under a mouse and 48 px under a finger where a measured
   phone layout allows it, and shows a ring when a keyboard, a pad or a switch lands on it.
5. **Quiet motion.** Two durations, one curve. Things reveal; they do not bounce. Asked for less motion, they do not
   move; asked for less transparency, the glass is solid.

## Palette

| Token | Value | Use |
|---|---|---|
| `black` | `#000000` | the boot veil, the terminal shell's page, the field behind the mark |
| `ink` | `#050507` | the base surface of every screen |
| `ink-2` | `#0a0a0e` | the Crimson Terminal's background; a sunk panel |
| `ink-3` | `#121216` | a raised panel on ink |
| `titanium-100` | `#e7e9ec` | display text |
| `titanium-200` | `#c8c8cc` | body text; the terminal's text |
| `titanium-300` | `#a8aab0` | secondary text on glass: a label, a hint, a caption (the dimmest text glass carries) |
| `titanium-400` | `#8c8c90` | secondary text on solid ink, icons at rest; never text on glass |
| `titanium-600` | `#5a5a60` | a line or a shade on a map (a shoreline, a region on the onboarding's map), the thumb stick's edge; never text (a placeholder is `titanium-300`, a control that cannot be pressed is dimmed to 0.45) |
| `titanium-800` | `#2c2e36` | hairlines, dividers, the map's blocks |
| `crimson` | `#e8203a` | **the one accent**: a rule under a header, the live dot, a selected edge, the glass's light |
| `crimson-strong` | `#c4122f` | crimson as a filled surface under white text: the one primary button of a card |
| `crimson-bright` | `#ff7a8a` | crimson as text on glass: an error line, a refusal, a link |
| `crimson-deep` | `#2a0710` | the terminal's header bar |
| `crimson-rule` | `#3a1018` | the hairline above the terminal's input |
| `crimson-tint` | `#ffd0d6` | a title on crimson-deep |
| `crimson-muted` | `#d0b0b6` | a status on crimson-deep |
| `amber` | `#d89a2a` | caution; on the map and a home's plan, a shop's floor and a person |
| `go` | `#3fcf8e` | a traffic signal's green, and a state that is on and well; a dot or a light, never a glass surface (on the map, a home you own and a park's edge) |
| `white` | `#ffffff` | an echoed command; the one-colour mark's skyline |

Rules: a card has at most one filled crimson button, and a screen never has two crimson walls. Text is titanium on
ink or on glass; never ink on titanium except in print. Status is meaning, not decoration: crimson is live,
recording, an error or stop; amber is caution; `go` is on and well; a traffic signal stays green, amber and red.
Contrast on solid ink: `titanium-200` 12.2:1, `titanium-400` 6.1:1, `crimson` 4.6:1. On glass the numbers are worse
by day, which is why glass text stops at `titanium-300` and crimson text is `crimson-bright` (see Glass).

## Glass

Every overlay on the page is one material in two weights, and the token file holds it as numbers so a renderer
without CSS (the console's drawing kit) can make the same glass.

| | Panel | Card |
|---|---|---|
| Use | the HUD's panels, a chip, a pill, a toast, a thumb control | anything read at length: the concierge, a shop, a home, the wardrobe, a lesson, the console, a menu |
| Ink `#050507` at | 0.66 | 0.74 |
| Behind it | blur 18 px, saturate 1.6, brightness 0.42 | blur 28 px, saturate 1.6, brightness 0.42 |
| Solid (no blur) | 0.92 | 0.95 |

Both wear a 1 px white hairline at 0.14 with the top edge lit (`crimson-bright` at 0.34), a 1 px sheen inside the
top edge, the crimson light (`crimson` at 0.10 at the top edge, gone by 46% of the height or 140 px), and one shadow
(`0 12px 40px` black at 0.45). The glass is the same at noon and at midnight.

- **One glass per surface.** Nothing glass sits inside glass. What lies on it is a plain wash of white: a control
  at 0.07 (0.12 under a pointer, 0.16 pressed) in a hairline at 0.16; a divider at 0.12.
- **The chosen one of a set** takes a crimson edge twice as wide as the others' (the border and a line inside it,
  so the choice shows by shape as well as by hue) and a crimson wash at 0.18, with white text. A colour swatch, whose
  colour is its meaning, keeps it and takes a white ring instead.
- **The primary button** is `crimson-strong` under white, a shade up under a pointer, a shade down pressed.
- **Text on glass** is `titanium-100` (primary), `titanium-200` (body), `titanium-300` (secondary), `crimson-bright`
  (an error, a link), `amber` (a caution), `go`. With pure white behind the glass each holds 4.5:1 on the panel, the
  card and both solid fills, under the crimson light too; `crimson` as a dot or an edge holds 3:1. The test works
  it out from the token file, so a change that breaks it fails.
- **Solid instead of blurred** wherever the city cannot be blurred behind it: a browser without `backdrop-filter`,
  a system asked for reduced transparency, and `data-glass="solid"` on `<html>`, which the page writes on the lite
  profile (a phone's GPU has no frame to spare for the blur), while no city is running (nothing lies behind a
  card) and when the player turns it off (`access glass off`, the Menu's Solid glass). The player's `access glass on`
  writes `data-glass="clear"`: blurred even where the system asks for less transparency, never where the browser
  cannot blur. Solid is darker than blurred at its worst, so contrast never drops. High contrast flattens the glass to white on black; forced colours hand it to the system.
- **Focus** is a 2 px ring in `crimson-tint` `#ffd0d6`: around a control on the glass, offset 2 px; on a glass
  surface that is itself pressed (a HUD chip, a thumb control), inside its own edge, because outside it a pale
  ring is lost against a bright sky. It shows on black glass and beside the crimson button, and is never mistaken
  for the crimson edge of a chosen control.
- **Under a pointer** a control's wash lifts and a pressed glass surface's edge lights (white at 0.28); a finger
  gets neither, since it cannot hover and would leave the last control tapped lit.
- **At rest** (the quiet screen, `glass.rest`). What is glanced at and not needed all the time fades while nothing
  needs it, so the city is the picture: the header and the readouts to 0.30, the minimap to 0.50, the speedometer to
  0.55, the thumb controls and Sloane's chip to 0.42. Only the opacity changes, on the glass itself and never on a
  wrapper round it (an ancestor under 1 cuts the glass off from the city it blurs); the piece keeps its place, its
  size and its press. It is back in 150 ms and fades over 900 ms. A piece at rest is under the contrast the glass
  promises: it is there to be found, not read. So nothing that is read or applies now ever rests (a card, a prompt, a
  toast, the captions, a recording's chip, an open microphone), a press, a tap on the city, a moving mouse, the pad's
  menu, the keyboard's focus and the piece's own news bring it back, and high contrast, reduced transparency, forced
  colours, switch scanning, the dwell click and the player's own switch turn the whole thing off. A new piece of HUD
  takes `data-fade` with a group only if a player can do without reading it for minutes at a time.

## Typography

The system face, always: the page's content security policy admits no font host, and the system face is the
Apple-grade one on every platform (SF on Apple, Segoe UI Variable on Windows, Roboto on Android). No web font.

| Style | Spec | Use |
|---|---|---|
| display | 600 34/40, tracking −0.02em | a title card, the product name |
| title | 600 22/28, −0.01em | a panel's title |
| headline | 600 17/22 | a section heading |
| body | 400 15/20 | prose, the concierge |
| caption | 400 13/18 | hints, secondary lines |
| label | 500 11/14, +0.08em, uppercase | a label over a value, the terminal header |
| mono | 400 13/20 `ui-monospace` | the terminal, codes, digests, numbers that align |

Numbers are tabular (`font-variant-numeric: tabular-nums`) wherever they change in place.

## Grid, radii, lines

- Spacing is the 4pt grid: 4, 8, 12, 16, 24, 32, 48, 64. A panel's padding is 16; its gap is 8; a row is 12.
- Radii are the mark's family: 4 (a key cap), 8 (a control, a field), 14 (a glass panel or card), 28 (the mark at
  120; 23.333%); a pill and a round button are fully round.
- Lines are 1px hairlines: `titanium-800` on solid ink, white at 0.14 on glass; a focus ring is 2px `crimson-tint`,
  offset 2px.
- Whatever is pressed is at least 36 px tall and wide under a mouse and 48 px under a finger (`--noir-hit`), where a
  measured phone layout allows it. Left smaller on purpose, because their geometry is box-tested on phones and
  tablets: the HUD's mic pill (about 30 px) and, in its compact layout, its chips and mic badge, Sloane's chip parts and
  her card's Close (whose pressable area is 44 px), a conversation's Done (pressable 8 px past its edge), the first
  walk's buttons on a phone, wardrobe swatches (40 px under a finger), the Menu sheet's rows (44 px) and the console's
  touch buttons (40 px).

## Motion

- `fast` 250ms for state (hover, press, a toggle); `reveal` 1200ms for an entrance (the boot veil); the quiet
  screen's own pair, 150ms back and 900ms to rest (`glass.rest`).
- One curve: `cubic-bezier(0.4, 0, 0.2, 1)`. `prefers-reduced-motion` collapses every reveal to `fast` and stills
  every pulse and transition.

## Marks

- **The mark** (`brand/marks/crimson-noir-mark.svg`): the city's skyline from the cover art (`docs/cover.jpg`). An
  ink rounded square (rx 28 of 120) with a titanium hairline ring, five towers in `titanium-200` (the tallest with a
  spire), and one `crimson` street line under them. The page draws the same shapes (`src/MonolithLogo.tsx`,
  `MONOLITH_SVG` in `src/brand.ts`) for the favicon, the boot veil, the HUD and the title bar, and the Windows app's
  and home-screen icons are rendered from them (`src-tauri/icons/`; the icons that fill a whole shape, and the
  installers' art, in `brand/art/`, drawn by `tools/brand/art.mjs`).
- **One colour** (`crimson-noir-mark-mono.svg`): the field takes `currentColor`, the skyline and the street line are
  white. For print, embossing and anywhere crimson cannot be reproduced.
- **The wordmark** (`crimson-noir-wordmark.svg`): the mark, CRIMSON NOIR in display weight, a crimson rule, a label
  line. 520 × 120.
- **The terminal glyph** (`crimson-terminal-glyph.svg`): the Crimson Terminal's own icon, its header bar and rule
  in miniature with a prompt chevron and a crimson cursor.
- Clear space is 24 of 120 on every side. Minimum size 16px (the title bar). Never recolour the skyline or the
  street line, rotate the mark, add a shadow beyond `drop-shadow(0 10px 15px rgba(0,0,0,.2))`, or set it on
  anything but ink, black or white.

## Structure

### The page (Agent City)

- **The boot veil**: `black`, the mark centred at `clamp(80px, 14vmin, 120px)`, nothing else; it fades over
  `reveal` into the city.
- **The HUD**: glass panels (`.noir-glass`, radius 14) pinned to the edges on the 4pt grid, never touching; a label
  over each value in `titanium-300`; the live indicator is a crimson dot. The header carries the mark, the product
  name and a hairline. The minimap is a dark plan in the palette: ink, `titanium-800` blocks, the operator a
  crimson arrow.
- **A card** (`.noir-glass-card`, radius 14): the concierge, a shop, a home, the wardrobe, the first walk, a way
  out. Title, body, caption; one `.noir-button-primary`; the rest `.noir-button` or `.noir-control`; fields are
  `.noir-field`; the ORC Notice as caption in `titanium-300`.
- **Thumb controls**: each a round piece of panel glass; held or latched, it fills `crimson-strong` under white.
- **The on-screen keys**: solid glass on every machine (they cover up to half a phone held sideways), their faces
  the glass's controls, a latched Shift or Ctrl filled crimson.
- **The console on the page**: card glass when it drops over the city; alone (`?boot=tty`) it is solid `black`.
- Dark is the only theme. Light surfaces exist in print alone.

### The Crimson Terminal (the OS, and the page's terminal frame)

Top to bottom, as `term.rs` draws it at scale 1 and `.noir-term` reproduces it:

1. **Header bar**, 12px, `crimson-deep`: the name CRIMSON TERMINAL at the left in `crimson-tint` (label style),
   the status (`tick`, `alive`, RUNNING/stopped, the lock's digest) at the right in `crimson-muted`.
2. **Rule**, 1px `crimson`, the full width.
3. **Scrollback**, rows of 10px on `ink-2`: text in `titanium-200`, an echoed command (`>`) in `white`, an error
   (`?`) in `crimson`. The map, when shown, is `map-bg` with `map-block` blocks and role dots `role-0..2`.
4. **Input rule**, 1px `crimson-rule`, then the **input line** in `white` with a blinking block cursor.

Nothing else: no borders, no icons, no second colour. The OS draws opaque pixels, so there the glass is solid by
construction; the palette is the same.

The OS's self-test film (`tutorial.rs`) speaks in the page's text roles (`titanium-100`, `titanium-300`, `go`,
`amber`, `crimson`; one colour is its own, `spent`), and its readouts are panes of the solid glass, the page's
wherever it cannot blur (ink at `panel.solid` over the picture, no dimming), framed by a hairline in the lit edge's
colour (`glass.rim`) with a short crimson tick at each corner (the `tutorial` tokens).

### Outside the page

Every surface the product shows before or around the page is the same black and red:

- **The desktop window** asks the system for its dark theme (`src-tauri/tauri.conf.json`, `theme`; Windows and
  macOS), and for dark Mica behind it on Windows 11 (`src-tauri/src/lib.rs`). Its title bar is panel glass
  (`.noir-titlebar`): black with a white rule under high contrast, the system's own opaque surface under its forced
  colours, a window control lit in the system's highlight there.
- **The installers**: the NSIS installer's Welcome and Finish pages and the .msi's carry the art panel, ink with the
  glass's crimson light falling from the top, a frame in the lit edge's colour with a crimson tick at each corner, and
  the skyline over its street line. Where Windows sets its own black text (the NSIS pages' header, the .msi's banner,
  the right of its dialog) the art is white, as the system's page is, and carries the mark alone.
- **The home screen**: the web app's manifest and the browser's bars are `black`; an Android launcher takes the
  maskable icon (ink to every edge, the skyline within the middle 80% circle), an iPhone the mark at its own
  proportions, ink to every edge.
- **The repository's badges**: labels on `ink-2`, the live build's value on `crimson-strong` (the one primary), the
  rest on `crimson-deep`.

## In code

- Page: the glass and what lies on it are classes in `src/brand/tokens.css`, in the components layer so a
  utility beside one wins: `.noir-glass`, `.noir-glass-card` (`.noir-panel` is the card under its first name),
  `.noir-button`, `.noir-button-primary`, `.noir-control` (the material alone, for a row, a pill or a round
  button), `.noir-field`, `.noir-key`, `.noir-rule`, `.noir-label`, `.noir-term*`. Colour utilities come from the
  tokens: `text-noir-titanium-300`, `border-noir-divider`, `bg-noir-control`, `border-noir-crimson`, `bg-noir-go`,
  `font-noir-text`, `font-noir-mono`, `rounded-noir-panel`, or the custom properties `var(--noir-*)`.
- A component never names a stock palette colour and never blurs on its own (`backdrop-*`): the glass classes are
  the only way to glass, so every fallback and the high-contrast rules reach every surface. A colour that is the
  content (a garment, a swatch, a furniture finish) stays what it is.
- OS: the constants at the top of `term.rs`'s `render` are the `terminal` tokens, and those over `tutorial.rs`'s
  `caption` the `tutorial` tokens; change them there and in `tokens.json` together (`src/brand/shells.test.ts`).
- Outside the page: the installers' art and the full-bleed icons are drawn by `node tools/brand/art.mjs --write`
  from the tokens, never by hand; a changed colour or glass number means drawing them again (the test compares).
- A new colour is a new token with a role, added to `tokens.json` and `tokens.css` in the same change, or it is
  not added.
