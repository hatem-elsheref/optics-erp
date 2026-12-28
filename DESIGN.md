---
name: Optics ERP (working title نظّارة)
description: An Arabic-first optical-shop ERP on a calm dark ground where one accent (teal by default) marks only what is live.
colors:
  primary: "#2dd4bf"
  primary-foreground: "#04201d"
  background: "#0c111d"
  card: "#161b26"
  muted: "#1f242f"
  border: "#2a303c"
  input: "#333a47"
  foreground: "#f5f5f6"
  muted-foreground: "#94969c"
  success: "#47cd89"
  warning: "#fdb022"
  destructive: "#f97066"
  destructive-foreground: "#2b0a0a"
  primary-light: "#0f766e"
  primary-foreground-light: "#ffffff"
  ring-light: "#0d9488"
  background-light: "#f5f6f8"
  card-light: "#ffffff"
  muted-light: "#f2f4f7"
  accent-light: "#eef0f4"
  border-light: "#e4e7ec"
  input-light: "#d0d5dd"
  foreground-light: "#101828"
  muted-foreground-light: "#5d6679"
  success-light: "#067647"
  warning-light: "#b54708"
  destructive-light: "#c01048"
typography:
  headline:
    fontFamily: "Tajawal, ui-sans-serif, system-ui, 'Segoe UI', Tahoma, sans-serif"
    fontSize: "1.75rem"
    fontWeight: 800
    lineHeight: "2.25rem"
    letterSpacing: "-0.025em"
  title:
    fontFamily: "Tajawal, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 700
    lineHeight: "1.625rem"
  body:
    fontFamily: "Tajawal, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.6
    fontFeature: "tnum"
  ui:
    fontFamily: "Tajawal, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 400
    lineHeight: "1.25rem"
    fontFeature: "tnum"
  label:
    fontFamily: "Tajawal, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 500
    lineHeight: "1.25rem"
  caption:
    fontFamily: "Tajawal, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 400
    lineHeight: "1.125rem"
rounded:
  sm: "6px"
  md: "8px"
  lg: "10px"
  xl: "12px"
  2xl: "14px"
  full: "999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "20px"
  2xl: "24px"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.primary-foreground}"
    typography: "{typography.label}"
    rounded: "{rounded.lg}"
    padding: "0 16px"
    height: "36px"
  button-outline:
    backgroundColor: "{colors.card}"
    textColor: "{colors.foreground}"
    rounded: "{rounded.lg}"
    padding: "0 16px"
    height: "36px"
  button-ghost:
    textColor: "{colors.muted-foreground}"
    rounded: "{rounded.lg}"
    height: "36px"
  button-destructive:
    backgroundColor: "{colors.destructive}"
    textColor: "{colors.destructive-foreground}"
    rounded: "{rounded.lg}"
    height: "36px"
  input:
    backgroundColor: "{colors.card}"
    textColor: "{colors.foreground}"
    typography: "{typography.ui}"
    rounded: "{rounded.lg}"
    padding: "0 12px"
    height: "42px"
  badge-neutral:
    backgroundColor: "{colors.muted}"
    textColor: "{colors.muted-foreground}"
    rounded: "{rounded.full}"
    padding: "0 10px"
    height: "24px"
  table-header:
    backgroundColor: "{colors.muted}"
    textColor: "{colors.muted-foreground}"
    typography: "{typography.caption}"
    height: "44px"
  table-cell:
    backgroundColor: "{colors.card}"
    padding: "8px 16px"
    height: "48px"
  card:
    backgroundColor: "{colors.card}"
    rounded: "{rounded.2xl}"
    padding: "20px"
  nav-link:
    textColor: "{colors.muted-foreground}"
    typography: "{typography.label}"
    rounded: "{rounded.lg}"
    padding: "0 12px"
    height: "42px"
---

# Design System: Optics ERP

## Overview

**Creative North Star: "The One Lit Thing"**

A working ERP for a shop counter and for an owner's phone. The screen is one calm, dark, near-navy ground with flat hairline-bordered surfaces on it, and teal lights only what is live: where you are, the branch you act in, the thing you can do next, the filter you have set. Dark is the default; light is the same system with deeper accents, swapped by one `.light` class on `<html>`.

Density is product density, not dashboard decoration: 13px UI text, 48px table rows, 36px controls, a fixed type scale with no fluid sizing. Arabic and right-to-left are the default and English mirrors it from the same markup. The system comes from the owner's Borshama product, refined; it rejects the grey-card-grid admin template and the pastel SaaS default.

**Key Characteristics:**

- Flat tonal layers (ground, card, muted) separated by 1px hairlines; shadows only on things that float.
- One accent (teal) and three status colours, each with a fixed meaning.
- Tajawal 400 to 800 for both scripts (Cairo as a per-device choice); tabular numerals everywhere.
- One recognisable screen recipe: header, toolbar, table, side sheet.
- Short state-only motion (90 to 260ms) that respects reduced motion.

## Colors

Cool near-navy neutrals shared with the owner's product family, one teal, and three status hues. Dark values are the unsuffixed tokens; the `-light` tokens are the same roles for the light theme. In code always use the role (`bg-card`, `text-muted-foreground`), never a theme's hex.

### Primary

- **Live Teal** (`primary`, `primary-light`): primary button, current navigation item, the active branch, focus ring, checked checkbox and switch, set filters, usage meters, inline "go fix it" links, and the signed-in person's own avatar. As a tint it runs at 6 to 15 percent behind teal text or icons.

### Neutral

- **Night Ground** (`background`): the page.
- **Surface** (`card`): cards, tables, header, sidebar, inputs, popovers, sheets, dialogs, bottom bar.
- **Recess** (`muted`): table header, hover fill, neutral badges and icon tiles, skeletons, segmented track.
- **Hairline** (`border`) and **Control Edge** (`input`): all dividers; the slightly stronger one outlines form controls.
- **Ink** (`foreground`) and **Quiet Ink** (`muted-foreground`): content, and everything secondary to it.

### Status

- **Settled Green** (`success`): active records and the "nothing needs attention" mark.
- **Amber** (`warning`): something a person should look at.
- **Coral** (`destructive`): destructive actions, field errors, failed loads.

### Themes and appearance (per device)

Settings > Appearance lets each browser pick a **mode** (dark, the default; light; system, which follows the OS live), a **theme colour** and a **font**, plus sidebar style and width, **density** and **text size**. One store, `lib/appearance.ts`, keeps them in localStorage (`optics.appearance`) and applies them to `<html>` (class `light`, `data-density`, `data-font`, `--text-scale`, an accent `<style id="accent-css">`); `index.html` repeats this before the first paint.

- **Theme colours** are curated pairs, bright for dark and deep for light: Teal (house default, `#2dd4bf` / `#0f766e`), Ocean blue, Indigo, Violet, Emerald, Fuchsia, Rose, Graphite (Amber was dropped on 2026-12-28: it sat on the warning colour; every preset stays 30° of hue away from warning, tested); or any colour, which `lib/accent.ts` (ported from Borshama) moves toward white or black until it reads at 4.5:1 on every surface of each theme. Each theme sets `--primary`, `--primary-foreground`, `--ring` and `--brand-deep` (the deep colour that carries white text: brand sidebar, sign-in panel). Neutrals and status colours never change. Tests check every preset in both modes.
- The Live-Only Rule holds for every theme: the accent replaces teal, it does not add a second one. Amber as a theme sits close to the warning colour; warnings still always travel with words.
- **Sidebar looks** (`.side[data-look]`): default (card surface), tint (a 4 to 9 percent wash of the accent), brand (solid deep accent, white text), dark (always dark, even in light mode). Each defines the same `--side-*` values, the branch card included.
- **Density**: comfortable (48px rows, 44px heads, 42px fields, 42px nav) or compact (40, 36, 40, 36), through `--row-h`, `--head-h`, `--control-h`, `--nav-h`.
- **Text size**: 90, 100, 110 or 125 percent through `--text-scale` on the root font size; everything in rem follows.

### Named Rules

**The Live-Only Rule.** Teal is never decoration. If an element is not current, selected, actionable as the primary path, set, or yours, it is neutral. Other people's avatars, resting KPI icons and row text stay neutral.

**The Amber Rule.** Warning colour appears only for a real condition with a stated cause: failed sign-ins (the event wherever listed, the KPI from 3 in 24 hours), a plan limit at 90 percent or full, a trial ending or ended, a suspended shop. It always travels with words (a badge, a sentence), never colour alone.

**The Tint Rule.** Status chips and icon tiles are the hue as text or icon on a 12 percent tint of itself, not solid fills. Solid coral is for the confirm button of a destructive dialog.

## Typography

**Display, body and label font:** Tajawal (self-hosted Arabic and Latin, 400/500/700/800; owner decision 2026-12-28), falling back to the system sans stack. Cairo stays installed as the alternative in Settings > Appearance (`data-font="cairo"` on `<html>`, set by the appearance store and the no-flash script). Tajawal has no 600: never use `font-semibold`; labels take 500 (`font-medium`), buttons and titles 700.

**Size:** Tajawal draws about a step smaller than Cairo, so the root size is multiplied by `--font-scale` (1.0625 for Tajawal, 1 for Cairo; `FONT_SCALE` in the appearance store) on top of the text-size setting. Every size is in rem, so tables and navigation follow.

**Character:** one family for both scripts, so Arabic and English screens weigh the same. Hierarchy comes from weight as much as size.

### Hierarchy

- **Headline** (800, 28px, tight tracking; 24px below `sm`): the page title, one per screen. KPI figures use the same treatment.
- **Title** (700, 17px): section, card, sheet and dialog titles.
- **Body** (400, 15px/1.6): the document default.
- **UI** (400, 13px): table cells, inputs, menus, descriptions. Most of the interface.
- **Label** (500, 13px): field labels, navigation, names in lists. Buttons are 700.
- **Caption** (400 or 500, 12px): table heads, hints, second lines, badges. 11px is reserved for bottom-bar labels and key caps.

### Named Rules

**The Aligned Figures Rule.** Numerals are tabular everywhere (set on `body` and on form controls), with Latin digits in Arabic too. Numeric columns are end-aligned (`numeric` on the cell and head).

**The Cairo Time Rule.** Dates and times are shown in Africa/Cairo, in words or relative ("قبل ساعتين"), through the helpers in `lib/time.ts`.

**The Left-To-Right Island Rule.** Phones, usernames, codes and key caps carry `dir="ltr"`; names and other user text that may be either script go in `<bdi>`. Branch codes and permission keys are set in the monospace stack at 12px.

## Layout

**Shell.** From `lg` up: a sticky 256px sidebar on the inline-start edge (width set in Settings: normal 256px, a 72px icon rail with tooltips, or a rail that opens over the page on hover without moving it; the fold button switches normal and rail) with a 64px brand row, 42px icon links and the branch card pinned at the foot. A sticky 64px header carries breadcrumb (shop, then screen), a centred Ctrl/⌘+K search trigger (max 448px), then alerts, theme, language and the user menu. Below `lg`: no sidebar; a fixed bottom bar (main screens plus "more") and the active branch as a teal line under the header title.

**Page.** Content is centred at a 1440px maximum with 16px, 24px (`sm`) or 32px (`lg`) side padding and 24 to 28px above, plus clearance for the bottom bar. A screen is one column with 20px between blocks (24px on the dashboard).

**List screen, in order.** `PageHeader` (title, one-line description, actions at the end with the primary last), `Toolbar` (search, filters, "clear filters"; export at the end), table, the shown count with "load more". Forms open in a side sheet over the list.

**Dashboard.** Four KPI tiles (2 across, 4 from `xl`), then latest activity at two thirds beside "needs attention" at one third; on phones "needs attention" comes first.

**Tables on small screens** hide secondary columns progressively (`max-sm`, `max-md`, `max-lg`) and may fold one into a second line of another cell. They do not turn into card stacks.

**Forms** are a single column: label above control, then hint, then error; 16px inside a titled section, 24px between sections.

### Named Rules

**The Logical Sides Rule.** Use only logical classes: `ms/me`, `ps/pe`, `start/end`, `border-s/border-e`, `text-start/text-end`. No `left`/`right` utilities. Directional icons flip with `rtl:`/`ltr:rotate-180` or are chosen by direction; anything that slides takes its offset from the direction.

**The Branch In Sight Rule.** The active branch is visible on every screen (sidebar card, or header line on small screens), and switching happens there or in the palette.

## Elevation & Depth

Tonal layering with hairlines: ground, then card, then muted. Surfaces at rest do not lift. Cards and tables are flat; hover changes fill or border, not height. Shadows mark things that float above the page, and overlays dim it with a 60 percent black scrim (40 percent ink in light). No blur or glass.

### Shadow Vocabulary

- **Pop** (`--shadow-pop`): menus, selects, popovers, tooltips, toasts, and the hover rail while open.
- **Dialog** (`--shadow-dialog`): dialogs, sheets, command palette.
- A faint `shadow-xs` under outline buttons and form controls gives them an edge; it is not a level.

### Named Rules

**The Flat-Until-Floating Rule.** If it does not overlap other content, it has a hairline and no drop shadow. (The sign-in form is no longer a card: it sits on the ground beside the brand panel.)

## Shapes

Gently rounded and consistent by nesting: 6 to 8px for chips, tooltips and small inner controls; 10px for buttons, inputs, nav links; 12px for tables, menus, popovers, the branch card and icon tiles; 14px for cards, tiles, dialogs, empty states and the palette. Badges and avatars are fully round; the phone bottom sheet has larger top corners (24px). Borders are 1px; a dashed border means "nothing here yet". Icons are lucide, outline, 16px by default (18 to 22px in navigation) at a 1.75 to 2 stroke.

## Components

Quiet at rest, unmistakable when touched by the keyboard. Focus is quiet but always visible: buttons, links and other controls get a 1px accent line (at least 3:1) with a soft 18 percent accent glow, set once, unlayered, in `index.css`; text fields only turn their border to the accent with a faint 2px glow. No thick outlines or offsets. Build from `components/ui`, `components/data` and `components/layout`; do not restyle their equivalents inside a feature.

### Buttons

- **Shape:** 10px radius; heights 32 (`sm`), 36 (default), 40px (`lg`); icon buttons square.
- **Variants:** primary (teal, one per view), outline (the standard secondary: Cancel, Export, Retry), secondary (muted fill), ghost, destructive, destructive-ghost, link.
- **States:** hover softens the fill, press nudges down 1px, `loading` shows a spinner. A busy button stays focusable (`aria-disabled` plus a guard) rather than `disabled`.

### Badges

24px pills, 12px semibold; tones neutral, primary, success, warning, danger, outline, with an optional dot. Record status is success dot "active" or neutral dot "inactive"; a role is an outline badge.

### Cards and tiles

Card surface, hairline, 14px radius, 16 to 20px padding. A KPI tile is label, icon tile, large figure (with "/ max" and a 6px meter when there is a limit) and a context line; a tile that links to its screen shows it with a hover border. Panels with lists use a titled header and hairline-divided rows.

### Inputs and fields

42px (40px compact; 36px in toolbars), a soft `--field` fill a little recessed from the card, control-edge border, an optional leading icon (`icon` on `Input` / `PasswordInput`), and always a translated placeholder showing an example (a test enforces it); focus turns the border to the accent with a faint glow and the fill to the card; invalid turns coral. A leading icon always sits on the page's start side, even in a left-to-right field (phone, username) inside an Arabic page: the value and placeholder run left to right, the icon and its padding follow the page. Always wrap in `Field` for label, required mark, hint, error and ARIA wiring. On touch phones input text is 16px.

### Data table

- A card with a hairline and 12px radius; a sticky muted header (44px, caption semibold) and 48px rows with hairlines and a muted hover. A selected row has a faint teal fill.
- People lead with an avatar and two lines (name, handle). Missing values are an em dash in quiet ink, except clinical (optical) values: those are an empty cell with a screen-reader-only "empty" (`EmptyValue`), since a dash reads as a minus, above all on black-and-white paper.
- Sortable columns use `SortableHead` (arrow plus `aria-sort`).
- Row actions sit behind one ⋮ menu (`RowActions`) in the last column; destructive items are coral, set apart by a separator, and confirmed in a dialog. An editable row is focusable and Enter edits it.
- While new results load, the old rows stay at 60 percent opacity.
- **Two styles, switched in Settings › Appearance › "شكل الجداول / Table style"** (per device, in the appearance store, reset by "restore defaults"; `data-table="classic|floating"` and `data-zebra` on `<html>`, variants `floating:` / `zebra:` in `index.css`, class strings in `components/data/tableLook.ts`). Every `DataTable` follows it; no screen forks it.
  - **Lines / خطوط (classic, default):** the card above. Optional **zebra stripes** (every other row on a muted tint; hover goes one step deeper). Zebra is for this style only: the switch is disabled under floating rows and `data-zebra` is never set there.
  - **Separate rows / صفوف منفصلة (floating):** no outer card; the header is a light label row on the page colour; each row is its own surface (card colour, hairline, 12px radius, 6px apart). Hover lifts the row 1px with a soft drop shadow and an accent-soft border; the selected row takes a 1px accent edge. The row's actions fade in on hover or focus where there is a mouse (and while their menu is open), always visible on touch. The pager becomes a detached bar under the rows. The one place a resting list row may carry a shadow is this hover lift.
  - Row height follows density in both. **Sticky header** is a separate switch, on by default.
  - Phones: both keep the card list; classic is one divided card, floating a card per row with gaps.

### Toolbar

`SearchInput` (leading icon, 300ms pause, × and Escape clear, full width on phones), then `FilterSelect` ("Label: value"), `Segmented` for two or three states, `DateRangeFilter` for periods. A set filter is tinted teal. "Clear filters" appears only when something is set. Export sends the list's current filters. Search, filters and sort live in the URL (`useListParams`) and replace the history entry.

### Side sheet, dialog, detail

- **Create and edit:** `FormSheet` from the inline-end edge (512px, or 608px wide): header, scrolling body of `FormSection`s, sticky footer with Cancel then Save. It cannot close mid-save and returns focus to its opener.
- **Record details beside a list:** the same kind of end sheet, read only.
- **Confirmations:** a centred dialog with Cancel first (focused), then the action.
- **A record with its own page:** back link, header card, underlined tabs with the tab in the URL.

### Empty, no-results, error, loading

- **Nothing yet** (`ListEmpty`, not filtered): dashed frame, the screen's icon, one line, a hint and the primary action.
- **No results** (filtered): search-off icon and "clear filters". Never offer "add" as the answer to a failed search.
- **Failed:** the same frame in coral tone with Retry (`ListStatus`).
- **Loading:** skeletons shaped like what is coming (`TableSkeleton` with the real column count, `CardSkeleton`, `RowsSkeleton`), sweeping in the reading direction. The traced-lens `Loader` is for route and app loading.

### Settings screen

`/settings/:section`: `PageHeader` with "restore defaults", a section list (sticky, 240px) beside the open section; on a phone the sections are a stacked list of rows (icon tile, name, one line, chevron) and a section opens on its own with a back link. Choices are `ChoiceCards`: a radio group of cards, each with a small picture drawn with the real tokens and the real `.side` look (`MiniApp`), a name, a hint and a check; the chosen card has an accent border. Everything applies at once; no Save.

### Sign-in and the auth pages

One frame (`AuthLayout`) for sign-in, forgot password and choosing a password. Split from `lg`: the content on the start side (language and theme in the top corner, the shop address as a quiet pill) and, on the end side, the brand panel: one tonal surface in `--brand-deep` with a single soft light, the white mark and name, a kicker, a statement, and three capability lines between hairlines. Nothing drawn on it, no figures or quotes. Phone: the panel becomes a coloured band with the mark, name and the toggles, and the content rises over it with rounded top corners. Content column 24rem; one h1 (`text-2xl`/`3xl`, 800) with one muted line under it; a 48px tinted icon tile above the heading on secondary pages (key for forgot, shield for choosing, success check for "sent"); 44px full-width primary button.

- **Sign-in:** icon fields with placeholders, Caps Lock warning and show/hide on the password, remember-me switch with "Forgot password?" on the same row (end side), "no account? your manager adds you" under a hairline. Wrong credentials go under the login field. Anything that is not one field's fault goes in a notice above the form (`AuthAlert`: rounded-xl, tinted border and fill, icon, announced): a switched-off account (coral, with what to do), too many attempts (warning, the wait counted down as `0:45`, the button held until it ends). A refusal shakes the form ~6px for 350ms; reduced motion: no shake. Enter submits; the first field has the focus.
- **Forgot password:** there is no e-mail or SMS, the shop's managers set a temporary password; the page says so in a muted note. After sending: the same words for every account (never reveals which exist), the login as typed in a small pill, "what happens next" as three numbered steps, then back to sign-in (primary), resend (outline, counted down a minute), use another account (text link).
- **Choosing a password (forced):** outside the shell, nothing else reachable; sign out sits beside the toggles. Temporary password, new (with a four-segment strength meter: coral, warning, accent, success), confirm, then the live rules in a hairline box (two columns from `sm`, a tick in a success dot when met, a muted dot when not, "met / not met" for screen readers).
- **Managers:** the Staff screen has tabs Staff | Password requests with a warning count; requests are a table (cards on a phone) with Set temporary password (outline) and a quiet dismiss ×. The password dialog generates a strong temporary password (no look-alike characters, `Abcd-Efgh-Jkmn`) shown in mono with a copy button. People waiting carry a warning key badge in the staff list and a warning banner on their page.

### Navigation and command palette

Nav links are 42px (36px compact), quiet ink, muted hover; the current one is teal on a 12 percent teal tint. In the bottom bar the current item is teal icon and label. Ctrl/⌘+K lists screens, branches, theme, language and sign-out; a new screen registers in `components/layout/screens.ts` so sidebar, bottom bar and palette pick it up.

### The branch card (signature)

Teal hairline and 6 percent teal fill, a store icon on a teal tile, the branch name and a caption. With several branches it is the switcher; with one it is a plain card.

## Do's and Don'ts

### Do:

- **Do** open every screen with `PageHeader`: one h1, one line of description, at most one primary button.
- **Do** keep list search, filters and sort in the URL through `useListParams`.
- **Do** create and edit in a `FormSheet` so the list stays in view.
- **Do** write both "nothing yet" and "no results" for every list, and a skeleton that matches its layout.
- **Do** check every new screen in Arabic and English, dark and light, desktop and phone.
- **Do** show only figures the system actually holds, each with its context line.

### Don't:

- **Don't** use teal for decoration, resting icons or headings.
- **Don't** use amber without a real condition and words that name it.
- **Don't** use `left`/`right` utilities or hard-code a theme's hex in a component.
- **Don't** put drop shadows on resting cards or tables, or use hard offset shadows.
- **Don't** invent KPIs, unread counts or sample data.
- **Don't** add fluid type sizes, a second accent hue at once, or a typeface other than Tajawal (or the Cairo choice) for interface text.
- **Don't** use `font-semibold` (Tajawal has no 600) or a thick focus outline.
- **Don't** ship a text field without a translated placeholder.

## Lists, controls and motion (added 2026-12-28)

- **List toolbars:** search, then filters, then **Clear filters** — always shown, always the last item of the filter group, disabled when no filter or search is active (sort is not a filter). Export, column visibility and the primary action sit apart at the far end. On phones the filters fold into a Filters sheet with the active count; Clear stays last inside it. (Owner rule.)
- **Pagination:** lists page by number. The pager is the table card's own footer (same surface, hairline top border), never a bar floating under it (except under the floating-rows table style, where it is a detached bar of its own): on one side "عرض 1–15 من 240" (tabular, the total in bold) and a quiet "صفوف: 15 ▾" menu (10/15/25/50/100, current one checked); on the other one compact group — prev, numbers (1 and the last always; current page in accent-soft with accent text, not a solid block), next. A gap "…" opens a small "go to page" box. No first/last buttons. One page → only the words and the rows menu. Phone: prev, "3 / 16", next. While the next page loads the rows stay, dimmed, under a thin bar on the card's top edge. Page in the URL; no load-more.
- **Phones:** staff and activity lists become cards; tables never scroll the page sideways.
- **Motion:** `motion/react`, 150–250 ms ease-out, small distances, no springs; reduced motion respected.
- **Selects:** Headless UI listbox/combobox with type-to-filter, groups, hint line and picture slot; multi-select shows chips.
- **Inputs:** every text field has a translated placeholder; leading icon on the inline-start side; focus is a border-colour shift with at most a faint glow — no thick outline.
- **Avatars:** initials on a soft per-person colour (`--avatar-1..6`); the accent is reserved for the signed-in person.

## Home layouts (added 2026-12-28)

The owner asked for a Home that is not a dashboard template, and to choose it himself. Settings > Appearance >
**Home layout** (`homeLayout` in the appearance store, per device, reset by "restore defaults") offers five, each a
`ChoiceCard` with a `HomeLayoutThumb` drawn in the real tokens; the same five sit behind a small layout button on every
layout's header (a popover, chosen in place). All five read one request, `GET /api/dashboard`
(`.superpowers/home-layouts-contract.md`), and **every number is one the server sent**: a block missing for the viewer
makes no tile, no sentence, no zero.

- **Brief** (default for new devices): an editorial column, max 44rem. Kicker ("موجز اليوم", a hairline, the Cairo date
  and time), a **Display** headline (`text-4xl`, 800, 36px — Home's written headlines only) built from the part of the
  day, calm or "worth a look" (any warning item), and how many things wait; a muted lead (events since the first one,
  failed attempts in warning, or "mostly sign-ins" only when true); numbered sections "01 ما يحتاجك" (one sentence per
  item, a dot by tone, the fix as an underlined accent link at the sentence's end) and "02 ما حدث" (one paragraph). A
  288px rail: first steps as a checklist, the plan, a footnote saying the brief is written from what the system records.
- **Timeline**: meta line, the day in one headline sentence (greeting, then clauses joined "، … و…"; figures that
  matter in the accent, warnings in amber), attention chips, then the day card: an axis in the reading direction from
  the hour of the first event to the next hour after now, hour lines dashed, the rest of the hour hatched, a 2px accent
  "now" line with its time, and three lanes — sign-ins (accent dots; other auth events hollow), failed attempts
  (amber), admin (quiet ink, labelled with time and name while there are ≤ 6). Back-to-back failed attempts on one
  account (≤ 10 minutes apart) are one amber pill, and the longest gets a callout (count, account, from–to, review
  link). Below md the axis stands up: hours newest first, repeats folded (×n), five lines an hour. Latest events and the
  plan close the page. Without audit.view: a calm note in place of the card; chips and plan stay.
- **Launcher**: "ماذا تريد أن تفعل؟" centred over an always-open command panel (cmdk): "يحتاجك الآن" (warning tiles with
  their count), actions with single keys (N, B, R, L; they act when no field has the focus, never right after `g`), and
  "قريبًا" modules as dashed chips with no numbers. Typing filters like Ctrl+K and adds every screen; Enter runs, Esc
  clears. The input takes the focus on desktop only. A live ticker of today's events runs along the foot.
- **Branches**: "فروعك" with the plan inline (branches as countable segments). Each branch is a storefront card: an
  accent **awning** (`.awning`, a scalloped two-tone mask, the page's only ornament; muted for a switched-off branch),
  name and code, first sign-in of the day, "your branch" badge; staff present today (success dot on the avatar, first
  sign-in time / failed attempts in amber / "not yet"), the day by hour as bars (current hour lit, failed on top in
  amber), the latest event, branch attention, and footer links. One branch sits beside a 19rem column of empty plan
  places (dashed, hatched, "add a branch") and the unassigned strip; several form a 2-up grid with the places below.
  Without users.manage it explains itself in one calm line and shows the brief instead.
- **Classic**: the previous dashboard, unchanged.

Rules: sentences come from i18n templates with Arabic plural forms (zero, one, two, few, many, other) and English
equivalents, marked `<b>` (a name or figure), `<w>` (warning) and `<a>` (the figure that matters); user text is stripped
of `<>` before it enters a template. Each layout has a skeleton of its own shape, keeps the layout button while loading,
and shares one failure state (greeting, button, retry). Motion is the house `appear` and `rowEnter`, nothing more.

## Optical inputs and the exam card (added 2026-12-28)

- **Optical inputs** (`OpticalInput`): a text field, `dir="ltr"`, centred tabular figures, a translated example as
  placeholder. The keyboard comes first: type `-2.25` (written to the field's places on leaving it: `-2.5` → `-2.50`,
  `2` → `+2.00`, `pl` → `0.00`), ↑/↓ step, + / − step once a value is there and nothing is selected (so a sign can still
  be typed first). Steps: SPH/CYL/ADD/prism 0.25, AXIS 1, PD and height 0.5, BC 0.05, DIA 0.1; a step stays inside the
  range (an empty PD starts at 20.0). Two small chevrons on the field's end step with the pointer; they are not in the
  Tab order, which runs along the OD row then the OS row.
- **Grid**: from `md` a header row of value names and one row per eye (OD then OS); below `md` each eye is a bordered
  block of labelled fields, OD first. Glasses and contact lenses are tabs; the PD is one for both eyes or one per eye
  (a column then). Purposes are chips that press on (accent tint) and off.
- **Change while typing** (`DeltaHint`, under each value): "was −2.00" in quiet ink and the change from it, accent when
  it moved, warning with the words "Big change" when SPH moved by 1.00 or more (the Amber Rule). A line above the grid
  says what it is measured against (the latest prescription, or the original being corrected). Values are shown with a
  real minus (U+2212), a plus on positive powers, and `PL` for plano.
- **Timeline and compare**: a card per prescription (date as title, number in mono, source badge, "corrected" neutral
  badge with a link to its correction, transpose for display only); choosing two shows a floating bar (the one shadow)
  with Compare, which opens an end sheet: values side by side, older to newer, the changed rows on a faint accent tint.
- **Exam card** (`/prescriptions/:id/print`): no app chrome; on screen a sheet of paper (148 × 210 mm, `.paper` keeps
  it white with dark ink in every theme) under a bar with Back and Print that is never printed. Printed on A5 with a
  10 mm margin: shop and branch, title, number and date; customer, code, age, examiner or doctor and clinic; a black
  on white QR of the customer code (drawn locally); the OD/OS table; PD, purpose, next exam, notes; a one-line footer.
  It prints in the UI language; the browser saves it as PDF.
