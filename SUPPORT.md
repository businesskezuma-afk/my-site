# KEZRBLX support rollout

This branch is a release candidate. Do not apply SQL to the live project, merge or promote without the owner approvals in AGENTS.md. Database approval is separate.

See AUTH.md for the replacement customer login and required access policies.

## Before enabling traffic

The metadata review found RLS disabled on public.messages and public.users with anonymous SELECT and UPDATE privileges. Conversations and orders had broad public policies. The legacy storefront queries a custom users table by password, stores the returned row locally and changes passwords by email. These are **release blockers** outside the chat identity boundary. No customer rows were inspected in that review.

Treat legacy credentials as potentially exposed. Have the owner restrict public access urgently, investigate access logs and rotate affected credentials. Migrate customer login, reset, profile and history to verified Supabase Auth identities, remove browser access to passwords, revoke legacy grants and clear legacy sessions in a separately reviewed change. Do not just disable users access under the old UI. Verify admin-only write policies on accounts, settings, storage and vouches separately. Resolve other same-origin XSS risks before sharing order sessions with this origin. Avoid real data during testing.

## Architecture

- api/support.js runs a Node Vercel Function. The client only supplies text, action names, UUID retry IDs and checkout inputs. It cannot set a sender, model instructions, order result, identity or price. No model calls from browsers. No raw model output goes into chat.
- OpenAI Responses selects a language and a vetted intent from up to six recent customer turns. This is deliberately a bounded FAQ and triage assistant. No arbitrary recommendations, payment verification, delivery inference or tools selected by the model. Exact ORD- codes go straight to a server-authorized database lookup. A database status is displayed literally. Missing credentials, refusal or provider failure route messages to staff when storage is configured.
- Basic redaction is best effort. Customer text can include personal information. Publish a privacy notice, agree a transcript retention and deletion policy, and confirm permitted OpenAI processing before enablement. Store is false. Do not log bodies, cookies, secrets or bearer tokens.
- Checkout binds orders to a random 256-bit HttpOnly, Secure, SameSite=Strict host cookie, independent of legacy user IDs. Only its digest is stored with receipts. This proves possession of the checkout browser, not legal identity. Shared browsers share access until logout or expiration. A receipt expires after 30 days or sooner if the cookie expires. The session can only access its own new orders. History and vouch verification use the same scope (latest 100). Old orders, lost cookies, other devices and signed-out sessions require staff verification. Never disclose an order solely from a code. New orders use the server catalog price in PHP, even when the UI shows a USD estimate. Historical user_id is not asserted from local storage.
- Admin actions require a verified Supabase Auth user with app_metadata.support_admin set to boolean true by an authorized project administrator. Do not use user_metadata. Refresh staff JWTs following role changes. Existing orders UI uses the RLS staff policy.
- Only opaque refresh events travel over Supabase Broadcast. Treat them as untrusted. Chat snapshots are fetched through the endpoint. Public topics leak activity timing and can receive forged invalidations but carry no message data. Use private topics if timing is sensitive. A 12-second fallback reloads the active chat. One monitored order per thread, last 100 messages shown. New status transitions create posts once in PostgreSQL, never in the browser. Human takeover cancels pending AI. A new session starts after archive. Legacy chat rows are retained, excluded from new sessions and available only to authorized database operators.
- Set Vercel firewall limits too. PostgreSQL rate limits per IP and browser are not a substitute for distributed-abuse controls, spending limits or monitoring. Alert on 429, 503, RPC failures, failed broadcasts and pending support requests.

## Isolated Preview setup

1. Use a separate Supabase test project with the marketplace base schema, synthetic products and test staff. Never copy real records or secrets. Existing orders.id must be a unique UUID with a default. Validate field types, constraints, triggers, FK dependencies, publication settings, policies and grants. The repository does not contain a full baseline. Take a schema and data backup. Confirm no untrusted roles can create in public or execute privileged bypass functions.
2. Enable Supabase Cron (pg_cron) and Realtime Broadcast. Apply supabase/migrations/20261227000000_support.sql once as the database owner to the sandbox. It replaces policies and revokes direct browser grants on messages, conversations and orders. Review the policy diff first. Verify support_private is not an exposed schema. If Cron isn't available schedule SELECT support_private.expire() every minute as owner. Reads and writes independently enforce the 10-minute idle cutoff. The job also purges expired request IDs, receipts and rate buckets. Archived transcripts remain intact.
3. Set staff app metadata using the trusted Auth admin console or Admin API. Test both staff and ordinary signed-in users. The legacy login is not an admin identity.
4. In Vercel scope these variables to Preview for feature/customer-auth-rls only. Redeploy the branch. Keep automatic system environment variables enabled. Do not enter secrets in source, public build settings, chat or screenshots.

| Variable | Setting |
| --- | --- |
| SUPPORT_ENV | preview, matching VERCEL_ENV |
| SUPPORT_SUPABASE_URL | https://PROJECTREF.supabase.co for the sandbox |
| SUPPORT_PUBLISHABLE_KEY | Sandbox sb_publishable_ key. Only this public key and URL can reach the browser. |
| SUPABASE_SERVICE_ROLE_KEY | Sandbox service_role JWT, backend only. Never use the production key in Preview. |
| OPENAI_API_KEY | Project-scoped OpenAI API key with budget controls, backend only |
| OPENAI_MODEL | Optional Responses model supporting strict Structured Outputs. Default gpt-4.1-mini. |

Without a configured sandbox the preview blocks all Supabase requests and offers local quick help. Chat, auth writes and orders are unavailable. No simulated transactions. Production uses the existing browser publishable key and requires SUPPORT_ENV=production, production URL, matching service credential and the approved domain. Never reuse Preview secrets. Use HTTPS and a function timeout above 30 seconds.

## Validation and rollout

- Run node --test tests/support.test.js with Node 22 or newer. Run psql -X -v ON_ERROR_STOP=1 -f tests/support-db.sql only against a **disposable empty local cluster** as superuser. This test creates stub roles and schemas. Destroy the test cluster after use.
- In Preview, use two separate test browsers and staff. Verify language routing, order creation, wrong-session denial, delivery of one notification per actual status change, reconnection, timeout retries, offline fallback, staff takeover during inference, logout, archive after ten minutes, vouch eligibility and mobile input. Check no frontend secret exposure. Verify Supabase RLS using test credentials including unauthorized requests. Recheck full checkout and admin operations after policy changes.
- Do not publish before hosted tests and security remediation. Coordinate a maintenance window with the owner. Stage matching server settings and database changes with separate approval. The existing live client cannot use the hardened grants. Release only the reviewed revision using the repository workflow. On failure suspend checkout and direct buyers to human support. Preserve new orders, restore from reviewed backups if necessary and do not restore public access as a rollback shortcut.

References: [OpenAI Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs/), [Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security), [Supabase Broadcast](https://supabase.com/docs/guides/realtime/broadcast), [Vercel Node.js](https://vercel.com/docs/functions/runtimes/node-js).
