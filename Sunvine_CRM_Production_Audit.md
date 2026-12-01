# Sunvine CRM Production Readiness Review
1 December 2026 | main | 15b6b0d

## Verdict
High-priority risks to data completeness, ledger accuracy and cross-portal consistency. Source-based review of core workflows, migrations, pricing, deployment and performance. 185 tracked source/API files in repository inventory. Production build passed (8.33s). Full test completion, live schema, actual row counts and browser results remain unverified. No application code or production data changed.

## Findings
| Priority | Evidence | Issue and impact | Correction |
|---|---|---|---|
| High | AppContext.jsx:871,1024; quotationService.js:117–148; api/quotations.js:1199–1234 | Quotes limited to 100; older records invisible | Server pagination and search |
| High | customerFileService.js:10–28; api/customer-files.js:228–267 | Customer files first page only | Paginate all views and server aggregates |
| High | api/ledger.js:49–88 | Unpaged ledger may truncate at configured Supabase row ceiling, distorting balances | SQL sums, paginated entries |
| High | BusinessPerformance.jsx:55–160 | Reports derive metrics from incomplete feeds | SQL aggregates |
| High | AppContext.jsx:1044–1065 | Same-ID edits and empty results ignored during refresh | Version reconciliation and empty-state handling |
| High | customerFileService.js:29–61,117–119 | Read failures may look like empty data | Typed errors and retry |
| High | AppContext.jsx:1600–1640 | Staff optimistic saves survive failed requests; activity history may misrepresent result | Confirm persistence and rollback |
| High | ConvertQuotationModal.jsx:236–253 | File creation and quotation booking separate; update unawaited | Atomic idempotent conversion |
| High | supabase/migrations/005_dealer_financial_ledger.sql; api/ledger.js DELETE | Ledger deletion undermines account history | Retain records, reversal vouchers and account deactivation |
| High | api/ledger.js POST; ledger schema | Category and entry direction independently validated | Enforce accounting mapping and retry uniqueness |
| High | cacheManager.js:16–39; AppContext.jsx:654,838 | Persistent business cache conflicts with live-data and confidentiality rules | Identity-scoped memory and refresh |
| High | authService.js:66–76; AppContext.jsx:248–282,700 | Session management inconsistent with tab isolation goal | Unified session transport and role-isolation tests |
| Medium | api/ledger.js:45–81 | All-dealer running balance combines distinct accounts | Per-dealer balances and separate gross dues/payables |
| Medium | api/quotations.js:105–125,574–582,598–657 | Hardcoded freight, installation and margin defaults | Versioned editable pricing |
| Medium | src/shared/pricing/calculations.js: isPanelWattageCompatible, getPanelQuantityForCapacity | Nominal ±18% tolerance conflicts with exact-match documentation | Canonical actual capacity and integer module policy |
| Medium | calculations.js: calcPanelCost, calcItemGST, calcBOMTotals | Intermediate integer-rupee rounding | Integer paise, reconciliation fixtures |
| Medium | calculations.js: calcBOMTotals | Configurable GST rates but fixed aggregation buckets | Aggregate by actual rate |
| Medium | calculations.js: calculateSavingsAndPayback, calcEMI | Invalid tenure/tariff may produce nonfinite estimates | Validate bounds |
| Medium | api/customer-files.js:749–761 | Restored cancelled files reset to Sourced | Confirm policy, preserve previous stage if appropriate |
| Medium | api/customer-files.js:495,662–693,721–774 | Concurrent timeline writes risk lost events | Atomic append/version check |
| Medium | api/_lib/residentialPackage.js:16–18 | Full unpaginated package history | Paginate summaries |
| Medium | residentialPackage.js:5–7; migration 021 | One fixed package and two brands | Dynamic package management if expansion intended |
| Medium | residentialPackage.js package-convert | Separate conversion path requires attribution/audit/report parity verification | Shared workflow contract |
| Medium | n8nSolarRadarService.js:452–477,740 | Vendor registration browser-only; active reachability unverified | Database registry |
| Medium | ConvertQuotationModal.jsx:227 | Synthetic GEDA-style application reference | Separate internal ID from official verified ID |
| Medium | api/_cron/purge-trash.js:57,77 | Unpaginated retention cleanup | Bounded retryable batches |
| Medium | AppContext.jsx:843–879 | 16 parallel startup requests | Role-based bootstrap/lazy loading |
| Medium | AppContext.jsx:1022–1039,1128–1166 | 3 requests every 120s plus focus events | Deduplication and scoped invalidation |
| Medium | AppContext.jsx:3441–3705 | Broad context potentially rerenders consumers | Profile and split domains |
| Medium | api/catalog.js:33,116,131,152,163,174,202 | Cache TTL 6–24h can leave DB edits stale | Versioning and invalidation |
| Medium | .github/workflows/ci.yml | CI and deployment run independently per comment | Verify required release checks |
| Low | package.json scripts.migrate | References untracked scripts/run_migrations.js | Canonical migration command |
| Low | Vite build | Large JS chunks | Measure route waterfall, defer heavyweight features |

## Measured build
Main index 715.81 kB (170.42 gzip), CreateQuotation 648.99 (98.93), PDF 594.96 (177.47), Three 556.31 (141.41), PricingMaster 343.36 (40.92), AdminSettings 318.85 (35.90), React vendor 313.91 (96.61). PWA precache 23 entries, 1060.41 KiB. These are build sizes, actual cold load and interaction latency require profiling.

## Business rules to reconcile
- Kit dealers: charge ownership for freight, registration, installation, hardware.
- Commission dealers: accrual milestone, payable amount, payout and reversal after cancellation.
- Pricing precedence: global, tier, dealer override, authorized discount and immutable quote snapshot.
- Subsidy: verify current eligibility and effective rates, central/state components and expected post-subsidy cost versus actual payment.
- Lifecycle: one canonical set of statuses, valid conversion and restoration, historical approved prices.
- Documents: verify every portal can create leads and quotes with zero uploads.
- Security: defensive review of authenticated service transport, role scoping, private documents, database grants, session revocation, audit retention. Deployed controls remain unverified.
- Geolocation: hook tracks location source and 35m threshold; verify manual pin and stale request ordering.
- Dynamic options: pricing and package choices must be editable without changes to code.

## Prioritized implementation
| Phase | Scope | Acceptance |
|---|---|---|
| 1 | Pagination and aggregates | Correct results at 0,100,101,1000,1001,4000 rows; full ledger totals |
| 2 | State and persistence | Same-ID edits and empty data reconcile, failed saves visible |
| 3 | Session isolation and privacy | Independent admin, dealer and staff sessions and scoped state |
| 4 | Workflow consistency | Atomic idempotent conversion, durable timelines and distinct identifiers |
| 5 | Accounting | Retained vouchers, reversal events, per-dealer and gross totals |
| 6 | Pricing | PDF/preview/database totals reconcile, dynamic settings and valid amounts |
| 7 | Performance | Measured request, payload and rendering reductions |
| 8 | Release verification | Staging migration parity, test/build pass, browser UX and access matrix |

Estimated effort roughly 30–60 engineering hours, dependent on schema and business policy, excluding production rollout. Work on sumit-updates.

## Limitations and next validation
This is a targeted static audit, not exhaustive line-by-line verification. Confirm actual Supabase row limits, constraints, migration history, indexes, query plans, dependency advisory status and production deployment settings. Test with staging accounts and synthetic non-sensitive data, verify all touchpoints and responsive 360–1920px layouts. No live database changes or production testing performed. Positive foundations include existing API pagination, shared pricing engine, atomic residential package pricing snapshots and unique package conversion linkage, confirmed DB-first normal file creation and CI checks.

