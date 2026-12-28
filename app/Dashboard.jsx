'use client'

import { useServices } from './Runtime'
import { Orders, Wishlist } from './CustomerLists'
import { useStoreView } from './useStoreView'

export default function Dashboard() {
  const services=useServices()
  const tab = useStoreView('tab', 'orders')
  return <>
<div id="dashboardModal" className="modal-overlay">
  <div className="modal-box" style={{maxWidth: '720px'}}>
    <button className="modal-close" onClick={event => { services.closeDashboardModal() }}>×</button>

    <div className="dashboard-header-card">
      <div className="dashboard-avatar" id="dashUserAvatar">U</div>
      <div className="dashboard-user-info">
        <h3 id="dashUserName">User Account</h3>
        <p id="dashUserEmail">---</p><span id="verifiedEmail" className="kstock"></span>
      </div>
    </div>

    <div id="orderCounts" className="stats"></div>
    <div className="dashboard-tabs">
      <button className={tab === "orders" ? "dash-tab-btn active" : "dash-tab-btn"} id="tabBtnOrders" onClick={event => { services.switchDashTab('orders') }}>Orders</button>
      <button className={tab === "wishlist" ? "dash-tab-btn active" : "dash-tab-btn"} id="tabBtnWishlist" onClick={event => { services.switchDashTab('wishlist') }}>Wishlist (<span id="wishlistCountDash">0</span>)</button>
      <button className={tab === "profile" ? "dash-tab-btn active" : "dash-tab-btn"} id="tabBtnProfile" onClick={event => { services.switchDashTab('profile') }}>Settings</button>
      <button className={tab === "inbox" ? "dash-tab-btn active" : "dash-tab-btn"} id="tabBtnInbox" onClick={event => { services.switchDashTab('inbox') }}><svg width="15" height="15" viewBox="0 0 24 24" stroke="currentColor" fill="none" strokeWidth="2" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></svg> Alerts <span id="inboxCount"></span></button>
    </div>

    <div id="dashTabInbox" style={{display: tab === "inbox" ? "block" : "none"}}><div className="kline"><strong>Notifications</strong><button className="kbtn" onClick={event => { services.shopServices.Activity.inbox(false,0) }}>Mark all read</button></div><div id="inboxRows" role="status"></div></div>
    <div className="kline"><button className="kbtn" onClick={event => { services.closeDashboardModal();services.shopServices.Support.toggle() }}>Live support</button><a href="#faq" onClick={event => { services.closeDashboardModal() }}>FAQs</a></div>
    <div id="dashTabOrders" style={{display: tab === "orders" ? "block" : "none"}}>
      <div style={{fontSize: '11px', fontWeight: '900', color: 'var(--green-light)', marginBottom: '8px', textTransform: 'uppercase'}}>Recent Orders & Status</div>
      <div className="kbar"><label>Find an order<input id="orderSearch" type="search" placeholder="Order ID, item or game" onInput={event => { services.shopServices.Activity.filter() }} /></label><label>Status<select id="orderState" onChange={event => { services.shopServices.Activity.filter() }}><option value="">All statuses</option><option>Processing</option><option>Pending</option><option>Completed</option><option>Cancelled</option></select></label></div><div id="orderHint" role="status"></div>
      <Orders />
    </div>


    <div id="dashTabWishlist" style={{display: tab === "wishlist" ? "block" : "none"}}>
      <div style={{fontSize: '11px', fontWeight: '900', color: 'var(--green-light)', marginBottom: '8px', textTransform: 'uppercase'}}>My Saved Wishlist Items & Full Details</div>
      <Wishlist />
    </div>


    <div id="dashTabProfile" style={{display: tab === "profile" ? "block" : "none"}}>
      <details style={{margin: '12px 0', fontSize: '13px'}} onToggle={event => { if(event.currentTarget.open) services.preferences(false) }}>
        <summary>Email notifications</summary>
        <label><input id="notifyOrders" type="checkbox" /> Order and payment updates</label><br />
        <label><input id="notifySupport" type="checkbox" /> Support replies</label>
        <button id="saveAlerts" disabled className="buy-btn" type="button" onClick={event => { services.preferences(true) }}>Save email preferences</button>
        <p id="alertsNote" role="status">Security emails are always enabled.</p>
      </details>
      <details className="kpanel"><summary>Email and sessions</summary>
      <label>New email address<input id="nextEmail" type="email" autoComplete="email" maxLength="254" /></label>
      <div className="kline"><button className="kbtn" onClick={event => { services.shopServices.Activity.security('email',event.currentTarget) }}>Request change</button>
      <button className="kbtn" onClick={event => { services.shopServices.Activity.security('sessions',event.currentTarget) }}>Sign out other sessions</button>
      <button className="kbtn" onClick={event => { services.closeDashboardModal();services.showForgotPasswordView() }}>Reset password</button></div><p id="securityNote" role="status"></p></details>
      <form onSubmit={event => { services.handleUpdateProfile(event) }}>
        <div className="kpanel"><div className="kgrid"><label>Roblox username (optional)<input id="robloxName" maxLength="20" pattern="[A-Za-z0-9_]{3,20}" /></label><label>Contact (optional)<input id="profileContact" maxLength="120" /></label></div>
        <label className="kline"><input id="promos" type="checkbox" /> Opt in to promotional emails</label></div>
        <div className="checkout-form-group">
          <label>Update Full Name</label>
          <input type="text" id="updateProfileName" className="checkout-input" placeholder="Enter new full name" required />
        </div>
        <div className="checkout-form-group">
          <label>New Password (Optional)</label>
          <input type="password" id="currentPassword" autoComplete="current-password" className="checkout-input" placeholder="Current password to change password" />
          <input type="password" autoComplete="new-password" id="updateProfilePassword" className="checkout-input" placeholder="Leave blank to keep current password" />
        </div>
        <input type="password" id="profileConfirm" autoComplete="new-password" className="checkout-input" placeholder="Confirm new password" />
        <button type="submit" className="buy-btn" style={{marginTop: '10px'}}>SAVE CHANGES</button>
      </form>
    </div>

    <button className="buy-btn" onClick={event => { services.handleLogout() }} style={{marginTop: '20px', background: '#ff5f56', color: '#fff'}}>LOGOUT ACCOUNT</button>
  </div>
</div>
  </>
}
