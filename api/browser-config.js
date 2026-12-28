// Only an explicitly publishable sandbox key is eligible for browser use.
module.exports = function config(req,res){
  const {VERCEL_ENV,SUPPORT_ENV,SUPPORT_SUPABASE_URL:url,SUPPORT_PUBLISHABLE_KEY:key}=process.env
  const valid=process.env.VERCEL_GIT_COMMIT_REF!=='feature/security-inventory-integration' && VERCEL_ENV==='preview' && SUPPORT_ENV==='preview' &&
    /^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url) &&
    url!=='https://ytrtivbepvpjbgdtuqrt.supabase.co' && /^sb_publishable_[\w-]+$/.test(key)
  res.setHeader('Cache-Control','no-store')
  res.setHeader('Content-Type','application/javascript; charset=utf-8')
  const isolated=require('../lib/inventory').config(process.env)
  res.end('window.kezSandbox='+JSON.stringify(!isolated&&valid?{url,key}:null)+(isolated?';window.inventoryPreview=true;window.labSupport='+JSON.stringify(process.env.VERCEL_GIT_COMMIT_REF==='feature/security-inventory-integration')+';window.labPublicKey='+JSON.stringify(isolated.apikey):''))
}
