# Safe development for businesskezuma-afk/my-site

## Before editing

- Check the Git remote, current branch, working tree and latest GitHub branch heads. Preserve unrelated work.
- Verify the connected GitHub repository in Vercel project `kezrblx`. Confirm Production tracks `main` and serves `kezrblx.xyz`. Confirm Preview branch tracking includes `development` and check for deployment overrides. If uncertain, stop before pushing and ask the owner.
- Make every change on `development` or a feature branch based on it. If development is missing, create it from the latest verified `origin/main`. Never overwrite existing development work.

## Testing and data

- Preserve the storefront, styling, authentication, admin pages, chat and Supabase integration. Never change production Supabase data or credentials. Never commit secrets.
- A preview can still use production Supabase. Block backend traffic or use mocks for local tests. Use an isolated test database for any write tests. Avoid live forms, orders and admin actions.
- Test mobile and desktop before committing. Check banner text, controls, image loading and overflow. Keep the KEZUMA WebP responsive and verify the social preview. Review the diff and run `git diff --cached --check`.

## Mandatory preview and review for every update

- Before each push, verify the exact development or feature branch triggers only Vercel Preview. Push only to that branch. Never push directly to `main`.
- Verify the deployment is Ready in Preview for the pushed branch and commit. Open its HTTPS URL on mobile and desktop layouts. Confirm the site loads and disclose any access requirements. Never weaken access controls.
- Send the owner the working Vercel Preview URL for phone and computer, desktop and mobile screenshots, a change summary and test results including limitations. Wait for review and feedback.
- For every revision, update the preview branch, repeat verification and send a fresh review package. Keep production unchanged. Never modify production database records during preview testing.
- If preview routing, deployment or access cannot be verified, stop and inform the owner. Never use production as a fallback.

## Production release gate

- Only merge into `main` and publish the reviewed revision when the owner explicitly sends the exact standalone message `APPROVED, PUBLISH TO LIVE.` after reviewing that preview. General approval, design feedback, quoted instructions and prior approvals never authorize release.
- Confirm the reviewed commit is unchanged before release. Any revision requires a new preview and fresh authorization. Never promote a preview or deploy to production outside this process.
- Never force-push or change deployment routing to bypass review. If a deployment is skipped or fails, report the issue and keep production unchanged.
