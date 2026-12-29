const mail = require('../lib/transport')
const {createHash} = require('node:crypto')
module.exports = async (req,res) => {
  const e=process.env
  res.setHeader('Cache-Control','no-store')
  if(e.VERCEL_ENV!=='preview'||e.VERCEL_GIT_COMMIT_REF!=='feature/resend-email-auth'||
     e.VERCEL_GIT_REPO_OWNER!=='businesskezuma-afk'||e.VERCEL_GIT_REPO_SLUG!=='my-site'||
     Date.now()>Date.parse('2026-12-29T14:25:00Z')||
     createHash('sha256').update(e.TEST_EMAIL||'').digest('hex')!=='d594c60dcd562086d105ad78f4746358b38b45e98f96cad7045d3fcfaa41394a'||
     mail.config(e).prod||req.headers.host!==new URL(e.SITE_URL).host)return res.status(404).end()
  if(req.method==='GET')return res.setHeader('Content-Type','text/html').end('<form method="post">KEZRBLX Preview 214 <button>Send one delivery test</button></form>')
  if(req.method!=='POST'||req.headers.origin!==e.SITE_URL)return res.status(403).end()
  let claimed=false, delivered=false, status=0
  const isolated=async(url,init)=>{
    const body=JSON.parse(init.body)
    if(url===e.SUPABASE_URL+'/rest/v1/rpc/kez_transport'){
      if(body.op==='claim'&&!claimed){
        claimed=true
        return Response.json({id:'sandbox-214-20261229',kind:'welcome',recipient:e.TEST_EMAIL,summary:{}})
      }
      if(body.op==='settle')delivered=!!body.arg.provider
      return Response.json(null)
    }
    if(url!=='https://api.resend.com/emails'||body.to.length!==1||body.to[0]!==e.TEST_EMAIL||status)throw Error()
    const payload={from:body.from,to:body.to,subject:'[Preview 214] KEZRBLX email delivery test',text:'This is a Vercel Preview delivery test. No action is required.'}
    const response=await fetch(url,{...init,body:JSON.stringify(payload)})
    status=response.status
    return response
  }
  const result=await mail.dispatch(new Request(e.SITE_URL+'/api/email-dispatch',{method:'POST',headers:{authorization:'Bearer '+e.CRON_SECRET}}),e,isolated)
  res.status(delivered?200:502).json({dispatcher:result.status,provider:status,accepted:delivered})
}
