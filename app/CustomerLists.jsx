'use client'

import { useServices } from './Runtime'
import { useLayoutEffect, useRef, useState } from 'react'
import { useStoreView } from './useStoreView'
import { Badge } from './Catalog'

function OrderTools({order}) {
  const services=useServices()
  const slot = useRef(null)
  useLayoutEffect(() => {
    const node = slot.current
    const {Stock, Activity} = services.shopServices
    Stock.history(node, order)
    Activity.order(node, order)
    return () => node.replaceChildren()
  }, [order])
  return <div ref={slot} style={{display:'contents'}}/>
}

function ReportPayment({order}) {
  const services=useServices()
  const [label,setLabel] = useState('')
  if(order.payment || order.status !== 'Processing' || (order.inventory_state &&
    (order.inventory_state !== 'held' || Date.parse(order.reserved_until) <= Date.now())))return null
  async function report() {
    if(label || !confirm('Have you sent payment? Staff will verify it separately.'))return
    setLabel('Submitting…')
    try {
      const {error} = await services.reportCustomerPayment(order.order_id)
      setLabel(error ? 'Already reported or unavailable' : 'Submitted for verification')
    } catch {
      setLabel('Unable to confirm. Reload orders before retrying.')
    }
  }
  return <button className="buy-btn" disabled={!!label} onClick={report}>{label || 'Report payment submitted'}</button>
}

export function Orders() {
  const {rows, message} = useStoreView('orders', {rows:[]})
  return <div id="userOrdersList" style={{maxHeight:280,overflowY:'auto',display:'flex',flexDirection:'column',gap:8}}>
    {message && <div role="status" style={{color:'var(--muted)',fontSize:11,textAlign:'center',padding:20}}>{message}</div>}
    {rows.map(order => <div className="chat-order-card" style={{margin:0}} key={order.order_id}>
      <div className="chat-order-header">
        <span className="chat-order-title">{order.game}</span>
        <span className="chat-order-code">{order.order_id}</span>
      </div>
      {[
        ['Item ID', order.item_id], ['Price', order.price, 'var(--green-light)'],
        ['Payment', order.payment_method], ['Status', order.status, order.status==='Completed'?'#00e676':'#ffbd2e']
      ].map(([label,value,color])=><div className="chat-order-row" key={label}>
        <span className="chat-order-label">{label}:</span> <span className="chat-order-val" style={{color}}>{value}</span>
      </div>)}
      <OrderTools order={order}/>
      <ReportPayment order={order}/>
    </div>)}
  </div>
}

export function Wishlist() {
  const services=useServices()
  const {products, count} = useStoreView('wishlist', {products:[], count:0})
  return <div id="userWishlistList" style={{maxHeight:320,overflowY:'auto',display:'flex',flexDirection:'column',gap:10}}>
    {!products.length && <div style={{textAlign:'center',color:'var(--muted)',padding:25,fontSize:11}}>
      {count ? 'Your saved wishlist items might have been sold or are no longer available.' : 'You have no saved wishlist items yet. Click the heart (❤️) icon on any account card to add them here!'}
    </div>}
    {products.map(({account:a, detailsText, price, stock, item, available})=>
      <div key={a.id} className="chat-order-card" style={{display:'flex',justifyContent:'space-between',alignItems:'center',margin:0,gap:10}}>
        <div style={{display:'flex',alignItems:'center',gap:10,overflow:'hidden'}}>
          {a.image_url && <img src={a.image_url} alt="" style={{width:45,height:45,borderRadius:8,objectFit:'cover',flexShrink:0,border:'1px solid var(--border)'}}/>}
          <div style={{minWidth:0}}>
            <div className="chat-order-title">{a.game} (ID: {a.id})</div>
            <div style={{fontSize:10,color:'var(--muted)',marginTop:2,whiteSpace:'nowrap',overflow:'hidden',textOverflow:'ellipsis',maxWidth:280}}>{detailsText}</div>
            <div style={{fontSize:11,color:'var(--green-light)',fontWeight:'bold',marginTop:2}}>{price} {item && <Badge stock={stock}/>}</div>
          </div>
        </div>
        <div style={{display:'flex',gap:6,flexShrink:0}}>
          <button className="buy-btn" style={{padding:'6px 12px',fontSize:10}} disabled={!available}
            onClick={()=>{services.closeDashboardModal();services.openCheckoutModal(a.id)}}>Buy</button>
          <button className="buy-btn" style={{padding:'6px 10px',fontSize:10,background:'#ff5f56',color:'#fff'}}
            onClick={()=>{services.toggleWishlist(a.id);services.loadUserWishlistDetails()}}>Remove</button>
        </div>
      </div>)}
  </div>
}
