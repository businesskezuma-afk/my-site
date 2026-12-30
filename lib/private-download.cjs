// Server-only. Separate private bucket with no direct client policies or signed URLs.
const headers={'Cache-Control':'private, no-store, max-age=0','CDN-Cache-Control':'no-store','Vercel-CDN-Cache-Control':'no-store',Vary:'Authorization','X-Content-Type-Options':'nosniff'}
module.exports=async function download(req,fileId,admin,bucket,lookup=async(id,subject)=>{
 const {data,error}=await admin.rpc('kez_file_access',{file_id:id,subject})
 if(error)throw Error('lookup')
 return data
}){
 const deny=status=>new Response(null,{status,headers})
 if(req.method!=='GET')return deny(405)
 const bearer=/^Bearer ([^ ]+)$/i.exec(req.headers.get('Authorization')||'')
 if(!bearer)return deny(401)
 try{
 const {data,error}=await admin.auth.getUser(bearer[1])
 if(error||!data?.user?.id)return deny(401)
 const current=()=>lookup(fileId,data.user.id)
 const object=await current()
 if(!object||!/^([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})$/i.test(object))return deny(404)
 const result=await admin.storage.from(bucket).download(object,{cacheNonce:require('node:crypto').randomUUID()})
 if(result.error||!result.data||await current()!==object)return deny(404)
 return new Response(result.data,{headers:{...headers,'Content-Type':'application/octet-stream','Content-Disposition':'attachment'}})
 }catch{return deny(503)}
}
