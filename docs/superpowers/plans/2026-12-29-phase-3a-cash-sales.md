# Phase 3a — Cash drawer, sales invoice, payments and returns Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or
> superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A shop can open a shift, sell anything it stocks (plus service lines), take deposits and later payments,
return items, keep every customer's account, cash out and close the shift by counting — and print it all.

**Architecture:** Three new backend modules — `Cash` (shifts, drawer movements), `Sales` (invoices, customer payments,
returns, customer ledger) — reusing `MoveStock`, `AllocateDocumentNumber`, `ClientRef`, `RecordAudit` and the supplier
ledger/allocation pattern. One new frontend feature `sales` (sell screen, invoices, returns) and `cash` (drawer), plus
customer-page tabs inside `customers`. Lab-lens lines and job orders are part B (own plan).

**Tech Stack:** Laravel 13, Pest on MySQL, Larastan, Brick\Math; React 19, TanStack Query/Table, react-hook-form + zod,
Headless UI, i18next, Vitest + MSW.

**Spec:** `docs/superpowers/specs/2026-12-29-phase-3-sales-jobs-design.md` (§§ 1–12, rulings §14–§16). Phase 2 spec
for the patterns reused: `docs/superpowers/specs/2026-12-28-phase-2-catalog-stock-suppliers-design.md`.

## Global Constraints

- Money `DECIMAL(14,2)`, cost `DECIMAL(14,4)`, fixed-decimal strings in JSON, BigDecimal, half-up; prices include
  VAT; a line's VAT = `net_total × rate / (100 + rate)` rounded half-up to 2 places; invoice VAT = sum of line VAT.
- Header discount spread over lines by value exactly to the piaster: every line rounds down, the line with the largest
  value takes the remainder (same rule as goods receipts).
- Stock leaves only through `MoveStock` (`sale`, `sale_return`); never below zero; outbound allowed for archived items.
- Every ledger is append-only with a balance maintained under a row lock in the same transaction; a test proves
  balance = sum of ledger after every step.
- Lock order: sequence → shift → customer or supplier → invoice(s) → products (shared) → levels (variant order) →
  the party's other documents in id order. Deadlock retry `DB::transaction(..., attempts: 3)`.
- Every money/stock write takes `client_ref` (ULID per form mount) through `ClientRef::once`; a replay returns the
  first document with 200.
- Branch-scoped documents are written in the current branch only; warehouses refuse selling, shifts and returns with
  `branch_not_shop` (`RequireShop`); forms freeze the opened branch (`useOpenedBranch` + `OpenedInBanner`).
- Cash in or out (sale payment, customer payment, refund, expense, hand-over, supplier payment from the drawer) needs
  the branch's open shift: `shift_not_open`; a cash-out never takes the expected cash below zero:
  `drawer_insufficient`.
- Cost and margins omitted (key absent) without `costs.view`. Every write audited in its transaction.
- Numbers: shift `SH-<BRANCH>-YYYY-NNNNNN`, invoice `INV-…`, customer payment `CP-…`, return `RT-…` (branch + year
  sequences).
- New error codes (documented in `backend/CLAUDE.md`, translated in the SPA): `shift_not_open`, `shift_already_open`,
  `shift_closed`, `shift_not_holder`, `drawer_insufficient`, `customer_required_for_balance`, `discount_over_limit`,
  `price_override_forbidden`, `return_exceeds_sold`, `payment_not_voidable`, `no_credit`; reused `stock_insufficient`,
  `branch_not_shop`, `unique`.
- Frontend: files < ~200 lines, query keys from the factory (tenant + branch for branch data), no raw fetch, no
  underline, numbers in `dir="ltr"`, every string ar + en (feature namespaces loaded per route), skeletons, empty and
  error states, Clear filters last and disabled when nothing is set. Login first-load ≤ 850 kB raw (845 now).
- Tests first and seen failing; query counts pinned on every list/detail; reads < ~150 ms on a large seed.

## Review Focus

1. A double-clicked or retried "Post" on the sell screen, or a retried payment after a lost answer → exactly one
   invoice / payment (Task 4 test `a replayed post returns the first invoice`, Task 8 test `double Enter posts once`).
2. Closing the shift while a cash payment is being recorded → the payment either lands in that shift before close
   (and expected cash includes it) or is refused `shift_closed`; never a payment pointing at a closed shift
   (Task 1 race test `close and cash payment race`).
3. Two cashiers sell the last unit at the same second → one invoice, the other `stock_insufficient`, nothing else
   written (Task 4 race test `last unit sold twice`).
4. A discount on mixed VAT lines → line nets sum to the total, line VAT sums to the invoice VAT, no piaster lost
   (Task 3 test `spread and VAT are exact on 10,000 random carts`).
5. The cashier switches branch while a cart is open → the invoice posts to the opened branch's shift, or the banner's
   Start over clears it; never half of each (Task 8 test `branch switch keeps the opened branch`).

---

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

### Task 2: Customer account — ledger, balance, opening balance, statement

**Files:**
- Create: migration `2026_12_31_100200_create_customer_ledger.php` (`customers.balance DECIMAL(14,2) default 0`,
  `customers.opening_balance_set` bool, `customer_ledger`)
- Create: `backend/app/Modules/Sales/{Models/CustomerLedgerEntry.php, Enums/CustomerLedgerType.php,
  Actions/PostCustomerEntry.php, Actions/SetCustomerOpeningBalance.php, Data/CustomerOpeningData.php,
  Queries/CustomerStatement.php, Controllers/CustomerAccountController.php, Requests/*, Resources/*, routes/api.php,
  Provider.php}`
- Modify: `backend/app/Modules/Customers/Models/Customer.php` (`lockForPosting()` / `isLockedForPosting()` like
  `Supplier`), customer detail resource (`balance`)
- Test: `backend/tests/Feature/Sales/{CustomerOpeningTest.php, CustomerStatementTest.php}`

**Interfaces:**
- Produces: `PostCustomerEntry::handle(Customer $locked, CustomerLedgerType $type, string $amount /* signed, + the
  customer owes more */, CarbonImmutable $on, ?string $branchId, string $sourceType, string $sourceId):
  CustomerLedgerEntry` — same contract as `PostSupplierEntry` (inside a transaction, customer locked by
  `Customer::lockForPosting()`, re-reads the balance under the lock, writes `balance_after`).
- `CustomerLedgerType`: `opening`, `invoice`, `payment`, `payment_void`, `return`, `refund`.
- Routes: `PUT /customers/{id}/opening-balance` (customers.manage; once; amount may be negative = credit),
  `GET /customers/{id}/statement?from&to&page` (customers.view; brought-forward line, running balance) and
  `GET /customers/{id}/statement.csv` (cap and cut-short marker as the supplier CSV).

- [ ] **Step 1: Write failing tests** — opening 350.00 on 2026-12-01 → balance 350.00, ledger `opening`; second time
  → 422 `unique`; negative opening allowed; statement for a range returns brought-forward + rows with running
  balance; CSV in one snapshot; query counts pinned (statement ≤ 6 queries).
- [ ] **Step 2: Run** `php artisan test --compact tests/Feature/Sales` — Expected: FAIL.
- [ ] **Step 3: Implement** following the supplier ledger code (`PostSupplierEntry`, `SetOpeningBalance`,
  supplier `Statement` query) — copy the shape, not the module.
- [ ] **Step 4: Run** tests + `composer check` — PASS.
- [ ] **Step 5: Commit** `feat(sales): customer ledger and opening balance`

### Task 3: Invoice schema and pricing (pure)

**Files:**
- Create: migration `2026_12_31_100300_create_sales_invoices.php` (`sales_invoices`, `sales_invoice_lines` per spec
  §6.3, `client_ref` unique nullable)
- Create: `backend/app/Modules/Sales/{Models/SalesInvoice.php, Models/SalesInvoiceLine.php, Enums/InvoiceStatus.php,
  Enums/InvoiceLineType.php, Support/PriceInvoice.php, Data/PricedLine.php, Data/PricedInvoice.php}`
- Modify: `backend/app/Modules/Stock/Enums/MovementType.php` (`Sale = 'sale'` outbound, cost from the level;
  `SaleReturn = 'sale_return'` inbound with the given cost), its SPA labels, `Settings` default
  `sales.max_discount_percent = '10'`
- Test: `backend/tests/Unit/Sales/PriceInvoiceTest.php`, `backend/tests/Feature/Stock/SaleMovementTypeTest.php`

**Interfaces:**
- Produces: `PriceInvoice::handle(list<array{key:int, unitPrice:string, quantity:int, vatRate:string}> $lines,
  string $discount): PricedInvoice` — `PricedInvoice{subtotal, discount, vat, total, lines: list<PricedLine{key,
  gross, discountShare, netTotal, vat}>}`; throws `InvalidArgumentException` when the discount exceeds the subtotal.
  `InvoiceLineType`: `product`, `service` (part B adds `lens_order`). `InvoiceStatus`: `unpaid`, `partial`, `paid`,
  `returned`.

- [ ] **Step 1: Write failing tests** — two lines 1,450.00×1 (14 %) and 120.00×2 (0 %), discount 150.00 → shares
  128.70 and 21.30 (largest takes remainder), nets 1,321.30 and 218.70, VAT 162.26 and 0.00, total 1,540.00, vat
  162.26; zero discount → shares 0.00; discount > subtotal throws; property test `spread and VAT are exact on 10,000
  random carts` (seeded: sum of shares = discount, sum of nets = total, sum of line VAT = invoice VAT, every share
  ≥ 0); `sale` is outbound and takes the level's average as cost; `sale_return` inbound needs a cost.
- [ ] **Step 2: Run** `php artisan test --compact tests/Unit/Sales tests/Feature/Stock/SaleMovementTypeTest.php` —
  FAIL.
- [ ] **Step 3: Implement** with BigDecimal (scale 2, half-up for VAT, down for shares).
- [ ] **Step 4: Run** — PASS; `composer check` green.
- [ ] **Step 5: Commit** `feat(sales): invoice schema and exact pricing`

### Task 4: Post an invoice with payments; customer payments, allocation, void

**Files:**
- Create: migration `2026_12_31_100400_create_customer_payments.php` (`customer_payments`,
  `customer_payment_allocations`, method enum incl. `previous_system`)
- Create: `backend/app/Modules/Sales/{Models/CustomerPayment.php, Models/CustomerPaymentAllocation.php,
  Enums/CustomerPaymentMethod.php, Data/InvoiceData.php, Data/InvoiceLineData.php, Data/TenderData.php,
  Data/CustomerPaymentData.php, Actions/PostInvoice.php, Actions/RecordCustomerPayment.php,
  Actions/AllocateCustomerPayments.php, Actions/VoidCustomerPayment.php, Actions/RefundCredit.php,
  Controllers/InvoiceController.php, Controllers/CustomerPaymentController.php, Requests/*, Resources/*}`
- Modify: `DocumentNumber` (`invoice`, `customerPayment`), `backend/CLAUDE.md`
- Test: `backend/tests/Feature/Sales/{PostInvoiceTest.php, CustomerPaymentTest.php, VoidCustomerPaymentTest.php,
  RefundCreditTest.php, SalesRaceTest.php}`

**Interfaces:**
- Consumes: `OpenShiftLock`, `PostCashMovement` (Task 1), `PostCustomerEntry` (Task 2), `PriceInvoice` (Task 3),
  `MoveStock`, `AllocateDocumentNumber`, `ClientRef::once`.
- Produces: `PostInvoice::handle(InvoiceData $data, User $actor): SalesInvoice`; `InvoiceData{clientRef, customerId?,
  soldOn, discount, note?, lines: list<InvoiceLineData{type, variantId?, description?, quantity, unitPrice?}>,
  tenders: list<TenderData{method, amount, reference?}>}` (a missing `unitPrice` = catalog price; a different one
  needs `sales.price_override` → `price_override_forbidden`; discount above `max_discount_percent` of the subtotal
  needs `sales.discount_unlimited` → `discount_over_limit`; any discount needs `sales.discount`).
- Produces: `RecordCustomerPayment::handle(CustomerPaymentData $data, User $actor): CustomerPayment` (on an invoice or
  on account), `AllocateCustomerPayments::toInvoices(Customer $locked, ?string $invoiceId = null, ?string
  $fromPayment = null): void` (the given invoice first, then oldest open, credit applied automatically — spec §15.6),
  `VoidCustomerPayment::handle(CustomerPayment $p, string $reason, User $actor)` (only while its shift is the open
  one: else `payment_not_voidable`), `RefundCredit::handle(Customer, string $amount, string $clientRef, User)` (cash
  from the open shift, needs `sales.return`, refused `no_credit` above the credit).
- Routes: `POST /sales/invoices`, `POST /sales/payments`, `POST /sales/payments/{id}/void`,
  `POST /customers/{id}/refund-credit`. `previous_system` tenders need `settings.manage` and never touch the drawer.

- [ ] **Step 1: Write failing tests** — post a cart (frame + service) with a cash deposit 1,000.00 of total
  3,500.00 → number `INV-CCC-2027-000001`, status `partial`, paid 1,000.00, one `sale` movement at the average cost,
  customer balance 2,500.00 (ledger `invoice` +3,500.00, `payment` −1,000.00), drawer expected +1,000.00; card tender
  writes no cash movement but carries `shift_id`; walk-in with a balance → `customer_required_for_balance`; no shift →
  `shift_not_open`; warehouse → `branch_not_shop`; price override and discount rules with and without permissions;
  `unit_cost` key absent without `costs.view`; `a replayed post returns the first invoice` (same `client_ref` → 200,
  one invoice, one movement); later payment 2,500.00 → status `paid`; on-account payment allocates oldest first; a
  payment above what is owed leaves credit (negative balance) that the next invoice consumes automatically; void inside
  the open shift reverses ledger, allocation and cash; void after close → `payment_not_voidable`; refund credit 200.00
  cash → balance +200.00, drawer −200.00; `SalesRaceTest` (two connections): `last unit sold twice`, two payments on
  one invoice at once keep `paid` = sum of allocations.
- [ ] **Step 2: Run** `php artisan test --compact tests/Feature/Sales` — FAIL.
- [ ] **Step 3: Implement** in the lock order; one transaction per post (number, lines, moves, ledger, tenders,
  allocations, cash movements, audit).
- [ ] **Step 4: Run** — PASS; `composer check` green.
- [ ] **Step 5: Commit** `feat(sales): post invoices with payments; customer payments and allocation`

### Task 5: Returns

**Files:**
- Create: migration `2026_12_31_100500_create_sales_returns.php`; `backend/app/Modules/Sales/{Models/SalesReturn.php,
  Models/SalesReturnLine.php, Data/ReturnData.php, Data/ReturnLineData.php, Actions/RecordSalesReturn.php,
  Controllers/SalesReturnController.php, Requests/*, Resources/*}`; `DocumentNumber::salesReturn`
- Test: `backend/tests/Feature/Sales/{SalesReturnTest.php, SalesReturnRaceTest.php}`

**Interfaces:**
- Produces: `RecordSalesReturn::handle(ReturnData $data, User $actor): SalesReturn`; `ReturnData{clientRef,
  invoiceId, returnedOn, reason, refundMethod: 'cash'|'credit', lines: list<ReturnLineData{invoiceLineId,
  quantity}>}`. Value per unit = line `net_total / quantity` (the last unit takes the remainder so a full return equals
  the line exactly).
- Routes: `POST /sales/returns` (`sales.return`, the selling branch only), `GET /sales/returns/{id}`.

- [ ] **Step 1: Write failing tests** — return 1 frame of a paid invoice, cash → `sale_return` movement at the
  line's `unit_cost`, ledger `return` −value and `refund` +value, drawer −value, line `returned_quantity` 1, invoice
  `returned`; on a partly paid invoice the value first lowers what is owed (no cash out until owed = 0); `credit` →
  no cash, negative balance; quantity above returnable → `return_exceeds_sold`; other branch → 403; full return of
  every line → status `returned`, totals exact; replay → one return; race: two returns of the last returnable unit →
  one succeeds.
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement.** **Step 4: Run** — PASS, gate green.
- [ ] **Step 5: Commit** `feat(sales): returns with cash refund or credit`

### Task 6: Reads, supplier cash from the drawer, integrity

**Files:**
- Create: `backend/app/Modules/Sales/Queries/{ListInvoices.php, ShowInvoice.php, CustomerInvoices.php}`,
  `backend/tests/Feature/Sales/{InvoiceReadTest.php, SalesQueryCountTest.php}`,
  `backend/tests/Integrity/SalesMixedSequenceTest.php`, `backend/tests/Perf/SalesReadPerfTest.php`
- Modify: `backend/app/Modules/Suppliers/Actions/RecordPayment.php` + `PaymentData` (`fromDrawer: bool`; cash +
  fromDrawer → `OpenShiftLock` then supplier in the lock order, `supplier_payment` cash movement; warehouses and
  non-cash always false), `VoidPayment.php` (reverse the cash movement only while its shift is open, else
  `payment_not_voidable` for drawer payments), dashboard: `sales_today` and `open_shift` blocks (one query each)

**Interfaces:**
- Routes: `GET /sales/invoices?q&customer_id&status&from&to&page&per_page&sort` (q = number or customer name/mobile),
  `GET /sales/invoices/{id}` (lines, payments, returns, cost keys with `costs.view`),
  `GET /customers/{id}/invoices?open=1`.

- [ ] **Step 1: Write failing tests** — list filters and sort end with id; show includes payments and returns; query
  pins (list ≤ 5, show ≤ 8); supplier cash payment with `from_drawer` lowers the shift's expected, without it touches
  nothing, from a warehouse is forced off; `SalesMixedSequenceTest`: seeded 300 steps of open/close shift, sell, pay,
  void, return, refund credit, supplier payment from the drawer — after every step customer balances = ledger sums,
  invoice `paid` = allocations, stock levels = last movement, shift `expected_cash` = float + cash movements; perf on
  50,000 invoices: list and statement < 150 ms.
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement.** **Step 4: Run** — PASS, gate green.
- [ ] **Step 5: Commit** `feat(sales): invoice reads, drawer supplier payments, integrity test`

### Task 7: Drawer screens

**Files:**
- Create: `frontend/src/features/cash/{api.ts, hooks.ts, schema.ts, ShiftChip.tsx, OpenShiftDialog.tsx,
  ShiftPage.tsx, CashOutDialog.tsx, CloseShiftDialog.tsx, ShiftReport.tsx, routes.tsx, *.test.tsx}`,
  `frontend/src/i18n/features/cash.{ar,en}.json`
- Modify: `frontend/src/components/layout/Header.tsx` (the shift chip, lazy), `screens.ts`, `api/queryKeys.ts`
  (`cash: branchDomain('cash')`), `api/errors.ts` codes

**Interfaces:**
- Consumes: Task 1 routes. Produces: `useCurrentShift(branchId)` (query `queryKeys.cash(branchId).current()`), used by
  the sell screen to block posting without a shift.

- [ ] **Step 1: Write failing tests** — chip shows "No open shift · Open" or "Shift open since 09:12"; open dialog
  posts the float; cash-out requires a reason and shows `drawer_insufficient` under the amount; close dialog shows
  expected, counted, difference (U+2212 for shortages) and the report prints (`data-print`); non-holder sees the shift
  read-only; offline and server error states.
- [ ] **Step 2: Run** `npm test -- cash` — FAIL. **Step 3: Implement.** **Step 4: Run** — PASS; `scripts/gate
  frontend` green.
- [ ] **Step 5: Commit** `feat(frontend): cash drawer and shifts`

### Task 8: Sell screen

**Files:**
- Create: `frontend/src/features/sales/{api.ts, schema.ts, SellPage.tsx, CartLines.tsx, ServiceLineDialog.tsx,
  CustomerPicker.tsx, DiscountField.tsx, TendersPanel.tsx, useCart.ts, usePostInvoice.ts, routes.tsx, *.test.tsx}`,
  `frontend/src/i18n/features/sales.{ar,en}.json`
- Modify: `screens.ts` (Sell `/sales/new`, Invoices `/sales/invoices`), command palette action "New sale"

**Interfaces:**
- Consumes: `ScanLineEntry` (`branchId` prop), `useCurrentShift`, money helpers, `useOpenedBranch`, customer search.
- Cart math on the client is display only; the server prices the invoice.

- [ ] **Step 1: Write failing tests** — scan adds a line, scanning again adds 1; price edit hidden without
  `sales.price_override`; discount above the limit shows `discount_over_limit`; walk-in with remaining > 0 blocks Post
  with the customer prompt; no shift → Post disabled with "Open a shift"; `double Enter posts once` (one POST, same
  `client_ref` on retry after a network error); `branch switch keeps the opened branch`; leave-guard on a non-empty
  cart; after post: receipt print button and "New sale".
- [ ] **Step 2: Run** `npm test -- sales` — FAIL. **Step 3: Implement** (keyboard: Enter adds, F2 focuses payment,
  Esc clears with confirm; phones: one column, tenders in a bottom sheet). **Step 4: Run** — PASS, gate green.
- [ ] **Step 5: Commit** `feat(frontend): sell screen`

### Task 9: Invoices, invoice page, collect, return

**Files:**
- Create: `frontend/src/features/sales/{InvoicesPage.tsx, InvoicesTable.tsx, InvoicesToolbar.tsx, InvoicePage.tsx,
  CollectDialog.tsx, ReturnDialog.tsx, VoidCustomerPaymentDialog.tsx, *.test.tsx}`

- [ ] **Step 1: Write failing tests** — list with search, status and date filters (Clear filters last, disabled when
  none), pager; invoice page shows lines, payments, returns, remaining; Collect posts on that invoice; Return dialog
  caps each quantity at what is still returnable, picks cash/credit, shows the refund that will be paid; void visible
  only for payments of the open shift; cost columns absent without `costs.view`.
- [ ] **Step 2–4:** run FAIL → implement → PASS, gate green.
- [ ] **Step 5: Commit** `feat(frontend): invoices, collect and returns`

### Task 10: Customer account tabs, supplier "from drawer", printing, walk-through

**Files:**
- Create: `frontend/src/features/customers/{AccountTabs.tsx, StatementTab.tsx, InvoicesTab.tsx,
  CustomerOpeningDialog.tsx, RefundCreditDialog.tsx}`, `frontend/src/features/sales/print/{ThermalReceipt.tsx,
  InvoiceSheet.tsx, PrintInvoicePage.tsx}`
- Modify: `features/customers/CustomerPage.tsx` (tabs + balance badge + Collect), `features/suppliers/PaymentFields.tsx`
  (`from_drawer` switch, shown for cash in a shop with an open shift), Settings › Sales section: "Maximum discount %"
  (`settings.manage`, 0–100, saves `sales.max_discount_percent` through the existing settings endpoint)

- [ ] **Step 1: Write failing tests** — statement with running balance, print and CSV; invoices tab with open filter;
  opening balance once; refund credit only when balance < 0; supplier cash payment shows "From the drawer" on by
  default with an open shift and hidden in a warehouse; thermal receipt (80 mm, number, lines, VAT, paid, remaining,
  QR of the number) and A4/A5 invoice render from the invoice data with numbers in `dir="ltr"`.
- [ ] **Step 2–4:** run FAIL → implement → PASS; `scripts/gate` green; bundle numbers recorded.
- [ ] **Step 5: Browser walk-through** (desktop + 375, ar + en, light + dark, real/empty/error) of: open shift, sell
  with deposit, collect, return cash and credit, cash out, close with a shortage, print receipt/invoice/shift report,
  customer statement, supplier payment from the drawer. Fix what it shows.
- [ ] **Step 6: Commit** `feat(frontend): customer account, drawer supplier payments, printing`
