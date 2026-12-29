# Phase 2b — Suppliers, purchases and transfers — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A shop keeps suppliers with a full account (opening balance, purchases, returns, payments, statement, history, last prices), receives goods into any branch, keeps stock in warehouses as well as shops with a shelf location per item, and moves stock between branches.

**Architecture:** A new tenant module `Suppliers` (suppliers, goods receipts, supplier returns, payments with allocations, the immutable supplier ledger and statement) plus additions to `Branches` (kind), `Stock` (shelf location and branch reorder override, transfers). `Stock\Actions\MoveStock` stays the only writer of stock; a new `Suppliers\Actions\PostSupplierEntry` is the only writer of `supplier_ledger` and `suppliers.balance`. Frontend adds `features/suppliers` (suppliers and their page), `features/purchases` (receipts and returns, menu "المشتريات") and transfers inside `features/stock`, all on the shared DataTable / toolbar / pager and `ScanLineEntry`.

**Tech Stack:** as Phase 2a (Laravel 13, stancl/tenancy, Pest on MySQL, Larastan 6; React 19, TS strict, Tailwind 4, shadcn, TanStack Query/Table, rhf + zod, i18next, Vitest + MSW). No new libraries.

**Spec:** `docs/superpowers/specs/2026-12-28-phase-2-catalog-stock-suppliers-design.md` — §7.7–7.12, §8–§12 for suppliers, §15 lead rulings, §16 owner answers (payment allocations replace `supplier_payments.goods_receipt_id`), §17 addendum (warehouse, shelf location, transfers, cleanup) override earlier sections. Phase 2a decisions are in `docs/superpowers/notes/2026-12-29-phase-2a-rulings-ledger.md` and the two CLAUDE.md files.

## Global Constraints
- Money `DECIMAL(14,2)`; unit and average cost `DECIMAL(14,4)`; fixed-decimal strings in JSON; `Brick\Math\BigDecimal` half-up (as 2a); frontend money is text through `@/lib/money`. Quantities `INT` in the units of §16.2.
- Numbers (inside the writing transaction, `AllocateDocumentNumber`): supplier `S-000001` shop-wide never resets (fixed year key, as variants); receipt `GRN-<BRANCH>-<YYYY>-000001` given at posting (drafts have none); supplier return `SR-<BRANCH>-<YYYY>-000001`; payment `SP-<BRANCH>-<YYYY>-000001`; transfer `TR-<FROM BRANCH>-<YYYY>-000001`. Year = the document's own date (`received_on`, `returned_on`, `paid_on`, sending day in Cairo).
- Document dates are the user's, never after today in Cairo (`date_in_future`), any past date allowed; movements' `occurred_at` = save time (§15.2).
- Immutable (`App\Shared\Database\Immutable`): `supplier_ledger`, posted receipt lines, supplier returns and lines, payments (only the void fields change, through their action), transfer lines. Drafts are editable and deletable.
- `supplier_ledger.amount` signed (+ the shop owes more): `opening` ±, `receipt` +total, `receipt_void` −total, `return` −total, `payment` −amount, `payment_void` +amount. `suppliers.balance` = sum of its ledger, maintained under the supplier row lock by `PostSupplierEntry` only.
- Stock effects through `MoveStock` only: posting a receipt `receipt` (cost = line cost after the header discount spread over lines by value, tax excluded, 4 places); voiding `receipt_void` (own cost); supplier return `supplier_return` (own cost, §15.3); transfers `transfer_out` (average), `transfer_in` (carried cost, weighed in), `transfer_cancel` (carried cost, weighed in). Archived variant/product: a receipt refuses it (`variant_archived` / `product_archived`, as 2a); a transfer receipt and cancel accept it (§17.3); outbound always allowed.
- Lock order everywhere: document sequence → supplier row (when the supplier balance changes) → product rows (shared) → `stock_levels` in variant id order → receipt rows in id order (allocations). Never the reverse.
- Payments: allocated to the supplier's posted receipts with something left, oldest `received_on` then number, or to the receipts picked; leftovers stay unallocated and are allocated to receipts posted later; void removes its allocations; voiding a receipt releases its allocations back to their payments. A linked supplier return lowers what is left on that receipt. Receipt status computed: `unpaid` | `partial` | `paid` (left = total − allocated − linked returns' totals).
- Branch kind (§17.1): `shop` | `warehouse`; prescription writes (and later sales) in a warehouse are `branch_not_shop` (422, field `branch`).
- Visibility (§15.1): a supplier's account is shop-wide: `suppliers.view` sees all branches' lines (each shows its branch), through explicit `acrossBranches()`. Writes happen only in the user's allowed branch (`X-Branch-Id`).
- Permissions: group `suppliers` = `suppliers.view`, `suppliers.manage`, `purchases.manage`, `supplier_payments.create`; `inventory` gains `stock.transfer`. Starter roles for new shops: storekeeper all of `inventory` and `suppliers` except `supplier_payments.create`. Entering a receipt's costs needs `purchases.manage`; costs elsewhere (stock value, average, transfer cost, last prices) only with `costs.view` — cost keys absent, not null. Supplier balances and statement amounts are money owed, not cost: visible with `suppliers.view`.
- New error codes (ar + en + `i18n.test.ts`, backend CLAUDE.md list): `branch_not_shop`, `not_draft`, `already_void`, `opening_already_set`, `cheque_fields_required`, `supplier_archived`, `receipt_has_returns`, `return_exceeds_receipt` (`params.available`), `allocation_exceeds` (`params.left`), `same_branch`, `branch_inactive`, `not_in_transit`, `lines_required` (exists).
- Audit (`RecordAudit`, same transaction): `supplier.created|updated|archived|restored|opening_set`, `receipt.created|updated|deleted|posted|voided`, `supplier_return.created`, `supplier_payment.created|voided`, `stock.level_updated`, `stock.transfer_sent|received|cancelled`, `branch.updated` carries `kind`. No phones unmasked.
- Lists: numbered pages (`PageList`), `?sort=`, `?q=`; CSV through `CsvDownload` (statement, receipts). Frontend: DataToolbar order search → filters → Clear filters last (always shown, disabled when empty); every input a translated placeholder; variant labels through `VariantLabel` / `isolatedName`; money and numbers `dir="ltr"` tabular; files < 200 lines; features do not import each other (shared types in `src/lib`); new screens one entry each in `screens.ts`.
- Performance is a constant: no N+1 (eager loads, grouped reads), bulk inserts for lines and movements, statement running balance by a window sum in SQL, indexes on every list filter. Each list/statement read stays under ~150 ms on the `perf` seed (extend `tests/Perf`).
- Commits end with a blank line then `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Stage explicit paths. Gates: backend `composer check`; frontend `npm run typecheck && npm run lint && npm test && npm run build && npm run format:check`. After a new tenant migration: `php artisan tenants:migrate`.

## Review Focus
1. Two payments to the same supplier saved at the same instant (and a payment racing a receipt posting): the balance equals the ledger sum, and allocations never exceed any receipt's total.
2. A receipt posted, then partly returned, then voided: the void is refused (`receipt_has_returns`); without returns the void restores stock and balance exactly, and payments linked to it become unallocated, not lost.
3. Header discount spread over lines must make Σ(line cost × qty) equal subtotal − discount to the piaster (rounding remainder on the last line), so the stock value matches what was paid.
4. A transfer sent from a branch the user may work in to one they may not: sending works, receiving is only for someone allowed in the destination; nobody can receive or cancel twice (two clicks, two people).
5. A warehouse as active branch: no prescription can be recorded there, customers still readable, and every stock/purchase screen works.

---

### Task 1: Cleanup before new screens (bundle, dashboard, 2a carry-overs)

**Files:** `frontend/vite.config.ts` (`build.rollupOptions.output.manualChunks`), lazy boundaries where a heavy module loads eagerly (find them with `npx vite-bundle-visualizer` or `rollup-plugin-visualizer` as a dev-only run, not committed); `backend/app/Modules/Dashboard/Queries/*` (one Query per block: tenant, attention, staff/branches, activity, today, branches_today, unassigned, password_requests, low_stock); `GetDashboard` only assembles; `frontend/src/features/catalog/useVariantColumns.tsx` / `useVariantActions.tsx`; `frontend/src/components/useScanEntry.ts`.

**Interfaces — Produces:** same `/api/dashboard` response byte for byte (existing tests unchanged and passing); `useScanEntry` counts a name-picked product whose variants are loading as pending.

- [ ] **Step 1: Write failing tests**
  - Dashboard: a query-count test for a full-permission reader (assert ≤ today's count, measured first and written in the test).
  - Variants tab: on an archived product the ⋮ menu offers no edit and no restore.
  - ScanLineEntry: pick a product by name, Save before its variants arrive → Save waits (pending true), then the line is in.
- [ ] **Step 2: Run** the three → FAIL (the query-count one passes already; keep it as the guard).
- [ ] **Step 3: Implement.** Bundle: record the main chunk size before; split vendor (react/router, tanstack, radix/headless, motion, i18n, date-fns/day-picker) and make sure only the shell and the first screen load eagerly; target main entry ≤ 500 KB raw. Dashboard: move each block's read into `Queries/<Block>.php`, keep the order of queries.
- [ ] **Step 4: Run** both gates → green; write the before/after bundle sizes in the commit message and backend/CLAUDE.md "Dashboard".
- [ ] **Step 5: Commit** `refactor: split the main bundle and the dashboard query; 2a carry-overs`.

### Task 2: Shop or warehouse, shelf location, branch reorder override

**Files:** migration `2026_12_30_100100_branch_kind_and_shelf.php` (`branches.kind` string(16) default `shop`; `stock_levels.location` string(40) nullable, indexed with `branch_id`); `Branches` request/resource/action (kind on create/edit, audit `branch.updated` with kind); `App\Shared\Branches\RequireShop` (guard used by prescription record/correct and attachments upload with a prescription); `Stock\Actions\UpdateStockLevel`, `Stock\Requests\UpdateStockLevelRequest`, route `PATCH /api/stock/levels/{variant}`; `BranchStock` (location column, `q` also matches location); `MeResource` branches carry `kind`. Frontend: branches form + table (kind), `BranchSwitcher` shows a warehouse icon, customers/prescriptions hide write buttons while a warehouse is active (`useActiveBranchKind()` in `@/lib`), stock table location column + "edit shelf & reorder point" sheet (`stock.adjust`).

**Interfaces — Produces:** `Branch::isWarehouse(): bool`; `RequireShop::check(): void` throws `ApiError` `branch_not_shop`; `UpdateStockLevel::handle(string $branchId, string $variantId, ?string $location, ?int $reorderPoint, array $present)` (only the keys sent change; creates a level at quantity 0 through `StockLevel::firstOrCreate` without touching quantity/avg).

- [ ] **Step 1: Write failing tests**
  - Creating a warehouse; `kind` other than shop/warehouse → `in`; `/auth/me` branches carry `kind`.
  - Recording a prescription with a warehouse active → 422 `branch_not_shop` (field `branch`); same in a shop works; customers list readable in a warehouse.
  - `PATCH /api/stock/levels/{variant}` sets location "درج 3" and reorder 4 in the current branch only; a variant never held there gets a level at 0; quantity/avg untouched; `expectStockConsistent()`; without `stock.adjust` 403; audit `stock.level_updated {before, after}`.
  - `/api/stock?q=درج` finds it; `reorder_point` in the list now the branch's.
  - Frontend: branches form saves kind; with a warehouse active the customer page has no "new prescription"; stock sheet saves shelf and shows it in the row.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** both gates → green; `tenants:migrate`.
- [ ] **Step 5: Commit** `feat(stock): warehouse branches, shelf location and branch reorder point`.

### Task 3: Suppliers, ledger and opening balance (backend)

**Files:** migration `2026_12_30_100200_create_suppliers.php` (`suppliers` §7.7 with `name_search`, `mobile_search`; `supplier_ledger` §7.11 with index `(supplier_id, occurred_on, created_at, id)`; `supplier_variant_prices` §7.12 PK `(supplier_id, variant_id)`); `app/Modules/Suppliers/{Provider, Models/{Supplier,SupplierLedgerEntry,SupplierVariantPrice}, Enums/LedgerType, Actions/{SaveSupplier,ArchiveSupplier,RestoreSupplier,SetOpeningBalance,PostSupplierEntry}, Queries/{ListSuppliers,ShowSupplier}, Requests, Resources, Policies/SupplierPolicy, Controllers, routes/api.php}`; permissions group `suppliers` + `stock.transfer` in `Permissions`, starter roles; morph keys `supplier`, `supplier_ledger`; `DocumentNumber::supplier/receipt/supplierReturn/payment/transfer`.

**Interfaces — Produces:**
- `PostSupplierEntry::handle(Supplier $lockedSupplier, LedgerType $type, string $amount /* signed */, CarbonImmutable $on, ?string $branchId, string $sourceType, string $sourceId): SupplierLedgerEntry` — inside a transaction with the supplier row already locked (`lockForUpdate`), else `LogicException`; writes the entry with `balance_after` and updates `suppliers.balance`.
- API: `GET /api/suppliers` (`suppliers.view`; `q` name folded/code prefix/phone digits as customers, `archived`, `sort` = `name` (default) | `-balance` ("owed most") | `last_activity`), `POST /api/suppliers`, `GET|PATCH /api/suppliers/{id}`, `POST .../archive|restore` (`suppliers.manage`; archive allowed with a balance, shown as a warning in the UI), `POST /api/suppliers/{id}/opening-balance {amount (signed, ≠ 0), occurred_on}` (`suppliers.manage`, once: `opening_already_set`).
- `SupplierResource`: `id, code, name, mobile, mobile_verified, phone_alt, address, tax_id, notes, balance, opening_balance_set, archived_at, last_activity_on`.

- [ ] **Step 1: Write failing tests**
  - Create (code `S-000001`, phones parsed, `phone_invalid`), update, archive/restore, list filters and sorts, `-balance` orders by owed most; permissions 403 per route.
  - Opening balance once (`opening_already_set`), dated in the past allowed, future `date_in_future`; balance = ledger sum.
  - `PostSupplierEntry` outside a transaction or with an unlocked supplier → `LogicException`; ledger rows immutable.
  - Concurrency (Review Focus 1, first half): two connections each post −100 on one supplier in a loop → balance equals ledger sum every round.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** `composer check` → green; `tenants:migrate`.
- [ ] **Step 5: Commit** `feat(suppliers): suppliers, immutable ledger and opening balance`.

### Task 4: Goods receipts — draft, post, void (backend)

**Files:** migration `2026_12_30_100300_create_goods_receipts.php` (§7.8 header and lines; `paid` maintained; index `(branch_id, status, received_on)`, `(supplier_id, status, received_on)`); `Suppliers/{Models/{GoodsReceipt,GoodsReceiptLine}, Enums/ReceiptStatus, Data/{ReceiptData,ReceiptLineData}, Actions/{SaveReceiptDraft,DeleteReceiptDraft,PostReceipt,VoidReceipt,AllocatePayments}, Support/SpreadDiscount, Queries/{ListReceipts,ShowReceipt}, ...}`; `MovementType` unchanged (types exist).

**Interfaces — Produces:**
- `SpreadDiscount::lines(list<{qty, unit_cost}> $lines, string $discount): list<string /* cost per unit after discount, 4 places */>` with Σ(cost × qty) = subtotal − discount exactly (the rounding remainder goes to the last line, spread per unit with 4 places; if it cannot be exact at 4 places, the last line takes the difference in its line total and the test asserts the piaster).
- `AllocatePayments::toReceipts(Supplier $locked, ?list<{receipt_id, amount}> $picked = null)` — allocates unallocated payment amounts oldest-first (or as picked), locks receipts in id order, updates `paid`; reused by Task 5.
- API (`purchases.manage`, `X-Branch-Id` on writes): `GET /api/receipts` (`suppliers.view`; current branch by default, `?all_branches=1` with allowed branches; `supplier_id, status, payment_status, q` (number, supplier invoice no), dates), `POST /api/receipts` (draft: `supplier_id, supplier_invoice_no?, supplier_invoice_date?, received_on, discount, tax, note, lines[{variant_id, quantity, unit_cost}]` ≤ 500 lines), `GET|PATCH|DELETE /api/receipts/{id}` (draft only: `not_draft`), `POST /api/receipts/{id}/post`, `POST /api/receipts/{id}/void {reason}`; `GET /api/suppliers/{id}/prices?variant_ids=` (`purchases.manage` or `costs.view`) for prefilling last prices.
- Post: number; `MoveStock` `receipt` per line at `SpreadDiscount` cost; `PostSupplierEntry` `receipt` +total; upsert `supplier_variant_prices`; `AllocatePayments` of any unallocated payments; archived supplier `supplier_archived`.
- Void: posted only (`already_void`, `not_draft` for drafts), refused when a supplier return links it (`receipt_has_returns`); `MoveStock` `receipt_void` at each line's cost (`stock_insufficient` names the line); `PostSupplierEntry` `receipt_void` −total; allocations released (payments keep their amounts unallocated, then `AllocatePayments` runs for other receipts).

- [ ] **Step 1: Write failing tests**
  - Draft create/edit/delete; edit after posting `not_draft`; totals `subtotal = Σ qty×unit_cost`, `total = subtotal − discount + tax`.
  - Post: stock up per line, average cost from discounted cost (Review Focus 3: 3 lines, discount 10.00 on odd values → Σ cost×qty = subtotal − discount to the piaster), balance + total, last price stored, number `GRN-…`, `expectStockConsistent()` and balance = ledger sum.
  - Archived variant on a line → `variant_archived` on `lines.<i>.variant_id`; archived supplier → `supplier_archived`; ordered lens → `product_ordered_no_stock`.
  - Void: restores stock and balance; with 2 of 5 already sold/adjusted out → `stock_insufficient` with `params.available`; twice → `already_void`.
  - A previous unallocated payment is allocated to the receipt when posted (paid, status `partial`/`paid`).
  - Cost keys absent in `GET /api/receipts/{id}` for `suppliers.view` without `costs.view`/`purchases.manage`.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** `composer check` → green; `tenants:migrate`.
- [ ] **Step 5: Commit** `feat(purchases): goods receipts with draft, posting, void and discount spread`.

### Task 5: Supplier returns, payments and allocations (backend)

**Files:** migration `2026_12_30_100400_create_returns_payments.php` (`supplier_returns` + lines §7.9; `supplier_payments` §7.10 without `goods_receipt_id`; `supplier_payment_allocations` §16.3 with unique `(payment_id, goods_receipt_id)`); `Suppliers/{Actions/{RecordSupplierReturn,RecordPayment,VoidPayment}, Queries/{OutstandingReceipts,ShowReturn,ShowPayment,ListPayments,ListReturns}, ...}`.

**Interfaces — Produces:**
- `POST /api/supplier-returns` (`purchases.manage`, `X-Branch-Id`) `{supplier_id, goods_receipt_id?, returned_on, reason, tax? (unlinked only), lines[{variant_id, quantity, unit_cost? (unlinked: default branch average; linked: prohibited, from the receipt line)}]}`; linked: each variant must be on the receipt and total returned ≤ received (`return_exceeds_receipt` `params.available`); value = line cost after discount × qty + proportional tax (§15.3); `MoveStock` `supplier_return` at that cost; ledger `return` −total; the receipt's left lowers.
- `POST /api/supplier-payments` (`supplier_payments.create`, `X-Branch-Id`) `{supplier_id, amount, method, reference?, cheque_no?, cheque_due_on?, paid_on, note?, allocations?[{receipt_id, amount}]}`: cheque needs both cheque fields (`cheque_fields_required`); picked allocations ≤ each receipt's left (`allocation_exceeds` `params.left`) and Σ ≤ amount; the rest auto-allocated oldest-first only when `allocations` is absent; ledger `payment` −amount; may exceed the balance (advance).
- `POST /api/supplier-payments/{id}/void {reason}`: removes allocations, ledger `payment_void` +amount, `already_void`.
- `GET /api/suppliers/{id}/outstanding` and `GET /api/receipts?payment_status=unpaid,partial` shop-wide oldest first (`suppliers.view`).

- [ ] **Step 1: Write failing tests**
  - Linked return of a whole receipt brings the balance back to its value before the receipt (tax proportional); partial return; over-return `return_exceeds_receipt`; unlinked return at the branch average; stock below zero refused; then voiding that receipt → `receipt_has_returns` (Review Focus 2).
  - Payment auto-allocation oldest-first across 3 receipts, picked allocations, leftover advance allocated to the next posted receipt; cheque without fields; void restores allocations and balance; receipt statuses unpaid/partial/paid.
  - Concurrency (Review Focus 1): parallel payments and a payment racing a posting → balance = ledger sum, Σ allocations per receipt ≤ total.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** `composer check` → green; `tenants:migrate`.
- [ ] **Step 5: Commit** `feat(suppliers): returns, payments with allocations, outstanding receipts`.

### Task 6: Statement, purchase history, prices, CSV (backend)

**Files:** `Suppliers/Queries/{SupplierStatement,SupplierPurchases,SupplierPrices}`, requests, resources, routes; `lang/*/export.php` headers; `tests/Perf` extended (2,000 suppliers, 200k ledger rows, 100k receipt lines).

**Interfaces — Produces:**
- `GET /api/suppliers/{id}/statement?from&to` (`suppliers.view`, paged, ordered `occurred_on, created_at, id`): opening line "balance before `from`", rows `{date, type, number, branch, debit, credit, balance}` with balance from a SQL window sum, closing balance = the maintained balance when `to` is open; `GET .../statement/export` CSV (no audit, 10,000 cap).
- `GET /api/suppliers/{id}/purchases?from&to&group=month|item`: totals per month, or per variant (quantity, value with `costs.view`/`purchases.manage`, last price, last date).
- `GET /api/suppliers/{id}/prices` (paged, `q`): variant, last unit cost, last received on.

- [ ] **Step 1: Write failing tests** — window balance equals stored `balance_after` order for same-day entries; `from` gives the right opening line; closing = `suppliers.balance`; lines from another branch visible with `suppliers.view` and labelled with their branch; cost keys absent without permission; CSV headers in Arabic and English; perf test timings under ~150 ms (group `perf`).
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** `composer check` → green.
- [ ] **Step 5: Commit** `feat(suppliers): statement with running balance, purchase history, last prices`.

### Task 7: Transfers between branches (backend)

**Files:** migration `2026_12_30_100500_create_stock_transfers.php` (§17.3; index `(from_branch_id, status, created_at)`, `(to_branch_id, status, created_at)`); `MovementType` + `transfer_out`, `transfer_in`, `transfer_cancel`; `Stock/{Models/{StockTransfer,StockTransferLine}, Enums/TransferStatus, Actions/{SendTransfer,ReceiveTransfer,CancelTransfer}, Queries/{ListTransfers,ShowTransfer}, ...}`; `BranchStock` adds `in_transit` per variant for the current branch (one grouped read); `VariantMovements::loadSources` + `MovementResource` arm for `stock_transfer`; morph key `stock_transfer`.

**Interfaces — Produces:** `POST /api/stock/transfers` (`stock.transfer`, `X-Branch-Id` = source) `{to_branch_id, note?, lines[{variant_id, quantity}]}` → 201 `status sent`; `same_branch`, `branch_inactive`, `stock_insufficient` per line. `POST /api/stock/transfers/{id}/receive` (`X-Branch-Id` = destination, else 404) and `/cancel` (source only) — both lock the transfer row first and refuse a non-`sent` one with `not_in_transit` (Review Focus 4). `GET /api/stock/transfers?direction=out|in&status=` (current branch), `GET /api/stock/transfers/{id}` (either branch allowed). Cost keys only with `costs.view`.

- [ ] **Step 1: Write failing tests** — send takes stock out at the average; receive brings it in at the carried cost and recomputes the destination average; cancel returns it to the source; two receives in parallel → one succeeds, the other `not_in_transit`; receiving without access to the destination → 404; archived variant received; `in_transit` on `/api/stock` for the destination; `expectStockConsistent()` in both branches; audit events.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** `composer check` → green; `tenants:migrate`.
- [ ] **Step 5: Commit** `feat(stock): transfers between branches with send, receive and cancel`.

### Task 8: Suppliers screens (frontend)

**Files:** `src/features/suppliers/*` (`SuppliersPage` list with balance column and "owed most" sort, `SupplierForm` sheet, `SupplierPage` tabs: overview (balance, outstanding receipts, quick actions), statement (date range, print, CSV), purchases (by month / by item), payments, returns, prices; `OpeningBalanceDialog`, `PaymentDialog` (amount prefilled with the balance, method, cheque fields, optional receipt picks with left per receipt)); `src/lib/suppliers.ts` (types, `useAllSuppliers` for pickers); `screens.ts` entry `suppliers` (`suppliers.view`); i18n; audit labels for the new events.

- [ ] **Step 1: Write failing tests** — list filters (Clear last, disabled when empty), sort owed most, archive confirm + Undo; supplier page tabs render server data; statement opening/closing lines and CSV call; payment dialog: cheque fields required, picked allocations over the left show `allocation_exceeds` on the row, success invalidates supplier, receipts and statement; opening balance once; permissions hide actions; placeholders test covers new inputs.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** (money via `@/lib/money`, `dir="ltr"` amounts, statement print like the exam card's `@page` pattern inside the shell's print view).
- [ ] **Step 4: Run** frontend gate → green.
- [ ] **Step 5: Commit** `feat(frontend): suppliers, statement, payments and opening balance`.

### Task 9: Purchases screens — receipts and returns (frontend)

**Files:** `src/features/purchases/*` (`ReceiptsPage` "المشتريات" with status / payment status / supplier / dates filters and `all_branches` for allowed readers; `ReceiptFormPage` `/purchases/new`, `/purchases/:id/edit` (draft): supplier Combobox, invoice no/date, `ScanLineEntry` lines (repeat scan +1), last price prefilled from `/prices`, cost per line, discount and tax, totals, sticky footer Save draft / Post, `LeaveGuard`; unknown barcode → quick-create dialog for `products.manage` (§15.6) else a message; `ReceiptPage` (lines, status, payments, returns, Void with reason, Print labels for its lines with quantity = received, Return to supplier); `SupplierReturnFormPage` (from a receipt prefilled, or blank)); `screens.ts` entry `purchases` (`purchases.manage` or `suppliers.view`); shelf location beside each line.

- [ ] **Step 1: Write failing tests** — scan twice → qty 2; last price prefilled; totals with discount/tax; post → navigates to the receipt with its number; server `lines.<i>.*` errors on the right line (`variant_archived`, `stock_insufficient` on void); Save waits while a scan is pending; quick-create only with `products.manage`; return from a receipt caps quantities and shows `return_exceeds_receipt`; cost inputs present with `purchases.manage` only; labels link carries the receipt's lines.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** frontend gate → green.
- [ ] **Step 5: Commit** `feat(frontend): purchases — receipts, posting, void and supplier returns`.

### Task 10: Transfers screens and the final browser check (frontend)

**Files:** `src/features/stock/{TransfersPage,TransferFormPage,TransferPage}.tsx` + hooks (`/stock/transfers` with out/in tabs and status; send form with destination picker (active branches except the current, warehouses marked) and `ScanLineEntry`; transfer page with Receive (destination) / Cancel (source) confirmations); stock table "in transit" column for the destination; `screens.ts`/stock page link; home attention chip `transfers_incoming {count}` only if the dashboard sends it (add it in the backend dashboard Query from Task 1: incoming `sent` transfers to the current branch, `stock.transfer`).

- [ ] **Step 1: Write failing tests** — send from the current branch, destination cannot be the same; receive and cancel buttons by side; double click receive sends once; `not_in_transit` toast after someone else received; in-transit column; home chip when the dashboard sends the count.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** both gates → green.
- [ ] **Step 5: Commit** `feat(frontend): transfers between branches and incoming transfers on home`.
