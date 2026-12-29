// Generate SQL only. For the integration sandbox after storefront-reads.sql.
// Do not replay baseline migrations or change the shared mail and storage setup.
const fs=require('node:fs'), path=require('node:path')
function body(suffix){
 const dir=path.join(__dirname,'../migrations')
 const files=fs.readdirSync(dir).filter(f=>f.endsWith('_'+suffix+'.sql'))
 if(files.length!==1)throw Error(suffix)
 const sql=fs.readFileSync(path.join(dir,files[0]),'utf8').replaceAll('\r','')
 if(!/^begin;$/m.test(sql)||!sql.trimEnd().endsWith('commit;'))throw Error(suffix)
 return sql.slice(sql.indexOf('begin;')+6,sql.lastIndexOf('commit;'))
}
function omit(src,first,next){
 const start=src.indexOf(first), end=src.indexOf(next)
 if(start<0||end<=start)throw Error(first)
 return src.slice(0,start)+src.slice(end)
}
const reviews=omit(omit(body('reviews'),'alter table public.vouches add','create unique index one_review'),
 'create function public.kez_reviews','create function public.kez_moderate')
const controls=omit(body('controls'),'create table activity_private.controls','create function public.kez_save_controls')
if(!controls.includes('-- Dedicated public product assets'))throw Error('storage boundary')
const sql=[
 "begin; set local lock_timeout='5s';",
 "do $$begin if to_regclass('inventory_lab.skus') is null or to_regclass('activity_private.controls') is null or to_regprocedure('public.kez_reviews()') is null or to_regclass('activity_private.events') is not null then raise exception 'Expected inventory sandbox after storefront reads';end if; end$$;",
 body('item_fields'),
 body('activity').replace('create schema activity_private;',''),
 reviews,controls.split('-- Dedicated public product assets')[0],
 body('item_price'),body('reconcile_jobs'),
 "notify pgrst,'reload schema';","commit;"
].join('\n')
if((sql.match(/^commit;/gm)||[]).length!==1||sql.includes('storage.buckets'))throw Error('Unexpected scope')
process.stdout.write(sql+'\n')
