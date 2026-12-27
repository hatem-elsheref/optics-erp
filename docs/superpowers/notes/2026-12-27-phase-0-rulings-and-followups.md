# Phase 0 — rulings and follow-ups

Decisions taken during execution (from the execution ledger) and minors deferred by reviews.

## Rulings

- work on branch phase-0-foundation in the main checkout (no worktree) — fresh repo with only docs, nothing to isolate from — cost if wrong: none, branch can be moved.
- git/.git writes and local MySQL/Redis need sandbox disabled (sandbox blocks .git writes and localhost sockets) — cost: per-command approval prompts.
- DB credentials go only in gitignored backend/.env and backend/.env.testing (APP_ENV=testing loads it); .env.example and phpunit.xml carry no password — avoids committing a credential — cost: one extra file to create on a new machine.
- "MySQL 8" in spec/plan read as "MySQL 8+"; local 9.5 accepted — cost if wrong: production on 8.0 could differ on rare syntax; CI on 8.0 later.
- Task 1 minor findings folded into Task 2 dispatch: DB_CONNECTION fallback sqlite→mysql + drop database.sqlite touch; testsuites Arch+Unit in phpunit.xml; empty skeleton DatabaseSeeder; restrict/remove `/` welcome route to central; document .env.testing in CLAUDE.md — cheap, same files Task 2 touches — cost: slightly larger Task 2 diff. Placeholder orders/reports features/settings keys → remove in Task 2 too.
- subagents keep writing their own model in Co-Authored-By; normalise all branch commit trailers to the session line in one rebase pass before finishing, instead of amending each — local unpushed branch — cost: one history rewrite at the end.
- phone finding is partly plan-mandated (brief's loose 01XXXXXXXXX); spec says Egyptian mobile → restrict to 010/011/012/015 — cost if wrong: a new operator prefix needs a one-line change.
- Task 7 also owns (a) sanctum/csrf-cookie + any web route needing session must run under tenancy (sessions table is tenant-only) and (b) 401/403/404 rendered in the error envelope (deferred from Task 2) — auth is introduced there — cost: slightly bigger Task 7.
- Password rule keeps single code `password` in Phase 0 (min 8 only) — cost: none now.
- fold into Task 8: envelope 419 → errors.auth code `csrf_mismatch`, 429/405 envelope; empty SANCTUM_STATEFUL_DOMAINS in .env.example — cheap, shared error code — cost: none.
- create needs branches.all only (spec §8 verbatim) — ok. Reactivating an inactive branch effectively needs branches.all (inactive branches are outside non-all users' reach) — consistent with list rule — cost: branch admin asks owner to reopen. Deactivating the last active branch allowed (owner still sees all) — cost: staff without branches.all locked out until reopened.
- create requires branches.manage AND branches.all — spec §8 puts the rule inside the branches.manage bullet; branches.all is a reach permission — cost: a role with only branches.all can no longer open branches.
- updating a role that already holds more than the actor is refused (beyond_own) — Borshama precedent + spec §8 delegation intent — cost: such roles editable only by * holders.
- Task 11 also owns — register role_system/role_in_use/code_locked/limit_users/last_owner etc. in backend/CLAUDE.md error list; user writes lock the role row and return 422 if gone (no FK 500); GuardDelegation on users checks the resulting effective set incl. grant/deny changes; own-role escalation HTTP test (cheap, same area).
- self-deactivation refused `self_deactivate`; owner-role overrides refused `role_system`; `*` in grant refused for all — accepted — cost: owner grants by listing permissions.
- self reset via admin endpoint refused 422 `self_password` (use PUT /api/auth/password) — preserves Task 7 check — cost: none.
- reach-refusals carry empty params (no target data leak) — cost: less detail for UI.
- assigning the owner role or reaching an owner-role user requires the actor to hold the owner role — owner is special/protected, `*` grows over time — cost: only owners manage owners.
- bounded admins don't see/reach users with no branches and no branches.all — vacuous "within mine" is not intent — cost: such orphans managed only by branches.all holders.
- map duplicate-key (23000/1062) on users to 422 `unique` on phone/username — cost: none.
- bare audit dates are read as Africa/Cairo days (Egypt-only market, spec silent) — folded into Task 14 — cost: a non-Egypt tenant later needs a tenant timezone setting.
- Task 14 also owns shared hardening: morph map for audit subject_type (Branch, User, Role short keys), CursorPage rejects malformed cursors with 422 `cursor`/`invalid`, from/to accept `Z` and milliseconds — cheap, before real data — cost: slightly bigger Task 14.
- profile (status/limits/name) set only when the run created the tenant — never unsuspend/reset an existing one — cost: pre-existing owner-less tenant keeps its profile.
- fold cheap minors: per-name lock; test pre-existing tenant survives failed run; reserved names deny-list (www, api, admin, app, mail, central, platform, static, assets); cleanup failure printed to operator; trim inputs like the API.
- old dev audit rows with FQCN subject_type — no backfill; dev data resettable (pre-release) — cost: old dev rows don't match short-key filter.
- apiJson takes explicit `branchId` (replaces branchScoped flag); queryKeys branch domain helper takes the same id; drop resetQueries-on-switch advice. Fold cheap minors: upload POST-only; wrap non-JSON 2xx/network errors in ApiError (status 0 for network); expose retryAfter; branchDomain() helper with all/list/detail; enable jsx-a11y; translate <title>.
- Task 16 switchBranch does NOT resetQueries (superseded by Task 15 fix: branch-keyed queries); file paths follow frontend/CLAUDE.md layout where it differs from the plan — cost: plan paths drift.
- Task 17 also owns Task 16 minors: move RequirePermission to src/components; LanguageToggle setQueryData only if old exists + move request to api/hooks; LoginPage `from` falls back to / when it starts with // or \\; sign-out (even via 401 on logout) drops `from`; route-level lazy() for admin pages as they land.
- add translated route error boundary in AppShell (reload button) and confirm dialog for deactivate (warn when actor lacks branches.all); fold minors: aria-disabled on focused buttons, focus name on code_locked, close dialog without awaiting refetch, useRefresh const, CLAUDE.md notes - cost: small.
- Tasks 18-20 patch the cached row/detail from the mutation response (setQueryData) before invalidating, so Edit never prefills stale values - cost: small per screen.
- DeleteRole gets the beyond_own delegation guard (backend) and the Delete button hides when lock is beyond - consistency with SaveRole - folded into Task 19 (it touches roles API consumers) - cost: owners delete powerful unused roles.
- Task 19 also owns: move listRoles/Role to shared (src/lib or src/components), role write invalidates users.all, delete toasts common.deleted, roles update-body test, Save disabled while catalogue loads.
- Task 20 also owns small Task 19 minors: branch writes invalidate users.all; 'all branches' label for branches.all users; kept-but-unofferable overrides shown read-only.
- staff/login audit events record the affected branches in a new branch_ids JSON column (user.* = target's assigned branches before+after; auth.* = the actor's assigned branches); a bounded auditor sees rows whose branch_id is in reach OR whose branch_ids overlap reach - keeps the owner's choice (A) meaningful for audit - cost: overlap shows a bounded admin edits to a shared user who also has other branches.
- .env.example keeps TENANCY_DB_PREFIX=ahmed_tenant_ (owner's explicit request); backend/CLAUDE.md states production must set its own prefix - cost: a copied example in prod gets the dev prefix.
- fix wave also includes platform:reset-password, session regenerate on login, throttle on PUT /auth/password - cheap now, needed before first customer - cost: small scope growth.

## Deferred minors

- Task 2: minor (deferred): lost tenant transaction is silent (assert transactionLevel>=1 in teardown)
- Task 2: minor (deferred): central writes not rolled back in tenant tests; document in UsesTenant docblock
- Task 2: minor (deferred): withMessages nesting trap ['over_max',['max'=>20]] without extra nesting → 500
- Task 2: minor (deferred): Password rule → single code `password` without params; decide before Task 7
- Task 2: minor (deferred): TestTenants $prepared set before create() — partial setup not retried
- Task 2: minor (deferred): 401/403/404 not in error envelope — owner: later task (Task 7/8 area)
- Task 2: minor (deferred): arch R2 rule misses attach/sync/increment writes
- Task 2: minor (deferred): CodedValidator walks whole message bag per failure (perf only for huge payloads)
- Task 2: minor (deferred): another Validator::resolver registered later would break rule codes
- Task 3: minor (deferred): TenantStatusTest afterEach doesn't restore contact_phone; weak max_branches>0 assertion; global setTenant() helper name
- Task 4: minor (deferred): CurrentBranch not cleared on tenancy switch in one scope; add FK branch_id→branches on real branch-owned tables
- Task 4: minor (deferred): arch grep misses withoutGlobalScope(BranchScope::class)/withoutGlobalScopes()
- Task 4: minor (deferred): arch mapping only sees Modules/*/Models + fixtures
- Task 4: minor (deferred): multi-type allocations in one tx can deadlock; document retry (attempts: 3)
- Task 4: minor (deferred): AllocateDocumentNumber year relies on caller passing shop-local date
- Task 4: minor (deferred): Arch suite needs MySQL now (CI ordering)
- Task 4: minor (deferred): bulk query()->update(['branch_id'=>…]) / saveQuietly bypass the updating guard (documented)
- Task 5: minor (deferred): test allowedBranchIds() for user-granted branches.all; config/auth.php password broker on missing password_reset_tokens; UserFactory::owner duplicates starter role
- Task 6: minor (deferred): request_id cached on request() shared across queue jobs — fix before first queued audit (scoped binding)
- Task 6: minor (deferred): ip/device synthetic values in CLI/queue; data not UTF-8 scrubbed; empty data stored null; append-only bypass via query builder; subject_id string(64)
- Task 7: minor (deferred): failed login records actor when a session is already signed in (should be null); subject_label stores typed login raw (pasted password risk); 429 lacks Retry-After; current_password no attempt limit; MeController no Query / FormRequests authorize via user()!==null; RevokeUserSessions silent if SESSION_DRIVER≠database
- Task 8: minor (deferred): add route listing `branch` before auth to lock sorting; dataset row for non-ULID header
- Task 8: minor (deferred): local gitignored .env/.env.testing still set SANCTUM_STATEFUL_DOMAINS=*.optics.test (owner's local files)
- Task 9: minor (deferred): code_locked missing from backend/CLAUDE.md error list; no morph map for audit subject_type
- Task 9: minor (deferred): duplicate-code race → 500; code lock not serialised with AllocateDocumentNumber (settle at first document module); Task 13 onboarding must uppercase/validate branch code like the FormRequest; no test for non-all 403 on own closed branch; CursorPage doesn't validate malformed cursor keys
- Task 10: minor (deferred): role_system, role_in_use, code_locked to add to backend/CLAUDE.md error list (batch at final review)
- Task 10: minor (deferred): no HTTP test for actor PUTting own role with an extra permission
- Task 11: minor (deferred): GuardUserLimit loads rows to count; user audits branch_id null (bounded audit viewers miss staff changes) → Task 12 note
- Task 11: minor (deferred): out-of-reach writes 422 vs GET 404 (existence only, brief-mandated); duplicate branch code race → 500
- Task 13: minor (deferred): owner created but platform audit fails → password never printed; saved hook throws if cache down; killed mid-migration not resumable
- Task 13: minor (deferred): tenant:create has no lock/reserved check; reserved check on --domain only first label for foreign parents; dev central DB needs `php artisan migrate` (tell owner)
- Task 14: minor (deferred): cookie isolation test 401 could come from hash mismatch (copy hash to make it pure); CursorPage date detection only explicit datetime casts
- Task 15: minor (deferred): no cross-tab branch sync (documented as intended); Node 20 EOL — tell owner
- Task 16: minor (deferred): no test for mid-session 401 path keeping, second-user sign-in
- Task 17: minor (deferred): cancelled paused offline save still sends; no test for deactivating active branch -> switcher moves
- Task 17: minor (deferred): focus drops to body after deactivate without branches.all; boundary covers screen area only
- Task 18: minor (deferred): stale catalogue permission locks a role for everyone
- Task 19: minor (deferred): rows editable but unsaveable when role/grant excess is denied (server refuses safely); role-list failure silent in table
- Task 20: minor (deferred): actor filter for audit-only viewers via actor_id; silent picker failures; closed assigned branch shows —; two language buttons unguarded; TZ not pinned in tests; identical Details labels; stale 'UTC day' comment in Audit routes
- Final fix wave re-review: all addressed, 0 open (minor: JSON_OVERLAPS bypasses branch index; branch_ids case-sensitive; CLI audit ip/device; SetUserActive can reactivate branchless user; branch_ids not in resource)
