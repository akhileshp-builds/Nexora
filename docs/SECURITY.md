# Threat model and controls

## Hosted release boundary

Follow the [deployment runbook](DEPLOYMENT.md). The server validates the environment, origin and Atlas database name. Database identities must also be isolated by cluster and environment. Never grant preview deployments or PR tests access to staging or production. Restrict deployment bypass to the staging test runner. Keep operator and synthetic account secrets out of the application.

Public health is liveness only. Readiness requires the dispatch bearer secret. Never share it with a public uptime monitor. Block traffic until release inspection and readiness succeed. Configuration warnings alone do not stop startup. Monitor outbox delay and scanner backlog independently.

Application request logs use generated IDs, timestamps, severity, event, status and duration. Error monitoring sends only server-selected categories and event metadata to Sentry with a two-second timeout. Delivery is best effort. Do not collect raw exceptions, cookies, query strings, email links, headers, object URLs or request bodies. Configure equivalent redaction at the edge, in provider logs and drains. Check a synthetic failure and verify retention and access policies before approval.

If exposure is suspected restrict traffic, disable the affected key, rotate in its own environment, redeploy and invalidate affected sessions. Check provider history and scoped audit records. Require a fresh acceptance run before reopening.

Protect credentials, invite links, project data, private chat, employee records and backups. Boundaries run from untrusted browsers through the Next.js process to MongoDB, then through scheduled jobs to email and operational systems. Treat authenticated insiders, malicious links, stolen sessions and faulty retries as threats. These are proposed controls, pending implementation and testing.

|Threat|Control|Evidence required|
|---|---|---|
|Credential stuffing and enumeration|Use a maintained Argon2id library with unique salts and deployment-calibrated cost. Generic login and email responses, comparable timing and shared account plus IP throttles.|Compare known and unknown responses. Exercise limits across replicas.|
|Session fixation and replay|Opaque random 256-bit secret, hash at rest, rotate on login and privilege changes. Secure HttpOnly SameSite=Lax host-only __Host- cookie at /. Check epoch, revocation, idle and absolute expiry every request.|Old cookies fail after reset, logout, suspension and expiry.|
|Invite or recovery theft|Purpose-bound single-use random secrets, hashed lookup, atomic consumption, matching verified email for invite. Build links from trusted origin. Exchange fragments via POST, scrub browser history, no third-party assets on redemption pages.|Replay, expired, wrong-purpose and wrong-email cases fail.|
|CSRF and cross-origin reads|Require exact trusted Origin, JSON and session-bound synchronizer token header on cookie mutations. Supply token via private app bootstrap. Verify origin on pre-session POSTs. Deny credentialed cross-origin access. No GET mutations.|Foreign forms, missing token and untrusted origins fail.|
|IDOR or privilege escalation|Apply [matrix](PERMISSION_MATRIX.md) in services to every query, write, aggregation, job and stream. Scope caches, disable shared private caching and constrain DTO fields.|Two-tenant fixtures and mid-stream removal.|
|NoSQL injection and mass assignment|Allowlist scalar fields and operators, build filters internally, escape search terms, cap input, depth, pagination and query cost.|Unexpected objects, dotted fields and arbitrary role or owner changes rejected.|
|Stored XSS, spreadsheet and link abuse|Render plain text, avoid raw HTML, restrict URLs to HTTPS without credentials, use noopener and noreferrer. Enforce nonce-based CSP, frame restrictions, nosniff, HSTS over HTTPS and no-referrer. Neutralize formula-like strings if export is introduced.|Review rendered chat, cells, comments and links.|
|Unauthorized files and SSRF|D6 disables uploads and remote previews. Any later file access requires private storage, scoped authorization before short-lived downloads, size/type validation and scanning.|No public object access or server-side link fetching.|
|Race, replay or queue abuse|Transactional guards, unique indexes, idempotency, bounded retries, lease expiry, recipient deduplication and connection quotas.|Race tests and dispatcher crash recovery.|
|Disclosure via telemetry or supply chain|Secret manager, encrypted transport and backups, least-privilege DB roles, server-only imports, lockfile review and redacted structured logs.|Scan client builds, logs and artifacts. Verify restored access controls.|

## Proposed operational defaults for review

Idle session 30 minutes, absolute 12 hours. Verification 24 hours, reset 30 minutes, invitation 7 days. Resend revokes prior purpose tokens. Increment epoch on password reset and invalidate privileged sessions on role change. Revalidate streams on heartbeat and before every event. Log security event type, pseudonymous actor, workspace, outcome, timestamp and request ID. Never store bodies, passwords, cookies, tokens, connection strings or raw email in logs.

Start with 5 login failures per account per 15 minutes plus 30 per IP, 3 recovery or resend requests per address per hour, 20 invites per admin per hour, 10 contact requests per user per hour, 60 messages per user per minute and 3 streams per user per workspace. Use shared atomic buckets with keyed identifiers, trusted proxy configuration and progressive delay. Preserve generic account responses when silently suppressing mail. Tune with load and accessibility testing.

Before real data, approve retention for accounts, messages, attendance, audit, jobs and backups, deletion exceptions, residency and incident ownership. On suspected leakage contain affected sessions and jobs, preserve redacted evidence, rotate affected secrets, assess scope, notify responsible owners and follow approved notification procedures. Test fixes before reopening.

Guidance for implementation review includes [OWASP authentication](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html), [OWASP CSRF](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html) and [Next.js data security](https://nextjs.org/docs/app/guides/data-security).
