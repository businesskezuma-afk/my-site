// Only an explicitly publishable sandbox key is eligible for browser use.
module.exports = function config(req,res){
  const {VERCEL_ENV,SUPPORT_ENV,SUPPORT_SUPABASE_URL:url,SUPPORT_PUBLISHABLE_KEY:key}=process.env
  if(VERCEL_ENV==='preview' && process.env.VERCEL_GIT_COMMIT_REF==='feature/security-inventory-integration' && req.headers?.['x-auth-drill']==='1'){
    res.setHeader('Cache-Control','no-store')
    res.setHeader('X-KEZ-Maintenance','1')
    res.statusCode=503
    return res.end('{}')
  }
  const valid=(process.env.VERCEL_GIT_COMMIT_REF!=='feature/security-inventory-integration' ||
    require('../lib/inventory').regularIntegration(process.env)) && VERCEL_ENV==='preview' && SUPPORT_ENV==='preview' &&
    /^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url) &&
    url!=='https://ytrtivbepvpjbgdtuqrt.supabase.co' && /^sb_publishable_[\w-]+$/.test(key)
  res.setHeader('Cache-Control','no-store')
  res.setHeader('Content-Type','application/json; charset=utf-8')
  const isolated=require('../lib/inventory').config(process.env)
  res.end(JSON.stringify({
    kezSandbox:!isolated&&valid?{url,key}:null,
    inventoryPreview:!!isolated,
    labSupport:!!isolated&&process.env.VERCEL_GIT_COMMIT_REF==='feature/security-inventory-integration',
    labPublicKey:isolated?.apikey
  }))
}

module.exports=require('../lib/maintenance.cjs').guard(module.exports)
