# Nexora requirements • Phase 00

Nexora is an internal workspace for planning, collaboration and workforce time. This specification describes a target. No software has shipped. The master brief in [AGENTS](../AGENTS.md) controls scope. Numbered decisions below apply to all documents and remain proposals until approved. Technical designs are recommendations.

## Required outcomes

|ID|Capability|Observable outcome|
|---|---|---|
|F1|Public entry and identity|Visitors can open and dismiss a synthetic demo video, sign up, verify email, log in, recover access and sign out. Registration alone grants no workspace access.|
|F2|Administration|Admins invite by email, manage members and permissions. Removed members lose protected access across pages, APIs and streams.|
|F3|Planning|Members see permitted spaces, folders and projects. Project teams plan sprints, milestones, timelines and calendar deadlines.|
|F4|Execution|My Work aggregates assignments. Teams drag prioritized tasks between permitted columns, manage subtasks, deadlines, comments and reviews. Stale moves display a conflict.|
|F5|Attendance|Employees check in, pause without a summary, resume and check out with a required summary. Timesheets show worked intervals and totals.|
|F6|Messaging|Email contact requests lead to private conversations. Group members exchange messages with presence, typing and read receipts.|
|F7|Updates|Announcements and company news reach workspace members. Personal notifications update live and support read state and history.|
|F8|Resources|Teams organize prototype links and spreadsheet resources, edit cells and recover from conflicting writes.|
|F9|Navigation|Search, recent projects, starred projects and resources, timestamped activity, profile, timezone and theme settings honor current access.|
|F10|Insights|Dashboard, reports and employee graphs disclose filters, counts, denominators and data freshness. Empty datasets display honestly.|

## Quality requirements

Enforce server-side isolation on every path, including counts, previews and retries. Persist UTC instants, use the selected IANA timezone for display and handle daylight saving changes. Prevent duplicate writes and lost edits. Support reconnect, retry, accessible keyboard operation, responsive themes, redacted diagnostics and restore testing. Keep business logic independently testable. See [security](SECURITY.md), [design](DESIGN_SYSTEM.md), [tests](TESTING.md) and [operations](DEPLOYMENT.md).

## Assumptions and approvals

Each row supplies a working answer so engineering can review the consequences. Record approval or replacement here before the listed phase. Example values in the screenshot are illustrative.

|ID|Working decision|Consequence or alternative|Before|
|---|---|---|---|
|D1|Open account registration, verified email plus invitation for every workspace. Bootstrap first admin through an audited operator command. Multiple workspaces per account.|No public workspace creation. Invite-gated signup would reduce unused accounts.|02|
|D2|Admin and member workspace roles plus project lead, contributor and viewer. Private projects require explicit membership even for admins. Admins can manage rosters with audit.|Admins could grant themselves access. Require separate approval if sensitive. Spaces and folders are organizational only.|03|
|D3|One assignee and one reviewer per task, one subtask level, independent reviewer approval required. Leads reopen work.|More review overhead. Solo projects would need an exception.|05|
|D4|One open session per employee per workspace, including paused sessions. Checkout allowed from pause. No automatic checkout, retroactive editing or payroll rounding.|Cross-workspace overlap possible. Review labor rules and corrections before use.|06|
|D5|Contacts and groups confined to a workspace. Mutual acceptance required for direct messaging. Group history starts at join. Presence and receipts visible to conversation peers.|No external chat. Confirm privacy, blocking and moderation requirements.|07|
|D6|Project resources begin with HTTPS links and sparse plain-value sheets. No binary uploads, formulas, macros or external embeds.|Confirm spreadsheet fidelity and file requirements before storage work.|08|
|D7|Admins see workspace attendance and employee aggregates, employees see their own. Project analytics require project membership. No rankings or composite scores.|Approve monitoring purpose, visibility and employee notice before collection.|06|
|D8|Use targets in deployment, a replica set and a long-running Node host with streaming. Select region, email provider, retention and deletion schedules before real data.|Hosting cost, compliance and recovery depend on these choices.|01 for infrastructure, before collection for privacy|
|D9|Admins publish workspace-wide news. In-app alerts only for collaboration. Email serves identity and invites. Target live delivery within five seconds.|Confirm audience controls and outbound notification preferences.|07|

## Review map

Read [architecture](ARCHITECTURE.md), [data](DATABASE_SCHEMA.md), [contracts](API_CONTRACTS.md) and [access](PERMISSION_MATRIX.md) together. [Roadmap](DEVELOPMENT_ROADMAP.md) defines gates. [Changelog](CHANGELOG.md) records planning changes.
