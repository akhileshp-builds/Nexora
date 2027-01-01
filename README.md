# Nexora

## Release and acceptance

Use Node 24 and npm ci in a clean checkout. See the [deployment runbook](docs/DEPLOYMENT.md), [security controls](docs/SECURITY.md), [staging checklist](docs/UAT.md), [onboarding guide](docs/ONBOARDING.md) and [Phase 20 decision](docs/phases/PHASE_20_RELEASE_ASSESSMENT.md).

Run npm run format:check, npm run lint, npm audit --omit=dev --audit-level=high, npm run test:ci and npm run build. Install Chromium with npx --no-install playwright install chromium and set BROWSER_CHANNEL=chromium and NEXORA_PUBLIC_CHECKS=1 before npm run test:auth and npm run test:release. Use a clean directory without local secret files. These tests need MongoDB 7.0.14 binary access and free loopback ports 3291 and 3294. They do not establish live provider readiness.

## Earlier setup notes

Phase 04 adds the [workspace and admin console](docs/WORKSPACES.md). Use a transaction-capable MongoDB replica set and sign in at /workspace to select a workspace or accept an invitation.

Phase 03 adds invitation-only authentication. See [authentication setup](docs/AUTHENTICATION.md) for environment variables, owner bootstrap and tests. With the application running, use `npm run test:browser` to check responsive public pages via Microsoft Edge (or set BROWSER_CHANNEL to chrome). PORT selects the local server port.

Phase 01 provides the Next.js foundation, a status page and a process health check. Business features are planned in [the roadmap](docs/DEVELOPMENT_ROADMAP.md).

## Local setup

Use Node.js 24.x and npm 11. From the repository root run

```sh
npm ci
```

Copy .env.example to .env.local (PowerShell command below). Skip this step if your file already exists.

```powershell
Copy-Item .env.example .env.local
```

Set APP_ORIGIN to the exact application origin without a trailing slash. Set MONGODB_URI to a private development connection string including a database name. Use a transaction-capable replica set for integration work. Never put credentials in public variables, Git, logs or screenshots.

```sh
npm run dev
```

Visit [localhost](http://localhost:3000) and [the health endpoint](http://localhost:3000/api/v1/health). Startup warns when database settings are incomplete. The status page and liveness route remain available. Each database operation requires validated configuration before connecting. No mail or other future integration credentials are needed. Restart after changing settings.

## Checks

| Command              | Purpose                                                   |
| -------------------- | --------------------------------------------------------- |
| npm run lint         | ESLint with Next.js Core Web Vitals and React Hooks rules |
| npm run format       | Apply Prettier to application and tooling files           |
| npm run format:check | Verify formatting                                         |
| npm test             | Vitest unit, HTTP contract and optional database tests    |
| npm run test:watch   | Interactive Vitest                                        |
| npm run test:smoke   | Check a running local server on port 3000 or PORT         |
| npm run build        | Compile the production application                        |
| npm start            | Serve an existing production build                        |

For the opt-in read-only transaction test, provision a disposable development replica set with a nexora_test database and fixtures collection. Inject NEXORA_TEST_MONGODB_URI through the test process environment only. Without that separate URI, Vitest skips the integration test. The suite never uses the application's URI for this check. No production credentials are required.

## Code organization

- src/app holds App Router boundaries, pages and thin route handlers. GET /api/v1/health returns only status and a generated request ID. It makes no database call.
- src/features/identity shows the directory convention for upcoming modules. Add implementation only in the relevant phase. Keep feature services, repositories and models under server.
- src/server contains server-only configuration, database, validation, logging and HTTP helpers. Use connectDatabase before queries and getModel for development-safe model reuse. Indexes and collections require explicit provisioning.
- src/components/ui and components.json use the [manual shadcn setup](https://ui.shadcn.com/docs/installation/manual) in [JavaScript mode](https://ui.shadcn.com/docs/javascript). Review generated changes before adding components. Use the shared cn helper and src/styles/tokens.css. Light and dark follow the OS.
- Use @/ for src imports. Keep secrets out of client props. Pass strict Zod schemas to readJson. Return only explicit response fields through withApi. See [engineering rules](AGENTS.md).

## Dependency review

Exact versions are in package.json and package-lock.json. Direct dependencies declare MIT except Lucide React (ISC) and Geist (OFL-1.1). Preserve attribution and license files. Review bundled assets and transitive terms before redistribution, particularly libvips in Sharp (LGPL), Lightning CSS (MPL) and caniuse-lite data (CC BY). No deployment or redistribution review is implied. ESLint 10 uses the Next plugin directly to avoid incompatible legacy preset peers.
