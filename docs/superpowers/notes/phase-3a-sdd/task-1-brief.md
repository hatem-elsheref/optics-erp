### Task 1: Cash drawer — shifts, movements, permissions

**Files:**
- Create: `backend/database/migrations/tenant/2026_12_31_100100_create_cash_shifts.php` (`cash_shifts`,
  `cash_movements`)
- Create: `backend/app/Modules/Cash/{Models/CashShift.php, Models/CashMovement.php, Enums/ShiftStatus.php,
  Enums/CashMovementType.php, Data/OpenShiftData.php, Data/CloseShiftData.php, Data/CashOutData.php,
  Actions/OpenShift.php, Actions/CloseShift.php, Actions/RecordCashOut.php, Actions/PostCashMovement.php,
  Support/OpenShiftLock.php, Queries/CurrentShift.php, Queries/ShowShift.php, Queries/ListShifts.php,
  Controllers/*, Requests/*, Resources/*, Policies/ShiftPolicy.php, routes/api.php, Provider.php}`
- Modify: `backend/app/Shared/Documents/DocumentNumber.php` (`shift`), `backend/app/Modules/Auth/Data/Permissions.php`
  (groups `sales`, `cash` + default roles), permission labels ar/en, `backend/CLAUDE.md`
- Test: `backend/tests/Feature/Cash/{ShiftTest.php, CashOutTest.php, ShiftRaceTest.php, ShiftQueryCountTest.php}`

**Interfaces:**
- Produces: `OpenShiftLock::forBranch(string $branchId): CashShift` — locks (`lockForUpdate`) and returns the open
  shift of the branch or throws `ApiError('shift', 'shift_not_open')`; must run inside a transaction; it is the
  "shift" step of the lock order and every later cash write calls it first after the sequence.
- Produces: `PostCashMovement::handle(CashShift $locked, CashMovementType $type, string $amount /* signed */,
  string $sourceType, string $sourceId, ?string $reason): CashMovement` — refuses `drawer_insufficient` when
  `expected + amount < 0`; maintains `cash_shifts.expected_cash` (opening float + movements).
- `CashMovementType`: `float`, `sale_payment`, `customer_payment`, `refund`, `expense`, `handover`,
  `supplier_payment`. Shift fields per spec §6.1 plus `holder_id` (= opener, owner answer §16.1).
- Permissions: group `sales` = `sales.create`, `sales.discount`, `sales.discount_unlimited`, `sales.price_override`,
  `sales.return`, `sales.defer_balance`; group `cash` = `cash.operate`, `cash.view_all`. Defaults for new shops:
  cashier += `sales.create`, `sales.discount`, `cash.operate`; owner all.
- Routes: `GET /cash/shifts` (cash.view_all, else only own), `GET /cash/shifts/current`, `POST /cash/shifts`
  (open, cash.operate), `GET /cash/shifts/{id}`, `POST /cash/shifts/{id}/close` (holder, or cash.view_all),
  `POST /cash/movements` (expense / hand-over, holder only, `amount` > 0, `reason` required).

- [ ] **Step 1: Write failing tests** — `ShiftTest`: opens with a float (`0.00` allowed) and a number
  `SH-CCC-2027-000001`; a second open in the branch → 422 `shift_already_open`; warehouse → `branch_not_shop`;
  close stores `expected_cash` = float + cash movements, `counted_cash`, `difference` = counted − expected (signed,
  e.g. `-15.50`); closing twice → `shift_closed`; non-holder without `cash.view_all` → 403 `shift_not_holder`;
  closed shift rows never change (Immutable). `CashOutTest`: expense 120.00 with reason lowers expected by 120.00;
  hand-over above expected → `drawer_insufficient`; no open shift → `shift_not_open`; audited. `ShiftRaceTest`
  (two MySQL connections): a cash-out and a close at once → the close's `expected_cash` includes the cash-out or the
  cash-out is refused `shift_closed`. `ShiftQueryCountTest`: pins for list, current, show.
- [ ] **Step 2: Run** `cd backend && php artisan test --compact tests/Feature/Cash` — Expected: FAIL (no routes).
- [ ] **Step 3: Implement** the migration (unique generated `open_branch` column per spec §6.1), models (closed
  shift Immutable), `OpenShiftLock`, `PostCashMovement`, `OpenShift` (writes a `float` movement only as the opening
  balance — `expected_cash` starts at the float, no movement row), `CloseShift`, `RecordCashOut`, queries,
  resources, routes, permissions, `DocumentNumber::shift(string $branchCode, int $year, int $n): string`.
- [ ] **Step 4: Run** the Cash tests and `composer check` — Expected: PASS, gate green.
- [ ] **Step 5: Commit** `feat(cash): shifts and drawer movements`

