# Task 1 report — Cash drawer: shifts, movements, permissions

## What was built
Module `backend/app/Modules/Cash` (registered in `bootstrap/providers.php`):
- Migration `backend/database/migrations/tenant/2027_01_01_100100_create_cash_shifts.php` (controller's file name):
  `cash_shifts` (spec §6.1 + `holder_id`, `client_ref`; stored generated `open_branch` = `branch_id` while open, unique)
  and `cash_movements` (signed `amount`, nullable `source_type/source_id`, `client_ref` unique for cash-outs).
- Models: `CashShift` (`BelongsToBranch`; model guard: while open only `expected_cash` and the close's fields may
  change, a closed shift never changes, never deleted; `markLockedForCash()` / `isLockedForCash()` set by the lock and
  cleared on commit/rollback, as `Supplier::lockForPosting`), `CashMovement` (`BelongsToBranch`, `Immutable`).
- Enums: `ShiftStatus` (open/closed), `CashMovementType` (sale_payment, customer_payment, refund, expense, handover,
  supplier_payment — no `float`, per ruling) with `sign()` and `cashOuts()`.
- `Support/OpenShiftLock::forBranch(string $branchId): CashShift` — static; needs a transaction (`LogicException`);
  locking read by `open_branch` (plus the branch scope); refuses `ApiError('shift', 'shift_not_open')`.
- `Actions/PostCashMovement::handle(CashShift $locked, CashMovementType $type, string $amount, ?string $sourceType,
  ?string $sourceId, ?string $reason, ?string $clientRef = null): CashMovement` — only writer of movements and
  `expected_cash`; checks transaction + lock mark (`LogicException`), `shift_closed` if not open, sign/zero/2 places
  (`LogicException`), re-reads `expected_cash` under the lock, refuses `drawer_insufficient` (field `amount`,
  `params.available`) when expected + amount < 0.
- `OpenShift` (RequireShop, sequence `shift` → locking check of `open_branch` → insert; unique-index violation on
  `open_branch` → `shift_already_open`; no movement row; expected = float; ClientRef), `CloseShift` (locks the shift by
  id; `shift_closed`; holder or `cash.view_all` else 403 `shift_not_holder`; difference = counted − expected),
  `RecordCashOut` (RequireShop, ClientRef, OpenShiftLock → holder only 403 → PostCashMovement with −amount).
- Queries `ListShifts`, `CurrentShift`, `ShowShift`, `ShiftReach` (view_all: all of the branch, else `holder_id` = me).
- `ShiftPolicy`, Requests (`ViewShiftsRequest`, `OpenShiftRequest`, `CloseShiftRequest`, `CashOutRequest`),
  Controllers (`ShiftController`, `CashMovementController`), Resources (`ShiftResource`, `CashMovementResource`),
  `routes/api.php` (`/api/cash`, `staff` + `branch` on all), `Provider.php`.
- `DocumentNumber::shift()` → `SH-<CODE>-<Cairo year>-000001`. Morph keys `cash_shift`, `cash_movement`.
- Permissions: groups `sales` (6) and `cash` (2); new shops' cashier += `sales.create`, `sales.discount`,
  `cash.operate`; owner `*`.
- Labels ar/en (frontend `src/i18n/{ar,en}.json`): permission groups + permissions, audit events
  `cash_shift.opened|closed`, `cash_movement.created` and their groups; `features/audit/events.ts` filter list;
  `RolesPage.test.tsx` catalogue mirrors the backend groups.
- `backend/CLAUDE.md`: morph keys, error codes, permissions/defaults, new "Cash drawer" section (model, lock step,
  API, audit, pinned counts).

## Tests (backend/tests/Feature/Tenant/Cash — under `Tenant/` so UsesTenant applies; the brief's `Feature/Cash` would
run without a tenant)
- `ShiftTest` (19), `CashOutTest` (10), `ShiftRaceTest` (2, two MySQL connections), `ShiftQueryCountTest` (3);
  helpers in `tests/Support/cash.php` (`expectDrawerConsistent()` after every test: expected = float + Σ movements).
- Seen failing first: `php artisan test --compact tests/Feature/Tenant/Cash tests/Unit/Auth/PermissionsTest.php` →
  36 tests, 32 failed, e.g. "Expected response status code [201] but received 404 … not_found" (no routes).
- Now: same command 36/36 passed; race file alone 2/2 (7.9 s).
- Updated existing tests for the new catalogue/defaults: `tests/Unit/Auth/PermissionsTest.php`,
  `tests/Feature/Tenant/Customers/CustomerModelTest.php` (cashier defaults), `tests/Arch/ImmutableRecordsTest.php`
  (+ CashMovement; title shortened for PHPCS).

## Query counts (pinned with toBe)
list 7 (count, page, branch, holders, closers + 2 branch middleware), current 5, report 7.

## Gate
- First full `scripts/gate`: backend FAIL (1 of 1395: CustomerModelTest cashier defaults — fixed), typecheck FAIL in
  `src/components/data/MoreFilters.tsx` (`list.moreFilters`) — NOT mine: another session is editing the same working
  tree (untracked `MoreFilters.tsx`, `moneyHeader.ts`, many toolbar files); `npx tsc -b` passes now that its keys
  landed. lint, test, build, format, bundle ok. Bundle: login 847 kB raw / 271 gzip (budget 850), home 978 / 331.
- Backend gate re-run after the fix (`scripts/gate backend`): ok, Pest 1395/1395, Pint/PHPCS/PHPStan clean.
- Frontend gate re-run (`scripts/gate frontend`): typecheck, lint, build, bundle ok (home 979 kB). test FAIL in
  AuditPage/CustomersPage/UsersList filter tests ("Unable to find … button "الفرع"") and format FAIL in
  `src/components/layout/BranchSwitcher.tsx` — both in files the other session is changing right now (filters moved
  into its new MoreFilters menu); none of them touched by this task. My own frontend change was checked on its own:
  `npx vitest run src/features/roles` 29/29, prettier clean on the files I touched.
- Commit `dbd8af7 feat(cash): shifts and drawer movements` — explicit paths; ar.json/en.json staged with only this
  task's keys (the index blob built from HEAD + my keys), so the other session's uncommitted keys stay unstaged.

## Decisions taken
1. Race outcome: a cash-out that waited for a close is refused `shift_not_open`, not `shift_closed`: OpenShiftLock
   looks the shift up by branch, and after the close there is none open. The invariant (never lands in a closed
   shift; a close counts a cash-out in flight) is proven. `shift_closed` is raised by CloseShift (closing twice) and by
   PostCashMovement if handed a closed shift. Cost if wrong: a test/message change only.
2. `PostCashMovement` source params are nullable (cash-outs have no source document) and it takes an optional
   trailing `$clientRef`; callers in later tasks are unaffected.
3. `client_ref` added to shifts (open) and cash-outs per the global idempotency constraint.
4. Report (`GET /shifts/{id}`) includes all of a shift's movements (a day's drawer) and `totals` per type computed
   from them; if shifts grow very large, page the movements later.
5. `/shifts/current` shows another cashier that the drawer is taken and by whom, without its money (keys absent).
6. Close audit severity `notice` when short, over or forced; `amount_minor` = difference (signed). Cash-out audit
   `amount_minor` is negative.
7. `/shifts/{id}` out of reach (another branch, or not held without `cash.view_all`) → 404.

## Not done / concerns
- No large-seed timing for the shift list (indexes `(branch_id, opened_at)` and `(branch_id, holder_id, opened_at)`
  cover both reaches); not measured.
- Shared working tree: ar.json/en.json also hold another session's uncommitted keys (`common.inMoney`,
  `list.moreFilters`); my commit stages only my own hunks of those files.
- Login first-load is 847/850 kB: the next tasks' translations will hit the budget (plan says feature namespaces
  loaded per route).
