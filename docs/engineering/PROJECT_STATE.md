# Project state — Optics ERP

_Kept by the project-quality skill. Update at the end of every working session._

## Stage
**B — Building**, MVP phase 2b (suppliers, purchases, transfers). Confirmed by the owner's plan (MVP phases 0–6,
hardening before the first real customer).
Evidence: phases 0, 1, 2a merged into local `main`; phase 2b in progress on `phase-2b-suppliers` (tasks 1–3 of 10
done); no production deploy; `origin` holds only an old branch.

## Stack
Backend: Laravel 13, PHP (Herd), MySQL, stancl/tenancy (database per tenant, prefix `ahmed_tenant_` in dev), Sanctum
SPA cookies, Pest, Larastan 6. Frontend: React 19, Vite 8, TypeScript 7, Tailwind 4, Radix + Headless UI, TanStack
Query/Table, rhf + zod, i18next (ar default, en lazy), motion, Vitest + MSW. Node 20 (EOL — upgrade before release).

## Quality gate
| Level | Command | Last result |
|---|---|---|
| 1 all | `scripts/gate` (or `scripts/gate backend` / `frontend`) | 2026-12-29, 7be18d8: green — Pest 1183, Vitest 699, PHPStan 0, lint 0 warnings |
| 1 hook | `.githooks/pre-commit` (`git config core.hooksPath .githooks`) | active in this clone |
| 2 phase | whole-branch review, browser walk-through, large-seed timings, bundle | last: phase 2a (5d69348) |
| 3 release | hardening + production simulation | not yet (planned after MVP phase 6) |

## Budgets
- List/report/dashboard reads < 150 ms on the perf seed (`tests/Perf`, group `perf`; 50k variants, 100k ledger rows).
- First-load JS: login ≤ 850 KB raw (828 / 266 gzip now), home ≤ 1,000 KB raw (948 / 320 now).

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
- Nothing pushed: `main` exists only on this machine.

## Next actions
1. Phase 2b task 4: goods receipts (draft, post, void, discount spread) — ledger
   `.superpowers/sdd/2026-12-29-phase-2b-suppliers-purchases-transfers/progress.md`.
2. Tasks 5–10, final whole-branch review, owner merge decision.
3. MVP phases 3 (job orders), 4 (invoices), 5 (WhatsApp), 6 (reports), then hardening (level 3).

## Last verified checkpoint
Commit 7be18d8 on `phase-2b-suppliers`, 2026-12-29: `scripts/gate` green (implementer run), controller re-ran lint,
typecheck, Pint and PHPStan: clean.
