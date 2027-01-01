# Nexora changelog

## Phase 20 • Deployment and acceptance

- Added hosted environment checks, migration and seed commands, readiness, sanitized monitoring and CI browser rehearsals.
- Documented deployment, restore, rollback, onboarding and acceptance gates. See the [release assessment](phases/PHASE_20_RELEASE_ASSESSMENT.md).

## Phase 17 • Settings and account management

- Added synchronized profiles, appearance, regional formatting, chat privacy and workspace notification preferences.
- Added verified email changes, password replacement, active device revocation and timer-aware sign-out.
- Added audited workspace policies and branding. See [Settings](SETTINGS.md) for permissions, defaults and retention limits.

## Phase 16 • Calendar, timeline and agile planning

- Added scoped calendar views, Gantt timelines, review scheduling and reminders.
- Added sprint planning, task assignment, carryover, frozen velocity reports and exports.

## Phase 15 • Reports and analytics

- Added eight reporting views, date and scope filters, Recharts visualizations and CSV/XLSX exports.
- Added scoped aggregation pipelines, indexes and structured task transitions for review reporting.

## Phase 14 • Navigation and activity

- Added personal stars, bounded recent history, workspace activity and expanded project history.
- Extended keyboard search to authorized tasks, registry contents, folders and conversations.

## Phase 13 • Resources and spreadsheet management

- Added workspace and project registries with typed cells, folders, access modes, version checks and change history.
- Added CSV and XLSX exchange, attachment links and browser coverage for autosave and reopening sheets.

## Phase 12 • Notifications and company announcements

- Added persistent targeted notification records, inbox filters, read state, preferences and scheduled news.
- Integrated task, chat, membership, project and time reminders with the existing outbox.
- Added explicit acknowledgements, opt-in Web Push and offline recovery coverage.

## Phase 11 • Group and project chat

- Extended the existing chat service with group roles, project membership synchronization, join boundaries, receipts, mentions, shared pins and message-to-task conversion.
- Added private R2 file handling, a quarantine worker and access, concurrency and browser tests. See [group chat](GROUP_CHAT.md).

## Phase 10 • Contacts and personal chat

- Added exact-email contact requests, explicit acceptance, revocation and isolated direct conversations.
- Added cursor history, optimistic sends, replies, reactions, author controls and recipient acknowledgments.
- Added availability, typing, search, pinning, muting, unread counts and an inbox preview. See [personal chat](PERSONAL_CHAT.md).

## Phase 09 • Real-time infrastructure

- Added server-issued Ably credentials, scoped channels, subscription hooks and MongoDB snapshot recovery.
- Added transactional invalidations for projects, tasks, workspace joins and work sessions.
- Added leased outbox delivery, scheduled retries, authorization and connection recovery tests. See [real-time operations](REALTIME.md).

## Phase 08 • Time tracking and timesheets

- Added project and optional task sessions, pause and resume, mandatory checkout summaries and live Hours Today.
- Added local daily, weekly and monthly timesheets, correction requests and audited independent decisions.
- Added concurrency, transition, calendar and browser recovery tests. See [time tracking](TIME_TRACKING.md).

## Phase 07 • Task management

- Added project boards with keyboard controls, list and table views, workspace Tasks and My Work.
- Added task details, independent review, comments, mentions, dependencies, subtasks and linked attachments.
- Added transactional ordering, version checks, project activity and task-derived dashboard metrics.

## Phase 06 • Project management

- Added project metadata, scoped member assignment, archival, project folders, milestones and activity.
- Integrated the project directory, detail views, scoped search and dashboard project counts.
- Added project access, duplicate key, folder cycle and archival tests.

## Phase 05 • Dashboard and application layout

- Made the authenticated workspace open on a responsive dashboard with scoped search, navigation, profile and inbox controls.
- Added project creation for active Owners and Admins, lead-scoped project counts and empty states for upcoming modules.
- Added permission, isolation, device preference and responsive browser checks.

## Phase 04 • Authorization and admin console

- Added workspace selection, creation, renaming, member directory, role editing, suspension and removal.
- Added verified invitation acceptance, resend, cancellation and expiry with MongoDB transactions and separate security audit records.
- Replaced the Phase 03 global member endpoints with scoped [workspace operations](WORKSPACES.md).

## Phase 03 • Authentication

- Added invitation-only signup, verification, recovery, owner controls and protected workspace access.
- Integrated Auth.js Credentials, revocable device sessions, Argon2id and Resend. See [authentication](AUTHENTICATION.md) for runtime contracts, test setup and limitations.

## 2026-12-31 • Phase 02 • Design system and public pages

- Added public landing, login and signup layouts with responsive shared navigation.
- Added next-themes and reusable shadcn-style UI primitives backed by Radix for interactive controls.
- Added demo dialog with native video controls when a recording is supplied, and an explicit placeholder otherwise.
- Added browser checks for three viewport widths, theme switching and persistence, dialog dismissal and focus restoration.

## 2026-12-31 • Phase 01 • Project foundation

- Initialized the JavaScript App Router, Geist, Tailwind themes, manual JSX shadcn configuration, root boundaries and status screen.
- Added server-only environment checks, cached Mongoose access, safe model reuse, JSON validation, error envelopes, request logging and process liveness.
- Added npm scripts, linting, formatting, CI checks, Vitest, a local HTTP smoke test and an opt-in read-only replica-set fixture. See [setup](../README.md).
- Live MongoDB verification remains blocked without a dedicated development URI. No hosting decision or deployment was made.

## 2026-12-31 • Phase 00 • Engineering planning

- Recorded permanent [engineering instructions](../AGENTS.md), [requirements and pending decisions](SRS.md) and [delivery gates](DEVELOPMENT_ROADMAP.md).
- Defined [architecture](ARCHITECTURE.md), [MongoDB model and metrics](DATABASE_SCHEMA.md), [HTTP and workflow contracts](API_CONTRACTS.md) and [permissions](PERMISSION_MATRIX.md).
- Specified [dashboard themes](DESIGN_SYSTEM.md), [threat controls](SECURITY.md), [verification](TESTING.md) and [deployment planning](DEPLOYMENT.md).

Documentation only. No application, dependency, database or deployment changes in the repository.
