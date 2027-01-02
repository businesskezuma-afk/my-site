'use client'
import {useState,useRef} from 'react'
import {packs,quote,pesos,game} from '../services/robux.mjs'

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
    <button className="category-btn active" disabled={!client||busy||!q} onClick={()=>save(false)}>Confirm current offers</button>{' '}
    <button className="category-btn" disabled={!client||busy} onClick={()=>save(true)}>Close package</button>
    <p role="status">{message}</p>
  </section>
}
