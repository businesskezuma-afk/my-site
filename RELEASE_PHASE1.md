# KEZRBLX release checklist

Preparation only. This file grants no migration, publication or DNS authority.
Keep production on main. Never promote Preview. Check the reviewed SHA, Node 24,
Vercel build command, authorization CI and stock CI before the release window.
Require a separate migration approval and the owner's exact publication approval
from AGENTS.md. A successful build does not grant either approval.

## Before database changes

1. Freeze writes including uploads and workers. Take a fresh encrypted database
   and Storage backup. Record role grants, RLS, settings and job state separately.
   Verify restore, counts, hashes and operator recovery access in isolation.
2. Run `node --test tests/release.test.js`. The manifest pins LF-normalized SQL.
   Compare live columns, constraints, grants, policies, RPC definitions and jobs
   against the restored baseline. Empty migration history does not establish
   missing objects. Record applied, missing or partial per file. Stop on drift
   and rehearse any reconciliation before changing production.
3. Stop upstream Auth, Storage, direct clients, callbacks, workers and retries.
   Drain transactions and HTTP queues. Confirm MFA recovery and admin access.
   Keep upstream isolation in place across both transactions and the backup gap.
   A maintenance banner alone cannot stop direct requests.
4. Require the operator package to run `supabase/release/isolate.sql` inside
   both transactions before changes. Stop on missing privileges, busy tables or
   pending work. Never grant extra rights on provider tables to force a pass.
   Transaction locks expire at commit. Keep the application gate held.

## Restricted provider tables

Keep the strict transaction lock gate. If it rejects a managed table, stop.
Do not grant new access, disable RLS or add triggers to provider tables.
Monitor auth.schema_migrations, storage.migrations, storage.buckets_vectors
and storage.vector_indexes with `supabase/release/provider-check.sql` under
the database operator in fresh read-only READ COMMITTED transactions. Use
ON_ERROR_STOP, a short statement timeout and search_path pg_catalog.
Record the returned digest at drain. Run `supabase/release/provider-verify.psql`
with that same expected_provider_digest after snapshot, before migration and
before reopening. Any mismatch, busy table, unexpected grant, missing coverage
or vector data requires a new review and backup.

ACCESS SHARE blocks destructive DDL but permits provider writes. Matching
digests are evidence of stable observations only. Keep Auth traffic, signed
uploads, vector clients and provider migrations quiescent. If the provider
cannot guarantee a maintenance window, retain HOLD for any release requiring
project-wide isolation. Do not treat a successful observation as a lock.

## Database window only

Use the reviewed transaction built from all 15 files in docs-phase1.sha256
order only for its reconciled baseline. If already applied or partial, stop
and reconcile before generating a new candidate. Never run sandbox fixtures.
Run `supabase/release/bootstrap.sql` inside the migration transaction before
step 1. Require a clean cron namespace or a compatible idle installation.
No intermediate commits. Roll back on the first error.

| Lines | Dependency order | Check before continuing |
| --- | --- | --- |
| 1–3 | Description → support → customer Auth/RLS | Anonymous access denied to private data, owner isolation, no legacy password reuse |
| 4–6 | Email → stock → staff MFA | Pending mail reviewed, no early dispatch, privileged RPCs require staff MFA |
| 7–10 | Activity → reviews → controls → order recovery | Preserve historical rows, require verified ownership for claims |
| 11–14 | Price → stock expiry → job reconciliation → item fields | Validate text prices, counts, quantities and reservation totals |

| 15 | Private recovery and UUID transfers | Verify private kez-recovery bucket, restrictive policy, transfer ledger and restricted file RPC |

Before commit, disable both scheduled jobs in the same transaction. Require
one inactive minute job each for kez-stock-expiry and kez-support-expire,
with the expected owner, database and command. Verify zero active jobs,
15 ledger entries and restored write guards from a fresh session after commit.
Keep customer writes closed until the approved compatible build passes login,
checkout and admin checks. Only after separate authorization release the gate
and resume the two jobs. Check execution history and deduplication.

## Auth and email handoff

- At approved cutover set Supabase Auth Site URL to https://kezrblx.xyz and
  allow the exact https://kezrblx.xyz/ callback. SITE_URL uses no trailing slash.
  Signup, password reset, email change and legacy invites return to root.
  Verify actual link handling and session recovery before opening access.
- Stage the same random 32-byte hex value in Vercel Production CRON_SECRET
  and Vault kez_dispatch_secret by secure input. Set kez_dispatch_origin to
  https://kezrblx.xyz. Never put credentials in SQL history, logs or Git.
  Exclude TEST_EMAIL, INVENTORY_LAB_ACCESS and Preview bypasses.
- Preserve the existing sandbox webhook until the production handler is live.
  Record event selection and rollback settings. If using the single slot, pause
  sandbox sends, drain pending retries, then switch to
  https://kezrblx.xyz/api/email-webhook in an approved window. Obtain the actual
  endpoint signing secret from Resend and stage RESEND_WEBHOOK_SECRET only
  in Production. Arrange a separately approved rebuild if required for activation.
  Subscribe to email.sent, email.delivered, email.delivery_delayed, email.failed,
  email.bounced, email.complained and email.suppressed. Verify unsigned rejection,
  signed receipt and replay deduplication before enabling regular traffic.
- Verify pg_net and Vault, rejected unauthenticated dispatch, queue recipients,
  and authorized /api/email-dispatch on an empty queue. Only then run the
  separate supabase/schedule-email.sql and check one active kez-mail job,
  successful HTTP responses and a single delivery per approved test event.

## Stop and recover

On auth, stock, data or delivery mismatch keep writes frozen, pause new workers,
retain the failure evidence and reconcile in-flight mail before retries.
Restore the prior webhook with its matching secret and Auth settings if changed.
Use the verified matching database, Storage and application versions together
under explicit rollback approval. Never reconnect legacy code to a partially
migrated database. Recheck counts, ownership and access before reopening.
