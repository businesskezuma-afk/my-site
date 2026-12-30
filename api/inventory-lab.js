// Protected Preview only. Credentials stay in the current browser document.
module.exports=(req,res)=>{
 res.setHeader('Cache-Control','no-store')
 if(process.env.VERCEL_ENV!=='preview'||process.env.VERCEL_GIT_COMMIT_REF!=='feature/marketplace-inventory-ui-upgrade')return res.status(404).end()
 res.setHeader('Content-Type','text/html; charset=utf-8')
 res.setHeader('Referrer-Policy','no-referrer')
 res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self' https://hbldnqkdsigpidachkps.supabase.co; img-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
 res.end(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>KEZRBLX · Inventory sandbox</title><link rel="stylesheet" href="/market.css">
<style>body{background:#070e0a;color:#ecfff5;font:16px/1.5 system-ui;margin:5vh auto;max-width:680px;padding:12px}h1,output{color:#70ffbb}input{width:100%;box-sizing:border-box}label,output{margin:12px 0;display:block}img{width:100%}button{min-height:44px}</style>
<main class="kpanel"><small>KEZRBLX / PREVIEW ONLY</small><h1>Inventory sandbox</h1>
<p>Five test units · ₱30 each · 45-second holds. No payments, emails or customer details.</p>
<label>Sandbox publishable key<input type="password" id="pub" autocomplete="off"></label>
<label>Temporary lab ticket<input type="password" id="ticket" autocomplete="off"></label>
<button id="run" class="kbtn">Run upload and checkout tests</button>
<output id="result" aria-live="polite">Waiting for sandbox access</output>
<img id="preview" alt="Uploaded test banner" hidden>
<ol id="checks"></ol></main><script type="module" src="/inventory-lab.js"></script></html>`)
}

module.exports=require('../lib/maintenance.cjs').guard(module.exports)
