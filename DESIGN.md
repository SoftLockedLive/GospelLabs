> **2026-12-16, painting first (trial on branch `ui/painting-first`).** Peyton chose a new direction that
> overrides parts of this file: a painting fills the top of Home, Study and Notebook, the page is a frosted
> glass sheet over it, panels are plain and rounded, and the tab bar is a floating glass pill. The notebook's
> paper (tape, tilt, ruled lines, handwriting) is retired. Blur is allowed for the sheet and the bars only;
> gradients, glow and decorative blobs stay banned. Tokens and classes: the end of `src/app/globals.css`;
> frame: `src/components/ui/painting-page.tsx`. Rewrite this file once the look is approved.

---
name: Gospel Labs
description: Search the scriptures. Know Him. White pages, real paintings, scripture set like the printed books, and one ink-blue accent.
colors:
  ink-blue: "#1f4e9c"
  ink-blue-deep: "#173b78"
  on-accent: "#ffffff"
  canvas: "#ffffff"
  surface: "#ffffff"
  surface-raised: "#f6f6f3"
  surface-sunken: "#f3f3f0"
  line: "#e3e3df"
  line-strong: "#94948f"
  fg: "#1c1c1c"
  muted: "#4b4b4b"
  subtle: "#5e5e5e"
  sacred: "#fbf6ec"
  sacred-fg: "#2a2217"
  sacred-muted: "#5f5241"
  sacred-accent: "#7f5a12"
  highlight: "#ffe36e"
  highlight-line: "#9a7400"
  green: "#0f6145"
  amber: "#7a5108"
  danger: "#9a2d24"
typography:
  title:
    fontFamily: "Literata, ui-serif, Georgia, serif"
    fontSize: "1.75rem"
    fontWeight: 500
    lineHeight: "2.125rem"
    letterSpacing: "-0.01em"
  title-lg:
    fontFamily: "Literata, ui-serif, Georgia, serif"
    fontSize: "2.25rem"
    fontWeight: 500
    lineHeight: "2.625rem"
    letterSpacing: "-0.01em"
  heading:
    fontFamily: "Source Sans 3, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 650
    lineHeight: "1.75rem"
    letterSpacing: "-0.005em"
  scripture:
    fontFamily: "Literata, ui-serif, Georgia, serif"
    fontSize: "1.125rem"
    lineHeight: 1.75
  headnote:
    fontFamily: "Literata, ui-serif, Georgia, serif"
    fontSize: "1.0625rem"
    lineHeight: "1.6875rem"
  body:
    fontFamily: "Source Sans 3, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
  kicker:
    fontFamily: "Source Sans 3, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 600
    lineHeight: "1.25rem"
  scripture-caps:
    fontFamily: "Literata, ui-serif, Georgia, serif"
    fontSize: "0.8125rem"
    fontWeight: 500
    lineHeight: "1.125rem"
    letterSpacing: "0.16em"
rounded:
  control: "8px"
  object: "12px"
  pill: "9999px"
spacing:
  "1": "4px"
  "2": "8px"
  "3": "12px"
  "4": "16px"
  "6": "24px"
  "8": "32px"
  "12": "48px"
  gutter: "20px"
components:
  button-primary:
    backgroundColor: "{colors.ink-blue}"
    textColor: "{colors.on-accent}"
    rounded: "{rounded.control}"
    padding: "0 16px"
    height: "44px"
  button-primary-hover:
    backgroundColor: "{colors.ink-blue-deep}"
    textColor: "{colors.on-accent}"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.fg}"
    rounded: "{rounded.control}"
    padding: "0 16px"
    height: "44px"
  button-secondary-hover:
    backgroundColor: "{colors.surface-raised}"
  button-link:
    textColor: "{colors.ink-blue}"
    rounded: "{rounded.control}"
    padding: "0 16px"
  button-ghost:
    textColor: "{colors.muted}"
    rounded: "{rounded.control}"
  button-danger:
    textColor: "{colors.danger}"
    rounded: "{rounded.control}"
  card:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.fg}"
    rounded: "{rounded.object}"
  input:
    backgroundColor: "{colors.surface-sunken}"
    textColor: "{colors.fg}"
    rounded: "{rounded.control}"
  sacred-panel:
    backgroundColor: "{colors.sacred}"
    textColor: "{colors.sacred-fg}"
    rounded: "{rounded.object}"
---

<!-- DRAFT: a MERGE of the existing docs/DESIGN.md into the DESIGN.md spec format, with tokens read from src/app/globals.css. Every rule of the existing doc is kept; only its order changed and token frontmatter was added. Frontmatter colours are the default Daylight theme; the other three themes are in the Colors table and in globals.css. -->

# Design System: Gospel Labs

## Overview

**Creative North Star: "Opening the Scriptures"** (taken from the existing doc's line "Every screen should feel like opening the scriptures, not like opening a dashboard"; confirm, or choose "The Printed Page" / "The Quiet Study")

Gospel Labs 3.0 has a more Christ-centered look, inspired by the Church's Gospel Library app. Learners are mostly 14–15 years old, on phones, with little patience for clutter. Every screen should feel like opening the scriptures, not like opening a dashboard.

Borrow the qualities of the Church's apps, never their identity: no Church logo, no Ensign typefaces, no Christus or temple marks, and nothing that would let Gospel Labs pass for an official app. Settings carries the line that it isn't one.

**The mark.** A sprout rising from an open book (`BrandMark` in `src/components/layout/brand.tsx`). Alma compares the word to a seed to be tried, "an experiment upon my words" (Alma 32:27–28): that is what "Labs" means here. In the app, the mark in ink sits beside "Gospel Labs" in Literata semibold. As an icon, the mark is white on an ink tile. Never recolor the leaves separately, add a glow, or put the mark in a circle.

**Key Characteristics:**
- **Christ first.** Real paintings of the Savior lead the main surfaces. Words about Him come before features.
- **Read, don't operate.** Scripture, questions, and reflections are set in a serif and given room. Controls stay quiet.
- **One thing per screen on a phone.** The first screen of every page shows its main action without scrolling.
- **Plain lists before cards.** Separate things with hairlines and space. Use a box only when it is a single tappable object.
- **One accent, only for action.** Ink blue means "you can tap this" or "this is current". Nothing decorative is ink blue.

## Colors

Tokens are in `src/app/globals.css` (one set per theme). Components use the Tailwind names (`bg-canvas`, `text-fg`, `text-muted`, `border-line`, `bg-accent`, …), never raw colors.

| Theme | Use | Canvas | Accent |
| --- | --- | --- | --- |
| Daylight (`light`) | The default when the device is set to light | White `#ffffff` | Ink blue `#1f4e9c` |
| Parchment (`dawn`) | Long reading | Paper `#f5efe3` | Ink `#24508f` |
| Evening (`evening`) | The default when the device is set to dark | `#0e1124` | Gold `#e8c46f` |
| Lab (`dark`) | The original 2.x look, kept for those who chose it | `#071116` | Teal `#27c6dd` |

Until a learner chooses, the theme follows the device ("Follow my device"). Nobody opening the app at night in dark mode gets a white screen. The welcome and What's new for 3.0 both offer "Choose your look" (follow my device, Daylight, Evening).

### Primary
- **Ink Blue** (`--accent`, #1f4e9c in Daylight): links, primary buttons, focus rings, selected states. **Ink Blue Deep** (#173b78) is the primary hover. `--accent-soft` (ink at 8%) tints selected items and text selection.

### Neutral
- **Canvas / Surface** (#ffffff): the page and its objects; white like a printed book.
- **Surface Raised** (#f6f6f3): hovered cards, menus, popovers. **Surface Sunken** (#f3f3f0): inputs, wells, empty states.
- **Line** (#e3e3df): hairlines and dividers. **Line Strong** (#94948f): control borders, at least 3:1 on white.
- **Text:** `fg` (#1c1c1c) for primary text, `muted` (#4b4b4b) for secondary text, `subtle` (#5e5e5e) for metadata. All are at least 4.5:1 on every surface.

### Sacred
- **Sacred** (#fbf6ec) with `sacred-fg` (#2a2217), `sacred-muted` (#5f5241) and small gold `sacred-accent` (#7f5a12): the warm surface is for Connect with Christ and other reflective moments only.

### Season (4.5)
- **Season** (`text-season`, #a65d0c in Daylight; a warm gold-orange in every theme, ≥ 4.5:1 on surface): the Christmas look, December 1 to January 6 by the learner's local date only (`src/lib/season.ts`). It colors one small filled star on Home's puzzle card and that card's border, nothing else: no snow, no gradients, no motion. Never for actions.

### Puzzle types (game look trial)
A deliberate extension of the One Accent Rule, for the four daily puzzles only. Each type has a muted tint (`--puzzle-who`, `--puzzle-word`, `--puzzle-detective`, `--puzzle-groups`; a container with `data-puzzle-type` exposes it as `text-puzzle` / `bg-puzzle-soft`). A tint is the type's identity, never an action, a selected state or a status: Play, Check and a picked tile stay ink, right letters stay ink, "wrong spot" stays amber. It appears in three places only: the type mark beside the type's name (its icon in the tint on the tint's soft fill: the one icon in a coloured square the system allows, since it is the type's badge and always sits next to its name), the base and outline of that puzzle's tiles, and Verse detective's phrases.

| Type | Icon | Daylight | Parchment | Evening | Lab | Lowest contrast |
| --- | --- | --- | --- | --- | --- | --- |
| Escape room (and Who am I?) | door-open | plum `#6a49c0` | `#64459f` | `#c3a8ff` | `#b9a4f6` | 5.14:1 |
| Mystery word | whole-word | teal `#086776` | `#1e626c` | `#7fd3e0` | periwinkle `#82aef5` | 5.29:1 |
| Verse detective | scan-search | rose `#ad3566` | `#a2385e` | `#f5a0c0` | `#f297b6` | 4.88:1 |
| Groups of three | grid-3x3 | moss `#4f6512` | `#4a5e12` | `#b5d27a` | `#b5d27a` | 5.35:1 |

Each tint is ≥ 4.5:1 on canvas, every surface and its own soft fill (14% over the surface) in every theme; the lowest per row is shown. A tile's base and outline use the tint at 75% over the surface, ≥ 3.4:1 against the page. No tint is the theme's accent hue: Lab's accent is teal, so its Missing word is periwinkle.

### Highlight
- **Marker Yellow** (`bg-highlight`, #ffe36e), always paired with a solid underline (`decoration-highlight-line`, #9a7400), so a choice never rests on color alone.

### Status
- **Green** (#0f6145), **Amber** (#7a5108), **Danger** (#9a2d24), each with a `-soft` tint: for status only, and always with words or an icon.

### Discovery Map node kinds
- Scripture, concept, question, attribute, vocabulary and investigation each have a `--node-*` colour (≥ 4.5:1), used at 15–25% for fills.

### Named Rules
**The One Accent Rule.** Ink blue means "you can tap this" or "this is current". Nothing decorative is ink blue, and a kicker is never the accent.

**The No Glow Rule.** No glow. No gradients, blurred blobs, page washes, or grids.

## Typography

**Display Font:** Literata (with ui-serif, Georgia): titles, scripture, questions, reflections.
**Body Font:** Source Sans 3 (with ui-sans-serif, system-ui): everything operated.

**Character:** There are two families. Literata is for anything read slowly; Source Sans 3 is for everything operated. There is no monospace, and no spaced capitals except the printed-scripture kind.

### Hierarchy
- **Title** (`text-title`, Literata 500, 28/34, 36/42 from lg): the page's one `<h1>`.
- **Heading** (`text-heading`, sans 650, 20/28, 24/32 from sm): section headings.
- **Kicker** (`kicker`, sans 600, 14/20, sentence case): the small line above a title. Usually `text-muted`; never the accent.
- **Scripture caps** (`scripture-caps`, Literata 500, 13/18, 0.16em, capitals): a scripture reference or a step count ("2 NEPHI 9:20–22").
- **Headnote** (`headnote`, Literata italic, 17/27, 18/29 from sm): a step's introduction, like a chapter summary.
- **Scripture** (`prose-scripture`, Literata, 18/31): scripture and long reflective reading.
- **Body** (sans, 15–17): 16 by default; 17 bold for a step's prompt.

### Named Rules
**The Printed Scripture Rule.** Scripture is set like the printed books: the reference in `scripture-caps`, a **bold verse number** at the start of each verse, and a learner's choices marked like a highlighter.

## Layout

- **Spacing:** 4, 8, 12, 16, 24, 32, 48 px. The phone gutter is 20 px.
- **Phones and tablets:** there is no top bar. Each page starts with its own title, and Home starts with the wordmark. The tab bar holds Home, Connect, Study, and Notebook (4.1); there is no More menu and no puzzle tab (today's puzzle is the top card on Home). Home, Connect, Study, and Notebook show a Settings icon (named "Settings") in their top right corner.
- **Study step:** `useFocusMode` hides the tab bar, and a slim sticky bar holds "‹ Overview" and the level ("Easy"). On phones, Check and the hint sit in a bar along the bottom edge.
- **Reading is the puzzle:** a step opens on its question. The activity's own passage sits open right under it, capped at about two fifths of the screen and, on phones and tablets, pinned below the study bar, so the answer controls stay in view; the introduction and the step's other sources are folded below the activity. A verse named in a hint or a wrong-answer note is a link that opens it, marked like a highlighter.
- **Large screens** (from 64rem): a plain sidebar with the wordmark and the Settings icon beside it, the four main places, then the ways to study (Puzzles, Guided studies, Case files, Scripture Explorer, Question Bank, Discovery Map, Character of Christ; 4.4).
- **The frame (4.9, large screens):** every page sits in one frame centred right of the sidebar (`PageContainer`: 72rem with its padding, so 67rem of content). Home, Study, Notebook, and the other browsing pages use the full frame; reading, game, form, and short-list pages (today's puzzle, Puzzles, a case file, a study's start, Settings) are a 48rem column centred in it (`narrow` / `ReadingContainer`), so every page shares one centre. Connect keeps its own narrower sacred column on the same centre; the Discovery Map alone is wider. The sidebar is a page-height column whose contents stay in view.
- **Home from xl (80rem):** today's puzzle and today's Connect moment side by side as two cards of about the same height, then Up next, Recommended (three across), and What's new, all on the frame's edges.
- **Settings:** a short list. Each row opens one page: Profile (the name Home greets you by), Study, Appearance, Backup and data, Privacy, Send feedback, About.

## Elevation & Depth

Things on the page are flat: hairlines, no shadow. Depth exists only for things that float over the page.

### Shadow Vocabulary
- **Soft** (`shadow-soft` = `--elevation-1`, Daylight `0 1px 2px rgb(28 28 28 / 0.06)`): sticky bars and a selected segment.
- **Lifted** (`shadow-lifted` = `--elevation-2`, Daylight `0 18px 44px -14px rgb(28 28 28 / 0.24), 0 2px 6px rgb(28 28 28 / 0.06)`): sheets and dialogs, over the theme's `--scrim`.

### Named Rules
**The Flat Page Rule.** Nothing on the page casts a shadow. Only sticky bars, a selected segment, sheets and dialogs do.

## Shapes

- **Radii:** 8 px for controls (`rounded-lg`), 12 px for objects (`rounded-xl`; `rounded-2xl` and `rounded-3xl` also resolve to 12 px, so nothing on the page is softer than a card), and fully round for pills.
- Borders are hairlines (`line`); control borders use `line-strong`.

## Components

### Buttons
- **Primary** (solid ink) for the one main action on a screen; hover goes to ink deep.
- **Secondary** (outlined, `line-strong`) for alternatives.
- **Link** (ink text) for quiet actions such as "Need a hint?", "Edit", or "Write in your journal".
- **Ghost** for neutral actions. **Danger** for deleting. `soft` is retired.
- **Size:** at least 44 px tall on touch screens. A slight press-in on `:active` (`motion-press`).

### Cards / Containers
- **Card:** only for one tappable object (an investigation, a study tool). Hairline border, 12 px radius, no shadow. The whole card is the link, with the title as its name.
- **List row:** the default for collections: a thumbnail or icon, a bold title, one line of detail, and a chevron. Rows are separated by hairlines.
- **Empty state:** a sunken panel with a quiet line icon, a serif title, and one action.

### Puzzle tiles (game look trial)
The puzzles' pressable objects (Who am I? answers, Groups of three tiles, the keyboard, Home's puzzle card) are **tiles** (`.tile` > `.tile-face` in globals.css): a face with a 2 px outline sitting on a base 4 px deep (keys 3 px), both drawn with borders and fills, never a shadow, so the Flat Page Rule holds. Pressing pushes the face down onto its base (70 ms; it settles back in 180 ms). A picked tile stays half pressed in, outlined in the accent; a spent answer lies flat on a sunken face with its base gone. Keys keep a neutral outline so the keyboard isn't 26 tinted boxes. Primary buttons on these screens (Play, and Next on today's result) carry a 4 px `accent-strong` bottom edge to match. Advent doors share the heavier bottom edge. Motion: in Full, a typed letter pops into its tile (130 ms) and a guess's marks flip over one by one (380 ms, 90 ms apart); Subtle fades the marks in; Off and reduced motion drop both, and the press is an instant state change.

### Case board (4.4)
The look of a case file, inside the rules above. The question is the page's `text-title`, with `scripture-caps` above it ("CASE FILE · 4 PASSAGES · ABOUT 15 MIN"). The evidence sits on a **board**: a `surface-sunken` well (12 px radius, no border, no shadow) with each passage pinned on it as one tappable **slip**, a white card with a hairline border: its number and reference in `scripture-caps`, its short title in Literata, and its status in words with an icon (Start here, Marked, Skipped, Answer shown). The next slip to open has an ink border, since it's what you can tap next; locked slips (Put it together, Your conclusion) have a dashed `line-strong` border on the bare well. No colour codes the verdicts; the board shows what's marked, never a score. The Study tab's four modes are cards too (each one tappable object); the case-file list reuses the board.

### Navigation
- **PageHeader:** the page's `text-title` `<h1>`, an optional kicker above it, and a short description.
- **Tabs:** underlined. Use them for two or three views of one place, such as Notebook › Discoveries / Journal.
- **Segmented control:** two to four mutually exclusive choices, such as List / Map.

### Chips
- Use a pill only for a choice the learner toggles, such as the journal's kinds.

### Art (signature)
Paintings are listed in `src/content/art.json`, with files in `public/art/` and the `ArtImage` / `PageCover` components in `src/components/ui/art-image.tsx`.
- **Public domain only.** Artists who died long ago (Bloch, Hofmann, Rembrandt, …), from Wikimedia Commons, with the credit copied from the file page. Never use Church-owned or other copyrighted art, stock photos, or AI images.
- **No crucifixion scenes and no cross as the focus,** no nudity, and nothing too dark to read on a phone.
- **Each painting has alt text** that says what it shows. A thumbnail next to its own title is `decorative`.
- **Credit a cover like a museum label,** underneath it: title, artist, year. Every painting is also listed in Settings › About.
- **Two WebP sizes,** 600 and 1200 px wide, with a recorded focal point for 16:9 and 4:3 crops.

### Accessibility
- WCAG 2.2 AA in every theme. Control borders are at least 3:1 against the page.
- Touch targets are at least 44 px. Focus is always visible (2 px accent outline).
- Color is never the only signal. Reduced motion is respected (Motion: follow device, full, subtle, off), and motion is never needed to understand anything.
- Screen readers get alt text, region names, and sentence-case labels (no capitals that are read letter by letter).

## Do's and Don'ts

### Do:
- **Do** use the Tailwind token names (`bg-canvas`, `text-fg`, `border-line`, `bg-accent`, …), never raw colors.
- **Do** separate things with hairlines and space; use a card only for one tappable object.
- **Do** set scripture like the printed books: `scripture-caps` reference, bold verse numbers, highlighter marks with an underline.
- **Do** keep the first screen of every page showing its main action without scrolling.
- **Do** credit every painting like a museum label and list it in Settings › About.

### Don't:
- **Don't** use a card for anything that isn't one tappable thing. Sections, explanations, notices, and groups of controls use headings and hairlines instead. Never put a card inside a card.
- **Don't** use an icon as decoration next to a heading, inside a colored square, or when the word is already clear. Icons belong in navigation, on controls whose meaning they sharpen, and on status, where they back up the words. Never use sparkles, flasks, or ↗ on links that stay inside the app.
- **Don't** use a badge or pill for metadata that can simply be written ("About 10 min · 3 steps"), or for a source's kind (it's a quiet line of text).
- **Don't** add glow, gradients, blurred blobs, page washes, or grids.
- **Don't** use the Church logo, Ensign typefaces, Christus or temple marks, or anything that would let Gospel Labs pass for an official app.
- **Don't** recolor the mark's leaves separately, add a glow to it, or put it in a circle.
