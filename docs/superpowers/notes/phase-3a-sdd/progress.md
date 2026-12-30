# SDD ledger — plan: docs/superpowers/plans/2026-12-29-phase-3a-cash-sales.md
Spec: docs/superpowers/specs/2026-12-29-phase-3-sales-jobs-design.md. Branch phase-3a-cash-sales from main 398a29b.

## Pre-flight scan
| Pair / task | Produces vs consumes | Found |
|---|---|---|
| T1→T4,T5,T6 | OpenShiftLock::forBranch, PostCashMovement::handle | consistent |
| T2→T4,T5 | PostCustomerEntry::handle, Customer::lockForPosting | consistent |
| T3→T4 | PriceInvoice::handle, PricedInvoice | consistent |
| T4→T5 | invoice lines net_total/unit_cost/returned_quantity, AllocateCustomerPayments | consistent |
| T6 (Suppliers RecordPayment) vs lock order | shift locked before supplier | consistent with Global Constraints |
| T1 migrations vs main | plan names 2026_12_31_1001xx; main already has 2026_12_31_100100_create_brand_kinds | CONFLICT (same prefix) |
| T1 self | Step 3 "writes a float movement only as the opening balance — no movement row" contradicts itself; spec §6.2 lists type float | CONFLICT |
| T3 self | MovementType sale outbound, cost from level; sale_return needs cost | consistent |
| T7/T8 | useCurrentShift produced in T7, consumed T8 | consistent |
| T9/T10 | sales feature vs customers feature: tabs call API from customers/api.ts (features never import each other) | consistent |
| T10 | Settings sales.max_discount_percent written by T3 default, edited in T10 | consistent |

Ruling: part A migrations use the prefix 2027_01_01_1001NN (100100 shifts … 100500 returns) — plan's 2026_12_31 prefix collides with brand_kinds on main — cost: none.
Ruling: OpenShift writes NO movement row; expected_cash starts at opening_float and changes only with cash movements; CashMovementType has no  case (spec §6.2's list is read as the drawer's money sources; the formula in §6.1/§6.2 wins) — cost if wrong: a report wanting the float as a row adds it from cash_shifts.opening_float.
Task 1: dispatched (base 398a29b)
Ruling: a cash-out racing a close is refused `shift_not_open` (no shift is open once the close commits), not `shift_closed` — the invariant (no cash lands in a closed shift; a close counts in-flight cash) holds — cost: none.
Ruling: PostCashMovement source nullable + optional clientRef accepted (expenses have no source document); tests under tests/Feature/Tenant/Cash accepted (tenant setup lives there).
Ruling: frontend gate red during Task 1 came from the parallel UI-polish agent's uncommitted files, not Task 1; Task 1's own frontend files pass alone.
Task 1: complete (commits 398a29b..dbd8af7, review clean; 0 Critical/Important)
Parked (Task 1 minors, for Task 6 carry-over): close/cash-write lock order on open_branch vs pk (deadlock retried); close takes client_ref or answers a repeat by the same closer with the closed shift; close-field guard only when status becomes closed; PostCashMovement actor param instead of Auth::id(); tests: current shift money for cash.view_all non-holder, closed holder reads own shift. Report loads all movements: accepted (one day).
Note: SPA errors.* for the cash codes belong to Task 7.
Task 2: dispatched (base dbd8af7)
Ruling: customer opening set twice → `opening_already_set` (existing supplier code wins over the brief's `unique`); customer routes aligned with supplier ones (POST opening-balance, statement/export) — commit f7b489d.
Note: UI polish round committed on this branch (846f099..13004b8), frontend only, outside the plan; login 847/850.
Task 2 review: Needs fixes — Important: no two-connection race test for the customer ledger. Fix round 1 sent (race test + mutation check, DateRange to app/Shared, minors).
Ruling: CustomerStatement duplicates SupplierStatement (plan-mandated "copy the shape") — parked for the whole-branch review; DateRange moved to Shared now — cost: a running-balance fix must be made twice until merged.
Ruling: opening balance takes no client_ref (same as supplier opening; a replay gets opening_already_set) — accepted exception.
Task 2 fix round 1: a02b633 (re-review dispatched). Task 3: dispatched (base a02b633)
Task 2: complete (commits dbd8af7..a02b633, review clean after 1 fix round)
Owner (2026-12-30): speed up, four changes approved:
Ruling: (a) parallel Pest is its own small task right after Task 3 (before Task 4) — tenant DB per worker, gate uses it.
Ruling: (b) full per-task review stays for Tasks 4, 5, 6 (money/stock); screen Tasks 7–10 get no per-task review, only the controller's cheap gates + the whole-branch final review — cost: UI defects found later, in one batch.
Ruling: (c) implementers run only the tests of the area they touch while working, the full gate once before committing.
Ruling: (d) Tasks 7+8 (drawer screens + sell screen) are one dispatch; Tasks 9+10 (invoices + customer account/print) are one dispatch.
Task 3 report: DONE_WITH_CONCERNS (4c077da). Carry to Task 4: VariantMovements + SPA SourceType must know sales_invoice / sales_return; Task 10: settings editor checks settings.manage (manage-settings ability undefined — verify).
Ruling: a near-total discount whose remainder exceeds the largest line spills the leftover to the other lines in order, each capped at its value — accepted (no negative line net).
Task 3 review dispatched; parallel-tests task dispatched alongside (test infra only).
Task 3: complete (commits a02b633..4c077da, review clean; minors carried to Task 4)
Carry to Task 4 (from Task 3 review): (1) PriceInvoiceTest random carts also assert the spread rule when no spill (non-carrier share = floor(gross×discount/subtotal), carrier = first largest gross) and count spill hits > 0; (2) per line gross = price×qty and net = gross − share; (3) Move refuses a unitCost on Sale; (4) StoreInvoiceRequest bounds unit price, quantity, subtotal to DECIMAL(14,2), vat_rate ≤ 100; (5) rename SalesSettingsTest "lets a cashier discount up to 10 %" (default only); (6) VariantMovements + SPA SourceType/documentPath know sales_invoice (+ sales_return in Task 5).
Task 4 waits for the parallel-tests task (test infra changes).
Parallel-tests task: STOPPED mid-way by the owner (2026-12-30) to move to the cloud; its unfinished, unreviewed work is on branch wip/parallel-tests (not merged). Next: finish/verify it (3 green parallel runs, same count as serial) or drop it, then Task 4.
Owner (2026-12-30): toasts — move to the bottom and restyle (handbook §5 item 5).
