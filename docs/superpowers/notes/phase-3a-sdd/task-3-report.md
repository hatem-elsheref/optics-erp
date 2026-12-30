# Task 3 report — invoice schema and exact pricing

## Built
- Migration `backend/database/migrations/tenant/2027_01_01_100300_create_sales_invoices.php` (controller ruling's
  name, not the brief's 2026_12_31): `sales_invoices` (branch, number unique, customer nullable, shift → cash_shifts,
  sold_on, sold_by, subtotal/discount/vat/total/paid/returned DECIMAL(14,2), status, note, client_ref unique nullable,
  timestamps; indexes (branch_id, sold_on), (customer_id, status, sold_on), shift_id) and `sales_invoice_lines` (every
  §6.3 column: type, variant_id, product_id (part B lens order, nullable FK now so part B needs no alter), description,
  quantity, unit_price, price_overridden, discount_share, net_total, vat_rate DECIMAL(5,2), vat, unit_cost
  DECIMAL(14,4) nullable, returned_quantity; index variant_id).
- `App\Modules\Sales\Models\SalesInvoice` (BelongsToBranch; after insert only `paid`, `returned`, `status` may change;
  delete refused) and `SalesInvoiceLine` (only `returned_quantity` may change; delete refused). Guards follow the
  `CashShift` pattern (`LogicException('immutable')`).
- Enums `InvoiceStatus` (unpaid, partial, paid, returned), `InvoiceLineType` (product, service).
- `Sales\Support\PriceInvoice::handle(list<{key,unitPrice,quantity,vatRate}>, discount): PricedInvoice` (static, like
  `SpreadDiscount`), `Data\PricedLine{key, gross, discountShare, netTotal, vat}`, `Data\PricedInvoice{subtotal,
  discount, vat, total, lines}`. BigDecimal, 2 places, shares rounded down, carrier (largest gross, first of ties)
  takes the remainder, VAT half up per line, invoice VAT = Σ line VAT.
- `Stock\Enums\MovementType`: `Sale = 'sale'` (outbound, average cost, no cost needed) and `SaleReturn =
  'sale_return'` (inbound, `needsCost`, `takesArchived`). `Move` docblock updated. SPA: `MOVEMENT_TYPES` + ar/en
  `catalog.movements.types.sale` ("بيع" / "Sale") and `sale_return` ("مرتجع بيع" / "Customer return").
- `App\Shared\Settings\Settings::SALES_MAX_DISCOUNT_PERCENT = 'sales.max_discount_percent'`, string, default `'10'`,
  tenant-editable with ability `manage-settings` (same as the existing keys).
- `backend/CLAUDE.md`: movement-type lists updated; new section "Sales invoices (schema and pricing)".

## Tests (seen failing first)
- First run before any code: `tests/Unit/Sales` + `SaleMovementTypeTest` → 20 tests, 0 passed (`Class
  "App\Modules\Sales\Support\PriceInvoice" not found`, `Undefined constant MovementType::Sale`).
  `SalesSettingsTest` → failed `Undefined constant Settings::SALES_MAX_DISCOUNT_PERCENT`. `SalesInvoiceModelTest` →
  5 failed `Class ... not found`.
- `backend/tests/Unit/Sales/PriceInvoiceTest.php` (15 tests incl. datasets): the brief's example (shares 128.70 /
  21.30, nets 1,321.30 / 218.70, VAT 162.26 / 0.00, total 1,540.00, vat 162.26), zero discount, ties, near-100 %
  discount, discount = subtotal, free line, discount > subtotal throws, invalid inputs throw, empty cart throws, and
  `spread and VAT are exact on 10,000 random carts` (seeded 20261230; 1–8 lines, rates 0/5/14, 10 % of carts at
  100 % or within 0.09 of the subtotal; checks Σ shares = discount, Σ nets = total, Σ line VAT = vat, Σ gross =
  subtotal, each line VAT recomputed, every share and net ≥ 0, keys kept).
- `backend/tests/Feature/Tenant/Stock/SaleMovementTypeTest.php` (5): sale outbound at the average leaving it unchanged;
  never below zero; archived item still sold; sale_return needs a cost (Move throws without), comes in at it and is
  weighed into the average; archived item still taken back. (Path under `Feature/Tenant/Stock`, where the tenant setup
  lives, not the brief's `Feature/Stock`.)
- `backend/tests/Feature/Tenant/Sales/SalesInvoiceModelTest.php` (5) and `SalesSettingsTest.php` (1): casts, relations,
  maintained-only updates, refused updates/deletes, client_ref and number unique, enum values; the setting's default.
- `MoveStockTest` "says which ways an archived item may still move" extended with `sale`, `sale_return`.
- Frontend: `npm run typecheck` clean; `npx vitest run src/features/catalog` 8 files / 58 tests passed (MovementsTab
  test checks every type has ar+en labels); Prettier check clean on the three files.

## Gate
`COMPOSER_PROCESS_TIMEOUT=900 scripts/gate backend` → `ok backend (181s)`, `gate: all green` (Pint, PHPCS, PHPStan,
Pest on MySQL). First two gate runs failed on Pint fixers and two PHPCS line lengths in my files; fixed, then green.
Pre-commit hook passed (Pint, Prettier). Commit `4c077da` on `phase-3a-cash-sales`. Frontend gate not run in full
(only typecheck + catalog vitest + prettier, as instructed).

## Decisions
1. **Carrier overflow (deviation from the plain rule, only at near-100 % discounts).** Rounding the other lines'
   shares down leaves each up to 0.01 of net; when the discount is nearly the whole subtotal the carrier's remainder can
   exceed its gross (e.g. 100.00 + 99.99 + 99.99, discount 299.97 → carrier share 100.01, net −0.01). PriceInvoice then
   caps the carrier at its gross and hands the excess to the other lines in order, each up to its own gross. Normal
   carts are unchanged (largest line takes the remainder). Cost if wrong: none for totals; only which line holds a
   piaster of discount in that edge case. Test: "never takes a line below zero when nearly everything is off".
2. **`sale_return` takes archived items** (`takesArchived` true): the goods were the shop's and were sold; refusing a
   customer's return because the product was archived since would strand the return. Mirrors transfer_in/cancel.
   Cost if wrong: one enum line.
3. PriceInvoice validates its own inputs (≤ 2 places money, quantity ≥ 1, rate ≥ 0, ≥ 1 line) with
   `InvalidArgumentException`; callers (Task 4's request) must validate first so users never reach it.
4. `product_id` on lines added now (nullable, part B's lens_order) as spec §6.3 lists it.
5. No `gross` column on lines (spec lists none): gross = unit_price × quantity, recomputable.

## Hand-offs / concerns for Task 4
- `Stock\Queries\VariantMovements` resolves source documents per `source_type` (`$sources[$movement->source_type]`):
  once `sale` movements are written with source `sales_invoice` (and `sale_return` with the return's source type), that
  query and the SPA's `SourceType` need those kinds, or the movements tab will fail on an unknown source. Not done here
  (no such movements exist yet).
- The settings Gate ability `manage-settings` is not defined anywhere (pre-existing for app.* keys); Task 10's editor
  must authorize with `settings.manage` or define the ability.
