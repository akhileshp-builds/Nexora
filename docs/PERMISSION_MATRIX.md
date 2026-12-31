# Authorization • proposed D1–D9

The [Phase 04 workspace policy](WORKSPACES.md) supersedes the proposed workspace role columns. Project roles below remain planning guidance.

Deny by default. A verified session plus active workspace membership is the baseline. Project rights are additive only inside that project. A dash denies that role in isolation. Public visitors may use only public entry and identity flows. Verified nonmembers may manage their account, list their own memberships and redeem a matching invitation.

|Operation|Member|Workspace admin|Viewer|Contributor|Lead|
|---|---|---|---|---|---|
|Own profile, timesheet, timer, inbox and preferences|Own|Own|Inherited|Inherited|Inherited|
|Contact requests, group creation|Self|Self|Inherited|Inherited|Inherited|
|Read announcements|Yes|Yes|Inherited|Inherited|Inherited|
|Publish news, invite, suspend, change workspace roles|—|Yes|—|—|—|
|Create project, manage spaces and folders|—|Yes|—|—|—|
|Manage project roster|—|Yes|—|—|Yes|
|Read project, tasks, resources, history and reports|—|—|Yes|Yes|Yes|
|Star, recent and search|Accessible only|Accessible only|Yes|Yes|Yes|
|Comment, create tasks, edit sheets and links|—|—|—|Yes|Yes|
|Edit task fields and move work|—|—|—|Assigned|Any within rules|
|Approve or return review|—|—|—|Designated|Designated|
|Assign, prioritize, reopen, archive, manage sprints and milestones|—|—|—|—|Yes|
|Employee reports and timesheets|Self|Workspace|Inherited|Inherited|Inherited|
|Read or send chat, presence and receipts|Participant|Participant|Inherited|Inherited|Inherited|

Inherited means the workspace role still applies. Admin roster access returns IDs, names and roles only. Admin project creation adds the creator as first lead. Contributors may create unassigned or self-assigned backlog items. Group owners manage participants. Neither project leads nor admins gain access to other people's direct messages. No implicit delete, impersonation or export rights.

## Enforcement order

1. Resolve session user on the server. Match requested workspace to an active membership. Ignore role claims in headers and bodies.
2. Resolve project by workspace and ID, then active project membership for the current workspace membership generation. Validate every referenced folder, person, task, sprint, resource and parent against that same scope. Filter ancestors to visible paths. Never inherit access from a folder.
3. Require conversation membership and join sequence for chat. Scope personal records by owner. Recheck referenced objects on inbox, search, history, reports and live delivery. Suppress inaccessible rows before pagination and aggregation.
4. Apply role, ownership, state and field rules. Include scope and version in writes. Serialize sensitive mutations with membership revocations through conditional writes to membership guard fields in the same transaction. Retry transient conflicts with fresh authorization.
5. Reject removal of the last active admin or project lead. Serialize roster changes on the parent. Require reassignment before suspension where necessary. Increment membership generation on removal so rejoining cannot revive project or chat rights. Stop live delivery and clear private client state on workspace switch or revocation.

Return 404 for hidden objects, 403 for a forbidden action on a visible object. Log permission changes and denied operations without private content.
