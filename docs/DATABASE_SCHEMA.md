# MongoDB logical model

## Phase 16 implementation

Sprint stores workspaceId, projectId, creator, name, goal, planned start and end, state, startedAt, completedAt, initial, total, done and carryTo. A partial unique index on workspaceId, projectId and active state enforces one active sprint. Completion time supports reporting. Task gains sprintId and reviewDate plus sprint/status, deadline and review indexes. See [planning rules](PLANNING.md).

## Phase 15 implementation

ProjectActivity adds optional taskKey and transition for status changes. Report pipelines use additional task and work-session indexes. The [implemented metric dictionary](REPORTS.md#metric-dictionary) supersedes the proposed metrics below. Historical state reconstruction remains limited by available task records.

## Phase 14 implementation

Library has one unique record per workspaceId, userId and membership generation. Transactional writes serialize through its revision counter and replace repeated references by kind, id and optional link. Bounded arrays store personal star and recent timestamps. Membership joinedAt records invitation acceptance. Task title, project work-session and event time indexes supplement existing scope indexes. Activity reads business records separately from security audit logs. See [discovery limits](DISCOVERY.md).

## Phase 13 implementation

The [bounded registry](RESOURCES.md) supersedes the proposed sparse cell layout below. Sheets store scope, creator generation, folder, name, access, archive flag, column definitions, attachment links, row count and version. The scope and archive index orders by update time. SheetRow documents store bounded values with a unique workspace, project, sheet and zero-based position key. SheetRevision records actor, action, row count and timestamps with a unique version per scoped sheet. A sheet-level version protects batched row updates, including truncation and reordering.

## Phase 07 implementation

[Task models](../src/features/tasks/server/task.model.js) supersede the planned task records below. Project.taskSequence increments transactionally. The task key captures the project key at creation and is unique within workspace and project. Parent is immutable and limited to one level. Dependencies form an acyclic graph within the project. TaskComment stores taskId, workspaceId, projectId, author, body and mention IDs separately. Task and comment mutations increment the task version and write ProjectActivity in the same transaction.

Board reads order by position within status. A move rewrites changed positions and versions in the destination column. Source gaps are valid. Workspace revision serializes writes against membership changes. The current implementation loads full project task sets and comments for detail and scans project task metadata for writes. Measure large projects before scaling and introduce pagination and sparse ranks if needed.


Proposed Mongoose collections. Every record has _id ObjectId, createdAt and updatedAt UTC Date, version integer starting at 1. IDs are ObjectIds unless otherwise stated. At suffix denotes UTC Date, counts and sequence numbers are nonnegative integers, flags are booleans, other labels are bounded strings. ? means optional. W means required workspaceId. P means W plus projectId. Expand prefixes in both fields and indexes. U is unique, I is a query index, TTL is expiresAt with expireAfterSeconds 0. Additional indexes require query-plan evidence.

```mermaid
erDiagram
  USER ||--o{ MEMBERSHIP : holds
  WORKSPACE ||--o{ MEMBERSHIP : contains
  WORKSPACE ||--o{ INVITATION : issues
  WORKSPACE ||--o{ SPACE : organizes
  SPACE ||--o{ FOLDER : contains
  SPACE ||--o{ PROJECT : includes
  PROJECT ||--o{ PROJECT_MEMBER : grants
  MEMBERSHIP ||--o{ PROJECT_MEMBER : receives
  PROJECT ||--o{ TASK : tracks
  TASK ||--o{ TASK_EVENT : records
  TASK ||--o{ COMMENT : receives
  PROJECT ||--o{ RESOURCE : stores
  RESOURCE ||--o{ SHEET : contains
  SHEET ||--o{ CELL : addresses
  MEMBERSHIP ||--o{ TIME_SESSION : works
  TIME_SESSION ||--|{ INTERVAL : measures
  WORKSPACE ||--o{ CONVERSATION : scopes
  CONVERSATION ||--o{ PARTICIPANT : admits
  PARTICIPANT ||--o{ MESSAGE : authors
  MEMBERSHIP ||--o{ PARTICIPANT : joins
  WORKSPACE ||--o{ ANNOUNCEMENT : publishes
  USER ||--o{ NOTIFICATION : receives
```

## Identity and tenancy

|Collection|Fields|Indexes and constraints|
|---|---|---|
|users|emailKey, displayName, passwordHash, verifiedAt?, status, timezone, theme, authEpoch|U emailKey. Trim and lowercase, preserve plus and dots.|
|sessions|userId, tokenHash, csrfHash, authEpoch, lastSeenAt, expiresAt, revokedAt?|U tokenHash, I userId, TTL|
|tokens|userId, purpose verify/reset, digest, expiresAt, consumedAt?|U digest, I userId purpose, TTL|
|workspaces|name, slug, status, rosterVersion|U slug|
|memberships|W userId, role, status, generation, joinedAt, guard|U W userId, I userId status, I W status role|
|invitations|W emailKey, role, inviterId, digest, status, expiresAt, acceptedAt?|U digest, U W emailKey where pending, I W status. Expire old pending before reissue.|
|spaces|W name, nameKey|U W nameKey|
|folders|W spaceId, parentId?, name, nameKey|U W spaceId parentId nameKey. Reject cycles and cross-space parents.|

## Delivery of work

|Collection|Fields|Indexes and constraints|
|---|---|---|
|projects|W spaceId, folderId?, name, key, status, dueAt?, nextTaskNo, rosterVersion|U W key, I W spaceId folderId|
|projectMembers|P userId, generation, role, status, guard|U P userId, I W userId status|
|sprints|P name, startAt, endAt, status|I P startAt, end after start|
|milestones|P name, dueAt, completedAt?|I P dueAt|
|tasks|P number, title, description?, parentId?, assigneeId?, reviewerId?, sprintId?, milestoneId?, priority, status, rank, startAt?, dueAt?, completedAt?, archivedAt?|U P number, I P status rank _id, I W assigneeId dueAt, I P parentId, I P sprintId|
|taskEvents|P taskId, taskVersion, actorId, from?, to, assigneeId?, dueAt?, reason?, occurredAt, snapshot of reporting fields|U P taskId taskVersion, I P occurredAt, I W assigneeId occurredAt|
|comments|P taskId, authorId, body|I P taskId createdAt _id|
|timeSessions|W userId, state, open boolean, checkInAt, checkoutAt?, summary?, guard|U W userId where open=true, I W userId checkInAt|
|intervals|W sessionId, userId, startAt, endAt?, running boolean|U W sessionId where running=true, I W userId startAt. Positive or zero duration, disjoint.|

Allocate task numbers with a transactional counter. Sort equal ranks by ID. Use a task event per revision including create, assignment, deadline, parent and archive changes. Store status, parent, archive and sprint in snapshot. Serialize child creation and parent completion by touching parent in both transactions. Never embed unbounded lists.

## Collaboration and resources

|Collection|Fields|Indexes and constraints|
|---|---|---|
|contacts|W lowUserId, highUserId, requesterId, status, respondedAt?|U W lowUserId highUserId, I W highUserId status, I W lowUserId status|
|conversations|W kind, pairKey?, name?, ownerId?, lastSeq|U W pairKey for direct only. Pair is sorted distinct user IDs.|
|participants|W conversationId, userId, generation, joinedSeq, readSeq, status, guard|U W conversationId userId, I W userId status|
|messages|W conversationId, seq, senderId, clientId, body|U W conversationId seq, U W conversationId senderId clientId|
|signals|W userId, conversationId, kind, expiresAt|U W userId conversationId kind, TTL|
|announcements|W authorId, kind news/announcement, title, body, publishedAt|I W publishedAt _id|
|notifications|W userId, eventId, kind, targetType, targetId, readAt?|U W userId eventId, I W userId readAt createdAt _id|
|resources|P kind link/sheet, title, url?, creatorId, archivedAt?|I P kind updatedAt|
|sheets|P resourceId, name, rowCount, columnCount|U P resourceId name|
|cells|P sheetId, row, column, type, value, editorId|U P sheetId row column|
|stars|W userId, projectId, targetType, targetId|U W userId targetType targetId|
|recents|P userId, viewedAt|U P userId, I W userId viewedAt|
|activity|W projectId?, actorId, action, targetType, targetId, occurredAt, requestId|I W projectId occurredAt _id, I W actorId occurredAt|
|outbox|W optional for identity, eventKey, type, targetId, deliveryCiphertext?, state, attempts, leaseUntil?, nextAt, cursor?|U eventKey, I state nextAt leaseUntil|
|idempotency|scopeKey, userId, operation, key, requestHash, resultId, resultVersion, expiresAt|U scopeKey userId operation key, TTL|
|rateLimits|bucketHash, windowStartAt, count, expiresAt|U bucketHash windowStartAt, TTL|

Use one-based coordinates, viewport range queries and sparse cells. Types are bounded text, finite number, boolean, UTC date or blank. Preserve blank tombstone versions to prevent stale recreation. Enforce dimensions and per-cell revisions server-side. Batch writes are all-or-none. Version 0 means absent. Sheet creation includes a default tab. Link resources require URL and no sheets. Never fetch links server-side. Archive retains history pending retention decisions.

Use strict schemas plus database validators for enums and required types. MongoDB references need application checks in scoped transactions. Validate active targets and generation. Use parent guards for competing mutations. Enforce expiry at read time. Build indexes via reviewed migrations and check duplicate data first. No automatic cascading deletion.

## Metric dictionary • proposed D4 and D7

Use half-open [start,end) periods, one server asOf instant and local calendar boundaries converted separately to UTC. Reconstruct end state from the latest eligible event before cutoff. Group by stable IDs. Restrict projects before grouping. Exclude archived tasks and subtasks unless explicitly filtered. Include overdue work in its actual status.

- Active projects count visible active projects. Open tasks count backlog, todo, inProgress and review. My Work filters assignee. Team online counts distinct active members with unexpired presence visible under D5 including self. Hours today defaults to self.
- Project progress = 100 × done / all tasks. Donut partitions all tasks into pending (backlog + todo), in progress, review and done. Overdue is a separate count of unfinished tasks with dueAt earlier than cutoff. Reference artwork mixes overdue with workflow states and open with completed totals. Use distinct labels.
- Worked seconds = sum of max(0, min(interval end or asOf, period end) − max(interval start, period start)) in seconds. Split at local midnight, exclude pauses and round displayed hours only after summation. Mark open totals provisional.
- Employee throughput counts distinct tasks done at cutoff whose latest completion occurred in period, credited to assignee at completion. On-time rate = 100 × those completed by their recorded deadline / those with a deadline in that cohort. Show undated and unassigned counts separately. Cycle time is median elapsed time from first inProgress to latest completion in cohort, excluding missing starts. Reopened work moves to its latest completion cohort when recomputed.
- Trend = 100 × (current − previous) / previous for an equal prior calendar window. Use a dash for zero denominators or unavailable history. Display one decimal percent and raw counts. Show filter scope and asOf. Example 3 done of 4 yields 75%, and 09:00–12:00 plus 13:00–17:30 yields 7.5 hours. No inference of productivity from hours.
