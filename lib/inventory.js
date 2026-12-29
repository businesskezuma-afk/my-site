const {createHmac,randomUUID}=require('node:crypto')
const base='https://hbldnqkdsigpidachkps.supabase.co'
const bucket='kez-inventory-lab'
const uuid=/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/
function regularIntegration(env){
 return env.VERCEL_ENV==='preview' && env.VERCEL_GIT_COMMIT_REF==='feature/security-inventory-integration'
   && env.SUPPORT_ENV==='preview' && env.SUPPORT_SUPABASE_URL===base
   && /^sb_publishable_[\w-]+$/.test(env.SUPPORT_PUBLISHABLE_KEY||'')
   && !!env.SUPABASE_SERVICE_ROLE_KEY
}
function config(env){
 if(regularIntegration(env))return
 if(env.VERCEL_ENV!=='preview'||!['feature/marketplace-inventory-ui-upgrade','feature/security-inventory-integration'].includes(env.VERCEL_GIT_COMMIT_REF))return
 const [apikey,token,extra]=(env.INVENTORY_LAB_ACCESS||'').trim().split(':')
 if(/^sb_publishable_[\w-]+$/.test(apikey)&&uuid.test(token)&&extra===undefined)return {apikey,token}
}
function handler(env=process.env,request=fetch){
 return async(req,res)=>{
  res.setHeader('Cache-Control','private, no-store')
  const send=(status,message)=>res.status(status).json({error:message})
  const cfg=config(env)
  if(!cfg)return send(404,'Unavailable')
  if(req.method!=='POST'||req.headers.origin!=='https://'+req.headers.host||req.headers['x-inventory-preview']!=='1')return send(403,'Denied')
  if(!/^application\/json\b/i.test(req.headers['content-type']||''))return send(415,'JSON required')
  const {apikey,token}=cfg
  const {action,quantity,request:rid,image}=req.body||{}
  const rpc=async(op,params={})=>{
   const r=await request(base+'/rest/v1/rpc/kez_lab_catalog',{method:'POST',redirect:'error',signal:AbortSignal.timeout(9000),
    headers:{apikey,'Content-Type':'application/json'},body:JSON.stringify({token,action:op,...params})})
   if(!r.ok)throw Error('Sandbox unavailable')
   return r.json()
  }
  try{
   let result
   if(action==='upload'){
    if(typeof image!=='string'||image.length>699052)return send(413,'Use an image below 512 KB after conversion.')
    let data=Buffer.from(image,'base64')
    // Chromium may include a color profile. Keep only the single lossy frame.
    if(data.length>=46&&data.toString('latin1',0,4)==='RIFF'&&data.readUInt32LE(4)===data.length-8&&
       data.toString('latin1',8,16)==='WEBPVP8X'&&data.readUInt32LE(16)===10&&data[20]===32&&
       data.toString('latin1',30,34)==='ICCP'){
      const n=data.readUInt32LE(34)
      data=Buffer.concat([data.subarray(0,12),data.subarray(38+n+n%2)])
      data.writeUInt32LE(data.length-8,4)
    }
    // The browser encoder emits a still, opaque WebP with one VP8 frame.
    if(data.length<30||data.length>524288||data.toString('latin1',0,4)!=='RIFF'||data.readUInt32LE(4)!==data.length-8||
       data.toString('latin1',8,16)!=='WEBPVP8 '||data.readUInt32LE(16)+(data.readUInt32LE(16)%2)!==data.length-20||
       data.readUIntBE(23,3)!==0x9d012a||[26,28].some(i=>!data.readUInt16LE(i)||data.readUInt16LE(i)>2400))
      return send(400,'Use an opaque PNG, JPEG or WebP.')
    const authorization=req.headers.authorization
    if(!/^Bearer [\w.-]{20,4096}$/.test(authorization))return send(403,'Staff login required.')
    const check=await request(base+'/rest/v1/rpc/kez_lab_staff',{method:'POST',redirect:'error',signal:AbortSignal.timeout(9000),
      headers:{apikey,authorization,'Content-Type':'application/json'},body:JSON.stringify({op:'prepare'})})
    if(!check.ok)return send(403,'Staff access denied or upload limit reached.')
    const {key}=await check.json()
    if(!uuid.test(key))throw Error()
    const up=await request(base+'/storage/v1/object/'+bucket+'/'+key+'.webp',{method:'POST',redirect:'error',
     headers:{apikey,'Content-Type':'image/webp','x-upsert':'false'},signal:AbortSignal.timeout(10000),body:data})
    if(!up.ok)return send(502,'Upload failed. Previous image retained.')
    result={image:key}
   }else{
    if(!['stock','checkout','cancel','report'].includes(action))return send(400,'Unknown action')
    if(action!=='stock'&& !/^LAB-[A-Z0-9-]+$/.test(req.body.item))return send(400,'Select a test item')
    if(action==='checkout'&&(!Number.isInteger(quantity)||quantity<1||quantity>1000000))return send(400,'Invalid quantity')
    if((action!=='stock'||rid!==undefined)&&!uuid.test(rid))return send(400,'Invalid request')
    // Bind order references to this browser, including replay and cancellation.
    const session=(req.headers.cookie||'').match(/(?:^|;\s*)__Host-kez_lab=([a-f0-9-]{36})(?:;|$)/)?.[1]
    if(!uuid.test(session)){
     if(action!=='stock')return send(403,'Reload the test catalog.')
     res.setHeader('Set-Cookie','__Host-kez_lab='+randomUUID()+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=86400')
    }
    let id=null
    if(rid&&session){
     const hex=createHmac('sha256',token).update(session+':'+rid).digest('hex')
     id=[hex.slice(0,8),hex.slice(8,12),'4'+hex.slice(13,16),'a'+hex.slice(17,20),hex.slice(20,32)].join('-')
    }
    result=await rpc(action,{sku_id:req.body.item||null,rid_in:id,qty:action==='checkout'?quantity:null})
   }
   if(result.error)return send(409,'Not enough test stock. Refresh availability.')
   const {available,quantity:units,total,state,expires,code}=result
   return res.status(200).json({items:result.items,available,quantity:units,total,state,expires,code:code?'LAB-'+code.replaceAll('-','').slice(0,12).toUpperCase():null,
    image:uuid.test(result.image)?base+'/storage/v1/object/public/'+bucket+'/'+result.image+'.webp':null})
  }catch{return send(503,action==='upload'?'Check the staff session or sandbox availability.':'Inventory sandbox unavailable or expired.')}
 }
}
module.exports={config,handler,regularIntegration}
