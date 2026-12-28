import { useServices } from '../Runtime'
import {useLayoutEffect, useRef, useState} from 'react'
import {useStoreView} from '../useStoreView'

const labels={
  submitted:'Reported · check transfer', verified:'Verified',
  reconcile:'Manual review · do not pay again', awaiting:'Awaiting report',
  guest:'Guest · verify independently', returned:'Returned · check refund separately'
}
const action={padding:'5px 10px',fontSize:10,position:'relative',zIndex:10}

function OrderDetails({order}) {
  const services=useServices()
  const tools=useRef(null)
  useLayoutEffect(()=>{
    const target=tools.current
    const {Inventory,Operations}=services.staffControls
    Inventory.order(target,order)
    Operations.order(target,order)
    return ()=>target.replaceChildren()
  },[order])
  return <div ref={tools} style={{display:'contents'}}/>
}

function OrderRow({order:o}) {
  const services=useServices()
  const [checking,setChecking]=useState(false)
  const [result,setResult]=useState('')
  const state=String(o.status||'').trim().toLowerCase()
  const final=state==='completed'||state==='cancelled'
  const verified=o.report==='verified'
  const held=o.inventory_state==='held'
  const expired=held && Date.parse(o.reserved_until)<=Date.now()
  const canVerify=['submitted','guest'].includes(o.report) && (!o.quantity || (held&&!expired))
  const canComplete=verified && (!o.quantity||o.inventory_state==='sold')
  const canCancel=!verified && (!o.quantity||held)

  function change(status){
    if(confirm('Set '+o.order_id+' to '+status+'?'))
      services.updateOrderStatus(o.order_id,status,o.quantity?null:o.item_id)
  }

  async function verify(){
    if(checking||!canVerify)return
    if(!confirm('Independently confirm '+o.payment_method+' payment of '+o.price+' for '+o.order_id+'. Never verify from a screenshot alone.'))return
    setChecking(true)
    try {
      await services.verifyOrderPayment(o.order_id)
      setResult('Verified')
    } catch {
      setResult('No pending submission or unavailable')
      setChecking(false)
    }
  }

  return <tr data-report={o.report}>
    <td data-label="Date">{o.date_added}<OrderDetails order={o}/></td>
    <td data-label="Order Code"><b>{o.order_id}</b></td>
    <td data-label="Customer">{o.customer_name}</td>
    <td data-label="Contact">{o.contact_info}</td>
    <td data-label="Item ID">{o.item_id}</td>
    <td data-label="Payment">{o.payment_method} ({/^[₱$]/.test(o.price)?'':'₱'}{o.price})
      <p>{labels[o.report]||'Payment status unavailable'}</p>
    </td>
    <td data-label="Status">
      <span className={'status-badge status-'+(final?state:'pending')}>{final?state.toUpperCase():'PROCESSING'}</span>
      {expired && ' Hold expired. Reconcile any late transfer manually.'}
    </td>
    <td data-label="Actions">{final ? <span style={{fontSize:10,color:'var(--muted)'}}>No Actions</span> : <>
      <button className="btn primary" style={action} data-order-status="Completed" disabled={!canComplete||checking} onClick={()=>change('Completed')}>Complete</button>
      {canVerify && <button className="btn" data-payment="" disabled={checking} onClick={verify}>{result||(checking?'Verifying…':'Verify payment')}</button>}
      <button className="btn danger" style={{...action,marginLeft:5}} data-order-status="Cancelled" disabled={!canCancel||checking} onClick={()=>change('Cancelled')}>Cancel</button>
    </>}</td>
  </tr>
}

export default function OrderRows(){
  const {rows,error}=useStoreView('staff-orders',{})
  return <tbody id="ordersTableBody">
    {rows?.length ? rows.map(o=><OrderRow key={o.order_id} order={o}/>) :
      <tr><td colSpan={8} style={{textAlign:'center',color:error?'var(--danger)':'var(--muted)'}}>
        {error?'Error loading orders.':rows?'No on-site orders found.':'Loading orders...'}
      </td></tr>}
  </tbody>
}
