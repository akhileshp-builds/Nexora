# HTTP contracts • proposed v1

## Implemented in Phase 16

See [calendar ranges, task review dates and project sprint commands](PLANNING.md).

## Implemented in Phase 15

See [report parameters, response fields and access checks](REPORTS.md#api-and-operations).

## Implemented in Phase 14

See [discovery queries and personal navigation commands](DISCOVERY.md#contract).

## Implemented in Phase 13

See [sheet commands, paged reads and version conflicts](RESOURCES.md#api).

## Implemented in Phase 12

See [notifications and announcements](NOTIFICATIONS.md) for persistent recipient targeting, scheduling and preferences.

## Implemented in Phase 11

[Group and project chat](GROUP_CHAT.md) extends the existing chat route and defines the authenticated file endpoint and scan workflow.

## Implemented in Phase 10

[Personal chat](PERSONAL_CHAT.md) supersedes the planned direct messaging and contact routes below. See Phase 11 for group messaging.

## Implemented in Phase 09

See [real-time contracts](REALTIME.md) for the authenticated token endpoint, internal worker, event envelopes, audience rules and reconnect behavior.

## Implemented in Phase 08

The [time endpoint and transition rules](TIME_TRACKING.md) supersede the proposed time and attendance endpoints below. This feature measures project work independently of office attendance.

## Implemented in Phase 07

This section supersedes the proposed task endpoints below. Project detail includes tasks and comments. POST /api/v1/workspaces/{workspaceId}/tasks uses the authenticated project origin and X-Nexora guard. Send projectId and action. Except on create, send taskId and the last observed positive version. Success returns data.key and meta.requestId. Refresh after writes or 409 conflicts. Forbidden operations return 403 and inaccessible scopes return 404.

- create and edit take a complete fields object per [task schema](../src/features/tasks/schemas/task.schema.js). Use explicit null for absent dates, estimates, parent and people. Priorities are Critical, High, Medium (UI default), Low and Lowest.
- move takes status and optional zero-based destination index (append by default). Return from Review and reopen from Done require reason. Only the designated reviewer can approve or return. A lead can replace an unavailable reviewer via action reviewer with a new reviewer ID. A solo project needs another contributor to finish work.
- comment takes body and mentions (project member IDs). Mentions are displayed in context. Delivery is deferred to the notifications phase.

### Phase 07 assumptions

Dates are calendar strings with overdue evaluated after the due day in UTC. Blocked and dependencies are informational. Descriptions support bold, italic and inline code. Attachments are external HTTPS links with access controlled at the destination. Nexora does not fetch or host those files. Dashboard counts include subtasks in visible active projects. Progress is rounded Done / total × 100 and absent without tasks.

## Implemented in Phase 01

Public GET /api/v1/health returns HTTP 200 with `{"data":{"status":"ok"},"meta":{"requestId":"<uuid>"}}`, a matching X-Request-Id header and Cache-Control no-store. This measures process liveness only. It never returns environment, database or host details. Remaining routes below are planned.

Prefix /api/v1. W = /workspaces/{workspaceId}, P = W/projects/{projectId}, C = W/conversations/{conversationId}. JSON UTF-8 over HTTPS. Cookie session and CSRF protections per [security](SECURITY.md). Apply [permissions](PERMISSION_MATRIX.md) to every operation. No state changes by GET.

## Wire grammar

Fields follow [data definitions](DATABASE_SCHEMA.md). Object IDs are 24 hex characters. Dates are RFC 3339 UTC strings. Version and sequence are integers. ? is optional, [] is an array. Reject unknown fields, operators, nested keys outside schema, invalid enums, malformed IDs and invalid ranges. Trim human-readable text, preserve passwords verbatim. Proposed limits are 120 characters for names and titles, 4000 for body, description, reason and summary, 2048 for URLs, 254 for email and 256 KiB per request. Password length 15–128 characters. Require nonblank text when mandatory.

GET collection returns data.items and meta.nextCursor (opaque scoped cursor or null). Default limit 25, maximum 100. Stable sort by createdAt then ID descending except messages ascending by seq, recents by viewedAt and tasks by rank then ID. Bind cursor to filters and principal. An item GET returns one DTO. POST creates (201), actions and PATCH return 200, async mail returns 202, DELETE and logout return 204. All successful JSON includes meta.requestId. Return ETag with version. Require If-Match for existing mutable item edits and state actions (428 missing, 412 stale). Use cell baseVersion for batches and monotonic max for receipts instead. Require Idempotency-Key (UUID) on authenticated creates and transitions. Scope by principal, workspace, method and path. Save outcome atomically for 24h, reject changed payload with 409 and reauthorize before replay. Check replay before version. Return current authorized representation and original resultVersion.

Example POST W/time/checkout request, result and invalid result

```json
{"sessionId":"0123456789abcdef01234567","summary":"Reviewed the launch checklist."}
```
```json
{"data":{"id":"0123456789abcdef01234567","version":4,"state":"closed","checkoutAt":"2026-12-31T12:00:00Z","workedSeconds":27000},"meta":{"requestId":"req-1"}}
```
```json
{"error":{"code":"SUMMARY_REQUIRED","message":"Add a work summary before checkout.","fields":{"summary":"Required"}},"meta":{"requestId":"req-2"}}
```

400 INVALID_REQUEST, 401 UNAUTHENTICATED, 403 FORBIDDEN, 404 NOT_FOUND, 409 CONFLICT or INVALID_TRANSITION, 412 STALE_VERSION, 413 TOO_LARGE, 422 VALIDATION_FAILED or field-specific code, 428 PRECONDITION_REQUIRED, 429 RATE_LIMITED with Retry-After, 500 INTERNAL, 503 UNAVAILABLE. Never echo raw input or internals.

## Route catalog

Commas between verbs denote independent operations. For collection GET,POST the input describes creation. Item routes use /{id}. PATCH accepts a nonempty subset of listed editable fields. DTOs contain id, version and listed output fields only. References such as Task use the same shape throughout. List responses wrap those DTOs. Owner-only fields require the indicated scope.

|Verb and path|Input|Output fields|
|---|---|---|
|POST /auth/signup|displayName,email,password|accepted boolean|
|POST /auth/resend or /auth/forgot|email|accepted|
|POST /auth/verify|token|verified boolean|
|POST /auth/reset|token,password|reset boolean|
|POST /auth/login|email,password|Me and rotated cookie|
|POST /auth/logout|none|empty|
|GET,PATCH /me|displayName,timezone,theme|Me = displayName,email,timezone,theme,verified|
|GET /workspaces and GET W|none|name,slug,ownRole|
|POST /invitations/accept|token|workspaceId,role|
|GET,POST W/invitations|email,role|email,status,expiresAt,role|
|DELETE W/invitations/{id}|none|empty, revoke|
|GET W/members and PATCH W/members/{id}|role,status|userId,displayName,role,status|
|GET,POST W/spaces and W/folders|name, plus spaceId,parentId? for folders|same input fields|
|GET,POST W/projects and GET,PATCH P|name,key,spaceId,folderId?,dueAt? (key immutable, status editable)|name,key,spaceId,folderId,dueAt,status|
|GET,POST P/members and PATCH P/members/{id}|userId,role (PATCH role or status only)|userId,role,status|
|GET,POST P/sprints|name,startAt,endAt|name,startAt,endAt,status|
|GET,POST P/milestones|name,dueAt|name,dueAt,completedAt|
|PATCH P/sprints/{id} or P/milestones/{id}|status planned/active/closed or completed boolean respectively|corresponding DTO|
|GET,POST P/tasks and GET,PATCH P/tasks/{id}|title,description?,priority?,parentId?,assigneeId?,reviewerId?,sprintId?,milestoneId?,startAt?,dueAt? (parent immutable, archive flag lead only on PATCH)|Task = input fields plus number,status,rank,completedAt,archivedAt|
|POST P/tasks/{id}/transition|to,beforeTaskId?,reason?|Task|
|GET,POST P/tasks/{id}/comments|body|body,authorId,createdAt|
|GET W/time/current|none|Session or null|
|POST W/time/check-in|empty object|Session = state,checkInAt,checkoutAt,workedSeconds|
|POST W/time/pause or W/time/resume or W/time/checkout|sessionId, summary required only for checkout|Session (checkout may omit checkInAt)|
|GET W/timesheets|start,end,userId?|Session plus userId,intervals[{startAt,endAt}],summary|
|GET,POST W/contacts|email|POST 202 accepted, GET peerId,displayName,status,requesterId|
|PATCH W/contacts/{id}|decision accept/decline/cancel|status,conversationId?|
|GET,POST W/conversations|group name,memberIds[]|kind,name,lastSeq,readSeq|
|GET,POST C/members and PATCH C/members/{id}|userId or PATCH status removed or transferOwnership true|userId,status,readSeq|
|GET,POST C/messages|GET afterSeq?, POST clientId UUID,body|seq,senderId,body,createdAt,clientId|
|POST C/read|seq|readSeq|
|POST C/typing or C/presence|active boolean|expiresAt|
|GET C/presence|none|userId,online,typing|
|GET,POST W/announcements|title,body,kind|title,body,kind,authorId,publishedAt|
|GET W/notifications and PATCH W/notifications/{id}|read boolean|kind,targetType,targetId,createdAt,readAt|
|GET W/events|Last-Event-ID header optional|SSE id, event kind and JSON {targetId,seq?}|
|GET,POST P/resources and GET,PATCH P/resources/{id}|title,kind,url? (kind immutable, archived flag on PATCH)|title,kind,url,sheets[{id,name,rowCount,columnCount}],archivedAt|
|GET P/resources/{id}/cells|sheetId,row,column,height,width|row,column,type,value,version|
|PATCH P/resources/{id}/cells|sheetId,edits[{row,column,type,value,baseVersion}]|updated cells[]|
|GET,POST W/stars and DELETE W/stars/{id}|targetType project/resource,targetId|targetType,targetId or empty|
|GET,POST W/recents|projectId|projectId,viewedAt|
|GET W/activity|projectId?|actorId,action,targetId,occurredAt|
|GET W/search|q,type?|type,targetId,label,projectId?|
|GET W/dashboard|start,end|activeProjects,openTasks,online,hours,projects[{id,name,progress,taskCount,dueAt}],statusCounts,asOf|
|GET P/reports or W/reports|start,end,userId? (employee scope only)|series[{start,end,counts,rates}],asOf,timezone|

Use scoped task lists with assigneeId, sprintId, status and due range for boards. Server queries combine permitted projects for My Work, calendar and timelines. Use [metric keys](DATABASE_SCHEMA.md) for counts and rates. Bound date ranges to 366 days. Proposed sheet defaults 1000 × 26, maximum 2000 cells per viewport and 200 unique edits per batch. Reject mixed sheets. On conflict return authorized coordinates and current versions for reconciliation.

## Account lifecycle

```mermaid
flowchart TD
  Signup --> Pending[Unverified account]
  Pending -->|consume email token| Verified
  Verified --> Login
  Login --> Session
  Invite[Admin email invitation] --> Match{Active invite and matching verified session?}
  Session --> Match
  Match -->|yes| Join[Consume invite and activate membership atomically]
  Match -->|no| Wait[Sign in or request replacement]
  Join --> Workspace
```

Invite links survive signup via a short-lived server handoff or reopening the email. Never consume on preview. Existing users sign in. Verification does not redeem an invite. Reject suspended memberships and avoid role changes on repeat acceptance. Bootstrap per D1. Forgot-password issues a distinct reset token. Successful reset increments authEpoch, revokes sessions and requires fresh login.

## Task workflow • D3

```mermaid
stateDiagram-v2
  [*] --> backlog
  backlog --> todo
  todo --> backlog
  todo --> inProgress
  inProgress --> todo
  inProgress --> review
  review --> inProgress: changes requested
  review --> done: approve
  done --> todo: reopen
```

Default priority normal, alternatives low, high and urgent. Assigned contributor or lead moves non-review work. Require an active assignee to start and a distinct active contributor or lead reviewer to submit. Only designated reviewer may return with reason or approve with all children done. Lead reopens with reason, clearing completedAt. Reopen parent before child. Freeze content during review and after completion. Lead may replace an unavailable reviewer with audit. Allow same-column reorder without status change. Validate neighbor scope and column. Reject other edges. Commit task, event, activity and outbox together.

## Attendance • D4

```mermaid
stateDiagram-v2
  [*] --> running: check-in
  running --> paused: pause
  paused --> running: resume
  running --> closed: checkout with summary
  paused --> closed: checkout with summary
  closed --> [*]
```

Check-in creates an open session and first interval. Pause closes only that interval with no summary required. Resume starts a new interval. Both checkout paths validate trimmed summary before any write, close a running interval if present and mark open false. Use one server timestamp per transaction. Reject client clocks, wrong owner, duplicate open sessions and illegal transitions. Invalid checkout leaves timer intact.

## Conversations • D5

```mermaid
sequenceDiagram
  participant A as Requester
  participant S as Service
  participant B as Recipient
  A->>S: Request by email
  S-->>A: Generic acknowledgement
  S-->>B: Pending request if eligible
  B->>S: Accept pending request
  S->>S: Commit contact, direct chat and participants
  A->>S: Send with clientId
  S-->>B: Message sequence hint
  B->>S: Fetch and advance read cursor
```

Resolve email only among active workspace members. Suppress self, missing and duplicate requests. Reciprocal request still requires explicit acceptance. Recipient can decline, sender can cancel. Terminal declined or canceled pairs may reopen with rate limits. Group creator becomes owner and adds active members directly. Owner can add, remove or transfer ownership. Transfer before leaving. Set joinedSeq to lastSeq + 1 on entry or reentry. No direct membership edits. Allocate sequence, message and outbox atomically. Reject receipts beyond lastSeq or before join baseline. Refresh ephemeral signals per [architecture](ARCHITECTURE.md).
