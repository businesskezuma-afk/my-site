# Safe development for businesskezuma-afk/my-site

## Before editing

- Check the Git remote, current branch, working tree and latest GitHub branch heads. Preserve unrelated work.
- Verify the connected GitHub repository in Vercel project `kezrblx`. Confirm Production tracks `main` and serves `kezrblx.xyz`. Confirm Preview branch tracking includes `development` and check for deployment overrides. If uncertain, stop before pushing and ask the owner.
- Work on `development`. If missing, create it from the latest verified `origin/main`. Never overwrite existing development work.

## Testing and data

- Preserve the storefront, styling, authentication, admin pages, chat and Supabase integration. Never change production Supabase data or credentials. Never commit secrets.
- A preview can still use production Supabase. Block backend traffic or use mocks for local tests. Use an isolated test database for any write tests. Avoid live forms, orders and admin actions.
- Test mobile and desktop before committing. Check banner text, controls, image loading and overflow. Keep the KEZUMA WebP responsive and verify the social preview. Review the diff and run `git diff --cached --check`.

## Deployment

- Push only to `development` after confirming it triggers Preview. Verify the deployment environment, branch, commit and Ready status in Vercel. Share the preview URL and test results for review.
- Never push directly to `main`, merge a pull request, promote a preview or deploy to production without explicit owner approval for that specific action and revision. Past approvals do not carry forward.
- Never force-push or change deployment routing to bypass review. If a deployment is skipped or fails, report the issue and keep production unchanged.
