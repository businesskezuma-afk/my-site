import {createClient} from '@supabase/supabase-js'
import maintenance from '../lib/maintenance.cjs'
import transport from '../lib/transport.js'
import download from '../lib/private-download.cjs'

export default {
  async fetch(req) {
    const paused=maintenance.response()
    if(paused)return paused
    const unavailable=new Response(null,{status:503,headers:{'Cache-Control':'no-store'}})
    try {
      const {url,prod}=transport.config(process.env)
      if(!prod && process.env.VERCEL_GIT_COMMIT_REF!=='feature/security-inventory-integration')return unavailable
      const admin=createClient(url,process.env.SUPABASE_SERVICE_ROLE_KEY,
        {auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false}})
      return await download(req,new URL(req.url).searchParams.get('id'),admin,'kez-recovery')
    } catch {return unavailable}
  }
}
