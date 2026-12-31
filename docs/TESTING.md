# Verification plan

## Phase 07

Run npm test for replica-set task races, version conflicts, assignment, workflow and independent approval checks. Rejected commands must leave persisted tasks, comments and activity unchanged. Run npm run build followed by npm run test:auth for synthetic login, task creation, pointer movement, reload, simulated rejected move rollback and keyboard movement. These use disposable MongoDB data. The separate snapshot test remains opt-in.


Phase 01 uses Vitest in Node, strict ESLint checks, Prettier, a production build and HTTP checks against a running local Next.js process. See [test commands](../README.md). CI runs the offline suites and build. The optional transaction test requires an explicitly injected disposable database URI.

Phase 00 checks documentation only. Future tests use disposable synthetic fixtures and a transaction-capable isolated replica set. Never reset an existing database. Generate unique namespaces and assert environment identity before fixture cleanup.

|Coverage|Test and expected evidence|
|---|---|
|F1 identity|Unit-test expiry boundaries with a fake clock. Integrate signup, verification, invite before and after signup, login, logout and recovery with captured mail. Race two redeemers and assert one consumption. Exercise demo keyboard controls.|
|F2 authorization|Generate allow and deny cases from every [matrix](PERMISSION_MATRIX.md) row. Use two workspaces, separate projects, dual membership, removed members and a nonparticipant admin. Swap parent and child IDs. Check counts, search, SSR, stream and action responses for leakage.|
|F3 planning|Verify hierarchy cycles fail, invisible siblings stay hidden, project numbering remains unique, timeline and calendar match deadlines in two zones.|
|F4 tasks|Table-test every ordered state pair, actor and prerequisite. Race stale drags, child creation versus approval and reviewer removal. Expect one legal revision with matching history and no duplicate alerts. Test keyboard and pointer moves.|
|F5 attendance|Race check-ins and repeated resumes. Pause without summary. Reject blank checkout from running and paused without mutation. Test midnight, daylight saving gaps and repeats, open intervals and exact totals.|
|F6 chat|Test duplicate and reciprocal contacts, decline and acceptance, group leave and rejoin, late reads, message retries and signal expiry. Removed recipients receive no new content.|
|F7 events|Kill dispatcher after partial fan-out. Replay, reconnect with expired cursor and revoke access during delivery. Expect one inbox item per eligible user and event.|
|F8 resources|Reject unsafe links, wrong sheet ownership, out-of-range cells and duplicate coordinates. Race overlapping batches and assert atomic conflict. Verify non-overlapping edits survive.|
|F9 discovery|Verify recents order, unique stars, permission loss and profile preferences across sessions. Clear cached data on workspace switch.|
|F10 reports|Compare fixed event histories against hand totals for 75% progress, 7.5 hours, reopened and reassigned work, overdue overlap, missing deadlines, zero denominators and prior periods.|

## Gates

- Documentation changes require link, table, JSON and Mermaid checks, manual cross-review of route, role, index and state names, and explicit open decisions.
- Code changes require lint, unit, contract and integration suites, production build and changed-flow end-to-end tests. Assert status, DTO allowlists, CSRF, errors, cursor isolation, replay and transaction rollback. Inspect client bundles for server modules and secrets.
- Before UI acceptance run keyboard, screen reader, contrast and focus checks plus screenshot comparison in both themes at 320, 768, 1280 and 1536px. Exercise loading, offline, conflict and denied states. Cover Chromium, Firefox and WebKit.
- Before release exercise [load and recovery objectives](DEPLOYMENT.md), verify dependency licenses, triage advisories and check migration rollback compatibility. Block on any isolation failure, unresolved critical issue or failed required check. Publish sanitized results with environment, revision, commands, failures and skipped checks.

Browser automation for later user journeys remains to be chosen. No application test results are implied by this plan.
