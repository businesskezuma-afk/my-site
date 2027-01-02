'use client'
import {Control,useField} from './Control'

import {Action,CopyCode} from './OrderTools'

import { useServices } from './Runtime'
import { useStoreView } from './useStoreView'
import { Overview } from './Catalog'

export default function Checkout() {
  const services=useServices()
  const lab=useField('sandbox').enabled
  const code=useField('successOrderCode').text
  const {options=['GCash','MariBank']}=useField('payments')
  const report=useField('reportTest'),release=useField('releaseTest')
  const mode = useStoreView('checkoutMode','onsite')
  const robux=useStoreView('overview',null)?.game==='robux via username'
  return <>
<Control as="div" id="checkoutModal" className="modal-overlay">
  <Control as="div" id="checkoutBox" className="modal-box" style={{maxWidth: '820px', width: '95%'}}>
    <button className="modal-close" onClick={event => { services.closeCheckoutModal() }}>×</button>

    <div style={{display: 'grid', gridTemplateColumns: '1fr 1.3fr', gap: '20px', alignItems: 'start'}} id="checkoutModalGrid">
      <div style={{background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '12px', padding: '16px'}}>
        <div style={{fontSize: '11px', fontWeight: '900', color: 'var(--green-light)', marginBottom: '10px', textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: '6px'}}>
          <span>📦</span> Item Overview
        </div>
        <Overview />
      </div>

      <div>
        <div className="modal-title">Complete Your Order</div>
        <div className="modal-subtitle">Item ID: <Control as="b" id="checkoutItemId" style={{color: 'var(--text)'}}>---</Control> | Price: <Control as="b" id="checkoutItemPrice" style={{color: 'var(--green-light)'}}>---</Control></div>

        <Control as="section" className="kpanel" id="quantityBox" hidden>
<Control as="strong" id="qtyName"></Control><Control as="p" id="qtyDesc"></Control>
<div className="kbar"><button type="button" aria-label="Decrease quantity" onClick={event => { services.shopServices.Stock.step(-1) }}>−</button>
<label>Quantity <Control as="input" type="number" id="units" min="1" defaultValue="1" onInput={event => { services.shopServices.Stock.update() }} /></label>
<button type="button" aria-label="Increase quantity" onClick={event => { services.shopServices.Stock.step(1) }}>+</button></div>
<Control as="div" id="qtySummary" aria-live="polite"></Control></Control><div className="checkout-tabs">
          <button className={mode==="onsite"?"checkout-tab-btn active":"checkout-tab-btn"} id="tabOnSite" onClick={event => { services.switchCheckoutMode('onsite') }}>🛒 On-Site Checkout</button>
          {!robux&&<Control as="button" className={mode==="fb"?"checkout-tab-btn active":"checkout-tab-btn"} id="tabFb" onClick={event => { services.switchCheckoutMode('fb') }}>💬 Order via Facebook</Control>}
        </div>

        <div id="modeOnSite" style={{display:mode==="onsite"?"block":"none"}}>
          <Control as="form" id="onSiteOrderForm" onSubmit={event => { services.submitOnSiteOrder(event) }}>
            <div className="checkout-form-group">
              <label htmlFor="orderBuyerName">{robux?'Roblox username (never enter your password)':'Your Name / Facebook Name'}</label>
              <Control as="input" type="text" id="orderBuyerName" className="checkout-input" pattern={robux?'[a-zA-Z0-9_]{3,20}':undefined} placeholder={robux?'Roblox username':'e.g. Juan Dela Cruz'} autoComplete="off" required />
            </div>
            <div className="checkout-form-group">
              <label>Contact Info (Messenger Link or Email/Phone No.)</label>
              <Control as="input" type="text" id="orderContact" className="checkout-input" placeholder="e.g. facebook.com/juandelacruz or email@gmail.com" autoComplete="off" required />
            </div>
            <div className="checkout-form-group">
              <label>Payment Method</label>
              <Control as="select" id="orderPaymentMethod" className="checkout-input" required>
                {lab?<option value="test">Simulation only · No charge</option>:['GCash','MariBank'].map(name=><option key={name} disabled={!options.includes(name)} hidden={!options.includes(name)} value={name}>{name}</option>)}
              </Control>
            </div>
            <Control as="button" type="submit" className="buy-btn" id="placeOrderBtn" style={{marginTop: '15px'}}>SUBMIT ORDER</Control>
          </Control>
        </div>

        <div id="modeFb" style={{display:mode==="fb"?"block":"none"}}>
          <div className="step-list" style={{color: 'var(--muted)', fontSize: '12px', lineHeight: '1.6', padding: '10px 0'}}>
            <div className="step-item" style={{marginBottom: '8px'}}><b>Step 1:</b> Copy the <b>Item ID</b> above.</div>
            <div className="step-item"><b>Step 2:</b> Message me on Facebook (<Control as="a" stateKey="contactLink" data-store-contact href="https://www.facebook.com/mark.bnsacc1" target="_blank" style={{color: 'var(--green-light)', textDecoration: 'underline'}}>Main FB</Control> or <a href="https://www.facebook.com/profile.php?id=61594901001557" target="_blank" style={{color: 'var(--green-light)', textDecoration: 'underline'}}>Second FB</a>) and send the ID of the item you want to buy.</div>
          </div>
        </div>

        <Control as="div" id="orderSuccessView" style={{display: 'none'}} className="success-order-box">
          <div style={{fontSize: '26px', marginBottom: '6px'}}>🎉</div>
          <div style={{fontSize: '15px', fontWeight: '900', color: 'var(--text)', marginBottom: '4px'}}>Order Placed Successfully!</div>
          <Control as="p" id="holdReceipt"></Control><CopyCode key={code} code={code}/>
<Control as="div" className="order-id-highlight" id="successOrderCode">ORD-XXXXXX</Control>

          <div className="order-instruction-box">
            {lab?<>Test order only. No payment or delivery.{' '}
              <Action id="reportTest" hidden={report.hidden} run={()=>services.shopServices.SandboxStore.refresh('report')}>Report simulated payment</Action>
              <Action id="releaseTest" hidden={release.hidden} run={()=>services.shopServices.SandboxStore.refresh('cancel')}>Cancel reservation</Action>
            </>:<><b>PLEASE NOTE:</b> Copy your <b>Order Code</b> and send it to our <b>Live Support Chat</b> from this browser to check status. Save your code. Signing out or clearing cookies ends self-service access.</> }
          </div>

          <button className="buy-btn" onClick={event => { services.closeCheckoutModal() }}>DONE / CLOSE</button>
        </Control>
      </div>
    </div>
  </Control>
</Control>


<Control as="div" id="imageModal" className="img-modal-overlay" onClick={event => { services.closeImageModal() }}>
  <div className="img-modal-box" onClick={event => { event.stopPropagation() }}>
    <button className="img-modal-close" onClick={event => { services.closeImageModal() }}>×</button>
    <Control as="img" id="modalFullImage"  alt="Full Screenshot" />
  </div>
</Control>
  </>
}
