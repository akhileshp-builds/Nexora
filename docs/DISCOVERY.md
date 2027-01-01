# Phase 14 · Personal navigation and activity

Use Starred, Recents and Activity from the workspace sidebar. Ctrl+K or Cmd+K opens workspace search. Arrow keys move between the input and links. Enter opens the focused link and Escape closes the dialog. Search uses a 250 ms debounce and pages of ten authorized records plus available navigation shortcuts on the first page.

## Decisions and limits

- Recents default to 30 items per workspace membership. Set a limit from 1 to 100 in Recents. Reducing it trims older references. Opening a detail view refreshes its timestamp. Project and sheet views can each generate a visit when opened together. Tracking uses best-effort browser requests without offline replay.
- Starred supports up to 500 personal references. Star controls appear on project and task details, folders, open sheets and saved resource links. A resource is an HTTPS attachment or URL field identified by its sheet and URL. A folder opens the filtered sheet list. External destinations manage their own access.
- Each read resolves saved references against current project grants, archive flags, sheet permissions and saved links. Hidden references can reappear on restoration if retained. A new membership generation starts a separate library.
- Search matches literal text in project and task names and keys, folder and sheet names, registry values, attachment links, permitted directory names and emails, and accepted conversation names or direct peers. It excludes message bodies, pending requests and unread previews. Results use type order and return a next-page flag after access checks. Literal substring search can scan scoped rows and later pages revisit earlier matches. Benchmark large registries before rollout.
- Activity combines the most recent 100 authorized events ordered by UTC timestamp and event ID. The browser displays local time. Project activity includes task keys and transitions, project changes, work events and sheet revisions. Workspace activity also includes current active membership joins for directory readers and published, unexpired news delivered to the viewer. Membership creation time serves as the fallback for older join records. The feed reflects current permissions and is not an immutable historical archive.
- Work events show the actor and project. Only the worker and workspace admins or owners with project access receive checkout summaries. Security audit records remain in the administration feature.

## Contract

GET /api/v1/workspaces/{workspaceId}/discovery requires a session and active membership. Choose view=starred, recents, activity or search. Activity accepts optional projectId. Search accepts q up to 80 characters and a zero-based page. The result contains items. Search adds more and library views include limit.

Same-origin POST with the x-nexora header set to 1 accepts action visit with target, star with target and boolean enabled, or limit with integer limit. A target has kind and id. For resource targets include the sheet id as id and the exact saved URL as link. Identity and membership generation come from the server.
