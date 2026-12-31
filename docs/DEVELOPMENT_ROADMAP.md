# Phased delivery and architecture review

Only Phase 00 is in scope. Future sequencing is proposed. Each row requires a separate prompt, applicable [decisions](SRS.md), [verification gates](TESTING.md), updated documentation, results and a suggested commit message. Stop after each phase.

|Phase|Depends on|Deliverable and acceptance|
|---|---|---|
|00 Planning|Master brief and reference|AGENTS and eleven linked documents cover F1–F10. Check examples and diagrams. Expose unresolved decisions.|
|01 Foundation|00, D8 infrastructure|Verify stable versions, compatibility and licenses. Establish JSX App Router, tokens, shadcn, lint, CI, transaction fixture and configuration validation. Clean install and build pass.|
|02 Identity|01, D1, test email|F1 public entry, demo and account lifecycle. Token replay fails, logout and reset invalidate sessions. No uninvited access. Establish durable mail dispatch.|
|03 Tenancy|02, D2|F2 bootstrap, invitation, membership policies, scoped shell, audit and shared outbox. Two-workspace negative suite passes.|
|04 Projects|03|F3 and F9 hierarchy, rosters, settings, search, stars and recents. Hidden projects stay absent. Personalization survives reload.|
|05 Task planning|04, D3|F3–F4 boards, comments, review, sprints, milestones, calendar and timeline. All state edges, accessible drag alternative and event history verified.|
|06 Attendance|03, D4 and D7|F5 timers and timesheets. One open session enforced under races. Pause and both checkout paths pass timezone and validation tests.|
|07 Communication|03, 05 for task alerts, D5 and D9|F6–F7 contacts, direct and group chat, presence, news and inbox. Prove reconnect, duplicate delivery handling and removal during live use.|
|08 Resources|04, D6|F8 sheet and prototype storage plus F9 discovery. Demonstrate viewport reads, conflict recovery and project isolation.|
|09 Insights|05–08, D7|F10 dashboard, reports and graphs. Both themes and responsive layouts pass visual checks. Reconcile metrics against history and permissions.|
|10 Release readiness|01–09, D8 and privacy approval|Meet approved service targets, restore and rollback drills, security review and operating handoff. Production requires explicit authorization.|

## Review findings

The modular monolith fits the shared transaction and permission requirements. Keep project and conversation access independent. Maintain immutable task revisions from Phase 05 to avoid missing historical denominators. Store worked intervals separately from timer state. Keep personal messaging out of reports. The first release should prove bounded SSE delivery and transactional writes under contention before adding services.

|Risk|Mitigation and decision gate|
|---|---|
|Privileged self-grant or membership resurrection|Review D2 with the owner. Audit roster changes, test generation fences and decide whether sensitive grants need dual control.|
|Mandatory review deadlocks small teams|Resolve D3 for solo projects and unavailable reviewers before board design.|
|Attendance disputes or excessive monitoring|Resolve D4 and D7, including correction rights, time boundaries and permitted viewers before collecting employee records.|
|Group privacy or unbounded archives|Resolve D5 and D8 before chat. Test history boundaries and schedule approved retention.|
|Spreadsheet scope expansion|Confirm D6 before committing to grid licensing, binary storage or formula evaluation.|
|Hosting cannot sustain notification targets|Validate D8 and D9 with replica-set failover, proxy timeout, scheduler latency and connection tests. Decide on fallback polling based on measured results.|

Planning is ready for owner review. No approval, implementation or deployment is implied.
