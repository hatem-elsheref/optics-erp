# Optics ERP — Phase 0: Foundation (tenants, branches, staff, permissions, audit)

Date: 2026-12-27 · Status: draft for owner approval

## 1. Intent

Optics ERP is a SaaS for Egyptian optical shops: prescriptions, lab/job orders, invoices with deposits, inventory, CRM, WhatsApp notifications. Each shop is a **tenant**; a tenant has one or more **branches**.

Phase 0 builds the ground every later module stands on: who the shop is, which branches it has, who works there, what each person may do and in which branches, and an unchangeable record of what happened. No prescriptions, stock or invoices yet.

Why it matters: every later module (stock, invoices, job orders) is branch-scoped and permission-gated. If branch isolation or permissions are wrong here, every module inherits the bug.

## 2. Goals, non-goals, anti-goals

**Goals**
- A platform operator (the owner of this SaaS) can create a shop with its first branch and owner account in one command.
- Shop staff log in at the shop's own address, see only the branches they are allowed, and switch the active branch from the header.
- Shop owners manage branches, staff, roles and per-person permission overrides.
- Every branch-owned record is filtered by the active branch by default; crossing branches is explicit and permission-gated.
- Every sensitive action is recorded in an append-only audit trail with actor, branch and time.
- Per-tenant limits (max branches, max users) and tenant status (trial / active / suspended) are enforced.

**Non-goals (later phases)**
- Self-service sign-up, subscription billing, payment gateways.
- Platform admin web panel and central API (Phase 0 operates the platform by CLI only).
- Offline mode, mobile app, WhatsApp, ETA e-receipt.
- Any business module (customers, prescriptions, catalog, stock, invoices).

**Anti-goals (would be a failure even if it works)**
- A user can see or change another branch's data without permission, or another tenant's data at all.
- Branch filtering that relies on every developer remembering a `where`.
- Audit records that can be edited or deleted through the app.
- A design a single developer cannot operate (manual per-tenant steps, fragile migrations).

## 3. Constraints

- Solo developer working with Claude. Laravel (13) API + React SPA; Flutter possibly later (the API must not assume a browser-only client in its data shapes).
- Egypt: Arabic-first RTL, EGP, phone numbers rather than e-mail for staff.
- Tenancy: **database per tenant** using the author's package `best/laravel-engineering-blueprint`, profile `tenant-saas` (stancl/tenancy 3.x, subdomain identification, tenant migrations in `database/migrations/tenant`, `tenant:create`, per-tenant features and settings).
- House style: follow the Borshama codebase (`../Borshama`) conventions — module layout `app/Modules/<Module>/{Actions,Queries,Requests,Policies,Data,Models,Resources,Controllers,routes,Provider.php}`, copy `tests/Arch/ModulePatternTest.php`, thin controllers, FormRequest `authorize()` → Policy, typed readonly DTOs for every write Action, ULIDs, money in minor units, idempotency keys on money/stock writes, PHPStan L6+ no baseline, Pint, Pest feature tests. Avoid Borshama's known problems: global write lock, god-actions, mutable invoices, SQLite-only tests, tokens in localStorage, inline query keys, hand-rolled forms.

## 4. Approaches considered

**4.1 Tenancy**
- Single database with `tenant_id` — simplest ops, but isolation depends on scopes.
- **Database per tenant (blueprint `tenant-saas`) — chosen by owner.** Strong isolation for medical data, tooling already exists in the owner's package. Cost: migrations/backups/queues run per tenant.

**4.2 Staff ↔ branches**
- (A) one branch per user — too rigid for staff rotating between branches.
- **(B) one role per user + list of allowed branches, active branch picked in a header switcher — chosen by owner.**
- (C) a different role per branch — most flexible, doubles permission checks, screens and tests.

**4.3 Branch isolation inside a tenant**
- **(1) Automatic global scope via a `BelongsToBranch` trait + resolved `CurrentBranch` — chosen by owner.** Safe default when a filter is forgotten; cross-branch reads are explicit.
- (2) Explicit branch parameter in every Query/Action — transparent but one forgotten filter leaks data.
- (3) Database/schema per branch — rejected: transfers, shared customers and consolidated reports become very hard.

## 5. Decided by the owner

1. Database per tenant via blueprint `tenant-saas`.
2. Staff model (B): one role, many allowed branches, active branch switcher.
3. Branch isolation (1): automatic scope.
4. Data ownership (accepted on playback):
   - **Tenant-wide:** customers and their prescriptions, catalog and base prices, external labs and suppliers, roles, staff, settings.
   - **Branch-owned:** stock and movements, invoices/payments and their numbering, job orders, cash drawer/expenses/shifts.
   - Reports default to the active branch; consolidated view needs `reports.all_branches`.
5. Login by phone or username + password; Sanctum SPA cookie session (no tokens in localStorage); each shop at its own subdomain (`<shop>.<base-domain>`).
6. Platform operator creates shops (no self sign-up in Phase 0).

## 6. Architecture

### 6.1 Central vs tenant
- **Central** (central DB, CLI only in Phase 0): tenants, domains, platform audit. Modules created with `make:module --central`. No central HTTP routes in Phase 0.
- **Tenant** (subdomain, tenant DB): branches, users, roles, audit, settings, features, and every future business module.

### 6.2 Request pipeline (tenant API)
1. Tenancy initialised by subdomain (stancl).
2. Session auth (Sanctum stateful SPA).
3. `EnsureTenantIsUsable`: reads the central tenant record (cached). `suspended` or expired `trial` → reads allowed, writes rejected with a dedicated error code `tenant_suspended` (HTTP 402). *(builder's call: status code; owner's call recorded: read-only, not locked out — mirrors Borshama's licence behaviour.)*
4. `ResolveBranch` — **only on branch-scoped route groups**: reads `X-Branch-Id`; rejects if missing (422 `branch_required`), unknown/inactive (404/422), or not in the user's allowed branches unless the user holds `branches.all` (403 `branch_forbidden`). Sets `CurrentBranch`.
5. FormRequest `authorize()` → Policy (permission check) → Action/Query.

Tenant-wide routes (users, roles, branches, settings, later customers/catalog) do not require the header.

### 6.3 `CurrentBranch` and `BelongsToBranch`
- `CurrentBranch`: request-scoped service holding the resolved branch (id, code). `get()` throws `MissingBranchContext` when unset — never "no filter".
- `BelongsToBranch` trait on every branch-owned model:
  - global scope `where branch_id = CurrentBranch id`;
  - `creating` fills `branch_id` from `CurrentBranch` if empty; rejects a mismatching explicit value;
  - local scope `acrossBranches()` removes the filter. Only Queries that first check `reports.all_branches` (or another explicit permission) may call it; an Arch test restricts `acrossBranches()` usage to `Queries/` classes.
- Queued jobs and console commands: a `RunsInBranch` job middleware / helper that serialises the branch id and sets `CurrentBranch` before handling (tenant context is already handled by stancl).
- Phase 0 has no branch-owned business table yet; the trait ships with tests on a test-only model. `audit_events` does **not** use the trait (see 7.5).

### 6.4 Modules in Phase 0
- Central: `Platform` (tenants, onboarding, suspend/activate/limits commands, platform audit).
- Tenant: `Branches`, `Auth` (users, roles, permissions, login), `Audit`, `Shared` (CurrentBranch, BelongsToBranch, DocumentSequences, error envelope).

## 7. Data model

All ids ULID (`char(26)`), timestamps immutable datetime. MySQL 8 in production and in tests.

### 7.1 Central DB
- `tenants` (stancl): `id`, `data` json, plus columns: `name`, `status` enum(`trial`,`active`,`suspended`), `trial_ends_at` nullable, `max_branches` int, `max_users` int, `contact_phone`, `notes` nullable, timestamps.
- `domains` (stancl).
- `platform_audit_events`: same shape as tenant audit minus branch fields, plus `tenant_id` nullable.

### 7.2 `branches` (tenant)
`id`, `code` (short, unique, uppercase, e.g. `MAADI`, used in document numbers, immutable after first document), `name`, `phone` nullable, `address` nullable, `is_active` bool, timestamps. Branches are deactivated, never deleted.

### 7.3 `roles` (tenant) — as Borshama
`id`, `slug` unique, `name`, `permissions` json (list, `*` = all), `is_system` bool, timestamps.

### 7.4 `users` (tenant)
`id`, `name`, `phone` unique nullable (normalised E.164 `+20…`), `username` unique nullable, `password`, `role_id` FK, `permissions_grant` json, `permissions_deny` json, `is_active`, `locale` (`ar`|`en`), `last_login_at` nullable, timestamps. At least one of phone/username required.

`branch_user`: `user_id`, `branch_id`, PK(user_id, branch_id).

Effective permissions = role ∪ grant − deny (Borshama's `Permissions::effective`), memoised per request.

### 7.5 `audit_events` (tenant) — as Borshama plus branch
`id`, `occurred_at`, `actor_id`, `actor_name`, `branch_id` nullable (null for tenant-wide actions), `event`, `severity`, `subject_type`, `subject_id`, `subject_label`, `amount_minor` nullable, `data` json, `reason` nullable, `approved_by` nullable, `ip`, `device`, `request_id`. Model throws on update/delete. Written inside the same transaction as the change. *(my call)* The audit writer does not use `BelongsToBranch`: it records the subject's branch when the subject is a branch or branch-owned (e.g. deactivating branch X records X), otherwise `CurrentBranch` if one is set, otherwise null; it never throws for a missing branch. Indexes: (`occurred_at`), (`branch_id`,`occurred_at`), (`actor_id`,`occurred_at`), (`subject_type`,`subject_id`). Audit is *not* scoped by `BelongsToBranch` (tenant-wide view with a branch filter, gated by `audit.view`).

### 7.6 `document_sequences` (tenant) — foundation for later phases
`branch_id`, `type` (e.g. `invoice`, `job_order`), `year`, `next_number`; PK(branch_id, type, year). `AllocateDocumentNumber` locks the row `FOR UPDATE` inside the caller's transaction. Format decided per document type in its phase (e.g. `MAADI-2027-000123`).

## 8. Permissions and starter roles

Permission list lives in code (`Auth/Data/Permissions`), grouped for the roles screen. Phase 0 defines:
- `branches.manage`, `branches.all`
- `users.manage`, `roles.manage`
- `settings.manage`
- `audit.view`
- `reports.all_branches` (defined now, used by later report modules)

Each later phase adds its own group (e.g. `prescriptions.*`, `stock.*`, `sales.*`).

Starter roles seeded per tenant: `owner` (system, `*`, cannot be edited or deleted), `optometrist`, `cashier`, `storekeeper`, `lab_technician` (editable; their permission lists grow as phases add permissions).

Rules carried from Borshama:
- Delegation guard: nobody grants a permission they don't hold, or edits a user who holds more than they do.
- The last active owner cannot be deactivated, demoted or deleted.
- A user must have at least one allowed branch unless they hold `branches.all`.

**Branch-bounded administration (decided by owner, option A).** A user without `branches.all` administers only inside their own branches:
- `users.manage`: lists, views and edits only users whose allowed branches are all within the actor's branches (users with `branches.all` are out of reach). Can assign only branches the actor holds. Cannot grant `branches.all`.
- `branches.manage`: edits only branches the actor holds; creating a branch requires `branches.all`.
- `audit.view`: sees only events whose `branch_id` is one of the actor's branches; tenant-wide events (`branch_id` null, e.g. role changes) are visible only with `branches.all`.
- `roles.manage`: roles are tenant-wide, so it is effective only together with `branches.all`; without it the roles screen is read-only. *(my call)*
- The delegation guard therefore checks both permissions and branches: nobody gives what they don't hold, and nobody edits someone who can reach more (permissions or branches) than they can.

## 9. Flows

**Onboarding (central CLI)** — `platform:onboard {name} --domain= --owner-name= --owner-phone= --branch-name= --branch-code= [--trial-days=14] [--max-branches=1] [--max-users=5]`:
wraps blueprint `tenant:create` (DB, migrations, features) → tenant seeder creates starter roles, the first branch, the owner user with a generated password printed once → platform audit event. Safe to re-run (idempotent on name/domain).

**Login** — `POST /api/auth/login` with `login` (phone or username) + `password`. Rate-limited per login+IP. Inactive user → `account_inactive`. Response = `/me` payload.

**`GET /api/auth/me`** — user, locale, effective permissions, allowed branches (all active branches if `branches.all`), tenant name/status/limits. Frontend picks the active branch: last used (stored client-side per user) if still allowed, else the first.

**Branch switch** — client-side only: changes the `X-Branch-Id` header and resets the query cache. Audit event `auth.branch_switched` is *not* recorded (noise). *(builder's call)*

**Password reset** — no e-mail/SMS in Phase 0: a user with `users.manage` sets a new password; the user's other sessions are revoked. Users can change their own password.

**Deactivation** — revokes all sessions immediately; history and audit keep the name.

**Limits** — `CreateBranch` checks active branches < `max_branches`; `SaveUser` (create/reactivate) checks active users < `max_users`; error codes `limit_branches`, `limit_users`.

## 10. API (Phase 0)

Tenant (`<shop>.<base>/api`):
- `POST auth/login`, `POST auth/logout`, `GET auth/me`, `PUT auth/password`, `PUT auth/preferences`
- `GET|POST branches`, `GET|PUT branches/{id}`, `POST branches/{id}/deactivate|activate`
- `GET|POST users`, `GET|PUT users/{id}`, `POST users/{id}/deactivate|activate`, `PUT users/{id}/password`
- `GET|POST roles`, `GET|PUT|DELETE roles/{id}`, `GET permissions` (grouped catalogue)
- `GET audit-events` (filters: branch, actor, event, subject, date range; cursor pagination)

Central: no HTTP API in Phase 0 *(my call — nobody would use it before the platform panel exists)*. CLI commands instead: `platform:onboard`, `platform:tenants` (list), `platform:suspend {tenant}`, `platform:activate {tenant}`, `platform:limits {tenant} --max-branches= --max-users= [--trial-ends=]`. Each writes a platform audit event. Platform operators and their login arrive with the panel.

Conventions: `{data, meta}` envelope, cursor pagination, one documented error envelope `{ message, errors: { field: [{ code, params }] } }` used by every module (fixes Borshama's mixed codes/messages).

## 11. Frontend (Phase 0)

React + Vite + TS, Tailwind, shadcn/ui, TanStack Query, react-router, i18next (ar default, en lazy), react-hook-form + zod.
Screens: login, app shell (sidebar, header with branch switcher and user menu), branches, users (with allowed branches and permission overrides), roles (grouped permission checklist), audit log, my profile/password.
Carry from Borshama: `api/<domain>/{client,hooks,keys}.ts`, one `apiJson` (plus `apiBlob`/`apiUpload`) that sends cookies, CSRF, `Accept-Language` and `X-Branch-Id`; route guards by permission; logical RTL utilities only.
New rules: query keys rooted at `[branchId, domain, …]` for branch-scoped data; full cache reset on branch switch and logout; component files ≤ ~300 lines; one `<Field>`; `applyServerErrors()` maps the error envelope onto form fields; DOM tests with Testing Library + MSW.
Hosting: SPA and API on the same shop subdomain (`/` SPA, `/api` Laravel) so the session cookie is same-origin. *(builder's call on the serving setup)*

## 12. Testing and quality gates

- Pest feature tests through HTTP for every endpoint, using the blueprint's `InteractsWithTenancy`.
- Tests run on **MySQL 8** (production engine), not SQLite. *(my call)* Local dev: Laravel Herd (PHP 8.3) + local MySQL (root may `CREATE DATABASE`). To keep the suite fast, tests reuse one migrated test tenant database per run (created once, wrapped in transactions per test) instead of creating a tenant per test; only tenancy-isolation tests create a second tenant. No CI provider yet; `composer check` is the gate.
- Key tests: branch header rules (missing/forbidden/inactive/`branches.all`), `BelongsToBranch` filtering and auto-fill, `acrossBranches()` only via permitted Queries, delegation guard (permissions and branches), branch-bounded user lists and audit for actors without `branches.all`, last-owner protection, limits, suspended tenant read-only, audit immutability, sequence allocation under concurrency, two tenants never see each other's data.
- Arch tests: copy Borshama's `ModulePatternTest`; add: every tenant table with a `branch_id` column (except `audit_events`, `branch_user`, `document_sequences`) has a model using `BelongsToBranch`; `acrossBranches()` only called in `Queries/`; central modules don't import tenant models and vice versa; write Actions take a DTO, not `array`.
- `composer check` = Pint (with line-length limit ~140) + PHPStan L6+ no baseline + Pest. Frontend: tsc, oxlint (0 warnings), vitest, format check, build.

## 13. Left to the builder
- Exact middleware/class names, package versions, folder names inside modules.
- HTTP status code choices where not stated above.
- Cache strategy for the central tenant record lookup (must be invalidated on suspend/limits change).
- Session/cache/queue drivers (Redis expected by blueprint for cache).
- Seed data for local development.

## 14. Open for later phases (recorded, not designed here)
- Platform admin web panel, self sign-up, billing (Paymob/Fawry), plan tiers via blueprint features.
- Approval workflow for sensitive actions (discount over limit, returns) — expected with invoices.
- Two-factor or OTP login via WhatsApp/SMS.
- Tenant data export and backups policy per tenant.
