# Optics ERP — backend

Laravel 13 API, database per tenant (blueprint `tenant-saas`, stancl/tenancy). React app lives in `../frontend`.
Spec: `../docs/superpowers/specs/2026-12-27-phase-0-foundation-design.md`.

## Layout
- Modules: `app/Modules/<Module>/{Actions,Queries,Requests,Policies,Data,Models,Resources,Controllers,Enums,routes,Provider.php}`
- Shared code: `app/Shared`. Tenant migrations: `database/migrations/tenant`.

## Rules
- Ids are ULID `char(26)` (`HasUlids`); timestamps immutable; money is `DECIMAL(14,2)` (unit and average cost `DECIMAL(14,4)`), fixed-decimal strings in
  JSON, `bcmath`/`BigDecimal` for arithmetic, never floats.
- Controllers do HTTP only. FormRequest `authorize()` calls the Policy and holds validation.
- One Action (write) or Query (read) per endpoint. Write Actions take a readonly DTO from `Data/`, never `array $input`.
- Audited writes run `RecordAudit` inside the same `DB::transaction`.
- Audit branches: `branch_id` is where it happened (the subject's branch, else the active one). `user.*` events also pass
  `branchIds` = the target's assigned branches (before and after, for an update); `auth.*` events the person's own.
  Without `branches.all` a reader sees a row through either; rows with neither are for `branches.all` only.
- Responses: `{data, meta}`. Lists are paged by number: the request spreads `PageList::rules()` (`page` ≥1; `per_page`
  10, 15 default, 25, 50, 100), the Query calls `paginate()`, the controller answers with `PageList::response()`:
  `meta {current_page, per_page, total, last_page, from, to}`. `total` counts under the list's filters and reach; a page
  past the last is empty with `from`/`to` null. Order ends with `id`.
- Morph types are short keys (`user`, `role`, `branch`, `brand`, `product`, `variant`, `stock_adjustment`, `supplier`,
  `supplier_ledger`, `goods_receipt`, `supplier_payment`, `supplier_return`, `stock_transfer`, `cash_shift`,
  `cash_movement`), enforced in `AppServiceProvider`: add a model there before auditing it.
- A bare date filter (`Y-m-d`) means that day in `Africa/Cairo`; timestamps carry `Z` or an offset. Stored in UTC.
- Errors: `{message, errors: {field: [{code, params}]}}`. Codes: `tenant_suspended` (402), `branch_required` (422),
  `branch_unknown` (422), `branch_forbidden` (403), `account_inactive`, `limit_branches`, `limit_users`, `code_locked`,
  `role_system`, `role_in_use`, `beyond_own`, `branches_required`, `last_owner`, `self_deactivate`, `self_password`,
  `phone_invalid`, `password_like_login`, `different`, `password_change_required` (403), `not_pending`,
  `login_required`, `username_phone_like`, `contact_required`, `holder_change_required`, `holder_needs_phone`,
  `member_needs_mobile`, `already_in_family` (`params.family_id`), `already_member`, `not_member`, `holder_archived`,
  `customer_archived`, `try_again` (409: the rows changed while being read; send again),
  `examiner_not_eligible`, `lines_required`, `contact_line_required`, `spectacle_line_required`, `add_not_allowed`,
  `pd_conflict`, `pd_incomplete`, `line_kind_mismatch`, `not_zero`, `already_corrected`, `too_many_attachments`
  (`params.max`), `attachment_unavailable`, `file_unreadable`, `heic_unsupported`, `dimensions` (`params.max_pixels`),
  `different_customers`,
  `invalid_credentials`,
  `too_many_attempts` (429), `unauthenticated` (401),
  `branch_not_shop` (422, field `branch`), `forbidden` (403), `not_found` (404), `method_not_allowed` (405), `csrf_mismatch` (419), `too_many_requests` (429),
  `stock_insufficient` (`params.available`), `variant_archived`, `cost_required`, `date_in_future`, `invalid` (no rule name to give),
  `opening_already_set` (field `amount`), `not_draft` and `already_void` (field `receipt`; a payment's void: `payment`;
  a return linked to a void receipt: `goods_receipt_id`), `supplier_archived` (field `supplier_id`),
  `receipt_has_returns` (field `receipt`), `return_exceeds_receipt` (`params.available`, `lines.<i>.quantity`),
  `allocation_exceeds` (`params.left`: `allocations.<i>.amount` over a receipt's left, `allocations` over the payment),
  `cheque_fields_required` (`cheque_no` / `cheque_due_on`), `return_before_receipt` (`params.date` = the receipt's
  date; a linked return dated before it, field `returned_on`), `same_branch` and `branch_inactive` (field
  `to_branch_id`), `not_in_transit` (field `transfer`), `cost_exceeds_stock_value` (`params.max`, `lines.<i>.unit_cost`:
  an unlinked return's typed cost would take out more than the level is worth), `brand_kind_mismatch` (field `brand_id`:
  the brand is not for the product's kind).
  Cash drawer: `shift_not_open` (field `shift`: the branch has no open shift), `shift_already_open` (field `shift`),
  `shift_closed` (field `shift`), `shift_not_holder` (403, field `shift`), `drawer_insufficient` (field `amount`,
  `params.available` = the cash expected in the drawer).
  A failed Laravel rule is its name (`required`, `unique`, `exists`, …).
- Sign-in is a Sanctum SPA session stored in the tenant database. Routes for signed-in people use the `staff` middleware.
- Remember me: `POST /api/auth/login` takes `remember` (boolean, default false); lifetime `AUTH_REMEMBER_DAYS` (30). The
  cookie is host-only, so one shop's never reaches another (leave `SESSION_DOMAIN` null). One `remember_token` per person:
  signing out, and anything that calls `RevokeUserSessions` (password change or reset, deactivation), ends it on every
  device; after an own password change the device that made it gets a new cookie. A new way of ending sessions goes
  through that Action.
- Passwords: one policy for every password chosen for a person (`PasswordRules`): at least 8 (`min`), never their
  phone in any form or their username, case ignored (`password_like_login`). An own change also refuses the current one
  (`different`). Used by `PUT /api/auth/password`, `PUT /api/users/{user}/password` and `POST /api/users`.
- Forgot password (no email or SMS yet): `POST /api/auth/password-requests {login}` (guest, SPA session + CSRF like
  login; `throttle:password-requests` = 5 per login and 20 per address per 15 min, per shop, 429 `too_many_requests`).
  Always 202 `{data: null}`, in at least 300 ms (`Timebox`), whether the login is unknown, switched off or active. For an
  active person it adds or refreshes their one pending `password_reset_requests` row (unique generated
  `pending_user_id`) and audits `auth.password_reset_requested` (no actor). Managers see them at
  `GET /api/password-requests` (`users.manage`; only those the viewer could resolve: the staff list's reach and
  GuardDelegation, so none of anyone holding more, an owner's only for an owner; never one's own, active people only; paged, newest first) and as attention `password_reset_requests {count}`; `UserResource` carries
  `pending_password_request {created_at}|null`. A manager's reset, `platform:reset-password` and the person's own
  change mark it `resolved` in their transaction; `POST /api/password-requests/{id}/dismiss` marks it `cancelled` (same permission, 404 out of
  sight, `beyond_own` past GuardDelegation, `not_pending` if closed), audited `user.password_request_dismissed`.
- Forced change: `users.must_change_password`, set when a manager creates the person (`SaveUser`), by a manager's reset
  and `platform:reset-password` (not for `platform:onboard`'s owner), cleared by an own change; in `MeResource` and `UserResource`. While set, `EnsurePasswordIsChosen` (in `staff`) answers every route but
  `auth.me`, `auth.logout`, `auth.password` with 403 `errors.auth[0].code = password_change_required`.
- A branch is a `shop` or a `warehouse` (`branches.kind`, default `shop`): `POST|PUT /api/branches` take `kind` (left
  out: a shop, or unchanged); it is in `BranchResource`, `/auth/me`'s branches and the `branch.created|updated` audit
  data. A warehouse holds stock but records nothing about a patient: `App\Shared\Branches\RequireShop` refuses
  prescription record and correct, and a prescription's photo upload (`pending` or `prescription_id`), with
  `branch_not_shop`. Customer and family writes and customer documents are not guarded. Phase 4 sales call it too.
- Active branch header: `X-Branch-Id`. Branch-scoped routes use `->middleware(['staff', 'branch'])`; tenant-wide ones omit `branch`.
- Permissions: `branches.manage`, `branches.all`, `users.manage`, `roles.manage`, `settings.manage`, `audit.view`,
  `reports.all_branches`,
  `customers.view`, `customers.manage`, `prescriptions.create`, `prescriptions.examine`,
  `products.view`, `products.manage`, `stock.adjust`, `costs.view`, `stock.transfer` (group `inventory`),
  `suppliers.view`, `suppliers.manage`, `purchases.manage`, `supplier_payments.create` (group `suppliers`),
  `sales.create`, `sales.discount`, `sales.discount_unlimited`, `sales.price_override`, `sales.return`,
  `sales.defer_balance` (group `sales`), `cash.operate`, `cash.view_all` (group `cash`); `*` = all.
- Starter roles: `owner` (system, `*`), `optometrist`, `cashier`, `storekeeper`, `lab_technician`.
  New shops: storekeeper has all of `inventory` and of `suppliers` except `supplier_payments.create`; optometrist, cashier
  and lab technician `products.view`; cashier also `sales.create`, `sales.discount`, `cash.operate`. Existing shops' roles
  are not changed (an owner grants the new permissions).
  Seeded with Arabic names; `Role::nameIn($locale)` gives `lang/<locale>/roles.php` `defaults.<slug>` while the stored
  name is still the seeded one (the users CSV uses it). Audit data written since carries `role_slug` beside a role's
  name (`role.*` events at the top; `user.*` snapshots beside `role`), so the SPA can name it the same way.
- Phones stored as E.164 (`+20…`).

## List filters and CSV export
- `?sort=` is a column, `-column` for descending (ties by id); `?status=active|inactive`; `?q=` is a contains search.
  A value not allowed is 422 `in`. Changing a filter or sort goes back to `page` 1.
- `GET /api/users`: `q` (name, username, phone as `010…` or `+20…`; `search` is its old name), `role_id`, `branch_id`
  (assigned), `status`, `sort` = `name` (default)|`created_at`|`last_login_at` (never signed in sorts as oldest).
- `GET /api/branches`: `q` (name, code), `status`, `sort` = `code` (default)|`name`|`created_at`. `GET /api/roles`: `q` (name).
- `GET /api/customers` (`customers.view`, tenant-wide): `q` (≥2 characters: code prefix, `name_search` contains the
  `ArabicSearch` form, and with ≥4 typed digits those digits in `mobile_search`/`mobile_alt_search` — the
  `Phone::searchDigits` form when ≥4 long, else as typed less a leading `00` (so `0123` finds a number ending 0123;
  after a typed `+` nothing: `+2010`) — bringing the rest of a matching family; exact code/phone first), `due` = `overdue` (before
  today) | `this_month` (today to month end; Cairo), `has_family`, `archived` (1/0, true/false; default only active),
  `sort` = `-created_at` (default)|`name`|`code`|`last_exam`. `GET /api/customers/lookup?phone=` (exact number, own or
  alternative, archived too with `archived_at`, ≤10). Customer writes need `X-Branch-Id`; phones go through
  `Phone::parse` in the request (`phone_invalid`) and the model hook (blank = null; a leading `00` is stored as `+`).
- Families (`customers.manage`, `X-Branch-Id`): `POST /api/customers/{customer}/family-members` = existing
  `{customer_id, relationship, move?}` or new `{name, relationship, …customer fields}` (relationship not `holder`) → 201
  the customer, `meta.member_id` = the member added; a customer with no family becomes holder of a new one (`holder_needs_phone`); another family's member
  only with `move` (`already_in_family`); archived customers neither get nor become members (`customer_archived`). `PATCH /api/families/{family}` `{name?, holder_id?}` → the family (holder: an
  active member with a phone; the old holder takes the mirrored relationship). `DELETE /api/families/{family}/members/
  {customer}` → the family, or `null` when it dissolved (404 outside it; `holder_change_required`, `member_needs_mobile`).
  A family exists only with ≥2 members: the last one left (with a phone) is set free and the row deleted. Every write
  locks every customer row it touches (whole source family included) in id order first, then family rows in id order,
  in one retried transaction (`LeaveFamily` takes pre-locked members). Rows to lock are read before the transaction
  and checked against the locked ones; on a mismatch (`StaleFamilyRead`) a new transaction, at most 3, then 409
  `try_again` — never re-read inside one (REPEATABLE READ keeps the first snapshot). Audit `family.member_added|member_moved|
  member_removed|holder_changed|renamed` (`renamed {before, after}`; subject the family).
- Prescriptions (tenant-wide, `branch_id` = where recorded; `X-Branch-Id`; `prescriptions.create`): `POST /api/customers/
  {customer}/prescriptions` and `POST /api/prescriptions/{prescription}/correct` (same body; a new row with `corrects_id`,
  at most once: `already_corrected`) → 201. Number `RX-<BRANCH>-<Cairo year of recording>-000001`. Rows and lines use
  `App\Shared\Database\Immutable` (update/delete throw `LogicException('immutable')`; no PUT/PATCH/DELETE routes: 405).
  Optical ranges/steps in `OpticalRules` (spec §7.4); values stored DECIMAL, returned as fixed-decimal strings. `in_shop`
  needs an `examiner_id` from `GET /api/examiners` (active, `prescriptions.examine`, in the branch or `branches.all`);
  `external` needs `doctor_name`; `examined_on` defaults to `issued_on`, else today (Cairo), never future nor before
  `issued_on`. A correction may keep the original's examiner even if no longer eligible. Both monocular PDs, or
  binocular, or none (`pd_incomplete`, `pd_conflict`); a line's kind needs its purpose (`line_kind_mismatch`). No new
  prescription for an archived customer (`customer_archived`, field `customer`); corrections allowed. Latest =
  `LatestPrescription` (max `examined_on`, then `created_at`, corrected ones out); `RefreshCustomerRecall` sets
  `next_exam_due_on` = latest + `recall_months` (default 12) under the customer row lock. Audit `prescription.created|
  corrected` (subject the prescription). Customer page: `latest_prescription {id, number, examined_on, source, purpose,
  lines}`; list/CSV `last_exam_on`.
- History and compare (`customers.view`, no branch): `GET /api/prescriptions/{prescription}` → `PrescriptionResource`
  (lines, branch, examiner, recorded_by, `customer {id, code, name}`, `corrects_id`, `corrected_by {id, number}`,
  standing `attachments[]` oldest first; also the 201 answer of record/correct). `GET /api/customers/{customer}/prescriptions` (paged, newest
  `examined_on`, then `created_at`, then id; corrected ones included) → `PrescriptionListResource` (lines, `corrects_id`,
  `corrected_by` id|null, `attachments_count` standing). `GET /api/prescriptions/compare?a=&b=` → `{a, b, deltas: {od|os:
  {spectacle|contact: {sph, cyl, axis, add}}}}`: b minus a as fixed-decimal strings, AXIS the short way round 180°
  (`"20"` from 170 to 10), null when either side lacks it; `exists`, `different`, `different_customers` (field `b`).
- The SPA's prescription form (`frontend/src/features/prescriptions`) sends optical values as fixed-decimal strings
  without a plus (`"-2.25"`, `"1.50"`, AXIS an integer), leaves out values not typed and the other source's fields,
  sends `pd_binocular` or per-eye `pd` (never both), and links photos uploaded with `pending=1` via `attachment_ids`.
  It maps `lines.<i>.<field>` errors back onto its grid by the order it sent the lines (spectacle OD, OS, contact OD, OS).
- Attachments (`prescription_attachments`): `POST /api/customers/{customer}/attachments` (multipart, `X-Branch-Id`,
  `prescriptions.create`, `throttle:attachments` 30/min per shop and person → 429): `file` ≤ 8 MB, JPEG/PNG/WebP/HEIC/PDF by content (`mimetypes`, `max`); `prescription_id` (one
  of this customer's, `exists`; ≤ 5 standing: `too_many_attachments`) or `pending: true` (from the prescription form;
  `prohibited_if_accepted`) or neither (a customer document); archived customer `customer_archived`. Images are
  read as the detected type (`setFormat`) and re-encoded by Imagick (upright, stripped: no EXIF/GPS; one frame; ≤ 50 MP `dimensions`; undecodable
  `file_unreadable`); HEIC → JPEG, or `heic_unsupported` if Imagick cannot read it; PDFs stored as sent. Stored on the
  tenant's private `local` disk as `attachments/<customer>/<ulid>.<ext>`; the path is never returned nor audited.
  Recording or correcting a prescription links `attachment_ids` (the customer's, pending, unlinked, standing:
  `attachment_unavailable`; ≤ 5) in its transaction. `GET /api/customers/{customer}/attachments` (`customers.view`,
  paged, newest first, `?prescription_id=`; no pending, no removed). `DELETE /api/attachments/{attachment}` → `{data:
  null}`, sets `removed_at` (a removed one is 404 everywhere). `GET /api/attachments/{attachment}/url` (`customers.view`)
  → `{url, expires_at}`: `files.attachment` signed for 5 minutes; `GET /files/attachments/{id}` (`tenant` + `signed`, no
  session; the signature covers host, id and expiry) streams it inline with its mime, `nosniff`,
  `Cache-Control: private, no-store`, `Content-Security-Policy: sandbox; default-src 'none'`. The shown name loses
  folders, control and Unicode format characters (U+202E). The `local` disk has `serve` off. Audit
  `attachment.uploaded|removed` (subject the attachment). `GET /api/audit-events?subject_type=customer&subject_id=` is a
  customer's history: their own events plus prescription/attachment/family events with that `data.customer_id`. `prescriptions:sweep-attachments` (hourly, every shop) deletes
  pending uploads never linked after 24 h and removed ones after 30 days (row by a re-checking delete, then the file).
- `GET /api/users/export`, `GET /api/audit/export`, `GET /api/customers/export`: the list's permission, filters and
  reach. `CsvDownload`: UTF-8 BOM, headers in the user's locale (`lang/*/export.php`), Cairo times, at most 10,000
  rows (cut off silently), text starting `= + - @` led by a tab (formula injection; keeps `+20…` as text; a plain negative decimal stays a number). Exporting
  writes **no** audit event.

## Catalog
- Module `Catalog`: `brands`, `products`, `product_variants`, shop-wide (no `branch_id`), archived, never deleted.
  `products.price` includes VAT (lens: per pair; contact lens: per box); a variant's `price`/`reorder_point` override
  it (`effectivePrice()`, `effectiveReorderPoint()`). `stock_mode=ordered` (spectacle lenses only): no variants, no stock.
- `(product_id, signature)` unique: `VariantSignature` (the kind's attributes, folded). `barcode` unique per shop;
  `Ean13::normalise` before storing or looking one up (drops spaces and hyphens, folds Arabic digits; anything else is
  null), `Ean13::fromSequence` for the shop's own (prefix `2`; `Support/NextBarcode`, SKUs `Support/NextSku`, both inside
  the writing transaction, a block at once: `AllocateDocumentNumber::reserve`).
  Optical Laravel rules: `OpticalRanges::rules($field)`.
- Numbers: `DocumentNumber::product` `P-2027-000001` (shop-wide per year), `variant` `V-0000001` (shop-wide, never
  resets: allocate on a fixed date), `adjustment` `ADJ-<BRANCH>-2027-000001`.
- Optical ranges, steps and places: `App\Shared\Optics\OpticalRanges` (prescriptions' `OpticalRules` uses it).
- API (`staff`; `X-Branch-Id` optional on reads — it is whose stock is shown — and required on writes):
  `GET /api/brands?q=&kind=` (all, by name, each with `kinds[]` in ProductKind order; with `kind` only those for it;
  `products.view`; one query: `Brand::withKinds()` reads them as a subquery, pinned in `BrandKindsTest`),
  `POST /api/brands {name, kinds[]}` (`products.manage`; the same name after Arabic folding is `unique`; `kinds`
  `required` ≥1, each a ProductKind, `distinct`), `PATCH /api/brands/{id} {kinds[]}` (`products.manage`, replaces them,
  ≥1; same kinds records nothing; an archived brand's kinds may change too: archiving hides it from pickers, its
  products keep it; 7 queries, pinned). A brand is for one or more product kinds (`brand_kinds`, PK `brand_id, kind`;
  written only by `CreateBrand`/`UpdateBrandKinds`). Saving a product with a new brand or a new kind refuses a brand not
  for that kind: `brand_kind_mismatch` on `brand_id` (`Support\RequireBrandForKind`, under a shared lock on the brand
  row, which `UpdateBrandKinds` holds for update); other changes leave the brand alone, so removing a kind from a brand
  never blocks editing a product that carries it. The migration gave each existing brand the kinds of the products
  using it, and an unused brand every kind. `GET /api/products` (`q, kind, brand_id, stock=in|low|out, archived, page,
  per_page`): `q` = barcode (digits only as typed; `Ean13::normalise`) or SKU exactly, product code prefix, folded
  name; ranked in that order, then newest. `POST /api/products`, `GET|PATCH /api/products/{id}`,
  `POST /api/products/{id}/archive|restore` (`products.manage`); show and writes answer with `variants[]`
  (`VariantResource`, label from `VariantLabel`).
- Variants (`products.manage`, `X-Branch-Id`): `POST /api/products/{id}/variants` = `{variants: [...]}` (frames: one of
  `color_name, color_code, eye_size` at least, plus `bridge, temple`; lenses: `sph, cyl, axis, add`, contact `bc, dia`;
  others `variant_label`; all: `barcode, price, reorder_point`) or, lenses only, `{grid: {sph_from, sph_to, cyl_from?,
  cyl_to?, axis?, add?, bc?, dia?}}` (`PowerGrid`: 0.25 steps, CYL 0 = none) → 201 `{data: created variants, meta:
  {created, skipped}}`. All or nothing; a list refuses an existing signature (`variant_duplicate`, field `variants.<i>`),
  a grid skips and counts it; over 1,000 new is `grid_too_large` (`params.max`); `barcode_taken` (`variants.<i>.barcode`), `invalid` for
  an unreadable one; missing barcodes are generated. Rows are bulk-inserted (no per-variant queries); a call that creates any writes one
  `variants.generated {count}`, no `variant.created`. `product_ordered_no_stock`, `product_archived` (field `product`).
  `PATCH /api/variants/{id}` `{price?, reorder_point?, barcode?, archived?, frame colour/size?, variant_label?
  (solution/accessory)}` (other attributes `prohibited`; `variant_duplicate` field `variant`, `barcode_taken` field `barcode`;
  on an archived product only a body of just `archived: true`, else `product_archived` field `product`). Both lock the product row first.
  `POST /api/variants/barcodes {product_id?}` → `meta.generated` (archived variants and products skipped).
- `GET /api/variants/lookup?barcode=` (`products.view`): exact after `Ean13::normalise`, archived too (`archived_at`);
  `VariantResource` plus `product {id, name, kind, archived_at, brand}`, `quantity_here` and `location_here` (the
  current branch's shelf, null without one; the same one read); else 404 `not_found`.
- `GET /api/variants?ids=a,b,c` (`products.view`, at most 200, no branch): `VariantResource` plus `product {id, name,
  kind, archived_at, brand}` (as the lookup, `VariantWithProductResource`), in the order asked, archived ones too, unknown ids
  skipped. For printing labels.
- Fields of another kind are `prohibited` (an empty one passes and is stored null); `stock_mode=ordered` off a spectacle lens is `in`. With variants, a change of
  `kind`, or to `ordered`, is `prohibited` (checked in `UpdateProduct` under the product row lock: whoever adds variants
  locks that row first). A `solution`/`accessory` gets one default variant (no label, no barcode) so it can be stocked.
- Stock on the list (`quantity_here`, `stock_status`, `stock`) reads the current branch's `stock_levels`; without a
  branch everything is `out`. `stock_status`: `out` when `quantity_here` is 0, else `low` when an active variant (of an
  active product) has some at or under its reorder point, else `in`; null for `ordered` products, which match no `stock`
  value. With `X-Branch-Id`, each of the product's `variants[]` (show and writes) also has `quantity_here`,
  `stock_status` (as `GET /api/stock` counts them) and `location_here` (its shelf there, or null); without it the keys
  are absent. Lookup and show stay at 5 queries (`ShelfLocationTest`).
- Audit: `brand.created {kinds}`, `brand.updated {before: {kinds}, after: {kinds}}`, `product.created|updated|archived|restored`, `variant.created|updated|archived`,
  `variants.generated {count}` (subject the product), `barcodes.generated {count}`.

## Stock
- Module `Stock`: `stock_levels` (per branch and variant: `quantity` ≥ 0 by CHECK, `avg_cost`, `reorder_point`;
  key `(branch_id, variant_id)`) and `stock_movements` (signed, `Immutable`, never audited: they are the record). Both
  `BelongsToBranch`. Only `Actions\MoveStock` writes `quantity`, `avg_cost` and movements; `Actions\UpdateStockLevel`
  writes only `location` and `reorder_point` (same upsert-then-lock, so it can make a level at 0).
  `MoveStock` saves all the levels of a call in one upsert and inserts its movements in bulk: no query per line.
- `PATCH /api/stock/levels/{variant}` (`stock.adjust`, `X-Branch-Id`) `{location? (≤ 40), reorder_point? (≥ 0)}` →
  `{variant_id, location, reorder_point}`: the current branch's shelf and its reorder-point override; a key left out
  stays, null (or "") clears, a variant never held there gets a level at quantity 0; an empty body writes nothing; Arabic
  digits in `location` are stored as 0 to 9; a variant that holds no stock is `product_ordered_no_stock` (`variant_id`). Audit
  `stock.level_updated {variant, before, after}` (subject the variant; only the fields that changed).
- Callers check `variant_id` (`exists`) before calling `MoveStock`: an unknown one there is a programming error (500).
- `MoveStock::handle(currentBranchId, list<Move>)` inside the document's transaction (`attempts: 3`), all of a
  document's moves in one call (rows are locked in variant id order). Inbound types (`MovementType::isInbound()`:
  `opening`, `receipt`, `adjustment_in`, `transfer_in`, `transfer_cancel`, `sale_return`) are weighed into the average (4 places, half up) by their `unitCost` (≤ 10 digits and
  4 places; `opening`, `receipt`, `transfer_in`, `transfer_cancel` and `sale_return` (the invoice line's `unit_cost`) need one (`MovementType::needsCost`), an `adjustment_in` without one comes in at the average); outbound
  (`supplier_return`, `adjustment_out`, `damaged`, `receipt_void`, `transfer_out`, `sale`) carry the average (`unitCost: null`), or their own
  cost, taken back out of it (kept at quantity 0, never below 0). Coming in without a cost where the branch holds 0 at
  average 0 is refused under the lock: `CostRequired` `cost_required` (field `unit_cost`).
- Refusals are `ApiError`s (`StockRefusal`) with `variantId` and `move` (the move's `line` when given — a document line
  made of several moves; `stock_insufficient`'s `available` is then what the line found — else its index);
  `->forField('lines.0.quantity')` renames
  the field: `StockInsufficient` `stock_insufficient` (`params.available`, field `quantity`), `VariantNotStockable`
  `product_ordered_no_stock` (every move) / `product_archived` / `variant_archived` (inbound only: leftover stock can
  still go out, a transfer's goods still arrive or come back, and a customer still returns what was sold —
  `MovementType::takesArchived`), field `variant_id`. Stock feature tests end with `expectStockConsistent()` (every level = the sum of its
  movements): never write a quantity past `MoveStock` there.

- Adjustments (`stock_adjustments` + `_lines`, `Immutable`, header `BelongsToBranch`): `POST /api/stock/adjustments`
  (`stock.adjust`, `X-Branch-Id`) `{reason, adjusted_on, note?, lines: [{variant_id, quantity, unit_cost?}]}` (≤ 1000
  lines) → 201. `opening`/`found`: positive, `unit_cost` `required`; `damaged`/`lost`: how many went, positive (stored
  negative); `count_correction`/`other`: signed, non-zero, a line coming in may omit the cost (branch average).
  `unit_cost` on a line going out is `prohibited`; without `costs.view` any `unit_cost` is, and so are `opening`/`found`
  (field `reason`). `adjusted_on` after today in Cairo: `date_in_future`. Refusals name the line
  (`lines.<i>.quantity|variant_id`). Number `ADJ-<BRANCH>-<year of adjusted_on>-000001`. Audit `stock.adjusted
  {number, reason, lines}`. `GET /api/stock/adjustments` (`products.view`, current branch, newest first, paged,
  `lines_count`); `GET /api/stock/adjustments/{id}` (any branch the person may work in, else 404).
- Transfers (`stock_transfers` + `stock_transfer_lines`, spec §17.3): no `branch_id` (two branches, no branch scope;
  every read names its side: `from_branch_id`, `to_branch_id`, `StockTransfer::touching`). Status `sent` → `received`
  | `cancelled`; only those steps change the header; lines `Immutable`, `unit_cost` = the source's average when sent.
  `GET /api/stock/transfer-destinations` (`stock.transfer`, `X-Branch-Id`) → every active branch of the shop but the
  current one `{id, code, name, kind}` by name (the sender need not work there; `TransferDestinations`, one read; 4 queries in all, pinned).
  `POST /api/stock/transfers` (`stock.transfer`, `X-Branch-Id` = source) `{to_branch_id, note?, lines[{variant_id,
  quantity 1–1,000,000}]}` (≤ 1000 lines, one per variant: `distinct`) → 201 `sent`: `transfer_out` per line at the
  average; `same_branch`, `branch_inactive`, `exists`, `stock_insufficient` on `lines.<i>.quantity`. Number
  `TR-<FROM>-<year of the sending day in Cairo>-000001`. `POST …/{id}/receive` (`X-Branch-Id` = destination, else 404):
  `transfer_in` per line at the carried cost, archived items too; no partial receipt (a shortage is an adjustment
  after). `POST …/{id}/cancel` (source only, else 404): `transfer_cancel` at the carried cost. Both lock the transfer row
  first and refuse anything but `sent` with `not_in_transit` (field `transfer`). Lock order: send = sequence → new
  transfer row → source products/levels; receive/cancel = transfer row → that branch's products/levels. Each call
  locks levels of one branch only (the current), so no two transfers can wait on each other across branches.
  Audit `stock.transfer_sent {number, to_branch_id, lines, quantity}`, `…_received {number, from_branch_id, …}`,
  `…_cancelled {number, to_branch_id, …}`, `branch_ids` = both branches. `GET /api/stock/transfers?direction=out|in
  &status=` (`products.view` or `stock.transfer`, current branch, both directions when left out, newest first, paged,
  `lines_count`, `quantity`); `GET /api/stock/transfers/{id}` (either branch the person may work in, else 404; `value`
  and line `unit_cost` only with `costs.view`). `GET /api/stock` rows carry `in_transit` (sent to this branch, not yet
  received: `Queries\StockInTransit`, one grouped read per page); a variant never held here is not listed until it
  arrives. Movements name the transfer as `source` (date = sending day in Cairo). Timings
  (`tests/Perf/TransfersPerfTest.php`, 30,000 transfers, 120,000 lines, 5 branches): list 23–36 ms (page 50 of 100: 83
  ms), in+sent 2 ms, show 4 ms, `/stock` with `in_transit` 49–54 ms (2026-12-29).
- Reads (`products.view`). Cost keys (`avg_cost`, `unit_cost`, `value`, `avg_cost_after`) are absent without
  `costs.view` (`Resources\CostFields`). `GET /api/stock` (`X-Branch-Id`; `q, kind, brand_id, status=in|low|out,
  sort=name|quantity` with `-`, paged): one row per variant with a level in the branch (it has moved there, or was given a shelf
  or reorder point, at quantity 0), archived ones only while some
  is left (`status=out` also lists never-moved active variants of active stocked products that have a reorder point); `reorder_point` = branch's, else variant's, else product's; `status` as the catalog's `stock` filter (`low`:
  some, at or under it; `in` filter includes low). `meta.counts {in, low, out}`:
  what each status lists under the same `q, kind, brand_id` (the asked `status` ignored). Each row has `location` and `branch_reorder_point` (the override
  alone, what the edit form starts from), and `q` also finds a shelf of this branch (contains; digits in any script).
  `q` is `Queries\StockSearch`: the catalog is matched first (SKU/barcode exactly, code prefix, `name_search` contains),
  then rows and counts filter by the product ids found (a subquery above 200 of them), never by matching per row.
  `BranchStock` reads the counts first
  and hands them to `paginate()` as the total. Reads that only list what has a level drive from `stock_levels`
  (`straightJoin`: MySQL would start from the catalog); `status=out` adds what never moved by subtraction, sorts ids
  alone, and by name only up to where the page ends (`endingByName`). `GET /api/variants/{id}/stock`: one row per branch the person may
  work in, zeros included, each with its `location` (null without a shelf). `GET /api/variants/{id}/movements?branch_id=` (default the current branch; not allowed: 403
  `branch_forbidden`; paged, newest first): `source {type, id, number, date}`, read once per type. `GET
  /api/stock/valuation` (`costs.view`): `data[] {branch, quantity, value}` per allowed branch, `meta.totals`.

## Suppliers
- Module `Suppliers`: `suppliers` (shop-wide, archived never deleted; `balance` DECIMAL(14,2) = what the shop owes,
  negative a credit), `supplier_ledger` (`SupplierLedgerEntry`, `Immutable`, signed `amount`, `balance_after` at save,
  `branch_id` where the document was, null for an opening; shop-wide on purpose, so no `BelongsToBranch`: whoever has
  `suppliers.view` sees every branch's lines, spec §15.1) and `supplier_variant_prices` (PK `supplier_id, variant_id`,
  upserted by the receipt posting; read-only model).
- `Actions\PostSupplierEntry::handle(lockedSupplier, LedgerType, signed amount, on, ?branchId, sourceType, sourceId)` is the
  only writer of the ledger and of `suppliers.balance`: inside the document's transaction, with the supplier from
  `Supplier::lockForPosting($id)` in that same transaction (else `LogicException`; the mark clears when the transaction
  commits or rolls back). It computes `balance_after` from the row's current balance (a locking read: the instance
  may be stale, e.g. locked twice or after a rolled-back savepoint) and syncs the instance. The amount has at most 2 places, is never zero and has its type's sign (`LedgerType::sign()`:
  `receipt`, `payment_void` +; `receipt_void`, `return`, `payment` −; `opening` either), else `LogicException`. Lock
  order for every purchase document: document sequence → supplier row → the document's own row (the receipt being
  posted, voided or returned against; the payment being voided) → product rows (shared) → `stock_levels` (variant id
  order) → other receipt rows (id order). Every writer of `paid`, `returned`, allocations or the ledger holds the
  supplier lock first. Supplier tests end with `expectLedgerConsistent()` (balance = ledger sum = last
  `balance_after`).
- Code `DocumentNumber::supplier` `S-000001`: shop-wide, never resets (sequence `supplier` on the fixed year 2000).
  Also ready: `receipt` `GRN-<BRANCH>-<YYYY>-000001`, `supplierReturn` `SR-…`, `payment` `SP-…`, `transfer` `TR-<FROM>-…`.
- API (`staff`; reads shop-wide without a branch; writes need `X-Branch-Id`): `GET /api/suppliers` (`suppliers.view`;
  `q` ≥2 characters: code prefix, a code's number alone (3–6 digits: `12` is not, `012` is `S-000012`), `name_search`
  contains the `ArabicSearch` form, ≥4 digits in `mobile_search` (`Phone::searchTerm`, as customers); exact code or
  mobile first; `archived` 1/0/true/false (default active only); `sort` = `name` (default) | `balance` | `last_activity`,
  each with `-`: `-balance` = owed most, no activity sorts oldest). `GET /api/suppliers/{id}` (`suppliers.view`).
  `POST /api/suppliers`, `PATCH /api/suppliers/{id}` (`suppliers.manage`; `name` 2–120, `mobile`/`phone_alt` through
  `Phone::parse` (`phone_invalid`; the model stores `+20…`, `mobile_verified`, `mobile_search`), `address`, `tax_id`,
  `notes`; code, balance and the opening flag are never taken from the body). `POST /api/suppliers/{id}/archive|restore`
  (`suppliers.manage`; a supplier with a balance can be archived — the SPA warns; repeating changes nothing).
  `POST /api/suppliers/{id}/opening-balance {amount, occurred_on}` (`suppliers.manage`): signed, `decimal:0,2`,
  `between` ±999,999,999,999.99, `not_zero`; any past day, never after today in Cairo (`date_in_future`); once
  (`opening_already_set`, checked under the supplier lock); an `opening` entry with no branch, source `supplier`.
- `SupplierResource` (list, show and writes): `id, code, name, mobile, mobile_verified, phone_alt, address, tax_id, notes,
  balance, opening_balance_set, archived_at, last_activity_on` (latest ledger date, a subquery on the ledger index).
  The balance is money owed, not cost: shown with `suppliers.view`.
- Audit: `supplier.created|updated` (phones masked; update has `before`/`after` of the fields that changed),
  `supplier.archived {balance}`, `supplier.restored`, `supplier.opening_set {amount, occurred_on}`.
- Timings: `tests/Perf/SuppliersPerfTest.php` (2,000 suppliers, 100,000 entries): list 3–4 ms, `-last_activity` ~50 ms,
  searches ≤ 20 ms (2026-12-29).

## Goods receipts (purchases)
- `goods_receipts` (`GoodsReceipt`, `BelongsToBranch`; status `draft` | `posted` | `void`; `paid` = sum of its
  allocations) and `goods_receipt_lines` (`GoodsReceiptLine`, `Immutable` model: a draft's lines are replaced, and
  `net_unit_cost`/`net_odd_unit_cost` set at posting, by query-builder writes in the receipt Actions, only on a draft locked in their
  transaction). `paid` = Σ its allocations, `returned` = Σ its linked supplier returns' totals (kept by
  RecordSupplierReturn under the receipt lock); **left = total − paid − returned**, never below 0. Payments and returns:
  the next section.
- Arithmetic (`Support\SpreadDiscount`): line total = quantity × unit cost to the piaster (half up), subtotal = their
  sum, total = subtotal − discount (≤ subtotal, else `max` `params.max` on `discount`) + tax. Posting spreads the
  discount over the lines by value (tax is no cost) so that stock comes in worth **exactly** subtotal − discount: every
  line but the carrier (largest line value; ties the first) costs its share per unit rounded **down** to 4 places
  (half up could take more than everything, e.g. 3 × 10,000 at 0.0001 less 1.50); the carrier takes the remainder
  `rest`: its units at `rest / qty` rounded down to 4 places (`net_unit_cost`) and, when that leaves something, one odd
  unit at `rest − net_unit_cost × (qty − 1)` (`net_odd_unit_cost`, ≥ `net_unit_cost`; null without one). `Support\
  ReceiptMoves` turns lines into moves (the odd unit a separate move, last, `Move::$line` naming the line); voids reverse
  the same two moves. Supplier returns of k units of a line take the odd unit last: regular units first, the odd one
  only with the return that takes the line's last unit.
- Actions: `SaveReceiptDraft` (new or the whole draft replaced; `supplier_archived`), `DeleteReceiptDraft`,
  `PostReceipt` (number `GRN-<BRANCH>-<year of received_on>-…`; `MoveStock` `receipt` per line (two moves with an odd unit);
  `PostSupplierEntry` `receipt` +total, none for a free receipt; `supplier_variant_prices` = the line's invoiced unit
  cost, not replaced by a receipt dated earlier than the one recorded; then `AllocatePayments`), `VoidReceipt`
  (`receipt_void`, the same moves, `stock_insufficient` on `lines.<i>.quantity` with what the line found; ledger
  `receipt_void` −total dated today in Cairo; allocations deleted, `paid` 0, the last prices of its variants recomputed from
  the posted receipts left (`LastPrices::recompute`: newest `received_on`, then saving order; the row deleted when none),
  then `AllocatePayments` for the other receipts). `not_draft` (edit, delete, post of a posted/void receipt; void of a draft), `already_void`; MoveStock
  refusals on `lines.<i>.variant_id|quantity`; a receipt edited between the first read and the locks: 409 `try_again`;
  `receipt_has_returns` once a supplier return links it (checked under the receipt lock, which every return takes).
- Lock order of `PostReceipt`: the branch's `receipt` sequence → supplier (`lockForPosting`) → this receipt → products
  and levels (`MoveStock`) → the supplier's receipts (allocations). `VoidReceipt`: supplier → receipt → stock → its
  allocations → other receipts. A draft save/delete locks only that receipt.
- `AllocatePayments::toReceipts(lockedSupplier, ?list<Data\Allocation> $picked, ?string $fromPayment)`: shop-wide;
  unallocated payment amounts read with a locking read. Without `picked`: receipts (posted, left > 0, locked in id
  order) oldest `received_on`, then number; payments oldest `paid_on`, then saving order. With `picked`: exactly those
  amounts, funded **only** by `$fromPayment` (required; the payment being recorded, so voiding it reopens exactly what
  it picked; `[]` allocates nothing), `allocation_exceeds` (`params.left`) on `allocations.<i>.amount`, `exists` on
  `allocations.<i>.receipt_id` for a receipt not posted. Payment status (`Enums\PaymentStatus::of`): nothing left →
  `paid`, some paid → `partial`, else `unpaid`; posted receipts only.
- API (`staff`): `GET /api/receipts` (`suppliers.view`, `X-Branch-Id`: the current branch; `all_branches=1` every
  allowed branch; `supplier_id`, `status`, `payment_status` = comma list of unpaid|partial|paid (by left, above), `q` contains in number
  or supplier invoice no, `from`/`to` on `received_on`, `sort` = `received_on` (default `-received_on`) | `total` |
  `created_at`, then save time and id) → `ReceiptListResource` (`lines_count`, `paid`, `left`, `payment_status`).
  `GET /api/receipts/{id}` (`suppliers.view`, any branch, spec §15.1) → `ReceiptResource`; line `unit_cost`,
  `line_total`, `net_unit_cost`, `net_odd_unit_cost` absent without `purchases.manage` or `costs.view` (header amounts are money owed).
  Each line also has `returned_quantity` (units its linked returns took back; `LinkedReturn::quantitiesBack`, one
  grouped read, only for a posted receipt: a draft or a void one has none) and `location_here` (the current branch's shelf, null without one; one read); a
  line's `product` (`VariantSummary`, as on every supplier document line) carries `archived_at` (`ReceiptShowTest`).
  Writes (`purchases.manage`, `X-Branch-Id`, receipts of that branch only, else 404): `POST /api/receipts` (201) and
  `PATCH /api/receipts/{id}` (the whole draft) `{supplier_id, supplier_invoice_no?, supplier_invoice_date?, received_on,
  discount?, tax?, note?, lines[≤500]{variant_id, quantity 1–100,000, unit_cost ≤4 places}}` (dates `date_in_future`);
  `DELETE /api/receipts/{id}` → `{data: null}`; `POST /api/receipts/{id}/post`; `POST /api/receipts/{id}/void {reason}`.
  `GET /api/suppliers/{id}/prices?variant_ids=a,b` (`purchases.manage` or `costs.view`, ≤500 ids) → `[{variant_id,
  last_unit_cost, last_received_on}]` for the receipt form.
- Receipts carry `returned` beside `paid` and `left` (list and show).
- Audit: `receipt.created|updated|deleted {supplier_id, total, lines?}`, `receipt.posted {number, supplier_id, total,
  lines}` and `receipt.voided {number, supplier_id, total, released}` (with `amount_minor`; void `reason`). Stock
  movements name the receipt as `source` (`goods_receipt`, number, `received_on`).
- Timings: `tests/Perf/ReceiptsPerfTest.php` (30,000 receipts, 90,000 lines, 2 branches): list 49 ms, page 50 83 ms,
  all branches 53 ms, unpaid+partial 60 ms, `q` 60–62 ms, others ≤ 12 ms (2026-12-29).

## Supplier returns and payments
- `supplier_returns` + `supplier_return_lines` (`SupplierReturn` `BelongsToBranch`, both `Immutable`): number
  `SR-<BRANCH>-<year of returned_on>-…`, `goods_receipt_id` (null: unlinked), `reason`, `value` DECIMAL(18,4) (what
  left the stock, exactly), `tax` (unlinked only, else null), `total` (−total `return` ledger entry dated `returned_on`;
  none when 0). A linked return keeps one line per receipt line it takes from (`goods_receipt_line_id`, `unit_cost` =
  the line's `net_unit_cost`, `odd_unit_cost` when the line's odd unit went with it, `value`): what is left to return of
  a line is its quantity − Σ those lines.
- `RecordSupplierReturn` (`POST /api/supplier-returns`, `purchases.manage`, `X-Branch-Id`) `{supplier_id,
  goods_receipt_id?, returned_on, reason (≤500), tax? (unlinked; linked: prohibited), lines[≤500]{variant_id (distinct),
  quantity 1–100,000, unit_cost? (unlinked, ≤4 places; linked: prohibited)}}` → 201 `ReturnResource`. Linked: a posted
  receipt of the same supplier in the current branch (else `exists`; void `already_void`), `returned_on` not before its
  `received_on` (`return_before_receipt`, `params.date`); units at the receipt's cost
  (`Support\LinkedReturn`): a variant on several lines is taken line after line; over what is left
  `return_exceeds_receipt` `params.available` (a variant not on it: 0). Money is cumulative per receipt: all its returns
  so far = their stock value × total / (subtotal − discount), half up to the piaster, and exactly the total once every
  unit is back; each return takes the difference (so partial returns add up and a whole return undoes the receipt to the
  piaster). The receipt's `returned` grows; what it then has paid past what it owes (`Support\Allocations::releaseExcess`)
  goes back from its newest payments and on to other receipts (`AllocatePayments`). Unlinked (`Support\UnlinkedReturn`):
  each line at the cost entered or the branch average MoveStock reads under the lock; total = value half up + tax
  (`max` on `lines` past DECIMAL(14,2)); a cost entered may take out at most what the level is worth (cost × units ≤
  average × held, checked in MoveStock under the lock for moves marked `withinValue`), else `cost_exceeds_stock_value`
  with `params.max` = worth ÷ units rounded down to 4 places (a void and a linked return go at the receipt's cost,
  unchecked). `supplier_return` movements at their own cost (§15.4); below zero
  `stock_insufficient` on `lines.<i>.quantity`. Movements name the return as `source` (`supplier_return`, `returned_on`).
  Locks: sequence → supplier → receipt → products/levels → other receipts. Archived suppliers may be returned to and paid.
- `supplier_payments` (`SupplierPayment`, `BelongsToBranch`; only `status`/`voided_*`/`void_reason` may change, posted →
  void, by its model guard): `RecordPayment` (`POST /api/supplier-payments`, `supplier_payments.create`, `X-Branch-Id`)
  `{supplier_id, amount (0.01–, 2 places), method cash|bank_transfer|instapay|wallet|cheque, reference?, cheque_no?,
  cheque_due_on? (cheque: both, `cheque_fields_required`; others `prohibited`; due may be later than today), paid_on
  (`date_in_future`), note?, allocations?[≤500]{receipt_id (distinct), amount}}` → 201 `PaymentResource`. Number
  `SP-<BRANCH>-<year of paid_on>-…`; ledger `payment` −amount dated `paid_on` (may pass the balance: an advance). Without
  `allocations`: everything unallocated goes oldest receipt first; with them: exactly those, Σ ≤ amount checked before
  any write (`allocation_exceeds` on `allocations`, `params.left` = amount), each ≤ its left (AllocatePayments), the
  rest stays unallocated until a receipt is posted; picked amounts are funded only by this payment; `allocations: []`
  records an advance with nothing allocated. `VoidPayment` (`POST /api/supplier-payments/{id}/void {reason}`,
  same permission, payments of the current branch, else 404): allocations removed (`Allocations::removePayment`, its
  receipts locked in id order), ledger `payment_void` +amount dated today in Cairo, then AllocatePayments for what other
  payments left; `already_void` (field `payment`). Locks: (sequence →) supplier → payment → receipts.
- Idempotency (`App\Shared\Documents\ClientRef`): `POST /api/supplier-payments`, `/api/supplier-returns` and
  `/api/stock/transfers` take an optional `client_ref` (a ULID, `ulid`; stored lower case in a unique nullable
  `client_ref` CHAR(26) per table). A ref already recorded records nothing and answers **200** with that document when it
  is the same request — same supplier, branch and person (a payment or return), same source, destination and sender (a
  transfer) — else `unique` on `client_ref` (a ref is never reused for something else; the body is not compared). The
  lookup runs before the write's transaction, so a retry takes no number and no lock; two tries in flight meet at the
  unique index, the loser rolls back whole (number, moves, ledger) and answers with the winner's. New: 201.
- Reads (`suppliers.view`, shop-wide, spec §15.1): `GET /api/supplier-payments` (`supplier_id`, `status`, `q` in number,
  reference or cheque no, `from`/`to` on `paid_on`, `sort` = `paid_on` (default `-paid_on`) | `amount` | `created_at`;
  `allocated` per row), `GET /api/supplier-payments/{id}` (+ `allocations[] {receipt {id, number, received_on}, amount}`,
  `user`, `voided_by`), `GET /api/supplier-returns` (`supplier_id`, `goods_receipt_id`, `q` number, `from`/`to`, `sort` =
  `returned_on` | `total` | `created_at`; `lines_count`), `GET /api/supplier-returns/{id}` (lines; `value` and line
  costs absent without `purchases.manage`/`costs.view`), `GET /api/suppliers/{id}/outstanding` (posted receipts with
  something left, every branch, oldest `received_on` then number; `ReceiptListResource`; `meta.left` = all that is left).
- Audit: `supplier_return.created {number, supplier_id, goods_receipt_id, total, lines}`, `supplier_payment.created
  {number, supplier_id, amount, method, picked}`, `supplier_payment.voided {number, supplier_id, amount, released}`
  (`reason`); all with `amount_minor`.
- Tests end with `expectStockConsistent()`, `expectLedgerConsistent()`, `expectAllocationsConsistent()` (paid = Σ
  allocations, returned = Σ linked returns, paid + returned ≤ total, no payment over-allocated, none on a void payment).
- Timings: `tests/Perf/SupplierAccountPerfTest.php` (30,000 receipts, 30,000 payments, 10,000 returns): payments 35 ms,
  page 50 73 ms, `q` 25 ms, returns 14 ms, per supplier ≤ 4 ms, outstanding 6 ms, receipts unpaid+partial all branches
  65 ms (2026-12-29).

## Cash drawer
- Module `Cash` (phase 3 spec §6.1–6.2, §16.1): `cash_shifts` (`CashShift`, `BelongsToBranch`) and `cash_movements`
  (`CashMovement`, `BelongsToBranch`, `Immutable`). A shift: number `DocumentNumber::shift` `SH-<BRANCH>-<Cairo
  year>-000001` (sequence `shift` per branch), `status` open | closed, `holder_id` = `opened_by` (the one responsible
  cashier), `opening_float`, `expected_cash` (= float + Σ the shift's movements, kept under the shift's row lock),
  `closed_by`, `closed_at`, `counted_cash`, `difference` (counted − expected, signed), `close_note`. One open shift per
  branch: the stored generated `open_branch` (= `branch_id` while open) is unique. The float is no movement. While open
  only `expected_cash` and the close's fields may change (model guard); a closed shift never changes; none is deleted.
- Movements: signed `amount` (+ into the drawer), `type` `sale_payment` | `customer_payment` (+), `refund` | `expense` |
  `handover` | `supplier_payment` (−) (`CashMovementType::sign()`), `reason`, `source_type` + `source_id` (the document;
  null for an expense or hand-over), `user_id`, `client_ref` (cash-outs only).
- Lock order step "shift": `Support\OpenShiftLock::forBranch($branchId)` locks and returns the current branch's open
  shift (by `open_branch`, a locking read) or refuses `shift_not_open`; inside the writing transaction, after any
  document number, before customer/supplier rows. `Actions\PostCashMovement::handle(lockedShift, type, signed amount,
  ?sourceType, ?sourceId, ?reason, ?clientRef)` is the only writer of movements and of `expected_cash`: it needs the
  shift from OpenShiftLock in the same transaction (else `LogicException`), refuses a closed one (`shift_closed`),
  a wrong sign or more than 2 places (`LogicException`), and anything taking the expected cash below zero
  (`drawer_insufficient`). A close locks the shift too, so a cash write in flight finishes first and is counted, and one
  that waited for the close finds no open shift (`ShiftRaceTest`).
- API (`staff`, `branch` on every route; base `/api/cash`): `GET /shifts` (`cash.operate` or `cash.view_all`; paged,
  newest `opened_at` first, `status`; every shift of the branch with `cash.view_all`, else only those the reader held),
  `GET /shifts/current` (the open shift or `data: null`; `opening_float`, `expected_cash`, `counted_cash`,
  `difference` absent unless the reader holds it or has `cash.view_all`), `GET /shifts/{id}` (the report: + `totals`
  {type: signed sum}, `movements[]` {id, shift_id, type, amount, reason, source {type, id}|null, user, created_at};
  404 out of reach). `POST /shifts {opening_float ≥ 0, client_ref?}` (`cash.operate`; `branch_not_shop`,
  `shift_already_open`) → 201. `POST /shifts/{id}/close {counted_cash ≥ 0, close_note?}` (`cash.operate` or
  `cash.view_all`; the holder, or someone with `cash.view_all`: a forced close, else 403 `shift_not_holder`;
  `shift_closed`). `POST /movements {type expense|handover, amount > 0, reason, client_ref?}` (`cash.operate`, the
  holder only: 403 `shift_not_holder`; `shift_not_open`, `drawer_insufficient`, `branch_not_shop`) → 201, stored
  negative. A `client_ref` already recorded answers 200 with the first shift or movement (`ClientRef`: same branch and
  person).
- Audit: `cash_shift.opened {number, opening_float}`, `cash_shift.closed {number, expected_cash, counted_cash,
  difference, forced}` (reason = close note; `notice` when short, over or forced), `cash_movement.created
  {shift_number, type, amount}` (reason); all with `amount_minor`.
- Query counts pinned (`ShiftQueryCountTest`): list 7, current 5, report 7 (two of each are the branch middleware's).
  Tests end with `expectDrawerConsistent()` (expected cash = float + Σ movements).

## Customer account (Sales)
- Module `Sales` (phase 3 spec §6.5): `customers.balance` DECIMAL(14,2) = what the customer owes the shop (negative: a
  credit they hold), `customers.opening_balance_set`, and `customer_ledger` (`CustomerLedgerEntry`, `Immutable`, signed
  `amount`, `balance_after` at save, `branch_id` where the document was, null for an opening; shop-wide like customers,
  so no `BelongsToBranch`). Both columns are in `CustomerResource` (`balance`, `opening_balance_set`; money owed, shown
  with `customers.view`) and never taken from a customer body.
- `Actions\PostCustomerEntry::handle(lockedCustomer, CustomerLedgerType, signed amount, on, ?branchId, sourceType,
  sourceId)` is the only writer of the ledger and of `customers.balance`, on the contract of `PostSupplierEntry`: inside
  the document's transaction, with the customer from `Customer::lockForPosting($id)` in that same transaction (else
  `LogicException`), the balance re-read under the lock. Signs (`CustomerLedgerType::sign()`): `invoice`,
  `payment_void`, `refund` +; `payment`, `return` −; `opening` either. Lock order (Global Constraints of phase 3a):
  sequence → shift → customer → invoice(s) → products → levels → the customer's other documents in id order. Tests end
  with `expectCustomerLedgerConsistent()` (balance = ledger sum = last `balance_after`).
- `POST /api/customers/{id}/opening-balance {amount, occurred_on}` (`customers.manage`, `X-Branch-Id`): rules as the
  supplier opening (signed, `decimal:0,2`, `between`, `not_zero`, `date_in_future`); once (`opening_already_set` on
  `amount`, checked under the customer lock); an `opening` entry with no branch, source `customer`; answers with the
  customer's page. Audit `customer.opening_set {amount, occurred_on}`.
- `GET /api/customers/{id}/statement?from&to` (`customers.view`, every branch, paged, oldest first by `occurred_on,
  created_at, id`): rows as the supplier statement's (`{id, date, type, number, source, branch, debit, credit,
  balance}`) but kept as a receivable: **`debit` = the customer came to owe more**, `credit` = less. `meta.opening_balance`
  / `meta.closing_balance` as the supplier's. `number` is null until invoices, payments and returns exist
  (`Queries\CustomerStatementNumbers` reads them once per kind as they arrive). 6 queries in all, pinned.
  `GET …/statement/export?from&to`: as the supplier export (one snapshot, ≤ 10,000 rows with the brought-forward line, then
  `statement.cut_short`; no audit; 4 queries, pinned), types worded from `export.customer_statement.types.*`. Both
  statements take their range as `App\Shared\Dates\DateRange`. `CustomerLedgerConcurrencyTest` (two connections) proves
  a second post and a second opening wait on the customer lock.

## Sales invoices (schema and pricing)
- `sales_invoices` (`SalesInvoice`, `BelongsToBranch`; phase 3 spec §6.3): `number` unique, `customer_id` nullable
  (walk-in), `shift_id` → `cash_shifts`, `sold_on`, `sold_by`, `subtotal`, `discount`, `vat`, `total`, `paid`,
  `returned`, `status` (`InvoiceStatus`: `unpaid` | `partial` | `paid` | `returned`), `note`, `client_ref` unique
  nullable. Written once at posting; afterwards the model lets only `paid`, `returned` and `status` change and refuses
  any delete (`LogicException('immutable')`). `sales_invoice_lines` (`SalesInvoiceLine`): `type` (`InvoiceLineType`:
  `product` | `service`; part B adds `lens_order`), `variant_id` (product), `product_id` (lens order), `description`,
  `quantity`, `unit_price` (VAT included), `price_overridden`, `discount_share`, `net_total`, `vat_rate` (the product's
  at the sale), `vat`, `unit_cost` (stocked lines, 4 places, `costs.view` only), `returned_quantity` — the only field
  that changes after posting.
- `Support\PriceInvoice::handle(list<{key, unitPrice, quantity, vatRate}>, discount): PricedInvoice` is the invoice
  arithmetic (BigDecimal, 2 places): gross = unit price × quantity; subtotal = Σ gross; the header discount is spread
  by value — every line but the carrier (largest gross, first of equals) takes gross × discount / subtotal rounded
  down, the carrier the remainder; when nearly everything is off and the remainder exceeds the carrier's gross, the
  carrier takes its whole gross and the excess goes to the other lines in order, each up to its own gross (no share or
  net ever below zero). Line VAT = net × rate / (100 + rate) half up; invoice `vat` = Σ line VAT; `total` = subtotal −
  discount = Σ net. `InvalidArgumentException` for a discount above the subtotal, a negative or sub-piaster amount, a
  quantity below 1, a negative rate or an empty cart (callers validate first). Property test: 10,000 seeded carts.
- Setting `sales.max_discount_percent` (`Settings::SALES_MAX_DISCOUNT_PERCENT`, string, default `'10'`): the most a
  `sales.discount` holder may take off, in percent of the subtotal.

## Statement, purchase history and last prices
- `GET /api/suppliers/{id}/statement?from&to` (`suppliers.view`, every branch, paged, oldest first by `occurred_on,
  created_at, id`): rows `{id, date, type (LedgerType), number (the document's; null for opening; a void shows its
  document's), source {type, id}, branch|null, debit, credit, balance}`; `credit` = the shop came to owe more, `debit`
  = less, the other one null. `meta.opening_balance` = owed before `from` (`0.00` without), `meta.closing_balance` = the
  supplier's `balance` when `to` is open, else owed at the end of `to`; `from` after `to` lists nothing. The running
  balance follows document dates, so it differs from `balance_after` (save order) once something is back-dated.
  `Queries\SupplierStatement` sums the rows before the page (index-only) and runs the window over the page alone: never a
  window over a whole account. `Queries\StatementNumbers` reads the numbers once per kind of document.
- `GET …/statement/export?from&to`: CSV (`CsvDownload::rows`; `SupplierStatement::file` reads the opening and the rows in
  one transaction; at most 10,000 rows counting the first "brought forward" line, given when `from` is; oldest first so
  a longer range loses its newest, and then a last line `statement.cut_short` says so; no audit), the reader's language
  (`lang/*/export.php` `statement.*`). `SupplierStatement::read` gives the page and its balances from one snapshot. `CsvDownload` leaves a plain negative decimal a number (no formula tab).
- `GET …/purchases?from&to&group=month|item` (`suppliers.view`, paged, every branch, by `received_on`): the lines of
  **posted** receipts. Drafts and voided receipts are out; **returns are not taken off** (the statement shows them).
  `value` = what the lines cost after the header discount, before tax (their `net_unit_cost`, the odd unit at
  `net_odd_unit_cost`): exactly what came into stock, 2 places. `month` (default, newest first): `{month (Y-m), receipts,
  quantity, value}`. `item` (last bought first): `{variant, product, quantity, value, last_unit_cost (invoiced, newest
  line in the range), last_received_on}`. `value` and `last_unit_cost` absent without `purchases.manage`/`costs.view` (and the last costs are then not read).
- `GET …/prices?q` (`suppliers.view` and `purchases.manage`|`costs.view`, paged, last bought first): `{variant_id,
  variant, product, last_unit_cost, last_received_on}` from `supplier_variant_prices`; `q` as the stock list's (SKU or
  barcode exactly, product code prefix, name). With `?variant_ids=` it is the receipt form's unpaged read (the cost right
  alone). `variant` + `product` are shaped as a receipt line's (`Resources\VariantSummary`).
- Timings: `tests/Perf/SupplierStatementPerfTest.php` (2,000 suppliers, 200,000 entries, 100,000 receipt lines; one
  supplier with 20,000 entries and 10,000 lines): statement typical 4 ms, heavy 8 ms (last page 65 ms), purchases ≤ 68 ms,
  prices ≤ 19 ms, export of 10,000 rows 0.76 s (2026-12-29).

## Dashboard
- One Query per block in `Modules/Dashboard/Queries` (`<Block>Block`); `GetDashboard` only decides who gets which and
  assembles. Keep the order of the reads. `DashboardQueryCountTest` holds a full-permission read to 26 queries.
- First load of the SPA (frontend `CLAUDE.md`, "Bundle"), raw JS: the entry file went from 1,182 kB to 109 kB, what the
  login page downloads to 819 kB (368 → 263 kB gzip), the home page to 920 kB (310 kB gzip).
- `GET /api/dashboard` (`staff`, `branch:optional`) → `data`: `tenant {name, status, trial_ends_at}`, `attention[] {code, params}`,
  and only for those allowed: `staff {active, max}` (`users.manage`), `branches {active, max}` (`branches.manage|all`),
  `activity {today, failed_logins_24h, latest[6]}` (`audit.view`), `low_stock` (`products.view` and a current branch:
  how many rows `GET /api/stock?status=low` lists there), `low_stock_by_branch {branch_id: n}` (`products.view`, header
  or not: that count for every branch the reader may work in, zeros included, one grouped read),
  `transfers_incoming_by_branch {branch_id: n}` (`stock.transfer`, header or not: transfers still `sent` to each branch
  the reader may work in, zeros included, one grouped read, `TransfersIncomingBlock`; the SPA picks the active branch's;
  the allowed branches are read once for both stock blocks). Without `branches.all` counts cover the reader's reach.
  `X-Branch-Id` narrows `activity`, `today` and `failed_logins` only; limits are the tenant's. "Today" and hours are
  Cairo; 24h is rolling. Home-page blocks (contract `../.superpowers/home-layouts-contract.md`):
  - `today {first_event_at, events[≤300] {id, event, occurred_at, actor {id, name}|null, subject_label, subject_type,
    subject_id, branch_id}, truncated}` (`audit.view`, the trail's visibility, newest first).
  - `branches_today[] {id, name, code, is_active, staff[], hours[], attention[]}` (`users.manage`): every active branch
    with `branches.all`, else the assigned ones (switched off included). `staff` = active people in reach working there
    `{id, name, role {id, slug, name}, first_login_at, last_login_at, failed_logins_today}` (today's `auth.login` /
    `auth.login_failed` about them); `hours` = `{hour 0–23, events, failed}` for hours with events (`audit.view`, else
    `[]`); `attention` = `failed_logins {count}` (≥3 in 24h, `audit.view`) and `password_reset_requests {count}` of that
    branch's people. An event counts for a branch through `branch_id` or `branch_ids`. Read in fixed queries: one
    grouped query for sign-ins, one read of the trail since the earlier of today's start and 24h ago, counted in PHP.
  - `unassigned_users[≤10] {id, name, created_at}` (`users.manage`+`branches.all`, newest first; same people as
    `users_without_branch`). `password_requests {count, items[≤5] {id, user {id, name}, created_at}}` (`users.manage`,
    same eligibility as the list; the attention count comes from it).
- Attention codes: `trial_ending {days}` (running trial, ≤14 days), `failed_logins {count}` (≥3, `audit.view`),
  `users_without_branch {count}` (`users.manage`+`branches.all`), `limit_users_near {active, max}` (`users.manage`,
  tenant-wide active ≥ max-1), `limit_branches_reached {active, max}` (`branches.all`, active ≥ max),
  `password_reset_requests {count}` (`users.manage`, pending requests the reader would see in the list, > 0).

## Prerequisites
- PHP 8.3 (Herd), MySQL 8+ and Redis (`brew services start mysql redis`).
- Databases `optics_central` and `optics_central_test`; the MySQL user needs `CREATE DATABASE` (one per tenant).
- Copy `.env.example` to `.env`, set DB credentials, `php artisan key:generate`. Tests run on MySQL only.
- Test DB credentials go in `.env.testing` (gitignored).
- A shop's database is `TENANCY_DB_PREFIX` + its name (default `tenant_`; set your own on a shared dev machine). The
  blueprint's `tenant:create` ignores it: use `platform:onboard`, or pass `--database`.
- `.env.example` ships the dev prefix `TENANCY_DB_PREFIX=ahmed_tenant_`; production must set its own.

## Checks
- `composer check` = Pint + PHPCS (line length 140) + PHPStan level 6 (no baseline) + Pest in parallel
  (`scripts/pest-parallel`, also `composer test:parallel`). Must pass before commit.
  The whole repo's gate (backend, frontend, bundle budget) is `../scripts/gate`: see `../CLAUDE.md`, "Quality gate".
- Parallel tests: `scripts/pest-parallel [pest args]` runs `pest --parallel --exclude-group=perf` with one worker per CPU
  core, at most `PEST_MAX_PROCESSES` (default 8: more was no faster on a 12-core machine, MySQL is the limit), or exactly
  `PEST_PROCESSES`. Paratest gives each worker a token (`TEST_TOKEN`); `tests/Support/ParallelWorker`, through Laravel's
  `ParallelTesting::setUpTestCase` hook (registered in `Tests\TestCase::createApplication`), points the worker at its
  own central database `optics_central_test_test_<token>` (created if missing, migrated fresh once per process), its own
  tenant databases (`blueprint_test_<id>_<token>`, `TestTenants::database`), `tenancy.database.prefix` + `w<token>_` for
  shops onboarded by tests, and tenant storage `storage/tenant_w<token>_<id>`; Laravel itself splits the cache prefix,
  compiled views and `Storage::fake` roots. Copies of the `tenant` or central connection (two-connection race tests)
  inherit the worker's database. A serial run (`php artisan test`, `vendor/bin/pest`) is untouched: no token, the
  names stay `optics_central_test` / `blueprint_test_<id>`. Never hard-code a database name, storage path or any other
  global name in a test: derive it from config, `TestTenants::database()` or `ParallelWorker::suffix()`. MySQL
  `GET_LOCK` names are server-wide: a test using one must stay in one file.
  Leftovers: tenant databases are dropped when each worker exits; the central `optics_central_test_test_<n>` stay (one
  per worker, reused next run). Drop them with `scripts/pest-parallel --drop-databases` (after the run) or
  `--recreate-databases` (before), or by hand: `drop database optics_central_test_test_<n>`. A crashed worker can leave
  `blueprint_test_*_<n>`: the next run on that token replaces it.
- Timings on a large shop (50,000 variants): `vendor/bin/pest tests/Perf --group=perf` (not part of `composer check`).
- Mixed-sequence integrity (`tests/Feature/Tenant/Suppliers/MixedSequenceTest.php`, group `integrity`, part of
  `composer check`, ~3 s): 200 seeded random steps (receipts posted and voided, linked and unlinked returns, payments
  picked or not and voided, transfers sent, received and cancelled) in two branches with two suppliers; refusals are
  skipped; after every step balances = Σ ledger, allocations add up, levels = Σ movements = their last movement, and a
  transfer step leaves shelves + on-the-way unchanged. Change the seed to explore; a failure names its step.
  A stock or catalog read over ~150 ms there is worth a look.
- New shop: `php artisan migrate && php artisan platform:onboard <name> --owner-name= --owner-phone= --branch-name= --branch-code=`
  (served at `<name>.optics.test`; prints the owner's password once). Manage: `platform:tenants`, `platform:suspend <name>`,
  `platform:activate <name>`, `platform:limits <name> --max-branches= --max-users= --trial-ends=YYYY-MM-DD`.
- Locked out (e.g. the only owner forgot): `php artisan platform:reset-password <name> <phone|username>` prints a new
  password once and signs that person out everywhere; recorded in the shop's trail (actor `platform`) and the platform's.
- After pulling a new tenant migration, `php artisan tenants:migrate` brings existing shops up to date (`migrate` only
  touches the central database).
