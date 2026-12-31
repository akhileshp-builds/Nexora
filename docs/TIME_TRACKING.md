# Phase 08 • Project work

Time Tracking measures project work independently of office attendance. The Phase 08 request supersedes F5 and the earlier attendance roadmap label for this module.

## Runtime and storage

```mermaid
stateDiagram-v2
  [*] --> Working: check-in
  Working --> Paused: pause
  Paused --> Working: resume
  Working --> Completed: checkout with summary
  Paused --> Completed: checkout with summary
```

WorkSession has workspace, employee, project, nullable task, open flag, state, version, UTC check-in and checkout, intervals, summary, blockers, next steps, pending flag and correction history. A unique partial index on workspaceId and userId where open is true includes paused work. Multiple completed sessions can reference the same task.

WorkEvent stores action, server timestamp, session, resulting state and version, actor, request UUID and payload digest. Transactions serialize with workspace membership and project changes using the workspace revision. A unique workspace, actor and request key supports retries. Reusing a key with different data or sending a stale version returns conflict. A replica set and initialized indexes are required.

Only the server starts and ends live intervals. A pause ends the last interval. Resume adds a new one. Cancelling the summary form sends no command. Completed sessions retain their original event times after corrections. The timesheet clips each effective interval to the requested half-open period, sums milliseconds and truncates only for display. The browser projects server time with a monotonic clock and refreshes on load, focus, reconnection, cross-tab storage changes and every 30 seconds.

## HTTP contract

Use /api/v1/workspaces/{workspaceId}/time with the authenticated workspace session and standard response envelope. GET requires UTC ISO start and end up to 32 days apart. Optional userId selects an employee. Returns server now in milliseconds, allowed project IDs, the caller's current session, matching rows and visible pending approvals.

POST requires same origin, X-Nexora 1, JSON, action and a fresh requestId UUID per intent. Retry the same intent with its original UUID. All actions except check-in require sessionId and version. Success returns sessionId, state and version. See [strict schemas](../src/features/time/schemas/time.schema.js).

|Action|Additional fields|
|---|---|
|check-in|projectId and taskId (nullable)|
|pause, resume|None|
|checkout|Trimmed nonempty summary, optional blockers and nextSteps|
|correct|Zero-based interval index, replacement UTC start and end, reason|
|decide|Boolean approve|

## Implementation assumptions

- Project leads and contributors with active non-viewer workspace access can start and resume work on unarchived projects. The employee may still pause and finish after losing project access while retaining workspace membership. Inaccessible project details are hidden.
- A browser's local timezone defines calendar days and Monday-start weeks until profile timezone settings are available. The reviewing admin sees periods in their own timezone. Months follow calendar boundaries.
- A session owner can propose one interval replacement at a time on a completed session. An independent workspace owner or admin with project visibility can approve or reject it. Changes require positive, nonfuture, nonoverlapping intervals at submission and approval. AuditLog records request and decision. Session history retains before and after values, reason, reviewer and timestamps.
- No automatic checkout or attendance updates. Forgotten-checkout delivery awaits notification infrastructure and a reminder schedule.

## Verification

Run npm test with the disposable replica-set suite. Run npm run build then npm run test:auth for the authenticated browser workflow. The optional external database snapshot test remains opt-in.
