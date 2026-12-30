# Isolated maintenance rehearsal

KEZ_MAINTENANCE=1 is a server environment flag. Leave unset for normal service. Vercel environment changes require a new deployment. Record both deployment IDs before a planned switch. Existing versions and direct Supabase clients can still write. Never use this flag alone to certify a freeze.

The six API handlers return 503 with Retry-After and no-store. Open Runtime documents check configuration every 30 seconds and on reconnect or page restore. Background tabs can delay checks. Reconcile provider retries by event ID before reopening.

Run node --test tests/*.test.js and build the static export before node tests/maintenance-ui.cjs. The browser drill uses mocked requests and synthetic factors. A failed challenge confirms factor selection only.

Before cutover, rehearse operator access, provider-level writer isolation including old deployments, direct Auth, signed uploads, service clients and queues. Verify denial with separate sessions and prove release. Never install local drill triggers on managed schemas. Stop if any path remains writable. Drain active operations and capture a fresh encrypted snapshot with MFA, storage and separate configuration inventory.

On failed validation keep writers held. Preserve any intervening writes for reconciliation. Restore into a separate isolated target, compare data, policies, grants, storage and Auth, and validate the matching previously recorded app version. Require owner approval before traffic changes. Reopen only after checkout, login, backup AAL2 and queue deduplication checks pass. Local PostgreSQL does not emulate managed Supabase services.
