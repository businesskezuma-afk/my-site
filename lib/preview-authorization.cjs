const { spawnSync } = require('node:child_process')
const { copyFileSync, mkdirSync, readdirSync, existsSync, unlinkSync } = require('node:fs')

// GitHub Actions and Vercel start independently. Validate build inputs before export.
const branch = 'security/customer-auth-rls-migration'
const { VERCEL_ENV, VERCEL_GIT_COMMIT_REF } = process.env
const localBuild = !process.env.VERCEL && process.argv.includes('--local')
if ((!VERCEL_ENV && !localBuild) || (VERCEL_ENV === 'preview' && !VERCEL_GIT_COMMIT_REF)) {
  throw new Error('Missing Vercel environment or Preview branch metadata')
}
const integration = ['feature/security-inventory-integration','feature/robux-username'].includes(VERCEL_GIT_COMMIT_REF)
const production = VERCEL_ENV === 'production'
if (production && VERCEL_GIT_COMMIT_REF !== 'main') throw Error('Production requires main')
if (production || (VERCEL_ENV === 'preview' && (integration || VERCEL_GIT_COMMIT_REF === branch))) {
  console.log('Checking deployment authorization on Node.js', process.version)
  if (!process.version.startsWith('v24.')) throw new Error('Protected builds require Node.js 24')
  const suites=['tests/support.test.js']
  if(VERCEL_GIT_COMMIT_REF==='feature/robux-username')suites.push('tests/robux.test.mjs')
  if(integration || production)suites.push('tests/inventory.test.js','tests/auth.test.js','tests/email.test.js','tests/release.test.js','tests/private-file.test.js','tests/stock-stream.test.js')
  const missing = suites.filter(file => !existsSync(file))
  if (missing.length) throw Error('Missing required authorization tests: ' + missing.join(', '))
  const result = spawnSync(process.execPath, ['--test', ...suites], {
    stdio: 'inherit',
    // The test fixtures need no deployment credentials.
    env: { PATH: process.env.PATH }
  })
  if (result.error) throw result.error
  if (result.status !== 0) throw new Error('Authorization checks failed. Deployment blocked.')
  console.log('Deployment authorization passed')
}

// Vercel packages api/ separately. Only publish the storefront's static files.
mkdirSync('public', { recursive: true })
// Discard only the generated copies of pages moved to the App Router.
for (const route of ['admin','admin-chat','reviews','vouch']) {
  const stale = 'public/'+route+'.html'
  if (existsSync('app/'+route+'/page.jsx') && existsSync(stale)) unlinkSync(stale)
}
for (const file of 'activity.js admin-runtime.js marketplace-client.js operations.js review-client.js sandbox-store.js staff-session.js stock-admin.js stock.js store-controls.js store-runtime.js support-client.js inventory-lab.js image.js'.split(' ')) {
  if (existsSync('public/'+file)) unlinkSync('public/'+file)
}
if (process.env.VERCEL_GIT_COMMIT_REF==='feature/marketplace-inventory-ui-upgrade') {
  copyFileSync('inventory-lab.js','public/inventory-lab.js')
  copyFileSync('app/services/image.js','public/image.js')
}
for (const entry of readdirSync('.', { withFileTypes: true })) {
  if (entry.isFile() && !entry.name.startsWith('next.config.') && /\.(css|webp|jpg)$/i.test(entry.name)) {
    copyFileSync(entry.name, 'public/' + entry.name)
  }
}

if (existsSync('app/page.jsx') || process.env.VERCEL || localBuild) {
  const build = spawnSync(process.execPath, [require.resolve('next/dist/bin/next'), 'build', '--webpack'], {stdio:'inherit'})
  if (build.error) throw build.error
  if (build.status !== 0) throw Error('Storefront export failed')
}
