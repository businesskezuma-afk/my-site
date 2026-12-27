// Visual fixture only. No credentials, upstream requests, real orders or email dispatch.
const http=require('node:http'),fs=require('node:fs'),path=require('node:path')
const root=path.resolve(__dirname,'..')
const host='127.0.0.1:48173'
const files=['sandbox-store.js','store-controls.js','operations.js','reviews.html','vouch.html','activity.js','index.html','admin.html','market.css','storefront.css','stock.js','stock-admin.js','marketplace-client.js','support-client.js','support.css','kezuma.webp','kezuma-preview.jpg']
const catalog=[25,3,0].map((total,i)=>({id:'TEST-'+(i+1),account:['Sandbox fruit','Sandbox bundle','Sandbox item'][i],listing_type:'Item',price:[30,75,50][i],game:'Blox Fruits',status:'Available',product_description:'Test inventory only. No purchase or payment.'}))
const inventory=catalog.map((p,i)=>({product:p.id,total:[25,3,0][i],held:0,threshold:3,minutes:15}))
http.createServer((req,res)=>{
 const send=(type,body,status=200)=>{res.writeHead(status,{'content-type':type,'cache-control':'no-store'});res.end(body)}
 const json=(data,status)=>send('application/json',JSON.stringify(data),status)
 if(req.headers.host!==host||req.headers.origin&&req.headers.origin!=='http://'+host)return json({},403)
 res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; form-action 'none'; frame-ancestors 'none'; base-uri 'none'")
 const file=req.url.split('?')[0].slice(1)||'index.html'
 if(file==='api/browser-config')return send('application/javascript',"window.kezSandbox={url:location.origin,key:'offline'}")
 if(file==='sdk.js')return send('application/javascript',fs.readFileSync(path.join(root,'node_modules/@supabase/supabase-js/dist/umd/supabase.js')))
 if(file==='rest/v1/accounts'&&req.method==='GET')return json(catalog)
 if(file==='rest/v1/rpc/kez_stock')return json(inventory.map(b=>({...b,available:b.total,low:b.total<=3})))
 if(file==='rest/v1/rpc/kez_stock_admin')return json(inventory)
 if(file==='rest/v1/orders'&&req.method==='GET')return json([{order_id:'ORD-SAMPLE',date_added:'Sample',customer_name:'Sample customer',item_id:'TEST-1',price:'30',payment_method:'GCash',quantity:1,unit_price:30,inventory_state:'expired',status:'Cancelled'}])
 if(file==='rest/v1/rpc/kez_payment_states')return json({'ORD-SAMPLE':'reconcile'})
 if(file==='rest/v1/rpc/kez_controls')return json({revision:1,notice:'Sample inventory · Checkout disabled',contact:'mark.bnsacc1',gcash:true,bank:true,warning:3,minutes:15})
 if(file==='rest/v1/rpc/kez_store_metrics')return json({products:3,available:2,units:28,low:1,sold_out:1,orders:3,pending:1,completed:2,cancelled:0,revenue:90,customers:2,support:0,trend:[{day:'Sample day',orders:3,sales:90}]})
 if(file==='rest/v1/rpc/kez_inbox')return json({count:0,rows:[]})
 if(file==='rest/v1/rpc/kez_reviews'||file==='rest/v1/vouches'&&req.method==='GET')return json([{id:1,feedback:'Sample feedback for layout review only.',customer_name:'Sample',rating:3,status:'Approved',game:'Blox Fruits'}])
 if(file.startsWith('rest/v1/')&&req.method==='GET')return json([])
 if(!files.includes(file)||req.method!=='GET')return json({},403)
 const ext=path.extname(file)
 let body=fs.readFileSync(path.join(root,file))
 if(ext==='.html')body=body.toString().replace('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2','/sdk.js')
   .replace('const allowed = await verifiedAdmin(supabaseClient);','const allowed = true; // isolated visual fixture')
   .replace(/<body[^>]*>/,'$&<div style="position:sticky;top:0;z-index:99999;background:#143524;color:white;padding:10px;text-align:center">Local sample data · Read only · <a style="color:#84ffc4" href="/">Shop</a> · <a style="color:#84ffc4" href="/admin.html#inventory">Inventory</a> · <a style="color:#84ffc4" href="/reviews.html">Reviews</a></div>')
   .replace('</body>',`<script>document.addEventListener('submit',e=>{e.preventDefault();e.stopImmediatePropagation();alert('Read-only local sample')},true);document.querySelectorAll('input[type=password],#orderContact,#orderBuyerName').forEach(n=>{n.disabled=true;n.placeholder='Read only'})</script></body>`)
 return send(({'.js':'application/javascript','.css':'text/css','.html':'text/html; charset=utf-8','.webp':'image/webp','.jpg':'image/jpeg'})[ext],body)
}).listen(48173,'127.0.0.1',()=>console.log('Local visual preview http://'+host))
