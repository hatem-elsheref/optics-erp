# Rules every implementer follows (optics-erp, phase 3a)
- Read: ~/.claude/rules/engineering/{mindset,quality-gate,backend-laravel,frontend-react,ui-design,ui-kit,lessons}.md,
  backend/CLAUDE.md, frontend/CLAUDE.md, the spec (docs/superpowers/specs/2026-12-29-phase-3-sales-jobs-design.md),
  and the plan's Global Constraints + Review Focus (docs/superpowers/plans/2026-12-29-phase-3a-cash-sales.md, top).
- Tests first; run them and see them FAIL before writing code; say so in the report with the failing output line.
- Follow the existing patterns: Suppliers module (PostSupplierEntry, AllocatePayments, RecordPayment, ClientRef::once,
  Statement), Stock MoveStock, Shared/Documents, purchases/suppliers frontend features.
- While working, run only the tests of the area you touch (e.g. `php artisan test --compact tests/Feature/Tenant/Sales`, `npx vitest run src/features/sales`); run the full gate ONCE before committing (and once after a fix round).
- MySQL tests. Git, MySQL, Redis need the sandbox off (dangerouslyDisableSandbox). Run `scripts/gate` (or
  `scripts/gate backend|frontend` for one side) before committing; COMPOSER_PROCESS_TIMEOUT=900 if Pest hits 300 s.
- Never push, never merge, never touch other tenants' databases, never print secrets (.superpowers/demo-onboard.txt).
- Conventional commits, explicit paths, ending with your own Co-Authored-By line.
- Do NOT dispatch subagents of any kind (no helpers, no reviewers). Review comes from the controller.
- Write the full report to the report file named in your dispatch: what you built, files, tests (seen failing →
  passing, with counts), gate output summary, query counts/timings where asked, decisions you made, concerns.
- Reply with ONLY: status (DONE / DONE_WITH_CONCERNS / NEEDS_CONTEXT / BLOCKED), commits, one-line test summary,
  concerns (one line each), report path.
