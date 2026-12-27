---
version: 1
slug: "frontend-src-components-layout-appshell-tsx"
primary_target: "frontend/src/components/layout/AppShell.tsx"
related_targets: ["frontend/src"]
---

# Surface: tenant admin SPA (shell + all screens)

Scope: the whole tenant SPA in frontend/ — login, shell, dashboard, branches, roles, users, audit, profile, and every future module screen. Mode: Operate.

Audience/job: counter staff doing fast tasks and owners watching branches (PRODUCT.md). Must read as a working ERP first.

## Direction contract

THESIS: Borshama's dark Kivo-family shell, refined: one calm dark ground where teal marks only what is live (current page, primary action, the number that matters). Refuses the grey-card-grid admin template and the pastel SaaS default.

OWN-WORLD: grounds #0C111D / cards #161B26 / muted #1F242F / hairlines #2A303C; ink #F5F5F6, secondary #94969C; teal primary #2DD4BF (light theme #0F766E); status success #47CD89, warning #FDB022, danger #F97066. Tajawal 400/500/700/800 (owner, 2026-12-28; Cairo as a per-device choice), fixed product scale (~1.125), tabular numerals everywhere numbers appear. Radius 8–14px, hairline borders, soft offset shadows only on overlays. lucide icons at one stroke.

STORY: the user lands knowing which shop and branch they are in, sees what needs attention today, and reaches any screen or record in two keystrokes (Ctrl+K).

FIRST VIEWPORT: 256px sidebar (brand row 64px, 42px nav links with icons, branch card pinned at the bottom, width set in Settings: normal, icon rail, or a rail that opens over the page on hover); 64px header (breadcrumb, centred search/Ctrl+K trigger, alerts bell, theme toggle, avatar menu). Dashboard: greeting + primary action; four KPI tiles from real data with their context line; "latest activity" table (2/3) beside "needs attention" (1/3). Mobile: bottom nav + sheet sidebar.

FORM: grounded "borshama-dark", 3rd of 3 in the safer hand (user-steered: Borshama, refined). seed:88278c82ad559d1d

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

Signature move: the branch card — the active branch is always visible in the sidebar card and switching branches happens there (and in Ctrl+K), lit in teal.

Appearance (2026-12-28): per-device mode, theme colour (curated presets or custom, contrast-checked), font, sidebar look (default/tint/brand/dark) and width, density and text size, in Settings; teal stays the default and the Live-Only rule applies to whichever accent is chosen. Sign-in: split layout, restrained brand panel in the deep accent.

Unresolved: product name/logo (placeholder "نظّارة" mark); charts library choice (Borshama uses ApexCharts).
