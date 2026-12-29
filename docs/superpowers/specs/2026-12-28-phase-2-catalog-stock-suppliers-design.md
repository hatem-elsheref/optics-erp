# Optics ERP — Phase 2: Catalog, stock and suppliers

Status: draft for the owner's approval, 2026-12-28. Builds on Phase 0 (tenancy, branches, roles, audit, numbering)
and Phase 1 (customers, prescriptions, optical value rules). Built in two parts: **2a catalog and stock**, then
**2b suppliers, purchasing and supplier accounts**. One design, two plans.

## 1. Intent

An optical shop must know what it has on the shelf in each branch, what it cost, and what it owes each supplier.
Today the system can record a customer and an eye exam, but it cannot hold a single frame. Phase 2 gives the shop
its catalog (frames, spectacle lenses, contact lenses, solutions, accessories), stock per branch with a full
history, barcodes and labels, and a real account with every supplier: what came in, what went back, what was paid,
and what is still owed. Job orders (Phase 3) and invoices (Phase 4) are built on top of it: a sale will be one more
stock movement, a lens ordered from the lab will come from the lens catalog.

## 2. Goals, non-goals, anti-goals

Goals
- One catalog per shop: products with variants (a frame model in colours and sizes; a stocked lens or contact lens
  in powers), each variant with its own barcode, price and stock.
- Spectacle lenses as a priced catalog (brand, index, design, coatings). A lens type the shop keeps on the shelf is
  marked "stocked by power" and gets a variant per power; any other lens type is "ordered from the lab" and has no
  stock (Phase 3 takes it from here).
- Stock per branch: current quantity, weighted average cost, reorder point; every change is an immutable movement
  that says why (opening, receipt, supplier return, adjustment, damage; sale later).
- Stock can never go below zero, even when two people act at the same moment.
- Barcodes: the supplier's barcode when there is one, otherwise a generated in-store EAN-13; printable labels; a USB
  scanner (which types the code and Enter) works in every search and line picker.
- Suppliers with a full account: opening balance, goods receipts (multi-line, numbered, draft then posted), supplier
  returns, payments (cash, bank transfer, InstaPay, wallet, cheque with number and due date), each written to an
  immutable supplier ledger with the running balance.
- Supplier page: statement of account with dates and running balance (filter, print, export), purchase history,
  totals per period, last purchase price per item.
- Costs and purchase prices visible only with a permission.

Non-goals (later phases or V2)
- Sales and customer invoices (Phase 4 writes `sale` movements); job orders (Phase 3).
- Transfers between branches, camera stocktake, slow-moving stock analysis (V2, as agreed at the start).
- A cash box / treasury and cheque life cycle (deposited, bounced): payments record the method only.
- Purchase orders and approvals; supplier price lists; multi-currency.
- Batches, lot numbers and expiry dates for contact lenses and solutions (recorded for V2).
- ETA e-invoice submission (but every product carries the fields it will need).

Anti-goals (would make this a failure even if it works)
- A stock number that disagrees with the sum of its movements, or a supplier balance that disagrees with its ledger.
- Editing or deleting a posted document or movement in place. Mistakes are fixed by a new document (return,
  adjustment, void entry) that leaves the trail visible.
- Floats anywhere in money, cost or optical power.
- A cashier seeing purchase cost.

## 3. Constraints

- Laravel 13 API, database per tenant (stancl/tenancy), ULID keys, module layout of Phases 0–1
  (`app/Modules/<Module>/{Actions,Queries,Requests,Policies,Resources,Controllers,routes}`), shared error envelope,
  Pest on MySQL, PHPStan level 6, Pint, PHPCS; React 19 SPA rules in `frontend/CLAUDE.md` and `DESIGN.md`.
- Branch-scoped tables use `BelongsToBranch`; the catalog, suppliers and the supplier ledger are shop-wide.
- Money `DECIMAL(14,2)`; unit cost and average cost `DECIMAL(14,4)`; optical powers reuse the Phase 1 rules
  (`OpticalRules`, same ranges and steps, fixed-decimal strings in JSON); quantities are whole pieces (`INT`).
- Numbers come from `AllocateDocumentNumber` (per branch and year, or shop-wide), inside the writing transaction.
- Every write is audited (`RecordAudit`), money and cost changes included; no phone unmasked in audit data.

## 4. Approaches considered (how stock and balances are stored)

1. **Movement ledger plus a maintained balance (chosen by the owner).** `stock_movements` is append-only;
   `stock_levels` holds the current quantity and average cost per branch and variant, updated in the same transaction
   under a row lock. Same for suppliers: `supplier_ledger` append-only, `suppliers.balance` maintained. Fast screens,
   a hard non-negative rule under concurrency, full history.
2. Ledger only, balances summed on read. Simpler writes, slower screens as history grows, and the non-negative check
   under concurrent sales becomes fragile.
3. Balances only. Loses the history; ruled out.

## 5. Decided by the owner

- Lenses: **(c)** a priced lens catalog for every lens type; only types marked "stocked by power" have stock.
- Purchasing: suppliers and numbered multi-line goods receipts, **plus payments and a full account per supplier with
  the history of work with them** (owner's addition).
- Storage: approach 1 above.
- Build in two parts (2a, 2b) under this one design.

## 6. Architecture

New modules: `Catalog` (brands, products, variants, barcodes, labels), `Stock` (levels, movements, adjustments,
`MoveStock` action used by every writer), `Suppliers` (suppliers, receipts, returns, payments, ledger, statement).
`MoveStock` is the only code that writes `stock_movements` / `stock_levels`; `PostSupplierEntry` is the only code
that writes `supplier_ledger` / `suppliers.balance`. Phase 4 sales will call `MoveStock` with type `sale`.

## 7. Data model (tenant DB)

### 7.1 `brands`
`id`, `name` (unique, Arabic-normalised for search like customers), `archived_at`, timestamps.

### 7.2 `products` (shop-wide)
- `id`, `kind`: `frame` | `sunglasses` | `spectacle_lens` | `contact_lens` | `solution` | `accessory`.
- `brand_id` (nullable), `name` (model or product name), `name_search`, `code` `P-YYYY-NNNNNN` (shop-wide sequence),
  `description`, `archived_at`.
- `stock_mode`: `stocked` | `ordered`. Only `spectacle_lens` may be `ordered`; every other kind is `stocked`.
- `price` `DECIMAL(14,2)` (selling price, default for its variants), `vat_rate` `DECIMAL(5,2)` default 14.00,
  `eta_item_code` (nullable, GS1/EGS code for later e-invoicing), `unit` default `EA`.
- `reorder_point` (INT, nullable, default for variants).
- Frame / sunglasses: `material` (`acetate`, `tr90`, `titanium`, `metal`, `plastic`, `other`), `rim`
  (`full`, `half`, `rimless`), `gender` (`men`, `women`, `unisex`, `kids`).
- Spectacle lens: `lens_design` (`single_vision`, `bifocal`, `progressive`, `office`), `lens_index`
  (`1.50`, `1.53`, `1.56`, `1.59`, `1.60`, `1.67`, `1.74`), `coatings` JSON array of `ar`, `blue_cut`,
  `photochromic`, `polarized`, `hard_coat`, `uv`, `tint` (validated set).
- Contact lens: `replacement` (`daily`, `biweekly`, `monthly`, `quarterly`, `yearly`), `pack_size` (INT).
- Indexes: `(kind, archived_at)`, `brand_id`, `name_search`.

### 7.3 `product_variants` (shop-wide)
- `id`, `product_id`, `sku` `V-NNNNNNN` (shop-wide sequence), `barcode` (unique, nullable until generated),
  `barcode_source` (`supplier` | `generated`), `price` (nullable override), `reorder_point` (nullable override),
  `archived_at`.
- Frame / sunglasses: `color_name`, `color_code` (supplier's code, e.g. `C2`), `eye_size`, `bridge`, `temple` (INT mm).
- Stocked spectacle lens / contact lens: `sph`, `cyl`, `axis`, `add` (as Phase 1), contact also `bc`, `dia`.
- Solution / accessory: `variant_label` (e.g. "360 ml"), may be the single default variant.
- `signature` (string built from the kind's attributes) with unique `(product_id, signature)`: no duplicate variant.
- A product with `stock_mode = ordered` has no variants.

### 7.4 `stock_levels` (branch-scoped)
`branch_id`, `variant_id`, `quantity` INT (≥ 0, CHECK), `avg_cost` `DECIMAL(14,4)`, `reorder_point` INT nullable
(branch override), `updated_at`. Unique `(branch_id, variant_id)`. Created on first movement (upsert then
`lockForUpdate`, as the numbering does).

### 7.5 `stock_movements` (branch-scoped, immutable)
`id`, `branch_id`, `variant_id`, `type` (`opening`, `receipt`, `supplier_return`, `adjustment_in`,
`adjustment_out`, `damaged`, `receipt_void`; Phase 4 adds `sale`, `sale_return`), `quantity` (signed INT),
`unit_cost` `DECIMAL(14,4)`, `quantity_after`, `avg_cost_after`, `source_type` + `source_id` (the document),
`note`, `user_id`, `occurred_at`, `created_at`. Indexes `(variant_id, occurred_at)`, `(branch_id, occurred_at)`,
`(source_type, source_id)`.

Average cost: on an inbound movement with cost, `avg = (qty·avg + in_qty·in_cost) / (qty + in_qty)`, kept to 4
places; outbound movements leave `avg` unchanged and carry it as `unit_cost`. When quantity reaches 0 the average
is kept (next receipt restarts from it weighted by 0).

### 7.6 `stock_adjustments` + `stock_adjustment_lines` (branch-scoped, immutable once saved)
Number `ADJ-<BRANCH>-YYYY-NNNNNN`. Header: `reason` (`opening`, `count_correction`, `damaged`, `lost`, `found`,
`other`), `note`, `user_id`, `adjusted_on`. Lines: `variant_id`, `quantity` (signed; `opening` and `found` only
positive and carry a `unit_cost`), `unit_cost` (inbound only). Saving writes the movements at once.

### 7.7 `suppliers` (shop-wide)
`id`, `code` `S-NNNNNN`, `name`, `name_search`, `mobile` / `mobile_verified` / `phone_alt` (Phone::parse as
customers), `address`, `tax_id`, `notes`, `balance` `DECIMAL(14,2)` (what the shop owes; maintained),
`opening_balance_set` bool, `archived_at`, timestamps.

### 7.8 `goods_receipts` + `goods_receipt_lines` (branch-scoped)
- Number `GRN-<BRANCH>-YYYY-NNNNNN`, given when posted (drafts have none).
- Header: `supplier_id`, `supplier_invoice_no`, `supplier_invoice_date`, `received_on`, `status`
  (`draft` | `posted` | `void`), `subtotal`, `discount`, `tax`, `total`, `paid` (sum of linked payments, maintained),
  `note`, `posted_by`, `posted_at`, `voided_by`, `voided_at`, `void_reason`.
- Lines: `variant_id`, `quantity` (> 0), `unit_cost` (before tax), `line_total`.
- Draft: editable, no stock or ledger effect. Posting: numbers it, writes a `receipt` movement per line with the
  line's cost after the header discount spread over lines by value (tax is not part of cost), writes a `receipt`
  ledger entry for `total`, records the last purchase price per supplier and variant.
- Void (posted only, with a reason): allowed only while every line's quantity is still in the branch; writes
  `receipt_void` movements and a reversing ledger entry; refused with `stock_insufficient` otherwise (use a supplier
  return instead).

### 7.9 `supplier_returns` + lines (branch-scoped, immutable)
Number `SR-<BRANCH>-YYYY-NNNNNN`; `supplier_id`, optional `goods_receipt_id`, `returned_on`, `reason`, `total`;
lines `variant_id`, `quantity`, `unit_cost` (default: the receipt line's cost when linked, else the branch average).
Writes `supplier_return` movements (refused below zero) and a ledger entry lowering the balance.

### 7.10 `supplier_payments` (recorded in a branch, counted shop-wide)
Number `SP-<BRANCH>-YYYY-NNNNNN`; `supplier_id`, `amount` (> 0), `method` (`cash`, `bank_transfer`, `instapay`,
`wallet`, `cheque`), `reference`, `cheque_no` + `cheque_due_on` (required for cheque), optional `goods_receipt_id`,
`paid_on`, `note`, `status` (`posted` | `void`), void fields. Writes a `payment` ledger entry; void writes the
reverse (`payment_void`). A payment may exceed the balance (an advance): the balance goes negative = credit with the
supplier.

### 7.11 `supplier_ledger` (shop-wide, immutable)
`id`, `supplier_id`, `type` (`opening`, `receipt`, `receipt_void`, `return`, `payment`, `payment_void`),
`amount` (signed: + the shop owes more), `balance_after`, `branch_id` (nullable), `source_type` + `source_id`,
`occurred_on`, `user_id`, `created_at`. Index `(supplier_id, occurred_on, created_at)`.
Opening balance: once per supplier, before or after other entries, dated by the user.

### 7.12 `supplier_variant_prices`
`supplier_id`, `variant_id`, `last_unit_cost`, `last_received_on`; upserted when a receipt is posted.

## 8. Permissions

New groups (labels in ar/en like Phase 1):
- `inventory`: `products.view` (catalog, prices, stock quantities), `products.manage` (create/edit products,
  variants, prices, barcodes, labels), `stock.adjust` (adjustments and opening stock), `costs.view` (costs, average
  cost, stock value, purchase prices).
- `suppliers`: `suppliers.view` (list, balances, statement, history), `suppliers.manage` (create/edit/archive,
  opening balance), `purchases.manage` (receipts and returns: draft, post, void), `supplier_payments.create`
  (record and void payments).
Starter roles for new shops: owner `*`; storekeeper all of `inventory` and `suppliers` except
`supplier_payments.create`; cashier, optometrist, lab technician `products.view`.
Entering a receipt's costs needs `purchases.manage`; seeing costs anywhere else needs `costs.view`.

## 9. Flows

- **Add a frame model:** product form (kind, brand, model, material, rim, gender, price) → variants editor
  (colours × sizes, each with an optional supplier barcode) → save; missing barcodes are generated.
- **Add a stocked lens or contact lens:** product form → power grid generator (SPH from–to, CYL from–to, step 0.25;
  contact adds BC/DIA) → preview count (max 1,000 per generation) → create variants.
- **Opening stock:** an `opening` adjustment per branch (scan or pick, quantity, cost).
- **Receive goods:** new receipt (supplier, invoice no/date) → scan barcodes or search to add lines (scanning the same
  code again adds 1) → quantities and costs (last price prefilled) → discount, tax → save draft or post.
- **Pay a supplier:** from the supplier page or a receipt → amount (balance prefilled), method, cheque fields →
  saved; balance updates.
- **Return to supplier:** from a receipt (lines prefilled) or blank → quantities → saved.
- **Count correction / damage:** adjustment with reason; outbound refused below zero.
- **Labels:** select variants (or a posted receipt's lines, quantity = received) → print page (38×25 mm thermal or
  A4 sheet of 65) with name, colour/size or power, price, barcode.

## 10. API (tenant; `auth:sanctum` + Phase 0 middleware; writes need `branch` where branch-scoped)

- Catalog: `GET/POST /api/brands`; `GET /api/products` (q = name/code/sku/barcode, kind, brand_id, stock status for
  the current branch: `low`, `out`, `in`, archived; paged), `POST /api/products`, `GET/PATCH /api/products/{id}`,
  archive/restore; `POST /api/products/{id}/variants` (one or a generated grid), `PATCH /api/variants/{id}`;
  `GET /api/variants/lookup?barcode=` (exact, for scanners); `POST /api/variants/barcodes` (generate missing).
- Stock: `GET /api/stock` (current branch levels, filters, cost only with `costs.view`), `GET /api/variants/{id}/stock`
  (all branches the user may see), `GET /api/variants/{id}/movements` (paged), `POST /api/stock/adjustments`,
  `GET /api/stock/adjustments/{id}`, `GET /api/stock/valuation` (`costs.view`).
- Suppliers: `GET/POST /api/suppliers`, `GET/PATCH /api/suppliers/{id}`, archive/restore,
  `POST /api/suppliers/{id}/opening-balance`, `GET /api/suppliers/{id}/statement?from&to` (+ CSV),
  `GET /api/suppliers/{id}/purchases` (receipt lines, totals per period), `GET /api/suppliers/{id}/prices`.
- Purchasing: `GET/POST /api/receipts`, `GET/PATCH /api/receipts/{id}` (draft only), `POST /api/receipts/{id}/post`,
  `POST /api/receipts/{id}/void`, `DELETE /api/receipts/{id}` (draft only); `POST /api/supplier-returns`,
  `GET /api/supplier-returns/{id}`; `POST /api/supplier-payments`, `POST /api/supplier-payments/{id}/void`.
- Errors (new codes, translated): `stock_insufficient`, `variant_duplicate`, `barcode_taken`, `grid_too_large`,
  `not_draft`, `already_void`, `opening_already_set`, `product_ordered_no_stock`, `cheque_fields_required`,
  `supplier_archived`, `product_archived`.

## 11. Frontend

Screens follow `DESIGN.md` and the branches list pattern (DataTable, DataToolbar with Clear filters last, ListPager):
- `/products` list (kind tabs or filter, brand, stock status, search incl. scanner) → product page (overview, variants
  with stock in the current branch, stock by branch, movements; cost columns only with `costs.view`).
- Product form as a page (kind-specific fields; variants editor; power grid generator with preview).
- `/stock` current branch levels (low / out filters, value with `costs.view`), adjustment form, labels print route
  (outside the shell, like the exam card).
- `/suppliers` list with balance column and "owed most" sort → supplier page (overview with balance, statement,
  receipts, payments, returns, items bought with last price).
- Receipt form as a page with a scanner-first line entry (focus stays in the scan field; Enter adds), sticky footer
  (Save draft, Post); payment dialog; supplier return form.
- Home "needs attention": low-stock count in the current branch; supplier balances nothing new.
- New screens enter `screens.ts` (menu, palette, breadcrumb, bottom bar) gated by permission.

## 12. Testing and quality gates

As Phases 0–1: tests first; Pest on MySQL for every rule, error code and permission; concurrency tests for the
non-negative rule (two parallel outbound movements on the last piece: exactly one succeeds) and for supplier balance
(parallel payments: balance equals ledger sum); a ledger/level consistency check (sum of movements = quantity, sum of
ledger = balance) run in tests after each scenario; frontend Vitest + MSW per screen; gates `composer check` and the
full frontend gate.

## 13. Left to the builder (sensible calls, no owner input needed)

- Generated barcode format: EAN-13 with in-store prefix `2`, 11 digits from a shop-wide sequence, check digit.
- Barcode rendering library for labels (small, MIT, client-side).
- Exact label layouts within the two sizes above.
- Search ranking for products (barcode/sku exact first, then code, then name).
- Whether a solution/accessory product shows its single variant inline in the product form.

## 14. Recorded for later phases

- Sales (Phase 4) call `MoveStock(type: sale)` and use the variant price; job orders (Phase 3) pick lens catalog
  items with `stock_mode = ordered` and may reserve stocked variants.
- V2: transfers between branches (with cost), camera stocktake, slow movers, batches and expiry, treasury and cheque
  life cycle, purchase orders, supplier price lists, ETA submission using `eta_item_code`, `vat_rate`, `unit`.
- Existing shops do not get the new permissions on their starter roles automatically (Phase 1 ruling); the owner
  has `*`.

## 15. Builder-check rulings (lead's calls, 2026-12-28)

1. **Supplier visibility across branches.** A supplier's account is the shop's, not a branch's: anyone with
   `suppliers.view` sees the whole statement, balance, purchases and prices, including lines from branches they do
   not work in (each line shows its branch). The queries cross branches explicitly (`acrossBranches()`) behind
   `suppliers.view`, as Phase 0 requires. Creating, posting, voiding and paying still happen only in the user's
   allowed branches.
2. **Dates.** Documents carry the user's date (`received_on`, `paid_on`, `returned_on`, `adjusted_on`): never in the
   future, any past date allowed. Stock movements take `occurred_at` = the moment of saving; the document date is
   shown beside it. `quantity_after` / `avg_cost_after` follow save order and are never recomputed. The supplier
   statement is ordered by document date then save time, and its running balance is computed when read (window sum);
   the stored `balance_after` stays as the at-save record. The balance at the top is the maintained balance; both
   agree by construction (tests check it).
3. **Returns and tax.** A return linked to a receipt is valued at the receipt line's cost after the header discount,
   plus that receipt's tax in proportion (`tax / (subtotal − discount)`), so returning a whole receipt brings the
   balance back to where it was. An unlinked return: lines at the branch average cost, and the user may enter tax.
4. **Average cost on outbound movements at a different cost** (supplier return, receipt void): the movement carries
   its own cost and the average is recomputed so that quantity × average still equals stock value:
   `avg = (qty·avg − out_qty·out_cost) / (qty − out_qty)`; when quantity reaches 0 the previous average is kept;
   a result below 0 is clamped to 0. Other outbound movements (adjustment out, damaged, later sale) carry the average
   and leave it unchanged.
5. **Voiding a receipt** is refused once a supplier return is linked to it (`receipt_has_returns`). Payments linked to
   it are unlinked (they stay as payments on the account) and the void says so.
6. **Unknown barcode while receiving.** A user who also has `products.manage` gets a quick "new variant / new product"
   dialog from the receipt screen, with the scanned code filled in; without it, a message says who can add the item.
   The draft stays open.

## 16. Owner answers (2026-12-28)

1. **Prices include VAT.** `price` (product and variant) is the shelf price the customer pays, VAT included; labels
   show it as is. Invoices (Phase 4) extract VAT from it: `vat = price × rate / (100 + rate)`. Purchase costs stay
   before tax (§7.8).
2. **Units.** A stocked spectacle lens is counted **per single lens** (one can be sold alone); its `price` is **per
   pair** (as quoted to customers), and the per-lens price is `price / 2` where a single lens is sold. An ordered lens
   type's `price` is per pair. A contact lens is counted and priced **per box**; `pack_size` is information only.
   Frames, solutions and accessories: per piece. Labels of a stocked lens show the pair price. Receipt quantities
   follow the same units (lenses per piece, contacts per box), and receipt `unit_cost` is per that unit.
3. **Receipts show paid / part paid / unpaid.** New table `supplier_payment_allocations` (`payment_id`,
   `goods_receipt_id`, `amount`): a payment is allocated automatically to the supplier's oldest posted receipts with
   something left (by `received_on`, then number), or to the receipts the user picks in the payment dialog; whatever
   is left over stays unallocated (an advance) and is allocated automatically to the next receipts posted. Voiding a
   payment removes its allocations; voiding a receipt releases its allocations back to their payments (§15.5).
   Receipts carry `paid` (sum of allocations) and a computed status `unpaid` | `partial` | `paid`; a supplier return
   linked to a receipt lowers what is left on it. New view: outstanding receipts per supplier and shop-wide, oldest
   first. `goods_receipt_id` on `supplier_payments` is replaced by the allocations.

## 17. Addendum for part 2b (owner, 2026-12-29)

The owner asked whether stock can live in a warehouse, not only a shop, whether a location system is worth it, and
where purchases sit. Decided: (a) a branch is a shop or a warehouse, (b) a simple shelf location per item per branch,
(c) no full bin system, (d) transfers between branches move from V2 into 2b, since a warehouse is useless without them.
Purchases are the goods receipts of §7.8: the menu shows **المشتريات** (receipts and supplier returns) and
**الموردين** (suppliers, payments, statements). Everything else in this document stands.

### 17.1 Shop or warehouse
- `branches.kind` = `shop` (default; existing branches) | `warehouse`. Set on create and edit (`branches.manage`),
  shown on the branches screen and the branch switcher.
- A warehouse holds stock: receipts, supplier returns, adjustments, transfers, stock reads, labels. It does not record
  prescriptions or (Phase 4) sales: those writes with a warehouse as `X-Branch-Id` are refused `branch_not_shop` (422,
  field `branch`). Customers stay shop-wide and readable from anywhere. Lead's call: a branch may change kind; its
  history keeps its branch.
- The SPA hides customer/prescription actions while a warehouse is the active branch (menu items stay, reads work).

### 17.2 Shelf location
- `stock_levels.location` (string, ≤ 40, nullable), free text such as "درج 3" or "رف B2", per branch and variant.
- `PATCH /api/stock/levels/{variant}` (`stock.adjust`, `X-Branch-Id`) `{location?, reorder_point?}`: sets the current
  branch's shelf and reorder-point override (the override already read by §7.4 but never settable until now); creates
  the level row at quantity 0 if missing. Never touches quantity, average cost or movements (those stay `MoveStock`'s).
  Audited `stock.level_updated {variant, before, after}`.
- Shown on `/stock` (column, searchable by `q`), beside each line on receipts, transfers and adjustments, and on the
  variant's stock-by-branch tab.
- Not a bin system: no stock per shelf, no shelf-to-shelf moves, no counts per shelf (lead's call, recorded as V2 if
  ever needed).

### 17.3 Transfers between branches
- `stock_transfers` + `stock_transfer_lines`; number `TR-<FROM BRANCH>-<year>-000001`; `from_branch_id`,
  `to_branch_id` (different, both active), `status` `sent` → `received` | `cancelled`, `sent_by/at`,
  `received_by/at`, `cancelled_by/at`, `note`. Lines: `variant_id`, `quantity` (> 0), `unit_cost` (the source's average
  at sending, 4 places). Lines immutable; the header changes only by those status steps.
- Send (`stock.transfer`, `X-Branch-Id` = the source): takes stock out of the source at its average now
  (`transfer_out`; `stock_insufficient` per line). In transit it belongs to neither branch's quantity; `/stock` shows
  an "in transit" count per variant for the destination.
- Receive (`stock.transfer`, `X-Branch-Id` = the destination): all lines in at their carried cost (`transfer_in`,
  weighed into the destination's average). A shortage or breakage on arrival is an adjustment afterwards (lead's
  call: no partial receipt in 2b). Archived variant or product on arrival: still received (it is already the shop's
  stock), unlike a supplier receipt.
- Cancel (`stock.transfer`, source branch, only while `sent`): lines go back into the source at their carried cost
  (`transfer_cancel`).
- Lists: `GET /api/stock/transfers?direction=out|in&status=` for the current branch; show page with lines; cost keys
  only with `costs.view`. Audit `stock.transfer_sent|received|cancelled`. New permission `stock.transfer` (group
  `inventory`; storekeeper gets it in new shops).
- The movement types grow by `transfer_out`, `transfer_in`, `transfer_cancel`; `MoveStock` keeps its rules (inbound
  weighed by its own cost; outbound at the average).

### 17.4 First task of 2b: cleanup before new screens
- Frontend: split the main bundle (1.18 MB today, the one Borshama problem we still share): vendor chunks and lazy
  heavy pieces, so the first load is ≤ 500 KB raw; measure before and after.
- Backend: split `GetDashboard` (415 lines) into one Query per home block, the action only assembling them; same
  response, same query count or fewer.
- Carried from 2a: hide edit/restore on variants of an archived product; a product picked by name whose variants are
  still loading counts as pending (Save waits).
