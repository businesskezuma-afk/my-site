// Unconfigured non-production hosts may display the public catalog, never write to production.
const liveStore = ['kezrblx.xyz','www.kezrblx.xyz'].includes(location.hostname)
function marketplaceClient(createClient, url, key) {
  if (window.kezSandbox) return createClient(kezSandbox.url,kezSandbox.key)
  if (liveStore) return createClient(url,key)
  return createClient(url,key,{
    auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},
    global:{fetch:(input,options={})=>{
      const path=new URL(input).pathname
      if (!['GET','HEAD'].includes(options.method||'GET') ||
          !/^\/rest\/v1\/(accounts|settings|vouches)$/.test(path))
        return Promise.resolve(Response.json({message:'Read-only preview. Configure a test project.'},{status:403}))
      return fetch(input,options)
    }}
  })
}
