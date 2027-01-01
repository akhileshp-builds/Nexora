# Resources and registries · Phase 13

Open Resources for workspace sheets or a project's Resources tab for project sheets. Choose a folder before creating a sheet, or move an existing sheet within the same scope in Columns, folder and permissions. The default Prototype Registry contains Prototype Name, Category, Description, Owner, Demo URL, Repository URL, Deployment URL, Status, Created Date and Last Updated. Dates and owner are business fields entered by the editor. MongoDB tracks system timestamps separately.

## Implementation decisions and assumptions

- D6 favors plain values. Univer Sheets 1.7.0 core (Apache-2.0) was evaluated for workbook features. This version uses TanStack Table Core 8.21.3 (MIT) for typed registries and sorting. A general workbook engine and formula evaluation are outside this scope. The CSV and XLSX libraries Papa Parse, read-excel-file and write-excel-file are MIT licensed.
- Project access is checked on each request. Workspace-visible project viewers can read shared sheets. Only active non-viewer members with contributor or lead access can write project sheets. Workspace sheets require active membership and a non-viewer role for writes. An archived project blocks writes.
- The current creator membership generation and workspace owners/admins for workspace sheets or leads for project sheets manage structure, folder, sharing, duplication and archive/restore. Shared allows eligible editors to update rows and attachment links. Read-only restricts writes to managers and the creator. Private also restricts discovery and reads to those managers and the creator. Archived sheets retain data and history. No permanent deletion.
- Attachments are up to 12 HTTPS file links per sheet. Destination permissions are managed by the file host. Do not include bearer tokens in URLs. Nexora does not fetch, embed or upload linked files.
- This is a bounded registry with whole-sheet optimistic concurrency. It does not include simultaneous editing, formula calculation, Google Sheets synchronization or full workbook fidelity.

## Editing and exchange

Use column headers to sort, select a field to restrict search, and clear the view before pasting tab-separated ranges or reordering rows. Copy rows uses the filtered ordering. Export includes every row in storage order. Each registry supports up to 500 rows, 24 columns, 2,048 characters per cell and 200 KiB of serialized sheet data. Reads fetch 50 rows at a time and the client holds the bounded set for filtering and renders 25 rows per page.

CSV and XLSX files append rows to the open sheet. Use matching column names and order. The first worksheet is imported, with ISO date strings and true/false checkbox values. Input files are limited to 1 MiB. XLSX preflight limits declared expansion to 8 MiB and 256 entries. Use trusted files. No macros or formulas are run. Excel exports store literal strings. CSV and clipboard exports prefix formula-like content with an apostrophe, which may remain visible after importing as text.

Autosave batches changes after 600 ms of inactivity. Wait for Saved before navigating. A stale request returns HTTP 409 and leaves the local draft available. Export or copy the draft, reload the current version and reapply changes. The latest 20 revision summaries show actor IDs, actions, timestamps and row counts. They are a change log without snapshot rollback.

## API

Authenticated GET /api/v1/workspaces/{workspaceId}/sheets lists accessible sheets and folders. Supply projectId for project scope. Pass id and a zero-based page to fetch a sheet. Page zero includes revision summaries. Clients must restart a paged read when versions differ.

Same-origin JSON POST uses the x-nexora header set to 1. Include projectId or null. Create accepts action "create", name, folderId or null and a prototype boolean. Existing commands require id and version. Actions archive, restore and duplicate return the affected id and version. Save accepts action "save" and a sheet object containing name, access, folderId, attachments, columns and rows. Each column has a name, type and options array. Each row contains one string per column. Empty strings represent blank cells. Row changes, metadata and the revision commit together on a MongoDB replica set.
