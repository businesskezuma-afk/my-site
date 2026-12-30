import {authTransport} from './auth-gate.mjs'
export function createBackend(config, sdk, location=window.location){
  const liveStore = ['kezrblx.xyz','www.kezrblx.xyz','kezrblx.vercel.app'].includes(location.hostname)
  const storeConfigured = liveStore || !!config.kezSandbox
  function marketplaceClient(createClient, url, key, admin=false) {
    const auth = {
      storageKey: admin ? 'kez-staff' : 'kez-customer',
      storage: admin ? sessionStorage : {
        // Email confirmations may open in a new tab. Only share the PKCE verifier.
        getItem: k => (k.endsWith('-code-verifier') ? localStorage : sessionStorage).getItem(k),
        setItem: (k,v) => (k.endsWith('-code-verifier') ? localStorage : sessionStorage).setItem(k,v),
        removeItem: k => (k.endsWith('-code-verifier') ? localStorage : sessionStorage).removeItem(k)
      }, autoRefreshToken:true, persistSession:true, flowType:'pkce', detectSessionInUrl:false
    }
    if (liveStore) return createClient(url,key,{auth,global:authTransport})
    if (config.kezSandbox) return createClient(config.kezSandbox.url,config.kezSandbox.key,{auth,global:authTransport})
    return createClient('https://offline.invalid','offline',{
      auth:{...auth,persistSession:false,autoRefreshToken:false},
      global:{fetch:async (input,options={})=>{
        if ((options.method||'GET')==='GET' && new URL(input).pathname.startsWith('/rest/'))
          return Response.json([])
        return Response.json({message:'Test database not connected.'},{status:403})
      }}
    })
  }

  // General store auth and checkout remain disabled on inventory previews.
  function labSupportClient(admin=false,transport){
    return sdk('https://hbldnqkdsigpidachkps.supabase.co',config.labPublicKey,{global:authTransport,...(transport?{realtime:{transport}}:{}),auth:{
      storage:sessionStorage,storageKey:admin?'inventory-lab-staff':'inventory-lab-guest',
      persistSession:admin,autoRefreshToken:admin,detectSessionInUrl:false
    }})
  }

  async function verifiedAdmin(client, claim="store_admin") {
    try {
      const {data:{user},error}=await client.auth.getUser()
      if(error || !user?.email_confirmed_at || user.app_metadata?.[claim]!==true)return false
      const access=await client.rpc('staff_mfa_ok',{role_name:claim})
      return !access.error && access.data===true
    } catch { return false }
  }

  return {liveStore,storeConfigured,marketplaceClient,labSupportClient,verifiedAdmin}
}
