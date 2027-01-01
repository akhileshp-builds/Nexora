# Phase 20 release assessment

**NO-GO for production. Hosted staging acceptance is pending.** The repository is ready for a controlled staging rehearsal once infrastructure is available. No production deployment, external invitation or real data migration was performed.

## Independent phase review

**CONDITIONAL PASS for Phase 20.** Production remains blocked by the outstanding gates below.

The isolated rerun passed 82 of 82 tests in 21 files (49.08 seconds). The parallel attempt had seven suite setup failures when MongoDB startup timed out, leaving 48 passed and 34 skipped. The first guarded browser login timed out. After preserving original request headers the four roles passed with a synthetic bypass value. No live redirect or Vercel protection test was conducted. Concurrent seeding, replay and report checks passed. The authenticated journey, three public smoke checks and six viewport/theme combinations passed. Prettier, ESLint, production build and production dependency audit passed with zero reported production vulnerabilities. The readiness unit test uses mocked database and monitoring dependencies. The local server also denied anonymous readiness access.

Reviewed ddce2b3 against 9fc4e20 and applied the working tree corrections below. The release tooling stays in the Next.js monolith with Node operator scripts, a thin protected route and server-only configuration, migration and telemetry utilities. No UI changes, new packages, lockfile changes, TypeScript sources or file removals. Loading and empty states are unchanged. Existing browser checks sample layout, keyboard focus, Escape and theme persistence. They do not certify accessibility throughout the application.

### Findings and fixes

- Medium — the browser smoke runner used a header override that could follow redirects. The guarded request now disables automatic forwarding and blocks cross-origin Location responses. Test with synthetic credentials only. No actual disclosure was observed.
- Low — duplicate DSN validation in server configuration and monitoring could drift. Both now share one pattern. Monitoring tests intercept fetch.
- Low — the bootstrap instructions contradicted the unique partial owner index. Corrected the retry and conflict guidance. Bootstrap still requires a trusted operator.
- Coverage — added readiness assertions for authorization before database access, generic failure, success and cache policy. The release rehearsal now races two seed requests, checks one committed result and four accounts, then repeats the seed.

### Database impact

The migration creates declared indexes, updates the permission and role catalog and records revision 020-indexes-catalog. Staging alone can write the synthetic workspace and fixture marker. Unique keys and a transaction prevent duplicate committed fixtures. Serialize migrations externally. No destructive index synchronization, backfill or production data action. The review adds no schema changes.

### Files created during Phase 20

- `docs/ONBOARDING.md`
- `docs/UAT.md`
- `docs/phases/PHASE_20_RELEASE_ASSESSMENT.md`
- `scripts/migrate.js`
- `scripts/release.js`
- `scripts/seed-staging.js`
- `scripts/uat.js`
- `src/app/api/internal/readiness/route.js`
- `src/server/db/release.js`
- `src/server/env/release.js`
- `src/server/logging/monitor.js`
- `tests/ci.mjs`
- `tests/release-local.mjs`
- `tests/staging-smoke.mjs`
- `tests/unit/release.test.js`

### Existing files changed during Phase 20

- `.env.example`
- `.github/workflows/checks.yml`
- `README.md`
- `docs/CHANGELOG.md`
- `docs/DEPLOYMENT.md`
- `docs/SECURITY.md`
- `package.json`
- `scripts/bootstrap-owner.js`
- `scripts/scan-chat-files.js`
- `src/features/identity/server/models/user.model.js`
- `src/features/realtime/server/worker.js`
- `src/features/resources/server/sheet.model.js`
- `src/features/workspaces/server/models/workspace.model.js`
- `src/instrumentation.js`
- `src/server/env/config.js`
- `src/server/http/response.js`

### Review edits

Updated this assessment, docs/DEPLOYMENT.md, src/server/env/release.js, src/server/logging/monitor.js, tests/release-local.mjs, tests/staging-smoke.mjs and tests/unit/release.test.js.

## Original local evidence

Tests used a clean source copy on Windows, Node 24.13.1, disposable MongoDB 7.0.14 replica sets, a Next.js 16.5.3 production build and local Edge. The local server used development environment targeting. No live credentials were required.

| Gate | Result |
| --- | --- |
| Prettier and ESLint with zero warnings allowed | Passed |
| npm audit production dependency tree | 0 reported vulnerabilities |
| Final Vitest run with database enabled | 81 passed, 0 failed across 21 files in 90.95 seconds |
| Production build | Passed |
| Database rehearsal | Missing revision rejected, migration applied twice, index verification and snapshot read passed. Production seed refused and staging replay preserved records |
| Four independent logins | Admin, Manager, Member and Viewer passed. Anonymous readiness returned 403 |
| Report reconciliation | 5,400,000 active milliseconds in persisted intervals. Admin and Member reports both returned 1.5 active hours and 0.5 paused hours |
| Authenticated browser journey | Passed, including time tracking, checkout summary, reports, CSRF, sign-out and revoked session denial |
| Public browser checks | Home, health, missing page and all six viewport/theme combinations passed |

The initial run had one transaction test exceed five seconds under parallel load. A repeat passed and the final CI runner allows 20 seconds per test. No assertions were removed. Index verification initially flagged the nonunique Sheet index because MongoDB omits explicit false. The schema now omits that redundant flag and keeps both unique child indexes. The workspace locator also accounts for the visible arrow.

## Outstanding release gates

1. Operations must provision the two segregated targets, protected deployment URLs and operator credentials in the [runbook](../DEPLOYMENT.md). No staging endpoint or service access was available in the runner. Confirm the hosted GitHub verify job passes and require it in branch protection.
2. Execute the migration and release check against staging Atlas. Verify authenticated readiness, DNS, HTTPS, live Resend owner delivery and activation, scoped Ably subscriptions, cron dispatch, R2 quarantine and scanner, Sentry ingestion and alert delivery. Mocked monitoring and local browser fallback cannot establish those results.
3. Run the [staging checklist](../UAT.md) with separate accounts. Reconcile live tracking and report totals, check access denials and obtain role sign-offs. Rehearse independent object recovery, database restore and application rollback. Record D8 targets and timings.
4. Reassess the exact candidate SHA with operations and security. Production requires separate explicit approval. No production data import is included.
