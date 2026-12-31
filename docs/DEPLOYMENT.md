# Deployment plan • D8

This plan authorizes no deployment. Use separate local, CI, staging and production databases, credentials, mail domains and backups. Synthetic fixtures only outside production. Select supported Node LTS, npm, Next.js, React, Mongoose and MongoDB releases together after checking engines, peers, support windows, license terms and security advisories. Record versions, SPDX identifiers and license obligations before installation. Keep one npm lockfile.

## Runtime dependencies

- Long-running Node instances behind HTTPS with SSE buffering disabled, heartbeat below idle timeout, graceful drain and reconnect. Use a shared release artifact and compatible server encryption configuration across instances.
- MongoDB replica set with transactions, TLS, private network access, scoped runtime user and separate migration identity. Test failover locally and in staging. See [MongoDB transaction prerequisites](https://www.mongodb.com/docs/manual/core/transactions/).
- Scheduler runs dispatch from the same release with a bounded lease loop. Keep queue age inside D9. Configure authenticated sender domain, delivery monitoring and sandbox mailbox. No real outbound email in tests.
- Validate APP_ORIGIN, MONGODB_URI, MAIL_API_KEY, MAIL_FROM, DELIVERY_KEY and RATE_LIMIT_KEY at startup. Inject secrets at runtime. Document placeholder names only. Use separate keys by environment and purpose.

## Release procedure

1. Require green [test gates](TESTING.md), approved D8 targets and a reviewed release record. Run npm ci and the production build in a clean environment. Promote the same immutable artifact.
2. Verify restore point. Inspect index plans, duplicate rows and migration compatibility. Apply additive changes under a migration lock. Record checkpoints for resumable backfills. Avoid destructive schema changes during rollout.
3. Deploy staging with scheduled dispatch. Check readiness for database, required indexes and configuration. Liveness checks process health only. Keep diagnostic details private.
4. After explicit production approval, canary application and scheduler with compatible event versions. Check login, workspace isolation, write/read, stream reconnect and delivery using approved test accounts. Expand only while metrics remain healthy.
5. Pause rollout on access failures, elevated errors, queue backlog or timing regressions. Drain unhealthy instances, pause incompatible consumers and restore the previous compatible artifact. Retain new records. Reconcile event IDs before replay. Restore data only under a separately approved recovery plan.

## Proposed service objectives and recovery

Pilot load assumption is 100 concurrent users, 100 streams and 20 API requests/second over 30 minutes. Target monthly availability 99.9%, p95 server reads under 400ms, writes under 800ms, reports under 3s and commit-to-inbox p95 under 5s. Measure successful eligible requests separately from errors. Alert on 5xx above 1% for five minutes, delivery lag above 30s, dead letters, repeated auth denials, pool saturation, disk pressure and missing backups.

Propose continuous point-in-time backup with daily encrypted snapshots, recovery point within 15 minutes and recovery within 4 hours. Confirm restore window and retention under D8. Quarterly restore to an isolated environment with outbound jobs disabled. Verify indexes, sample tenant boundaries, counts and event continuity. Record actual recovery times and gaps. Do not overwrite live data during drills.
