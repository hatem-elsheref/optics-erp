# SDD ledger — plan: docs/superpowers/plans/2026-12-28-phase-1-customers-prescriptions.md
Spec: docs/superpowers/specs/2026-12-28-phase-1-customers-prescriptions-design.md (§15, §16 override)
Branch: phase-1-customers (from ui-settings @ 8d5286c)

## Pre-flight scan
| Tasks | Shared file/interface | Finding |
|---|---|---|
| 1↔2,3,5 | AllocateDocumentNumber shopWide, DocumentNumber, Phone, ArabicSearch | consistent signatures |
| 2↔3,4 | Customer model columns mobile_verified, mobile_search, name_search | Task 2 creates, 3/4 consume — ok |
| 2↔5 | Customer::prescriptions() added in Task 5 | ok (noted in Task 2) |
| 3↔5 | CustomerResource.latest_prescription null until Task 5 | ok |
| 5↔6 | RecordPrescription links attachment_ids (Task 6 LinkAttachments) | Ruling: Task 5 accepts and validates nothing for attachment_ids; Task 6 adds the field and linking — avoids forward dependency — cost: small edit in Task 6 |
| 3,4,5,6↔7,8,9 | API shapes | consumed as defined |
| 8 | audit subject filter may need backend change | allowed inside Task 8 (plan says so) |
| 1 | migration "skip if sentinel works" | self-consistent |
| 5 | number year from creation (nowCairo) | consistent with §16 |
| 6 | orphan rule: pending flag | consistent with §15 (customer docs not orphans) |
| 7,8,9 | each self-consistent | ok |
Ruling: customers routes need `branch` middleware for writes (X-Branch-Id required) while reads stay tenant-wide — spec §6/§15 audit stamping — cost: frontend must send branchId on customer writes.
Task 1: dispatched (base 8d5286c)
Task 1: implementer DONE_WITH_CONCERNS b1a73e1
Ruling: Arabic-Indic (٠-٩) and Extended (۰-۹) digits must be accepted by Phone::parse and searchDigits — Egyptian counters type them — fix in Task 1 loop — cost: none.
Ruling: frontend fold vs backend normaliser mismatch — frontend only filters local lists; server search is authoritative — note for Task 7 (Combobox server search) — cost: minor UX difference.
Ruling: commit trailer naming the subagent's model is acceptable; no history rewrite — cost: cosmetic.
Task 1: review — Important: Arabic-Indic digits (confirmed real, see ruling above)
Task 1: minor (deferred → carry to Task 3): searchDigits returns '' for no-digit input — search caller must skip digit matching
Task 1: minor (deferred → carry to Task 3): foreign number with leading 00 vs +; strip leading 00 when building/storing search digits
Task 1: fix round 1/5 (1 addressed, 0 open; commits b1a73e1..4d5f40e)
Task 1: complete (commits 8d5286c..4d5f40e, review clean)
Task 2: dispatched (base 4d5f40e)
Task 2: implementer DONE_WITH_CONCERNS 2e2de65
Ruling: permission labels (permissionGroups.customers, permissions.customers.*, permissions.prescriptions.*) in ar/en → carry to Task 7 — cost: raw keys on roles screen until then.
Ruling: mobile_alt normalised via Phone::parse and searchable (add mobile_alt_search column) → carry to Task 3 — cost: one small migration in Task 3.
Ruling: existing shops' roles not migrated; owner has * so demo works; new defaults apply to new shops — cost: shop owners grant manually.
Task 2: minor (deferred → carry to Task 3): saving hook stores unparseable phone as-is; blank should become null; all write paths validate with Phone::parse
Task 2: minor (deferred): 'Africa/Cairo' literal repeated — shared constant later
Task 2: complete (commits 4d5f40e..2e2de65, review clean)
Task 3: dispatched (base 2e2de65)
Task 3: implementer DONE_WITH_CONCERNS ca43d90
Ruling: sort=last_exam + last_exam_on filled in Task 5 (carry) — cost: none.
Ruling: due=this_month = due from today to end of the Cairo month (not overlapping overdue) — fix in Task 3 loop.
Ruling: lookup rows include archived_at so the guard can show "archived" — fix in Task 3 loop.
Ruling: Phone::parse stores a leading 00 foreign number as +… (0044… → +44…) — fix in Task 3 loop.
Ruling: contact_required counts only mobile (matches contactPhone); audit keeps notes/birth date, phones masked — accepted.
Task 3: review — Important: CreateCustomer builds model outside retried transaction (silent loss on retry)
Ruling: digit gate counts normalised searchDigits length (>=4), not typed digits — Review Focus 1 — into fix round.
Task 3: minor (deferred): mask shows most of short numbers; archived members count as "others" for holder archive (untested); CSV family column "Yes" for unnamed family; vacuous expect in export test; Like::prefix helper.
Task 3: note: no backfill for mobile_alt_search/00 — no customer rows exist yet in any tenant (feature new) — accepted.
Task 3: owner committed c0b546a 'fix reports' (working tree incl. fix-round code + .impeccable files); fix round diff reviewed as ca43d90..8fcbd81 limited to backend/ — no history rewrite
Task 3: fix round 1/5 (5 addressed, 0 open; commits ca43d90..8fcbd81)
Ruling (refines Task 3 ruling 5, carry to Task 4): last-4-digit searches starting with 0 (e.g. "0123") must still match — digit gate: run digit matching when the typed input has >=4 digits; search with searchDigits(q) when it is >=4 long, otherwise with the raw typed digits (leading 00 stripped). "+2010" (explicit country prefix, normalised <4) still skips. — Review Focus 1 — cost: small change in SearchCustomers.
Task 3: complete (commits 2e2de65..8fcbd81, review clean)
Task 4: dispatched (base 8fcbd81)
Task 4: implementer DONE_WITH_CONCERNS 2048bca
Ruling: new codes already_member, not_member, holder_archived → labels in Task 8 (family UI) — cost: none.
Ruling: renaming a family is audited as family.renamed (spec goal: full audit trail) — into Task 4 fix round.
Ruling: adding a member to an archived customer (or attaching an archived customer) refused with customer_archived — into Task 4 fix round.
Ruling: holder-change relationship mirroring and archived-members-count-as-members accepted.
Ruling: lock order — make Remove lock customers before the family row like the other writes (consistent ordering) — into fix round.
Task 4: review — Important: lock order must be customers (id order) before families in UpdateFamily::changeHolder, Add move path via LeaveFamily, and Remove
Task 4: minor (folded into fix since locks reworked): AddFamilyMember anchor/member locked in id order; test move leaving phoneless single member → member_needs_mobile on customer_id
Task 4: minor (deferred): UpdateFamily audit label uses new holder name
Task 4: fix round 1/5 (4 addressed, 1 new Critical — lockCustomers infinite loop under REPEATABLE READ; commits 2048bca..c745999)
Task 4: minor (deferred → final review): OR + orderBy('id') lock queries may scan PK and over-lock; prefer whereIn on resolved id lists
Task 4: fix round 2/5 (1 Critical addressed per implementer; commit b9653f0) — re-review dispatched
Task 4: fix round 2/5 (1 addressed, 0 open; commits c745999..b9653f0)
Task 4: minor (deferred → final review): locking count on family_id takes gap locks outside id order (absorbed by deadlock retry); no UpdateFamily stale-path test
Task 4: complete (commits 8fcbd81..b9653f0, review clean)
Task 5: dispatched (base b9653f0)
Task 5: STOPPED by owner ('stop in task 4') before any commit; tree clean at b9653f0. Resume = re-dispatch Task 5 from base b9653f0 with task-5-brief.md
Task 5: re-dispatched (base b9653f0) after owner 'كمل'
Task 5: implementer DONE_WITH_CONCERNS 0659ebf
Ruling: contact lines accept ADD (multifocal contacts are real; same range 0.50–4.00) — fix round — cost: one rule.
Ruling: PD per spec §7.4 — both monocular, or binocular, or none; one monocular alone → pd_incomplete — fix round.
Ruling: a line kind needs its purpose (contact line without contact purpose → line_kind_mismatch) — fix round.
Ruling: recording a new prescription for an archived customer → 422 customer_archived; correcting an existing one stays allowed (fixing the record) — fix round.
Ruling: prohibited_if per source, BC/DIA 2 decimals, correction audits only prescription.corrected, recall_months NOT NULL default 12, prescriptions exempt from BelongsToBranch — accepted.
Task 5: review — Important: correction re-checks examiner eligibility (blocks correcting old exams / forces misattribution) → keep original examiner without re-check
Task 5: minors folded into fix round: pd error once (via pd_incomplete rework); examined_on after_or_equal issued_on; drop redundant actingAs; exact 404/405 assertion
Task 5: minor (deferred → final review): last_exam_on correlated subquery per row (denormalise later); AuditEvent not on Immutable trait
Task 5: ⚠ concurrency of numbering not exercised against real parallel requests — controller to run a manual two-request check after fix round
Task 5: fix round 1/5 — implementer DONE e756258; re-review dispatched; note: Task 6 GET /prescriptions/{id} will turn the no-route test 404→405
Task 5: fix round 1/5 (6 addressed, 0 open; commits 0659ebf..e756258)
Task 5: controller concurrency check — 5 parallel processes × 60 AllocateDocumentNumber calls on demo tenant (MySQL): 300 numbers 1..300, 0 duplicates, 0 gaps; probe row deleted
Task 5: minor (deferred): pd on a contact line counts toward pdEyes → extra pd error (noise only)
Task 5: complete (commits b9653f0..e756258, review clean)
Task 6: dispatched (base e756258)
Task 6: implementer DONE_WITH_CONCERNS c3ba133
Ruling: add GET /api/prescriptions/{id} (spec §10; print card in Task 9 needs it) with its lines + attachments; update the no-route test to the exact new status — fix round.
Ruling: local disk `serve => true` turned off (not tenant-aware; nothing uses it) — fix round — security.
Ruling: archived customer refuses every upload (restore first); corrections don't carry the original's attachments (Task 9 timeline shows the chain); sweeper deletes row+file without audit; HEIC untested on this machine — accepted.
Ruling: new codes too_many_attachments, attachment_unavailable, file_unreadable, heic_unsupported, dimensions, different_customers → labels in Tasks 8/9.
Note for deploy: upload_max_filesize/post_max_size >= 8M; schedule:run for hourly sweeper.
Task 6: review Approved (0 Critical/Important); controller fix round for rulings + cheap security minors (no-store, setFormat before readImageBlob, CSP sandbox on files, strip \p{Cf} in names, throttle attachments.store)
Task 6: fix round 1/5 — implementer DONE 50ce632; re-review dispatched
Task 6: fix round 1/5 (all addressed, 0 open; commits c3ba133..50ce632)
Task 6: ⚠ HEIC decode with setFormat untested (no fixture possible here) — manual HEIC upload check before release (noted for owner)
Task 6: complete (commits e756258..50ce632, review clean)
Task 7: dispatched (base 50ce632)
Task 7: implementer DONE_WITH_CONCERNS bc7dcc2
Ruling: after "add as family member" open the NEW member's page (the person about to be examined) — backend family-members response adds the new member's id (e.g. `member_id` at top level of the response), frontend navigates there — fix round — cost: small backend+frontend change.
Ruling: phone checks server-only; extras (g+C, bottom bar, archive/restore in row menu, placeholder detail page, edit-ready form); one translation file per language — accepted.
Note: dev server runs on :5173 (launch.json), not :5174; controller does the browser look.
Task 7: controller browser check on :5173 — list, empty state, create sheet, save → C-2026-000001 (+20 normalised), duplicate guard matches '010 0123 4567' with family-add option; nit: mobile placeholder lacks 'مثال:' prefix used elsewhere
Task 7: review — Important: busy Save uses disabled (must be aria-disabled+guard). Cannot-verify resolved: contact_required/phone_invalid are on mobile; export route exists; age 0 accepted by backend (infant) — ok; browser check done by controller.
Task 7: minors folded into fix: palette stale results (keepPreviousData+disabled); clear joining family when mobile changes; unused keys; useCustomer enabled guard; mobile placeholder 'مثال:' prefix
Task 7: fix round 1/5 — implementer DONE cab2935; re-review dispatched
Task 7: fix round 1/5 (all addressed, 0 open; commits bc7dcc2..cab2935)
Task 7: complete (commits 50ce632..cab2935, review clean)
Task 8: dispatched (base cab2935)
Task 8: implementer DONE_WITH_CONCERNS fb932ed
Ruling: attachment removal = confirm dialog naming the file, then DELETE immediately; no delayed client-side "undo" (closing the tab inside 6 s silently kept the file) — fix round.
Ruling: audit screen must label every new event (customer.*, family.* incl. renamed/holder_changed, prescription.*, attachment.*) in events.ts + ar/en, and list them in its event filter — raw keys were a past bug — fix round.
Ruling: family rename in the family panel (backend PATCH family name exists) — fix round — cost: small.
Ruling: family.holder_changed/renamed absent from per-customer activity (no customer_id) — accepted; audit JSON customer_id unindexed — deferred to final review.
Ruling: new-prescription link 404 until Task 9; PrescriptionsSlot placeholder — accepted (Task 9).
Task 8: controller browser check (:5173, English UI chosen by owner) — header (name, code, phone copy, Archive/Edit/New prescription), tabs Overview/Family/Prescriptions/Documents/Activity, empty states render
Task 8: review Approved (0 Critical/Important). Fix round = 3 rulings + minors 1-4,6 (multi-upload toast per file, img onError fallback, family phone verified flag from payload, errors.file/uploaded, hide make-holder for members without mobile). Minor 5 (holder activity misses member_added) deferred with holder_changed gap.
Task 8: cannot-verify resolved in browser — ConfirmDialog (archive) opens with focus on Cancel; cancelled without archiving
Task 8: fix round 1/5 — implementer DONE 0815d8c; re-review dispatched
Task 8: fix round 1/5 (all addressed, 0 open; commits fb932ed..0815d8c)
Task 8: complete (commits cab2935..0815d8c, review clean)
Task 9: dispatched (base 0815d8c)
Task 9: implementer DONE_WITH_CONCERNS bde4533
Ruling: on a refused save, the glasses/contact tab holding the first field error is selected and each tab shows an error mark — fix round.
Ruling: the optical grid (OD/OS × SPH CYL AXIS …) is dir="ltr" in both languages, like paper prescriptions and every optical lab; labels/headings stay translated — fix round — cost if owner disagrees: one attribute.
Ruling: LatestPrescription.purpose typed as array (matches backend) — fix round.
Ruling: uqr (MIT, local QR) accepted; pending photo removal relies on the 24 h sweep — accepted.
Note: demo shop now has demo customer "سارة عبد الله" with 2 prescriptions (screenshot script) and "سارة حسن" (controller check).
Task 9: controller screenshot check — CRITICAL: print card renders negative values with the minus at the end ("2.75−" for −2.75) because the optical table is not dir="ltr" — a clinical misread risk; print table columns also misaligned (VA/ADD/PD headers vs values). Form grid shows minus correctly. Into fix round with the ltr-grid ruling (form + print + timeline + compare + overview).
Task 9: review — Important: fixed-decimal only on blur (Enter submits raw; Arabic digits/U+2212/"pl" refused). Minors folded: arrow on off-step value keeps it; CompareView toUnits; ApiError clone message; rerender comment; test examiner outside list; empty timeline action. Deferred: PD baseline for new prescription (backend summary lacks pd_binocular); cross-page #rx anchors.
Ruling: corrections start with no photos (originals stay on the original, timeline shows chain) — accepted (same as Task 6 ruling).
Task 9: fix round 1/5 — implementer DONE 7b0e1ad; controller viewed new print card: signs lead (−2.75), columns aligned, table LTR; form grid LTR with SPH first. Re-review dispatched.
Task 9: fix round 1/5 (all addressed, 0 open; commits bde4533..7b0e1ad)
Task 9: minor (→ final fix wave): empty-value dash "—" looks like U+2212 minus on the print card (clinical misread risk) — use a clearly different empty mark; lone sign then ↓ does nothing; Arabic words aligned LTR inside grid
Task 9: complete (commits 0815d8c..7b0e1ad, review clean)
All 9 tasks complete — final whole-branch review next
Final review: With fixes — 0 Critical, 2 Important (contact-lens ADD unrecordable with contact-only purpose + UI has no contact ADD + correction drops it; printed card of a corrected prescription carries no mark), 8 Minor.
Ruling: final fix wave = Important 1, 2 + Minor 1 (blank empty cells, not a dash), 2 (age at exam on card), 4 (customer.exported audit event), 6 (renumber duplicate migration prefix + fix the demo tenant's migrations row), 7 (code search matches suffix/number), plus pd_binocular in PrescriptionResource::summary. Left: Minor 3 (mask), 5 (audit JSON index), 8 (cross-page anchors) — reasons in final review.
Final fix wave: dispatched (base 7b0e1ad)
Final fix wave: DONE_WITH_CONCERNS fa52c0a (backend 821, frontend 556); demo shop gained correction RX-CCC-2026-000003 of 000001; scoped re-review dispatched
Final fix wave re-review: all addressed, 0 Critical/Important; 2 minors left (rank clause unescaped LIKE on non-code search; export mask also masks code searches)
