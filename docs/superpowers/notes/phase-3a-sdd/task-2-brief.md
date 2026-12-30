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

