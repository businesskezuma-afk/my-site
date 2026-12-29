'use client'

import {useRef,useState} from 'react'
import {useField} from './Control'
import {useServices} from './Runtime'

export function Action({run, children, disabled, className='kbtn', ...props}){
  const [busy,setBusy]=useState(false)
  const lock=useRef(false)
  async function click(event){
    if(lock.current)return
    lock.current=true
    setBusy(true)
    try{await run(event)}
    catch{alert('Unable to finish. Check your session and try again.')}
    finally{lock.current=false;setBusy(false)}
  }
  return <button type="button" {...props} className={className} disabled={disabled||busy} onClick={click}>{children}</button>
}

export function CopyCode({code}){
  const [label,setLabel]=useState('Copy order code')
  return <Action run={async()=>{
    try{await navigator.clipboard.writeText(code);setLabel('Copied')}
    catch{setLabel('Select code to copy')}
  }}>{label}</Action>
}

export function Inbox({team=false}){
  const services=useServices()
  const activity=(team?services?.staffControls:services?.shopServices)?.Activity
  const {events=[]}=useField('activity')
  return events.map(event=><article key={event.id} className={'notice'+(event.unread?' fresh':'')}>
    <div><strong>{event.kind}</strong><p>{[event.reference,activity.time(event.happened)].filter(Boolean).join(' · ')}</p></div>
    <Action run={()=>activity.follow(event,team)}>{event.kind.toLowerCase().includes('support')?'Support':['Low stock','Sold out'].includes(event.kind)?'Inventory':'Order'}</Action>
    {event.unread&&<Action run={()=>activity.inbox(team,event.id)}>Mark read</Action>}
  </article>)
}

function Timeline({activity,code}){
  const [events,setEvents]=useState('Loading…')
  async function load(event){
    if(!event.currentTarget.open)return
    setEvents('Loading…')
    try{
      const entries=await activity.rpc('activity',{code})
      setEvents(entries.length?entries:'No recorded events for this order.')
    }catch{setEvents('Timeline unavailable.')}
  }
  return <details className="timeline" onToggle={load}>
    <summary>Order timeline</summary>
    <ol>{Array.isArray(events)?events.map((e,i)=><li key={i}>{e.label} · {activity.time(e.time)}</li>):events}</ol>
  </details>
}

function StaffNote({rpc,code}){
  const [note,setNote]=useState(null)
  const [info,setInfo]=useState('')
  async function load(event){
    if(!event.currentTarget.open||note!==null)return
    try{setNote(await rpc('notes',{code})||'');setInfo('')}
    catch{setInfo('Note unavailable')}
  }
  return <details onToggle={load}><summary>Staff note</summary>
    <textarea maxLength={2000} aria-label="Internal staff note" value={note??''} disabled={note===null}
      onChange={e=>{setNote(e.target.value);setInfo('')}}/>
    <Action disabled={note===null} run={async()=>{await rpc('notes',{code,note});setInfo('Saved')}}>Save note</Action>
    <span>{info}</span>
  </details>
}

export function OrderTools({order:o,team=false}){
  const services=useServices()
  const {Activity,Inventory}=team?services.staffControls:services.shopServices
  const held=o.inventory_state==='held'
  return <>
    {!!o.quantity&&(team?<p>{o.quantity} × ₱{o.unit_price} · {o.inventory_state}{held?' until '+new Date(o.reserved_until).toLocaleString():''}</p>:
      <span>{o.quantity} × ₱{o.unit_price} · {o.inventory_state} · {new Date(o.placed_at).toLocaleString()}</span>)}
    {team?<>
      {!!o.quantity&&o.inventory_state==='sold'&&o.status==='Completed'&&<Action run={()=>Inventory.returnStock(o)}>Return stock</Action>}
    </>:<>
      <CopyCode code={o.order_id}/>
      {o.payment&&<p>Payment {o.payment}</p>}
      {held&&o.reserved_until&&<p>Reserved until {Activity.time(o.reserved_until)}</p>}
    </>}
    <Timeline activity={Activity} code={o.order_id}/>
    {team?<StaffNote rpc={Activity.rpc} code={o.order_id}/>:<>
      <Action run={()=>Activity.ask(o.order_id)}>Ask support</Action>
      {o.status==='Completed'&&o.inventory_state!=='returned'&&<a className="kbtn" href="vouch.html">Write a review</a>}
    </>}
  </>
}
