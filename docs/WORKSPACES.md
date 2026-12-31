# Workspace access and administration

## Phase 05 dashboard

Open /workspace and select a workspace. Team opens the directory. Admin appears for members with invitation, edit, suspension, removal, audit or rename rights. The server checks the view and rechecks writes. Settings includes session controls. The workspace picker remains available through the sidebar or profile.

Active Owners and Admins may create a project from Dashboard or Projects. POST the workspace command with action project and a trimmed name of 1–80 characters. The transaction stores a project and an audit event. A workspace-scoped normalized name key prevents duplicates. The creator is the initial lead. Active Projects and search currently include only that lead's active projects within the workspace and current membership generation. Removal increments generation so rejoining cannot restore earlier project access. Further project membership workflows remain for the projects module.

Phase 04 uses a transaction-capable MongoDB deployment. The application database identity needs collection and index creation rights. Run the initial owner bootstrap described in [authentication](AUTHENTICATION.md). On the first authenticated visit to /workspace each Phase 03 account imports its legacy workspace ID and role once. Existing member rows, including suspended and removed rows, prevent re-import. Legacy users appear in the directory after that first visit. Global disabled accounts remain blocked at login.

## Policy decisions

| Role | Maximum grants | Assignment scope |
|---|---|---|
| Owner | All seven grants and workspace creation | All roles, including promoting an existing member to Owner |
| Admin | Directory, invitations, access editing, suspension, removal, security audit and rename | Manager, Member and Viewer |
| Manager | Directory and invitations | Invite Members and Viewers |
| Member | Directory | Personal access |
| Viewer | Personal membership details | Personal access |

The permission checklist can narrow each non-owner role. Administrators may manage only targets whose permissions they hold and may delegate only their own grants. Directory permission exposes member names, emails, roles and status. Give directory access to staff who need to manage existing members. Self-management is blocked. Promote a second owner before another owner changes the first owner's access. An active owner must remain. Workspace suspension takes effect at the next protected request and preserves other workspace memberships.

## Workflow

Choose a workspace at /workspace. Open Invite member, enter the normalized employee email, select the role and review grants. An invitation lasts seven days. Resend cancels the previous record and issues a new one. A delivery failure leaves a pending invitation available for manual resend. Changing a member's grants or status cancels their outstanding invitations to prevent stale delegation.

New employees use the Resend link to register, verify their email and sign in. Existing users sign in directly. Both select Join on the workspace picker. The acceptance credential is the authenticated verified email matching a live, unconsumed invitation. Signup alone grants no access. The emailed random secret is hashed for signup. The server checks the inviter's current authority again on acceptance.

## API and data

GET /api/v1/workspaces/{workspaceId} returns the authorized console view. POST to the same path uses same-origin JSON with X-Nexora set to 1 and an action. Use /api/v1/workspaces/new for create with name. Rename requires name and revision. Invite takes email, role and permissions. Edit takes membership id, version, role and permissions. Suspend, restore and remove use membership id and version. Accept, resend and cancel use invitation id and version. Responses use the standard envelope. A stale version or duplicate returns 409. Reload to reconcile changes.

Workspace revision writes serialize changes. Membership has a unique workspaceId and userId pair. Removed rows are retained and a fresh acceptance reuses the row with a new version. Invitation has a unique pending workspaceId and emailKey pair and a unique digest. Role and Permission are global catalog models populated from the code-defined policy. AuditLog records actor, workspace, target, event, grants where applicable and UTC timestamps separately from activity history. The console shows the latest 30 events. Delivery occurs after commit.

Run npm test for isolated replica-set checks. Run npm run build followed by npm run test:auth for the browser workflow. Tests use synthetic identities and captured mail.
