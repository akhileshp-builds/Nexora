# Phase 11 • Group and project channels

## Data and access

The existing Direct collection remains the conversation store to avoid migrating private histories. No kind denotes a direct pair. Groups use kind group and a unique group UUID key. Project conversations use kind project and the unique key project:{projectId} in the same workspace. All kinds share Message, receipt watermarks, personal mute and pin preferences, cursor pagination, idempotent sends, the conversation grants and the transactional outbox. Room membership changes increment version under the workspace transaction lock. Concurrent writes using the same previous membership version conflict.

|Operation|Group|Project|
|---|---|---|
|Create|Active workspace member with 1–99 accepted contacts|Automatically at project creation, or first Project Chat open or membership change for existing projects|
|Change name, description or image|Owner or group admin|Project name follows the project record|
|Add members|Owner or admin from their own accepted contacts|Project membership service only|
|Remove members|Owner removes any non-owner. Admin removes ordinary members|Project membership service only|
|Promote, demote, transfer|Owner only. Transfer changes the previous owner to admin|Project lead and assignments determine roles|
|Leave|Non-owner. Owner transfers first|Remove the project assignment|
|Pin messages|Owner or group admin|Project lead|
|Read, mute and acknowledge|Current participants|Explicit current project members, including project viewers|
|Post and react|Current participants|Project lead and contributors with non-viewer workspace access|

Workspace admin rights alone grant no conversation access. Workspace removal also removes room memberships. If the workspace removes a group owner, the first remaining admin, otherwise the first remaining member, succeeds them. A room without members is inaccessible. The group size limit is 100 including the creator.

Each join snapshots lastSeq into the participant baseline, read and delivery watermarks. History, search, pinned messages, replies, unread counts, message actions and file access require a later sequence. A new member cannot see an older reply excerpt. Removal or departure ends future API access immediately and disables new channel tokens. Outstanding short-lived tokens may receive invalidation signals until expiry. Previously downloaded copies cannot be recalled. Re-entry starts at the current sequence. Archiving a project removes chat access and restoring it re-enrolls current assignees with a fresh baseline.

## Chat contract

Continue using the [personal chat endpoint](PERSONAL_CHAT.md). The [strict command schema](../src/features/chat/schemas/chat.schema.js) is authoritative. The following actions extend POST.

- group takes name, description and members (accepted contact user IDs). project takes projectId and resolves the synchronized channel.
- profile takes name, description and optional image ID or null. add, kick, promote, demote and transfer take userId. These and leave require conversationId and room version.
- send additionally accepts up to 25 distinct active participant mention IDs and one attachment ID. Links are explicit HTTPS text links. The server never fetches linked URLs.
- pin takes conversationId, seq, message version and value. Shared pins differ from personal conversation ordering.
- convert takes conversationId, seq, message version, projectId and title. The task service creates an unassigned Task in Backlog with a copy of the message text. The user selects the destination and is warned that its readers will see the copy. Project conversations restrict conversion to the same project. No files or reply text are copied. The task and deduplication marker commit together. One conversion per message per destination. Later edits and deletion leave the independent task intact.

GET history adds pinned messages and participant receipt watermarks. Client acknowledgments drive delivery and read state. Message and membership invalidations contain no chat text. A group image is shared profile metadata visible to current members regardless of join date.

## Private files and quarantine

1. Configure a dedicated private Cloudflare R2 bucket with public development URLs and custom public domains disabled. Grant only bucket-scoped object access. Inject R2_ACCOUNT_ID, R2_BUCKET, R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY on the server. Give a separate scanner environment read-only bucket credentials and narrowly scoped MongoDB access. Never configure browser credentials.
2. POST raw bytes to /api/v1/workspaces/{workspaceId}/chat/files with conversationId, purpose (attachment or image) and URL-encoded name in the query. Use the normal origin and X-Nexora guards, authentication and a matching Content-Type. The application permits PDF, UTF-8 TXT, PNG and JPEG up to 4 MiB. Profile images must be PNG or JPEG up to 1 MiB. Rate limit is 30 uploads per 10 minutes per user. The handler checks actual stream length, type, extension and file signature or text encoding. These checks alone cannot establish safety.
3. The server uses signed S3 requests, random object keys and sanitized filenames. New ChatFile records are pending. Only the uploader can bind the ID to the same conversation. Pending files cannot be downloaded. Message files bind to one sequence. Missing credentials or unavailable scanning never bypass quarantine.
4. Schedule npm run scan:chat on an isolated worker with Node 24, MONGODB_URI, R2 settings, clamscan on PATH and regularly updated ClamAV signatures. Keep the worker outside request handlers. Run frequently enough for the backlog. Each run processes at most 50 pending files, verifies bytes against the stored SHA-256 digest, then pipes them to clamscan without a shell. Exit 0 marks clean, 1 marks blocked. Errors, timeouts or digest mismatches keep the file pending. Alert on nonzero job exits, blocked files and aging pending records. Investigate persistent failures before retrying. No end-user release endpoint exists.
5. GET the same endpoint with id. Every request rechecks current participation, scan result and the current image or visible nondeleted message binding, then verifies the digest again. The authenticated proxy uses no-store and nosniff. Only group images render inline. No reusable object URL or storage credential reaches the browser. Apply an approved retention policy to blocked, unbound and deleted-file objects. This phase performs no permanent object deletion.

## Verification

Run npm test and the authenticated browser suite. Automated storage tests use controlled bytes and simulated clean verdicts. Before enabling production file sharing, exercise a private staging bucket and isolated scanner, confirm pending and blocked reads fail, and verify removal denies an otherwise clean object. See [Cloudflare R2 signing](https://developers.cloudflare.com/r2/examples/aws/aws4fetch/) and [OWASP upload guidance](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html).
