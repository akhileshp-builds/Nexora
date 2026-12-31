# Phase 03 authentication

**Phase 04 update.** Use [workspace memberships](WORKSPACES.md) for authorization. The single-workspace notes and owner-only member actions below describe the earlier implementation. Login, recovery and first-owner bootstrap remain available.

The Phase 03 brief supersedes the open registration proposal in D1 and the earlier phase numbering. This implementation assigns one initial workspace ID per account and one bootstrap owner per deployment. It embeds scoped membership and up to 20 session records in each user document. Future multi-workspace membership requires migration before granting additional access.

## Setup

Use Node 24 and npm ci. Copy .env.example to .env.local for local development. Configure MONGODB_URI with a dedicated database and index creation privileges. Set APP_ORIGIN and NEXTAUTH_URL to the same canonical HTTPS origin without a trailing slash. HTTP is supported on localhost and 127.0.0.1 for local testing. Supply a unique NEXTAUTH_SECRET generated from at least 32 random bytes using a secret manager. Set RESEND_API_KEY and MAIL_FROM for a verified Resend sender. Disable email click tracking for token links. Restart after changing settings.

Set OWNER_EMAIL to the intended operator address in the private environment, run npm run bootstrap:owner once and remove OWNER_EMAIL afterwards. The script creates unique indexes and sends an invitation. A retry for the same invited owner rotates the link. An existing registered owner cannot be overwritten. Never share the invitation. Open it, choose a password and confirm the verification email. If verification delivery fails after registration, use /resend. The owner can invite and manage verified members from /workspace. Disabled accounts remain inaccessible through reset. Reactivation requires fresh login.

## Runtime contract

Auth.js next-auth 4.24.15 uses Credentials with encrypted JWT cookies and a MongoDB session allowlist. Auth.js handles CSRF for its POST endpoints under /api/auth. HTTPS uses secure, HttpOnly, SameSite=Lax session cookies. The encrypted device identifier maps to a SHA-256 digest in the user record. Every protected request checks active verification, session validity and server-assigned scope. Use sessionUser for protected server pages. Reject absent users before returning data. Expired and revoked tokens cannot authorize access. Session cookies may persist for 30 days. Server checks cap ordinary sessions at 12 hours with 30 minutes idle and remembered sessions at 30 days. New sign-ins evict the oldest device above the cap.

POST /api/v1/auth/{action} accepts strict JSON with exact Origin and X-Nexora header set to 1. Browser clients use submitAction. Responses contain accepted true or the shared error envelope. The following actions are available.

| Action | Fields | Access |
|---|---|---|
| signup | email, displayName, password, token | matching 7-day invitation |
| verify | token | pending account, 24 hours |
| forgot, resend | email | generic acknowledgement |
| reset | token, password | 30-minute reset link |
| logout-all | empty object | active session |
| invite, activate, deactivate | email | workspace owner |

Only token digests are persisted. Links carry 32 random bytes in the fragment. The form strips it from history and consumes it only on submission. Reopen the original link after refreshing. Each account has one pending purpose at a time. Conditional single-document updates consume it atomically. Verification activates membership. Reset and deactivation invalidate all device records. Passwords use Argon2id with 64 MiB, three passes and one lane. Password length is 15–128 characters.

MongoDB fixed windows limit login to five attempts per normalized address per 15 minutes and 300 per minute across the deployment. Custom actions allow 120 per minute each. Recovery and verification resend allow three per address per hour, invitations 20 per owner per hour. No forwarded IP is trusted. Resend and recovery execute after response. Provider failures require retry and are logged without message content. No durable mail queue is provisioned.

## Verification

npm test uses an isolated MongoDB 7.0.14 binary for authentication and captures the mail adapter. The first run downloads the binary. After npm run build, run npm run test:auth with Edge or BROWSER_CHANNEL=chrome and free loopback port 3291. This launches a temporary database and production server with synthetic credentials. Real email delivery requires a configured Resend sender and an authorized recipient.
