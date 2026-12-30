# Project state — Optics ERP

_Kept by the project-quality skill. Update at the end of every working session._

## Stage
**B — Building**, MVP phase 3 part A (cash drawer, sales invoice, payments, returns) on branch `phase-3a-cash-sales`.
Phases 0, 1, 2a, 2b, the breadcrumb/brands/sidebar work are merged into `main`. Pushed to `origin` on 2026-12-30
(owner moved to a cloud session).

## Resume here (cloud session) — handbook: `docs/engineering/HANDBOOK_REMOTE_SESSION.md`
- Plan: `docs/superpowers/plans/2026-12-29-phase-3a-cash-sales.md` (10 tasks). Spec:
  `docs/superpowers/specs/2026-12-29-phase-3-sales-jobs-design.md` (owner-approved).
- Work log (ledger, rulings, briefs, reports): `docs/superpowers/notes/phase-3a-sdd/progress.md` — the local
  `.superpowers/` folder is git-ignored and did not travel.
- Done and reviewed: Task 1 (shifts, dbd8af7), Task 2 (customer ledger, a02b633), Task 3 (invoice pricing, 4c077da).
  Also on the branch: toolbar alignment (f436787) and the UI polish round (846f099..13004b8).
- Stopped mid-way: making Pest run in parallel. Its unfinished, unreviewed work is on branch `wip/parallel-tests`
  (not merged into `phase-3a-cash-sales`). Finish it (3 green parallel runs, same test count as serial) or drop it.
- Next: Task 4 (post invoice, payments, allocation, void, refund) with the Task 3 carry-overs listed in the ledger.
- Owner's speed-up rulings: full review only for Tasks 4–6; Tasks 7+8 and 9+10 dispatched together, reviewed in the
  final whole-branch review; implementers run area tests while working, the full gate once before committing.
- Local-only: MySQL credentials and the demo password are in git-ignored files on the owner's machine; a cloud
  session needs its own MySQL/Redis to run the backend gate.

## Stack
Backend: Laravel 13, PHP (Herd), MySQL, stancl/tenancy (database per tenant, prefix `ahmed_tenant_` in dev), Sanctum
SPA cookies, Pest, Larastan 6. Frontend: React 19, Vite 8, TypeScript 7, Tailwind 4, Radix + Headless UI, TanStack
Query/Table, rhf + zod, i18next (ar default, en lazy), motion, Vitest + MSW. Node 20 (EOL — upgrade before release).

## Quality gate
| Level | Command | Last result |
|---|---|---|
| 1 all | `scripts/gate` (or `scripts/gate backend` / `frontend`) | 2026-12-29, a19257c: all green, run by the controller — Pest 1344, Vitest 822, PHPStan 0, lint 0 warnings, login 844 / home 967 kB |
| 1 hook | `.githooks/pre-commit` (`git config core.hooksPath .githooks`) | active in this clone |
| 2 phase | whole-branch review, browser walk-through, large-seed timings, bundle | phase 2b: final review + one fix wave + scoped re-review clean; controller browser walk (ar/en, desktop/375); perf reads ≤ 150 ms (statement 68 ms, transfers 83 ms) |
| 3 release | hardening + production simulation | not yet (planned after MVP phase 6) |

## Budgets
- List/report/dashboard reads < 150 ms on the perf seed (`tests/Perf`, group `perf`; 50k variants, 100k ledger rows).
- First-load JS: login ≤ 850 KB raw (844 / 270 gzip now — 6 KB headroom; move zod/strings off the login closure before phase 3), home ≤ 1,000 KB raw (967 / 327 now).

## Standards gap list (ranked)
| ID | Severity | Area | Gap | Plan |
|---|---|---|---|---|
| G1 | P2 | Security | Login throttling not hardened for production | before first customer |
| G2 | P2 | Observability | No request id in queued jobs, no error tracker, no health endpoint | hardening |
| G3 | P2 | Runtime | Node 20 EOL | upgrade before release |
| G4 | P2 | Tests | No Playwright E2E for money/stock workflows | hardening |
| G5 | P3 | Ops | Upload limit 8M, `schedule:run`, real label print, HEIC test not verified | hardening |
| G6 | P3 | Perf | One-letter stock search 144–171 ms | accepted |

## Open risks and decisions waiting for the owner
- Existing shops do not get new permissions on their roles automatically (by design); owner ticks them.
- Nothing pushed: `main` and `phase-2b-suppliers` exist only on this machine.
- Unlinked supplier return is valued at the cost typed, even above the stock value — cap it or not?
- Receipts filter "paid" also lists fully returned receipts (the badge says "returned").
- Demo tenant holds test supplier S-000001, GRN-CCC-2026-000001, SR-CCC-2026-000001 and payments (one voided).

## Next actions
1. Owner decides: merge `phase-2b-suppliers` into `main` (and push to GitHub — nothing is pushed yet).
2. Phase 3 start, first task: login first-load headroom (zod/strings off the login closure), shell root error boundary,
   branch deactivation refused while a transfer is in transit, replay-after-changed-body for client_ref, a two-connection
   client_ref race test, Pest suite time (216 s; Composer's 300 s limit).
3. MVP phases 3 (job orders), 4 (invoices), 5 (WhatsApp), 6 (reports), then hardening (level 3).
Rulings of phase 2b: docs/superpowers/notes/2026-12-29-phase-2b-rulings-ledger.md.

## Last verified checkpoint
Commit a19257c on `phase-2b-suppliers`, 2026-12-29: `scripts/gate` all green, run by the controller (Pest 1344, Vitest
822, bundle login 844 / home 967 kB).
