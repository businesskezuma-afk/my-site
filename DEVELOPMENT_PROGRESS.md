# Development progress

Branch feature/marketplace-inventory-ui-upgrade starts at 7ca9e76 (includes development, AI support, Auth/RLS and Resend). Production main stays unchanged. Never route an unconfigured preview to live data.

## Audit and email prerequisites
- index.html contains customer auth, catalog, checkout, account, wishlist and chat. admin.html handles catalog, payments, moderation and settings. admin-chat.html handles takeover. reviews.html lists reviews and vouch.html submits them.
- api/support.js and lib/support.js authenticate receipt ownership, rate limit and optionally use OpenAI. Preserve the fallback and human handoff. No live AI test. api/browser-config.js and marketplace-client.js fail closed on unknown previews. Email dispatch and webhook use lib/transport.js and mail_private. Temporary runner already removed.
- Checked sandbox catalog (text ID, numeric price, listing_type), orders (UUID, text price, no quantity), text settings and vouches. Existing checkout lacks row locks and price snapshots. Auth permits staff product writes. Add transactional guards, explicit item initialization and protected movement history before enabling quantity controls. Verify vouches using receipt ownership, not public order codes. Shared styles needed for separate pages and inline modals.
- Earlier tests: 18 Node cases, local disposable PostgreSQL and isolated browser checks passed. Resend delivered recovery, password changed and three synthetic order/welcome messages. Supabase still showed accepted. Only Vault installed at initial inspection.
- Pending: sandbox scheduler, signed callbacks, local confirmation and invite tests. No other customer addresses permitted.
## Remaining phases
1. Inventory schema, RPCs, expiration, concurrency tests and rollback.
2. Admin inventory, storefront stock and checkout.
3. Profile, orders, preferences, notifications, filters.
4. Admin, support and verified review workflows.
5. Security, responsive tests, preview screenshots, migration guide and draft PR. No live release authorized.
Local inbox passed signup and invitation acceptance, password creation, link scrubbing and replay rejection. Synthetic provider, real browser SDK. Fixed same-tab fragment handling. Added scripts/build-sandbox.cjs and supabase/sandbox for isolated timer and signed callbacks. Deployment pending.
## Email verification and Phase 1
- 5bbc346 deployed to the isolated project via Supabase Edge (kez-sandbox-mail), signed Resend events, Vault, pg_net and pg_cron. One new welcome job after two inserts, one attempt, delivered with event_at. Three older accepted events predate this endpoint. No production automation credentials. Rebuild with node scripts/build-sandbox.cjs. Disable the sandbox job with cron.unschedule('kez-sandbox-mail') and remove its webhook before retiring the function.
- 20261230000000_stock.sql and tests/stock-db.sql prepared. Disposable PostgreSQL 18 passed atomic create/edit, uninitialized refusal, negative and stale-price rejection, 25 to 10 to 8, repeated checkout, repeated payment, completion, return, cancellation, expiration, hidden restock and legacy checkout. Eight independent connections raced for one unit, yielding one order and one held unit. Hosted inventory migration not applied.
- Migration order after email migration. Back up first, pause Item checkout, schedule expiry every minute, initialize each Item explicitly and verify staff privileges before opening. Available equals unsold minus held. Only return after explicit staff authorization. To roll back pause writes, reconcile held/paid orders and preserve the audit ledger, stop kez-stock-expiry, restore original support and payment functions and their grants from pre-migration backup. Never roll back to unrestricted Item checkout while holds exist.
