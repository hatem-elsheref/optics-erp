# Optics ERP — Phase 1: Customers, families and prescriptions

Status: draft for owner approval (owner answers in §16) · 2026-12-28 · builds on Phase 0 (`2026-12-27-phase-0-foundation-design.md`) and the UI system in `DESIGN.md`.

## 1. Intent

The heart of an optical shop is the person in front of the counter and their eyes. Phase 1 lets a shop record **who the customer is, who their family is, and every prescription they have had** — whether the shop examined them itself or they walked in with a doctor's prescription — and hand them a printed exam card. Everything later (job orders in Phase 3, invoices in Phase 4, WhatsApp in Phase 5, periodic-exam reminders) hangs off these records, so the data must be exact and trustworthy from day one.

Users: the optometrist (records exams), the cashier/front desk (finds or creates the customer fast, transcribes outside prescriptions), the owner/manager (looks things up, prints, later reports). Same priority for counter speed and manager clarity (owner, Phase 0 UI answers).

## 2. Goals, non-goals, anti-goals

**Goals**
- Find any customer in under 3 seconds by mobile, name or customer code; searching any family member's mobile surfaces the whole family.
- Create a customer in one short form; add family members (children need no mobile).
- Record a prescription from either source on one screen (owner chose "both", option C): in-shop exam or outside (doctor's) prescription.
- Glasses and contact-lens values in the same exam; per-eye OD/OS; distance / reading / progressive / contact types.
- Prescription history per customer with side-by-side comparison of any two, and the change since the last one shown while typing.
- Attach prescription photos (private, per shop).
- Print an A5 exam card (browser print / save as PDF).
- Full audit trail and permissions consistent with Phase 0.

**Non-goals (this phase)**
- Job orders, lens ordering, labs (Phase 3); invoices/payments (Phase 4); WhatsApp sending and automated reminders (Phase 5 / V2) — but we store what they need (holder mobile, next-exam date).
- Medical history beyond simple notes (no diagnoses, IOP, fundus etc.).
- Importing customers from Excel (later; recorded in §14).
- Customer self-service or a customer-facing portal.

**Anti-goals (would be a failure even if it "works")**
- A saved prescription silently changing. Prescriptions are immutable; corrections are new records.
- Float rounding (−2.25 showing as −2.2499) or values outside optical ranges accepted.
- Duplicate customers piling up because search missed an existing one.
- Prescription photos reachable by URL guessing or from another shop.
- A slow, form-heavy counter flow; the cashier must not fight the screen.

## 3. Constraints
- Stack and conventions from Phase 0: Laravel 13 modules (`app/Modules/*`, Actions/Queries/Requests/Policies/Resources), stancl tenancy DB-per-tenant, Sanctum SPA, Pest on MySQL, Larastan 6, React 19 + TS + Tailwind 4 + shadcn + TanStack Query/Table + rhf/zod + i18next (Arabic RTL default).
- Customers and prescriptions are **tenant-wide** (decided in Phase 0): not branch-scoped models. Each prescription records the branch it was taken in (for reports), but every branch can see every customer.
- Lists follow the numbered-pagination contract (`page`, `per_page` ∈ 10/15/25/50/100, `meta`), toolbar rule (search → filters → Clear filters last, always shown, disabled when none) and every input has a placeholder (DESIGN.md).
- Egyptian mobiles normalised exactly as Phase 0 (010/011/012/015 → `+20…`).
- Never fabricate data in the UI.

## 4. Approaches considered (storage of prescription values)
1. **One wide table** — a column per value per eye (`od_sph`, `os_sph`…) plus contact columns. Simple, but long half-empty rows, and an exam with both glasses and contacts doubles the columns.
2. **Header + lines** — `prescriptions` (visit-level) + `prescription_lines` (one row per eye × kind). **Chosen by the owner.** One exam holds glasses and contacts without duplication, validation is uniform per line, comparison is line-against-line, and Phase 3 job orders can reference lines.
3. **JSON column** — flexible but unvalidated and unsearchable by value (e.g. "SPH below −6"). Rejected.

## 5. Decided by the owner
- Prescription source: **both** on one screen (C): in-shop exam or outside prescription.
- Family model, record screen and customer page as played back (§9–§11) — approved ("صح كمل").
- Storage approach 2 (header + lines).

## 6. Architecture
- New tenant modules: `Customers` (customers, families) and `Prescriptions` (prescriptions, lines, attachments, exam card data).
- Tenant file storage: a private disk rooted per tenant (stancl filesystem tenancy bootstrapper, `storage/tenant<id>/app/private/...`); files served only through a controller after policy check, via **temporary signed URLs (5 min)**. Disk name in config so S3 later is a config change.
- No server-side PDF library: the exam card is a print route in the SPA with `@media print` A5 styles.

## 7. Data model (tenant DB, ULID primary keys like Phase 0)

### 7.1 `families`
`id`, `holder_customer_id` (FK customers, nullable only transiently during creation), `name` (nullable display name, e.g. "عائلة حسن"), timestamps.
A family exists only when it has ≥2 members; a lone customer has `family_id = null`.

### 7.2 `customers`
- `id`, `code` (shop-wide sequential human code `C-000123` via `document_sequences`, key `customer`, tenant-level not branch-level), unique.
- `family_id` nullable FK; `relationship` enum nullable (`holder`, `spouse`, `child`, `parent`, `sibling`, `other`).
- `name` (required, 2–120), `name_search` (normalised: Arabic letter folding أإآ→ا، ة→ه، ى→ي، tatweel/diacritics stripped, lowercased) indexed.
- `mobile` nullable (normalised E.164), indexed, **not unique** (family members/legacy duplicates may share a phone); `mobile_alt` nullable.
- `gender` enum nullable (`male`,`female`); `birth_date` nullable date (age derived; UI accepts age in years → stores Jan 1 of the computed year with `birth_date_estimated = true`).
- `notes` text nullable (max 2000); `next_exam_due_on` date nullable (set from the latest prescription's recall interval; used later by reminders).
- `whatsapp_opt_in` boolean default false + `whatsapp_opt_in_at` (stored now for Phase 5 compliance; just a checkbox in the form).
- `created_branch_id` FK branches (where the record was created), `created_by` FK users.
- `archived_at` nullable (soft archive instead of delete; archived customers hidden from default search, restorable). Hard delete not offered.
- Indexes: `mobile`, `name_search`, `code`, `family_id`, `archived_at`.

Rules: a customer must have a mobile **or** belong to a family whose holder has a mobile (children). Messages (later) go to the holder's mobile when the customer has none. Changing the holder is allowed; the holder must have a mobile.

### 7.3 `prescriptions` (immutable after create)
- `id`, `number` (per-branch sequence `RX-<branchcode>-000045` via `document_sequences`, key `prescription`).
- `customer_id` FK, `branch_id` FK (branch where recorded = current branch), `recorded_by` FK users.
- `source` enum: `in_shop` | `external`.
- `examiner_id` FK users nullable — **required** when `in_shop` (any active user with `prescriptions.examine`); null for external.
- `doctor_name` string nullable, `clinic_name` nullable, `issued_on` date nullable — `doctor_name` required when `external`.
- `examined_on` date (default today Cairo; not in the future; for external it is the prescription's issue date when given).
- `purpose` set (one or more): `distance`, `near`, `intermediate`, `progressive`, `contact`. Stored as JSON array of enum strings (validated).
- `recall_months` tinyint nullable (default from shop setting, default 12) → updates customer `next_exam_due_on`.
- `notes` text nullable (max 2000).
- `corrects_id` nullable FK prescriptions (this record corrects that one); the corrected one shows "corrected" in history. A prescription can be corrected at most once (unique on `corrects_id`); correcting a correction is allowed (chain).
- `created_at` only meaningful timestamp; no `updated_at` writes after insert (model blocks updates/deletes like the audit model).

### 7.4 `prescription_lines`
- `id`, `prescription_id` FK, `eye` enum `od`|`os`, `kind` enum `spectacle`|`contact`. Unique (`prescription_id`,`eye`,`kind`).
- Spectacle & contact shared: `sph` DECIMAL(5,2), `cyl` DECIMAL(5,2) nullable, `axis` SMALLINT nullable.
- Spectacle: `add` DECIMAL(4,2) nullable, `prism` DECIMAL(4,2) nullable, `prism_base` enum nullable (`in`,`out`,`up`,`down`), `va` string nullable (e.g. `6/6`, `20/20`, `0.8`; free short text max 10), `pd` DECIMAL(4,1) nullable (monocular), `height` DECIMAL(4,1) nullable (fitting/segment height, mm).
- Contact: `bc` DECIMAL(4,2) nullable, `dia` DECIMAL(4,2) nullable, `brand` string nullable (max 80).
- Binocular PD lives on the header: `pd_binocular` DECIMAL(4,1) nullable on `prescriptions` (either both monocular PDs or binocular, or none).

**Validation (server is the authority; client mirrors for instant feedback):**
| Field | Range | Step |
|---|---|---|
| SPH | −30.00 … +30.00 | 0.25 |
| CYL | −10.00 … +10.00 (≠ 0 when present) | 0.25 |
| AXIS | 1 … 180, integer | required iff CYL present; forbidden otherwise |
| ADD | +0.50 … +4.00 | 0.25 |
| Prism | 0.25 … 10.00 | 0.25; base required iff prism present |
| PD mono | 20.0 … 40.0 | 0.5 |
| PD bino | 40.0 … 80.0 | 0.5 |
| Height | 10.0 … 40.0 | 0.5 |
| BC | 7.00 … 10.00 | 0.05 |
| DIA | 12.0 … 16.0 | 0.1 |
- SPH required on every line present; a plano eye is entered as `0.00` (UI shows "PL").
- A prescription needs at least one line. A `contact` purpose requires ≥1 contact line; spectacle purposes require ≥1 spectacle line.
- ADD is decided per line: on a spectacle line only when purpose includes `near`/`progressive`/`intermediate`; on a contact line when purpose includes `contact` (multifocal contact lenses).
- Values are stored and returned as strings with fixed decimals (`"-2.25"`) to avoid float drift in JSON; the UI formats signs (`+1.50`, `−2.25`).
- CYL sign convention: store as entered (minus or plus cylinder); the UI offers a "transpose" helper (SPH+CYL, −CYL, AXIS±90) for display only — not stored.

### 7.5 `prescription_attachments`
`id`, `prescription_id` FK nullable, `customer_id` FK, `path`, `original_name`, `mime` (jpeg/png/webp/heic→converted? see §13; pdf allowed), `size` (≤ 8 MB), `uploaded_by`, `created_at`. Attachments are uploaded before save (temporary, `prescription_id` null, swept after 24 h if orphaned) and linked on prescription create. Max 5 per prescription. Images re-encoded to strip EXIF/GPS.

### 7.6 Shop setting
`prescriptions.default_recall_months` (default 12) in the tenant settings from Phase 0.

## 8. Permissions (new group `customers`)
- `customers.view` — search/view customers, families, prescription history, print cards, view attachments.
- `customers.manage` — create/edit customers and families, archive/restore.
- `prescriptions.create` — record prescriptions (both sources) and upload attachments.
- `prescriptions.examine` — may be selected as the examiner of an in-shop exam (marks someone as an optometrist).
Starter roles get sensible defaults: optometrist → view, manage, create, examine; cashier → view, manage, create (external transcription); storekeeper/lab → view. Owner `*` as always. GuardDelegation rules from Phase 0 apply unchanged.
Corrections use `prescriptions.create` (the original stays; audit shows who corrected).

## 9. Flows
1. **Find or create (counter):** global search box on the Customers page and in Ctrl+K: typing ≥2 chars searches `code`, normalised mobile (any of `0101…`, `+20…`, last 4+ digits), `name_search` (contains). Results grouped by family. "New customer" pre-fills the typed mobile/name. On create, if the mobile already exists the form shows those customers ("هذا الرقم مسجل لـ… — أضفه كفرد في نفس العائلة؟") before saving — duplicate guard, not a block.
2. **Add family member:** from a customer page → "add family member": name, relationship, optional mobile/gender/age. If the customer had no family, a family is created with the current customer as holder.
3. **Record prescription:** from the customer page → "new prescription". Source toggle at top (default: `in_shop` if the current user has `prescriptions.examine`, else `external`). Grid OD/OS rows with SPH/CYL/AXIS/ADD/Prism/VA, PD, height; Contact tab adds BC/DIA/brand lines. The last prescription's values show beside each field with the delta. Save or Save & print. Keyboard: Tab order row-wise, +/− and arrow keys step by 0.25.
4. **Correct:** on a prescription → "correct" opens the form pre-filled; saving creates a new one with `corrects_id`.
5. **Compare:** on history, select any two → side-by-side table with per-value deltas highlighted (accent for change, warning for |ΔSPH| ≥ 1.00).
6. **Print card:** A5 page: shop name + branch + date, customer name/code/age, examiner or doctor, OD/OS table, PD, purpose, recall date, notes; QR of the customer code (local generation, no network). Prints in Arabic or English per the UI language.

## 10. API (tenant, all under `auth:sanctum` + Phase 0 middleware; responses use the shared error envelope)
- `GET /api/customers?search=&family=&archived=&page=&per_page=&sort=` (sort: name, code, created_at, last_exam).
- `POST /api/customers` · `GET /api/customers/{id}` (incl. family members, latest prescription summary) · `PATCH /api/customers/{id}` · `POST /api/customers/{id}/archive` · `POST /api/customers/{id}/restore`.
- `GET /api/customers/lookup?mobile=` — duplicate guard (returns matches, minimal fields).
- `POST /api/customers/{id}/family-members` (create new member, or attach existing customer by id) · `PATCH /api/families/{id}` (name, holder) · `DELETE /api/families/{id}/members/{customerId}` (detach; family dissolves under 2 members).
- `GET /api/customers/{id}/prescriptions?page=` · `POST /api/customers/{id}/prescriptions` · `GET /api/prescriptions/{id}` · `GET /api/prescriptions/compare?a=&b=` (same customer only).
- `POST /api/prescription-attachments` (multipart) → temp id · `GET /api/prescription-attachments/{id}/url` → signed URL · `GET /files/attachments/{id}?signature=…` (signed route, streams file).
- `GET /api/examiners` — active users with `prescriptions.examine` (for the picker).
- CSV export of the customers list (same as other lists).
Audit events: `customer.created/updated/archived/restored`, `family.member_added/member_removed/holder_changed`, `prescription.created`, `prescription.corrected`, `attachment.uploaded`. Mobile numbers masked in audit text as in Phase 0.

## 11. Frontend
- Sidebar: **العملاء** (Customers) with the users-icon family; Ctrl+K gains customer search and "new customer", "new prescription for…".
- **Customers list:** DataTable (name+code, mobile, family, last exam date, next exam due, created branch); filters: due for exam (overdue/this month), has family, archived; phone cards.
- **Customer page:** header (name, code, age, mobile with copy + WhatsApp link wa.me only if opted in, relationship badge, actions); tabs or sections: Overview (latest prescription card, next exam due, notes), Prescriptions (timeline, compare mode), Family (members, holder, add), Attachments, Activity (audit filtered to this customer for `audit.view`).
- **Prescription form:** side sheet on desktop is too narrow → full page route `/customers/:id/prescriptions/new` with sticky footer actions; unsaved-changes guard; numeric inputs with step controls, sign-aware formatting, "PL" display; mobile stacks OD then OS.
- **Print route** `/prescriptions/:id/print` — chrome-less A5.
- All per DESIGN.md (both table styles, themes, density, RTL/LTR, skeletons, empty states, placeholders).

## 12. Testing and quality gates
- Pest (MySQL): every validation row in §7.4 incl. step and AXIS/CYL coupling; immutability (update/delete throw); correction chain; numbering per branch; search normalisation (Arabic folding, mobile forms); duplicate lookup; family rules (holder must have mobile, dissolve <2, child without mobile requires holder mobile); permissions incl. examiner eligibility; attachment privacy (signed URL expiry, other tenant cannot read, orphan sweep, EXIF strip); audit events; list contract; N+1 bounds on list and customer page.
- Vitest/MSW: search grouping, form validation mirror, delta display, compare, print layout render, duplicate guard UI, keyboard stepping.
- Gates unchanged: `composer check`; `npm run typecheck && lint && test && build && format:check`.

## 13. Left to the builder (sensible calls, no owner input needed)
- HEIC uploads: accept and convert to JPEG server-side if Imagick supports it; otherwise reject HEIC with a clear message (phones can send JPEG).
- Exact visual layout of the prescription grid within DESIGN.md.
- QR library choice (small, offline).
- Whether compare opens in a sheet or its own route.

## 14. Recorded for later phases
- Excel/CSV customer import with duplicate merge.
- Merge two duplicate customers (with prescription move + audit).
- WhatsApp reminders from `next_exam_due_on` (Phase 5 / V2), using `whatsapp_opt_in`.
- Job orders referencing `prescription_lines` (Phase 3).
- Examiner performance reports (Phase 6) from `examiner_id`.

## 15. Builder-check rulings (lead's calls, 2026-12-28)
- **Family edge cases.** (a) Attaching a customer who is already in another family is refused (`already_in_family`) unless the request says `move: true`; the UI asks "انقله لهذه العائلة؟" and moving is audited. (b) Removing a member who has no mobile is refused (`member_needs_mobile`) until a mobile is added; removing a member that would leave a family of one dissolves it only if the remaining customer has a mobile, otherwise refused with the same code. (c) The holder cannot be removed or archived until another member with a mobile is made holder (`holder_change_required`). (d) Archiving a non-holder member leaves the family intact; archived members are shown greyed in the family list.
- **Attachments after save.** Attachments live outside the immutable prescription: they can be added later to a prescription or directly to the customer (ID, insurance card), with `prescriptions.create`, audited as `attachment.uploaded` / `attachment.removed` (removal = soft, keeps file 30 days). `customer_id` is required, `prescription_id` optional. Only uploads never linked to anything are swept after 24 h.
- **"Latest" prescription** = greatest `examined_on`, ties by `created_at`, excluding prescriptions that have been corrected. It drives `next_exam_due_on`, the last-exam column/sort, the delta baseline and the latest card. Entering an older outside prescription never moves the due date backwards from a newer one.
- **Recall default.** Phase 1 ships a fixed default of 12 months (per-prescription editable); a shop-settings screen is deferred to a later phase.
- **Examiner picker.** Active users with `prescriptions.examine` who are allowed in the current branch (or hold `branches.all`). The recorder may differ from the examiner (a cashier may record an optometrist's exam); both are stored.
- **Audit branch.** Customer, family, prescription and attachment events are stamped with the actor's current branch (same rule as Phase 0 user events), so branch-bounded managers see them. The customer page Activity tab = those events whose subject is this customer or its prescriptions/attachments/family, filtered by the viewer's normal audit visibility.

## 16. Owner answers (2026-12-28)
- **Numbers include the year and restart each January** (owner: "استخدم الرقم اللي فيه السنة"). Customer code `C-2027-000123` — one shop-wide sequence per year (the allocator gains a shop-level scope: `branch_id` null, keyed by type+year). Prescription number `RX-<BRANCHCODE>-2027-000045` — per branch per year, as the existing `AllocateDocumentNumber`. Year = Cairo calendar year at creation. Codes are unique forever because the year is part of them. These supersede the formats in §7.2 and §7.3.
- **Any phone number is accepted** (owner: "كله"). Egyptian mobiles (010/011/012/015, any input form) are validated and normalised to `+20…` as in Phase 0 and flagged `mobile_verified = true`. Anything else (foreign with `+` country code, landlines) is stored trimmed with digits/`+` only, 6–20 chars, `mobile_verified = false`, shown with an "غير متحقق منه" badge. Search and the duplicate guard match both kinds (normalised digits, last 4+ digits). WhatsApp features later only use verified numbers. The family "must have a phone" rule counts any accepted number.
