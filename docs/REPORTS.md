# Reports and analytics · Phase 15

Open Reports in the workspace sidebar. Choose a category, period and filters. Refresh requests a new snapshot. CSV and XLSX include the filtered summary, project and employee tables, daily completions, current status totals, selected parameters and generation time. Exports use the same authorized response as the charts. Percentages are percentage points. CSV uses the shared spreadsheet injection guard. XLSX text stays literal and numeric metrics use numeric cells.

## Scope and assumptions

- Each query uses one MongoDB snapshot and one server as-of instant. The project set is limited to non-archived projects where the active viewer is the current lead or has explicit membership matching their workspace membership generation. Workspace visibility alone does not authorize analytics. Owners and admins have no project bypass.
- Workspace owners and admins can filter by active workspace members and see named employee rows within this project scope. Other members see only their own employee row, time and paired estimates. Their employee, workload and time views select themselves. Project task aggregates may include everyone on the project. No work summaries, messages, feedback text or security logs are returned.
- The directory uses active accounts and active memberships. Project totals can include unassigned work or historical contributions from former members, so named rows need not sum to the total. Employee rows are alphabetical. Bar charts show the first eight eligible rows, without ranking. The complete table remains available.
- The default is the current calendar month in the browser's IANA zone. Daily means today, weekly means Monday through Sunday, monthly means the calendar month, and custom accepts 1–366 inclusive dates. Luxon converts the first local midnight and midnight following the final date separately to UTC, including daylight-saving changes. Period metrics use [start, min(end, asOf)). Future days have no measured activity. Daily completions use the selected local date. A due date is a calendar date in that zone.
- Snapshot measures always describe current records. Current assignee, priority and status filters apply to tasks, comparisons and review events. A member filter uses the current assignee for tasks and the worker for sessions. Status and priority filters require a matching linked task for time. Project counts and milestones use only project scope. Tasks exclude Subtask records to avoid double counting. Tracked work includes subtask sessions and, without task filters, project-only sessions.
- Task records do not contain complete historical revisions. A reopened task leaves its previous completion cohort. A later completion is counted on its latest date. Changed assignments and deadlines can change attribution on recomputation. Review outcomes describe work currently assigned to a person, not that person's decisions as a reviewer. Do not interpret the report as a historical roster or a performance score.

## Metric dictionary

Counts are distinct current records unless specified. An empty count is zero. All rates use 100 times numerator divided by denominator, rounded to one decimal place after aggregation. An absent denominator, unavailable comparison or wholly missing estimate displays a dash and exports as blank. Hours are summed in milliseconds and divided by 3,600,000 before display rounding.

| Measure | Calculation and missing data |
|---|---|
| Projects, active projects | Count scoped projects and the subset currently marked active. |
| Total, assigned, unassigned | Count filtered tasks, those with an assignee and the difference. |
| Current task mix | Count each task once in its workflow status. Blocked and overdue are overlapping indicators. |
| Done now, pending, workload | Count Done and all other statuses respectively. Per-person workload is current pending assignments with blocked and overdue counts and pending estimates shown separately. |
| Completed in period | Currently Done tasks whose latest completedAt falls in the window. Missing timestamps contribute only to Done now. The line and daily table group these completions by local day, including elapsed days with zero completions. |
| Overdue, pending without date | Pending with due date strictly before today's local date at asOf. Missing or blank dates are counted separately. Due today is not overdue. |
| On-time rate | Completed in period with local completion date on or before due date divided by dated completions in that cohort. Undated is completed minus dated. |
| Blocked | Pending tasks with the independent blocked flag. Missing flags do not count. |
| Project progress | Done now divided by total filtered tasks. Workspace percentages use underlying counts, not mean project percentages. |
| Milestone completion | Current milestones with a completedAt timestamp divided by all current milestones in scope. No employee attribution. |
| Active hours | For each persisted interval sum max(0, min(end or cutoff, cutoff) minus max(start, range start)). Approved corrections replace original intervals. Count overlapping open sessions separately and treat totals as provisional. |
| Paused hours | Per session take clipped elapsed time between check-in and checkout or cutoff, subtract clipped active time and floor at zero. Gaps after interval corrections therefore count as inactive. Empty windows contribute zero. |
| Estimates | Count and sum known numeric estimates in hours, including explicit zero. Pending estimates use the pending subset and are original estimates, not predicted hours remaining. |
| Estimated versus actual | Pair each dated-in-period completion having an estimate with that assignee's task-linked intervals starting before completion. Sum the estimate once per matched task and compare with work through completion, including work before the selected window. Missing estimates, no matching log or no assignee exclude that pair. This differs from period hours. |
| Review acceptance | Count Review → Done events divided by Review → Done plus Review → In Progress events in the period. Repeated decisions count separately. Open reviews and reorder operations do not count. |
| Reopened tasks | Distinct project and task keys with a Done → To Do transition during the period. Each counts once even with multiple reopenings. |
| Sprint velocity | Top-level tasks in Done at manual sprint close, frozen by project and sprint. See [sprint scope and filtering](PLANNING.md#sprint-decisions). |

New workflow changes write taskKey and transition on the existing project activity record within the task transaction. Older data uses recognized transitions in the existing delimited event string. Unrecognized or unmatched history is excluded. Complex legacy keys containing the separator can be missed.

Employee context includes review outcomes, deadlines, workload and blockers. Task complexity and manager feedback have no structured source yet and remain unavailable. No estimate, priority, hours or task count substitutes for complexity or feedback. There is no composite score or ranking. D7 employee notice and monitoring policy remain organizational decisions before rollout.

## API and operations

GET /api/v1/workspaces/{workspaceId}/reports requires a signed-in active member. Required query fields are from and to (YYYY-MM-DD), and zone. Optional project and member are object IDs. Priority and status use the case-sensitive task enums with lowercase parameter names priority and status. Responses include asOf, filters, admin, projectOptions, memberOptions, summary, projects, people, workflow and daily. Invalid inputs use the shared validation envelope. Out-of-scope projects return 404 and unauthorized member filters return 403.

MongoDB pipelines match authorized workspace and project IDs before grouping. Time filters join tasks only when needed. Task completion, assignee, session start and linked worker indexes supplement the existing activity and milestone indexes. Each pipeline has a 15-second limit. The endpoint allows 40 requests per account per minute. Benchmark representative large workspaces before rollout. Recharts 3 and Luxon 3 use MIT licenses.
