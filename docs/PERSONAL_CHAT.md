# Phase 10 • Contacts and personal messages

## Access and lifecycle

One Direct document per workspace and sorted user pair serves as the contact relationship and, after acceptance, the direct conversation. A unique compound index enforces this identity. Requesters enter a full email, normalized with the authentication schema. There is no email search. Only the requester sees their submitted email on a pending request. Self, unknown, inactive, foreign, duplicate and reciprocal requests have the same acknowledgment. A valid pending row becomes visible to its sender, so possession of a full email may still reveal workspace eligibility. Requests are limited to 20 per account per hour.

```mermaid
stateDiagram-v2
  [*] --> Pending: exact address
  Pending --> Accepted: recipient accepts
  Pending --> Closed: recipient rejects or requester cancels
  Accepted --> Closed: either removes
  Closed --> Pending: new request
```

The service verifies current workspace membership, generation and pair participation. Admins have no override. Removal closes access and disables both conversation grants. Workspace removal closes the affected pairs in the same transaction. Accepting a new request uses the same conversation ID with a new history baseline and presence channel. Existing records are retained. Future retention decisions must consider backups and metadata.

## API and persistence

The guarded GET and POST endpoint is /api/v1/workspaces/{workspaceId}/chat. Use the standard session, origin and X-Nexora checks. See [commands](../src/features/chat/schemas/chat.schema.js). GET with no parameters lists pending and accepted peers, previews, personal preferences and unread counts. GET with conversationId returns the newest 30 messages in ascending sequence, an exclusive before cursor or null, and the peer's receipt watermarks. Optional search is a literal case-insensitive substring. Every page rechecks access and baseline.

|POST action|Input beyond action|
|---|---|
|request|email|
|accept, reject, cancel, remove|conversationId and contact version|
|send|conversationId, clientId UUID, body and optional replyTo sequence|
|receipt|conversationId, incoming seq and read boolean|
|edit, delete|conversationId, seq, message version and body for edits|
|react|conversationId, seq and emoji or null|
|preference|conversationId, pinned or muted key and boolean value|
|pulse|status and typing conversation ID or null|

Messages are stored in MongoDB with unique workspace, conversation and sequence keys plus unique sender-scoped client IDs. A transaction allocates the sequence, stores the message and queues an Ably invalidation. Replays with the original content return the original message identity. Changed payloads conflict. Recipients refetch authorized pages on events, reconnect, focus and fallback polling. Failed sends retain a retry action and reuse their UUID while the thread stays mounted.

## Presence and receipts

Ably presence is isolated to nexora:v1:{workspaceId}:presence:{presenceId}. Only the accepted participants receive subscribe and presence rights there. Business channels remain subscribe-only. Enable presence on the server Ably key as well. Membership changes refresh authorization. The short token lifetime still applies. Presence data contains availability and a typing flag, never a draft. A MongoDB heartbeat every 25 seconds provides fallback and last seen. Heartbeats expire logically after 60 seconds and typing after five seconds. Only accepted peers receive these values.

Sent means MongoDB committed the message. Delivered means the recipient client acknowledged receipt. Read advances a monotonic watermark only in the focused, visible conversation at the latest messages. Preview and search alone do not mark messages read. Publication is never a receipt.

## Policy assumptions

- Only the author can edit or delete for 15 minutes from creation. Deletion clears text, reply reference and reactions, retaining a sequence tombstone and retry digest.
- One reaction per participant per message. Picking it again clears it. Replies reference a message in the same accessible history.
- Muting excludes unread counts from the navigation badge. Conversations retain their own unread count. Pinning sorts above recency. Both preferences are private.
- Last seen is visible to accepted contacts. Availability is selected per browser session. No group chat or external messaging is included.

## Verification

Run npm test for isolation, duplicate commands, lifecycle, history, receipts and simulated presence. Run npm run build then npm run test:auth for separate browser contexts, contact acceptance, offline catch-up and replies. For live staging, verify both identities can enter only their shared presence channel and that removal prevents subsequent token renewal for that pair.
