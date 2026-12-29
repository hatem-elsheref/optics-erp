# Optics ERP — frontend

React 19 + Vite + TypeScript (strict), Tailwind 4, shadcn/ui, TanStack Query, react-router 7, react-hook-form + zod,
i18next (Arabic default, RTL). API: `../backend` (see its CLAUDE.md for error codes and permissions).

## Run and check

- Node 20, npm. Copy `.env.example` to `.env` and set `VITE_DEV_TENANT_ORIGIN` to a shop that exists
  (`platform:onboard`); Herd must serve `backend/public` on that host (`cd backend && herd link optics`).
- `npm run dev` proxies `/api` and `/sanctum` there. In production the shop's host serves both (`/` SPA, `/api`).
- Before commit: `npm run typecheck && npm run lint && npm test && npm run build && npm run format:check`.
- Stay on majors that run on Node 20: vitest 4, react-router 7, i18next 26, react-i18next 17, msw 2.

## Layout

- `src/features/<feature>/` — screens, components, hooks and tests of one feature, with its API calls in
  `api.ts` (request functions and types) and `hooks.ts` (useQuery / useMutation). Features do not import each other;
  what two need moves to `src/components` or `src/lib`.
- `src/api/` — the HTTP client, error mapping, query client, query keys. `src/lib/` — pure logic and small stores.
- `src/components/ui/` — shadcn primitives (hand-kept). `src/i18n/`, `src/test/`, `src/Providers.tsx`, `src/App.tsx`.
- Import with `@/…`. A component file stays under ~200 lines (lint fails above it): split into sub-components or hooks.

## Screens

`src/features/branches/` is the model for a list-and-form screen:

- `api.ts` (types, requests), `hooks.ts` (`useQuery` + `keepPreviousData` per page; one place that invalidates after
  writes), `schema.ts`, `<Name>Page.tsx` (heading, add button with `data-new-item`, toolbar, table, `ListStatus`,
  which dialog is open), `<Name>Table.tsx` (`use<Name>Columns()` → `Column<Row>[]`), `<Name>Form.tsx` (sheet),
  `<Name>Page.test.tsx` (renders `<AppRoutes />`).
- Rows are focusable and Enter edits; the dialog gets the opener and gives the focus back to it, stays open while
  saving (but can be closed when the save is paused because the browser is offline), and is mounted only while open.
- A write closes the dialog on success; invalidate without awaiting.
- A button that is busy takes `aria-disabled` and a guard, not `disabled`, so the keyboard keeps its place.
- An action that takes something away (deactivate) is confirmed in a dialog that names the item. Switching on/off is
  optimistic (`switchActiveAhead`, rolled back on failure) and switching off toasts an Undo (`toastSwitch`,
  `@/lib/optimistic`) that calls the reverse endpoint.
- A list another feature also picks from (roles, branches) has its type and request in `src/lib/<name>.ts`,
  with a `useAll<Name>()` hook (every page) for pickers.
- Lists are numbered pages (`page`, `per_page`; `meta` = `PageMeta` in `@/lib/paging`). `useListParams(names)`
  (`@/lib/useListParams`) keeps search, filters, `sort` (replace) and `page` (push) in the URL; `per_page` is the
  saved choice (`usePageSize`, 10/15/25/50/100). Send `params.request`; a filter change goes back to page 1.
- `<ListStatus list={…} paging={params} pager={false} />` (`src/components`) under a list: skeleton, error with
  retry. The `Pager` sits in the table card's footer: `<DataTable footer={<ListPager list={…} paging={params} />}>`
  ("عرض 1–15 من 240" + `PageSizeMenu` "صفوف: 15 ▾"; `PageLinks`: prev, 1 … 4 5 6 … 16 with a go-to-page "…", next).
- `DataTable` (`src/components/data`, TanStack Table v9) draws the rows from `Column<Row>[]` (`columns.ts`: `sort`,
  `numeric`, `hideBelow`, `hideable`, `card`) via `useColumns(tableId, …)`, which keeps column visibility per table
  in localStorage (`ColumnsMenu` switches them). Server sort through `SortableHead` + `nextSort` (`aria-sort`); sticky
  header; focusable rows (Enter opens); `cards` turns rows into cards under 768px. Cells must not be new components
  each render (they are rendered through a stable `renderCell`). Its two looks (classic lines / floating rows, zebra)
  live in `tableLook.ts` as `floating:` / `zebra:` classes keyed to `data-table` / `data-zebra` on `<html>`; never
  style one screen's table apart.
- `DataToolbar` fixes the order of every list toolbar: search, filters, then **"Clear filters", always shown, always
  the last item of the filter group, disabled while nothing is set** (the sort is not a filter); columns/export/primary
  at the far end. Under 640px the filters fold into a bottom sheet behind "Filters (n)", Clear still last there.
  `SearchInput` (debounced 300 ms, `q`, `/` focuses it), `FilterSelect` (Select, or Combobox when searchable or > 8
  options), `Segmented`, `DateRangePicker`, `ListEmpty`, `ExportButton` (`apiDownload` + `saveFile`).
- Row actions sit behind `RowActions` (⋮): an item gets the ⋮ button as its opener, and what it opens is opened after
  the menu closes. Tests use `rowMenu` / `rowAction` from `@/test/rowMenu`.
- Long add/edit forms are a `FormSheet` (inline-end sheet, `FormSection` headings, sticky footer); confirmations stay
  dialogs. Lists keep the previous rows while a new search loads (`keepPreviousData`); a write patches every cached
  page of its domain with `patchPages` (`@/lib/patchPages`).
- `ScreenBoundary` in `AppShell` catches a screen that throws or fails to load; screens need no boundary of their own.
- A paged list adds `{ paged: true, ...request }` to its key.
- Bundle: the first file carries no screen. Every screen is `lazy()` (the sign-in page's file is asked for at once on
  `/login`); outside the shell wrap one in `alone()` (its wait and its failure page). What is not on the first paint (a
  dialog, a sheet, a panel, a home layout not chosen) is `lazyNamed()` (`@/lib/lazyNamed`) inside `<Deferred>`, and a
  dialog that animates closed is drawn from `useOpenedOnce(open)`. `Deferred` only swallows a file that did not come
  (other errors reach the screen's boundary; `onFail` for a piece one cannot do without); a screen's own content takes
  a plain `Suspense`. Keep shared bits out of heavy files (`Kbd` is not in
  `ui/command`, which is cmdk). Arabic is in the first load and is the fallback; English is fetched when
  wanted. Change language only with `switchLanguage()` (`@/i18n`): it switches once the words are here, else says so. `vite.config.ts` splits the first load's libraries into vendor chunks (`$initial` only).
  JS downloaded, raw / gzip, translations included: login 819 / 263 kB (English: 880 / 282), home 920 / 310 kB (from 1,182 / 368). React,
  router, query, i18next and `ar.json` are 485 kB of it.
- Admin screens are `lazy()` in `src/AppRoutes.tsx` (`AppShell` holds the `Suspense`). Permissions: `useAuth().can()`
  from `@/lib/session`, `<RequirePermission>` from `@/components/RequirePermission`
  (a list of permissions means any one of them).

- The owner is whoever holds the system role (slug `owner`); the SPA tells by the slug, the backend by `is_system`.
- A role's name is shown through `roleLabel(role, t)` (`@/lib/roles`): a starter role still under its seeded Arabic
  name reads `roles.defaults.<slug>`; a renamed or shop-made role reads as stored. Branch names are always as stored.

- Prescriptions (`src/features/prescriptions`): optical values stay text end to end. `optical.ts` (`FIELDS` ranges and
  steps, `normalize`, `canonical`, `step`, `delta`, `axisTurn`, `transpose`, `formatDiopter` with a real minus and
  `PL`) works in whole units of the last decimal place, never floats; `schema.ts` mirrors the server's rules
  (StorePrescriptionRequest + OpticalRules) and `payload.ts` builds the exact body and maps `lines.<i>` errors back onto
  the grid (`onFormPaths`). The form is a full page (`/customers/:id/prescriptions/new`, `/prescriptions/:id/correct`)
  with `OpticalInput` (type, ↑/↓, + / − once a value is there, ± buttons out of the Tab order), `DeltaHint` against the
  latest prescription (or the original being corrected), a sticky footer and `LeaveGuard` (`useBlocker` + beforeunload).
  The timeline, compare sheet and print card live there too; `CustomerPage` gets the timeline as its `prescriptions`
  prop from `AppRoutes` (features do not import each other). The print card `/prescriptions/:id/print` is outside the
  shell (A5 `@page` while mounted, `.paper` tokens, `[data-print='hide']`, `?print=1` opens the dialog; QR by `uqr`).
- `renderApp` uses a memory data router (`createMemoryRouter`), as `App` does, so `useBlocker` works in tests; it
  returns `router` for `router.state.location`.

## Look, shell and primitives

- Direction: `../.impeccable/surfaces/frontend-src-components-layout-appshell-tsx.md` (Borshama dark, refined). Teal
  (`primary`) only for what is live: the current page, the primary action, the number that matters. Hairline borders,
  flat cards (`rounded-2xl border bg-card`), shadows (`shadow-[var(--shadow-pop)]`) only on things that float.
- Tokens are in `src/index.css`: dark on `:root`, light on `:root.light`. Use the token classes (`bg-card`,
  `text-muted-foreground`, `text-success`, `bg-warning/12`…), never raw colours; `light:` targets the light theme.
  Type scale is fixed (`text-xs`…`text-3xl`, ~1.125); numbers are tabular everywhere.
- Appearance (Settings, per browser): one store, `@/lib/appearance` (`useAppearance()`, `setAppearance()`,
  `resetAppearance()`), stored as `optics.appearance`: mode (dark/light/system), theme colour (preset id or hex,
  made readable by `@/lib/accent`), font (Tajawal default, Cairo), sidebar look and width, density, text size,
  `homeLayout` (Home: brief by default, timeline, launcher, branches, classic) and the table style (`tableStyle`
  classic/floating, `tableZebra`, `tableSticky`). It sets `light`, `data-density`, `data-font`, `data-table`,
  `data-zebra`, `--text-scale` and an accent `<style>` on `<html>`; `index.html` repeats
  that before paint (keep the two in step). `useTheme()` / `toggleTheme()` from `@/lib/theme` are the quick dark/light
  toggle over it. Heights that follow density are `h-(--row-h)`, `h-(--head-h)`, `h-(--control-h)`, `h-(--nav-h)`.
  A per-browser yes/no: `useStoredFlag(key)` from `@/lib/storedFlag`.
- Type: Tajawal has no 600, so never `font-semibold`: labels `font-medium`, buttons and titles `font-bold`.
- Focus is set once in `index.css` (1px accent line plus soft glow); do not add `outline`/`ring-offset` classes.
- Every text field gets a translated `placeholder` (an example); `src/test/placeholders.test.tsx` enforces it. `Input`
  and `PasswordInput` take a leading `icon`.
- Shell (`src/components/layout`): `AppShell` (sidebar on `lg`+, sheet + `BottomNav` + `MoreSheet` below),
  `DesktopSidebar` + `Sidebar` (normal, rail or hover rail from the appearance store; the fold button switches normal and rail), `BranchSwitcher` (the branch card), `Header`, `Breadcrumb`,
  `AlertsBell`, `CommandPalette` (Ctrl/⌘+K), `ShortcutsDialog` (`?`; keys in `shortcuts.ts`/`useShortcuts`: `g`+H/U/B/A/S,
  `/`, `n`, by physical key), `TopProgress` (mutations and lazy screens), `OfflineBanner`. A new screen is one entry in
  `screens.ts`: menu, breadcrumb, palette, title and bottom bar all read it through `useScreens()` (permission-gated).
  The sidebar's order and groups are `navMenu` / `navFoot` in `navGroups.ts` (a group is one entry; `useNavMenu()` drops
  what the person may not open, an empty group, and shows a one-screen group as a plain link); "more" lays its tiles
  out by the same groups (`sectionsOf`). Open groups are remembered per browser (`optics.nav.<key>`); the group of the
  current page opens itself. In the rail a group is one icon with a panel (`NavGroupRail`: hover/focus shows it,
  Enter/Space/arrow takes the keyboard in, Escape/Tab gives it back); the hover rail opens into the full menu instead.
  Profile is in the user menu only.
  The tab title is `<page> · <shop> · نظّارة` (`useDocumentTitle`); the favicon follows the theme colour.
- The breadcrumb is the way back (pages have no back buttons): shop (home) › any screen this one sits in (Stock ›
  Transfers) › screen › steps › page. A detail or child page names itself with `usePageTitle(title, parents?)`
  (`components/layout/pageTitle`; `undefined` while loading; cleared on unmount and only shown on the path that set
  it); every step but the page links. Below `lg` only the last link and the page show. The header carries no branch:
  it is the sidebar card on desktop and the first row of "more" below `lg`. Pages outside the shell (exam card,
  labels) keep their own back link.
- Unknown paths render `NotFoundPage`, a missing permission `ForbiddenPage`, a broken or unfetchable screen
  `ScreenFailedPage` (500 / offline) — all `ErrorPage` inside the shell. A 401 under an open screen shows
  `SessionExpiredDialog`; signing in again returns to the same URL.
- A screen: `<PageHeader title description actions />` (its one h1), content in cards or `<Table>` (a card already;
  `numeric` on figure columns), `<EmptyState>` for nothing / failure, `<ListStatus>` under paged lists, `<Loader>` or
  the skeletons (`TableSkeleton`, `CardSkeleton`, `RowsSkeleton`) while loading.
- Primitives (`src/components/ui`): button (`loading`, `ghost`, `outline`, `destructive`, `destructive-ghost`, icon
  sizes), badge (`tone`), input/textarea, password-input, field, checkbox, switch, segmented, dialog, sheet
  (`start` | `end` | `bottom`), popover, tooltip (`<Hint label>`), dropdown-menu, command, separator, skeleton,
  empty-state, page-header, tabs. Shared class strings live in `control.ts`.
- Pickers (Headless UI, ported from Borshama): `Select` (listbox: groups, hint, picture), `Combobox` (type to filter
  with Arabic letter folding, clear, server search, create), `MultiCombobox` (chips). Inside a Radix dialog/sheet they
  work through `@/lib/dropdown` (focus bridge; Escape and outside presses close the panel first). Tests pick with
  `pick` / `picker` / `option` from `@/test/pick`.
- Dates and times (react-day-picker 9): `DatePicker`, `DateRangePicker` (presets by Cairo's calendar),
  `TimePicker` (`HH:mm`; types "2:30 م"/"14:30"/"930", lists, arrows, 12h with ص/م or 24h), `DateTimePicker`
  (Cairo wall time in, an instant with its offset out; `@/lib/clock`). All take bare values for a `Controller`.
- Motion (`motion/react`): numbers in `@/lib/motion` (150–250 ms, ease-out, no springs); `MotionConfig
reducedMotion="user"` in Providers. Screens fade in from the reading side; tab/segment indicators glide; first-load
  rows stagger (≤ 8). Tests skip animations (`setup.ts`).
- `FormSheet` takes `dirty` (usually `form.formState.isDirty && !busy`): closing asks `DiscardDialog`, leaving warns.
  Its cancel button is `FormSheetCancel`. `CopyButton` copies a value with a "copied" tick; `RelativeTime` shows
  "5 minutes ago" with the exact Cairo time on hover and focus.
- Auth pages (`src/features/auth`) share `AuthLayout` (brand side / phone band, theme and language, `corner` slot),
  `AuthHeading`, `AuthAlert`, `ShopChip`, and `useShake` for a refused form. Waits are `useCountdown` + `clockOf`
  (`@/lib/countdown`). `/forgot-password` never says whether an account exists. While `me.must_change_password` (or
  after any 403 `errors.auth[0].code = password_change_required`, reported by `onPasswordChangeRequired`)
  `RequireAuth` holds the person on `/change-password` (outside the shell). New-password rules, strength and the
  temporary-password generator are in `@/lib/password`; `PasswordChecklist` / `StrengthMeter` in `src/components`.
- Home (`src/features/home`): `HomePage` picks `layouts/<Name>/` from `homeLayout`; shared pieces in `shared/`
  (`facts.ts` gathers the dashboard, `sentences.ts` builds lines from i18n templates rendered by `<Say>`, `lanes.ts`
  is the timeline's pure lanes/clusters, `LayoutSwitch`, `PlanMeters`, `AttentionChips`). Never word a block the server
  left out. The summary is shop-wide and carries `low_stock_by_branch`: `useDashboard` adds the active branch's
  to `attention` as `low_stock`, and with `stock.transfer` the active branch's `transfers_incoming_by_branch` as
  `transfers_incoming` (only when above zero; one request; a new layout gets them from there). Stock and product writes invalidate
  `queryKeys.dashboard()`. Tests: fixtures in `@/test/dashboard`.
- PWA: `src/pwa.config.ts` (manifest, icons in `public/icons`, app-shell precache only: never `/api`, `/sanctum`,
  `/storage`, no runtime caches). `registerServiceWorker()` in `main.tsx` toasts "new version — reload".

- Catalog (`src/features/catalog`, `products.view`): `/products` (search also takes a scanner: Enter with an exact
  barcode opens the product, `useScanToOpen`; `SearchInput` has `onEnter` for that) and `/products/:id` (tabs
  overview, variants, stock by branch, movements; only the overview for a lens ordered from the lab). Brands are
  keyed under `queryKeys.catalog`; whatever carries a branch's stock (the list and a product, with `quantity_here` and
  `stock_status`; holdings; movements) under `branchDomain('stock')`, so a stock write invalidates
  `stock.all(branchId)`. Cost keys are absent without
  `costs.view`: draw those columns only with `can('costs.view')`. Ticked variants go to `/labels` through `labelsPath`
  (`@/lib/labels`: `sessionStorage` `optics.labels.selection` = `{ids, qty}`). A variant's label is shown with
  `components/VariantLabel` (`<bdi dir="ltr">`; inside a block, so it stays on the reading side), and put in a string
  (toast, dialog, option) with `isolatedName` (`@/lib/variants`); never a bare `<bdi>`, which Arabic reorders.
- Product form (`/products/new`, `/products/:id/edit`, `products.manage`): a full page like the prescription one
  (sticky footer, `LeaveGuard` from `@/components`), kind cards first (read-only once there are variants).
  `useProductForm` saves the product, then its new variants (frame rows, `VariantsEditor`; or a `PowerGridDialog` grid
  for stocked lenses, counted by `powerGrid.ts` with the server's rules) or a solution's size on its one variant; after
  a partial failure a retry PATCHes the saved product, and `variants.<i>` errors land on their row (`row` key). Existing
  variants are changed on the product page's Variants tab (⋮ → `VariantSheet`, `PATCH /api/variants/{id}`). Every
  product write calls `invalidateProducts` (catalog, and `stock` keys of every branch: `queryKeys.inEveryBranch`).
- Money is text: `formatMoney` / `addMoney` / `mulMoney` / `compareMoney` (`@/lib/money`: whole piasters, a third
  place half up). `compareMoney` gives −1 | 0 | 1, or null for text that is not decimal: the caller decides, and a
  balance that is not a number reads "—", never "settled". `mulMoney` keeps every place of a unit cost and rounds the
  product once. `normaliseScan`
  (`@/lib/barcode`) mirrors `Ean13::normalise`. `@/lib/optical` (`FIELDS`, `normalize`, `exact`, `formatDiopter`,
  `withMinus`, `signed`, units) is
  shared by prescriptions and the catalog. `ConfirmDialog` is in `src/components`.
  What both catalog and stock use is in `@/lib/variants` (kinds, `variantName`, `productPath`, `lookupBarcode`),
  `@/lib/brands` (`useAllBrands`, `useBrandsFor(kind)`, `brandsQuery`, `brandsKey(kind?)`: invalidating `brandsKey()`
  reaches every kind's list) and `components/StockDot`.
- Brands by kind: a brand carries `kinds` (at least one). The product form's `BrandField` lists `?kind=` the form's
  kind, still shows the product's saved brand (`current`) when it no longer applies, and `useBrandFollowsKind` takes off
  a chosen brand that is not for a kind the person switches to (a note under the field; the opening kind never clears).
  "Add «x»" opens `BrandFormSheet` with the name and the form's kind ticked; its submit stops propagation (a portal's
  React events bubble to the product form). `/products` has a "Brands" button: `BrandsSheet` lists every brand with its
  kinds as chips, and with `products.manage` adds brands and edits kinds (`PATCH /api/brands/{id}`). The list's brand
  filter keeps every brand, each with its kinds as the option's hint. `brand_kind_mismatch` lands under the brand.
- `@/lib/dropdown`'s bridge takes Radix's `aria-hidden` off Headless UI's portal root, so a picker in a sheet opened
  from another picker still reaches screen readers (and Testing Library).

- Warehouses: a branch's `kind` (`BRANCH_KINDS`, `@/lib/branches`) is in `/auth/me`'s branches;
  `useActiveBranchKind()` (`@/lib/useActiveBranchKind`) is how a screen hides what a warehouse refuses
  (`branch_not_shop`): new and correct prescription. The form's address in a warehouse says why and follows the switcher
  until a shop is active; once the form shows, `PrescriptionFormPage` fixes its `branchId` (save, photos, examiners) and
  notes when the active branch differs. Reads, customer edits and customer documents stay. `BranchIcon` (`BranchSwitcher`) marks a warehouse.
- Stock (`src/features/stock`, `products.view`): `/stock` (the active branch's levels, with the shelf `location`; status
  `Segmented` with the list's own `meta.counts`; value column and branch total with `costs.view`). ⋮ → `ShelfForm`
  (`stock.adjust`) edits the shelf and the branch's reorder point (`PATCH /api/stock/levels/{variant}`), sending only
  what changed; its field starts from `branch_reorder_point`, not the inherited one.
  `/stock/adjustments` (the branch's, paged;
  linked from `/stock`), `/stock/adjustments/new` (`stock.adjust`) and `/stock/adjustments/:id` (read only). `schema.ts` mirrors
  `StoreAdjustmentRequest` (which reasons are positive or signed; `asksCost`: a unit cost only on a line coming in and
  with `costs.view`, without which `opening`/`found` are not offered). A save invalidates `stock.all(branchId)` and the dashboard.
- `ScanLineEntry` (`src/components`) is how a document takes lines: barcode + Enter adds at once (scans are applied in
  order), words open a product then variant list; the focus stays in the field. `onAdd(variant)` is called once per
  scan, so the parent adds a line or one more to it. `onPending(true)` while scans are still being looked up or a picked
  product's variants are loading: the document's Save waits (busy, `aria-disabled` and a guard), and a press on it
  does not take the focus, which would drop the pick. Supplier receipts reuse it. `branchId` fixes the branch its
  lookups read (a form that froze its branch); the active one when left out. Every line it feeds shows the current
  branch's shelf with `ShelfTag` (`location_here` from the lookup or the product read; nothing without a shelf); the
  product page's stock-by-branch tab has a shelf column per branch.
- Suppliers (`src/features/suppliers`, `suppliers.view`): `/suppliers` (balance column: what the shop owes, `−` a
  credit; sort `-balance` "owed most"; archive confirmed with what is still owed, Undo toast) and `/suppliers/:id`
  (header, `?tab=` overview / statement / purchases / payments / returns / prices; the prices tab and every cost column
  only with `purchases.manage` or `costs.view` — `useSeesCosts`, `format.ts`). The statement draws "brought forward" on
  its first page and the closing balance on its last; on a phone debit/credit fold into one signed column. Print is the
  shown page under an A4 `@page` inside the shell's print view (`[data-print='hide']`); the whole period is the CSV
  (`ExportButton`). `OpeningBalanceDialog` (signed, once: hidden once `opening_balance_set`; `opening_already_set`
  lands under the amount). `PaymentDialog` (FormSheet): amount starts at the balance, cheque asks number + due date,
  allocation `auto` (no key) / `pick` (one row per open receipt from `useAllOutstanding`; only filled rows are sent) /
  `advance` (`allocations: []`); the server's `allocations.<i>.*` count the sent picks and `onPaymentFields` maps
  them back to the form row, `allocations` to `picks` (its `allocation_exceeds` reads `picksOverAmount`, as the
  client's own check). The busy guard stops a second press; the payment, return and transfer forms also send a
  `client_ref` (`ulid()` from `@/lib/ulid`, one per mount, the same on every retry, a new one with the next form), so a
  retry after a lost answer gets the document already recorded (200) instead of a second one. A
  receipt with `returned ≥ total` shows "returned", never "paid" (`receiptState`, `@/lib/suppliers`). Payment void
  (⋮, reason) only for a posted payment of the active branch. A payment invalidates `suppliers`, `supplier-payments`
  and every branch's `receipts` keys. `@/lib/suppliers` has the types and `useAllSuppliers()` for pickers.
- Purchases (`src/features/purchases`, `purchases.manage` or `suppliers.view`; the forms and writes need both, and
  only for a receipt of the active branch): `/purchases` (receipts of the branch, or `all_branches=1` for someone with
  several; `?view=returns` lists supplier returns), `/purchases/new` and `/purchases/:id/edit` (a draft: the whole draft
  is sent each save), `/purchases/:id`, `/purchases/returns/new` (`?receipt=` a posted receipt of the branch, else
  blank) and `/purchases/returns/:id`. The routes live in `src/purchaseRoutes.tsx` / `purchaseScreens.tsx` (each screen
  `withWords(…, 'purchases')`). Receipts are keyed `branchDomain('receipts')`; every purchase write calls
  `usePurchaseRefresh` (receipts of every branch, suppliers, returns, the branch's stock, dashboard). The form
  (`useReceiptForm`) has two submit buttons, Save draft first (Enter never posts); Post saves then posts, and a failed
  post leaves the saved draft (a retry PATCHes it). `useLastPrices` starts a new line's cost at the supplier's last
  price (`/suppliers/{id}/prices?variant_ids=`) and on a supplier change replaces only costs still at the old price.
  Totals mirror the server: subtotal − discount + tax, discount ≤ subtotal. A barcode no item has calls
  `ScanLineEntry`'s `onUnknown`: with `products.manage` a dialog links (new tab) to `/products/new?barcode=` (the
  first variant starts with it), else a line says who can add it. A refused post or void names its line
  (`lineProblems`: `lines.<i>.*`, e.g. `variant_archived`, `stock_insufficient`). A linked return lists the
  receipt's variants still returnable (summed received − `returned_quantity`), caps each there ("returnable N"); a
  receipt with nothing left offers no return. Both forms keep an in-flight ref (one request per press). Sends only filled lines (`onReturnRows` maps the server's
  `lines.<i>` back); costs and tax come from the receipt. "Print labels" sends a label per unit received. Receipt
  states: `ReceiptStateBadge` (`components/ReceiptStateBadge`, words in bundled `receiptStates`); `receiptPath` / `returnPath`
  (`@/lib/suppliers`, defined in `@/lib/documentPaths`) link numbers from the supplier screens. Unit costs show with `costText` (4 places only when
  used). A linked return's form is seeded from a read made on opening (`useReceipt(id, { fresh: true })`), never a
  cached copy whose `returned_quantity` may be stale.
- Transfers (`src/features/stock`, `transfer*` files; read with `products.view` or `stock.transfer`, send with
  `stock.transfer`): `/stock/transfers` (the active branch's, `?direction=in|out` a `Segmented` view, `?status=` the one
  filter), `/stock/transfers/new` and `/stock/transfers/:id`. Routes in `src/transferRoutes.tsx` / `transferScreens.tsx`
  (`withWords(…, 'transfers')`). Keyed `branchDomain('transfers')`; a write invalidates every branch's transfers, the
  stock of both sides and the dashboard. The form freezes the branch it opened with (header, destinations, the same-branch
  check, every line's lookup through `ScanLineEntry`'s `branchId`, the cap); after a switch a banner says it still
  leaves that branch, with "Start over in <live branch>" (asks first when dirty) remounting an empty form for the live
  one. Destinations come from `GET /api/stock/transfer-destinations` (every other active branch of the shop, warehouses
  marked with `BranchIcon`, whether or not the sender works there; own key `branchDomain('transfer-destinations')`, so
  transfer writes do not refetch it; loading placeholder, error with Retry); lines come from `ScanLineEntry` (a repeat scan adds one)
  with what the branch held (`quantity_here`, a cap checked before sending; the server's `stock_insufficient` lands on
  `lines.<i>`), in-flight ref, `LeaveGuard`. The page offers Receive at the destination and Cancel at the source (each
  confirmed, one request per press: confirming closes the dialog and the opener is busy, no ref needed); a refusal (`not_in_transit`) toasts and the transfer is read again; at another of
  the person's branches it says which branch to switch to. `/stock` has an "on the way" column (`in_transit`). Menus
  light only the innermost screen (`useNavEnd`), so `/stock/transfers` lights Transfers, not Stock.
- Document pages: `@/lib/documentPaths` (`supplierPath`, `receiptPath`, `returnPath`, `adjustmentPath`, `transferPath`,
  `documentPath(morphKey, id)`). A movement's `source` shows its number for every kind, linked through `documentPath`
  (`SourceNumber`); `Movement.type` is the union `MOVEMENT_TYPES`, each with `catalog.movements.types.<type>`. The audit
  trail links its subject through `subjectPath(event, can)` (`@/lib/audit`: product, supplier, receipt, return, payment →
  its supplier's payments tab, transfer, adjustment; each behind the permission its page needs) and shows recorded
  branch ids (`branch_ids`, `to_branch_id`, `from_branch_id`) by name.
- No underlines in the app UI (owner rule): no `underline`, `hover:underline`, `underline-offset-*` or `decoration-*`
  class anywhere in `src` (`src/test/noUnderline.test.ts` fails on one). Links show intent by colour/weight and a
  subtle hover (`hover:text-primary`, or `hover:bg-primary/10` with `-mx-1 px-1` on primary-coloured ones).
- Labels (`/labels`, the kept selection; `?variants=a,b&qty=1,2` wins when present; `products.view`): outside the shell and printed like the exam card
  (`LabelsPage` + `LabelSheet`; `@page` while mounted). `useLabelVariants` asks `GET /api/variants?ids=` (blocks of
  200). Two layouts, remembered per browser (`useStoredFlag('optics.labels.a4')`): thermal 38×25 mm, a page per label,
  and A4 of 65 (5 × 13, 38.1×21.2 mm; VAT is said only here). Quantities are editable (0 leaves a variant out);
  archived variants (or of an archived product) and ones without a barcode are not printed, and the page says so. `Barcode` draws SVG with
  `jsbarcode` (EAN-13 when `isEan13`, else CODE128); only this lazy chunk carries the library. Label sizes are in mm.

## HTTP

- Only `src/api/http.ts` calls `fetch`: `apiJson<T>` (returns the whole `{data, meta}`), `apiBlob`, `apiUpload`.
  Cookies, CSRF, `Accept-Language` and errors are handled there.
- Branch-scoped endpoints take `branchId` (sent as `X-Branch-Id`); see "Branch-scoped data".
- `apiUpload` only POSTs (PHP does not read a multipart PUT/PATCH): for an update add `_method=PUT` to the form.
- Error sentences come from `errorText(code, params)` (`@/api/errors`), for the server's errors and for the same code
  found on the client: money params (`MONEY_PARAMS`, e.g. `allocation_exceeds.left`) are formatted and isolated.
- Every failure is an `ApiError { status, message, errors, retryAfter? }`; status 0 means no answer. The exception is
  a request cancelled through its `signal` (AbortError). Never show `message` (server or browser English): use
  `errorMessage(error)` from `@/api/errors`.
- `onUnauthorized` / `onTenantSuspended` / `onPasswordChangeRequired` report 401 / 402 / 403
  `password_change_required`; `RequireAuth` subscribes once.
- Lists are numbered pages (`meta.current_page`, `last_page`, `total`, `from`, `to`): `useQuery` per page with
  `keepPreviousData`; pickers that need every row use `allPages` (`useAll<Name>()`).
- Nothing secret goes in localStorage: sign-in is the session cookie.

## Query keys

- Only from `queryKeys` (`src/api/queryKeys.ts`); no inline key arrays.
- Every key starts `['t', tenant, …]`.
- Invalidate the narrowest key: `queryKeys.users.all()` after a user write. Clear the cache on sign-out
  (`queryClient.clear()`, `branchStore.clear()`).
- A new tenant-wide domain is one line in `queryKeys.ts`.

## Branch-scoped data

The branch is read **once**, during render, and that id goes to both the key and the request. Keys then keep branches
apart, so a switch needs no cache reset, and a retry or refetch still asks for the branch it was made for.

```ts
const stock = queryKeys.branchDomain('stock') // all(branchId), list(branchId, filters), detail(branchId, id)

const branchId = useActiveBranch() // '@/lib/useActiveBranch'
useQuery({
  queryKey: stock.list(branchId!, filters),
  queryFn: ({ signal }) => apiJson('/api/stock', { branchId: branchId!, signal }),
  enabled: branchId !== null,
})
```

For a write, take `branchId` in the mutation's variables and invalidate `stock.all(variables.branchId)`. Never call
`branchStore.get()` inside `queryFn` or `mutationFn`. Working example: `src/api/branchScope.test.tsx`.

After `/auth/me`: `branchStore.load(user.id, me.branches.map((b) => b.id))`, then `branchStore.set(id)` on a switch.

## Mutations and toasts

- `meta: { done: 'common.saved' }` toasts success. Failures toast by themselves.
- A form that maps errors itself sets `meta.handlesError: true`.
- Other toasts: `toast` from `sonner`.

## Forms

react-hook-form + zod + `<Field>` + `applyServerErrors`. The working example is `src/test/formPattern.test.tsx`.

- Give **every** field a `defaultValues` entry: server errors are matched to fields through them.
- A form that writes to a branch freezes it (lessons: never half live, half frozen). New documents (adjustment, receipt,
  blank supplier return, transfer) take `useOpenedBranch()` (`@/lib/useOpenedBranch`): the page renders
  `<Form key={opened} branchId={opened} onRestart={restart} />`, and that id goes to the write's `X-Branch-Id`,
  `ScanLineEntry`'s `branchId`, its keys and the branch named in the header. A form of an existing document (a draft
  being edited, a return from a receipt) freezes on the document's branch, decided once when its first read arrives,
  so a switch neither unmounts nor discards it. `OpenedInBanner` (`@/components`) shows once the switcher differs, with
  the form's own sentence and, for new documents, "Start over in <live>" (asks first when dirty; waits while a save is
  in flight: `busy`). The prescription form does the same through its own page.
- Name form fields as the API does (`branch_ids`, `role_id`).
- zod messages are translations (`t('errors.required')`); build the schema inside the component or a `(t) => schema`.
- On error: `const rest = applyServerErrors(form, error); if (rest) toast.error(rest)`.
- `<Field error={…}>{(control) => <Input {...control} {...form.register('name')} />}</Field>`. For controlled
  pickers (`Select`, `Combobox`, `MultiCombobox`, `Checkbox`, the date and time pickers) use `Controller` and spread
  `control` on the picker.
- Disable submit while pending.

## Words and direction

- Every user-visible string (labels, placeholders, aria-labels, toasts) is in both `ar.json` and `en.json`;
  `t()` keys are type-checked. A new error code needs `errors.<code>` in both (and in `i18n.test.ts`).
- `<html lang dir>` follows the language. Use logical classes only: `ms-` `me-` `ps-` `pe-` `start-` `end-`
  `text-start` `text-end`, never `ml-` `mr-` `pl-` `pr-` `left-` `right-`. Mirror directional icons with `rtl:rotate-180`.
- Digits/Latin text inside Arabic (phones, codes): `dir="ltr"` on the element.
- Feature words (`src/i18n/features/<feature>.<ar|en>.json`: `suppliers`, `purchases`, `transfers`) are not in the
  first load. They merge into the one `translation` bundle under their top key, so keys read as before
  (`t('suppliers.add')`), and `types.d.ts` types them. A screen's route loads them with its code
  (`withWords(import(…), 'suppliers')` in `AppRoutes`, `featureWords` from `@/i18n/features`), so it never draws raw
  keys; a file that cannot come fails the screen (its failure page). `switchLanguage()` also fetches every feature
  already asked for, and stays put if one cannot come. Shell, `errors.*`, audit words (`paymentMethods`), screen names
  and placeholders stay in `ar.json`/`en.json`. Tests of feature screens read expected text from `@/test/words` (`ar`
  with the feature files merged); `i18n.test.ts` checks each feature file has the same keys in both languages.

## Tests

- Vitest + happy-dom + Testing Library + MSW; test files sit beside what they test.
- `renderApp(<Screen />, { route })` from `@/test/render` gives providers, router, fresh cache and `user`.
- Handlers: `server.use(http.get(url('/api/branches'), …))` with `server`, `url` from `@/test/server`. An unhandled
  request fails. A test that writes also handles `url('/sanctum/csrf-cookie')`.
- Tests run in Arabic (`ar.json`); query by role or label. `setup.ts` resets handlers, storage, branch and language.
