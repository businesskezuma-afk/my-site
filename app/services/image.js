export async function prepareImage(file,opaque=false){
   if(!file.size||file.size>5242880)throw Error('Choose a nonempty image up to 5 MB.')
   const bytes=new Uint8Array(await file.slice(0,12).arrayBuffer())
   const sig=String.fromCharCode(...bytes)
   const type=sig.startsWith('\x89PNG\r\n\x1a\n')?'image/png':sig.startsWith('\xff\xd8\xff')?'image/jpeg':
    sig.startsWith('RIFF')&&sig.slice(8)==='WEBP'?'image/webp':''
   if(!type||type!==file.type)throw Error('Choose a genuine PNG, JPEG or WebP file.')
   const bitmap=await createImageBitmap(file)
   try{
     if(bitmap.width*bitmap.height>24000000||Math.max(bitmap.width,bitmap.height)>8192)throw Error('Choose a smaller image.')
     const scale=Math.min(1,2400/Math.max(bitmap.width,bitmap.height))
     const canvas=document.createElement('canvas')
     canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale))
     const context=canvas.getContext('2d')
     if(opaque){context.fillStyle='#0a100d';context.fillRect(0,0,canvas.width,canvas.height)}
     context.drawImage(bitmap,0,0,canvas.width,canvas.height)
     const clean=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',0.9))
     if(!clean||clean.type!=='image/webp'||clean.size>5242880)throw Error('Unable to prepare WebP within 5 MB.')
     return clean
   }finally{bitmap.close()}
 }
