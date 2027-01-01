# Phase 16 · Calendar, timeline and agile planning

## Calendar and scheduling

The Calendar sidebar view opens the current month. Daily, weekly and monthly navigation uses the browser timezone and Monday-based weeks. Select a day for its full agenda. A month cell shows three items before the expansion link. An event opens its task, project timeline, sprint list or announcement.

Project and milestone dates are stored as UTC midnight representations of calendar dates. Task start, due, review and sprint boundaries are ISO calendar dates. All use inclusive local day labels with no timezone shift. Only publication instants are converted to the requested IANA timezone, using the half-open interval from local midnight through the midnight after the final day. The conversion handles daylight saving changes.

GET /api/v1/workspaces/{workspaceId}/calendar accepts from and to as ISO dates, up to 42 inclusive days, and zone. Active membership and live project visibility are checked inside a snapshot read. Archived projects are excluded. Owners and admins can see scheduled announcement titles and times under the existing news history policy. Other members see only unexpired published news delivered to their current membership generation. Announcement bodies and audience lists are omitted.

In a project, Timeline scales the project and task bars to the earliest and latest scheduled dates. A single known date occupies one day. Missing dates remain unscheduled. Diamonds represent milestones. An unfinished item is overdue after its due day. Dependency links identify predecessors and flag predecessors due after a successor starts. These are advisory warnings. No edit, dependency change or sprint transition automatically moves a dependent deadline. Task writes check the project graph for missing, foreign, duplicate, self and circular dependencies.

A review date requires a reviewer and falls within any supplied start and due dates. In Review tasks without a review date appear on their due day with a fallback label. The existing authenticated notification worker alerts the assignee about approaching and overdue deadlines and the reviewer about explicit reviews due today or tomorrow, by UTC date. It checks active membership, project access, archive state and deadline preferences before delivery. Stable event keys deduplicate reminders. Live delivery requires the existing scheduler and Ably setup.

## Sprint decisions

Project leads with write access manage sprints under the existing project transaction. The planned start and end are inclusive and may be the same day. Dates express intent. Activation and completion are manual, independent of the calendar. Planned windows may overlap, with at most one active sprint per project.

The planning backlog contains all open top-level tasks without a sprint, regardless of workflow column. A task can belong to one planned or active sprint. Returning a task to the planning backlog preserves its workflow status. Subtasks remain attached to their parents and are excluded from velocity. Tasks already done at activation are released before capturing the initial count. Leads may add or release open tasks during an active sprint.

Closing freezes the start count, final scope count and Done count. The lead chooses whether incomplete work returns to the planning backlog or moves to a planned sprint in the same project. Completed tasks leave the live sprint assignment. No deadlines, workflow statuses or recorded time change. The closed sprint stores summary counts, not a per-task historical roster.

Progress is 100 times Done divided by the current or final assigned count. Empty scope has no percentage. Velocity is the number of Done top-level tasks at close, not story points or a productivity score. Later task edits do not alter the frozen totals. Project performance reports and exports include sprints closed during the selected local period within the existing analytics scope. Clear member, priority and status filters for whole-team snapshots.

## API

Project detail includes sprints and task sprintId and reviewDate. The existing same-origin projects POST accepts the following additional actions, each with projectId and the current project version.

| Action | Additional fields |
|---|---|
| sprint-create | name, goal, start, end |
| sprint-assign | sprintId, taskId, taskVersion, include boolean |
| sprint-start | sprintId |
| sprint-complete | sprintId, carryTo as a planned sprint ID or null |

Every write checks project access, lead authority and project version. Task assignment also checks the current task version. Reload after a conflict. Activation and closure operate on the latest committed task states in the serialized transaction, incrementing versions for affected tasks.
