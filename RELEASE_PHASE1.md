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
3. Confirm pg_cron support, job ownership, MFA recovery and admin bootstrap.
   Keep the legacy app offline during incompatible Auth and RLS changes.

## Database window only

Use docs-phase1.sha256 in line order for outstanding migrations only.
Never run sandbox SQL, fixtures or a blanket push. Stop on the first error.

| Lines | Dependency order | Check before continuing |
| --- | --- | --- |
| 1–3 | Description → support → customer Auth/RLS | Anonymous access denied to private data, owner isolation, no legacy password reuse |
| 4–6 | Email → stock → staff MFA | Pending mail reviewed, no early dispatch, privileged RPCs require staff MFA |
| 7–10 | Activity → reviews → controls → order recovery | Preserve historical rows, require verified ownership for claims |
| 11–14 | Price → stock expiry → job reconciliation → item fields | Validate text prices, counts, quantities and reservation totals |

Check one active minute job each for kez-stock-expiry and kez-support-expire.
Review actual outcomes and job history. Keep customer writes closed until the
approved compatible build passes login, checkout and admin checks.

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
