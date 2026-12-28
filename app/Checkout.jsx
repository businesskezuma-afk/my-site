'use client'

import { useServices } from './Runtime'
import { useStoreView } from './useStoreView'
import { Overview } from './Catalog'

export default function Checkout() {
  const services=useServices()
  const mode = useStoreView('checkoutMode','onsite')
  return <>
<div id="checkoutModal" className="modal-overlay">
  <div className="modal-box" style={{maxWidth: '820px', width: '95%'}}>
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
        <div className="modal-subtitle">Item ID: <b id="checkoutItemId" style={{color: 'var(--text)'}}>---</b> | Price: <b id="checkoutItemPrice" style={{color: 'var(--green-light)'}}>---</b></div>

        <section className="kpanel" id="quantityBox" hidden>
<strong id="qtyName"></strong><p id="qtyDesc"></p>
<div className="kbar"><button type="button" aria-label="Decrease quantity" onClick={event => { services.shopServices.Stock.step(-1) }}>−</button>
<label>Quantity <input type="number" id="units" min="1" defaultValue="1" onInput={event => { services.shopServices.Stock.update() }} /></label>
<button type="button" aria-label="Increase quantity" onClick={event => { services.shopServices.Stock.step(1) }}>+</button></div>
<div id="qtySummary" aria-live="polite"></div></section><div className="checkout-tabs">
          <button className={mode==="onsite"?"checkout-tab-btn active":"checkout-tab-btn"} id="tabOnSite" onClick={event => { services.switchCheckoutMode('onsite') }}>🛒 On-Site Checkout</button>
          <button className={mode==="fb"?"checkout-tab-btn active":"checkout-tab-btn"} id="tabFb" onClick={event => { services.switchCheckoutMode('fb') }}>💬 Order via Facebook</button>
        </div>

        <div id="modeOnSite" style={{display:mode==="onsite"?"block":"none"}}>
          <form id="onSiteOrderForm" onSubmit={event => { services.submitOnSiteOrder(event) }}>
            <div className="checkout-form-group">
              <label>Your Name / Facebook Name</label>
              <input type="text" id="orderBuyerName" className="checkout-input" placeholder="e.g. Juan Dela Cruz" autoComplete="off" required />
            </div>
            <div className="checkout-form-group">
              <label>Contact Info (Messenger Link or Email/Phone No.)</label>
              <input type="text" id="orderContact" className="checkout-input" placeholder="e.g. facebook.com/juandelacruz or email@gmail.com" autoComplete="off" required />
            </div>
            <div className="checkout-form-group">
              <label>Payment Method</label>
              <select id="orderPaymentMethod" className="checkout-input" required>
                <option value="GCash">GCash</option>
                <option value="MariBank">MariBank</option>
              </select>
            </div>
            <button type="submit" className="buy-btn" id="placeOrderBtn" style={{marginTop: '15px'}}>SUBMIT ORDER</button>
          </form>
        </div>

        <div id="modeFb" style={{display:mode==="fb"?"block":"none"}}>
          <div className="step-list" style={{color: 'var(--muted)', fontSize: '12px', lineHeight: '1.6', padding: '10px 0'}}>
            <div className="step-item" style={{marginBottom: '8px'}}><b>Step 1:</b> Copy the <b>Item ID</b> above.</div>
            <div className="step-item"><b>Step 2:</b> Message me on Facebook (<a data-store-contact href="https://www.facebook.com/mark.bnsacc1" target="_blank" style={{color: 'var(--green-light)', textDecoration: 'underline'}}>Main FB</a> or <a href="https://www.facebook.com/profile.php?id=61594901001557" target="_blank" style={{color: 'var(--green-light)', textDecoration: 'underline'}}>Second FB</a>) and send the ID of the item you want to buy.</div>
          </div>
        </div>

        <div id="orderSuccessView" style={{display: 'none'}} className="success-order-box">
          <div style={{fontSize: '26px', marginBottom: '6px'}}>🎉</div>
          <div style={{fontSize: '15px', fontWeight: '900', color: 'var(--text)', marginBottom: '4px'}}>Order Placed Successfully!</div>
          <p id="holdReceipt"></p><button className="kbtn" onClick={event => { services.shopServices.Stock.copy(event.currentTarget,document.getElementById('successOrderCode').textContent) }}>Copy order code</button>
<div className="order-id-highlight" id="successOrderCode">ORD-XXXXXX</div>

          <div className="order-instruction-box">
            <b>PLEASE NOTE:</b> Copy your <b>Order Code</b> and send it to our <b>Live Support Chat</b> from this browser to check status. Save your code. Signing out or clearing cookies ends self-service access.
          </div>

          <button className="buy-btn" onClick={event => { services.closeCheckoutModal() }}>DONE / CLOSE</button>
        </div>
      </div>
    </div>
  </div>
</div>


<div id="imageModal" className="img-modal-overlay" onClick={event => { services.closeImageModal() }}>
  <div className="img-modal-box" onClick={event => { event.stopPropagation() }}>
    <button className="img-modal-close" onClick={event => { services.closeImageModal() }}>×</button>
    <img id="modalFullImage"  alt="Full Screenshot" />
  </div>
</div>
  </>
}
