import {prepareImage} from './image.js';
(()=>{
 const $=id=>document.getElementById(id)
 const base='https://hbldnqkdsigpidachkps.supabase.co'
 $('run').onclick=async()=>{
  const apikey=$('pub').value.trim(),token=$('ticket').value.trim()
  if(!/^sb_publishable_[\w-]+$/.test(apikey)||!/^[a-f0-9-]{36}$/.test(token))return
  $('run').disabled=true
  $('ticket').value=$('pub').value=''
  $('checks').replaceChildren()
  const check=(ok,msg)=>{if(!ok)throw Error(msg);const li=document.createElement('li');li.textContent=msg;$('checks').append(li)}
  const rpc=async(action,rid,qty=2)=>{
   const r=await fetch(base+'/rest/v1/rpc/kez_lab_run',{method:'POST',headers:{apikey,'Content-Type':'application/json'},body:JSON.stringify({action,rid,qty,token})})
   if(!r.ok)throw Error('RPC '+r.status)
   return r.json()
  }
  try{
   $('result').textContent='Checking sandbox…'
   const id=crypto.randomUUID(),start=await rpc('stock',id)
   check(start.available===5,'Five available units')
   const file=await (await fetch('/kezuma.webp')).blob()
   const clean=await prepareImage(new File([file],'banner.webp',{type:'image/webp'}),true)
   const path='kez-inventory-lab/'+start.path
   const upload=name=>fetch(base+'/storage/v1/object/'+name,{method:'POST',headers:{apikey,'Content-Type':'image/webp','x-upsert':'false'},body:clean})
   const denied=await upload('kez-inventory-lab/denied.webp')
   check([400,401,403].includes(denied.status),'Unapproved upload path rejected')
   const up=await upload(path)
   if(!up.ok&&![400,409].includes(up.status))throw Error('Upload '+up.status)
   const download=await fetch(base+'/storage/v1/object/public/'+path,{cache:'no-store'})
   if(!download.ok)throw Error('Download '+download.status+' after upload '+up.status)
   const blob=await download.blob()
   $('preview').src=URL.createObjectURL(blob);await $('preview').decode();$('preview').hidden=false
   check(blob.type==='image/webp'&&blob.size===clean.size,up.ok?'Uploaded and read back '+blob.size+' bytes of WebP':'Existing WebP read back')
   const order=await rpc('checkout',id)
   check(order.code===id&&order.state==='held'&&order.total===60&&order.available===3,'Checkout · ₱60 · 2 held · 3 available')
   check((await rpc('checkout',id)).available===3,'Retry did not reserve twice')
   check((await rpc('checkout',crypto.randomUUID(),4)).error==='unavailable','Overselling blocked')
   check((await rpc('cancel',id)).available===5,'Cancellation restored stock')
   const last=crypto.randomUUID()
   check((await rpc('checkout',last,1)).available===4,'One unit reserved for expiration test')
   $('result').textContent='Waiting for the 45-second hold to expire…'
   await new Promise(resolve=>setTimeout(resolve,46500))
   const end=await rpc('stock',last)
   check(end.available===5&&end.state==='expired','Expired hold released · 5 available')
   $('result').textContent='Sandbox tests passed'
  }catch(e){$('result').textContent='Stopped · '+e.message}
  finally{$('run').disabled=false}
 }
})()
