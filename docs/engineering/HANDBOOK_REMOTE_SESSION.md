# Handbook — continuing Optics ERP in a remote (cloud) session

Read this first, then `docs/engineering/PROJECT_STATE.md` ("Resume here") and
`docs/superpowers/notes/phase-3a-sdd/progress.md` (the ledger). Written 2026-12-30 when the owner moved from the local
machine to the cloud.

## 1. Who and how
- Solo owner, thinks in business terms. **Always answer in short Egyptian Arabic**, one recommendation, a question
  only when the decision is truly the owner's.
- Owner standards: `~/.claude/rules/engineering/*` on the owner's machine. They may not exist in the cloud; the
  project copies of what matters are `CLAUDE.md`, `backend/CLAUDE.md`, `frontend/CLAUDE.md`. Key rules:
  - Tests first (seen failing), MySQL not SQLite, zero lint warnings, files under ~200 (frontend) / ~250 (backend).
  - Money stays strings (DECIMAL, BigDecimal, half-up); posted documents are immutable; ledgers append-only with a
    balance updated under a row lock; `client_ref` on money writes; query counts pinned in tests.
  - Every string in ar + en; numbers in `dir="ltr"`; no underlines; skeletons; no raw colours (tokens).
  - Never push/merge/deploy without the owner's yes. Never commit secrets or `.env`.

## 2. Branches
Everything is merged into `main` (2026-12-30, owner's request): phases 0–2b, breadcrumb, brands by kind, sidebar
groups, part A Tasks 1–3, the UI polish round, and the parallel-tests work. Start the next work on a new branch from
`main` (e.g. `phase-3a-cont`); the old branches are kept but add nothing. Gate on `main` after the merge: backend all
green (Pest 1469 in 85 s, now parallel), frontend all green (Vitest 873, login 848 / home 979 kB).

## 3. Environment you need
- PHP 8.4+ with the Laravel extensions, Composer, Node 20 + npm, **MySQL 8** and **Redis** (tests need both).
- `backend/.env` and `backend/.env.testing` are not in git: build them from `backend/.env.example` with your own
  MySQL user. Tenant DB prefix in dev: `ahmed_tenant_` (`TENANCY_DB_PREFIX`).
- `git config core.hooksPath .githooks` once (pre-commit: Pint, Prettier, oxlint on staged files).
- Gate: `scripts/gate` (or `scripts/gate backend` / `frontend`); if Pest hits Composer's 300 s limit use
  `COMPOSER_PROCESS_TIMEOUT=900`. Last green on `main`: Pest 1344+, Vitest 822+, login 846 / home 977 kB.
- The demo shop and its password exist only on the owner's machine. For a browser check create your own:
  `php artisan platform:onboard` (see `backend/CLAUDE.md`).

## 4. How the work runs (Subagent-driven)
- Plan: `docs/superpowers/plans/2026-12-29-phase-3a-cash-sales.md`. Spec (owner-approved):
  `docs/superpowers/specs/2026-12-29-phase-3-sales-jobs-design.md`.
- Per task: brief (the task's section of the plan) → implementer agent (reads `implementer-rules.md`) → reviewer
  agent (reads `reviewer-instructions.md` + `global-constraints.md`) → fix round if Critical/Important → ledger line.
  Those files are in `docs/superpowers/notes/phase-3a-sdd/`.
- Owner's speed-up rulings (2026-12-30): full review only for Tasks 4, 5, 6 (money/stock); Tasks 7+8 one dispatch,
  9+10 one dispatch, reviewed in the final whole-branch review; implementers run only their area's tests while
  working and the full gate once before committing.
- Migration prefix for part A: `2027_01_01_1004NN…` for Task 4, `1005NN` Task 5, and so on.
- Login bundle is at 847 / 850 kB: new screens put their words in feature namespaces (`sales`, `cash`) loaded per
  route, never in `ar.json`.

## 5. What to do next, in order
1. **Parallel tests:** merged into `main` unreviewed (it ran green once, 1469 tests in 85 s). Give it a review and two
   more full parallel runs with the same count as serial; check race tests still use the worker's own DB.
2. **Task 4** — post invoice, payments, allocation, void, refund credit. Carry the Task 3 review items listed in the
   ledger: random-cart test checks the spread rule and per-line gross/net; `Move` refuses a cost on `Sale`; the
   request bounds prices/qty/subtotal to `DECIMAL(14,2)`; `VariantMovements` + the SPA `SourceType` know
   `sales_invoice`; Task 1 parked minors (close lock order, close `client_ref`, actor parameter).
3. Tasks 5, 6 (returns; reads, supplier cash from the drawer, integrity and perf).
4. Tasks 7+8 (drawer screens + sell screen), 9+10 (invoices, customer account tabs, printing, Settings max discount).
5. **Toasts — better place and look (owner request, 2026-12-30).** Today `components/ui/toast.tsx` puts sonner at
   `top-center` with `richColors`; the owner finds the position and look poor. Do:
   - Move them to the bottom, on the reading side's end: `bottom-left` in Arabic / `bottom-right` in English
     (follow `i18n.dir()`), above the phone bottom nav (offset by `--nav-h` + safe area below `lg`), never covering
     the sticky form footers (offset when one is present, or keep them above it).
   - Look: our tokens instead of sonner's rich colours — popover surface, hairline border, `rounded-xl`, the float
     shadow, a small coloured icon/stripe for success/warning/danger, 13px text, Undo/Action as a ghost button in
     `primary`, close button on hover, max 3 visible, stacked, 4 s (errors 6 s), pause on hover, reduced motion.
   - Same in dark and light, ar and en, desktop and 375px. Update the tests that look for toasts and
     `frontend/CLAUDE.md`. Small task, can run alongside a backend task (frontend files only).
6. Final whole-branch review (strongest model), one fix wave, browser walk-through, PROJECT_STATE update, the
   rulings list for the owner, then ask about merging part A into `main`. Then the part B plan (job orders, lab).

## 6. Owner decisions already taken (do not re-ask)
Sale counts at the order; drawer with shifts and counting, one responsible cashier per shift, close and reopen on a
cashier change; every pair of glasses gets a job order (in-house lenses skip the lab); a lab is a supplier with an
account; prices include 14 % VAT; discount limit 10 % by default; installments later; WhatsApp later.
