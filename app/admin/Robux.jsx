'use client'
import {useState,useRef,useEffect} from 'react'
import {packs,quote,pesos,game,bulkOffers} from '../services/robux.mjs'

export default function Robux({client}){
  const [pack,select]=useState(100)
  const [input,edit]=useState('')
  const [message,notify]=useState('')
  const [busy,lock]=useState(false)
  const started=useRef(0)
  const q=quote(pack,input)
  async function save(close){
    if(busy||!client||(!close&&!q))return
    if(!close&&Date.now()-started.current>=300000){
      edit('')
      notify('Offer entry expired. Check All Sellers again.')
      return
    }
    lock(true)
    try{
      const {data,error}=await client.rpc('kez_robux_confirm',{
        units:pack,cents:close?0:q.cost||0,available_packs:close?0:q.stock
      })
      if(error||!data)throw Error()
      edit('')
      notify(data.open?pack+' Robux confirmed until '+new Date(data.until).toLocaleTimeString():pack+' Robux closed for new orders.')
    }catch{notify('Update not confirmed. Check your staff session and reload before retrying.')}
    finally{lock(false)}
  }
  return <section className="card">
    <div className="section-title">{game} · Supplier check</div>
    <p>₱55 per 100 Robux · 3.33% supplier fee · Confirmations expire after 5 minutes.</p>
    <a href={'https://www.itemku.com/en/g/roblox/via-username/'+pack+'-robux'} target="_blank" rel="noreferrer" style={{color:'var(--green-light)'}}>Check Itemku → All Sellers · Cheapest · Price: Low to High</a>
    <p>Manual check only. Enter current PHP cost and stock per seller, one offer per line. Use the same package size. Only the cheapest available offer counts.</p>
    <label>Package<select className="form-control" disabled={busy} value={pack} onChange={e=>{select(Number(e.target.value));edit('');notify('')}}>
      {packs.map(n=><option key={n} value={n}>{n} Robux · {pesos(n*55)}</option>)}
    </select></label>
    <label>Price and stock (packages)<textarea className="form-control" rows={3} placeholder={'47.73 5\n48.50 10'} value={input} disabled={busy} onChange={e=>{if(!input)started.current=Date.now();edit(e.target.value);notify('')}}/></label>
    <p>{!q?'Enter a price and whole stock count.':!q.stock?'Out of stock':('Cost '+pesos(q.cost)+' + fee '+pesos(q.fee)+' · Profit '+pesos(q.profit)+(q.profit>0?' · '+q.stock+' packages before holds':' · Will close'))}</p>
    <button className="btn primary" disabled={!client||busy||!q} onClick={()=>save(false)}>Confirm current offers</button>{' '}
    <button className="btn" disabled={!client||busy} onClick={()=>save(true)}>Close package</button>
    <p role="status">{message}</p>
    <BulkImport client={client} busy={busy} lock={lock}/>
  </section>
}

function BulkImport({client,busy,lock}){
  const [text,setText]=useState('')
  const [deadline,setDeadline]=useState(0)
  const [expired,setExpired]=useState(false)
  const [result,setResult]=useState('')
  const saving=useRef(false)
  const {rows=[],error}=bulkOffers(text)
  useEffect(()=>{
    if(!deadline)return
    const timer=setTimeout(()=>setExpired(true),Math.max(0,deadline-Date.now()))
    return ()=>clearTimeout(timer)
  },[deadline])
  function change(value){
    if(!value||!text){setDeadline(value?Date.now()+300000:0);setExpired(false)}
    setText(value)
    setResult('')
  }
  async function confirm(){
    if(!client||busy||saving.current||!rows.length||expired)return
    saving.current=true
    lock(true)
    const saved=[],unknown=[]
    try{
      for(const row of rows){
        if(Date.now()>=deadline){unknown.push(row.units);continue}
        try{
          const {data,error}=await client.rpc('kez_robux_confirm',{
            units:row.units,cents:row.cost||0,available_packs:row.stock
          })
          if(error||typeof data?.open!=='boolean')throw Error()
          saved.push(row.units+(data.open?' open':' closed'))
        }catch{unknown.push(row.units)}
      }
      change('')
      setResult([saved.length?'Confirmed: '+saved.join(', ')+'.':'',
        unknown.length?'Unconfirmed: '+unknown.join(', ')+'. Check stock and recheck only these packages before retrying.':''].join(' '))
    }finally{saving.current=false;lock(false)}
  }
  return <div style={{marginTop:24,lineHeight:1.5,overflowWrap:'anywhere',minWidth:0}}>
    <div className="section-title">Itemku bulk import</div>
    <p>Paste Via Username offers as columns: Robux, PHP price per package, stock in packages, optional seller. Use tabs or commas without thousands separators.</p>
    <label>Seller listings<textarea className="form-control" rows={5} disabled={busy} value={text} onChange={e=>change(e.target.value)}
      placeholder={'100,47.73,5,Shop A\n100,48.50,10,Shop B\n200,95.00,0,Shop C'}/></label>
    <p>Only listed packages change. Stock comes from the cheapest available seller before reservations. Ties use the larger stock. Zero stock or no profit closes the package.</p>
    {error&&<p role="alert">{error}</p>}
    {expired&&<p role="alert">Offers expired. Clear and paste fresh listings.</p>}
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,245px),1fr))',gap:10,marginTop:10}}>
      {rows.map(r=><div key={r.units} style={{border:'1px solid #64748b66',borderRadius:10,padding:12}}>
        <strong>{r.units} Robux · {pesos(r.sale)}</strong> · {r.offers} {r.offers===1?'offer':'offers'}
        {r.stock>0&&<><div>{r.seller} · Stock {r.stock}</div>
          <div>Cost {pesos(r.cost)} + fee {pesos(r.fee)}</div>
          <div>Profit {pesos(r.profit)}</div></>}
        <strong style={{display:'block',color:r.profit>0?'var(--green-light)':'#ea9942'}}>{!r.stock?'Close · Out of stock':r.profit>0?'Eligible to open':'Close · No profit'}</strong>
      </div>)}
    </div>
    <button style={{marginTop:12}} className="btn primary" disabled={!client||busy||expired||!rows.length} onClick={confirm}>Confirm import ({rows.length})</button>{' '}
    <button className="btn" disabled={busy||!text} onClick={()=>change('')}>Clear</button>
    <p role="status">{result}</p>
  </div>
}
