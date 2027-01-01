# Phase 18 functional testing and security review

Reviewed 2027-01-01 against baseline `237eee7` plus the uncommitted Phase 18 changes. This is a defensive review of application controls and a functional regression run. It does not certify the system or establish the absence of defects.

## Environment and evidence

- Windows, Node 24.13.1, npm 11.8.0, Vitest 5.1.2 and the Next.js 16.5.3 production server. Playwright ran against Edge on loopback. Tests used synthetic identities and isolated copies under ignored coverage directories. No production data or deployment. No local environment file copied or read.
- MongoDB 7.0.14 disposable databases with replica sets for transactional cases. The optional snapshot test used a fresh local `nexora_test` database and a dedicated fixtures collection. Browser tests provision their own replica and random session secret. Mail and external real-time credentials were disabled for the server.
- Scope included the tracked application, auth and background services, scripts, client components, HTTP routes, database models, configuration, dependency lockfile, CI definition, documentation and tests. Coverage is risk-based. No promise of line-by-line review, full endpoint coverage or independent penetration test.

## Results

| Check | Result |
| --- | --- |
| Vitest with replica-set snapshot enabled | 76 passed, 0 failed, 0 skipped across 19 files |
| Playwright authenticated journey | 1 script passed on the final run, including two browser contexts and a separate tab |
| Playwright public matrix | 6 of 6 passed at 320, 768 and 1440 pixels in light and dark mode, each covering landing, login and signup |
| Smoke | 3 of 3 route checks passed for home, liveness and not found |
| Prettier, ESLint, production build | All passed |

Counts are per suite, not sums of assertions or repeated runs. Both new name-boundary tests failed before the validation changes and passed afterward. One intermediate Playwright execution timed out after drag rollback (L3). The final authenticated run used the same production application with the revised harness. A combined verification shell stalled after formatting. Lint, Vitest and production compilation were independently invoked for final evidence.

Accessibility checks included heading structure, role and label queries, keyboard task activation, visible drawer and dialog state, Escape dismissal and focus restoration. Public contexts requested reduced motion. Dashboard horizontal overflow and navigation were exercised at all three widths in both themes. This is a sample rather than a WCAG conformance determination.

API checks included liveness correlation IDs, no-store response headers, malformed and oversized JSON, validation errors, scheduler authorization, session summary field allowlisting, token routes and revoked-session rejection. Concurrency checks included competing invitation acceptance, task IDs and stale versions, simultaneous timers, sheet versions, duplicate favorites and outbox delivery leases.

## Findings

| Severity | Verified issues | Disposition |
| --- | ---: | --- |
| Critical | 0 | None confirmed in this scope |
| High | 0 | None confirmed in this scope |
| Medium | 0 | None confirmed in this scope |
| Low | 3 | Two input compatibility defects and one test reliability issue |

### L1 — Profile edits blocked for valid signup names

Signup allowed 120 characters while the Settings form and schema stopped at 100. A user with a 101–120 character name could not save unrelated preferences without shortening it. A 120-character name produced a Zod maximum-length error before the fix. Exported the signup display-name schema from `src/features/identity/schemas/auth.schema.js`, reused it in `src/features/settings/schemas/settings.schema.js` and aligned the input in `src/features/settings/components/Settings.jsx`. Department and designation retain their separate bounds. Regression in `tests/contracts/settings.test.js` accepts 120 and rejects 121. Playwright also checks the input maximum.

### L2 — Saving policy required renaming a valid workspace

Workspace creation accepted one character while Settings required at least two. Saving the policy for workspace Q failed validation. Exported the existing trimmed name validator from `src/features/workspaces/schemas/workspace.schema.js` and reused it in `src/features/settings/schemas/settings.schema.js`. Regression in `tests/contracts/settings.test.js` accepts Q and rejects blank input.

### L3 — Intermittent Kanban keyboard test timeout

One authenticated run timed out waiting for Move to Backlog immediately after a simulated rejected pointer drag. The harness could send Enter while the installed dnd-kit pointer sensor still captured click events for 50 ms. This timing overlap is the likely cause. The same scenario had passed on an earlier run. In `tests/auth-browser.mjs` the regression now waits beyond that sensor interval, targets the restored task by button role, checks keyboard focus, activates the move and verifies persisted state after reload. The delay is specific to this installed sensor implementation. Revisit on library upgrades. No product workflow change.

## Journey coverage

| # | Evidence | Result and scope |
| --- | --- | --- |
| 1–3 | integration/workspace, integration/auth | Admin invitation, signup, verification, explicit acceptance, then role and grant changes. Captured mail tokens in a mock. The implemented order is signup before verification, membership after verification. |
| 4 | integration/workspace, docs/PROJECTS.md | Direct Manager creation returned FORBIDDEN as required by current policy. Admin created a private project and transferred leadership. The Manager then added a contributor. Direct creation by a Manager remains unsupported and needs a policy decision before changing permissions. |
| 5–6 | integration/workspace, integration/projects, auth-browser | The Manager assigned a High priority task. Employee advanced it to To Do, In Progress and Review. Manager approved. Separate browser checks exercised pointer movement, rollback, keyboard movement and reload persistence. |
| 7 | integration/projects, unit/time, auth-browser | Competing check-ins, pause, refresh, resume, required summary, checkout, corrections, replay, overnight and DST boundaries. |
| 8–9 | integration/chat, auth-browser | Exact email requests and acceptance, two independent contexts, two-way messages, offline recovery, read state and duplicate suppression. |
| 10 | integration/chat, auth-browser | Group creation, communication, membership, transfer and history boundaries. |
| 11–12 | integration/chat, integration/workspace, contracts/realtime, unit/realtime, auth-browser | Admin publishing, audience selection, persisted notifications, recipient display, acknowledgements and deduplication. Browser used fallback refresh. Ably transport exercised with test doubles only. |
| 13 | integration/workspace, integration/projects, resources, auth-browser | Employee created and saved a project sheet which the Manager read back. Browser tested editing and reload. Separate race and import/export tests. |
| 14 | integration/reports, auth-browser | Known task and interval fixtures, scoped totals, missing data, open sessions, timezone boundaries and report views. Numeric reconciliation used fixtures separate from the browser journey. |
| 15 | integration/discovery, auth-browser | Project star and reopen, sheet recents, duplicate writes, stale access and archived content. |
| 16 | integration/settings, auth-browser | Profile and theme persistence, notification choices, policy changes, timer cancellation, explicit checkout, one completed record, logout and cookie revocation. |

Paths in this table are relative to tests. Journeys span several fixtures and roles, not one continuous browser session.

## Security checklist

| Control | Evidence and limits |
| --- | --- |
| IDOR and cross-workspace isolation | Project, discovery, chat, workspace and report fixtures checked unrelated identities, foreign workspaces, archived targets and stale grants. Verified rejected writes leave task data unchanged. |
| Privilege escalation | Workspace tests exercise role ceilings, owner protections, permission subsets and Manager denial. Independent reviewer and restricted settings checks ran with separate actors. |
| XSS and exported data | Browser saved a benign markup-like profile name and checked literal text in the profile button with no nested bold element. Resource tests cover HTTPS validation and literal spreadsheet export. No exhaustive rendering-context review. |
| CSRF | Browser and route contracts checked missing request protections and foreign origins. Settings writes require the configured origin and application header. Coverage is representative. |
| NoSQL input handling | Strict JSON validation, scalar identity, name and session fields, size limits, unknown fields and literal search behavior were checked. No claim about every query construction path. |
| Authentication bypass | Anonymous access, protected redirects, wrong credentials, pending verification, disabled accounts and revoked credentials exercised by auth and browser checks. |
| Token reuse | Single-consumption verification and recovery, canceled, expired and competing invitation acceptance, and session-bound email confirmation covered. |
| Brute-force controls | Checked the limiter boundary with synthetic keys and reviewed the fixed-window counter and login guards. No load or distributed abuse simulation. |
| WebSocket authorization | Scoped Ably token parameters, membership generation, lost grants, hidden presence, scheduler authentication, reconnect and duplicate event tests. Issued tokens have a 120-second lifetime. Provider enforcement and live expiry remain unverified. |
| Uploads | Byte limits, file format checks, private attachment access, signing, quarantine paths and profile re-encoding were covered by storage, chat and settings tests. External object storage and malware scanning were not exercised live. |
| Secret exposure | Git inventory showed only the environment example among environment and PEM paths. Checked 32 final client JS files for six server-only configuration names with zero matches. This is a bounded indicator check, not a history-wide credential scan. |
| Sensitive logs | API contracts verify unexpected error details are omitted from responses and logs. Reviewed request logger fields and auth error handling. The final authenticated log had zero matches for the two test emails, session-token label, passwordHash or submitted checkout summary. |
| Dependencies | npm audit with the copied lockfile reported 535 total dependencies and zero advisories at all levels. Advisory coverage is time-dependent. No dependency upgrades. |
| Session revocation | Auth and Settings tests cover individual and bulk revocation, deactivation, password and verified email changes. Browser restored a captured test cookie after logout and required HTTP 401 from Settings and a login redirect for the workspace. |

## Reproduction and remaining work

1. Use a clean copy without local environment files. Install locked dependencies on Node 24. Provide a local Playwright browser and MongoDB 7.0.14 test binary. Never point the suite at a shared database.
2. Start a disposable replica set, create the fixtures collection in nexora_test, and supply its local URI as NEXORA_TEST_MONGODB_URI only for Vitest. Run the format check, lint and Vitest with two workers. Shut down the disposable replica after completion.
3. Build the application in the isolated directory and run tests/auth-browser.mjs. Set NEXORA_PUBLIC_CHECKS=1 to include smoke and public Playwright checks on the same isolated server. Keep provider credentials absent. Port 3291 must be available. Run npm audit against the lockfile.
4. Before release, verify real provider delivery, push permission behavior, worker operations and token expiry in an authorized staging environment. Extend accessibility coverage with screen readers, contrast measurements, zoom and additional browser engines. These tests do not cover production configuration, production traffic, restore drills or infrastructure security.
