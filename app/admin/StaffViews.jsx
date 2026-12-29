import {useState} from 'react'
import {useServices} from '../Runtime'
import {useField} from '../Control'
import {set} from '../services/fields'
import {Action} from '../OrderTools'

export function StaffNav(){
  const [expanded,expand]=useState(false)
  const [trail,select]=useState('Overview')
  const pages={overview:'Overview',customers:'Customers',storeControls:'Shop controls',delivery:'Email',orders:'Orders',products:'Product editor',moderation:'Reviews',catalog:'Inventory'}
  return <nav id="opsNav" className={expanded?'expanded':''}>
    <button className="btn" onClick={()=>expand(!expanded)}>Menu / <span id="trail">{trail}</span></button>
    {Object.entries(pages).map(([id,title])=><a key={id} href={'#'+id} onClick={()=>{expand(false);select(title)}}>{title}</a>)}
  </nav>
}

export function Customers(){
  const services=useServices()
  return useField('customerData').rows?.map(c=><article className="notice" key={c.email}>
    <strong>{c.name||'Customer'}</strong><span>{c.email}</span><span>{c.status} · {c.conversations} support conversations</span>
    {c.orders?.map(code=><Action key={code} run={()=>services.staffControls.Operations.findOrder(code)}>{code}</Action>)}
  </article>)
}

export function Mail(){
  const services=useServices()
  return useField('delivery').rows?.map(m=><tr key={m.id}>
    <td>{new Date(m.created_at).toLocaleString()}</td><td>{m.kind}</td><td>{m.recipient}</td><td>{m.state}</td><td>{m.attempts}</td>
    <td>{m.retryable&&<Action className="btn" run={()=>services.refreshMail(m.id)}>Retry</Action>}</td>
  </tr>)
}

export function ModerationRows(){
  const operations=useServices()?.staffControls.Operations
  const {rows,error}=useField('moderation')
  if(!rows?.length||error)return <tr><td colSpan={7}>{error?'Unable to load reviews. Check staff permissions.':rows?'No matching reviews.':'Loading reviews…'}</td></tr>
  return rows.map(v=>{
    const state=v.archived_at?'Archived':v.status
    const proof=v.image_url&&operations.proof(v)
    const action=(label,op)=><Action run={()=>operations.moderate(v,label,op)}>{label}</Action>
    return <tr key={v.id}>
      {[v.date_added,v.customer_name,v.game,v.rating?v.rating+' ★':'Unrated',v.feedback,state].map((value,i)=><td key={i}>{value||'—'}</td>)}
      <td>{v.archived_at?action('Restore','restore'):<>
        {state==='Pending'?<>{action('Approve','approve')}{action('Reject','reject')}</>:action('Archive','archive')}
        {action('Reply','respond')}
        {proof&&<><a className="kbtn" href={proof} target="_blank" rel="noopener noreferrer">Inspect proof</a>
          {v.proof_hidden&&action('Publish redacted proof','show-image')}</>}
        {v.image_url&&!v.proof_hidden&&action('Hide image','hide-image')}
      </>}</td>
    </tr>
  })
}

export function StockList(){
  const services=useServices()
  const {visible}=useField('stockData')
  if(!visible?.length)return visible?'No matching Items.':'Loading inventory…'
  const inventory=services.staffControls.Inventory
  return visible.map(({item,p,b,n,level})=><div key={p} className="kline">
    <strong>{p} · {item.game} · {item.account||''}</strong>
    <span className={'kstock '+(!n?'out':n<=b.threshold?'low':'')}>{level==='Available'?n+' available':level==='Low'?n+' left':level}</span>
    <span>{b?b.held+' held / '+b.total+' unsold':''}</span>
    <Action run={()=>services.editItem(item)}>Edit</Action>
    {b&&<><Action run={()=>inventory.restock(p,b)}>Restock</Action><Action run={()=>inventory.history(p)}>History</Action></>}
  </div>)
}

export function Moves(){
  const {history}=useField('stockData')
  return history&&<><h3>History · {history.p}</h3>{history.data.map((m,i)=><p key={i}>{[new Date(m.at_time).toLocaleString(),m.kind,m.units+' units',m.before_total+' → '+m.after_total,'Held '+m.before_held+' → '+m.after_held,m.code,m.reason,m.actor].filter(Boolean).join(' · ')}</p>)}</>
}

export function LabPanel(){
  const services=useServices()
  const {authorized,chat}=useField('sandbox')
  const {items=[],sku='',summary,note,value='',busy,unavailable,queue=[]}=useField('labStock')
  const status=useField('labStatus').text
  if(!authorized||!services)return null
  const lab=services.staffControls.SandboxStore
  return <>
    <div className="kpanel">Inventory sandbox · Test listings only ·
      {chat&&<Action run={()=>location.assign('admin-chat.html')}>Staff chat</Action>}
      <Action run={services.logout}>Sign out</Action>
    </div>
    <section className="kpanel"><h2>Item stock</h2>
      <select className="form-control" aria-label="Inventory item" disabled={busy} value={sku} onChange={e=>lab.selectItem(e.target.value)}>
        {items.map(i=><option key={i.id} value={i.id}>{i.title} · {i.id}</option>)}
      </select>
      <p>{summary||'Loading stock…'}</p>
      <form onSubmit={e=>{e.preventDefault();lab.sync(true)}}>
        <label>Total unsold units <input type="number" min="0" max="1000000" step="1" required className="form-control" disabled={busy||unavailable} value={value} onChange={e=>set('labStock','value',e.target.value)}/></label>
        <button className="kbtn" disabled={busy||unavailable}>Save stock</button>
        <Action disabled={busy} run={()=>lab.sync(false)}>Refresh stock</Action>
      </form>
      <p role="status">{note}</p>
      <small>Total includes reservations. Refresh after 45 seconds to check expired holds.</small>
      <h2>Simulated payments</h2><Action run={()=>lab.payments()}>Refresh test orders</Action>
      <p role="status">{status}</p>
      {queue.map(row=><div key={row.id} className="kpanel">
        <p>{lab.orderCode(row.id)} · {row.sku} · {row.qty} units · ₱{row.total}</p>
        {row.reported?<Action run={()=>lab.payments('verify',row)}>Verify simulated payment</Action>:<p>Waiting for payment report</p>}
        <Action run={()=>lab.payments('reject',row)}>Cancel test order</Action>
      </div>)}
    </section>
  </>
}
