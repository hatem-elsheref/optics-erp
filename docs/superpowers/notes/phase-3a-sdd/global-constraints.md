## Global Constraints

- Money `DECIMAL(14,2)`, cost `DECIMAL(14,4)`, fixed-decimal strings in JSON, BigDecimal, half-up; prices include
  VAT; a line's VAT = `net_total × rate / (100 + rate)` rounded half-up to 2 places; invoice VAT = sum of line VAT.
- Header discount spread over lines by value exactly to the piaster: every line rounds down, the line with the largest
  value takes the remainder (same rule as goods receipts).
- Stock leaves only through `MoveStock` (`sale`, `sale_return`); never below zero; outbound allowed for archived items.
- Every ledger is append-only with a balance maintained under a row lock in the same transaction; a test proves
  balance = sum of ledger after every step.
- Lock order: sequence → shift → customer or supplier → invoice(s) → products (shared) → levels (variant order) →
  the party's other documents in id order. Deadlock retry `DB::transaction(..., attempts: 3)`.
- Every money/stock write takes `client_ref` (ULID per form mount) through `ClientRef::once`; a replay returns the
  first document with 200.
- Branch-scoped documents are written in the current branch only; warehouses refuse selling, shifts and returns with
  `branch_not_shop` (`RequireShop`); forms freeze the opened branch (`useOpenedBranch` + `OpenedInBanner`).
- Cash in or out (sale payment, customer payment, refund, expense, hand-over, supplier payment from the drawer) needs
  the branch's open shift: `shift_not_open`; a cash-out never takes the expected cash below zero:
  `drawer_insufficient`.
- Cost and margins omitted (key absent) without `costs.view`. Every write audited in its transaction.
- Numbers: shift `SH-<BRANCH>-YYYY-NNNNNN`, invoice `INV-…`, customer payment `CP-…`, return `RT-…` (branch + year
  sequences).
- New error codes (documented in `backend/CLAUDE.md`, translated in the SPA): `shift_not_open`, `shift_already_open`,
  `shift_closed`, `shift_not_holder`, `drawer_insufficient`, `customer_required_for_balance`, `discount_over_limit`,
  `price_override_forbidden`, `return_exceeds_sold`, `payment_not_voidable`, `no_credit`; reused `stock_insufficient`,
  `branch_not_shop`, `unique`.
- Frontend: files < ~200 lines, query keys from the factory (tenant + branch for branch data), no raw fetch, no
  underline, numbers in `dir="ltr"`, every string ar + en (feature namespaces loaded per route), skeletons, empty and
  error states, Clear filters last and disabled when nothing is set. Login first-load ≤ 850 kB raw (845 now).
- Tests first and seen failing; query counts pinned on every list/detail; reads < ~150 ms on a large seed.

## Review Focus
