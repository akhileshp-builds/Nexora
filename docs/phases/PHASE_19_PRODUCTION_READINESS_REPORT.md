# Phase 19 production readiness

Reviewed 2027-01-01 against commit `67a8fa7`. Local release checks passed with isolated fixtures. Production capacity, live provider reliability and existing database health remain unverified. No production connection, deployment, destructive migration, dependency change or shared private-data cache was introduced.

## Measurements

| Measure | Baseline | Phase 19 | Difference |
| --- | ---: | ---: | ---: |
| Dashboard JS decoded bytes | 1,170,027 | 945,650 | −19.2% |
| Dashboard JS resource entries | 18 | 20 | +2 |
| Dashboard HTML decoded bytes | 49,874 | 50,567 | +693 |
| API resource entries in sample window | 7 | 6 | −1 |
| Settings page workspace loader database operations | 9 | 4 | −55.6% |
| Settings loader serialized bytes | 3,260 | 554 | −83.0% |
| Full inbox database operations | 89 | 8 | −91.0% |
| Full inbox serialized bytes | 12,352 | 12,352 | unchanged |

The browser observations are single local samples. In separate production builds, the authenticated Edge fixture created a synthetic owner and opened the empty workspace dashboard. After reload, the probe waited for Active Projects and the profile button, then sampled Navigation and Resource Timing after two seconds. JavaScript totals sum decodedBodySize for Next static JS resources. The change defers parsing at the cost of additional chunks. These are not wire bytes, cold-start benchmarks, field Core Web Vitals or a latency guarantee. API entry counts include polling and can vary with scheduling.

The database probe used Mongoose debug callbacks counting method names only, with initialized indexes and model setup outside each sample. It measured dashboard(workspace, owner, "settings") and the full listNotifications call against a disposable replica set. One visible and one inaccessible private project each had a 2,000-character description. Of 41 notifications, 40 referenced the visible project. The API returned 40. Baseline and optimized probes used equivalent seeded data. The figures count service operations rather than driver round trips. They exclude the independent account settings endpoint. Query budgets and access revocation are covered by `tests/integration/production-reads.test.js`.

## Changes

### Routing, rendering and data transfer

- The authenticated App Router page remains dynamic and server-rendered. It selects a workspace read shape based on the view. Settings and other lightweight screens skip the roster, invitations, security log and task aggregation. Time tracking loads names without directory email addresses. The default service response retains the existing full contract. Project listings skip unrelated admin reads.
- Split optional client views in WorkspaceViews. Deferred the task panel, planning tabs and spreadsheet editor. Recharts already loads dynamically. Excel codecs and report exchange helpers remain on-demand. Extracted the small HoursToday client from the time editor and shared the duration calculation. Removed the unused projectsOnly rendering branch after checking callers.
- Task and report detail tables now render 50 rows per page. Task filters and sorting run before pagination and search resets the page. Report exports still use the complete filtered result. Task name lookups use a map. Added an accessible table name, page status announcements and loading feedback. Chart placeholders respect reduced motion.
- Resource reads cancel obsolete initial loads and follow-up page requests. Opening a listed sheet skips an extra list fetch. Sheet row queries project values only. The 25-row grid memoizes filtering and sorting, skipping table construction when unsorted. The editor still loads up to 500 rows in version-checked pages for consistent whole-sheet editing.
- Private chat avatars explicitly use browser lazy loading with fixed dimensions and authenticated URLs. Existing inline profile and branding thumbnails remain bounded. No public image proxy or cross-account cache was added.

### MongoDB, permissions and notifications

- Project details reuse the active roster for leads and index users and project grants in memory. Membership generation checks still apply. Batched authorized project queries restrict grant IDs to the requested projects.
- Notification authorization batches project and announcement checks in groups of 200. Conversation checks are reused inside one invocation only, keyed separately for pending contact access. The inbox preview returns at most 20 entries per filter, combined without duplicates, and an exact authorized unread count. It skips composer data, full announcements and audience statistics. Full history remains available. Announcement and recipient preference joins now use maps. Fan-out still writes notifications and outbox events in the transaction.
- The reminder worker reuses each workspace's threshold for a single scan. Added non-unique indexes for due-date scans (partial on nonempty due), open check-in timestamps (partial on open sessions) and workspace announcement order. No existing indexes were dropped. A deployment should check index build duration and write amplification on a restored staging copy before rollout.
- Reports bypass empty project pipelines, skip completed-only comparisons under incompatible status filters and request only needed sprint fields. Existing snapshot transactions and aggregation limits remain. Preserved the process-local Mongoose connection and in-flight promise cache. Its pool cap is 10 per process. Tests cover connection retry, reuse and model compilation.
- Shared HTTP identity and workspace path parsing across chat, attachment, time and notification routes. Business authorization remains in services. No-store HTTP responses, private request scopes and session checks remain in effect.

### Client lifecycle

- Realtime event listeners use the latest React callback without detach/attach on every callback identity change. Chat presence heartbeat and inbox loading have independent effects. Signals expire and latest signals are indexed by channel and peer. The global chat clock runs only for timed presence or typing data. The message edit timer runs only inside an open thread.
- Chat and notification refreshes abort superseded reads and cancel on unmount. Receipt and mutation requests are separate. The inbox checks the latest 20 entries for sound and browser alerts. Settings refreshes on restored pages and focus, skips hidden polling and avoids the initial pageshow reload. Time tracking ignores unrelated storage events and avoids idle one-second clock updates when no visible session is working.

## Repository review

- Inspected repository state, conventions, scripts, CI, package and lockfile references, deployment and decision records. A reference and repeated-block scan covered 202 JS, JSX, MJS and CSS files, including new files. No byte-identical files were found. Repeated route checks and project scope logic were reviewed. Some similar checks remain intentionally distinct because authorization and error contracts differ. Similarity scanning cannot prove semantic uniqueness.
- ESLint found no remaining unused-import or unreachable-code diagnostics. Two interim hook cleanup warnings were resolved by replacing stale sequence updates with canceled reads. No broad renaming or speculative file deletion. The standalone Tooltip primitive remains available to design-system consumers. Instrumentation is framework-discovered. React DOM and react-is are runtime peers, including Recharts. No dependency was removed.
- Checked application debug output, URL and credential literal candidates, ignore rules and tracked environment paths. No obvious embedded production credentials, fixed Nexora deployment origin or stray console.log/debugger application statements were identified. R2 uses a configured account and provider domain. No matches for the six selected server variable names in 49 final client JS files. No matches for the selected synthetic emails, password hash field, session-token label or checkout summary in the inspected browser log sample. These bounded checks do not establish that every secret or log sink is safe.
- Reviewed unique schema declarations and constraints on identity, workspace membership, pending invitations, project keys, project members, task keys, open timers, direct conversations, idempotency keys, notification events and resource row positions. The review found no verified duplicate requiring migration. Only isolated fixtures were queried. Existing installations could contain historical duplicates, missing indexes or drift. Compare deployed indexes and run read-only grouped counts on an approved snapshot. Any cleanup requires reviewed matching rules, a verified backup and a rehearsed rollback. No deduplication was attempted.

## Verification

| Check | Final result |
| --- | --- |
| ESLint with zero warnings allowed | Passed |
| Vitest, two workers, including the explicit replica-set transaction fixture | 79 passed, 0 failed, 0 skipped across 20 files |
| Next production build | Passed, 12 of 12 static pages generated |
| Smoke | Home, health and missing-page checks passed |
| Playwright public | 6 of 6 light/dark and viewport combinations passed |
| Playwright authenticated | Passed, including multiple tabs, offline recovery, task movements, resources, reports, settings and sign-out |
| Additional disposable browser probe | 51 tasks rendered as 50 + 1. Next, Previous and global-in-list search for the off-page task passed |
| npm audit, full lockfile and production-only | Both reported 0 vulnerabilities |

Tests ran on local isolated copies with disposable MongoDB 7.0.14 replica sets and synthetic identities. The browser probe used a production Next server and Edge on loopback. The test database was never a production database. The integration suite also verifies that the preview preserves older unread mentions across cursor batches and hides projects after the lead changes. An initial combined shell invocation did not start the suite and was stopped. Independent commands provided the results above.

## Remaining release risks

1. The preview bounds the response and processes batches, but still scans recipient history to preserve exact access-filtered unread counts. Conversation validation scales with distinct conversations. Full notification history, workspace directories, project task/comment detail and cross-project task lists still load complete authorized result sets. Table pagination bounds DOM size only. Large tenants need server-side cursors paired with server-side search and sorting before enforcing new limits.
2. Individual announcement fan-out writes, background reminders and report joins can be expensive at scale. Measure query plans, documents examined, queue lag, pool saturation and tail latency with representative staging cardinalities. No production explain plans, sustained load, heap soak or cold-start measurements were performed.
3. Recheck route loading and HTML size on low-bandwidth devices. Browser checks sampled responsiveness, labels and keyboard flows. No full accessibility certification, field performance data, screen reader matrix or complete browser-engine matrix.
4. Live Ably, object storage, mail, push, scheduler, backup restoration and production deployment were outside the isolated run. Validate token renewal, retry behavior, image authorization, alerting and rollback before release. Review retention and hosting decisions in the SRS. This report does not authorize deployment.
