# Nexora changelog

## 2026-12-31 • Phase 01 • Project foundation

- Initialized the JavaScript App Router, Geist, Tailwind themes, manual JSX shadcn configuration, root boundaries and status screen.
- Added server-only environment checks, cached Mongoose access, safe model reuse, JSON validation, error envelopes, request logging and process liveness.
- Added npm scripts, linting, formatting, CI checks, Vitest, a local HTTP smoke test and an opt-in read-only replica-set fixture. See [setup](../README.md).
- Live MongoDB verification remains blocked without a dedicated development URI. No hosting decision or deployment was made.

## 2026-12-31 • Phase 00 • Engineering planning

- Recorded permanent [engineering instructions](../AGENTS.md), [requirements and pending decisions](SRS.md) and [delivery gates](DEVELOPMENT_ROADMAP.md).
- Defined [architecture](ARCHITECTURE.md), [MongoDB model and metrics](DATABASE_SCHEMA.md), [HTTP and workflow contracts](API_CONTRACTS.md) and [permissions](PERMISSION_MATRIX.md).
- Specified [dashboard themes](DESIGN_SYSTEM.md), [threat controls](SECURITY.md), [verification](TESTING.md) and [deployment planning](DEPLOYMENT.md).

Documentation only. No application, dependency, database or deployment changes in the repository.
