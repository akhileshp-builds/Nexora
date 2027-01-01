# Staging acceptance record

Use a private staging deployment only. Follow [deployment](DEPLOYMENT.md) through owner verification first. Record SHA, deployment ID, UTC date, tester, browser, role, expected and observed behavior, sanitized evidence and defect ID for each item. Unchecked means unverified.

## Prepare and run

1. Inject staging target settings into the seed runner. Generate four distinct random 32-byte hex passwords in a vault as UAT_ADMIN_PASSWORD, UAT_MANAGER_PASSWORD, UAT_MEMBER_PASSWORD and UAT_VIEWER_PASSWORD. Run `npm run seed:staging -- --target=staging`. The transaction creates Nexora UAT 20 with four verified accounts named uat20-ROLE@example.test (lowercase role), project UAT Flight, a task and a completed time entry. Replay preserves the fixture and passwords. Use a fresh isolated staging database for a clean repeat. No emails are sent by seeding. This synthetic workspace is separate from the bootstrap owner's workspace.
2. In a clean runner use npm ci and npx --no-install playwright install chromium. Set BROWSER_CHANNEL=chromium, NEXORA_ENV=staging, APP_ORIGIN and independently verified UAT_ORIGIN to the same HTTPS staging origin. Provide the four passwords and, for protected staging, a staging-only [automation bypass](https://vercel.com/docs/deployment-protection/methods-to-bypass-deployment-protection/protection-bypass-automation) as VERCEL_AUTOMATION_BYPASS_SECRET. No database access needed. Run `npm run smoke:staging`. Require exit 0 and four successes. Each new browser context checks liveness, login, workspace, role and settings visibility, project and logout. Member checks stored intervals. Admin and Member check report totals.
3. Use separate browser profiles for manual work. Preserve the baseline day. Use controlled test inboxes for delivery, never example.test addresses. Disable test access and revoke runner secrets after acceptance.

## Sign-off checklist

- [ ] Owner receives Resend invitation and verification on the expected HTTPS domain. Confirm inbox receipt, sender authentication and expired/reused link rejection. Verify recovery with a separate controlled account.
- [ ] Admin invites a test member, changes permissions, creates a private project, assigns a Manager, publishes a targeted announcement and checks denied access after removal.
- [ ] Manager cannot directly create a project. In the assigned project assign work, adjust priority and review a different user's submission. Verify unrelated private data is absent from search.
- [ ] Member moves a task, edits a resource sheet and verifies persistence after reload. Check in, pause, refresh, resume, cancel checkout, then submit a summary. Reconcile intervals and pause against the timesheet.
- [ ] Viewer opens allowed content. Confirm edit, invitation, restricted reports and admin settings are denied, including direct navigation.
- [ ] For UAT Flight on 2025-01-15 UTC compare 09:00–11:00 elapsed less 30 minutes paused with 1.5 active and 0.5 paused hours in reports and export. Check adjacent days exclude the entry.
- [ ] Exchange messages with two participants. Confirm live Ably frames and in-app unread updates before refresh. Disconnect, reconnect and check recovery without duplicates. Confirm an outsider receives nothing and a revoked member cannot renew access.
- [ ] Upload a harmless allowed file. Confirm pending quarantine, worker clean verdict, authorized download, denial for a third account and no anonymous bucket access. Test scanner outage and recovery.
- [ ] Confirm cron dispatch, protected readiness, TLS, sanitized Sentry test event, alert delivery, isolated restore and rollback rehearsal. Attach timings.
- [ ] Obtain dated admin, manager, member, viewer, operations and security sign-offs. Resolve access or data discrepancies before requesting explicit production approval.
