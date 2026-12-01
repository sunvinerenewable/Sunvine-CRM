# Sunvine CRM — PENDING TASKS & Production Remediation Playbook

**Date:** 1 December 2026 (IST)  
**Repository:** `D:\Repo\Sunvine-CRM\Sunvine-CRM`  
**Branch:** `sumit-updates`  
**Baseline:** `b6f2a71` (Phase 2); Phase 3 changes observed in working tree, not yet committed at report creation.  
**Source audit:** `Sunvine_CRM_Production_Audit.md` (33 findings).

## 1. How to use this file

This document is the working backlog for the remaining implementation. It covers all 33 original audit findings, residual work from Phases 1–3, the business decisions that require confirmation, and final release verification. Paths are repository-relative. Earlier audit line numbers are historical references and move as code changes. Search the named functions and actions when implementing. Code blocks are implementation patterns or verification commands; they are intentionally illustrative and must be adapted to existing schema and caller contracts. No production migration, source modification, commit or push is performed by creating this report.

**Status key:** [x] local implementation exists; [ ] remaining implementation or verification. A checked code item is not a claim that production works. The previous focused build passed and 26 selected tests passed; complete test-suite results, browser role isolation, live database counts and migration application remain outstanding.

## 2. Phase dashboard

| Phase | Scope | Implementation status | Verification status |
|---|---|---|---|
| 1 | Pagination and complete data | Partial | On-demand loading and live counts pending |
| 2 | Synchronization and persistence | Core changes implemented, committed | Remaining mutation paths and live persistence need verification |
| 3 | Session isolation and confidentiality | Local changes implemented, uncommitted | Browser multi-tab and deployed account controls pending |
| 4 | Business workflow integrity | Pending | Pending |
| 5 | Financial ledger accuracy | Partial groundwork | Accounting policy, reversals, DB reconciliation pending |
| 6 | Pricing, GST and subsidy | Pending | Pending |
| 7 | Performance | Partial groundwork | Measured optimization pending |
| 8 | Release readiness | Pending | Pending |

## 3. Master checklist (all original findings)

| ID | Priority | Finding | Code state | Remaining acceptance | Phase |
|---|---|---|---|---|---|
| F01 | High | Quotation first-page truncation | [x] Batch collector | [ ] Server search/page and full count | 1 |
| F02 | High | Customer file first-page truncation | [x] Batch collector | [ ] On-demand role-scoped pages | 1 |
| F03 | High | Ledger truncation | [x] SQL/window and paged fallback | [ ] DB totals and bounded page | 1/5 |
| F04 | High | Same-ID edits / empty data ignored | [x] Reconciliation helper | [ ] Concurrency and browser checks | 2 |
| F05 | High | Failed reads appear empty | [x] Main file/quote error handling | [ ] All remaining read callers | 2 |
| F06 | High | Incomplete business analytics | [x] Admin summary groundwork | [ ] All roles, filters and report parity | 1/7 |
| F07 | High | False success after staff save | [x] Core context SAVE first | [ ] All account/catalog mutations | 2 |
| F08 | High | Non-atomic quotation conversion | [ ] | [ ] Transaction, uniqueness and retries | 4 |
| F09 | High | Financial history deleted | [ ] | [ ] Preserve voucher/history | 5 |
| F10 | High | Ledger direction/category consistency | [ ] | [ ] Validated posting matrix | 5 |
| F11 | High | Persistent business cache | [x] Memory-cache conversion locally | [ ] Storage audit and account switch | 3 |
| F12 | High | Tab session isolation | [x] Central transport locally | [ ] Browser and deployed session tests | 3 |
| F13 | Medium | Mixed dealer running balances | [x] Partitioned SQL balances | [ ] Gross dues/payables and reconciliation | 5 |
| F14 | Medium | Hardcoded pricing defaults | [ ] | [ ] Versioned dynamic pricing | 6 |
| F15 | Medium | Capacity/module mismatch | [ ] | [ ] Whole-module policy | 6 |
| F16 | Medium | Money rounding | [ ] | [ ] Exact paise and PDF parity | 6 |
| F17 | Medium | Fixed GST aggregation buckets | [ ] | [ ] Dynamic tax slab totals | 6 |
| F18 | Medium | Invalid EMI/payback inputs | [ ] | [ ] Bounds and unavailable states | 6 |
| F19 | Medium | Restore resets prior stage | [ ] | [ ] Approved restoration policy | 4 |
| F20 | Medium | Concurrent timeline overwrite | [ ] | [ ] Atomic event append / conflict handling | 4 |
| F21 | Medium | Residential package unpaged history | [ ] | [ ] Page/lightweight summaries | 7 |
| F22 | Medium | Fixed package and brand options | [ ] | [ ] Dynamic packages if required | 6 |
| F23 | Medium | Package conversion parity | [ ] | [ ] Shared workflow contract | 4 |
| F24 | Medium | Vendor registry browser-only | [ ] | [ ] DB persistence and provenance | 7 |
| F25 | Medium | Synthetic official reference | [ ] | [ ] Separate official reference and internal ID | 4 |
| F26 | Medium | Unbounded retention cleanup | [ ] | [ ] Bounded retryable batches | 7 |
| F27 | Medium | Startup request fan-out | [ ] | [ ] Role/module-based initialization | 7 |
| F28 | Medium | Repeated polling and focus work | [x] Basic in-flight guard | [ ] Deduplication and invalidation | 7 |
| F29 | Medium | Broad React context render cost | [ ] | [ ] Profile and split measured hot paths | 7 |
| F30 | Medium | Long catalog cache TTL | [ ] | [ ] Versioned cache/invalidation | 6/7 |
| F31 | Medium | Deployment quality gate | [ ] | [ ] Confirm required release checks | 8 |
| F32 | Low | Broken migration script reference | [ ] | [ ] Canonical migration runner | 8 |
| F33 | Low | Large JS chunks | [ ] | [ ] Route-level bundle optimization | 7 |

## 4. Phase 1 — Remaining pagination and reporting

### F01 — Quotations
- Current behavior: `src/services/quotationService.js:getAllQuotations`, `src/services/fetchAllPages.js` and `api/quotations.js:handleList` traverse pages, but initial hydration still downloads the whole feed. UI slices locally.
- Future impact: large JSON payloads, repeated exact counts, rate limiting, slow startup and inconsistent lists during concurrent inserts/deletes.
- Fix: expose filtered page, stable sort `(created_at,id)` and total in one service contract. Keep old full-feed function for export only until consumers migrate. Decide keyset vs offset per supported UI navigation. Search and filter in DB, return projected summary fields. Details fetch only when opened.
- Handle now: keep the current all-page collector and surface failure rather than showing incomplete records. Do not increase the Supabase row limit as the primary fix.
- Checklist: [ ] Admin, dealer, staff and preview consumers inventoried. [ ] Server filter semantics match UI. [ ] More than 4,000 rows verified. [ ] Full export preserved. [ ] Deletion on last page clamps page.

```js
// Proposed page service contract; implement with the existing authenticated transport.
async function listQuotations({ page, pageSize, search, status }) {
  const params = new URLSearchParams({ action: 'list', offset: (page - 1) * pageSize, limit: pageSize, search, status });
  const response = await portalFetch('/api/quotations?' + params);
  if (!response.ok) throw new Error('Quotation list unavailable');
  return response.json();
}
```

Explanation: the UI requests only the visible page. The existing backend must validate the allowed filters, perform count and stable ordering within the same authorized scope, and return `{ quotations, total, limit, offset }`. Debounce search and cancel superseded requests. Do not mix this list with the full export feed.

### F02 — Customer files
- Current behavior: `src/services/customerFileService.js:getAllCustomerFiles`, `api/customer-files.js` GET and `AppContext.jsx` consume all pages. Trash uses the collector too.
- Future impact: customer document metadata and timeline JSON inflate list responses; operational filters can be expensive.
- Fix: projected list records, separate detail by ID, role/stage/finance/discom/search filters, count and pagination. Preserve optional documents and trash exclusion. Use canonical file fields already mapped by `mapDbToFrontend`.
- Handle now: keep full read where existing report consumers depend on it. Move each portal to the new API contract atomically and keep full exports independent.
- Checklist: [ ] Active/trash scopes preserved. [ ] Zero documents allowed. [ ] Search across complete dataset. [ ] 0/100/101/1000/1001/4000 rows. [ ] Deep-linked detail opens correctly.

### F03 — Ledger read volume
- Current behavior: `api/ledger.js` has complete-row collector and PostgreSQL window calculation. It still returns all vouchers.
- Future impact: large response, functions may exceed time limits, balance calculations may be affected by concurrent entries when paged fallback spans statements.
- Fix: server pagination for voucher entries; use a database aggregate for exact totals independent of page. Compute each row's running balance before limiting the visible page. Stable order by entry date, creation date and ID.
- Handle now: only treat a successful full ledger response as complete; use the existing error path for failure. Keep ledger/account changes in Phase 5.
- Checklist: [ ] More than configured row limit. [ ] Debit/credit sum matches independent database reconciliation. [ ] Per-dealer balance and all-dealer totals. [ ] Entry list page and export parity.

### F06 — Dashboard and report aggregates
- Current behavior: `BusinessPerformance.jsx` requests admin `business-totals` from `api/quotations.js`; other dashboards and filtered reports still use complete in-memory arrays. Fallback can be stale.
- Future impact: inconsistent metrics across roles, date filters and live edits. Missing amounts must not become invented values.
- Fix: define metric semantics first, then implement DB aggregates by authorized role/time/filter. Count registered files separately from approved quotes. Explicitly distinguish estimated pipeline capacity and actual installed capacity.
- Handle now: display loaded-data fallback/status transparently; avoid interpreting partial metrics as authoritative. Remove fabricated defaults anywhere still present.
- Checklist: [ ] Same definitions across dashboard, business performance, CSV. [ ] Empty result = zero only after successful response. [ ] SQL vs UI totals for each period. [ ] Date boundaries in IST.

## 5. Phase 2 — Remaining synchronization and persistence

### F04 — Refresh reconciliation
- Current code: `src/shared/recordSync.js:createReadTracker/reconcileRows`, `src/context/AppContext.jsx` hydration, periodic sync and manual refresh. Same-ID and empty snapshots now handled in core paths.
- Future impact: a later request can overlap a mutation, logout or account switch. Data must not be overwritten by an older snapshot.
- Fix: enforce shared per-domain request generation and invalidate after every confirmed write, including dealer, hardware and settings mutation paths. Account-specific generation should cover all data fetched during bootstrap. Prefer DB canonical version fields when available rather than repeated JSON serialization for huge lists.
- Handle now: retain existing confirmed snapshot on transient failure, show a retry action, reconcile only valid responses.
- Checklist: [ ] Same IDs changed. [ ] Last item deleted. [ ] Delayed fetch after mutation. [ ] Two concurrent refreshes. [ ] Logout/relogin while loading.

```js
const request = readTracker.begin();
const records = await service.list();
if (readTracker.isCurrent(request)) {
  setRecords(previous => reconcileRows(previous, records));
}
// After a confirmed write:
readTracker.invalidate();
```

Explanation: a new read increments the revision and an accepted mutation invalidates any older read. Apply the guard before state and cache updates. Existing tracker is already available; extend it instead of duplicating implementations.

### F05 — Error vs empty result
- Current code: file and quotation collectors reject incomplete pages; `PortalApp.jsx` includes a retry banner. Some other service read methods still recover to empty/default data.
- Future impact: dashboards may incorrectly appear empty, hide active records or suggest pricing unavailable when the network is temporarily down.
- Fix: standardize `success`, `empty`, `loading`, `stale`, `error` states and distinguish permission, service availability, validation and rate limit errors. Only valid successful response with zero rows clears the list.
- Handle now: keep last verified snapshot for the same account, disable destructive actions that require fresh state, make retry explicit.
- Checklist: [ ] 401/403 handling. [ ] 429 backoff. [ ] 503 retry. [ ] Successful empty list. [ ] Errors visible in remaining catalog/account/report readers.

### F07 — Confirmed writes across all portals
- Current code: core staff, quotation and customer status/timeline saves in `AppContext.jsx` now wait for confirmed database results. Dealer profile, account toggles, pricing and catalog paths still need a method-by-method review.
- Future impact: failed or partially mapped updates can show fake success, persist wrong values after reload or produce misleading audit notes.
- Fix: validate actual schema, submit supported fields, require `result.success`, reconcile returned canonical values, then display success and audit. Check duplicate submissions and partial failures across multiple entity changes.
- Handle now: use existing `requireSaved` helper; do not store password fields in UI records. Review caller awaits and error toasts.
- Checklist: [ ] Dealer profile and settings save mapping. [ ] Dealer status and cap. [ ] Staff account save/delete. [ ] Hardware, BOM, pricing and settings. [ ] Zero-document new lead. [ ] Hard-refresh check for each saved field.

```js
const result = requireSaved(await service.update(id, changes), 'Save failed');
setRecords(previous => previous.map(row => row.id === id ? { ...row, ...result.data } : row));
showSuccess();
```

Explanation: call the server first. Update state with confirmed fields only. Add a try/catch in the invoking form and show the error on rejection; lock the submit button while the request is in flight. If the endpoint does not return a canonical record, refresh that record before claiming its displayed fields are confirmed.

## 6. Phase 3 — Remaining privacy and session verification

### F11 — Confidential data lifecycle
- Current code: `src/utils/cacheManager.js` uses a process-local Map after Phase 3; legacy keys are purged on startup and main records cleared on logout. The change is uncommitted at report creation.
- Future impact: additional components, PWA and legacy helpers could persist sensitive data or show prior-account snapshots.
- Fix: review storage use across components and service worker, preserve only UI preferences and session necessities, keep business data in same-account memory. Ensure late responses are discarded, clear modal/draft state on account switch, and verify document handling end to end.
- Handle now: do not reintroduce persistent quotation, customer, ledger or account payload caches. Keep cache versions and identity lifecycle explicit.
- Checklist: [ ] Browser storage contains no business records. [ ] Logout clears in-memory and preview state. [ ] Reload fetches current DB. [ ] Public share works independently. [ ] PWA cache review.

### F12 — Session separation
- Current code: `src/services/sessionTransport.js`, `authService.js` and backend guards have been updated to use tab-specific transport. Focused local tests passed; deployed controls remain unverified.
- Future impact: stale browser identities and inconsistent access decisions can impair ordinary multi-role use. Authentication must remain reliable during network failures.
- Fix: inventory all service calls and ensure authorized requests use the central transport, validate account status on server, scope data access by trusted identity, clear session after expiry/logout, and handle transient availability without displaying old account data.
- Handle now: test on staging using legitimate admin, staff and dealer accounts. Verify ordinary authorized workflows and account transitions. Treat Redis and DB availability, private storage policies, and actual deployed grants as release gates. Avoid collecting real customer records during testing.
- Checklist: [ ] Three simultaneous tabs. [ ] Logout one tab. [ ] Refresh each tab. [ ] Account suspension reflected. [ ] Browser storage review. [ ] DB grants and document access reviewed. [ ] Commit Phase 3 after build.

## 7. Phase 4 — Business workflow integrity (next execution)

### F08 — Atomic quotation-to-customer-file conversion
- Evidence: `src/components/DealerPortal/ConvertQuotationModal.jsx` around lines 236–253 calls `addCustomerFile` and then `updateQuotation`; `api/quotations.js` also has existing direct-company lead creation logic. `api/_lib/residentialPackage.js` has a separate package conversion.
- Current problem: two independent writes can leave a created file with an unchanged quotation, or retries can produce duplicate/inconsistent relationships.
- Future impact: double files, inconsistent commission and booking reports, wrong status in other tabs, or notification before committed state.
- Fix plan: define one canonical conversion backend operation. Inspect current duplicate links before adding uniqueness. Lock the selected quotation, validate eligibility, use one database transaction for customer file creation and quotation status/link update, record durable activity, return both canonical records. Existing residential conversion uses a unique link; reuse that principle. Preserve documents as optional. Notify after the transaction commits; a notification failure must not undo a successful booking.
- Handle now: await all existing writes and surface partial failure; do not silently report success when one write fails. Use a pending submit indicator. Roll forward using canonical DB linkage after retry. Do not auto-delete customer files as compensation.
- Checklist: [ ] Data audit of existing quotation links and duplicates. [ ] Agree canonical lifecycle statuses. [ ] Transaction and unique linkage. [ ] Retry returns existing conversion. [ ] Optional docs. [ ] Admin, dealer, staff and package entry points. [ ] Reconcile quote/file state after refresh. [ ] Notifications happen once per committed event.

```text
BEGIN TRANSACTION
  Read and lock the eligible quotation.
  Find existing customer file linked to this quotation.
  If already converted, return its canonical record.
  Otherwise create the file and update the quotation booking status.
  Append the committed business event.
COMMIT
Return quotation and customer file together.
```

Explanation: this is a transaction design, not runnable SQL. Locking plus a unique database constraint protects concurrent repeated submissions. The backend must verify the valid workflow and trusted ownership before applying any changes. If the transaction fails, it rolls back both writes. Choose the existing PostgreSQL transaction/RPC pattern after inspecting schema.

### F19 — Cancellation restoration
- Evidence: `api/customer-files.js:restore` around 718–797; cancellation currently records a reason and sets the cancelled stage. Restoration explicitly resets to `LEAD_SOURCED`.
- Current problem: restoration of a previously advanced file may lose its prior operational stage.
- Future impact: repeated site inspection, duplicate operational work or incorrect stage counts. A customer may actually need a fresh survey after long cancellation.
- Fix plan: confirm business policy. Store previous status/stage as cancellation metadata if policy is to restore progress; preserve those values before setting cancelled. Keep the 14-day retention policy and documents as separate concerns. If old metadata is unavailable, use an explicit reviewed fallback and audit it.
- Handle now: retain current Sourced restore behavior until business owner approves alternate behavior. Clearly communicate restoration target before user confirms.
- Checklist: [ ] Approved policy documented. [ ] Existing cancelled files handled safely. [ ] Restore within allowed retention. [ ] Prior stage and reason retained. [ ] Reports and UI updated.

```js
function getRestoreTarget(file) {
  return file.previousStage
    ? { stage: file.previousStage, status: file.previousStatus }
    : { stage: 'LEAD_SOURCED', status: 'Sourced' };
}
```

Explanation: conceptual mapping only. Add fields through a reviewed migration if needed. Validate that previous stage/status is allowed and has not been invalidated by later changes. Never invent a previous state for older rows.

### F20 — Atomic timeline history
- Evidence: `api/customer-files.js` around lines 496, 608, 673, 754, 830 and `AppContext.jsx:addCustomerFileTimelineEvent`.
- Current problem: client sends a reconstructed timeline, and multiple lifecycle handlers read/modify/write JSON history. Concurrent legitimate edits may omit each other's events.
- Future impact: missing historical milestones, inaccurate operation dates, missing audit attribution, and inconsistent Slack updates.
- Fix plan: prefer a normalized append-only event table or transactional DB append using the existing schema. Server assigns timestamp and canonical actor. If using versioned JSON, require expected version and return a conflict so caller reloads safely. Update status/change and event in the same transaction. Ensure event IDs unique and retries idempotent.
- Handle now: maintain a single pending write per file in the UI, await acknowledgement, refresh on conflict, avoid replacing whole timeline from stale UI state.
- Checklist: [ ] Two simultaneous operations retain both events. [ ] Retry does not duplicate events. [ ] Event actor/status consistent. [ ] Audit/notification parity. [ ] History migration preserves existing events.

```text
File event request = { fileId, eventId, expectedVersion, change, notes }
DB operation       = validate state → append event → update entity → increment version
Response           = canonical row and committed event
Conflict           = refresh latest state and ask user to retry explicitly
```

Explanation: this describes a backend contract. Existing timeline consumers can keep their display shape while the storage layer becomes reliable. The event identifier should be stable for a repeated action. A failed event append must not leave a status change committed alone.

### F23 — Residential package conversion parity
- Evidence: `api/_lib/residentialPackage.js` actions `package-create` and `package-convert`, `src/components/AdminPortal/ResidentialPackageQuotes.jsx`, migrations 021–022.
- Current problem: package conversion has its own database write and return contract. It may differ from standard conversion in lead attribution, status, notification and reporting.
- Future impact: package sales missing from normal dashboards, mismatched revenue, or inconsistent customer records.
- Fix: reuse a common conversion contract and transaction boundary. Preserve package quote snapshot, selected brand, quoted amounts and unique linkage. Ensure dealer/staff attribution is canonical and reporting explicitly handles package source. Keep PDF historical amounts immutable.
- Handle now: treat package conversion as valid only after response contains canonical application ID. Avoid creating a secondary customer file from frontend.
- Checklist: [ ] Package same-brand retry stable. [ ] Existing package customer file recognized. [ ] Standard/packaged files appear in reports. [ ] Notification/audit consistency. [ ] No required uploads.

### F25 — Internal and official application identifiers
- Evidence: `src/components/DealerPortal/ConvertQuotationModal.jsx:227` currently constructs a GEDA-style reference using a random value.
- Current problem: internal fabricated reference looks like an actual official registration number.
- Future impact: mistaken claims of registration, administrative reconciliation failures, duplicates, customer confusion.
- Fix: use database-generated internal application ID and separately store nullable verified DISCOM/GEDA registration number with external verification metadata. Show Pending Registration until office confirms official number. Keep historical internal references rather than rewriting production values without review.
- Handle now: label generated reference as internal and do not represent it as an official application number. Preserve user-entered genuine identifiers where present.
- Checklist: [ ] Internal ID assigned by DB. [ ] Official number optional before registration. [ ] Verification authority/date recorded. [ ] Duplicate handling reviewed. [ ] Changes consistent across portals, export and PDFs.

```js
const applicationDisplay = officialReference
  ? { label: 'Official registration', value: officialReference }
  : { label: 'Internal reference', value: internalFileId };
```

Explanation: two distinct identifiers have distinct meanings. An absent official reference must remain absent. Do not derive a government number from a random string or internal file ID.

## 8. Phase 5 — Financial ledger accuracy

### F09 — Preserve financial history
- Evidence: `supabase/migrations/005_dealer_financial_ledger.sql` and `api/ledger.js` deletion path.
- Current problem: historical account/voucher removal may destroy financial evidence. Actual deployed foreign-key behavior requires live schema review.
- Future impact: dues become unreconcilable, historical statements change and commission payouts lose supporting entries.
- Fix: retain dealer identity via account deactivation and ledger references. Use an audited compensating/reversal entry for corrections. Validate reversal linkage, prevent unintended repeated reversals, preserve original amounts and actor metadata. Confirm accounting retention policy before migration.
- Handle now: finance corrections should be reviewed and recorded, with backups and reconciliation before any destructive cleanup. Do not delete historical vouchers as a routine fix.
- Checklist: [ ] FK policy verified. [ ] Reversal schema. [ ] Existing voucher history preserved. [ ] Original and reversal linked. [ ] Account deactivation preserves ledger. [ ] Audit export matches statements.

### F10 — Enforce posting direction and idempotency
- Evidence: `api/ledger.js` POST and ledger migration. Category and debit/credit type are separate fields.
- Current problem: business category-to-direction mapping needs centralized validation. Retry can generate a new voucher.
- Future impact: receivable treated as payable, repeated payment posting, incorrect commission balance and unpredictable accounting.
- Fix: finance team approves category rules for kit billing, collections, commission accrual, payout, registration and adjustment. Enforce mapping on backend and DB where practical. Assign idempotency key per posting and unique voucher reference. Validate amount/currency, date, dealer and related file. For manual adjustments require reason and accountable approval.
- Handle now: compare voucher category/type against intended transaction and review statement before approving. Use existing status/error handling.
- Checklist: [ ] Accounting matrix approved. [ ] Positive finite money values. [ ] Duplicate retry stable. [ ] Linked file validated. [ ] Reversal rules. [ ] Finance verification.

```text
Voucher request: dealerId, category, direction, amount, eventDate, reference, requestId.
Validate: category is configured and direction matches approved accounting rules.
Persist: insert with unique requestId; on duplicate return canonical existing voucher.
Reversal: new linked correction voucher, preserving the original record.
```

Explanation: this is a posting contract. The accounting direction for each business event must be approved, stored in configuration or enforced as an invariant, and covered by regression tests. Do not guess the business policy just to satisfy a test.

### F13 — Separate gross dues and payables
- Current code: `api/ledger.js` PostgreSQL window now partitions running balances per dealer. Overall net total may conceal multiple positive and negative balances.
- Future impact: cashflow planning underestimates collection requirements and commission obligations.
- Fix: aggregate each dealer independently, then sum positive balances as gross receivable and absolute negative balances as gross payable. Display net separately. Compute using precise numeric DB types; use consistent date boundaries.
- Handle now: inspect individual dealer statements and distinguish company-wide net from outstanding gross amounts.
- Checklist: [ ] Dealer A owes ₹100 and dealer B is owed ₹70 → receivable ₹100, payable ₹70, net ₹30. [ ] No double counting. [ ] Opening balance with date filter. [ ] Reversal reconciliation.

```sql
-- Read-only aggregate example (adjust names to the deployed schema).
WITH balances AS (
  SELECT dealer_id, SUM(CASE WHEN entry_type = 'DEBIT' THEN amount ELSE -amount END) AS balance
  FROM public.dealer_ledger_entries
  GROUP BY dealer_id
)
SELECT COALESCE(SUM(GREATEST(balance, 0)), 0) AS receivable,
       COALESCE(SUM(GREATEST(-balance, 0)), 0) AS payable,
       COALESCE(SUM(balance), 0) AS net
FROM balances;
```

Explanation: sum by dealer first, then split positive and negative balances. This is a read-only administrator reconciliation example. Integrate it in the authorized backend, apply chosen reporting scope and reconcile with real database totals in the intended environment.

## 9. Phase 6 — Pricing, GST and subsidy

### F14 — Pricing source and version
- Evidence: `api/quotations.js` server calculation sections for freight, installation and margin; `PricingMaster.jsx`, `DealerCustomPricingMatrix.jsx`, `pricingService.js`.
- Current problem: fallback constants can conflict with configured prices and dealer agreements.
- Future impact: quote totals, PDF and receivable differ; staff may accidentally issue outdated offers.
- Fix: define precedence (global → tier → dealer override → approved adjustment), active/effective dates, applicability, and versioned immutable quotation snapshot. Resolve settings on server, fail visibly if required rate absent. Provide dynamic settings controls.
- Handle now: verify rate source and quotation preview before issue; avoid editing already-issued quote snapshots silently.
- Checklist: [ ] Rate precedence approved. [ ] Config table/schema. [ ] Quote reuse retains snapshot. [ ] Freight/installation defaults replaced. [ ] Admin, dealer, staff, PDF parity.

### F15 — Module quantity and actual capacity
- Evidence: `src/shared/pricing/calculations.js:isPanelWattageCompatible/getPanelQuantityForCapacity`.
- Current problem: compatibility allows nominal variance and module count can diverge from actual capacity.
- Future impact: mismatched material requirement, installation size, energy calculation, and expected eligible subsidy.
- Fix: distinguish nominal package kW and actual total Wp. Approve allowed tolerance and integer quantity rules. Calculate actual capacity from selected module count × rated power. Use same server validation and PDF values; record nominal package label separately.
- Handle now: display actual Wp/kW, validate count before generating final quote and explicitly identify allowed variance.
- Checklist: [ ] Integer positive count. [ ] Actual Wp correct. [ ] Tolerance policy approved. [ ] Catalog brands/wattage dynamically loaded. [ ] Zero/invalid inputs rejected.

```js
function actualCapacityKw(modules, wattage) {
  if (!Number.isInteger(modules) || modules <= 0 || !Number.isFinite(wattage) || wattage <= 0) {
    throw new Error('Invalid solar module selection');
  }
  return modules * wattage / 1000;
}
```

Explanation: this only computes actual installed nominal rating from valid hardware quantities. Package compatibility and scheme eligibility remain explicit separate business rules. Do not round the capacity prematurely before validating module selection.

### F16 — Currency precision
- Evidence: `calculations.js:calcPanelCost/calcItemGST/calcBOMTotals`.
- Current problem: intermediate integer-rupee rounding loses fractional INR values.
- Future impact: discount, GST, subtotal and PDF totals differ by accumulated rupees, making ledger reconciliation harder.
- Fix: use integer paise or database NUMERIC with documented rounding boundary. Convert once at input/output. Define line-level tax rounding and split rounding. Validate values as finite, positive where applicable. Store calculation snapshot and reconcile all displayed and persisted totals.
- Handle now: avoid intermediate display rounding feeding back into calculations. Keep precision until agreed accounting rounding point.
- Checklist: [ ] Fractional prices. [ ] Multiple lines. [ ] Discount before/after tax policy confirmed. [ ] Round-trip through DB/PDF. [ ] Totals sum exactly.

```js
// Example when values have already been validated and normalized to paise.
const subtotalPaise = lines.reduce((sum, line) => sum + line.amountPaise, 0);
const totalPaise = subtotalPaise + taxPaise - discountPaise;
const displayRupees = (totalPaise / 100).toFixed(2);
```

Explanation: calculate with a consistent currency unit. Tax/discount must use the approved order of operations. For very large values and fractional quantity/rate inputs, choose precise decimal or database NUMERIC rather than relying on unsafe JavaScript number arithmetic.

### F17 — GST breakdown
- Current problem: configurable rates are aggregated into fixed buckets in `calcBOMTotals`.
- Future impact: new supported rates can change gross amount without appearing correctly in summary tax rows.
- Fix: aggregate by actual configured rate, calculate total tax from line amounts and ensure the displayed summary equals line sums. Preserve HSN/item classification if required by approved accounting policy. Verify applicable tax rules with finance team before release.
- Handle now: inspect every rate in the configured catalog and compare breakdown line sums. Do not invent current statutory rates.
- Checklist: [ ] Multiple rates. [ ] Existing rates remain supported. [ ] New configured rate appears. [ ] Zero/exempt cases. [ ] CGST/SGST/IGST handling approved and reconciled.

```js
const taxByRate = new Map();
for (const line of taxedLines) {
  taxByRate.set(line.rate, (taxByRate.get(line.rate) ?? 0) + line.taxPaise);
}
const taxPaise = [...taxByRate.values()].reduce((sum, amount) => sum + amount, 0);
```

Explanation: grouped tax totals follow the actual rates used by calculated lines; the summary and final amount share the same totals. This does not determine which statutory rates apply.

### F18 — EMI, savings and payback
- Current problem: `calculateSavingsAndPayback` and `calcEMI` need validated tariff, tenure, repayment inputs and finite output checks.
- Future impact: inaccurate sales promises, infinite payback, NaN in PDFs or misleading estimated savings.
- Fix: validate principal, annual interest, tenure and tariff; handle a valid zero-interest term correctly; return an explicit unavailable state for nonpositive savings or invalid required input. Distinguish projections from financial commitments.
- Handle now: omit invalid metrics from PDF and explain which required figure is missing. Do not substitute invented yield/tariff.
- Checklist: [ ] Zero-interest case. [ ] Missing tariff. [ ] Zero savings. [ ] Invalid tenure. [ ] Nonfinite output blocked. [ ] Estimator and PDF consistent.

### F22 — Dynamic residential package options
- Evidence: `api/_lib/residentialPackage.js`, migrations 021–022 and `ResidentialPackageQuotes.jsx`.
- Current problem: one package identifier and hardcoded brand fields constrain future configurations.
- Future impact: new brands/capacities require code changes, potentially break historical quotes or produce mismatched comparisons.
- Fix: confirm whether package expansion is planned. If yes, introduce package header, brand option, effective dates and line-item data. Preserve existing package IDs and quote snapshots. Admin can manage prices, subsidy options and BOM without deploy. Do not alter historical price snapshots.
- Handle now: maintain current package configuration as the approved active offer and audit overrides. Do not add brands without business approval.
- Checklist: [ ] Business scope confirmed. [ ] Schema migration/backfill. [ ] Admin controls. [ ] Dynamic package selection. [ ] Existing quote/PDF output preserved.

### F30 — Catalog version and cache freshness
- Evidence: `api/catalog.js` cache-aside functions; quotation calculation caches; pricing and hardware mutation services.
- Current problem: several catalog keys use long TTL; changes made outside normal application can remain stale.
- Future impact: inconsistent quote calculation, different pricing in different tabs and old catalog items after update.
- Fix: centralize cache key/version definitions, invalidate relevant data only after confirmed database writes, and carry a pricing version on each quote. Ensure reads remain DB-authoritative and there is a visible fresh-data status. Consider short TTL for volatile settings after measuring.
- Handle now: explicitly refresh confirmed catalog after pricing updates and verify a newly generated quote against live configuration.
- Checklist: [ ] Relevant keys invalidated. [ ] New quote uses updated price. [ ] Historical stored quote unchanged. [ ] Cache failure does not silently change price. [ ] Clear version metrics.

## 10. Phase 7 — Performance and operational cleanup

### F21 — Residential history pagination
- Current problem: `package-list` reads full quote snapshots in `api/_lib/residentialPackage.js`.
- Future impact: slow lists, memory waste and heavy JSON history responses.
- Fix: projected list query with count, stable ordering, page/search filters and detail endpoint. Preserve snapshot for PDF generation.
- Handle now: measure size and load time; keep full export independent.
- Checklist: [ ] All quote history reachable. [ ] 4,000 synthetic rows on staging. [ ] Detail opens exact saved snapshot. [ ] Page change does not fetch unrelated details.

### F24 — Vendor registry DB persistence
- Current problem: `src/services/n8nSolarRadarService.js` stores custom vendor registry in browser local storage. Actual feature reachability should be checked.
- Future impact: vendors disappear on clear/reload or differ across devices; unverified data may become misleading business leads.
- Fix: if feature is active, create a vendor registry with unique identity, source URL, verified fields, source timestamp and ownership. Add CRUD APIs and role-appropriate management. Reuse existing dynamic categories where needed. Handle missing phone/website explicitly.
- Handle now: avoid treating cached vendors as saved DB records. Do not fabricate identities, phones, locations or lead details. Validate GPS source and manual pin behavior.
- Checklist: [ ] Reachability confirmed. [ ] Schema/API. [ ] Deduplication. [ ] Genuine source provenance. [ ] Hard-refresh and cross-device persistence.

### F26 — Retention cleanup reliability
- Evidence: `api/_cron/purge-trash.js` reads expired rows and associated object paths.
- Current problem: unbounded processing and independent object/DB operations may leave partially processed records.
- Future impact: stuck cleanup backlog, orphaned storage objects, unexpected purges or timeout failure.
- Fix: bounded ordered batches, explicit retryable cleanup state, retention cutoff and idempotency. Keep eligible records until deletion confirmation per approved retention policy. Track job progress and failures without disclosing private document names in ordinary logs.
- Handle now: audit backlog using read-only counts. Do not manually purge production records as part of testing. Verify scheduled execution and backup/restore policy.
- Checklist: [ ] Dry-run count. [ ] Bounded batch size. [ ] Retry after partial object failure. [ ] Correct cutoff under concurrent restoration. [ ] Operational metrics.

```text
1. Select an ordered bounded batch of eligible cleanup records.
2. Claim each record using the existing job/transaction coordination mechanism.
3. Perform eligible cleanup with durable progress tracking.
4. Record completion or retryable failure and release the claim.
5. Repeat until batch/time budget is reached; resume next scheduled run.
```

Explanation: cleanup must be resumable and recoverable. A scheduled process should not spin indefinitely or permanently finish an incomplete operation. Test retention windows on synthetic staging data and preserve the approved deletion semantics.

### F27 — Role-specific startup
- Evidence: `AppContext.jsx:hydrateAllFromSupabase` still launches a broad set of services in parallel.
- Current problem: global startup loads many domains before user visits them.
- Future impact: increased API and DB calls, slow mobile first paint, role-unnecessary data transfers.
- Fix: after verified session load essential dashboard summary and permitted settings, then load route-owned data on demand. Reuse page APIs. Deduplicate in-flight queries and abort superseded requests. Keep public quotation path independently functional.
- Handle now: measure network waterfall and response sizes before changing request grouping.
- Checklist: [ ] Admin/dealer/staff boot measured. [ ] No unnecessary directory/document data downloaded. [ ] Role-specific route data. [ ] Refresh and deep links intact.

### F28 — Polling, focus, and invalidation
- Current code: Phase 2 added active/in-flight guard; `AppContext.jsx` still polls periodically and listens for focus/broadcast events.
- Future impact: many sessions multiply full-feed requests. A mutation during in-flight fetch may require another refresh.
- Fix: one in-flight request per domain/identity, coalesce invalidation, queue a follow-up when needed, use revision or targeted change notification. Backoff on transient errors. Focus refresh should respect last successful freshness, and hidden tabs should avoid excessive polling.
- Handle now: use actual request counts and session workloads to tune interval. Ensure data refresh remains correct during cross-tab operations.
- Checklist: [ ] No request storm. [ ] Mutations not lost while sync active. [ ] Background/visibility behavior. [ ] 429 backoff. [ ] 200 dealer workload modeled ethically on staging.

### F29 — Context render overhead
- Evidence: `AppContext.jsx` broad context provider and numerous consumers.
- Current problem: unrelated state updates may rerender large pages and recompute expensive lists.
- Future impact: sluggish interaction when customer, quote and catalog volumes grow.
- Fix: profile first with React Profiler and browser Performance. Split data by domain when measurements justify it, preserve stable callbacks, memoize only expensive derived state and virtualize/paginate large tables. Avoid unnecessary abstraction.
- Handle now: keep existing UI behavior and list pagination; measure render counts and interaction durations.
- Checklist: [ ] Baseline profile. [ ] Hot component identified. [ ] Domain boundaries verified. [ ] No state leakage or stale views. [ ] Compare before/after render duration.

### F33 — JavaScript bundle and mobile performance
- Evidence: original build measurements included main index ~715.81 kB, PDF vendor ~594.96 kB, Three.js ~556.31 kB. Current builds differ; measure again.
- Current problem: heavy chunks may slow cold loads when fetched/parsed on initial routes.
- Future impact: slower portal boot, high memory on lower-end phones and service-worker cache overhead.
- Fix: route-level network waterfall, lazy-load PDF/3D/OCR features at actual use, inspect manual chunks, reduce large assets where appropriate. Measure gzip and actual network payloads as separate metrics.
- Handle now: avoid removing necessary features or dependencies simply due to raw bundle size.
- Checklist: [ ] Cold/warm route benchmarks. [ ] LCP/INP and memory baseline. [ ] PDF and 3D still work. [ ] Compare actual transferred bytes. [ ] Service-worker update path validated.

## 11. Phase 8 — Release readiness

### F31 — Deployment gates
- Evidence: `.github/workflows/ci.yml`, Vercel configuration, branch rules. CI checks exist; actual deployment gate has not been confirmed.
- Current problem: deployments can run independently of passing build/test checks according to repository documentation.
- Future impact: broken or incompatible release can reach production before checks finish.
- Fix: require branch checks, reviewed migration application in staging, explicit environment promotion and rollback procedure. Verify deployment configuration without changing production until authorized.
- Handle now: all changes stay on `sumit-updates`; do not push `main`. Build before staging/commit.
- Checklist: [ ] CI mandatory checks verified. [ ] Staging deployment. [ ] Migration parity. [ ] Rollback procedure. [ ] User-approved production promotion.

### F32 — Migration entry point
- Evidence: `package.json:scripts.migrate` originally references a missing `scripts/run_migrations.js`; actual scripts include `run_all_migrations.mjs` and `runMigration.mjs`.
- Current problem: migration workflow can fail or execute inconsistent script order.
- Future impact: app deployed against wrong schema, repeated migration failures, staging/production drift.
- Fix: inspect existing migration runners, select canonical implementation with environment targeting, applied-version tracking, transaction/error handling and duplicate filename review. Verify all prior migrations have been applied to intended environment before new code depends on them. Keep DB schema changes in version control.
- Handle now: run only reviewed read-only checks and authorized migrations against explicitly selected environment.
- Checklist: [ ] Canonical script exists. [ ] Dry-run or migration listing verified. [ ] Dependency order validated. [ ] Duplicate migration numbering reviewed. [ ] Staging and production parity verified.

## 12. Business decisions required before implementation

| Decision | Owner | Why needed | Status |
|---|---|---|---|
| Cancellation restores prior stage vs restarts at Sourced | Operations | F19 | [ ] |
| Quote booking states and approval/version rules | Sales/Operations | F08/F23 | [ ] |
| Kit-based dealer freight, registration and installation responsibility | Finance/Sales | F14 | [ ] |
| Commission accrual, cancellation reversal and payout policy | Finance | F09/F10/F13 | [ ] |
| Discount, tax and currency rounding order | Finance | F16/F17 | [ ] |
| Nominal vs actual system capacity tolerance | Engineering/Sales | F15 | [ ] |
| Subsidy eligibility and effective rates | Business/official policy review | F14/F18/F22 | [ ] |
| Residential package expansion and brand management | Product/Sales | F22 | [ ] |
| Data retention and financial historical preservation | Operations/Finance | F09/F26 | [ ] |
| Dealer profile fields and permissions across portals | Product/Admin | F07/F12 | [ ] |

Do not guess policy values. The audit implementation should preserve existing valid workflows until the business decision is documented. Verify official subsidy/tax rules before changing rates.

## 13. Cross-cutting verification and execution checklist

- [ ] Read `AGENTS.md`, `PROJECT_RULEBOOK.md` and relevant existing migration before each task.
- [ ] Check branch `sumit-updates` and working tree; preserve unrelated changes.
- [ ] Run schema read-only inspection in staging. Previous live check returned `ENOTFOUND`; reconnect using the authorized local environment.
- [ ] Validate actual Supabase row ceiling, table constraints and indexes; measure query plans for normal business queries.
- [ ] Scope each change across all applicable admin/dealer/staff UI entry points, backend service and database schema.
- [ ] Verify zero-document lead and quote creation.
- [ ] Verify each edit survives hard refresh, server error is visible, and failed writes never show success.
- [ ] Verify anonymous grants, role access and private document handling defensively in authorized staging accounts.
- [ ] Verify normal PDF creation/preview, public share, customer file conversion, ledger and audit notifications.
- [ ] Check mobile layouts at 360px, 390px, 768px and desktop; touch targets, text truncation and usability.
- [ ] Run complete `npm test`, resolve failures, and run `npm run build` with zero errors.
- [ ] Verify tested changes and stage only intended files. Commit on `sumit-updates`.
- [ ] Review staging metrics and database reconciliation before production release.

```powershell
Set-Location 'D:\Repo\Sunvine-CRM\Sunvine-CRM'
git status --short --branch
git diff --check
node --test --test-force-exit src/utils/__tests__/paginationCompleteness.test.js src/utils/__tests__/recordSync.test.js src/utils/__tests__/sessionTransport.test.js src/utils/__tests__/c2-services.test.js
npm test
npm run build
git diff --stat
```

Explanation: the first commands confirm repository and diff hygiene; the focused suite covers previous implementations, then the complete suite and production build verify wider compatibility. The Node flag is supported by the observed Node 24 runtime. The build must finish successfully before staging. Review test results rather than treating a successful later command as proof every earlier command passed.

## 14. Completion definition

Every finding is finished only when its code, business rule, verification evidence and environment status are documented. Record date, exact commit, changed files, tests, actual observed results and remaining risks. Do not mark a pending migration as applied or a mocked test as production proof.

| Finding | Branch/commit | Test evidence | Live/staging evidence | Owner | Closed date |
|---|---|---|---|---|---|
| F08 (example tracker) | Pending | Pending | Pending | Assigned later | — |

## 15. Implementation sequence

1. Finish and commit current Phase 3 changes after reviewing live behavior.
2. Execute F08, F20, F23 and F25 as coherent workflow work; agree F19 restoration policy before changing semantics.
3. Finance Phase 5, including retained ledger history, correct voucher posting and gross balances.
4. Pricing Phase 6, supported by approved policy decisions and quote snapshot parity.
5. Resolve remaining Phase 1 on-demand APIs and Phase 7 performance work together as appropriate so pagination reduces actual network cost.
6. Run Phase 8 release verification on staging and document every remaining gate.

**Current conclusion:** The original audit findings remain the authoritative backlog. Phase 2 was committed and Phase 3 is locally implemented, with five major phases awaiting implementation and residual work in earlier phases. Use this file to track closure individually.
