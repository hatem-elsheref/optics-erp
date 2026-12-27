# Borshama frontend — fix brief (goal: 7/10 → 10/10)

Scope: `frontend/` of the Borshama repo (React 19, Vite, TS 7, Tailwind 4, shadcn/radix, TanStack Query/Table, react-router, i18next, zod, vitest, oxlint).
Source: an automated read-only review on 2026-12-27. Each finding has the file:line the reviewer cited — **verify against current code before changing**; skip and report any that no longer hold.

## Ground rules
- Borshama is a **local-network, single-server** app (see `PRODUCT.md`, `frontend/NOTES.md`). Its LAN assumptions (`networkMode: 'always'`, server-down screen, licence gate, phone QR) are deliberate — **leave them**.
- Behaviour-preserving: no visual or flow changes unless the item says so. Cashier flow stays keyboard-first.
- One item = one commit (or PR), in order. After each: `npm run typecheck`, `npm run lint`, `npm test`, `npm run build` all pass.
- Coordinate item 3 with the backend brief's error-envelope item (backend item 7).

## What is already good (do not regress)
`src/api/<domain>/{client.ts,hooks.ts}` layout; single `apiJson` with typed `ApiError` and event-based 401/403/402 (`api/http.ts:32-84`); mutation toasts via `mutationCache` + `meta`; 79 lazy routes; logical RTL utilities with `<html dir>`; ar/en key parity, English lazy-loaded; zod-validated session; route guards; pure logic in `lib/` with tests; tsc clean, 810 tests green.

---

## P1 — Structure that blocks quality

### 1. Break up god components
- `pages/SellPage.tsx` ~1,100 lines (15 `useState`, 10 `useEffect`, exhaustive-deps suppressions at `:333, :377, :391`).
- `AddProductPage.tsx` ~788 lines (33 `useState`), `NewPurchasePage` ~564, `ShiftsPage` ~527.
- Move state machines into `useReducer` or custom hooks (`useSellCart`, `useSellPayment`, `useScanner`…), pure calculations into `lib/` with tests, and JSX into sub-components in a feature folder (`pages/sell/…`).
- Remove the exhaustive-deps suppressions by fixing the dependencies, not by hiding them.
- Add a check (script or lint rule) that fails on component files above ~300 lines, with an explicit allow-list while migrating.
- **Done:** none of the four files above ~300 lines; no `eslint-disable`/`oxlint-disable` for hook deps; the sell flow behaves identically (covered by item 6 tests).

### 2. One form layer
- Forms are hand-rolled `useState<Draft>` plus manual checks (`pages/suppliers/SuppliersPage.tsx:83-110`). zod is used in only 6 non-test files.
- Each page defines its own `function Field` (7 copies) although `components/ui/field.tsx` exists.
- Adopt react-hook-form + zod (`@hookform/resolvers`). One `<Field>` (label, hint, error, RTL) from `components/ui`. Migrate forms page by page, starting with the simplest (Suppliers) to set the pattern.
- **Done:** no local `function Field` copies; every form has a zod schema; submit is disabled while pending.

### 3. One error mapper, server errors on fields
- `Object.values(e.errors ?? {})[0]?.[0] ?? e.message` is copied ~22 times (e.g. `SuppliersPage.tsx:109,119`).
- Add `toFormError(err)` / `applyServerErrors(form, err)` in `api/` or `lib/`: maps a 422 onto react-hook-form fields (using the backend's `{code, params}` once agreed) and returns a toast message for the rest.
- **Done:** zero copies of the inline expression; 422s appear under the right field.

### 4. Query-key factory and targeted invalidation
- Keys are inline literals (`['suppliers', search]`, `['catalog','products']`…). Blanket `invalidateQueries()` in `api/movements/hooks.ts:22` and `auth/AuthContext.tsx:50`.
- Add `api/<domain>/keys.ts` per domain (`supplierKeys.all / list(params) / detail(id)`), use it in all hooks, and invalidate the narrowest key. Keep a full reset only on login/logout.
- **Done:** no inline array query keys outside `keys.ts` (grep check); no argument-less `invalidateQueries()` except auth.

### 5. Every request through the HTTP client
- 7 raw `fetch` calls rebuild auth headers and skip 401/licence handling: `api/attendance/client.ts:31`, `api/backup/client.ts:32`, `api/archive/client.ts:101`, `api/imports/client.ts:135`, `api/settings/client.ts:63`, `sendImage.ts:9` (and one more — find it).
- Add `apiBlob` (downloads) and `apiUpload` (FormData/progress) to `api/http.ts` sharing the same headers and error handling.
- **Done:** `fetch(` appears only in `api/http.ts`.

---

## P2 — Tests, accessibility, cleanup

### 6. Real UI tests
- Tests run in `node` without a DOM; `test/render.ts` fakes a container; UI tests use `renderToStaticMarkup` + regex (`importScreen.test.tsx:23`). Only 5 `.test.tsx` files.
- Add `happy-dom` (or jsdom) + `@testing-library/react` + `@testing-library/user-event` + MSW. Keep the existing pure-logic tests as they are.
- Write interaction tests for the critical flows first: sell (scan → cart → pay → receipt, keyboard only), return, login/permission guard, one form with a 422.
- **Done:** those flows covered and green; tests are written before item 1's refactor of `SellPage`, so they guard it.

### 7. Accessibility
- Clickable rows in `components/ui/data-table.tsx:224` have no `tabIndex`/key handler; 14 `onClick` on `div/tr/span`.
- Make rows focusable with Enter/Space activation (or a real button/link in the row); replace clickable divs with buttons.
- `NewPurchasePage.tsx:389` uses physical `pl-10` — switch to `ps-10` (check the other 8 physical utilities too).
- **Done:** no `onClick` on non-interactive elements without role + tabIndex + key handler; zero physical `pl/pr/ml/mr/left/right` utilities except deliberate ones (commented).

### 8. Lint to zero warnings
- 14 oxlint warnings: set-state-in-effect (`SellPage.tsx:332`, `AuthContext.tsx:77`, `PrescriptionPicture.tsx:15`), ref read during render (`ProductsPage.tsx:249`), mutation after effect (`AddProductPage.tsx:779,782`), compiler-skipped memo (`SellPage.tsx:267`, `ExpiryPage.tsx:85`, `Tour.tsx:49`), only-export-components.
- Fix them and make lint fail on warnings (`--deny-warnings` or equivalent).
- Also remove the deps hack `[user === null, refreshUser]` (`AuthContext.tsx:72`).

### 9. Dead code and naming
- All 18 settings groups are in `SERVER_GROUPS`, yet `api/settings/mock.ts` is still imported and `getAllSettings` re-exported with no consumers; the header comment saying groups use the mock is false. Remove the mock and fix the comment.
- Two classes named `ApiError` (`api/http.ts` and `api/settings/errors.ts`, one aliased `HttpError`) — keep one.
- Centralise the 12 hard-coded `'borshama.*'` localStorage keys in one module.

---

## P3 — Formatting and performance

### 10. Formatter
- 1,121 non-test lines over 200 chars, 147 over 300 (e.g. `AddProductPage.tsx:598`). No formatter in scripts.
- Add Prettier (or oxfmt) with printWidth ~120–140 and `npm run format` / `format:check`; run once in its own commit (no logic changes in that commit).

### 11. Bundle size
- Main chunk ~1.35 MB, chart chunk ~869 KB (dist may be stale — rebuild and measure first). Arabic JSON (~6.7k lines) is in the main bundle.
- Load charts only on report pages; split translations into namespaces loaded per route; check with `vite build` + a visualizer.
- **Done:** main chunk measurably smaller; numbers before/after in the commit message.

---

## Definition of 10/10
- typecheck, lint (0 warnings), tests, build, format:check all green.
- No component above ~300 lines; one form layer, one `<Field>`, one error mapper.
- Query keys from factories; every request through `api/http.ts`.
- DOM interaction tests for sell/return/login/forms.
- Keyboard-reachable tables; RTL logical utilities only.
- No dead mock code; smaller main bundle.

Report back: per item — done / skipped (why) / needs decision, plus final check outputs.
