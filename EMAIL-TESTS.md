# KEZRBLX validation report

## Passed locally on this implementation

- Node 22+ with npm ci and node --test tests/*.test.js. 18 cases including verified principals, staff rejection, origin checks, private fields, HTML escaping, test recipient override, retry keys, worker authorization and signed, altered and stale webhook bodies. Resend and Supabase network calls simulated.
- psql -X -v ON_ERROR_STOP=1 -f tests/email-db.sql on a fresh, disposable PostgreSQL 18 cluster only. It creates roles and stub Auth and Realtime schemas. Transactions exercised RLS, role revocation, existing history mapping, wrong owner rejection, duplicate checkout, payment attestation, status and staff-reply triggers, preferences, retry leases and replayed webhook events.
- node tests/browser.cjs after installing Playwright Chromium, or EDGE=1 with Edge installed. Desktop 1440×900 and mobile 390×844. Synthetic SDK responses and blocked external traffic. Signup, forgot password, recovery exchange, password mismatch, successful password update, sign-out, login, dashboard, expired link, invalid hash, staff denial, responsive banner, metadata and document width checked. Screenshots written one folder above the repository.

## Release checks still required

Only use isolated recipients. Verify domain ownership, DKIM/SPF, SMTP sender, successful signup confirmation, invite, welcome and password-change emails. Test recovery in the same and a different browser, token expiry and replay, old password rejection, new password success, logout and refresh. Confirm a third party cannot read a customer order or approve their own payment. Review legacy matches and test restore from backups. Confirm guest checkout, chat takeover, notifications, staff access and dashboard preferences against the hosted schema. Test signed live webhooks, delayed events, failed sends and retries with the provider, including email rendering in Gmail and Outlook. Test scheduler, deployment protection, logs and redaction, admin-only access, bounce suppression and reconciliation. Check no duplicate delivery or unauthorized recipient. No production deployment or customer email is part of these tests.
