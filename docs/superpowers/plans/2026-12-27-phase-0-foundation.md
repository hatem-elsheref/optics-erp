# Optics ERP Phase 0 — Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A multi-tenant (database-per-tenant) Laravel API + React SPA where a platform operator onboards a shop by CLI, and shop staff log in, switch between their allowed branches, and manage branches, roles and staff under branch-bounded permissions, with an append-only audit trail.

**Architecture:** Modular monolith in `backend/` using `best/laravel-engineering-blueprint` profile `tenant-saas` (stancl/tenancy 3, subdomain identification). Central DB holds tenants; each tenant DB holds branches, users, roles, audit, sessions. Branch isolation inside a tenant is an automatic global scope (`BelongsToBranch`) driven by a request-scoped `CurrentBranch` resolved from `X-Branch-Id`. React SPA in `frontend/` served on the same shop subdomain, authenticated by Sanctum SPA session cookies.

**Tech Stack:** PHP 8.3, Laravel 13, stancl/tenancy ^3.10, Sanctum 4, Pest 4, Larastan 3 (level 6), Pint, MySQL 8, Redis (cache). React 19, Vite, TypeScript, Tailwind 4, shadcn/ui, TanStack Query 5, react-router 7, i18next, react-hook-form + zod, Vitest + happy-dom + Testing Library + MSW, oxlint, Prettier.

**Spec:** `docs/superpowers/specs/2026-12-27-phase-0-foundation-design.md` — read it before any task. House-style reference: `/Users/hatem/Private/Carrier/kivo/Borshama/backend` (read-only).

## Global Constraints

- Repo layout: `backend/` (Laravel) and `frontend/` (Vite) at `/Users/hatem/Private/Carrier/kivo/optics-erp`.
- Prerequisites the owner starts once: `brew services start mysql` and `brew services start redis`; MySQL `root` without password may `CREATE DATABASE` (same as Borshama's `.env.example`).
- All ids ULID `char(26)` (`HasUlids`); timestamps immutable datetime; money (later phases) integer minor units.
- Module layout `app/Modules/<Module>/{Actions,Queries,Requests,Policies,Data,Models,Resources,Controllers,Enums,routes,Provider.php}`; shared code in `app/Shared`.
- Controllers: HTTP only. FormRequest `authorize()` calls the Policy; validation in FormRequest; one Action (write) or Query (read) per endpoint. Write Actions take a readonly DTO from `Data/`, never `array $input`.
- Every write that is audited runs `RecordAudit` inside the same `DB::transaction`.
- Responses: `{ "data": …, "meta": {…} }`; lists use cursor pagination.
- Error envelope (every module): `{ "message": string, "errors": { "<field>": [ { "code": string, "params": object } ] } }`. Error codes named in the spec are used verbatim: `tenant_suspended` (HTTP 402), `branch_required` (422), `branch_forbidden` (403), `account_inactive`, `limit_branches`, `limit_users`, `beyond_own`.
- Header for the active branch: `X-Branch-Id`.
- Permissions (Phase 0, verbatim): `branches.manage`, `branches.all`, `users.manage`, `roles.manage`, `settings.manage`, `audit.view`, `reports.all_branches`; `*` = all.
- Starter roles (verbatim slugs): `owner` (system, `*`), `optometrist`, `cashier`, `storekeeper`, `lab_technician`.
- Phone numbers stored normalised E.164 (`+20…`).
- Tests on MySQL 8 only (no SQLite). `composer check` = Pint (line length ~140) + PHPStan level 6 with no baseline + Pest.
- Frontend: Arabic default (RTL, logical utilities only), English lazy-loaded; component files ≤ ~300 lines; query keys from per-domain `keys.ts`; every request through `src/api/http.ts`.
- Commits end with the attribution line given by the session (`Co-Authored-By: …`).

## Review Focus

1. **A user deactivated or removed from a branch while logged in** — their next request must fail (401 for deactivated; `branch_forbidden` for removed branch), not succeed from a stale session. Test in Task 7 and Task 8.
2. **`X-Branch-Id` of a deactivated branch, or a valid ULID from no branch** — rejected, never treated as "no filter". Test in Task 8.
3. **Phone typed in local form (`01001234567`) at login vs stored `+201001234567`** — login must still match. Test in Task 7.
4. **Suspended tenant** — login, `me` and own password change still work; every other write returns `tenant_suspended`. Test in Task 3 and Task 7.
5. **An admin without `branches.all` editing a user who also has a branch outside the admin's branches** — refused with `beyond_own`, and that user is absent from the admin's list. Test in Task 11.

---

### Task 1: Backend scaffold with blueprint `tenant-saas`

**Files:**
- Create: `backend/` (Laravel 13 skeleton), `backend/composer.json` (blueprint git repository + deps), `backend/config/blueprint.php`, `backend/config/tenancy.php`, `backend/app/Providers/TenancyServiceProvider.php`, `backend/phpstan.neon`, `backend/pint.json`, `backend/phpunit.xml`, `backend/.env.example`, `.gitignore`, `backend/CLAUDE.md`
- Test: `backend/tests/Feature/SmokeTest.php`

**Interfaces:**
- Produces: working `composer check`; `php artisan tenant:create`; central DB `optics_central`, test central DB `optics_central_test`; base tenant domain `optics.test` (`BLUEPRINT_TENANT_DOMAIN`).

- [ ] **Step 1:** `git init` at repo root; `composer create-project laravel/laravel backend "^13.0"`.
- [ ] **Step 2:** Add the blueprint repository exactly as Borshama's `composer.json` (`"repositories": [{"name":"blueprint","type":"git","url":"https://github.com/hatem-elsheref/laravel-engineering-blueprint.git"}]`), then `composer require best/laravel-engineering-blueprint:^1.0 laravel/sanctum:^4.5 stancl/tenancy:^3.10` and dev `pestphp/pest:^4 larastan/larastan:^3 laravel/pint`.
- [ ] **Step 3:** `php artisan engineering:install --profile=tenant-saas`; set `config/blueprint.php` `locales => ['ar','en']`.
- [ ] **Step 4:** `.env.example`/`.env`: `DB_CONNECTION=mysql`, `DB_DATABASE=optics_central`, `CACHE_STORE=redis`, `SESSION_DRIVER=database`, `QUEUE_CONNECTION=redis`, `BLUEPRINT_TENANT_DOMAIN=optics.test`, `SANCTUM_STATEFUL_DOMAINS=*.optics.test`. `phpunit.xml`: `DB_DATABASE=optics_central_test`, `CACHE_STORE=array`, `SESSION_DRIVER=database`, `QUEUE_CONNECTION=sync`.
- [ ] **Step 5:** Copy Borshama's composer scripts `lint`, `analyse`, `check`; `phpstan.neon` level 6, paths `app`, no baseline; `pint.json` preset `laravel` plus a line-length limit of 140 (use the PHP-CS-Fixer rule the installed Pint supports; if none, add `squizlabs/php_codesniffer` with `Generic.Files.LineLength` 140 to `lint`).
- [ ] **Step 6:** Write `SmokeTest`: `it('serves the health endpoint')` → `get('/up')->assertOk()`.
- [ ] **Step 7:** Run `composer check`. Expected: Pint, PHPStan and Pest all pass.
- [ ] **Step 8:** Write `backend/CLAUDE.md` (≤ 40 lines): module layout, the rules in Global Constraints, how to run `composer check`, MySQL/Redis prerequisites.
- [ ] **Step 9:** Commit `chore: scaffold Laravel 13 backend with blueprint tenant-saas`.

---

### Task 2: Test harness, architecture tests, error envelope

**Files:**
- Create: `backend/tests/Support/UsesTenant.php`, `backend/tests/Pest.php` (modify), `backend/tests/Arch/ModulePatternTest.php`, `backend/tests/Arch/BoundariesTest.php`, `backend/app/Shared/Http/ApiError.php`, `backend/app/Shared/Http/ErrorEnvelope.php`, `backend/bootstrap/app.php` (modify)
- Test: `backend/tests/Feature/Shared/ErrorEnvelopeTest.php`

**Interfaces:**
- Produces:
  - Trait `Tests\Support\UsesTenant` with `protected function tenant(): Tenant` — creates the tenant `test` **once per PHP process** (via `Best\Blueprint\Tenancy\TenantSetup`, database `blueprint_test_test`), initialises tenancy before each test and wraps each test in a transaction on the tenant connection (rollback after). `protected function secondTenant(): Tenant` creates a fresh tenant `other` (not reused, cleaned up after the test) for isolation tests. `protected function tenantUrl(string $path): string`.
  - Pest: `uses(TestCase::class, UsesTenant::class)->in('Feature/Tenant')`; central tests live in `tests/Feature/Central` without the trait.
  - `App\Shared\Http\ApiError::make(string $field, string $code, array $params = [], int $status = 422): never` — throws an exception rendered in the envelope.
  - The exception renderer in `bootstrap/app.php` converts `ValidationException` messages into `{code, params}` entries: a message string `"code"` → `{code:"code", params:{}}`; a message array `['over_max', ['max' => 20]]` → `{code:"over_max", params:{max:20}}`; Laravel's built-in rule messages map to the rule name as code (`required`, `max`, …) with their parameters.

- [ ] **Step 1: Write the failing tests** in `ErrorEnvelopeTest`:
  - `it('renders a validation failure as code and params')` — a test-only route validating `name` required returns 422 with `errors.name.0.code === 'required'`.
  - `it('renders ApiError with its status and params')` — route throwing `ApiError::make('branch', 'branch_forbidden', [], 403)` → 403, `errors.branch.0 == ['code' => 'branch_forbidden', 'params' => []]`, `message` is a non-empty string.
- [ ] **Step 2:** Run `php artisan test --filter=ErrorEnvelope`. Expected: FAIL.
- [ ] **Step 3:** Implement `ApiError`, `ErrorEnvelope` and the renderer registration.
- [ ] **Step 4:** Run the filter again. Expected: PASS.
- [ ] **Step 5:** Copy Borshama `tests/Arch/ModulePatternTest.php`; remove Borshama-specific allow-lists (`$onTheirOwn` becomes `[]`).
- [ ] **Step 6:** Write `BoundariesTest`:
  - `test('write actions take a data object, not an array')` — no `app/Modules/*/Actions/*.php` `handle(` signature contains `array $`.
  - `test('central modules do not use tenant models and the reverse')` — `app/Modules/Platform/**` imports nothing from other `App\Modules\*\Models`, and tenant modules do not import `App\Modules\Platform\*`.
- [ ] **Step 7:** Add `tests/Feature/Tenant/HarnessTest.php`: `it('runs inside the reused test tenant')` asserts `tenancy()->initialized` and `tenant('id') === 'test'`; a second test asserts the same tenant id (proves reuse). Run `php artisan test`. Expected: PASS.
- [ ] **Step 8:** `composer check` passes. Commit `test: tenant test harness, arch tests and error envelope`.

---

### Task 3: Tenant record, status and limits (central)

**Files:**
- Create: `backend/database/migrations/<date>_add_profile_to_tenants_table.php`, `backend/app/Modules/Platform/Provider.php`, `backend/app/Modules/Platform/Enums/TenantStatus.php`, `backend/app/Modules/Platform/Models/Tenant.php` (replace blueprint's tenant model; point `config/tenancy.php` `tenant_model` at it), `backend/app/Shared/Tenancy/TenantProfile.php`, `backend/app/Shared/Http/Middleware/EnsureTenantIsUsable.php`
- Test: `backend/tests/Feature/Tenant/TenantStatusTest.php`

**Interfaces:**
- Produces:
  - Columns on `tenants`: `name` string, `status` string (`trial|active|suspended`), `trial_ends_at` nullable datetime, `max_branches` unsigned int default 1, `max_users` unsigned int default 5, `contact_phone` nullable string, `notes` nullable text. Registered in `Tenant::getCustomColumns()`.
  - `enum TenantStatus: string { case Trial = 'trial'; case Active = 'active'; case Suspended = 'suspended'; }`
  - `final readonly class TenantProfile { string $name; TenantStatus $status; ?CarbonImmutable $trialEndsAt; int $maxBranches; int $maxUsers; public function usable(CarbonImmutable $now): bool; }` and `TenantProfile::current(): self` (cached per tenant under key `tenant-profile:{id}`, 10 min; `TenantProfile::forget(string $tenantId): void` clears it).
  - Middleware alias `tenant.usable` applied to the tenant API group. Writes (non-GET/HEAD) when `! usable()` → `ApiError::make('tenant', 'tenant_suspended', [], 402)`. Allow-list of writes that stay open: `auth.login`, `auth.logout`, `auth.password` route names.

- [ ] **Step 1: Write the failing tests:**
  - `it('allows writes for an active tenant')`
  - `it('blocks writes with tenant_suspended when suspended')` → 402, `errors.tenant.0.code === 'tenant_suspended'`.
  - `it('blocks writes when the trial has ended')` — `status=trial`, `trial_ends_at` yesterday.
  - `it('keeps reads open when suspended')`
  - `it('keeps login, logout and own password change open when suspended')` (use test-only routes named `auth.login` etc. until Task 7 replaces them; Task 7 re-runs this assertion against the real routes).
- [ ] **Step 2:** Run `php artisan test --filter=TenantStatus`. Expected: FAIL.
- [ ] **Step 3:** Implement migration, model, enum, `TenantProfile`, middleware; register the middleware on the tenant API route group.
- [ ] **Step 4:** Run the filter. Expected: PASS. `composer check` passes.
- [ ] **Step 5:** Commit `feat(platform): tenant status, limits and suspended read-only mode`.

---

### Task 4: Branches, branch context and document sequences

**Files:**
- Create: `backend/database/migrations/tenant/<date>_create_branches_table.php`, `.../tenant/<date>_create_document_sequences_table.php`, `backend/app/Modules/Branches/{Provider.php,Models/Branch.php}`, `backend/app/Shared/Branching/{CurrentBranch.php,MissingBranchContext.php,BelongsToBranch.php,BranchScope.php,RunsInBranch.php}`, `backend/app/Shared/Documents/AllocateDocumentNumber.php`
- Test: `backend/tests/Feature/Tenant/Branching/BelongsToBranchTest.php`, `.../Branching/DocumentSequenceTest.php`, `backend/tests/Arch/BranchScopeTest.php`, test-only migration+model `tests/Support/Fixtures/BranchOwnedThing.php`

**Interfaces:**
- Produces:
  - `branches`: `id`, `code` string(16) unique (uppercase), `name`, `phone` nullable, `address` nullable, `is_active` bool default true, timestamps. `Branch` model; `code` is set uppercase by a mutator.
  - `final class CurrentBranch` (scoped singleton): `set(Branch $branch): void`, `get(): Branch` (throws `MissingBranchContext`), `id(): string`, `has(): bool`, `clear(): void`.
  - `trait BelongsToBranch`: registers `BranchScope` (`where <table>.branch_id = CurrentBranch::id()`); on `creating`, fills `branch_id` if empty, throws `LogicException` if set to a different branch than current; `scopeAcrossBranches(Builder $q): Builder` removes `BranchScope`; `branch(): BelongsTo`.
  - `final class RunsInBranch` job middleware: constructor `(string $branchId)`; `handle($job, $next)` loads the branch, `CurrentBranch::set`, runs, then `clear()`.
  - `document_sequences`: `branch_id`, `type` string(32), `year` smallint, `next_number` unsigned int; PK(`branch_id`,`type`,`year`).
  - `final class AllocateDocumentNumber { public function handle(string $type, CarbonImmutable $on): int }` — must be called inside a transaction (throws `LogicException` if `DB::transactionLevel() === 0`); locks the row `FOR UPDATE`, inserts with `next_number = 1` if missing, returns the allocated number and increments.

- [ ] **Step 1: Write the failing tests** (`BelongsToBranchTest`, using `BranchOwnedThing` with a `branch_id` column):
  - `it('only returns rows of the current branch')`
  - `it('fills branch_id from the current branch on create')`
  - `it('refuses to create a row for another branch')`
  - `it('throws MissingBranchContext when no branch is set')` — query without `CurrentBranch` throws, never returns all rows.
  - `it('returns all branches with acrossBranches()')`
  - `it('sets and clears the branch around a queued job')` (`RunsInBranch`).
  - `DocumentSequenceTest`: `it('numbers 1, 2, 3 per branch, type and year')`; `it('starts again at 1 in a new year')`; `it('refuses to run outside a transaction')`; `it('never hands out the same number twice under concurrency')` — two separate DB connections (`DB::connection` clones) allocate in overlapping transactions; assert distinct numbers (mark `->group('mysql')`).
- [ ] **Step 2:** Run `php artisan test --filter='BelongsToBranch|DocumentSequence'`. Expected: FAIL.
- [ ] **Step 3:** Implement the files above.
- [ ] **Step 4:** Run the filter. Expected: PASS.
- [ ] **Step 5:** Write `BranchScopeTest`:
  - `test('every tenant table with a branch_id column has a model using BelongsToBranch')` — inspect `Schema::getColumnListing` for all tenant tables after migrations; allow-list `audit_events`, `branch_user`, `document_sequences`; map table → model by scanning `app/Modules/*/Models`.
  - `test('acrossBranches is called only from Queries')` — grep `app/` for `acrossBranches(`; every hit is under `app/Modules/*/Queries/` or `app/Shared/Branching/`.
- [ ] **Step 6:** `composer check` passes. Commit `feat(branching): branches, current branch scope and document sequences`.

---

### Task 5: Users, roles and permissions model

**Files:**
- Create: tenant migrations `create_roles_table`, `create_users_table` (replace Laravel's central users migration — delete it from `database/migrations`), `create_branch_user_table`, `create_sessions_table` (tenant), `create_personal_access_tokens_table` is **not** needed; `backend/app/Modules/Auth/{Provider.php,Models/User.php,Models/Role.php,Data/Permissions.php,Support/PhoneNumber.php}`, `backend/database/seeders/TenantSeeder.php`, `backend/database/factories/Auth/{UserFactory.php,RoleFactory.php}`, `backend/database/factories/Branches/BranchFactory.php`
- Test: `backend/tests/Unit/Auth/PermissionsTest.php`, `backend/tests/Unit/Auth/PhoneNumberTest.php`, `backend/tests/Feature/Tenant/Auth/UserPermissionsTest.php`

**Interfaces:**
- Consumes: `Branch` (Task 4).
- Produces:
  - `roles`: `id`, `slug` unique, `name`, `permissions` json, `is_system` bool, timestamps. `Role::grants(string $permission): bool`.
  - `users`: `id`, `name`, `phone` nullable unique, `username` nullable unique, `password`, `role_id` FK, `permissions_grant` json default `[]`, `permissions_deny` json default `[]`, `is_active` bool default true, `locale` string(2) default `ar`, `last_login_at` nullable, `remember_token`, timestamps.
  - `branch_user`: `user_id`, `branch_id`, PK both, FKs cascade on user delete.
  - `final class Permissions` — `ALL = '*'`; `GROUPS = ['branches' => ['branches.manage','branches.all'], 'staff' => ['users.manage','roles.manage'], 'settings' => ['settings.manage'], 'audit' => ['audit.view'], 'reports' => ['reports.all_branches']]`; `all(): list<string>`; `effective(array $fromRole, array $grant, array $deny): list<string>` (same semantics as Borshama); `starterRoles(): list<array{slug,name,system,permissions}>` with names `المدير`, `أخصائي بصريات`, `كاشير`, `أمين مخزن`, `فني معمل`; Phase 0 non-owner roles start with `[]` (later phases add).
  - `User`: `role(): BelongsTo`, `branches(): BelongsToMany`, `permissions(): list<string>` (memoised on the instance), `hasPermission(string $p): bool`, `seesAllBranches(): bool` (`hasPermission('branches.all')`), `allowedBranchIds(): list<string>` (all active branch ids if `seesAllBranches()`, else own active branches), `canReachBranch(string $branchId): bool`, `isOwner(): bool` (role slug `owner`).
  - `PhoneNumber::normalise(string $raw): ?string` — Egyptian mobile: accepts `01XXXXXXXXX`, `201XXXXXXXXX`, `+201XXXXXXXXX`, with spaces/dashes; returns `+201XXXXXXXXX`; returns null for anything else.
  - `TenantSeeder` (set as `config('blueprint.tenant_seeder')`): seeds starter roles idempotently by slug.

- [ ] **Step 1: Write the failing tests:**
  - `PermissionsTest`: `it('combines role, grant and deny')`; `it('expands * to every permission')`; `it('lists starter roles with owner as system *')`.
  - `PhoneNumberTest`: dataset `['01001234567','+201001234567']`, `['201001234567','+201001234567']`, `['+20 100 123 4567','+201001234567']`, `['0100-123-4567','+201001234567']`, `['12345', null]`, `['02123456789', null]`.
  - `UserPermissionsTest`: `it('gives the owner every branch including new ones')`; `it('limits a normal user to their active branches')` (deactivated branch excluded); `it('applies grant and deny on top of the role')`.
- [ ] **Step 2:** Run `php artisan test --filter='Permissions|PhoneNumber|UserPermissions'`. Expected: FAIL.
- [ ] **Step 3:** Implement migrations, models, `Permissions`, `PhoneNumber`, factories, `TenantSeeder`.
- [ ] **Step 4:** Run the filter. Expected: PASS. `composer check` passes.
- [ ] **Step 5:** Commit `feat(auth): users, roles, branch access and permission catalogue`.

---

### Task 6: Audit trail

**Files:**
- Create: tenant migration `create_audit_events_table`, `backend/app/Modules/Audit/{Provider.php,Models/AuditEvent.php,Actions/RecordAudit.php,Data/AuditEntry.php,Enums/Severity.php}`
- Test: `backend/tests/Feature/Tenant/Audit/RecordAuditTest.php`

**Interfaces:**
- Consumes: `CurrentBranch` (Task 4), `User` (Task 5).
- Produces:
  - `audit_events` columns and indexes exactly as spec §7.5.
  - `AuditEvent` throws `LogicException('The audit trail cannot be changed.')` on updating/deleting.
  - `final readonly class AuditEntry { string $event; Severity $severity; ?Model $subject; ?string $subjectLabel; ?int $amountMinor; array $data; ?string $reason; ?string $approvedBy; }`
  - `final class RecordAudit { public function handle(AuditEntry $entry): AuditEvent }` — actor from `auth()->user()` (id + name snapshot), `ip`, `device` (user agent, truncated 255), `request_id` (header `X-Request-Id` or generated ULID). Branch rule (spec §7.5): subject is a `Branch` → its id; subject has a `branch_id` attribute → that; else `CurrentBranch::has()` ? current : null. Never throws for a missing branch.
  - `enum Severity: string { case Info='info'; case Notice='notice'; case Warning='warning'; case Critical='critical'; }`

- [ ] **Step 1: Write the failing tests:**
  - `it('records the actor, request and time')`
  - `it('records the subject branch when the subject is a branch')`
  - `it('falls back to the current branch, then null')`
  - `it('cannot be updated or deleted')` — both throw `LogicException`.
- [ ] **Step 2:** Run `php artisan test --filter=RecordAudit`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run. Expected: PASS. `composer check` passes.
- [ ] **Step 5:** Commit `feat(audit): append-only audit trail with branch attribution`.

---

### Task 7: Session login, logout, me, password, preferences

**Files:**
- Create: `backend/app/Modules/Auth/routes/api.php`, `Controllers/{LoginController,LogoutController,MeController,PasswordController,PreferencesController}.php`, `Requests/{LoginRequest,ChangeOwnPasswordRequest,UpdatePreferencesRequest}.php`, `Actions/{AuthenticateUser,ChangeOwnPassword,SavePreferences,RevokeUserSessions}.php`, `Data/{Credentials,NewPassword,Preferences}.php`, `Resources/MeResource.php`; modify `bootstrap/app.php` (Sanctum `statefulApi()`, tenancy middleware ahead of `StartSession`)
- Test: `backend/tests/Feature/Tenant/Auth/LoginTest.php`, `.../Auth/MeTest.php`, `.../Auth/PasswordTest.php`

**Interfaces:**
- Consumes: `User`, `PhoneNumber`, `TenantProfile`, `RecordAudit`.
- Produces:
  - Routes (tenant, prefix `/api/auth`, names `auth.*`): `POST login` (`auth.login`), `POST logout` (`auth.logout`), `GET me` (`auth.me`), `PUT password` (`auth.password`), `PUT preferences` (`auth.preferences`). All except login require `auth:sanctum`.
  - Login body `{ login: string, password: string }`. `login` is matched as phone (`PhoneNumber::normalise`) when it normalises, else as username. Failure → 422 `errors.login.0.code = 'invalid_credentials'`; inactive → 422 `account_inactive`. Rate limit 5/min per `login|ip` → 429. Success regenerates the session, sets `last_login_at`, audits `auth.login`; failures audit `auth.login_failed` (severity warning, no actor).
  - `MeResource`: `{ id, name, phone, username, locale, role: {id, slug, name}, permissions: string[], branches: [{id, code, name}], tenant: {name, status, trial_ends_at, max_branches, max_users} }`. Login returns the same payload.
  - `RevokeUserSessions::handle(User $user, ?string $exceptSessionId = null): void` — deletes the user's rows from the tenant `sessions` table.
  - Middleware `EnsureUserIsActive` on authenticated routes: inactive user → session invalidated, 401.
  - `PUT password` body `{ current_password, password, password_confirmation }` (min 8); revokes the user's other sessions; audits `auth.password_changed`.

- [ ] **Step 1: Write the failing tests:**
  - `LoginTest`: `it('logs in by phone in local form')` (stored `+201001234567`, typed `01001234567`); `it('logs in by username')`; `it('rejects a wrong password with invalid_credentials')`; `it('rejects an inactive user with account_inactive')`; `it('rate limits after 5 failures')`; `it('audits success and failure')`; `it('still allows login when the tenant is suspended')`.
  - `MeTest`: `it('returns permissions, allowed branches and tenant status')`; `it('returns 401 on the next request after the user is deactivated')`.
  - `PasswordTest`: `it('changes own password and revokes other sessions')`; `it('requires the current password')`; `it('allows own password change when the tenant is suspended')`.
- [ ] **Step 2:** Run `php artisan test --filter='Login|MeTest|PasswordTest'`. Expected: FAIL.
- [ ] **Step 3:** Implement; replace Task 3's test-only `auth.*` routes with the real ones and re-run `TenantStatusTest`.
- [ ] **Step 4:** Run. Expected: PASS. `composer check` passes.
- [ ] **Step 5:** Commit `feat(auth): session login by phone or username, me, password and preferences`.

---

### Task 8: Branch resolution middleware

**Files:**
- Create: `backend/app/Shared/Http/Middleware/ResolveBranch.php` (alias `branch`)
- Test: `backend/tests/Feature/Tenant/Branching/ResolveBranchTest.php` (test-only route group `->middleware(['auth:sanctum','branch'])` returning `CurrentBranch::id()`)

**Interfaces:**
- Consumes: `CurrentBranch`, `User::canReachBranch`, `ApiError`.
- Produces: route middleware `branch` for branch-scoped route groups (first real use in Phase 1). Rules: header missing → 422 `branch_required` (field `branch`); id unknown or branch inactive → 422 `branch_unknown`; branch not reachable by the user → 403 `branch_forbidden`; on success `CurrentBranch::set`, cleared after the response (terminable).

- [ ] **Step 1: Write the failing tests:**
  - `it('requires the X-Branch-Id header')` → 422 `branch_required`.
  - `it('rejects an unknown or deactivated branch')` → 422 `branch_unknown` (two cases).
  - `it('forbids a branch the user may not reach')` → 403 `branch_forbidden`.
  - `it('lets a user with branches.all into any active branch')`.
  - `it('forbids a branch removed from the user while their session is open')`.
  - `it('sets the current branch for the request')`.
- [ ] **Step 2:** Run `php artisan test --filter=ResolveBranch`. Expected: FAIL.
- [ ] **Step 3:** Implement; add `branch_unknown` to the spec's error-code list in `backend/CLAUDE.md`.
- [ ] **Step 4:** Run. Expected: PASS. Commit `feat(branching): resolve the active branch from X-Branch-Id`.

---

### Task 9: Branch administration API

**Files:**
- Create: `backend/app/Modules/Branches/{routes/api.php,Controllers/BranchController.php,Controllers/BranchActivationController.php,Requests/{ListBranchesRequest,StoreBranchRequest,UpdateBranchRequest,ToggleBranchRequest}.php,Policies/BranchPolicy.php,Actions/{CreateBranch,UpdateBranch,SetBranchActive}.php,Data/BranchData.php,Queries/ListBranches.php,Resources/BranchResource.php}`
- Test: `backend/tests/Feature/Tenant/Branches/BranchApiTest.php`

**Interfaces:**
- Consumes: `Branch`, `TenantProfile::current()->maxBranches`, `RecordAudit`, `User` helpers.
- Produces: tenant routes (no `branch` middleware): `GET /api/branches`, `POST /api/branches`, `GET /api/branches/{branch}`, `PUT /api/branches/{branch}`, `POST /api/branches/{branch}/activate`, `POST /api/branches/{branch}/deactivate`. `BranchResource`: `{id, code, name, phone, address, is_active}`. Rules (spec §8): list shows only `allowedBranchIds()` (plus inactive ones for `branches.all`); create needs `branches.all`; update/activate/deactivate need `branches.manage` and the branch reachable; `code` immutable once any `document_sequences` row exists for the branch (422 `code_locked`); activating or creating beyond `max_branches` active → 422 `limit_branches`. Audits: `branch.created`, `branch.updated`, `branch.activated`, `branch.deactivated`.

- [ ] **Step 1: Write the failing tests:**
  - `it('lists only branches the user may reach')`
  - `it('creates a branch only with branches.all')`
  - `it('stops at max_branches with limit_branches')`
  - `it('updates a reachable branch with branches.manage and refuses another branch')`
  - `it('locks the code once a document number was issued')`
  - `it('deactivates and audits with the branch as subject')`
- [ ] **Step 2:** Run `php artisan test --filter=BranchApi`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run. Expected: PASS. `composer check`. Commit `feat(branches): branch administration API with limits`.

---

### Task 10: Roles API and delegation guard

**Files:**
- Create: `backend/app/Modules/Auth/{Controllers/RoleController.php,Controllers/PermissionCatalogueController.php,Requests/{ListRolesRequest,StoreRoleRequest,UpdateRoleRequest,DeleteRoleRequest}.php,Policies/RolePolicy.php,Actions/{SaveRole,DeleteRole,GuardDelegation}.php,Data/RoleData.php,Queries/ListRoles.php,Resources/RoleResource.php}`
- Test: `backend/tests/Feature/Tenant/Auth/RoleApiTest.php`, `backend/tests/Unit/Auth/GuardDelegationTest.php`

**Interfaces:**
- Produces:
  - Routes: `GET /api/permissions` (grouped `Permissions::GROUPS`), `GET|POST /api/roles`, `GET|PUT|DELETE /api/roles/{role}`. `RoleResource`: `{id, slug, name, permissions, is_system, users_count}`.
  - `final class GuardDelegation` with `permissions(User $actor, array $permissions, string $field): void` (throws `beyond_own` if any wanted permission — `*` expanded — is not held by actor) and `branches(User $actor, array $branchIds, string $field): void` (throws `beyond_own` unless actor `seesAllBranches()` or every id is in actor's branches), and `reach(User $actor, User $target, string $field): void` (throws `beyond_own` if target holds a permission actor lacks, or target can reach a branch actor can't).
  - Rules: viewing roles needs `roles.manage` or `users.manage`; writing needs `roles.manage` **and** `branches.all` (spec §8, my-call rule); system role cannot be edited/deleted (422 `role_system`); role in use cannot be deleted (422 `role_in_use`); saving a role runs `GuardDelegation::permissions`. Audits `role.created|updated|deleted` (branch null).

- [ ] **Step 1: Write the failing tests:** `GuardDelegationTest` (permissions, branches, reach — each allowed and refused case); `RoleApiTest`: `it('lists roles with the permission catalogue')`, `it('refuses role writes without branches.all')`, `it('refuses granting a permission the actor lacks')`, `it('protects the owner role')`, `it('refuses deleting a role in use')`.
- [ ] **Step 2:** Run `php artisan test --filter='GuardDelegation|RoleApi'`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run. Expected: PASS. Commit `feat(auth): roles API with delegation guard`.

---

### Task 11: Users API (branch-bounded)

**Files:**
- Create: `backend/app/Modules/Auth/{Controllers/UserController.php,Controllers/UserActivationController.php,Controllers/UserPasswordController.php,Requests/{ListUsersRequest,StoreUserRequest,UpdateUserRequest,ToggleUserRequest,ResetUserPasswordRequest}.php,Policies/UserPolicy.php,Actions/{SaveUser,SetUserActive,ResetUserPassword}.php,Data/{UserData,ResetPasswordData}.php,Queries/ListUsers.php,Resources/UserResource.php}`
- Test: `backend/tests/Feature/Tenant/Auth/UserApiTest.php`

**Interfaces:**
- Consumes: `GuardDelegation`, `RevokeUserSessions`, `TenantProfile::current()->maxUsers`, `PhoneNumber`, `RecordAudit`.
- Produces: routes `GET|POST /api/users`, `GET|PUT /api/users/{user}`, `POST /api/users/{user}/activate|deactivate`, `PUT /api/users/{user}/password`. `UserResource`: `{id, name, phone, username, role:{id,slug,name}, branches:[{id,code,name}], permissions_grant, permissions_deny, is_active, last_login_at}`. Rules (spec §8–9):
  - `ListUsers` for an actor without `branches.all` returns only users without `branches.all` whose branch ids are all within the actor's; search by name/phone/username; cursor pagination.
  - Save: phone normalised (422 `phone_invalid`), at least one of phone/username (422 `login_required`), at least one branch unless the role/grants give `branches.all` (422 `branches_required`); `GuardDelegation::permissions` on role permissions + grants, `::branches` on branch ids, `::reach` on the existing target; cannot grant `branches.all` without holding it.
  - Last active owner cannot be deactivated or moved to another role (422 `last_owner`).
  - Creating or reactivating beyond `max_users` active → 422 `limit_users`.
  - Deactivate → `RevokeUserSessions`; reset password → sets password, `RevokeUserSessions`.
  - Audits `user.created|updated|activated|deactivated|password_reset` with severity notice; permission changes carry before/after in `data`.

- [ ] **Step 1: Write the failing tests:**
  - `it('hides users who can reach a branch outside the admin\'s branches')`
  - `it('refuses editing such a user with beyond_own')`
  - `it('refuses assigning a branch the admin lacks')`
  - `it('refuses granting branches.all without holding it')`
  - `it('accepts a local-form phone and stores E.164')`
  - `it('requires phone or username, and a branch')`
  - `it('protects the last active owner')`
  - `it('stops at max_users with limit_users')`
  - `it('revokes sessions on deactivate and on password reset')`
- [ ] **Step 2:** Run `php artisan test --filter=UserApi`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run. Expected: PASS. Commit `feat(auth): branch-bounded staff administration API`.

---

### Task 12: Audit log API

**Files:**
- Create: `backend/app/Modules/Audit/{routes/api.php,Controllers/ListAuditEventsController.php,Requests/ListAuditEventsRequest.php,Policies/AuditPolicy.php,Queries/SearchAuditEvents.php,Resources/AuditEventResource.php}`
- Test: `backend/tests/Feature/Tenant/Audit/AuditApiTest.php`

**Interfaces:**
- Produces: `GET /api/audit-events?branch_id=&actor_id=&event=&subject_type=&subject_id=&from=&to=&cursor=` (needs `audit.view`). Actor without `branches.all`: only events whose `branch_id` ∈ own branches; tenant-wide (`branch_id` null) hidden; a `branch_id` filter outside own branches → 403 `branch_forbidden`. Newest first, cursor pagination, 50 per page.

- [ ] **Step 1: Write the failing tests:** `it('requires audit.view')`; `it('shows everything to branches.all')`; `it('limits a branch admin to own branches and hides tenant-wide events')`; `it('filters by actor, event and date range')`.
- [ ] **Step 2:** Run `php artisan test --filter=AuditApi`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run. Expected: PASS. Commit `feat(audit): branch-bounded audit log API`.

---

### Task 13: Platform CLI and onboarding

**Files:**
- Create: central migration `create_platform_audit_events_table`, `backend/app/Modules/Platform/{Models/PlatformAuditEvent.php,Actions/{OnboardTenant,ChangeTenantStatus,ChangeTenantLimits}.php,Data/{OnboardingData,TenantLimits}.php,Console/{OnboardCommand,TenantsCommand,SuspendCommand,ActivateCommand,LimitsCommand}.php}`; modify `TenantSeeder` (no change to roles) and add `backend/app/Modules/Platform/Actions/SeedFirstBranchAndOwner.php` (runs inside the tenant)
- Test: `backend/tests/Feature/Central/PlatformCommandsTest.php`

**Interfaces:**
- Consumes: blueprint `TenantSetup`, `Branch`, `User`, `Role`, `TenantProfile::forget`.
- Produces commands (spec §9–10, verbatim names):
  - `platform:onboard {name} --domain= --owner-name= --owner-phone= --branch-name= --branch-code= [--trial-days=14] [--max-branches=1] [--max-users=5]` — runs `TenantSetup` (skips if the tenant exists), sets profile (`status=trial`, `trial_ends_at=now+trial-days`), inside the tenant creates the branch and the owner user (if no owner yet) with a random 12-char password printed once; prints the tenant URL. Re-running with the same name changes nothing and prints "already onboarded".
  - `platform:tenants` — table: name, domain, status, trial ends, active branches/max, active users/max.
  - `platform:suspend {tenant}`, `platform:activate {tenant}` (activate sets `status=active`).
  - `platform:limits {tenant} [--max-branches=] [--max-users=] [--trial-ends=YYYY-MM-DD]`.
  - Each writes a `platform_audit_events` row (`event`, `tenant_id`, `data`, `occurred_at`, actor `cli`) and calls `TenantProfile::forget`.

- [ ] **Step 1: Write the failing tests:** `it('onboards a shop with branch, owner and starter roles')` (then log in through the tenant URL with the printed password); `it('is safe to run twice')`; `it('suspends, activates and changes limits, clearing the cached profile')`; `it('records platform audit events')`. Clean up created tenants after each test.
- [ ] **Step 2:** Run `php artisan test --filter=PlatformCommands`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run. Expected: PASS. Commit `feat(platform): onboarding and tenant management commands`.

---

### Task 14: Cross-tenant isolation

**Files:**
- Test: `backend/tests/Feature/Tenant/IsolationTest.php`

- [ ] **Step 1: Write the tests** using `secondTenant()`: `it('cannot log into tenant B with a tenant A session cookie')`; `it('does not list tenant A users from tenant B')`; `it('keeps tenant A cache entries apart from tenant B')` (TenantProfile keys).
- [ ] **Step 2:** Run `php artisan test --filter=Isolation`. Expected: PASS (fix whatever fails at its source).
- [ ] **Step 3:** `composer check` green on the full suite. Commit `test: cross-tenant isolation`.

---

### Task 15: Frontend scaffold and HTTP layer

**Files:**
- Create: `frontend/` (Vite React TS), `frontend/package.json`, `vite.config.ts` (dev proxy `/api` and `/sanctum` → `http://<tenant>.optics.test` via `VITE_DEV_TENANT_ORIGIN`), `tsconfig*.json`, `.prettierrc` (printWidth 120), `oxlintrc.json`, `src/main.tsx`, `src/App.tsx`, `src/api/http.ts`, `src/api/errors.ts`, `src/lib/branchStore.ts`, `src/i18n/{index.ts,ar.json,en.json}`, `src/components/ui/*` (shadcn: button, input, label, dialog, dropdown-menu, select, table, toast, checkbox, form `Field`), `src/test/{setup.ts,server.ts}`, `frontend/CLAUDE.md`
- Test: `frontend/src/api/http.test.ts`, `frontend/src/api/errors.test.ts`

**Interfaces:**
- Produces:
  - `apiJson<T>(path: string, init?: { method?, body?, signal?, branchScoped?: boolean }): Promise<T>` — `credentials: 'include'`, fetches `/sanctum/csrf-cookie` once before the first non-GET, sends `X-XSRF-TOKEN`, `Accept: application/json`, `Accept-Language` (current i18n language), and `X-Branch-Id` from `branchStore.get()` when `branchScoped`. Throws `ApiError { status: number; message: string; errors: Record<string, {code: string; params: Record<string, unknown>}[]> }`. Emits `onUnauthorized` (401) and `onTenantSuspended` (402) events. `apiBlob(path)` and `apiUpload(path, form: FormData)` share the same headers/errors.
  - `applyServerErrors(form: UseFormReturn<any>, err: unknown): string | null` — sets field errors from `ApiError.errors` (message = `t('errors.' + code, params)`); returns a toast message for errors with no matching field.
  - `branchStore`: `get(): string | null`, `set(id: string): void` (persists `optics.branch.<userId>` in localStorage), `subscribe(fn)`.
  - QueryClient: `networkMode: 'online'`, mutation toasts via `mutationCache` + `meta.done`.
  - Scripts: `dev`, `build`, `typecheck`, `lint` (oxlint, warnings fail), `test` (vitest, environment happy-dom), `format`, `format:check`.

- [ ] **Step 1: Write the failing tests** (MSW): `it('sends X-Branch-Id only for branch-scoped calls')`; `it('fetches the CSRF cookie before the first write')`; `it('parses the error envelope into ApiError')`; `it('applies server errors to matching fields and returns the rest')`.
- [ ] **Step 2:** Run `npm test`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `npm run typecheck && npm run lint && npm test && npm run build`. Expected: all pass.
- [ ] **Step 5:** Commit `chore(frontend): scaffold SPA with HTTP client, i18n and test setup`.

---

### Task 16: Login, app shell, branch switcher, guards

**Files:**
- Create: `frontend/src/api/auth/{client.ts,hooks.ts,keys.ts,types.ts}`, `src/auth/{AuthProvider.tsx,RequireAuth.tsx,RequirePermission.tsx}`, `src/pages/LoginPage.tsx`, `src/layout/{AppShell.tsx,Sidebar.tsx,Header.tsx,BranchSwitcher.tsx,SuspendedBanner.tsx}`
- Test: `frontend/src/pages/LoginPage.test.tsx`, `src/layout/BranchSwitcher.test.tsx`, `src/auth/RequirePermission.test.tsx`

**Interfaces:**
- Consumes: `apiJson`, `branchStore`, `applyServerErrors`.
- Produces: `useMe()` (query key `authKeys.me`), `useLogin()`, `useLogout()`; `useAuth(): { me: Me | null; can(p: string): boolean; activeBranch: Branch | null; switchBranch(id: string): void }`. `switchBranch` sets `branchStore` and calls `queryClient.resetQueries()` (except `authKeys.me`). On load: active branch = stored id if in `me.branches`, else first; switcher hidden when `me.branches.length === 1`. 401 → redirect to `/login`; 402 → `SuspendedBanner` (read-only notice, Arabic copy from `ar.json`).

- [ ] **Step 1: Write the failing tests:** login by phone with keyboard only (type, Enter) → lands on `/`; invalid credentials shows the Arabic message under the login field; switcher lists only `me.branches`, switching resets branch-scoped queries and persists; switcher hidden with one branch; `RequirePermission` hides a route without the permission.
- [ ] **Step 2:** Run `npm test`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run all frontend checks. Expected: pass. Commit `feat(frontend): login, app shell and branch switcher`.

---

### Task 17: Branches screen

**Files:**
- Create: `frontend/src/api/branches/{client.ts,hooks.ts,keys.ts,types.ts}`, `src/pages/branches/{BranchesPage.tsx,BranchForm.tsx,schema.ts}`
- Test: `frontend/src/pages/branches/BranchesPage.test.tsx`

**Interfaces:** list/create/update/activate/deactivate against Task 9 routes; "add branch" only when `can('branches.all')`; `limit_branches` and `code_locked` shown via `applyServerErrors`; rows keyboard-reachable (Enter opens edit).

- [ ] **Step 1: Write the failing tests:** lists branches; create hidden without `branches.all`; `limit_branches` error shown; code field disabled message on `code_locked`.
- [ ] **Step 2:** Run `npm test`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run all frontend checks. Commit `feat(frontend): branches screen`.

---

### Task 18: Roles screen

**Files:**
- Create: `frontend/src/api/roles/{client.ts,hooks.ts,keys.ts,types.ts}`, `src/pages/roles/{RolesPage.tsx,RoleForm.tsx,PermissionChecklist.tsx,schema.ts}`, permission labels in `ar.json`/`en.json` (`permissions.<key>`)
- Test: `frontend/src/pages/roles/RolesPage.test.tsx`

**Interfaces:** Task 10 routes; checklist grouped by `GET /api/permissions`; read-only unless `can('roles.manage') && can('branches.all')`; owner role read-only; checkboxes for permissions the actor lacks are disabled.

- [ ] **Step 1: Write the failing tests:** read-only without `branches.all`; owner role locked; permissions the actor lacks are disabled; `role_in_use` shown on delete.
- [ ] **Step 2–4:** Run (FAIL) → implement → all frontend checks pass. Commit `feat(frontend): roles screen`.

---

### Task 19: Users screen

**Files:**
- Create: `frontend/src/api/users/{client.ts,hooks.ts,keys.ts,types.ts}`, `src/pages/users/{UsersPage.tsx,UserForm.tsx,UserBranchesField.tsx,UserOverridesField.tsx,ResetPasswordDialog.tsx,schema.ts}`
- Test: `frontend/src/pages/users/UsersPage.test.tsx`

**Interfaces:** Task 11 routes; branch picker offers only the actor's branches; grant/deny overrides offer only permissions the actor holds; zod schema mirrors server rules (phone or username, ≥1 branch unless `branches.all`); errors `beyond_own`, `last_owner`, `limit_users`, `phone_invalid` mapped to fields.

- [ ] **Step 1: Write the failing tests:** branch picker limited to own branches; phone-or-username validation client-side; `last_owner` shown when deactivating; reset password dialog submits and confirms.
- [ ] **Step 2–4:** Run (FAIL) → implement → all frontend checks pass. Commit `feat(frontend): staff screen`.

---

### Task 20: Audit log and profile screens

**Files:**
- Create: `frontend/src/api/audit/{client.ts,hooks.ts,keys.ts,types.ts}`, `src/pages/audit/AuditPage.tsx`, `src/pages/profile/ProfilePage.tsx` (own password + language)
- Test: `frontend/src/pages/audit/AuditPage.test.tsx`, `src/pages/profile/ProfilePage.test.tsx`

**Interfaces:** Task 12 route with filters (branch limited to own branches unless `branches.all`, actor, event, date range) and "load more" cursor; event names translated via `audit.events.<event>`; profile uses `PUT /api/auth/password` and `PUT /api/auth/preferences` (switching language updates i18n and `<html dir>`).

- [ ] **Step 1: Write the failing tests:** filters send the right query params; load more appends; password change shows the current-password error; switching to English sets `dir="ltr"`.
- [ ] **Step 2–4:** Run (FAIL) → implement → all frontend checks pass.
- [ ] **Step 5:** Final gate: `cd backend && composer check` and `cd frontend && npm run typecheck && npm run lint && npm test && npm run format:check && npm run build`. Commit `feat(frontend): audit log and profile screens`.
