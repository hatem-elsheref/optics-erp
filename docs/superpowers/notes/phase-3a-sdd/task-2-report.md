# Task 2 report — customer account (ledger, balance, opening balance, statement)

Status: DONE_WITH_CONCERNS (concerns are small and listed below). Commit `dc4b546` (base dbd8af7).

## What was built
- Migration `backend/database/migrations/tenant/2027_01_01_100200_create_customer_ledger.php`: `customers.balance`
  DECIMAL(14,2) default 0, `customers.opening_balance_set` bool, `customer_ledger` (supplier_ledger shape; covering index
  `customer_id, occurred_on, created_at, id, amount` from the start, plus `source_type, source_id`).
- `App\Modules\Sales` (registered in `bootstrap/providers.php`, routes under `api/customers`):
  - `Enums\CustomerLedgerType`: opening (either sign), invoice/payment_void/refund (+), payment/return (−).
  - `Models\CustomerLedgerEntry` (`Immutable`, shop-wide, no `BelongsToBranch`).
  - `Actions\PostCustomerEntry::handle(Customer $locked, CustomerLedgerType, string $amount, CarbonImmutable $on,
    ?string $branchId, string $sourceType, string $sourceId): CustomerLedgerEntry`. Same contract as PostSupplierEntry:
    needs a transaction and `Customer::lockForPosting()`, re-reads the balance under the lock, writes `balance_after`,
    syncs the instance. The balance is written by a query-builder update, so `updated_at` and the model hooks are left alone.
  - `Actions\SetCustomerOpeningBalance` + `Data\CustomerOpeningData`: once only, checked under the lock; an `opening`
    entry with no branch, source `customer`; audit `customer.opening_set {amount, occurred_on}`.
  - `Queries\CustomerStatement` (`read` = page + balances from one snapshot; `file` = CSV rows in one snapshot, at most
    10,000 rows counting brought-forward, then the cut-short line), `Queries\CustomerStatementNumbers` (sets `number`
    to null for now: invoices, payments and returns add their reads in Tasks 4–5), `Data\DateRange`,
    `Data\CustomerStatementPage`.
  - `Requests\CustomerOpeningRequest`, `Requests\CustomerStatementRequest`, `Resources\CustomerStatementLineResource`,
    `Resources\CustomerStatementCsv`, `Controllers\CustomerAccountController`, `routes/api.php`, `Provider.php`.
- `Customers\Models\Customer`: `lockForPosting()` / `isLockedForPosting()` (as Supplier), `balance` / `opening_balance_set`
  casts, defaults and docs (not fillable). `CustomerResource` now has `balance` and `opening_balance_set`.
- Lang: `export.customer_statement.types.*` (ar + en). backend/CLAUDE.md: new section "Customer account (Sales)".
- Arch tests: `CustomerLedgerEntry` added to the Immutable list; `customer_ledger` added to the tables allowed to be
  shop-wide in BranchScopeTest.

Routes (as the brief has them):
- `PUT /api/customers/{customer}/opening-balance` (customers.manage, `branch`)
- `GET /api/customers/{customer}/statement?from&to&page&per_page` (customers.view)
- `GET /api/customers/{customer}/statement.csv?from&to` (customers.view)

## Tests (backend/tests/Feature/Tenant/Sales, helpers in backend/tests/Support/sales.php)
- `CustomerOpeningTest`: 350.00 on 2026-12-01 → balance 350.00, an `opening` entry with no branch, audited; second time
  → 422 `opening_already_set`; negative opening after other entries; refusals (future date in Cairo, zero, −0, 3 places,
  too big, 1e3, missing, bad date); today accepted; 403 without customers.manage, `branch_required` without the header;
  a PATCH never sets balance or the flag; a new customer shows `balance 0.00`, `opening_balance_set false`.
- `CustomerStatementTest`: opening + same-day entries with a running balance, debit/credit sides, branch, source; date
  order, brought-forward with `from`, `to` closing, empty range, `date_format`; balance carried across pages; permission
  (403 for both reads without customers.view); CSV ar/en headers, brought-forward line, credit balance kept as a number;
  **query count pinned at 6 in all** (route customer, balance in the snapshot, opening sum, count, page, branches) and
  the same with 9 rows as with 1.
- `CustomerStatementFileTest`: 10,000-row cap with the cut-short marker (ar/en); a file that fits has no marker.
- `CustomerStatementSnapshotTest` (real transactions, second connection, group mysql): rows written by another
  connection after the opening sum do not get into the file.
- `PostCustomerEntryTest`: balance_after + maintained balance; stale instance, rolled-back savepoint; not locked, lock
  ended; wrong sign per type, zero, 3 places; opening takes either sign; rows immutable.
- Every write test ends with `expectCustomerLedgerConsistent()` (balance = Σ ledger = last balance_after).

Seen failing first: before any code, `php artisan test --compact tests/Feature/Tenant/Sales` →
`DatasetMissing` (the enum did not exist); the opening and statement files alone → 23 tests, 0 passed
("Expected response status code [200] but received 404", "Target class [App\Modules\Sales\Actions\PostCustomerEntry]
does not exist", "Failed asserting that null is identical to '0.00'").
Then: Sales + Arch 49/49 passing.

## Gate
`scripts/gate backend` (as the controller asked, not the whole gate): **ok, all green** — Pint passed, PHPCS 0 errors
(after two over-long lines were wrapped), PHPStan 0 errors, Pest 1433/1433 passing (38,880 assertions, 150 s).
I did not run the frontend side: another agent is editing it.

## Decisions
- Opening refused twice: **`opening_already_set`** on `amount`, following the supplier code (controller ruling), not
  the brief's `unique`.
- Routes kept **verbatim from the brief**: `PUT …/opening-balance` and `GET …/statement.csv`. The supplier ones are
  `POST …/opening-balance` and `GET …/statement/export`. The SPA (Tasks 9–10) must call the customer paths as written
  here. If you want them to match the supplier ones, it is a two-line change in `Sales/routes/api.php` plus the tests.
- Debit/credit for a customer are the **receivable** way round: `debit` = owes more (invoice, opening owed, refund,
  payment void), `credit` = owes less. It is the reverse of the supplier statement on purpose; written in CLAUDE.md.
- `refund` has sign + (cash paid back against a credit brings the balance back toward zero), as spec §6.6 implies with
  `return` for the full value and `refund` for the cash.
- `DateRange` is a small copy inside Sales rather than an import from Suppliers ("do not import Suppliers classes").
- The statement reads the maintained balance with `value('balance')` inside its snapshot transaction instead of
  `refresh()`. Cost: one narrower query.
- Tests live under `tests/Feature/Tenant/Sales` (tenant setup), not `tests/Feature/Sales` as the brief says.

## Concerns / open items
- The SPA has no audit label for `customer.opening_set` yet (frontend i18n `audit` events). It belongs to the customer
  account UI task (9/10).
- `PostCustomerEntry`'s "no transaction" guard and `lockForPosting`'s cannot be reached in tenant tests (every test runs
  inside a transaction), the same as the supplier ones. Only the "not locked / lock ended" paths are tested.
- No large-seed timing for the customer statement yet. It copies the supplier query, which was 4–8 ms on 200,000
  entries, and uses the same covering index. Not measured.
- `customers` list resource and sort have no balance. The brief asked only for the detail.

## Follow-up (controller ruling): routes match the supplier ones — commit `f7b489d`
- `PUT …/opening-balance` → **`POST /api/customers/{customer}/opening-balance`**; `GET …/statement.csv` →
  **`GET /api/customers/{customer}/statement/export`**. Changed in `Sales/routes/api.php` (route and comments), the four
  Sales test files, and backend/CLAUDE.md. The "Routes kept verbatim from the brief" decision above no longer holds.
- `scripts/gate backend`: ok, all green (Pint passed, PHPCS clean, PHPStan 0 errors, Pest 1433/1433).

## Fix wave (review of Task 2)
1. **Race test** `backend/tests/Feature/Tenant/Sales/CustomerLedgerConcurrencyTest.php` (group mysql, two connections,
   `twoLedgerConnections` / `onLedger` from tests/Support/suppliers.php). Four tests:
   - locking or posting outside a transaction throws;
   - over 5 rounds a second post waits for the first: `Customer::lockForPosting` itself times out while the first
     holds the lock, and balance = ledger sum after every round;
   - two openings at the same time → one entry (500.00), the other `opening_already_set`;
   - a transaction whose snapshot was taken before another committed an opening is still refused
     (`opening_already_set`, one entry).
   **Mutation check:** with `lockForUpdate()` taken out of `Customer::lockForPosting`, the first version of this file
   (the three cases the controller listed) still **passed**. `PostCustomerEntry`'s own locking read of the balance
   serialised the posts, and the second opening hit that wait and then the committed flag. So I added the
   "lockForPosting itself waits" assertion and the "older snapshot" opening case. Without the lock, **2 of 4 fail**
   ("QueryException not thrown"; "A second opening balance was accepted"). The lock is restored and
   `git diff` shows the model unchanged; with the lock, 4/4 pass.
2. **`DateRange`** moved to `App\Shared\Dates\DateRange` (git mv from Suppliers/Data). The Sales copy is deleted.
   Suppliers (StatementRequest, SupplierPurchasesRequest, SupplierStatement, SupplierPurchases) and Sales
   (CustomerStatement, CustomerStatementRequest) now import it from there. The statement query duplication is left
   as is (parked).
3. The `manyCustomerEntries` comment now says what `subMinutes` does: entries a minute apart, ending one minute before
   1 March, reaching back about a week. The export's query count is pinned at **4** (route customer, opening, lines,
   branches), the same with 11 lines as with 3. backend/CLAUDE.md updated (export pin, shared DateRange, race test).

Commit: `a02b633`. `scripts/gate backend`: ok, all green (Pint passed, PHPCS clean, PHPStan 0 errors, Pest 1438/1438).
