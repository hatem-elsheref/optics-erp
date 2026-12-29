# Phase 2a (catalog and stock) — rulings and carried items

Decisions taken on the owner's behalf during execution (from the run ledger), and what was left for later.

## Rulings
- Ruling
- Ruling: follow the spec (DECIMAL columns, fixed-decimal strings in JSON, bcmath/BigDecimal math) and update the CLAUDE.md rule in Task 1 — spec is binding; cost if wrong: a migration of money columns later
- Ruling: register `brand`, `product`, `variant`, `stock_adjustment` short keys where auditing starts (Tasks 1/2/5) — required or audit breaks
- Ruling: move shared helpers to src/lib/optical.ts, prescriptions re-exports — as the plan says
- Ruling: as written
- Ruling: inventory permission labels (ar/en) on the roles screen go to Task 6 — frontend work, Task 6 is the first frontend task — cost if wrong: none, one more i18n step
- Ruling: existing shops' roles not migrated — spec §14 says so — cost: owner ticks permissions by hand
- Ruling: implementer commit trailers say Sonnet 5.6; normalise all branch trailers to the session's attribution at finish (as Phase 0) and tell later implementers to copy the trailer verbatim — cost: one history rewrite on a local branch
- Ruling: Minor carried forward — Task 2: DocumentNumber product/variant/adjustment unit test; signature column string(255) via a new migration. Task 3: Ean13::normalise strips only whitespace and hyphens (and folds Arabic/Persian digits), any other char → null; variant optical attributes always output via OpticalRanges::format — safer lookups; cost: none
- Ruling: `ordered` products are left out of every `stock` filter (in/low/out) — they hold no stock, so "out" would mislead the stock-out list — cost: one where clause
- Ruling: kind cannot change once any variant exists, default variant included — kind changes are rare; archive and recreate — cost: owner recreates a mis-kinded solution
- Ruling: frontend audit event labels for brand.created, product.*, variant.*, barcodes.generated, variants.generated, stock.adjusted go to Task 6 — first frontend task
- Ruling: Task 2 Minor carried to Task 3 — extract SKU allocation (NextSku) shared by AddDefaultVariant and AddVariants; null other-kind fields (coatings [] on a frame → null) before saving; add the kind-lock test for a solution with its default variant; re-check kind-specific fields against the locked row in UpdateProduct — cost: small
- Ruling: product-list `low`/`out` stay product-level as built; per-variant alerts are the stock page (Task 5, variant rows, status per variant) — cost: a sold-out colour shows on /stock, not in the product list's `out`
- Ruling: `variant_label` editable through PATCH for solution/accessory (signature re-checked) — a typo should not force archiving — cost: small
- Ruling: grid of 1,000 must not cost ~8,000 queries — owner holds performance as a constant: existing signatures read once, SKU and barcode numbers taken as one block per call (sequence advanced by n under its lock), variants bulk-inserted in chunks, one audit event — cost: a rewrite of AddVariants internals
- Ruling: frontend strings for the new error codes and audit events go to Task 6
- Ruling: barcode generation's per-row UPDATE left as is (one-off backfill, bounded by catalog size) — cost: slow on a huge backfill
- Ruling: Task 3 Minor 1 (shop-wide barcode generation: reserve the barcode block before locking variants), 3 (refuse editing a variant of an archived product, product_archived), 4 (pre-count grid size in the request) and 5 (CLAUDE.md wrap) go to the final fix wave; 2 and 6 accepted — small, self-healing or cosmetic
- Ruling: an archived product refuses inbound movements only; outbound (adjustment out, damaged, supplier return, receipt void, later sale) stays allowed so leftover stock can be cleared — archiving must not trap stock — cost: one condition
- Ruling: Task 4 Minor carried to Task 5 — Move cost pattern ^\d{1,10}(\.\d{1,4})?$; CLAUDE.md note that callers validate variant_id exists; MoveStock inserts movements in one bulk insert (performance constant); Brick/half-up accepted as house style
- Ruling: dashboard `low_stock` counts exactly what `/api/stock?status=low` lists (quantity > 0 and ≤ effective reorder point) — the home chip links there, counts must match — cost: small
- Ruling: `/api/stock` with no status and `in`/`low` list variants that have a level row; `status=out` also lists active stocked variants with no level in the branch when they have an effective reorder point (the shop means to keep them); without a reorder point a never-moved variant stays off the list (power grids would flood it) — cost: a left join
- Ruling: valuation/variant stock over active branches only; adjustment_in without cost at the average; adjustment by id from any allowed branch; movement source.date — accepted
- Ruling: product page variants get `quantity_here` and `stock_status` from the backend (GET /api/products/{id} with the current branch, one grouped query) instead of paging /api/stock by code; product list rows get `stock_status` (in|low|out|null for ordered) — one request per screen, and the low dot shows in every list — cost: a small backend change inside Task 6
- Ruling: visual check with real data happens in the controller's browser check after Task 9 (demo shop seeded through the API); tests-first miss noted, not reworked
- Ruling: Task 6 notes accepted (low needs qty>0 like BranchStock; stock=low leaves out archived; branch reorder override not shown — no endpoint sets one)
- Ruling: Task 6 Minor carried to Task 7 — select-all skips archived variants; list shows the word for `low` (not colour only); one shared product invalidation across all branches' stock keys (archive and Task 7 writes); keep picked variant/branch across tab changes; tests for restore and archive Undo. To Task 8: mulMoney rounds after multiplying (4-place cost × qty). To final wave: grid_too_large params.max on the explicit-list path
- Ruling: no second dashboard request — dashboard (no header needed) sends `low_stock_by_branch {<branch_id>: n}` for the reader's allowed branches (products.view), SPA reads the active branch's count; keep `low_stock` with the header for compatibility — performance constant — cost: small backend change
- Ruling: no 3 extra count requests — `GET /api/stock` returns `meta.counts {in, low, out}` for the current branch under the same search/kind/brand filters (one grouped query) — cost: small backend change
- Ruling: add an adjustments list screen `/stock/adjustments` (API exists) linked from the stock page — past adjustments must be findable — cost: one small screen
Task 9: implementer DONE_WITH_CONCERNS (0d3ced3..3881dc1); Ruling: variants without a barcode left out with a notice (the product page has Generate missing barcodes) — accepted; long-URL limit noted for final review
- Ruling (Important, final wave): variant labels (lens powers "−2.00 / −0.50 × 180", frame "51□21-145") render reordered in RTL everywhere (`<bdi>` auto-detects RTL from the parent; no strong chars) — render every optical/frame variant label and signed quantity inputs with dir="ltr" (stock table, product variants, scan results, adjustment lines, adjustment view, movements, labels list + labels themselves, product grid summary already ltr); a signed quantity input "-5" shows "5-".
- Ruling: fix wave also takes Minor 3 (grid_too_large params.max), 4 (scan queue + save waits for pending lookups — 2b reuses it, a dropped receipt line is money), 5 (cost_required for a costless inbound line on a never-held variant — margins later), 7 (variant edit on archived product), 9 (labels: error only without data, archived product's variants left out, selection via sessionStorage instead of the URL), 12 (dead lowCount), Enter-refetch condition, 11 (expectStockConsistent helper in Stock feature tests) — all cheap now, costly after 2b — cost if wrong: one larger fix diff
- Ruling: performance item 6 measured in the fix wave on a seeded 50k-variant test DB (EXPLAIN + timings); cache/skip only if a read is over ~150 ms — performance is a constant for this owner — cost: measurement time
- Ruling: /labels stays under products.view (printing only; spec §8 said products.manage) — a cashier printing a price label is useful — cost: one gate to change
- Ruling: StockValuation cents vs row sums: header labelled as the branch total, no change — cost: a cents difference someone may notice
- Ruling: deep `status=out` pages (page 2,600: 669 ms) accepted — nobody pages that deep; filter/search narrows first — cost: slow deep paging
- Ruling: product page still offers edit/restore on an archived product's variants (server refuses) — parked for the 2b plan's first task — cost: a refused click
- Ruling: count correction onto a no-cost item refused for staff without costs.view (`cost_required`) — accepted, protects margins — cost: they ask a manager

## Carried to Phase 2b / before release
- Hide edit/restore on variants of an archived product (server already refuses).
- A product picked by name whose variants are still loading is not counted as pending: Save can go without that line.
- Deep pages of status=out are slow (page 2,600 ≈ 0.7 s); catalogs over 2,000 products unmeasured.
- Labels: unknown ids vanish silently; brand is the part truncated on thermal labels; tests for CODE128 fallback and error state.
- Toolbars wrap at 1280 px with the Columns button alone on a row.
- Shop-wide barcode generation can deadlock against AddVariants (retried; reserve the block before locking).
- Measured with tests/Perf (group perf, outside composer check): stock reads 87–188 ms at 50k variants under load.
