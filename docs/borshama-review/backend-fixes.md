# Borshama backend — fix brief (goal: 7/10 → 10/10)

Scope: `backend/` of the Borshama repo (Laravel 13, PHP 8.3, Pest, Larastan L6, Pint).
Source: an automated read-only review on 2026-12-27. Every finding below carries the file:line the reviewer cited — **verify each one against the current code before changing anything**; skip and report any that no longer hold.

## Ground rules
- Borshama is a **single-branch, local-server** product (see `PRODUCT.md`, `docs/specs/` decisions D1–D64). Don't "fix" deliberate decisions — if a finding contradicts a recorded decision, stop and report it instead.
- Behaviour-preserving refactors: the full Pest suite must be green **before** and **after** each item. No feature changes unless the item says so.
- One item = one commit (or one PR), in the order below.
- Keep `tests/Arch/ModulePatternTest.php` passing; extend it where an item adds a new rule.
- Done for every item: `composer check` (pint --test, phpstan, pest) passes.

## What is already good (do not regress)
Arch tests enforcing thin controllers/transactions/response envelope; FormRequest `authorize()` → Policy; ULIDs; money in minor units + basis points; append-only `stock_movements` + batches with FEFO and row locks; idempotency key + unique index + race re-read in `CreateSale`; optimistic locking on revisions; `Model::shouldBeStrict()`; PHPStan L6 with no baseline.

---

## P1 — Correctness and test trust

### 1. Get a fully green, reproducible test run
- Investigate the non-sandbox failures the reviewer could not explain:
  - `InstallLicenseTest` → "strict_types must be first statement" in `../tools/license/issue.php` (likely a real bug: something before `declare(strict_types=1)`).
  - Two 422s in `Dictionary/UploadAnyFileTest`.
  - An assertion `null !== 'WHOLE'` (find the test).
- Make tests write only to Laravel's fake disks / `storage/framework/testing` and clean up after themselves.
- **Done:** `php artisan test` is 100% green on a clean checkout, twice in a row.

### 2. Run the suite against MySQL, not only SQLite
- `phpunit.xml` uses SQLite in-memory, so `lockForUpdate`, MySQL error 3988 mapping and `ClockFreeMySqlGrammar` are never exercised.
- Add a MySQL test configuration (e.g. `phpunit.mysql.xml` or env switch + `composer test:mysql`) and, if CI exists, a MySQL job.
- Add at least one concurrency test for selling the last units of a batch from two requests.
- **Done:** the full suite passes on MySQL 8; the concurrency test fails if the batch lock in `CreateSale.php:404-463` is removed.

### 3. Correctness must not depend only on the global write lock
- `Shared/Http/Middleware/SerializeWrites.php:36` takes `Cache::lock('ledger')` on every non-GET request, and `OncePerRequest` relies on it.
- For a single local server this is acceptable as a safety net — **keep it** unless a decision says otherwise — but every stock/money write path must also be correct on its own (row locks `FOR UPDATE` on batch/product rows, unique constraints).
- Audit the write Actions (Sales, Purchasing, Inventory, Transfer, Treasury) for paths that are only safe because of the global lock; add row locking there.
- Document in the middleware docblock that it is a safety net, not the guarantee.
- **Done:** with `SerializeWrites` disabled in a test, the concurrency tests from item 2 still pass.

### 4. Invoice numbering
- `CreateSale.php:275` uses `max('number')+1` under `lockForUpdate`. Replace with a `document_sequences` table (per document type + branch code), incremented with a row lock in the same transaction.
- **Done:** no `max(...)+1` numbering remains; gaps/duplicates test passes on MySQL.

### 5. Decision needed — invoice revisions (do not implement without the owner)
- `ReviseSale.php:62-66` deletes lines and payments and re-sells under the same number (snapshot kept in `SaleRevision`).
- Egypt's ETA e-receipt requires issued receipts to be immutable, corrected by credit/debit notes.
- **Action:** write a short note (options + impact) for the product owner. Don't change behaviour.

---

## P2 — Design quality

### 6. Break up `Sales/Actions/CreateSale.php`
- 491 lines, 13 constructor deps on one line (`:48`), `sell()` ~180 lines (`:82-260`), input is `array<string,mixed>`.
- Introduce a typed readonly `SaleData` (+ line/payment DTOs), as in `Catalog/Data/ProductData.php`; FormRequest → `SaleData::fromRequest()`.
- Extract collaborators: pricing/discount, credit & loyalty, insurance share, batch allocation (FEFO), posting (movements + treasury), numbering. `CreateSale` becomes a short orchestrator.
- Apply the same to `ReviseSale` where it shares logic.
- Add an Arch rule: Actions under `app/Modules/*/Actions` stay under ~200 lines and do not take raw `array $input` for writes (allow-list exceptions explicitly).
- **Done:** no file in `Sales/Actions` above ~200 lines; all Sales tests unchanged and green.

### 7. Documented error contract
- Validation messages carry codes + args, e.g. `['over_max','20']` (`CreateSale.php:113`), mixed with Laravel's human messages.
- Define one envelope, e.g. `{ "message": "...", "errors": { "field": [{ "code": "over_max", "params": { "max": 20 } }] } }`, document it in `docs/contracts/`, and make all modules use it via a shared helper / exception renderer.
- Coordinate with the frontend brief (it will map these codes to fields and translations).
- **Done:** Arch or feature test asserts the shape for a 422 from at least Sales, Catalog and Purchasing.

### 8. Lighter list payloads
- `Sales/Queries/ListSales.php:19` eager-loads every line, product, dosage form and route (archived lines included) per page.
- Use a summary resource for the list (totals, counts, customer, cashier) and load lines only on show.
- Check the other `List*` queries for the same pattern.
- **Done:** list endpoint query count and payload size reduced; a test pins the query count.

### 9. Small cleanups
- `Auth/Models/User.php:66-80` `hasPermission()` rebuilds the permission list each call — memoize per request.
- Settings: 10 near-identical `Read*` queries — consider one `ReadSettings` with a typed group parameter (optional; only if it removes real duplication).

---

## P3 — Consistency and style

### 10. Line length and formatting
- Many lines are 300–600 chars. Add a line-length rule (PHP-CS-Fixer/Pint rule set or a PHPCS sniff, ~140 chars) to `composer lint` and reformat.

### 11. Route-file convention
- `Sales/routes/api.php` doesn't follow the START/END section convention in `.cursor/rules/api-routes.mdc`. Fix it and check all modules' route files.

### 12. Test helpers
- Global functions declared inside test files (`tests/Feature/Sales/SaleTest.php:13-37`) risk name collisions. Move them to `tests/Pest.php` / a `tests/Support` namespace or Pest datasets.

### 13. Migration dates
- Migrations are dated 2027 (future). **Do not rename migrations that already ran on any pharmacy's database.** Just make new migrations use the real date from now on, and note it in `CLAUDE.md`.

### 14. Comments
- Docblocks are long prose. Trim to the "why" in new and touched code; don't mass-rewrite.

---

## Definition of 10/10
- `composer check` green locally, suite green on SQLite **and** MySQL, with concurrency tests.
- No stock/money path relies solely on the global lock; numbering via sequence table.
- No god-actions; typed DTOs on every write Action; Arch tests enforce it.
- One documented error envelope.
- Line-length enforced; route and test conventions consistent.
- Open decision on invoice revisions written up for the owner.

Report back: per item — done / skipped (why) / needs decision, plus final `composer check` output.
