'use client'
import Ownership from './Ownership'
import {useEffect,useRef,useState} from 'react'

function Review({row,run,busy}){
  const [reference,setReference]=useState('')
  const [verified,setVerified]=useState(false)
  const ready=/^CASE-[A-Z0-9-]{6,40}$/.test(reference)&&!busy
  function decide(op){
    if(confirm((op==='approve'?'Link':'Decline')+' '+row.code+' for '+row.customer+'?'))
      run(op,{id:row.id,reference,verified})
  }
  return <div>
    <p>Customer ID {row.customer}</p>
    <label>Internal case ID<input maxLength={45} placeholder="CASE-ABC123" value={reference} onChange={e=>setReference(e.target.value.toUpperCase())}/></label>
    <label><input type="checkbox" checked={verified} onChange={e=>setVerified(e.target.checked)}/> I matched this signed-in claimant to the original transaction using independent payment records.</label>
    <button type="button" disabled={!ready||!verified} onClick={()=>decide('approve')}>Approve link</button>
    <button type="button" disabled={!ready} onClick={()=>decide('decline')}>Decline</button>
  </div>
}

export default function Recovery({client,admin=false}){
  const [code,setCode]=useState('')
  const [rows,setRows]=useState(null)
  const [note,setNote]=useState('')
  const [busy,setBusy]=useState(false)
  const [epoch,setEpoch]=useState(0)
  const generation=useRef(0)
  const lock=useRef(false)
  useEffect(()=>{
    if(!client?.auth?.onAuthStateChange)return
    const sub=client.auth.onAuthStateChange(event=>{
      if(!['SIGNED_IN','SIGNED_OUT'].includes(event))return
      generation.current++
      setEpoch(n=>n+1);setRows(null);setCode('');setNote('')
    })
    return ()=>{generation.current++;sub?.data?.subscription?.unsubscribe()}
  },[client])
  async function run(op,input={}){
    if(lock.current||!client)return
    const session=generation.current
    lock.current=true;setBusy(true);setNote('')
    const list=admin?'queue':'mine'
    let saved=false
    try{
      if(op!==list){
        const {error,data}=await client.rpc('kez_recovery',{op,input})
        if(error||data!==true)throw Error()
        saved=true
        if(session!==generation.current)return
        setCode('')
      }
      const {data,error}=await client.rpc('kez_recovery',{op:list})
      if(error||!Array.isArray(data))throw Error()
      if(session!==generation.current)return
      setRows(data)
      if(saved)setNote(admin?'Review recorded.':'Request recorded. Share the request ID with support.')
    }catch{
      if(session===generation.current){
        setRows(null)
        setNote(saved?'Saved. Refresh to see the latest status.':admin?'Review unavailable. Check MFA and refresh before retrying.':'Unable to confirm. Check sign-in and refresh. Limit 5 pending or new requests per day.')
      }
    }finally{lock.current=false;setBusy(false)}
  }
  return <details className="order-recovery" onToggle={e=>{if(e.currentTarget.open)run(admin?'queue':'mine')}}>
    <summary>{admin?'Review order recovery requests':'Recover a past order'}</summary>
    <p>{admin?'Verify the request ID, customer and original payment in your support case. An order code alone is insufficient. Record only the internal case ID.':'Enter your old order code, then contact live support to verify ownership. Never send passwords, OTPs or card details.'}</p>
    {!admin&&<form onSubmit={e=>{e.preventDefault();run('request',{code:code.trim()})}}>
      <label>Order code<input value={code} onChange={e=>setCode(e.target.value)} required maxLength={80} placeholder="Original order code"/></label>
      <button disabled={busy||!/^[a-zA-Z0-9_-]{3,80}$/.test(code.trim())}>Request review</button>
    </form>}
    <button type="button" disabled={busy} onClick={()=>run(admin?'queue':'mine')}>Refresh requests</button>
    <p role="status">{busy?'Checking…':note}</p>
    {rows?.length===0&&<p>No requests to show.</p>}
    {rows?.map(row=><article key={row.id}>
      <strong>{row.code} · {row.state||'Pending'}</strong>
      <p>Request ID {row.id}</p>
      {admin&&<Review row={row} run={run} busy={busy}/>}
      {row.state==='Approved'&&<p>Reopen your dashboard to refresh order history.</p>}
    </article>)}
    <Ownership key={epoch} client={client} admin={admin}/>
    <style>{`
      .order-recovery{background:#0c1716;color:#e4fff6;padding:16px;border:1px solid #285d4e;border-radius:12px;margin:16px 0;overflow-wrap:anywhere;font:14px/1.55 system-ui}
      .order-recovery summary{color:#76f5bf;font-weight:700;cursor:pointer}
      .order-recovery article{border-top:1px solid #285d4e;padding:12px 0}
      .order-recovery p{margin:8px 0}
      .order-recovery label{display:block;margin:8px 0}
      .order-recovery input:not([type=checkbox]){box-sizing:border-box;display:block;width:100%;padding:11px;background:#081210;color:white;border:1px solid #3c806b;border-radius:6px;font-size:16px}
      .order-recovery button{border:0;border-radius:6px;padding:11px 14px;margin:6px 6px 0 0;color:#061711;background:#69deb2;font-weight:700;cursor:pointer}
      .order-recovery button:disabled{opacity:.55;cursor:default}
    `}</style>
  </details>
}
