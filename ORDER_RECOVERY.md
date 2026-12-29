# Historical order recovery

Preview only. Apply 20270103000000_order_recovery.sql after the Auth, support, mail and staff MFA migrations. Never populate the eligibility table from incoming requests. An operator must separately review the pre-cutover snapshot and explicitly enroll each unique completed order by its original UUID and exact order code in mail_private.recoverable. Exclude active checkouts, existing receipts and linked orders. Nothing is eligible by default.

Customers use Dashboard → Orders → Recover a past order. The integration Preview disables normal inventory customer authentication, so /recovery.html provides a separate in-memory sandbox login. Only use synthetic data there. Use the regular staff dashboard with store_admin and verified MFA. Lab access alone is insufficient.

1. Ask the signed-in customer for the request ID through authenticated support. Match the claimant’s authenticated UUID and request ID to the queue. If the channel is guest-only, require a separate verified channel bound to that UUID.
2. Verify ownership against independent original payment records and confirm control of the payer account through an existing verified channel. A code, email match, screenshot or knowledge of an amount alone is insufficient. Decline uncertain cases. Never request credentials, OTPs or card details.
3. Preserve the evidence in an access-controlled case system. Enter only its opaque CASE- reference. Approving attests to the manual review. No payment gateway verification is performed by this feature.
4. Approval creates an owner and a history receipt atomically without rewriting the original order, replaying payment, changing stock or resending checkout mail. Review decisions are recorded privately. Refresh before retrying. Missing or ineligible orders cannot be approved. There is no browser reassignment or undo. Escalate disputes to a trusted operator for separately authorized review.
5. Verify the approved order in customer history after refreshing. Monitor pending cases and abuse. Define retention and operational evidence procedures before live rollout.

Use tests/recovery.sql only on a fresh isolated PostgreSQL fixture. Run node tests/browser.cjs against a local build with mocked network. Never use a production order as a test fixture.
