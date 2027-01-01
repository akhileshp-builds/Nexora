# Phase 20 release assessment

**NO-GO for production. Hosted staging acceptance is pending.** The repository is ready for a controlled staging rehearsal once infrastructure is available. No production deployment, external invitation or real data migration was performed.

## Local evidence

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
