const { spawnSync } = require('node:child_process')

// GitHub Actions and Vercel start independently. Run the same suite here so
// Vercel cannot publish a failing security Preview while Actions is queued.
const branch = 'security/customer-auth-rls-migration'
const { VERCEL_ENV, VERCEL_GIT_COMMIT_REF } = process.env
if (!VERCEL_ENV || (VERCEL_ENV === 'preview' && !VERCEL_GIT_COMMIT_REF)) {
  throw new Error('Missing Vercel environment or Preview branch metadata')
}
if (VERCEL_ENV === 'preview' && VERCEL_GIT_COMMIT_REF === branch) {
  console.log('Checking security Preview authorization')
  const result = spawnSync(process.execPath, ['--test', 'tests/support.test.js'], {
    stdio: 'inherit',
    // The test fixtures need no deployment credentials.
    env: { PATH: process.env.PATH }
  })
  if (result.error) throw result.error
  if (result.status !== 0) throw new Error('Authorization checks failed. Preview blocked.')
  console.log('Security Preview authorization passed')
}
