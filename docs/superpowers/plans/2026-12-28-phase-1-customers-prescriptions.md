# Phase 1 — Customers, families and prescriptions — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Shops can find/create customers and families, record immutable prescriptions (in-shop exam or outside prescription) with glasses and contact-lens lines, attach photos, compare history and print an A5 exam card.

**Architecture:** Two new tenant modules, `Customers` and `Prescriptions`, in the Phase 0 module style (Actions/Queries/Requests/Policies/Resources/routes). Customers are tenant-wide; prescriptions record their branch. Files live on the tenant-scoped private disk and are served only through short-lived signed routes. Frontend adds a `customers` feature (list, customer page, prescription form, compare, print route) on the shared DataTable/toolbar/pager.

**Tech Stack:** Laravel 13, stancl/tenancy (filesystem bootstrapper on), Sanctum SPA, Pest on MySQL, Larastan 6; React 19, TS strict, Tailwind 4, shadcn/radix, TanStack Query/Table, rhf + zod, i18next, Vitest + MSW.

**Spec:** `docs/superpowers/specs/2026-12-28-phase-1-customers-prescriptions-design.md` (§15 lead rulings and §16 owner answers override earlier sections where they differ).

## Global Constraints
- Customer code `C-<YYYY>-<000000>`: one shop-wide sequence per Cairo calendar year. Prescription number `RX-<BRANCHCODE>-<YYYY>-<000000>`: per branch per year. (§16)
- Phones: Egyptian mobiles (010/011/012/015, any input form) → `+20…`, `mobile_verified = true`; anything else stored as digits and a leading `+` only, 6–20 chars, `mobile_verified = false`. (§16)
- Prescriptions and prescription lines are immutable after insert (update/delete throw). Corrections are new rows with `corrects_id`; a prescription is corrected at most once.
- Optical values stored DECIMAL, returned as fixed-decimal strings (`"-2.25"`). Ranges/steps exactly as spec §7.4 table.
- "Latest prescription" = max `examined_on`, ties by `created_at`, excluding corrected ones. (§15)
- Default recall 12 months; no shop-settings screen in this phase. (§15)
- Lists: `page`, `per_page` ∈ 10/15/25/50/100, `meta {current_page, per_page, total, last_page, from, to}` via `App\Shared\Http\PageList`. Error envelope `{message, errors:{field:[{code,params}]}}`.
- Audit events stamped with the actor's current branch (prescriptions carry `branch_id`, so RecordAudit picks it automatically); phones masked in audit text.
- UI: DESIGN.md rules — toolbar search → filters → Clear filters last (always shown, disabled when none), every input has a placeholder, both table styles, themes, RTL/LTR, skeletons, empty states; Arabic default, English complete; never fabricate data.
- Commits end with a blank line then `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Stage explicit paths only.
- Gates: backend `composer check`; frontend `npm run typecheck && npm run lint && npm test && npm run build && npm run format:check`.

## Review Focus
1. A customer typed as `01012345678`, `+201012345678`, `201012345678` or with spaces must be found by any of those forms and by its last 4 digits — and a foreign `+44 20 7946 0958` too.
2. Arabic name variants (`أحمد`/`احمد`, `فاطمة`/`فاطمه`, `علي`/`على`, tatweel) must find the same customer.
3. Two cashiers creating customers/prescriptions at the same instant, and the first record of a new year, must never produce a duplicate or skipped-and-reused number.
4. Entering an old outside prescription after a newer one must not move `next_exam_due_on` backwards nor change the "latest" card/delta baseline.
5. A signed attachment URL must stop working after 5 minutes and must not open a file from another customer/tenant even with a valid signature for a different id.

---

## File map
Backend (`backend/`):
- `app/Shared/Documents/AllocateDocumentNumber.php` (modify: shop-level scope), `app/Shared/Documents/DocumentNumber.php` (new formatter).
- `app/Shared/Phone/Phone.php` (new; wraps `Auth\Support\PhoneNumber`), `app/Shared/Text/ArabicSearch.php` (new normaliser).
- `app/Modules/Customers/{Provider.php, routes/api.php, Models/{Customer,Family}.php, Enums/{Relationship,Gender}.php, Data/{CustomerData,CustomerFilters,FamilyMemberData}.php, Actions/{CreateCustomer,UpdateCustomer,ArchiveCustomer,RestoreCustomer,AddFamilyMember,RemoveFamilyMember,UpdateFamily}.php, Queries/{SearchCustomers,LookupByPhone,ShowCustomer}.php, Requests/*, Policies/CustomerPolicy.php, Resources/{CustomerResource,CustomerListResource,FamilyResource,CustomerCsv}.php, Controllers/*}`.
- `app/Modules/Prescriptions/{Provider.php, routes/api.php, Models/{Prescription,PrescriptionLine,PrescriptionAttachment}.php, Enums/{Source,Purpose,Eye,LineKind,PrismBase}.php, Support/OpticalRules.php, Data/{PrescriptionData,LineData}.php, Actions/{RecordPrescription,CorrectPrescription,RefreshCustomerRecall,StoreAttachment,LinkAttachments,RemoveAttachment,SweepOrphanAttachments}.php, Queries/{CustomerPrescriptions,ComparePrescriptions,LatestPrescription,ListExaminers}.php, Requests/*, Policies/PrescriptionPolicy.php, Resources/*, Controllers/*}`.
- `app/Modules/Auth/Data/Permissions.php` (modify: group + starter defaults).
- Tenant migrations: `2026_12_28_100000_shop_level_document_sequences`, `..._100100_create_families_and_customers`, `..._100200_create_prescriptions`, `..._100300_create_prescription_lines`, `..._100400_create_prescription_attachments`.
- Tests under `tests/Feature/Tenant/{Customers,Prescriptions}/`, `tests/Unit/{Phone,ArabicSearch,OpticalRules,DocumentNumber}Test.php`, `tests/Arch` (immutability arch rule).
Frontend (`frontend/src/`):
- `features/customers/{api.ts, hooks.ts, schema.ts, CustomersPage.tsx, CustomerTable.tsx, CustomerToolbar.tsx, CustomerForm.tsx, DuplicateGuard.tsx, CustomerPage.tsx, CustomerHeader.tsx, CustomerOverview.tsx, FamilyPanel.tsx, AddMemberDialog.tsx, AttachmentsPanel.tsx, CustomerActivity.tsx}`.
- `features/prescriptions/{api.ts, hooks.ts, optical.ts, schema.ts, PrescriptionFormPage.tsx, SourceFields.tsx, LinesGrid.tsx, OpticalInput.tsx, DeltaHint.tsx, ContactLinesGrid.tsx, PrescriptionTimeline.tsx, CompareView.tsx, PrintCardPage.tsx, PhotoDrop.tsx}`.
- `components/layout` nav + command palette sources; `lib/i18n/{ar,en}/customers.json`, `prescriptions.json`; routes.

---

### Task 1: Shop-level numbering, phone and Arabic search helpers

**Files:** Modify `app/Shared/Documents/AllocateDocumentNumber.php`; Create `app/Shared/Documents/DocumentNumber.php`, `app/Shared/Phone/Phone.php`, `app/Shared/Text/ArabicSearch.php`, migration `2026_12_28_100000_shop_level_document_sequences.php`; Test `tests/Feature/Shared/DocumentNumberTest.php`, `tests/Unit/PhoneTest.php`, `tests/Unit/ArabicSearchTest.php`.

**Interfaces — Produces:**
- `AllocateDocumentNumber::handle(string $type, CarbonImmutable $on, bool $shopWide = false): int` — `$shopWide` uses `branch_id = '00000000000000000000000000'` (26-char sentinel, keeps the composite PK non-null) instead of the current branch.
- `DocumentNumber::customer(int $year, int $n): string` → `C-2027-000123`; `DocumentNumber::prescription(string $branchCode, int $year, int $n): string` → `RX-MAADI-2027-000045` (branch code uppercased; numbers zero-padded to 6, wider when > 999999).
- `Phone::parse(string $raw): ?Phone` with readonly `string $value`, `bool $verified`; `Phone::searchDigits(string $raw): string` (digits only; Egyptian forms reduced to `1XXXXXXXXX`).
- `ArabicSearch::normalise(string $text): string` (fold أإآٱ→ا, ة→ه, ى→ي, ؤ→و, ئ→ي; strip tatweel ـ and harakat U+064B–U+0652; lowercase; collapse spaces).

- [ ] **Step 1: Write failing tests**
  - `it allocates one shop-wide sequence across branches`: in branch A then branch B, `handle('customer', $on, true)` returns 1 then 2.
  - `it restarts each year`: 2027-12-31 23:00 Cairo → 1; 2028-01-01 → 1 for the new year; same type.
  - `it never hands the same number to concurrent callers`: two DB connections in a loop of 20 allocations each produce 40 distinct numbers (use the existing concurrency helper pattern if present in tests/Support, else two `DB::connection` clones with transactions).
  - `DocumentNumber::customer(2027, 123) === 'C-2027-000123'`, `prescription('maadi', 2027, 45) === 'RX-MAADI-2027-000045'`, `customer(2027, 1234567) === 'C-2027-1234567'`.
  - Phone: `'010 1234 5678'`, `'+201012345678'`, `'201012345678'` → value `+201012345678`, verified true; `'+44 20 7946 0958'` → `+442079460958`, false; `'0223456789'` → `0223456789`, false; `'12'` and `'abc'` → null; `searchDigits('+20 101-234-5678') === '1012345678'`.
  - ArabicSearch: `normalise('أحـمد') === normalise('احمد')`, `normalise('فاطمة') === 'فاطمه'`, `normalise('علىُ') === 'علي'`, `normalise('  Sara  HASSAN ') === 'sara hassan'`.
- [ ] **Step 2: Run** `php artisan test --compact --filter='DocumentNumber|Phone|ArabicSearch'` → FAIL.
- [ ] **Step 3: Implement** the four units; the migration is a no-op placeholder only if no schema change is needed — skip creating it when the sentinel works with the existing PK.
- [ ] **Step 4: Run** the filter → PASS; `composer check` → green.
- [ ] **Step 5: Commit** `feat(shared): shop-wide numbering, phone parsing, Arabic search folding`.

### Task 2: Customers and families — schema, models, permissions

**Files:** Create migration `2026_12_28_100100_create_families_and_customers.php`, `app/Modules/Customers/{Provider.php, Models/Customer.php, Models/Family.php, Enums/Relationship.php, Enums/Gender.php}`, register provider; Modify `app/Modules/Auth/Data/Permissions.php`; Test `tests/Feature/Tenant/Customers/CustomerModelTest.php`, update `tests/Feature/Tenant/Auth/*Permissions*` expectations.

**Interfaces — Produces:**
- Tables per spec §7.1–7.2 plus `mobile_verified` bool, `mobile_search` (digits, indexed), `mobile_alt`, `birth_date_estimated` bool. `customers.code` unique.
- `Customer` (ULID, `HasFactory`): relations `family(): BelongsTo`, `prescriptions(): HasMany` (added in Task 5), scope `active()` (archived_at null); accessor `age(): ?int` (Cairo today); `contactPhone(): ?string` (own mobile, else family holder's).
- `Family`: `holder(): BelongsTo<Customer>`, `members(): HasMany<Customer>`.
- `Relationship` enum: `holder, spouse, child, parent, sibling, other`. `Gender`: `male, female`.
- Permissions group `'customers' => ['customers.view','customers.manage','prescriptions.create','prescriptions.examine']`; starter roles: optometrist all four; cashier view, manage, create; storekeeper and lab_technician view.

- [ ] **Step 1: Failing tests:** factory creates a customer; `age()` from birth_date; `contactPhone()` falls back to holder; `Permissions::all()` contains the four new names; starter optometrist has `prescriptions.examine`, cashier does not.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** + `composer check` → PASS. Run `php artisan tenants:migrate --tenants=demo` (unsandboxed). Existing tenants' starter roles are not changed (only new shops) — note in report.
- [ ] **Step 5: Commit** `feat(customers): customers and families schema, permissions`.

### Task 3: Customer API — create, update, search, lookup, archive

**Files:** `app/Modules/Customers/{routes/api.php, Data/CustomerData.php, Data/CustomerFilters.php, Actions/{CreateCustomer,UpdateCustomer,ArchiveCustomer,RestoreCustomer}.php, Queries/{SearchCustomers,LookupByPhone,ShowCustomer}.php, Requests/{StoreCustomerRequest,UpdateCustomerRequest,ListCustomersRequest,LookupCustomerRequest}.php, Policies/CustomerPolicy.php, Resources/{CustomerResource,CustomerListResource,CustomerCsv}.php, Controllers/{CustomerController,CustomerArchiveController,CustomerLookupController,CustomerExportController}.php}`; Test `tests/Feature/Tenant/Customers/CustomerApiTest.php`, `CustomerSearchTest.php`.

**Interfaces — Produces (routes under `/api/customers`, middleware `api, tenant, staff`; tenant-wide, no `branch` middleware but `X-Branch-Id` required for writes so `created_branch_id`/audit have a branch):**
- `GET /` — `q`, `due` (`overdue|this_month`), `has_family` (bool), `archived` (bool, default false), `sort` (`name|code|created_at|last_exam`, `-` prefix desc; default `-created_at`), paging. Rows: `id, code, name, mobile, mobile_verified, family {id, size}|null, last_exam_on, next_exam_due_on, created_branch {id,name}, archived_at`.
- `POST /` — `name` (2–120), `mobile?`, `mobile_alt?`, `gender?`, `birth_date?` xor `age?` (0–120), `notes?` (≤2000), `whatsapp_opt_in?`. Error codes: `phone_invalid`, `contact_required` (no phone and no family). Returns 201 `CustomerResource`.
- `GET /{customer}` — resource incl. `family {id,name,holder_id, members[{id,code,name,relationship,mobile,archived_at}]}`, `latest_prescription` (filled in Task 5; null now), `age`, `contact_phone`.
- `PATCH /{customer}`, `POST /{customer}/archive` (refuse `holder_change_required` if holder of a family with other members), `POST /{customer}/restore`.
- `GET /lookup?phone=` → `{data: [{id, code, name, family_id}]}` max 10 (any customer whose `mobile_search` or `mobile_alt` digits match).
- `GET /export` CSV with the list filters.
- Search: `q` ≥2 chars matches `code` prefix, `name_search LIKE %normalised%`, `mobile_search` contains digits when q has ≥4 digits. Results include family members of any phone match (same family_id) — order: exact phone/code matches first.
- Policy: view = `customers.view`; create/update/archive = `customers.manage`.
- Audit: `customer.created|updated|archived|restored` with subject label = name, data excludes full phone (masked like Phase 0).

- [ ] **Step 1: Failing tests:** create (verified and unverified phones, code `C-<year>-000001`, `created_branch_id` = X-Branch-Id); `contact_required`; `age` 34 → `birth_date` Jan 1 of (Cairo year − 34) with `birth_date_estimated`; update; archive/restore and archived hidden by default; permission 403s; list contract + sort + filters; Review Focus 1 and 2 (all phone forms, last 4 digits, foreign number; Arabic variants); family surfacing by one member's phone; lookup; CSV; N+1 bound on list (≤ 6 queries for 30 rows).
- [ ] **Step 2–4:** run → FAIL, implement, run + `composer check` → PASS.
- [ ] **Step 5: Commit** `feat(customers): customer API with search, lookup and archive`.

### Task 4: Families — add, move, remove, holder

**Files:** `app/Modules/Customers/{Actions/{AddFamilyMember,RemoveFamilyMember,UpdateFamily}.php, Data/FamilyMemberData.php, Requests/{AddFamilyMemberRequest,UpdateFamilyRequest}.php, Resources/FamilyResource.php, Controllers/FamilyController.php}`, routes; Test `tests/Feature/Tenant/Customers/FamilyApiTest.php`.

**Interfaces — Produces:**
- `POST /api/customers/{customer}/family-members` — either `{customer_id, relationship, move?: bool}` (attach existing) or `{name, relationship, mobile?, gender?, age?|birth_date?}` (create). Creates the family on first member with `{customer}` as holder (holder must have a phone → else `holder_needs_phone`). Attaching someone in another family without `move` → 422 `already_in_family` with `params.family_id`.
- `PATCH /api/families/{family}` — `name?`, `holder_id?` (must be a member with a phone → `holder_needs_phone`).
- `DELETE /api/families/{family}/members/{customer}` — refuse `holder_change_required` for the holder while others remain; refuse `member_needs_mobile` if the member has no phone; if one member would remain: dissolve only when that member has a phone, else `member_needs_mobile`.
- Audit: `family.member_added|member_removed|member_moved|holder_changed`.
- All family writes in one transaction with `lockForUpdate` on the family row.

- [ ] **Step 1: Failing tests** for every rule above, child without mobile accepted only when holder has phone, dissolve to null `family_id`, archived member stays listed, permission 403.
- [ ] **Step 2–4.** **Step 5: Commit** `feat(customers): family members, moves and holder rules`.

### Task 5: Prescriptions — schema, optical rules, record and correct

**Files:** migrations `..._100200_create_prescriptions`, `..._100300_create_prescription_lines`; `app/Modules/Prescriptions/{Provider.php, Models/{Prescription,PrescriptionLine}.php, Enums/{Source,Purpose,Eye,LineKind,PrismBase}.php, Support/OpticalRules.php, Data/{PrescriptionData,LineData}.php, Actions/{RecordPrescription,CorrectPrescription,RefreshCustomerRecall}.php, Queries/{LatestPrescription,ListExaminers}.php, Requests/{StorePrescriptionRequest}.php, Policies/PrescriptionPolicy.php, Resources/{PrescriptionResource,LineResource}.php, Controllers/{PrescriptionController,ExaminerController}.php, routes/api.php}`; Test `tests/Unit/OpticalRulesTest.php`, `tests/Feature/Tenant/Prescriptions/RecordPrescriptionTest.php`, `tests/Arch/ImmutableRecordsTest.php`.

**Interfaces — Produces:**
- Tables per spec §7.3–7.4 (`pd_binocular` on header; `purpose` JSON; `recall_months` default 12; `corrects_id` unique nullable).
- `Prescription` and `PrescriptionLine` throw `LogicException('immutable')` on `updating`/`deleting` (like `AuditEvent`). Arch test: both models use the same guard trait `App\Shared\Database\Immutable`.
- `OpticalRules::lineRules(string $prefix, LineKind $kind): array` — Laravel rules implementing the §7.4 table (step via `multiple_of`, AXIS required_with/prohibited_unless CYL, base required_with prism); `OpticalRules::format(?string $v): ?string` fixed decimals.
- `POST /api/customers/{customer}/prescriptions` (needs `branch` middleware → current branch): `source`, `examiner_id` (required if in_shop; must be in `ListExaminers` for the branch → else `examiner_not_eligible`), `doctor_name` (required if external), `clinic_name?`, `issued_on?`, `examined_on` (≤ today Cairo), `purpose[]` (≥1), `recall_months?` (1–60), `pd_binocular?`, `notes?`, `lines[]` {eye, kind, sph, cyl?, axis?, add?, prism?, prism_base?, va?, pd?, height?, bc?, dia?, brand?}, `attachment_ids[]?` (linked in Task 6). Error codes: `lines_required`, `contact_line_required`, `spectacle_line_required`, `add_not_allowed`, `pd_conflict` (both monocular and binocular given), plus field rule codes.
- `POST /api/prescriptions/{prescription}/correct` — same body; creates new with `corrects_id`; second correction of the same original → 422 `already_corrected`.
- `GET /api/examiners` — `[{id, name}]` active users with `prescriptions.examine` allowed in the current branch or holding `branches.all`.
- `LatestPrescription::for(Customer $c): ?Prescription` per Global Constraints; `RefreshCustomerRecall::handle(Customer $c): void` sets `next_exam_due_on = latest.examined_on + latest.recall_months` (or null); called after record/correct.
- Number via `AllocateDocumentNumber('prescription', $nowCairo)` + `DocumentNumber::prescription(branch code, year, n)`. Year from creation date (Cairo now), not `examined_on`.
- `CustomerResource.latest_prescription` now filled (`{id, number, examined_on, source, purpose, lines}`), and list `last_exam_on` from latest.
- Audit `prescription.created` / `prescription.corrected` (subject = prescription → branch from its `branch_id`).

- [ ] **Step 1: Failing tests:** every row of the §7.4 table at min, max, below, above and off-step; AXIS/CYL coupling; ADD only with near/progressive/intermediate; purpose/line consistency; plano `0.00`; fixed-decimal strings in JSON (`"-2.25"`, `"0.00"`); in-shop requires eligible examiner (user from another branch → `examiner_not_eligible`); external requires doctor; recorder ≠ examiner stored; number `RX-<CODE>-<year>-000001` per branch; immutability (model update/delete throws; no PUT/DELETE route); correction chain and `already_corrected`; Review Focus 4 (older external prescription entered later leaves `next_exam_due_on` and latest unchanged; corrected one excluded from latest); permission 403s.
- [ ] **Step 2–4.** **Step 5: Commit** `feat(prescriptions): record and correct prescriptions with optical validation`.

### Task 6: Attachments, history, compare

**Files:** migration `..._100400_create_prescription_attachments`; `app/Modules/Prescriptions/{Models/PrescriptionAttachment.php, Actions/{StoreAttachment,LinkAttachments,RemoveAttachment,SweepOrphanAttachments}.php, Queries/{CustomerPrescriptions,ComparePrescriptions}.php, Requests/{StoreAttachmentRequest,CompareRequest}.php, Resources/{AttachmentResource,PrescriptionListResource}.php, Controllers/{AttachmentController,AttachmentFileController,CompareController}.php}`, schedule entry; Test `tests/Feature/Tenant/Prescriptions/{AttachmentTest,HistoryCompareTest}.php`.

**Interfaces — Produces:**
- Table per spec §7.5 with `customer_id` required, `prescription_id` nullable, `removed_at` nullable.
- `POST /api/customers/{customer}/attachments` multipart `file` (jpeg/png/webp/pdf, HEIC per spec §13 builder call, ≤ 8 MB) + optional `prescription_id` (must belong to the customer). Images re-encoded (EXIF/GPS stripped) via Intervention/Imagick (whichever is already available; add `intervention/image` if neither). Max 5 per prescription → `too_many_attachments`. Upload without prescription and not linked within 24 h → swept by `SweepOrphanAttachments` (scheduled hourly, per tenant) — linked-to-customer uploads (customer documents) are NOT orphans: an upload is an orphan only when sent with `pending: true` from the prescription form and never linked.
- `RecordPrescription` links `attachment_ids` (same customer, pending) via `LinkAttachments`.
- `GET /api/customers/{customer}/attachments` list; `DELETE /api/attachments/{attachment}` sets `removed_at` (file deleted by sweeper after 30 days); `GET /api/attachments/{attachment}/url` → `{url, expires_at}` signed route `files.attachment` valid 5 minutes; `GET /files/attachments/{attachment}` (tenant + signed middleware, no session needed) streams with correct mime and `Content-Disposition: inline`.
- `GET /api/customers/{customer}/prescriptions` paged, newest `examined_on` first, each with lines, `corrected_by` id, attachments count.
- `GET /api/prescriptions/compare?a=&b=` → `{a, b, deltas: {od: {spectacle: {sph, cyl, axis, add}}, os: …}}` (string deltas, null when absent); different customers → 422 `different_customers`.
- Audit `attachment.uploaded|removed`.

- [ ] **Step 1: Failing tests:** upload/list/remove; EXIF stripped (fixture JPEG with GPS → none after); size/mime refusals; 5-per-prescription cap; Review Focus 5 (signed URL 403 after 5 minutes via `travel(6)->minutes()`; signature for attachment A rejected for B; other tenant cannot stream); sweeper removes only pending orphans > 24 h and removed > 30 days; history order & paging; compare deltas and `different_customers`.
- [ ] **Step 2–4.** **Step 5: Commit** `feat(prescriptions): private attachments, history and compare`.

### Task 7: Frontend — customers list, create, duplicate guard, navigation

**Files:** `features/customers/{api.ts, hooks.ts, schema.ts, CustomersPage.tsx, CustomerTable.tsx, CustomerToolbar.tsx, CustomerForm.tsx, DuplicateGuard.tsx}`, routes, sidebar item **العملاء/Customers** (after Home), command palette: "customer search" source (debounced `GET /api/customers?q=`) and "new customer"; i18n `customers.json` ar/en; MSW handlers + fixtures; tests `CustomersPage.test.tsx`, `CustomerForm.test.tsx`.

**Interfaces — Consumes:** Task 3 API. **Produces:** `useCustomers(filters)`, `useCustomer(id)`, `useCreateCustomer()`, `useUpdateCustomer(id)`, query keys via the existing tenant/branch key factory (`customerKeys.list/detail`); route `/customers`, `/customers/:id`.
- Table columns: name + code (code muted, tabular), phone (+ "غير متحقق منه" badge when unverified), family size, last exam, next exam due (warning tone when overdue), created branch. Filters: due (overdue / this month), has family, archived. Phone cards. Export.
- Create form in the side sheet: name, phone, alt phone, gender, age-or-birthdate toggle, notes, WhatsApp opt-in; every input with placeholder; on phone blur (≥ 6 digits) calls lookup and `DuplicateGuard` lists matches with "open" and "add as family member of …" actions — not blocking save. Typed text from the list search pre-fills name or phone.

- [ ] **Step 1: Failing tests:** list renders rows/filters/clear-filters-disabled-until-active; unverified badge; overdue tone; create submits normalised payload and navigates to the customer; duplicate guard appears for a matching phone and its "add as family member" calls the family endpoint; server error codes mapped to field messages (`phone_invalid`, `contact_required`); palette finds a customer.
- [ ] **Step 2–4:** run → FAIL, implement, gates → PASS.
- [ ] **Step 5: Commit** `feat(frontend): customers list, create and duplicate guard`.

### Task 8: Frontend — customer page (overview, family, attachments, activity)

**Files:** `features/customers/{CustomerPage.tsx, CustomerHeader.tsx, CustomerOverview.tsx, FamilyPanel.tsx, AddMemberDialog.tsx, AttachmentsPanel.tsx, CustomerActivity.tsx}`; tests `CustomerPage.test.tsx`, `FamilyPanel.test.tsx`.

**Interfaces — Consumes:** Tasks 3, 4, 6 APIs; `PrescriptionTimeline` slot from Task 9 (render a placeholder tab until Task 9 lands — Task 9 replaces it).
- Header: name, code (copy), age, phone (copy; WhatsApp `wa.me` link only when `whatsapp_opt_in` and verified), relationship badge, actions: edit, new prescription (`prescriptions.create`), archive/restore (`customers.manage`, confirm dialog with undo toast).
- Overview: latest prescription card (OD/OS compact), next exam due, notes.
- Family: members list with holder marker, archived greyed, add member dialog (new or search existing with move confirmation on `already_in_family`), make holder, remove — each refusal code mapped to a clear sentence.
- Attachments: grid of thumbnails (signed URL fetched on demand), upload (customer documents), remove with undo.
- Activity: audit list filtered to this customer (`audit.view` only) using existing audit API with a `subject` filter (`subject_type=customer&subject_id=`); if the audit API lacks subject filtering add it in this task (backend file `app/Modules/Audit/Data/AuditFilters.php` + request + test) and include prescriptions/attachments/family events whose `data.customer_id` equals the customer.

- [ ] **Step 1: Failing tests** for header actions by permission, family flows incl. `already_in_family` → move confirm, refusal messages, attachment upload/remove, activity hidden without `audit.view`.
- [ ] **Step 2–4.** **Step 5: Commit** `feat(frontend): customer page with family, attachments and activity`.

### Task 9: Frontend — prescription form, timeline, compare, print card

**Files:** `features/prescriptions/{api.ts, hooks.ts, optical.ts, schema.ts, PrescriptionFormPage.tsx, SourceFields.tsx, LinesGrid.tsx, ContactLinesGrid.tsx, OpticalInput.tsx, DeltaHint.tsx, PhotoDrop.tsx, PrescriptionTimeline.tsx, CompareView.tsx, PrintCardPage.tsx}`, routes `/customers/:id/prescriptions/new`, `/prescriptions/:id/correct`, `/prescriptions/:id/print`; tests `optical.test.ts`, `PrescriptionForm.test.tsx`, `Timeline.test.tsx`, `PrintCard.test.tsx`.

**Interfaces — Consumes:** Tasks 5, 6 APIs. **Produces:** `optical.ts` — `formatDiopter(v: string|null): string` (`+1.50`, `−2.25` with U+2212, `PL` for 0.00), `step(v: string, dir: 1|-1, size: number): string`, `delta(a, b): string|null`, `transpose(line): line` (display only), zod schema mirroring §7.4 exactly.
- Form page: source segmented control (default in_shop when the user has `prescriptions.examine`), examiner select (from `/api/examiners`) or doctor/clinic/issued date; purpose multi-chip; spectacle grid OD/OS × SPH/CYL/AXIS/ADD/Prism+base/VA/PD/height; PD mode toggle mono/bino; Contact tab grid BC/DIA/SPH/CYL/AXIS/brand; `DeltaHint` under each value vs latest (accent; warning when |ΔSPH| ≥ 1.00); keyboard: Tab row-wise, ↑/↓ and +/− step 0.25 (AXIS 1, PD 0.5, BC 0.05, DIA 0.1); photo drop (pending uploads); recall months; notes; sticky footer Save / Save & print; unsaved guard; phone layout stacks OD then OS. Correct route pre-fills from the original and posts to `/correct`.
- Timeline on the customer page Prescriptions tab: cards newest first, "corrected" badge with link to the correction, select two → `CompareView` (sheet) with delta highlighting.
- Print card: chrome-less A5 (`@page { size: A5; margin: 10mm }`), shop + branch, number, date, customer name/code/age, examiner or doctor, OD/OS table, PD, purpose, recall date, notes, QR of the customer code (small offline lib, e.g. `qrcode` → SVG), prints in the UI language; auto-opens print dialog when `?print=1`.

- [ ] **Step 1: Failing tests:** optical helpers (format, step incl. sign crossing −0.25→0.00→+0.25, delta, transpose); zod mirror rejects off-step/out-of-range and AXIS without CYL; form posts exact payload strings; source switch swaps fields; examiner list; server codes mapped (`examiner_not_eligible`, `add_not_allowed`, `pd_conflict`); delta hint warning; correction pre-fill; timeline compare selection; print card renders all fields and QR.
- [ ] **Step 2–4.** Screenshots (form desktop dark/light, phone, compare, print preview, customer page) → `.impeccable/review/phase-1/` via headless Chrome from the scratchpad.
- [ ] **Step 5: Commit** `feat(frontend): prescription form, timeline, compare and print card`; update DESIGN.md (optical inputs, print card) and both CLAUDE.md files.
