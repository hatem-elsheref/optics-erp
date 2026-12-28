# Phase 2a — Catalog and stock — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A shop can build its catalog (frames, sunglasses, spectacle lenses, contact lenses, solutions, accessories) with variants, barcodes and labels, and keep stock per branch with an immutable movement history, opening stock and adjustments — never below zero.

**Architecture:** Two new tenant modules in the Phase 0/1 style: `Catalog` (brands, products, variants, barcodes) shop-wide, and `Stock` (levels, movements, adjustments) branch-scoped through `BelongsToBranch`. `Stock\Actions\MoveStock` is the only writer of `stock_movements` and `stock_levels` (Phase 2b receipts/returns and Phase 4 sales call it). Frontend adds `features/catalog` and `features/stock` on the shared DataTable / toolbar / pager, a scanner-first line entry reused by 2b, and a labels print route.

**Tech Stack:** Laravel 13, stancl/tenancy, Sanctum SPA, Pest on MySQL, Larastan 6; React 19, TS strict, Tailwind 4, shadcn/radix, TanStack Query/Table, rhf + zod, i18next, Vitest + MSW; `jsbarcode` (MIT) for label barcodes.

**Spec:** `docs/superpowers/specs/2026-12-28-phase-2-catalog-stock-suppliers-design.md` — §15 lead rulings and §16 owner answers override earlier sections. This plan covers part 2a (catalog + stock); suppliers, receipts, returns, payments are part 2b (own plan).

## Global Constraints
- Product kinds: `frame`, `sunglasses`, `spectacle_lens`, `contact_lens`, `solution`, `accessory`. `stock_mode`: `stocked` | `ordered`; only `spectacle_lens` may be `ordered`; an `ordered` product has no variants and no stock.
- Prices include VAT (§16.1): `price` `DECIMAL(14,2)` is the shelf price; `vat_rate` `DECIMAL(5,2)` default `14.00`; `eta_item_code` nullable; `unit` default `EA`.
- Units (§16.2): stocked spectacle lens counted per single lens, `price` per pair; contact lens counted and priced per box (`pack_size` informational); frames/solutions/accessories per piece. Quantities are `INT`.
- Money `DECIMAL(14,2)`; unit/average cost `DECIMAL(14,4)`; optical powers use the Phase 1 ranges and steps (SPH −30..+30 step 0.25, CYL −10..+10 step 0.25 non-zero, AXIS 1..180 integer required with CYL, ADD +0.50..+4.00 step 0.25, BC 7.00..10.00 step 0.05, DIA 12.0..16.0 step 0.1) returned as fixed-decimal strings. No floats anywhere in money, cost or power (backend `bcmath`/integer units; frontend text + whole units like `optical.ts`).
- Numbers: product `P-<YYYY>-<000000>` shop-wide per year; variant SKU `V-<0000000>` shop-wide, never resets (use a fixed year key, e.g. `AllocateDocumentNumber::handle('variant', <fixed 2000-01-01>, true)`); adjustment `ADJ-<BRANCHCODE>-<YYYY>-<000000>` per branch per year. Allocated inside the writing transaction.
- Generated barcode: EAN-13, prefix `2`, 11 digits from a shop-wide never-resetting sequence (`barcode` type), check digit; `barcode_source` `generated`; supplier barcodes stored as given (digits, 8–14) with `barcode_source` `supplier`; barcode unique per shop.
- Variant uniqueness: `(product_id, signature)` unique; signature = kind attributes joined in a fixed order (frame: `color_code|color_name|eye_size|bridge|temple`; lens: `sph|cyl|axis|add`; contact: `sph|cyl|axis|add|bc|dia`; solution/accessory: `variant_label`), values normalised (trim, fixed decimals, lowercase).
- Power grid generation: at most 1,000 new variants per call (`grid_too_large`); existing signatures are skipped and counted, not errors.
- Stock: `stock_levels.quantity >= 0` always (DB CHECK + lock); movements and adjustments immutable (`App\Shared\Database\Immutable`); `occurred_at` = save time; document date (`adjusted_on`) never in the future (§15.2).
- Average cost (§7.5, §15.4): inbound with cost → `avg = (q·avg + n·c)/(q + n)` to 4 places; outbound carrying the average leaves it unchanged; outbound carrying its own cost (2b returns/voids) → `avg = (q·avg − n·c)/(q − n)`, kept when quantity hits 0, clamped at 0.
- Permissions (§8): group `inventory` = `products.view`, `products.manage`, `stock.adjust`, `costs.view`. Starter roles for new shops: storekeeper gets all four; cashier, optometrist, lab_technician get `products.view`. Cost fields (`avg_cost`, `unit_cost`, `value`, `avg_cost_after`) are absent from responses without `costs.view` — not null, absent.
- Branch rules as Phase 0: stock reads default to the current branch; reading other branches needs them in the user's allowed list (or `branches.all`) and goes through an explicit `acrossBranches()` in a Query.
- Lists: `page`, `per_page` ∈ 10/15/25/50/100, `PageList` meta; error envelope `{message, errors:{field:[{code,params}]}}`. New codes (ar+en+`i18n.test.ts`): `stock_insufficient`, `variant_duplicate`, `barcode_taken`, `grid_too_large`, `product_ordered_no_stock`, `product_archived`, `date_in_future`.
- Audit every write (`RecordAudit`): `product.created|updated|archived|restored`, `variant.created|updated|archived`, `variants.generated` (count), `barcodes.generated` (count), `stock.adjusted` (number, reason, line count). Costs may appear in audit data; no phones.
- UI: DESIGN.md — toolbar search → filters → Clear filters last (always shown, disabled when none); every input has a translated placeholder; optical values `dir="ltr"`, tabular numbers; both table styles; skeletons and empty states; Arabic default, English complete. New screens are one entry each in `screens.ts`.
- Commits end with a blank line then `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Stage explicit paths only.
- Gates: backend `composer check`; frontend `npm run typecheck && npm run lint && npm test && npm run build && npm run format:check`.

## Review Focus
1. A barcode read by a scanner with a trailing newline/space, a UPC-A (12 digits) for a product stored as EAN-13 with a leading 0, or typed in Arabic-Indic digits must find the same variant.
2. Two people taking the last piece of a variant at the same instant (two adjustments out of 1 in stock): exactly one succeeds, the other gets `stock_insufficient`, and `quantity` equals the sum of movements.
3. Running the power grid twice, or with ranges crossing 0 (SPH −1.00..+1.00, CYL 0..−1.00), must create each power exactly once, never a CYL of 0 with an AXIS, and report how many were skipped.
4. A user without `costs.view` must never receive a cost field from any endpoint (product, variant, stock list, variant stock, movements, adjustment, valuation is 403).
5. A branch-bounded storekeeper asking for a variant's stock "in all branches" sees only their own branches; adjusting stock is only possible in the current branch.

---

## File map
Backend (`backend/`):
- `app/Shared/Optics/OpticalRanges.php` (new: the Phase 1 ranges/steps as data + `format()`; `Prescriptions\Support\OpticalRules` delegates to it, behaviour unchanged).
- `app/Shared/Documents/{DocumentNumber.php (modify), Ean13.php (new)}`.
- `app/Modules/Catalog/{Provider.php, routes/api.php, Models/{Brand,Product,ProductVariant}.php, Enums/{ProductKind,StockMode,FrameMaterial,Rim,Gender,LensDesign,LensIndex,Coating,Replacement,BarcodeSource}.php, Support/{VariantSignature,PowerGrid}.php, Data/*, Actions/{CreateBrand,CreateProduct,UpdateProduct,ArchiveProduct,RestoreProduct,AddVariants,UpdateVariant,GenerateBarcodes}.php, Queries/{SearchProducts,ShowProduct,LookupBarcode}.php, Requests/*, Policies/ProductPolicy.php, Resources/{ProductResource,ProductListResource,VariantResource,BrandResource}.php, Controllers/*}`.
- `app/Modules/Stock/{Provider.php, routes/api.php, Models/{StockLevel,StockMovement,StockAdjustment,StockAdjustmentLine}.php, Enums/{MovementType,AdjustmentReason}.php, Data/{Move,AdjustmentData}.php, Actions/{MoveStock,RecordAdjustment}.php, Queries/{BranchStock,VariantStock,VariantMovements,StockValuation}.php, Requests/*, Policies/StockPolicy.php, Resources/*, Controllers/*}`.
- `app/Modules/Auth/Data/Permissions.php` (group + starter defaults); `app/Modules/Dashboard/Queries/GetDashboard.php` (low-stock count).
- Tenant migrations `2026_12_29_100100_create_catalog`, `..._100200_create_stock`, `..._100300_create_stock_adjustments`.
- Tests `tests/Unit/{Ean13Test,VariantSignatureTest,PowerGridTest,OpticalRangesTest}.php`, `tests/Feature/Tenant/Catalog/*`, `tests/Feature/Tenant/Stock/*`, arch rule extension for immutable models.
Frontend (`frontend/src/`):
- `lib/money.ts` (exact decimal text helpers), `lib/barcode.ts` (normalise scanned codes), `components/ScanLineEntry.tsx` (scanner-first picker, reused by 2b).
- `features/catalog/{api.ts, hooks.ts, schema.ts, ProductsPage.tsx, ProductsTable.tsx, ProductPage.tsx, ProductFormPage.tsx, KindFields.tsx, VariantsEditor.tsx, PowerGridDialog.tsx, VariantsTable.tsx, BranchStock.tsx, Movements.tsx}`.
- `features/stock/{api.ts, hooks.ts, StockPage.tsx, StockTable.tsx, AdjustmentPage.tsx, LabelsPage.tsx, LabelSheet.tsx}`.
- `screens.ts`, `AppRoutes.tsx`, `api/queryKeys.ts`, `i18n/{ar,en}.json`, `i18n.test.ts`, `test/{catalog,stock}.ts` fixtures, home attention chip.

---

### Task 1: Catalog schema, models, numbering, barcodes, permissions

**Files:** Create migration `2026_12_29_100100_create_catalog.php`, `app/Modules/Catalog/{Provider.php, Models/{Brand,Product,ProductVariant}.php, Enums/*.php, Support/VariantSignature.php}`, `app/Shared/Documents/Ean13.php`, `app/Shared/Optics/OpticalRanges.php`; Modify `app/Shared/Documents/DocumentNumber.php`, `app/Modules/Prescriptions/Support/OpticalRules.php` (delegate ranges), `app/Modules/Auth/Data/Permissions.php`, provider registration; Test `tests/Unit/{Ean13Test,VariantSignatureTest,OpticalRangesTest}.php`, `tests/Feature/Tenant/Catalog/CatalogModelTest.php`, permissions expectations.

**Interfaces — Produces:**
- Tables exactly as spec §7.1–7.3 (with §16.2 units), plus `brands.name_search`, `products.name_search`; `product_variants.signature` unique per product, `barcode` unique nullable.
- `DocumentNumber::product(int $year, int $n): string` → `P-2027-000012`; `DocumentNumber::variant(int $n): string` → `V-0000123`; `DocumentNumber::adjustment(string $branchCode, int $year, int $n): string` → `ADJ-MAADI-2027-000003`.
- `Ean13::fromSequence(int $n): string` (prefix `2` + 11-digit zero-padded `n` + check digit); `Ean13::isValid(string $code): bool`; `Ean13::normalise(string $raw): ?string` (trim, Arabic-Indic → ASCII digits, keep digits; 12-digit UPC-A → `'0'.$code`; 8–14 digits else null).
- `VariantSignature::for(ProductKind $kind, array $attributes): string` (rules in Global Constraints).
- `OpticalRanges::spec(string $field): array{min:string,max:string,step:string,places:int}` and `OpticalRanges::format(?string $value, string $field): ?string`; `OpticalRules` keeps its public API.
- Models: `Product` (casts enums, `coatings` array, `variants()`, `brand()`, `isStocked()`), `ProductVariant` (`product()`, `effectivePrice(): string`, `effectiveReorderPoint(): ?int`), `Brand`.
- Permissions group `inventory` + starter defaults as Global Constraints.

- [ ] **Step 1: Write failing tests**
  - Ean13: `fromSequence(1) === '2000000000015'`-style check (compute the check digit in the test with the GS1 algorithm), `isValid` true for it, false for one digit changed; `normalise(" 012345678905\n") === '0012345678905'`, `normalise('٤٠٠٦٣٨١٣٣٣٩٣١') === '4006381333931'`, `normalise('12a') === null`.
  - VariantSignature: frame `['color_code'=>' C2 ','color_name'=>'Black','eye_size'=>52,'bridge'=>18,'temple'=>140]` → `'c2|black|52|18|140'`; contact `sph '-2.5'` and `'-2.50'` give the same signature; lens `cyl null, axis null` differs from `cyl '-0.50', axis 90`.
  - OpticalRanges: `spec('sph') === ['min'=>'-30.00','max'=>'30.00','step'=>'0.25','places'=>2]`; existing `OpticalRulesTest` still passes unchanged.
  - CatalogModel: a `spectacle_lens` product can be `ordered`; DB refuses a duplicate `(product_id, signature)` and a duplicate barcode; `effectivePrice()` returns the variant override else the product price, as a 2-decimal string.
  - Permissions: group `inventory` lists the four permissions in order; new-shop storekeeper has all four, cashier has `products.view`.
- [ ] **Step 2: Run** `php artisan test --compact --filter='Ean13|VariantSignature|OpticalRanges|CatalogModel|Permission'` → FAIL.
- [ ] **Step 3: Implement** migration, enums, models, helpers, permissions; register the provider.
- [ ] **Step 4: Run** the filter → PASS; `composer check` → green.
- [ ] **Step 5: Commit** `feat(catalog): schema, models, EAN-13, signatures, inventory permissions`.

### Task 2: Catalog API — brands, products, search, archive

**Files:** `app/Modules/Catalog/{routes/api.php, Data/{ProductData,ProductFilters}.php, Actions/{CreateBrand,CreateProduct,UpdateProduct,ArchiveProduct,RestoreProduct}.php, Queries/{SearchProducts,ShowProduct}.php, Requests/{StoreBrandRequest,StoreProductRequest,UpdateProductRequest,ListProductsRequest}.php, Policies/ProductPolicy.php, Resources/{BrandResource,ProductResource,ProductListResource}.php, Controllers/{BrandController,ProductController,ProductArchiveController}.php}`; Test `tests/Feature/Tenant/Catalog/{ProductApiTest,ProductSearchTest}.php`.

**Interfaces — Produces (middleware `api, tenant, staff`; writes need `X-Branch-Id` for the audit stamp):**
- `GET /api/brands?q=` (all, `products.view`), `POST /api/brands {name}` (`products.manage`; duplicate name after Arabic folding → `unique`).
- `GET /api/products` params `q, kind, brand_id, stock (in|low|out), archived (bool), page, per_page`; `q` matches barcode/SKU exactly (via `Ean13::normalise`), product code by prefix, name by folded LIKE; rank: exact barcode/SKU, code, name. `stock` filters on the current branch's levels (`low` = quantity ≤ effective reorder point and > 0; `out` = 0 or no level). List rows: `id, code, kind, name, brand{id,name}, price, stock_mode, variants_count, quantity_here, archived_at`.
- `POST /api/products`, `GET /api/products/{id}`, `PATCH /api/products/{id}`, `POST /api/products/{id}/archive|restore`. Kind-specific fields validated per §7.2 (`prohibited` outside their kind); `stock_mode=ordered` only for `spectacle_lens`; changing `kind` after variants exist → `prohibited`. `ProductResource` includes `variants` (Task 3 shape) and, with `costs.view`, nothing else cost-related yet (cost lives on levels).
- A solution/accessory product created without variants gets one default variant (`variant_label` = null) so it can be stocked.

- [ ] **Step 1: Write failing tests**
  - creates a frame with brand, material `tr90`, rim `full`, price `"1250.00"`; response code `P-<year>-000001`; audit `product.created`.
  - refuses `lens_index` on a frame (`prohibited`), `ordered` on a frame (`in`), price `"12.345"` (`decimal`/`multiple_of` code as used in Phase 1).
  - search: `q` = a variant barcode scanned with `"\n"` → that product first; `q='P-2026'` code prefix; Arabic `نظارة`/`نظاره` match the same product.
  - `stock=low` lists only products with a variant at or under its reorder point in the current branch.
  - cashier (`products.view`) can list/show, gets 403 on POST; archived product hidden unless `archived=1`.
- [ ] **Step 2: Run** `php artisan test --compact --filter='ProductApi|ProductSearch'` → FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** → PASS; `composer check` → green.
- [ ] **Step 5: Commit** `feat(catalog): brands and products API with scanner search`.

### Task 3: Variants — add, power grid, update, barcode lookup and generation

**Files:** `app/Modules/Catalog/{Support/PowerGrid.php, Data/VariantData.php, Actions/{AddVariants,UpdateVariant,GenerateBarcodes}.php, Queries/LookupBarcode.php, Requests/{AddVariantsRequest,UpdateVariantRequest,LookupBarcodeRequest,GenerateBarcodesRequest}.php, Resources/VariantResource.php, Controllers/{VariantController,BarcodeController}.php}`; Test `tests/Unit/PowerGridTest.php`, `tests/Feature/Tenant/Catalog/{VariantApiTest,BarcodeTest}.php`.

**Interfaces — Consumes:** Task 1 helpers. **Produces:**
- `PowerGrid::expand(array $spec): list<array>` — spec `{sph_from, sph_to, cyl_from?, cyl_to?, axis?, add?, bc?, dia?}` (strings), step 0.25, inclusive, CYL `0.00` means "no cylinder" (cyl and axis null); with a non-zero CYL, `axis` required (single value for the grid). Pure, no floats.
- `POST /api/products/{id}/variants` body `{variants: [...]} ` or `{grid: {...}}` (`products.manage`): returns `{data: VariantResource[], meta: {created, skipped}}`; more than 1,000 new → `grid_too_large` (nothing created); `ordered` product → `product_ordered_no_stock`; archived → `product_archived`; a supplier barcode already used → `barcode_taken` on `variants.<i>.barcode`. Missing barcodes are generated (`Ean13::fromSequence`) in the same transaction.
- `PATCH /api/variants/{id}` (price, reorder_point, barcode, colour/size fields for frames, `archived`); changing attributes re-checks the signature (`variant_duplicate`).
- `GET /api/variants/lookup?barcode=` (`products.view`): exact match after `Ean13::normalise`, returns the variant with its product (`id, sku, barcode, label, price, product{id,name,kind,brand}`) and `quantity_here`; 404 `not_found` when unknown.
- `POST /api/variants/barcodes {product_id?}` generates barcodes for variants without one; `meta.generated`.
- `VariantResource`: `id, sku, barcode, barcode_source, label` (human label: `Black C2 52□18-140` for frames, `-2.00 / -0.50 × 90` for lenses with U+2212 handled on the client, `"360 ml"` for solutions), attributes as fixed-decimal strings, `price` (effective), `price_override`, `reorder_point`, `archived_at`.

- [ ] **Step 1: Write failing tests**
  - PowerGrid: `sph -1.00..+1.00, cyl 0..-0.50, axis 180` → 9 × 3 = 27 entries, the 9 with cyl `0.00` have cyl and axis null; `sph '+1.00'..'-1.00'` (reversed) gives the same set; no entry has a float-looking value (`'-0.25'`, never `'-0.2500000001'`).
  - grid twice on the same product: second call `created 0, skipped 27`.
  - 1,001 combinations → `grid_too_large`, zero rows.
  - frame variants: two colours × two sizes created with one supplier barcode and three generated (valid EAN-13 starting `2`); a repeated colour/size → `variant_duplicate`.
  - lookup: UPC-A `012345678905` finds a variant stored as `0012345678905`; Arabic-Indic digits find it; unknown → 404.
  - generate barcodes fills only empty ones; audit `barcodes.generated` with the count.
- [ ] **Step 2: Run** `php artisan test --compact --filter='PowerGrid|VariantApi|Barcode'` → FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** → PASS; `composer check` → green.
- [ ] **Step 5: Commit** `feat(catalog): variants, power grid, barcode lookup and generation`.

### Task 4: Stock core — levels, movements, MoveStock

**Files:** migration `2026_12_29_100200_create_stock.php`; `app/Modules/Stock/{Provider.php, Models/{StockLevel,StockMovement}.php, Enums/MovementType.php, Data/Move.php, Actions/MoveStock.php}`; Test `tests/Feature/Tenant/Stock/{MoveStockTest,MoveStockConcurrencyTest}.php`, `tests/Arch` immutable rule extended to `StockMovement`.

**Interfaces — Produces:**
- Tables as spec §7.4–7.5 (`stock_levels` CHECK `quantity >= 0`; unique `(branch_id, variant_id)`).
- `MovementType`: `opening`, `receipt`, `supplier_return`, `adjustment_in`, `adjustment_out`, `damaged`, `receipt_void` (Phase 4 adds `sale`, `sale_return`); `->isInbound(): bool`.
- `final readonly class Move { __construct(string $variantId, MovementType $type, int $quantity /* > 0 */, ?string $unitCost /* inbound: required; outbound: null = carry average, string = own cost */, string $sourceType, string $sourceId, ?string $note = null) }`.
- `MoveStock::handle(string $branchId, list<Move> $moves): list<StockMovement>` — must run inside the caller's transaction (throws `LogicException` otherwise, like `AllocateDocumentNumber`); upserts then locks the level rows **in variant id order**; outbound beyond quantity throws `App\Modules\Stock\StockInsufficient` (carries variant id, available) which controllers turn into `stock_insufficient` with params `{available}`; writes each movement with signed quantity, `unit_cost`, `quantity_after`, `avg_cost_after`; average cost per Global Constraints; refuses a variant of an `ordered` or archived product.
- `StockMovement` is immutable and `BelongsToBranch`.

- [ ] **Step 1: Write failing tests**
  - inbound 10 @ `"100.0000"` then 10 @ `"130.0000"` → quantity 20, avg `"115.0000"`; outbound 5 carrying average → avg unchanged, movement `unit_cost "115.0000"`, `quantity_after 15`.
  - outbound with own cost: q 20 avg `"115.0000"`, out 10 @ `"130.0000"` → avg `"100.0000"`; out of all 20 → quantity 0, avg kept; a result below 0 clamps to `"0.0000"`.
  - outbound 6 from 5 → `StockInsufficient` (available 5), nothing written (level and movements unchanged).
  - called outside a transaction → `LogicException`.
  - updating or deleting a movement throws.
  - consistency: after a mixed scenario `level.quantity === sum(movements.quantity)` for every variant.
  - concurrency (Review Focus 2): two connections each take 1 of the last 1 in a loop; exactly one succeeds per round, final quantity 0, never negative.
- [ ] **Step 2: Run** `php artisan test --compact --filter='MoveStock'` → FAIL.
- [ ] **Step 3: Implement** (bcmath with scale 4 for averages; integers for quantities).
- [ ] **Step 4: Run** → PASS; `composer check` → green.
- [ ] **Step 5: Commit** `feat(stock): levels, immutable movements and MoveStock with average cost`.

### Task 5: Stock API — adjustments, branch stock, variant stock, movements, valuation

**Files:** migration `2026_12_29_100300_create_stock_adjustments.php`; `app/Modules/Stock/{routes/api.php, Models/{StockAdjustment,StockAdjustmentLine}.php, Enums/AdjustmentReason.php, Data/AdjustmentData.php, Actions/RecordAdjustment.php, Queries/{BranchStock,VariantStock,VariantMovements,StockValuation}.php, Requests/*, Policies/StockPolicy.php, Resources/{StockLevelResource,MovementResource,AdjustmentResource}.php, Controllers/*}`; Modify `app/Modules/Dashboard/Queries/GetDashboard.php` (+ `low_stock` count for the current branch); Test `tests/Feature/Tenant/Stock/{AdjustmentApiTest,StockQueriesTest,CostVisibilityTest}.php`.

**Interfaces — Consumes:** `MoveStock`, `AllocateDocumentNumber`, `DocumentNumber::adjustment`. **Produces:**
- `POST /api/stock/adjustments` (`stock.adjust`, `branch` middleware) `{reason, adjusted_on, note?, lines:[{variant_id, quantity, unit_cost?}]}`: `opening`/`found` lines positive with `unit_cost` required; `count_correction`/`other` signed (non-zero), positive lines need `unit_cost` (default: the branch average when omitted); `damaged`/`lost` positive numbers moved out (`damaged` → movement type `damaged`, others `adjustment_in|out`, opening → `opening`). `adjusted_on` in the future → `date_in_future`. Returns the adjustment with number `ADJ-…`; audit `stock.adjusted`. `GET /api/stock/adjustments/{id}`; `GET /api/stock/adjustments` (current branch, paged).
- `GET /api/stock` (`products.view`, current branch): params `q, kind, brand_id, status (in|low|out), page, per_page, sort (name|quantity)`; rows `variant{id, sku, barcode, label}, product{id, code, name, kind, brand}, quantity, reorder_point, status` + with `costs.view`: `avg_cost, value`.
- `GET /api/variants/{id}/stock` (`products.view`): one row per branch the user may see (`acrossBranches()` limited to allowed branches unless `branches.all`).
- `GET /api/variants/{id}/movements?branch_id=&page=` (`products.view`; branch must be allowed): `type, quantity, quantity_after, occurred_at, user{id,name}, source{type, id, number}, note` + `unit_cost, avg_cost_after` with `costs.view`.
- `GET /api/stock/valuation` (`costs.view`): per allowed branch `{branch, quantity, value}` and totals.
- Dashboard `low_stock`: count of variants in the current branch at or under reorder point (only for users with `products.view`; absent otherwise).

- [ ] **Step 1: Write failing tests**
  - opening adjustment of 2 lines → number `ADJ-<CODE>-<year>-000001`, levels and movements written, audit with reason and line count.
  - count correction −3 with 2 in stock → `stock_insufficient` with `{available: 2}` on `lines.0.quantity`, nothing written.
  - future `adjusted_on` → `date_in_future`; `opening` line without `unit_cost` → `required`.
  - cost visibility (Review Focus 4): with only `products.view`, the JSON of `/api/stock`, `/api/variants/{id}/movements`, `/api/stock/adjustments/{id}`, `/api/products/{id}` contains no key named `avg_cost`, `unit_cost`, `value`, `avg_cost_after`; `/api/stock/valuation` → 403.
  - branch bounds (Review Focus 5): a storekeeper allowed only branch A sees one row in `/api/variants/{id}/stock` and gets 403 for `movements?branch_id=<B>`.
  - dashboard returns `low_stock` for the current branch.
- [ ] **Step 2: Run** `php artisan test --compact --filter='AdjustmentApi|StockQueries|CostVisibility|Dashboard'` → FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** → PASS; `composer check` → green.
- [ ] **Step 5: Commit** `feat(stock): adjustments, branch stock, movements, valuation, low-stock count`.

### Task 6: Frontend — products list and product page

**Files:** `lib/money.ts`, `lib/barcode.ts`, `features/catalog/{api.ts, hooks.ts, ProductsPage.tsx, ProductsTable.tsx, ProductPage.tsx, VariantsTable.tsx, BranchStock.tsx, Movements.tsx}`, `screens.ts` (entry **الأصناف / Products**, icon package, after Customers, `products.view`), `AppRoutes.tsx` (`/products`, `/products/:id`), `api/queryKeys.ts` (`catalog` tenant domain, `stock` branch domain), i18n, `test/catalog.ts`; tests `ProductsPage.test.tsx`, `ProductPage.test.tsx`, `money.test.ts`, `barcode.test.ts`.

**Interfaces — Consumes:** Tasks 2, 3, 5 APIs. **Produces:** `formatMoney(v: string, lang): string` (2 decimals, tabular, Arabic digits never forced), `addMoney/mulMoney` on text via whole units; `normaliseScan(raw): string | null` mirroring `Ean13::normalise`; hooks `useProducts(filters)`, `useProduct(id)`, `useVariantStock(id)`, `useVariantMovements(id, branchId)`.
- List: DataToolbar (search accepting a scanner: Enter with an exact barcode match opens that product), filters kind / brand / stock status, Clear filters last; columns code, name + brand, kind, price, stock here (status dot), variants; `cards` on phones; archived toggle; "Add product" when `products.manage`.
- Product page: header (name, code, kind badge, archive/restore), tabs Overview (kind fields, price "شامل الضريبة / incl. VAT"), Variants (VariantsTable: label `dir="ltr"`, barcode, price, here qty, reorder point; select → "Print labels"), Stock by branch, Movements (paged; cost columns only when `can('costs.view')`).

- [ ] **Step 1: Write failing tests** — list renders rows from MSW, Clear filters disabled until a filter is set; scanning `"2000000000015\n"` into search navigates to its product; product page hides cost columns without `costs.view` and shows them with it; `formatMoney('1250', 'ar')` → `'1,250.00'`-style with tabular digits; `normaliseScan('٠١٢٣٤٥٦٧٨٩٠٥')` → `'0012345678905'`.
- [ ] **Step 2: Run** `npx vitest run src/features/catalog src/lib` → FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** → PASS; full frontend gate green.
- [ ] **Step 5: Commit** `feat(frontend): products list and product page`.

### Task 7: Frontend — product form, variants editor, power grid

**Files:** `features/catalog/{schema.ts, ProductFormPage.tsx, KindFields.tsx, VariantsEditor.tsx, PowerGridDialog.tsx}`, routes `/products/new`, `/products/:id/edit`; tests `ProductForm.test.tsx`, `PowerGrid.test.tsx`.

**Interfaces — Consumes:** Tasks 2, 3 APIs; `components/ui/{Select,Combobox,MultiCombobox,Segmented}`; `features/prescriptions/optical.ts` patterns copied into `features/catalog` only if needed (features do not import each other — move shared optical helpers to `src/lib/optical.ts` and re-export from prescriptions).
- Full page form with sticky footer (as the prescription form) and `LeaveGuard`-style unsaved warning: kind picker first (cards), brand Combobox with "create" (calls `POST /api/brands`), name, price (incl. VAT note), VAT rate, ETA code, reorder point, kind fields (frame: material, rim, gender; spectacle lens: design, index, coatings MultiCombobox, stock mode Segmented "on the shelf by power / ordered from the lab"; contact: replacement, pack size; solution/accessory: size label).
- VariantsEditor (frames/sunglasses): rows of colour name, colour code, eye size, bridge, temple, supplier barcode (optional, scanner-friendly), price override; "add colour" duplicates the size set.
- PowerGridDialog (stocked lens/contact): SPH from–to, CYL from–to, AXIS, ADD, BC/DIA (contact), live count "سيُضاف 27 مقاساً" computed client-side with the same rules, refuses > 1,000 before sending; result toast shows created/skipped.

- [ ] **Step 1: Write failing tests** — choosing `frame` shows material/rim/gender and hides lens fields; lens with "ordered from the lab" hides the variants/grid section; grid preview counts 27 for `-1..+1 / 0..-0.50` and blocks 1,001; brand create-from-search sends `POST /api/brands`; server `variant_duplicate` lands on the right row; every input has a placeholder (`placeholders.test.tsx` covers the new screens).
- [ ] **Step 2: Run** `npx vitest run src/features/catalog` → FAIL.
- [ ] **Step 3: Implement** (components < ~200 lines; split KindFields per kind if needed).
- [ ] **Step 4: Run** → PASS; full frontend gate green.
- [ ] **Step 5: Commit** `feat(frontend): product form, variants editor and power grid`.

### Task 8: Frontend — stock page, adjustments, scanner line entry, home low stock

**Files:** `components/ScanLineEntry.tsx` (+ test), `features/stock/{api.ts, hooks.ts, StockPage.tsx, StockTable.tsx, AdjustmentPage.tsx}`, `screens.ts` (entry **المخزون / Stock**, `products.view`), routes `/stock`, `/stock/adjustments/new`, `/stock/adjustments/:id`; home attention chip "أصناف قاربت على النفاد (n)" linking to `/stock?status=low`; tests `StockPage.test.tsx`, `AdjustmentPage.test.tsx`, `ScanLineEntry.test.tsx`.

**Interfaces — Produces:** `ScanLineEntry` props `{onAdd(variant: VariantLookup): void, placeholder, disabled?}` — a focused input: Enter with a barcode calls `GET /api/variants/lookup`, adds the variant (the parent increments quantity when it is already a line), keeps focus, plays no sound, shows "غير موجود" inline for unknown codes; typing text opens a search popover (`GET /api/products?q=` variants) to pick by name. 2b receipts reuse it.
- Stock page: current branch levels, status filter (in / low / out) with counts, search (scanner), value column and total value with `costs.view`, "New adjustment" with `stock.adjust`.
- Adjustment page: reason Segmented/Select, date (DatePicker, no future dates), lines via ScanLineEntry (quantity, unit cost when inbound and the user may see costs — with `stock.adjust` but without `costs.view`, unit cost is not asked and the server uses the branch average for corrections; `opening`/`found` require `costs.view`, otherwise those reasons are hidden), note, sticky footer Save; server `stock_insufficient` shown on the line with "المتاح: 2".

- [ ] **Step 1: Write failing tests** — scanning the same barcode twice makes one line with quantity 2 and focus stays in the scan field; unknown barcode shows the inline message; `stock_insufficient` maps to the line; cost inputs absent without `costs.view` and `opening` hidden; status filter `low` sends `status=low`; home chip appears with `low_stock > 0`.
- [ ] **Step 2: Run** `npx vitest run src/features/stock src/components/ScanLineEntry.test.tsx src/features/home` → FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** → PASS; full frontend gate green.
- [ ] **Step 5: Commit** `feat(frontend): stock page, adjustments and scanner line entry`.

### Task 9: Frontend — labels print route

**Files:** `features/stock/{LabelsPage.tsx, LabelSheet.tsx}`, route `/labels` outside the shell (like `/prescriptions/:id/print`), dependency `jsbarcode`; tests `LabelsPage.test.tsx`.

**Interfaces — Consumes:** variants chosen on the product page (selection passed as `?variants=<id>,<id>&qty=<n>,<n>`), `GET /api/products/{id}` / variant lookups for names and prices.
- Two layouts (Segmented, remembered with `useStoredFlag`/appearance-style key): thermal 38×25 mm (one label per page, `@page` size set while mounted) and A4 sheet of 65 (5 × 13). Each label: shop name small, product name + brand (truncate one line), variant label `dir="ltr"` (frame colour/size or power with U+2212), price with currency and "شامل الضريبة" only on A4, barcode SVG (EAN-13 when valid, CODE128 otherwise) with digits.
- Quantity per variant editable before printing; Print button calls `window.print()`; `[data-print='hide']` chrome; `.paper` tokens like the exam card.

- [ ] **Step 1: Write failing tests** — renders N labels for qty N; EAN-13 barcodes render as SVG with the code text; a power label shows `−2.00` (U+2212); A4 layout has 65 slots per page.
- [ ] **Step 2: Run** `npx vitest run src/features/stock/LabelsPage.test.tsx` → FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** → PASS; full frontend gate green; capture screenshots of both layouts to `.impeccable/review/phase-2a/` against the dev server and look at them.
- [ ] **Step 5: Commit** `feat(frontend): barcode labels print route`.
