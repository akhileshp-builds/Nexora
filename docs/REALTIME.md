# Phase 09 • Real-time delivery

MongoDB owns all business data. Ably carries invalidations. There is no application WebSocket server. The browser connects to Ably and server functions use the REST SDK.

## Phase 10 changes

[Personal chat](PERSONAL_CHAT.md) activates direct conversation grants, contact and message events. Dedicated per-acceptance presence channels require presence and subscribe permissions. Business channels remain subscribe-only. contact.updated on user channels triggers grant renewal. message.updated on conversation channels invalidates history and delivery watermarks.

## Setup

Use separate Ably apps for development, preview and production. Set ABLY_API_KEY only on the server, with publish, subscribe and presence capability restricted to the app's nexora:v1 namespace. Set CRON_SECRET to an independent high-entropy secret in the same deployment. Restart after changing secrets. Never prefix either with NEXT_PUBLIC_. No Ably key disables the browser connection and post-response drain. Transactions still queue events. Monitor backlog during disabled periods.

The checked-in Vercel schedule invokes GET /api/internal/outbox every minute. Use a deployment plan supporting this cadence or replace the schedule with an equivalent external scheduler. It must send Authorization with Bearer followed by CRON_SECRET over HTTPS. Missing or incorrect credentials are denied. Without a scheduler, idle retries and crash recovery are delayed until another drain. Deployment also requires a MongoDB replica set and permission to initialize indexes.

## Authorization

POST /api/v1/workspaces/{workspaceId}/realtime/token requires a current authenticated session, same origin and X-Nexora set to 1. The server applies a per-user limit of 60 requests per minute, verifies active membership, and requests a two-minute Ably token with the authenticated user ID as clientId. The response contains data.token (Ably TokenDetails) and data.channels. It is never cached. No channel, identity or capability input from the caller is used.

Channel names are nexora:v1:{workspaceId}:{kind}:{id} with lowercase MongoDB ObjectIds. Only exact subscribe permissions are issued. Clients cannot publish, access history or request wildcards. Each renewal rebuilds the list from MongoDB.

|Kind|Scope ID and access|
|---|---|
|workspace|Workspace ID for active workspace members|
|project|Project ID returned by the same generation-aware visibility query as the dashboard|
|user|The authenticated user's own ID within the workspace|
|conversation|Conversation ID from an explicit active ConversationGrant matching workspace, user and membership generation|

Conversation grants default to none. The conversation service must maintain these grants transactionally on join and removal and scope each conversation to its workspace. No client-facing grant mutation exists. A removed member can retain an existing capability until token expiry. Current database guards still apply on every read. Invalidation traffic during that window may reveal event timing and type. Size-test the exact channel list before onboarding users with large project or conversation counts.

## Event contract

[Runtime schema](../src/features/realtime/contracts.js) validates the event before enqueueing, before publication and on receipt. Every event contains a UUID eventId, type, scope (workspaceId, kind and id), UTC timestamp, positive per-channel sequence and empty payload object. Consumers need only the authorized scope and event type to re-read affected records. Never include work summaries, messages, contact details or credentials. Ably message name and ID match type and eventId.

|Event|Kind|Refresh|
|---|---|---|
|task.created|project|Board, list and totals|
|task.updated|project|Task details, comments, ordering and progress|
|task.assigned|project|Assignments and My Work|
|project.updated|project, user or workspace|Project details or visible project list and grants|
|member.joined|workspace|Directory|
|work-session.updated|user|Own timer and timesheets|
|message.created|conversation|Conversation messages|
|message.read|conversation|Read state|
|contact.requested|user|Recipient's requests|
|notification.created|user|Personal inbox|
|announcement.published|workspace|Workspace announcements|

Notification and announcement events are contracts for future modules. Producers call enqueue inside the same Mongoose transaction that mutates business state. For narrower audiences use an authorized private channel and extend the schema explicitly.

## Reliability and recovery

```mermaid
sequenceDiagram
    participant App
    participant MongoDB
    participant Worker
    participant Ably
    participant Browser
    App->>MongoDB: Commit business write, channel sequence and outbox
    Worker->>MongoDB: Atomically lease due event
    Worker->>Ably: REST publish using stable event ID
    Ably-->>Worker: Acknowledge
    Worker->>MongoDB: Mark delivered if lease still matches
    Ably-->>Browser: Invalidate authorized scope
    Browser->>App: Reload guarded MongoDB snapshot
```

Workspace writes trigger a bounded post-response drain. The scheduler also claims pending events, up to 150 in a 35-second processing budget. Workers use 90-second expiring leases with unique ownership IDs. On failure the worker schedules exponential backoff with jitter up to roughly 15 minutes. A crash after publication can cause redelivery. Delivery is at least once. Delivered records expire after seven days. Pending rows never expire. Monitor overdue rows, rising attempts, realtime.deliveryFailed and realtime.drainDeferred. Repair credentials or malformed records before replay. Never mark an unconfirmed row delivered.

The workspace provider exposes useConnectionState, useSubscription(type, listener, optionalChannel) and useRecovery(listener). Channel attachment, reconnect, discontinuity and sequence gaps trigger MongoDB revalidation. The receiver keeps a bounded ID cache and monotonic per-channel high-water marks. It ignores duplicate and older signals. Revalidation covers the full current snapshot, including missed changes across channels. UI refreshes are coalesced and delayed while dialogs or text inputs are active to protect edits. Existing timer polling continues as a fallback.

## Verification

Run npm test for token and scheduler routes, grant isolation, outbox rollback, competing workers, retry IDs, invalid envelopes and simulated transport loss and recovery. Run npm run build then npm run test:auth for the authenticated app with Ably disabled.

For a configured staging smoke test, use separate accounts in two browsers. Confirm only a project member receives private task updates. Disconnect that browser, change a task, reconnect and verify the saved state. Remove the member, wait for expiry and verify renewal omits that channel. Check deliveredAt and confirm retries drain after a temporary provider outage. Never log tokens.
