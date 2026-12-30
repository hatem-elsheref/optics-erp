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

