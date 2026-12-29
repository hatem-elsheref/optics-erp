# Phase 3 — Sales, cash drawer and job orders (design)

Status: owner answers in; waiting for the owner's approval of the document, 2026-12-29. Builds on Phase 0 (tenancy, branches, roles, audit), Phase 1 (customers,
prescriptions), Phase 2 (catalog, stock, suppliers, purchases, transfers). Replaces the old "Phase 3 job orders" and
"Phase 4 invoices" of the MVP plan: they are one phase because a sale and its job order are one event in a shop.

## 1. Intent

An optical shop's day: a customer is examined (or brings a prescription), picks a frame and lenses, pays a deposit and
leaves; the order goes to the lab, comes back, is fitted, is marked ready, and the customer returns, pays the rest and
collects. Walk-in customers also buy sunglasses, solutions, cases. Without this phase the shop cannot sell from the
system; with it, a shop can run its whole day here: sell, take money, follow every order to the customer's hands, and
count the drawer at night.

Success: a cashier sells and takes a deposit in under a minute; nobody can lose track of an order; the drawer count at
night shows exactly who is short; every balance (customer, lab, drawer, stock) is the sum of its ledger.

## 2. Goals, non-goals, anti-goals

Goals
- Cash drawer per branch with shifts: open with a float, sell and take money only in an open shift, cash out with a
  reason (expense, hand-over), close by counting; the shift shows expected vs counted and the difference.
- Sales invoice: stocked items (frames, sunglasses, solutions, accessories, stock lenses, contact lenses), lab-ordered
  lenses (part B), and service lines; header discount; prices include VAT; posted at once and immutable.
- Payments: deposit at sale, the rest later; methods cash, card, InstaPay, wallet, bank transfer; several per invoice.
- Customer account: an immutable ledger and a maintained balance (what the customer owes; negative = credit), payments
  allocated to the oldest open invoices (or picked ones), every invoice shows paid / partly paid / unpaid / returned.
- Returns: a return note against an invoice; stocked items go back to stock; the money first lowers what is still owed
  on that invoice, the rest is refunded in cash from the open shift or kept as credit on the customer's account.
- Job orders (part B): one per pair of lab lenses, linked to the invoice and the prescription; stages; lab = a supplier
  marked "lab"; when the lenses come back the lab cost goes on the lab's supplier account; ready orders on the home
  page; delivery collects the rest; a WhatsApp button with a ready message.
- Printing from the browser: thermal receipt 80 mm, invoice A4/A5 (PDF via print), job ticket for the lab (A5), shift
  report.

Non-goals (this phase)
- Installment plans with due dates (a deferred balance on the customer's account is enough for now).
- ETA e-invoice submission (fields kept ready: product codes, VAT per line, buyer tax id optional).
- Automatic WhatsApp (Cloud API) — only a wa.me button with a prepared message.
- A drawer per cashier; several open shifts per branch; card terminal integration; loyalty points, coupons.
- Shop expenses screen and profit reports (reports phase); cheque life cycle.

Anti-goals (would make this a failure even if it works)
- Any way to change a posted invoice, payment, return or closed shift in place.
- A balance (customer, lab, drawer, stock) that can drift from its ledger, or money counted twice by a double click.
- A sale or payment recorded in a branch other than the one the cashier opened the form in.
- Cost or margins visible to someone without `costs.view`.
- A cashier able to hand over an order with money still owed without a permission that says so.

## 3. Constraints

- Same architecture as Phases 0–2: Modules `Sales`, `Cash`, `Jobs` (`app/Modules/<Module>/{Actions,Queries,...}`);
  Actions take readonly DTOs; one Action per write; `{data, meta}` responses; error codes in the envelope, documented
  in `backend/CLAUDE.md` and translated in the SPA.
- Money `DECIMAL(14,2)`, cost `DECIMAL(14,4)`, BigDecimal arithmetic, half-up; VAT-inclusive prices (owner, Phase 2
  §16): a line's VAT is extracted from its net total at the product's `vat_rate`.
- Stock leaves only through `MoveStock` with new types `sale` and `sale_return`; never below zero; archived items can
  still be sold (outbound always allowed).
- Balances: append-only ledger + maintained balance updated under a row lock in the same transaction (as
  `supplier_ledger`). Numbers per branch and year from the sequence table, inside the writing transaction.
- Idempotency: every money or stock write takes a `client_ref` (ULID per form mount) through `ClientRef::once`.
- Forms freeze the branch they were opened in (`useOpenedBranch` + `OpenedInBanner`); warehouses cannot sell
  (`RequireShop` → `branch_not_shop`).
- Tests on MySQL; query counts pinned for every list/detail; a seeded mixed-sequence integrity test like
  `MixedSequenceTest`; every list under ~150 ms on a large seed; login first-load ≤ 850 kB raw.

## 4. Approaches considered

1. **The invoice is the centre; a job order belongs to an invoice line (chosen).** Matches the owner's ruling that a
   sale counts when ordered: the invoice is posted first (stock leaves, the sale counts that day), the job order only
   follows the work. The customer account, drawer and lab account reuse the ledger pattern already proven on suppliers.
2. Job order as its own document that produces an invoice at delivery — fits "sale at delivery", which the owner
   rejected; needs reserved stock and deposits held as advances.
3. One generic document engine for purchases and sales — more abstraction, and a change for one side risks the other.

## 5. Decided by the owner (2026-12-29)

- The sale counts **at the order**: the invoice is posted when the customer pays the deposit; the frame leaves stock
  then; the rest is owed until delivery.
- The cash drawer works with **shifts and counting**.
- The lab is **a supplier with an account** (marked "lab").
- Approach 1; the phase is built in **two parts** with one design doc: A = drawer, invoice, payments, customer account,
  returns, printing; B = job orders, lab, delivery, ready list, WhatsApp button.

## 6. Data model (tenant DB)

### 6.1 `cash_shifts` (branch-scoped)
`id`, `branch_id`, number `SH-<BRANCH>-YYYY-NNNNNN`, `status` (`open` | `closed`), `opened_by`, `opened_at`,
`opening_float`, `closed_by`, `closed_at`, `expected_cash`, `counted_cash`, `difference` (counted − expected),
`close_note`. At most one open shift per branch: a generated column `open_branch` (= `branch_id` when open, else
null) with a unique index. A closed shift is immutable.

### 6.2 `cash_movements` (branch-scoped, immutable)
`id`, `shift_id`, `branch_id`, `type` (`float`, `sale_payment`, `customer_payment`, `refund`, `expense`, `handover`,
`supplier_payment`), `amount` signed (+ into the drawer), `reason`, `source_type` + `source_id`, `user_id`,
`created_at`. Only cash moves the drawer; `expected_cash` = opening float + sum of the shift's cash movements.
Non-cash payments carry `shift_id` too (for the shift report) but write no cash movement.

### 6.3 `sales_invoices` + `sales_invoice_lines` (branch-scoped, immutable)
- Number `INV-<BRANCH>-YYYY-NNNNNN`, given at post (there are no server drafts: the SPA holds the cart).
- Header: `customer_id` (nullable: walk-in), `shift_id`, `sold_on` (business date, never future), `sold_by`,
  `subtotal`, `discount`, `vat`, `total`, `paid` (maintained from allocations), `returned` (maintained), `status`
  (`unpaid` | `partial` | `paid` | `returned`), `note`, `client_ref` (unique nullable).
- Lines: `type` (`product` | `lens_order` | `service`), `variant_id` (product), `product_id` (lens_order),
  `description` (service; product/lens name snapshot), `quantity` (> 0; lens_order = pairs), `unit_price`
  (VAT-inclusive, from the catalog unless overridden), `price_overridden` bool, `discount_share` (header discount
  spread by value, exact to the piaster), `net_total`, `vat_rate`, `vat`, `unit_cost` (stocked: the branch average at
  sale, written by `MoveStock`; hidden without `costs.view`), `returned_quantity` (maintained).
- Posting writes a `sale` movement per product line, a customer ledger entry `invoice` for `total` when a customer is
  set, and the payments given with it.
- A walk-in invoice (no customer) must be paid in full at posting (`customer_required_for_balance`).

### 6.4 `customer_payments` (recorded in a branch, counted shop-wide)
Number `CP-<BRANCH>-YYYY-NNNNNN`; `customer_id` (nullable only for a walk-in invoice's own payment),
`sales_invoice_id` (nullable: on-account payment), `shift_id`, `amount` > 0, `method` (`cash`, `card`, `instapay`,
`wallet`, `bank_transfer`), `reference`, `paid_on`, `status` (`posted` | `void`), void fields, `client_ref`.
Cash writes a `sale_payment` / `customer_payment` drawer movement. Void only inside the same open shift (a closed shift
is never changed); writes the reverse ledger entry and a reversing cash movement.

### 6.5 `customer_ledger` (shop-wide, immutable) + `customer_payment_allocations`
Ledger as `supplier_ledger`: `type` (`invoice`, `payment`, `payment_void`, `return`, `refund`), signed `amount`
(+ the customer owes more), `balance_after`, `branch_id`, source, `occurred_on`, `user_id`. `customers.balance`
maintained. Allocations as suppliers' (`AllocatePayments` pattern): a payment goes to the invoice it was taken on,
else oldest open invoices first, else stays as credit; invoice `paid` and `status` maintained.

### 6.6 `sales_returns` + lines (branch-scoped, immutable)
Number `RT-<BRANCH>-YYYY-NNNNNN`; `sales_invoice_id` (required), `returned_on`, `reason`, `total`, `refund_method`
(`cash` | `credit`), `refunded` (cash out), `client_ref`. Lines reference invoice lines with `quantity` ≤ still
returnable; value = the line's net per unit × quantity. Product lines write `sale_return` movements at the line's
`unit_cost`. Money: first lowers what is still owed on that invoice; the rest is refunded in cash from the open shift
(`refund` cash movement) or left as credit (negative balance). Ledger entry `return` for the full value, plus `refund`
for the cash paid back.

### 6.7 `job_orders` + `job_order_events` (part B, branch-scoped)
- Number `JOB-<BRANCH>-YYYY-NNNNNN`; `sales_invoice_id`, `sales_invoice_line_id` (the lens_order line; one job per
  pair), `customer_id`, `prescription_id` (nullable for an outside one-off), a snapshot of the lens values used (OD/OS
  SPH, CYL, AXIS, ADD, prism, PD, fitting height), lens `product_id`, coatings, `frame` (`invoice_line_id` of the
  frame, or `own_frame` with a description), `lab_supplier_id` (a supplier with `is_lab`), `lab_cost`
  (`DECIMAL(14,2)`, hidden without `costs.view`), `expected_on`, `work_notes` (rimless drilling, centring), `status`.
- Status: `new` → `at_lab` (lab chosen, sent) → `fitting` (lenses back; lab cost entered → supplier ledger entry
  `lab_job` on the lab) → `ready` → `delivered`; `redo` from `fitting`/`ready` back to `at_lab` with a reason (a
  second lab cost if the lab charges); `cancelled` only through a return of its lens line. Every change is an event
  (who, when, from, to, note).
- Delivery: refused while the invoice still has an outstanding amount (`balance_due`) unless the user holds
  `sales.defer_balance` and the invoice has a customer.
- `suppliers.is_lab` bool (editable on the supplier form).

## 7. Permissions (new groups, labels ar/en)

- `sales`: `sales.create` (sell, take customer payments), `sales.discount` (header discount up to the shop's maximum
  percent, setting default 10 %), `sales.discount_unlimited`, `sales.price_override`, `sales.return`,
  `sales.defer_balance`.
- `cash`: `cash.operate` (open/close the branch shift, cash out an expense or hand-over), `cash.view_all` (every
  shift report, not only the open one).
- `jobs` (part B): `jobs.view`, `jobs.manage` (move stages, choose the lab), `jobs.lab_cost` (enter lab cost; also
  needs `costs.view` to see it later).
- Default roles for new shops: cashier gets sales.create, sales.discount, cash.operate, jobs.view; optometrist gets
  jobs.view; lab technician gets jobs.view, jobs.manage; storekeeper unchanged; owner all.

## 8. Flows

- **Open shift** → float counted → shift open. Selling, collecting, refunding cash, paying a supplier in cash all
  refuse with `shift_not_open` when the branch has none.
- **Sell**: scan or search items (same `ScanLineEntry` pattern), add service lines, discount, pick customer (optional
  for a full payment), take one or more payments → post → print receipt / invoice. Prices from the catalog; a changed
  price needs `sales.price_override`.
- **Collect later**: from the customer page or the invoice: a payment that goes to that invoice (or oldest open).
- **Return**: from the invoice: pick lines and quantities → refund cash or keep credit → print.
- **Cash out**: expense or hand-over with a reason. **Close**: count cash → expected, counted, difference → print.
- **Supplier payments in cash** (existing screen): now come out of the branch's open shift (`supplier_payment` cash
  movement); other methods unchanged.
- **Job order** (part B): created with the invoice for each lab-lens line → send to lab → lenses back (lab cost) →
  fitting → ready (home "ready to collect", WhatsApp button) → delivery (collect the rest, mark delivered) → print.

## 9. Lock order (extends the Phase 2 rule)

sequence → shift (branch) → customer or supplier → invoice(s) / receipt(s) → products (shared) → levels (variant
order) → supplier_variant_prices → the party's other documents in id order. Every new Action follows it; a race test
with two MySQL connections for: two payments on one invoice, sale vs return of the last unit, close shift vs a cash
payment.

## 10. API (tenant; `auth:sanctum`; branch header on branch-scoped writes)

- `GET/POST /cash/shifts`, `GET /cash/shifts/current`, `POST /cash/shifts/{id}/close`, `POST /cash/movements`
  (expense / hand-over), `GET /cash/shifts/{id}` (report).
- `GET /sales/invoices` (q, customer, status, date range, page), `POST /sales/invoices`, `GET /sales/invoices/{id}`.
- `POST /sales/payments`, `POST /sales/payments/{id}/void`; `GET /customers/{id}/statement` (+ CSV),
  `GET /customers/{id}/invoices?open=1`.
- `POST /sales/returns`, `GET /sales/returns/{id}`.
- Part B: `GET /jobs` (status, lab, overdue, page), `GET /jobs/{id}`, `POST /jobs/{id}/stage`, `POST /jobs/{id}/deliver`.
- New error codes: `shift_not_open`, `shift_already_open`, `shift_closed`, `customer_required_for_balance`,
  `discount_over_limit`, `price_override_forbidden`, `return_exceeds_sold`, `refund_exceeds_paid`, `balance_due`,
  `job_stage_invalid`, `not_a_lab`; reused: `stock_insufficient`, `branch_not_shop`.

## 11. Frontend

- **Sell screen** (`/sales/new`): scan field and item search, cart lines with quantity/price, services, discount,
  customer picker (with "new customer" in a sheet), payments panel (method chips, amounts, remaining), Post — keyboard
  first (Enter adds, F2 pays, Esc clears with confirm), leave-guard on a non-empty cart, form frozen to the opened
  branch, idempotent post. Phones: one column, payment in a bottom sheet.
- **Invoices list** and **invoice page** (lines, payments, returns, jobs, print buttons, collect, return).
- **Drawer**: header chip "Shift open since 09:12" / "No open shift" with Open; shift page with movements, cash out,
  close dialog (count by note values optional, total required), shift report print.
- **Customer page**: new tabs Invoices, Statement (running balance, print, CSV), balance badge, "Collect" action.
- **Jobs** (part B): board by stage (columns on desktop, segmented list on phone) and list, job page with timeline,
  stage actions, lab ticket print, WhatsApp button; home "ready to collect" and "late" chips.
- **Print**: thermal 80 mm receipt (shop name, branch, number, lines, VAT, paid, remaining, QR of the number), A4/A5
  invoice, A5 lab ticket with the lens values in `dir="ltr"`, shift report — all `@media print`, no PDF library.

## 12. Testing and gates

As Phase 2: every rule, code and permission has a feature test; ledgers = balances after every step of a seeded mixed
sequence (sales, payments, voids, returns, shifts, lab costs); race tests on real MySQL connections; query counts
pinned; large-seed timings for invoices list, customer statement, jobs board, shift report; browser walk-through of
every new screen (desktop + 375, ar + en, light + dark, real/empty/error); thermal receipt printed once on a real
80 mm printer by the owner before release.

## 13. Left to the builder

Exact screen layouts within DESIGN.md; the thermal receipt's typography; which list filters ship first; board vs list
default for jobs; how note-value counting is shown at close; CSV columns.

## 14. Lead's calls (2026-12-29, check while reading)

1. No server drafts for invoices: the cart lives in the browser until posted (simpler, nothing half-saved).
2. One invoice can carry several job orders (e.g. a distance pair and a reading pair).
3. Walk-in sales need no customer only when paid in full; any balance needs a customer.
4. Service lines are free text with a price (fitting, exam fee); a service catalog can come later.
5. Discount: up to a shop setting (default 10 %) with `sales.discount`; more needs `sales.discount_unlimited`.
6. One open shift per branch, shared by the cashiers on duty; a drawer per cashier later if needed.
7. Cash supplier payments (and lab payments) now come out of the open shift of the branch they are recorded in.
8. A payment can be voided only inside the same open shift; after closing, fix with a new entry.
9. Returns lower what is still owed first; the rest is refunded in cash or kept as credit (the cashier picks).
10. The lab cost goes on the lab's account when the lenses come back (stage `fitting`), not when the order is sent.
11. A remake goes back to `at_lab` with a reason; a second lab charge, if any, is a second lab-cost entry.
12. Existing shops do not get the new permissions automatically (same rule as before); new shops do.

## 15. Builder-check rulings (lead's calls, 2026-12-29)

1. **Cash supplier payments**: a cash payment has "from the drawer" (default on when the branch has an open shift).
   On → a `supplier_payment` cash movement in the open shift; off → paid from outside the drawer (safe, owner's
   pocket), no cash movement. Warehouses never open shifts; their cash payments are always "outside". No cash-out
   (expense, hand-over, supplier payment, refund) may take the expected cash below zero: `drawer_insufficient`.
2. **Lab cost**: a separate action "record lab cost" (`jobs.lab_cost`), allowed from `at_lab` onward, not a
   condition of moving to `fitting`; a job may be delivered with no cost entered, and a "lab cost missing" filter
   lists them. Each cost is a `lab_job` entry on the lab's supplier ledger, per job; lab payments go on account
   (they are not allocated to jobs); the lab's monthly bill is checked against its statement.
3. **Go-live with existing data**: customers get an opening balance (`opening` ledger entry, once, dated, with
   `customers.manage`) like suppliers. Orders already in progress at go-live are entered as normal invoices dated on
   their real sale date (past dates allowed) with the deposit as a payment of method `previous_system` that never
   touches the drawer (permission `settings.manage`); their job orders then follow normally.
4. **Returning a lab-lens line**: allowed at any stage; its job becomes `cancelled`; a lab cost already recorded
   stays on the lab's account (custom lenses do not go back); the refund follows the normal return rule (lower what is
   owed first, then cash or credit).
5. **Branches**: a customer may pay in any branch (cash goes into that branch's open shift; the payment is still
   allocated shop-wide). A return is made only in the branch that sold the invoice (its stock and shift); another
   branch can see the invoice and point the customer there.
6. **Customer credit**: a credit (negative balance) is applied automatically to the customer's open invoices, oldest
   first, as on suppliers. A customer with credit and nothing open may take it back as cash from the open shift
   (`refund` cash movement, ledger `refund`), with `sales.return`.

## 16. Owner answers (2026-12-29)

1. **A shift has one responsible cashier** (`holder_id`, set at open). When cashiers change, the leaving cashier
   closes the shift and counts the drawer; the next opens a new shift with the counted cash as its float. Every
   shortage or surplus therefore belongs to one person. "One open shift per branch" stays; `handover` means money
   taken out to the owner or the safe, never a change of cashier. This replaces lead's call 6.
2. **Every pair of glasses made for a customer gets a job order**, whatever the lens: a `lens_order` line (lab) or a
   stocked lens line fitted in the shop. In-house jobs skip `at_lab` (`new` → `fitting` → `ready` → `delivered`),
   have no lab and no lab cost; lab jobs follow the full path. A job is linked to the invoice line(s) of its lenses
   (`sales_invoice_line_id` becomes the lens line, stocked or ordered) and `lab_supplier_id` / `lab_cost` are
   nullable. The sell screen asks "make a job order" for any frame + lens pair (default on). Both kinds appear on the
   jobs board and in "ready to collect".
