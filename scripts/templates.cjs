// Generate Supabase SMTP template files. Keep link tracking disabled.
const fs=require('node:fs')
const {render}=require('../lib/email')
const folder='supabase/templates'
fs.mkdirSync(folder,{recursive:true})
for(const kind of ['signup','invite','recovery','password_changed']){
  const link=kind==='password_changed'?'{{ .SiteURL }}':'{{ .SiteURL }}#type='+kind+'&token_hash={{ .TokenHash }}'
  const {html,text}=render(kind,{},'{{ .SiteURL }}',link)
  fs.writeFileSync(folder+'/'+kind+'.html',html+'\n')
  fs.writeFileSync(folder+'/'+kind+'.txt',text+'\n')
}
