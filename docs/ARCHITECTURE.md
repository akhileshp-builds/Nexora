# Architecture and design review

One Next.js App Router deployment owns HTML, API, streaming and domain code. Run database consumers on Node.js. A scheduled command from the same repository handles durable jobs. It shares the service layer and release version. No separate HTTP backend.

```mermaid
flowchart LR
  Browser -->|navigation| RSC[Server Components]
  Browser -->|JSON and SSE| API[Route handlers]
  RSC --> Service[Feature services]
  API --> Service
  Service --> Policy[Session and scope policies]
  Service --> Repo[Scoped repositories]
  Repo --> Models[Mongoose models]
  Models --> DB[(MongoDB replica set)]
  Jobs[Scheduled command] --> Service
  Jobs --> Mail[Email adapter]
  DB -->|durable event cursor| API
```

Server Components call authorized queries directly. Client islands own theme, overlays, drag state, chat and grid interaction. Return allowlisted DTOs. Validate unknown input at boundaries and enforce invariants in services. Mark server modules server-only, forbid client imports by lint and build tests, and avoid private shared caches. Reuse a bounded connection pool per process. Feature owners expose service methods to other modules. Inject transaction sessions through repositories. Keep third-party calls outside retryable transactions.

## Target tree

Brace groups enumerate siblings. Bracketed names are dynamic routes. Expand the feature template for each listed domain only as needed. This is a destination map, not a scaffolding instruction.

```text
/
  AGENTS.md  README.md  .env.example  .gitignore
  package.json  package-lock.json  jsconfig.json  components.json
  next.config.mjs  eslint.config.mjs  postcss.config.mjs
  docs/  (Phase 00 documents)
  public/{brand,demo}/
  scripts/{bootstrap-admin,migrate,indexes,dispatch,backfill-reports}.js
  migrations/
  .github/workflows/{checks,release}.yml
  src/
    app/
      layout.jsx  globals.css  error.jsx  not-found.jsx
      (public)/page.jsx
      (public)/{login,signup,verify,forgot-password,reset-password,invite}/page.jsx
      (account)/{workspaces,settings}/page.jsx
      (workspace)/w/[workspaceId]/
        layout.jsx  loading.jsx  error.jsx  page.jsx
        {my-work,projects,tasks,time-tracking,timesheets,team,resources,reports,calendar,starred,recents,settings,notifications,messages}/page.jsx
        projects/[projectId]/
          page.jsx
          {board,timeline,sprints,members}/page.jsx
          tasks/[taskId]/page.jsx
          resources/[resourceId]/page.jsx
        messages/[conversationId]/page.jsx
      api/v1/
        auth/{signup,verify,resend,login,forgot,reset,logout}/route.js
        me/route.js  invitations/accept/route.js
        workspaces/route.js
        workspaces/[workspaceId]/
          route.js
          {members,invitations,spaces,folders,projects,contacts,conversations,announcements,notifications,events,stars,recents,activity,search,reports,dashboard,timesheets}/route.js
          time/{check-in,pause,resume,checkout,current}/route.js
          projects/[projectId]/
            route.js
            {members,tasks,sprints,milestones,resources,reports}/route.js
            tasks/[taskId]/{transition,comments}/route.js
            resources/[resourceId]/cells/route.js
          conversations/[conversationId]/{members,messages,read,typing,presence}/route.js
          (add [id]/route.js below each item-addressable collection in API_CONTRACTS)
    features/
      {identity,workspaces,projects,tasks,time-tracking,contacts,messaging,notifications,resources,reports,discovery,dashboard}/
        components/FeaturePanel.jsx
        hooks/useFeature.js
        schemas/entity.schema.js
        server/
          services/entity.service.js
          repositories/entity.repository.js
          models/entity.model.js
          policies/entity.policy.js
          dto/entity.dto.js
    components/{ui,layout,feedback}/
    lib/{dates,format,constants,utils}/
    server/{auth,authorization,db,env,http,logging,events,rate-limit,integrations/email}/
    styles/tokens.css
  tests/{unit,integration,contracts,e2e,accessibility,load,fixtures}/
```

Use singular real entity names in place of entity. Phase 01 uses npm and manual shadcn configuration for JSX. See [setup and dependency review](../README.md). The tree above is the full target. Phase 01 adds a public api/v1/health route, src/instrumentation.js and an empty identity feature structure as the starting convention.

## Delivery and recovery

```mermaid
sequenceDiagram
  participant Publisher
  participant Recipient
  participant Service
  participant Mongo
  participant Dispatcher
  participant Stream
  Publisher->>Service: Publish news
  Service->>Mongo: Commit news, audit and outbox together
  Service-->>Publisher: Created
  Dispatcher->>Mongo: Claim lease and page active recipients
  Dispatcher->>Mongo: Upsert inbox rows by event and user
  Stream->>Mongo: Read committed rows after cursor and check rights
  Stream-->>Recipient: Invalidate authorized views
```

Use authenticated same-origin Server-Sent Events (SSE) for one-way updates and HTTP for writes. Stream handlers tail persisted notification and conversation changes with bounded polling per instance. Send IDs and sequence hints only. Recheck scope before each delivery. Heartbeats renew presence via HTTP. Typing expires after 5 seconds and presence after 60 seconds without refresh. Ignore expired rows even before cleanup. Reconnect with Last-Event-ID, refetch missed messages by sequence and refresh inbox on cursor expiry. Dedupe by event ID. Fall back to paged polling.

Fan out task assignments, review outcomes, messages and announcements in bounded batches. Snapshot audience eligibility at publication using membership start time, recheck at delivery. Retry expired leases with backoff, quarantine repeated failures and alert. Email jobs reference a token record with an encrypted short-lived delivery payload. Purge it after dispatch. Provider retries may duplicate mail, so use a stable provider key.

## Review

A single transaction boundary simplifies permissions and event delivery. Membership write guards and per-conversation sequence allocation can serialize high-volume writes. Measure contention, stream connection budgets and fan-out lag before adding infrastructure. Streaming depends on proxy buffering and host timeouts. Reports depend on immutable history from day one. D1–D9 in [SRS](SRS.md) gate implementation. Revisit database access patterns after realistic load tests.
