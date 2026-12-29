# Borshama — UI/UX redesign brief (paste into a Borshama session)

> Written 2026-12-29 from what was built and verified in optics-erp. The reference implementation is real code you can
> read: `/Users/hatem/Private/Carrier/kivo/optics-erp/frontend/src` and its design system
> `/Users/hatem/Private/Carrier/kivo/optics-erp/DESIGN.md`. Copy patterns and behaviour from there; adapt names and
> colours to Borshama (a pharmacy POS), never copy optics-specific screens.

---

## 0. Your role and the goal

You are a senior product designer and senior React engineer redesigning the Borshama frontend (React 19 + Vite +
Tailwind 4, Arabic RTL first, English complete). The owner wants the whole app to feel like a premium modern SaaS:
calm, light, consistent, fast, a pleasure to use all day at a pharmacy counter and on the owner's phone. Not a
template, not heavy, not rough.

Work rules:
- Read `~/.claude/rules/engineering/*.md` (owner standards: mindset, quality gate, UI rules, lessons) and Borshama's
  CLAUDE.md first. Use the `impeccable` skill for the design work and `superpowers:brainstorming` → `writing-plans` →
  `subagent-driven-development` for the build.
- Redesign the look and the interaction, never the business rules or the API. Behaviour that works stays working;
  every existing test keeps passing (update a test only when a label or structure changed on purpose, never to hide a
  regression).
- Before writing code, study the optics-erp files named below, then write `DESIGN.md` for Borshama (tokens, type,
  components, do/don't) and get the owner's approval of the direction with 2–3 screenshots/mocks.
- Every screen is checked by you in the browser: desktop and 375px, dark and light, Arabic and English, real data,
  empty data and an error. Fix what you see before reporting.

## 1. Libraries (newest stable that runs on the project's Node) and what each is for

| Need | Library | Notes from optics-erp |
|---|---|---|
| Primitives (dialog, popover, menu, tooltip, tabs, switch, checkbox) | `radix-ui` through shadcn-style files in `components/ui` | one file per primitive, restyled once |
| Select / combobox / multi-select | `@headlessui/react` (Listbox, Combobox) | type-to-filter, groups, a hint line per option, picture slot, chips for multi (`components/ui/select.tsx`, `combobox.tsx`, `multi-combobox.tsx`) |
| Dates | `react-day-picker` 9 + `date-fns` 4 (`arEG` / `enGB` locales) | `calendar.tsx`, `date-picker.tsx`, `date-range-picker.tsx`, `date-time-picker.tsx`, `time-picker.tsx` |
| Command palette | `cmdk` | Ctrl/⌘+K (`components/ui/command.tsx`, `layout/CommandPalette`) |
| Tables | `@tanstack/react-table` | `components/data/*` |
| Server state | `@tanstack/react-query` | keys from a factory starting with tenant/branch |
| Forms | `react-hook-form` + `zod` + `@hookform/resolvers` | one `Field` component + `applyServerErrors` |
| Motion | `motion` (`motion/react`) | 150–250 ms ease-out, no springs, reduced motion respected |
| Toasts | `sonner` | success, error, and **Undo** for reversible actions |
| Icons | `lucide-react` | one stroke width everywhere |
| Fonts | `@fontsource/tajawal` (default) and `@fontsource/cairo` (option) | Tajawal has no 600: labels 500, titles/buttons 700 |
| Class helpers | `class-variance-authority`, `clsx`, `tailwind-merge`, `tw-animate-css` | variants in one place |
| PWA | `vite-plugin-pwa` + `workbox-window` | precache the shell only, never API responses; update prompt |
| Barcodes/QR (if needed) | `jsbarcode`, `uqr` | loaded on use only |

Load heavy pieces on use (`lazy()`): palette, pickers, barcode, charts, PDF/print. Default language bundled; the other
loaded before switching.

## 2. The look (tokens first, never raw colours in components)

- **One lit thing:** a calm dark near-navy ground by default (light theme = same roles, deeper accents, one `.light`
  class on `<html>`); flat surfaces separated by 1px hairlines; **one accent** used only for what is live (current page,
  primary action, active branch, focus, set filters, the figure that matters). Three status colours with fixed meaning
  (success, warning, danger/coral). Shadows only on floating things (menus, dialogs, toasts, a hovered floating row).
- Density: 13px UI text, 36px controls (42px form fields, 36px in toolbars), 48px table rows, fixed type scale, tabular
  numerals everywhere. Radii: buttons 10px, fields 10px, cards 14px, tables 12px.
- **Themes:** several accent themes (teal, ocean, indigo, violet, emerald, amber, rose, graphite) + a custom colour
  whose contrast is corrected for dark and light; mode dark / light / system.
- Copy DESIGN.md's structure from optics-erp (Overview, Colors, Typography, Layout, Elevation, Shapes, Components,
  Do's and Don'ts) and write Borshama's own values in it.

## 3. Components and exact behaviour to reproduce

**Fields and forms** (`components/ui/field.tsx`, `input.tsx`, `password-input.tsx`, `FormSheet.tsx`)
- Every field: label, required mark, hint, error under the field, ARIA wired by `Field`; a translated placeholder that
  shows an example (a test enforces it); optional leading icon on the page's start side even when the value is LTR.
- Soft recessed fill; **focus = border turns accent + faint 2px glow, fill turns card colour. Never a thick outline or
  offset.** Buttons/links: 1px accent line with ~18% glow, set once in `index.css`. Invalid = coral border.
- Create/edit in a **side sheet** from the inline-end edge (512/608px): header, scrolling sections, sticky footer
  Cancel then Save; cannot close mid-save; returns focus to its opener; leaving a dirty form asks first
  (`DiscardDialog`, `LeaveGuard`).
- Busy buttons keep focus (`aria-disabled` + guard), show a spinner, never submit twice.
- **Error shake:** a refused submit (wrong login, a server refusal with no field) shakes the form ~6px for 350ms
  (`useShake` in `features/auth/LoginPage.tsx`); no shake under reduced motion. Field errors from the server land under
  their field (`applyServerErrors`), and focus moves to the first invalid field.
- Password: show/hide, Caps Lock warning, strength meter (4 segments) and live rules checklist where a password is set.

- **Side sheet (off-canvas) — same look and motion as optics-erp** (`components/ui/sheet.tsx`, `components/ui/dialog.tsx`
  overlay, `components/FormSheet.tsx`, keyframes `sheet-in`/`sheet-out`/`overlay-in`/`overlay-out` in `index.css`):
  - Sides: **end** (forms and record details; right in English, left in Arabic), **start** (phone menu), **bottom**
    (phone sheets: max 86dvh, max-w-lg, `rounded-t-3xl`, safe-area padding). Widths: end 26rem; FormSheet 32rem, wide
    38rem; never wider than `100vw − 1rem`.
  - Surface: popover colour, a hairline on the inner edge, the dialog shadow token
    (`0 24px 64px -16px` + `0 4px 12px -4px`, softer in light), close × as a 36px ghost square at the top end corner.
  - Overlay: black 60% in dark, `#101828` 40% in light; fades in 160ms ease-out, out 120ms ease-in.
  - Motion: slides in **260ms `cubic-bezier(0.22, 1, 0.36, 1)`**, out **180ms ease-in**. One keyframe for both
    languages: the distance is a CSS variable per side and direction (`--sheet-x: 100%` / `ltr:-100%` for start,
    `-100%` / `ltr:100%` for end, `--sheet-y: 100%` for bottom). Reduced motion: no slide.
  - Behaviour: focus trapped and returned to the opener, Escape and outside click close (except while saving or when
    the form is dirty → discard dialog), a dropdown panel opened inside does not count as an outside click, sticky
    footer Cancel → Save.

**Dates and time** (`components/ui/date-*.tsx`, `time-picker.tsx`)
- Date picker: a popover calendar with month/year **dropdown captions** for fast jumps, Arabic/English locale, today
  marked, min/max respected, typing allowed.
- Date range: **quick ranges** beside the grid (today, yesterday, last 7 / 30 days, this month, last month — in the
  business time zone), **two months side by side on wide screens**, one on phones; "lit" like a filter when set; label
  shows "from – to" in words.
- Time picker: a column list stepping by 5 minutes, arrows step, typing takes any minute. Date-time = both together.

**Search and lists** (`components/data/*`)
- Toolbar order: **search → filters → "Clear filters" (always shown, always last, disabled when nothing is set)**;
  export, columns menu and the primary action apart at the far end. On phones filters fold into a Filters sheet with an
  active count, Clear still last inside it.
- `SearchInput`: leading icon, 300ms debounce, × and Escape clear, full width on phones. Search, filters, sort and page
  live in the URL and replace the history entry.
- `FilterSelect` reads "Label: value" and is tinted accent when set; `Segmented` for 2–3 states.
- Table: sticky muted header, 48px rows, hairlines, muted hover, sortable heads with arrow + `aria-sort`, one ⋮ row
  menu (destructive items coral, separated, confirmed), Enter edits a focusable row, old rows stay at 60% while new
  results load under a thin top progress line. Columns menu to show/hide columns.
- **Two table styles in Settings:** "Lines" (classic card, optional zebra) and "Separate rows" (each row its own
  surface, hover lift 1px, actions fade in on hover). Sticky header switch.
- **Pager joined to the table's bottom edge:** "عرض 1–15 من 240" (total in bold), rows menu 10/15/25/50/100, compact
  page links (1 and last always, current in accent-soft, "…" opens "go to page"), prev/next; phones: prev, "3 / 16",
  next. No load-more.
- Phones: lists become cards; nothing scrolls sideways.

**States**
- Skeletons shaped like the real content on every first load (`TableSkeleton` with the real column count,
  `CardSkeleton`, `RowsSkeleton`), sweeping in the reading direction. No empty-state flash while loading.
- "Nothing yet" (dashed frame, icon, one line, the primary action) vs "No results" (search-off icon, Clear filters —
  never "add"). Failed: same frame in coral with Retry. Offline banner. Error pages: 404, no permission, server error,
  offline, each with a way back. Session expired: calm dialog, sign in, return to the same page.

**Shell and navigation**
- Sidebar with three modes chosen in Settings: **normal (open)**, **rail (icons only)**, **rail that expands on hover**;
  several sidebar looks (default, tinted, solid accent, always dark). Phone: bottom nav + "more" sheet.
- Command palette (Ctrl/⌘+K): screens, actions, theme, language, sign-out. Keyboard shortcuts: `?` shows them,
  `g` + letter to jump, `/` to search, `n` new. Thin top progress bar on navigation. Page title "Screen — Shop".
- Toasts with Undo for deactivations; optimistic toggles that roll back on failure; copy buttons beside codes/phones;
  relative times ("2 hours ago") with the exact time on hover.

**Settings › Appearance** (`features/settings`): mode, accent themes + custom colour, sidebar look, sidebar mode,
density (comfortable/compact), text size (4 steps), font (Tajawal/Cairo), table style, home layout, language, restore
defaults. Choices are **cards with a small live preview drawn in the real tokens**; everything applies at once, saved
per device.

**Home:** not a generic KPI grid. Offer several layouts chosen in Settings (e.g. a written daily brief, a timeline of
the day, a launcher "what do you want to do?", branches as storefront cards, classic). Every number comes from the
server; a block the user may not see is simply absent.

**Auth pages:** split layout from `lg` (content on the start side, a calm brand panel on the end side, no fake quotes or
figures), phone = coloured band + content rising over it; remember-me switch; "forgot password" flow that never
reveals whether an account exists; too-many-attempts countdown; forced password change with strength meter and rules.

## 4. RTL, numbers and copy (lessons already paid for)
- Logical classes only (`ms-`, `pe-`, `start-`), never `left/right`. Icons that point mirror.
- Money, codes, phones, quantities and any Latin/numeric label inside Arabic in `dir="ltr"` — **never a bare `<bdi>`**,
  which reorders minus signs and sizes. Real minus sign (U+2212). Tabular numerals.
- **No underlined links in the app UI.** Show intent with colour/weight and a subtle hover background.
- Short, human Arabic; plurals correct (zero/one/two/few/many/other); no English or technical keys in the Arabic UI.

## 5. Performance (part of the design)
- Route-level `lazy()`; heavy pieces on use; first-load JS for login and home measured (raw + gzip) before and after,
  and reported. No layout shift: skeletons sized like content, fonts `font-display: swap`.
- One request per screen block; TanStack Query `staleTime`; no polling without need; keep previous data while paging.

## 6. Order of work
1. Study optics-erp (`DESIGN.md`, `index.css`, `components/ui`, `components/data`, `components/layout`,
   `features/settings`, `features/auth`, `features/home`) and Borshama's current screens. Write Borshama's DESIGN.md
   and 2–3 mock screens; owner approves.
2. Foundation: tokens and themes in `index.css`, fonts, primitives (`components/ui`), focus ring, motion keyframes,
   appearance store + Settings › Appearance.
3. Shell: sidebar modes/looks, header, bottom nav, command palette, shortcuts, error pages, toasts.
4. Data kit: toolbar, search, filters, Clear filters, table styles, pager, skeletons, empty/no-results/error.
5. Forms kit: Field, side sheet, pickers (date, range, time), selects, password inputs, shake, leave guard.
6. Screen by screen (sell/POS first, then products, stock, customers, reports, settings), each through the quality
   gate and a browser check.
7. Home layouts and auth pages. Final whole-app review, before/after screenshots and bundle sizes to the owner.

## 7. Done means
- Every screen uses the shared kit (no feature restyles a primitive); DESIGN.md matches the code.
- All tests green, lint zero warnings, typecheck clean, build OK; new tests for the new behaviour (pickers, filters
  Clear state, pager, shake, leave guard, settings applying at once).
- Screenshots checked: desktop + 375px, dark + light, ar + en, real/empty/error — no sideways scroll, no truncated or
  reversed numbers, no raw keys, no underlines, toolbars not wrapping badly.
- First-load JS not worse than before (ideally smaller), reported with numbers.
- A short Arabic report to the owner: what changed, screenshots, what was verified, what was not.
