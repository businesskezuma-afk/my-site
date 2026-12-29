'use client'
import {Control,useField} from './Control'

import {Action,Inbox} from './OrderTools'

import { useServices } from './Runtime'
import { Orders, Wishlist } from './CustomerLists'
import Recovery from './Recovery'
import { useStoreView } from './useStoreView'

export default function Dashboard() {
  const services=useServices()
  const {counts=[]}=useField('activity')
  const tab = useStoreView('tab', 'orders')
  return <>
<Control as="div" id="dashboardModal" className="modal-overlay">
  <div className="modal-box" style={{maxWidth: '720px'}}>
    <button className="modal-close" onClick={event => { services.closeDashboardModal() }}>×</button>

    <div className="dashboard-header-card">
      <Control as="div" className="dashboard-avatar" id="dashUserAvatar">U</Control>
      <div className="dashboard-user-info">
        <Control as="h3" id="dashUserName">User Account</Control>
        <Control as="p" id="dashUserEmail">---</Control><Control as="span" id="verifiedEmail" className="kstock"></Control>
      </div>
    </div>

    <Control as="div" id="orderCounts" className="stats">{counts.map(([label,n])=><div key={label}><strong>{n}</strong><span>{label}</span></div>)}</Control>
    <div className="dashboard-tabs">
      <button className={tab === "orders" ? "dash-tab-btn active" : "dash-tab-btn"} id="tabBtnOrders" onClick={event => { services.switchDashTab('orders') }}>Orders</button>
      <button className={tab === "wishlist" ? "dash-tab-btn active" : "dash-tab-btn"} id="tabBtnWishlist" onClick={event => { services.switchDashTab('wishlist') }}>Wishlist (<Control as="span" id="wishlistCountDash">0</Control>)</button>
      <button className={tab === "profile" ? "dash-tab-btn active" : "dash-tab-btn"} id="tabBtnProfile" onClick={event => { services.switchDashTab('profile') }}>Settings</button>
      <button className={tab === "inbox" ? "dash-tab-btn active" : "dash-tab-btn"} id="tabBtnInbox" onClick={event => { services.switchDashTab('inbox') }}><svg width="15" height="15" viewBox="0 0 24 24" stroke="currentColor" fill="none" strokeWidth="2" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></svg> Alerts <Control as="span" id="inboxCount"></Control></button>
    </div>

    <div id="dashTabInbox" style={{display: tab === "inbox" ? "block" : "none"}}><div className="kline"><strong>Notifications</strong><button className="kbtn" onClick={event => { services.shopServices.Activity.inbox(false,0) }}>Mark all read</button></div><Control as="div" id="inboxRows" role="status"><Inbox/></Control></div>
    <div className="kline"><button className="kbtn" onClick={event => { services.closeDashboardModal();services.shopServices.Support.toggle() }}>Live support</button><a href="#faq" onClick={event => { services.closeDashboardModal() }}>FAQs</a></div>
    <div id="dashTabOrders" style={{display: tab === "orders" ? "block" : "none"}}>
      <div style={{fontSize: '11px', fontWeight: '900', color: 'var(--green-light)', marginBottom: '8px', textTransform: 'uppercase'}}>Recent Orders & Status</div>
      <div className="kbar"><label>Find an order<Control as="input" id="orderSearch" type="search" placeholder="Order ID, item or game" onInput={event => { services.shopServices.Activity.filter() }} /></label><label>Status<Control as="select" id="orderState" onChange={event => { services.shopServices.Activity.filter() }}><option value="">All statuses</option><option>Processing</option><option>Pending</option><option>Completed</option><option>Cancelled</option></Control></label></div><Control as="div" id="orderHint" role="status"></Control>
      <Orders />
      <Recovery client={services?.recoveryClient}/>
    </div>


    <div id="dashTabWishlist" style={{display: tab === "wishlist" ? "block" : "none"}}>
      <div style={{fontSize: '11px', fontWeight: '900', color: 'var(--green-light)', marginBottom: '8px', textTransform: 'uppercase'}}>My Saved Wishlist Items & Full Details</div>
      <Wishlist />
    </div>


    <div id="dashTabProfile" style={{display: tab === "profile" ? "block" : "none"}}>
      <details style={{margin: '12px 0', fontSize: '13px'}} onToggle={event => { if(event.currentTarget.open) services.preferences(false) }}>
        <summary>Email notifications</summary>
        <label><Control as="input" id="notifyOrders" type="checkbox" /> Order and payment updates</label><br />
        <label><Control as="input" id="notifySupport" type="checkbox" /> Support replies</label>
        <Control as="button" id="saveAlerts" disabled className="buy-btn" type="button" onClick={event => { services.preferences(true) }}>Save email preferences</Control>
        <Control as="p" id="alertsNote" role="status">Security emails are always enabled.</Control>
      </details>
      <details className="kpanel"><summary>Email and sessions</summary>
      <form onSubmit={e=>{e.preventDefault();services.shopServices.Activity.security('email')}}><label>New email address<Control as="input" id="nextEmail" type="email" autoComplete="email" maxLength="254" /></label>
      <button className="kbtn" type="submit">Request change</button></form><div className="kline">
      <Action run={()=>services.shopServices.Activity.security('sessions')}>Sign out other sessions</Action>
      <button className="kbtn" onClick={event => { services.closeDashboardModal();services.showForgotPasswordView() }}>Reset password</button></div><Control as="p" id="securityNote" role="status"></Control></details>
      <form onSubmit={event => { services.handleUpdateProfile(event) }}>
        <div className="kpanel"><div className="kgrid"><label>Roblox username (optional)<Control as="input" id="robloxName" maxLength="20" pattern="[A-Za-z0-9_]{3,20}" /></label><label>Contact (optional)<Control as="input" id="profileContact" maxLength="120" /></label></div>
        <label className="kline"><Control as="input" id="promos" type="checkbox" /> Opt in to promotional emails</label></div>
        <div className="checkout-form-group">
          <label>Update Full Name</label>
          <Control as="input" type="text" id="updateProfileName" className="checkout-input" placeholder="Enter new full name" required />
        </div>
        <div className="checkout-form-group">
          <label>New Password (Optional)</label>
          <Control as="input" type="password" id="currentPassword" autoComplete="current-password" className="checkout-input" placeholder="Current password to change password" />
          <Control as="input" type="password" autoComplete="new-password" id="updateProfilePassword" className="checkout-input" placeholder="Leave blank to keep current password" />
        </div>
        <Control as="input" type="password" id="profileConfirm" autoComplete="new-password" className="checkout-input" placeholder="Confirm new password" />
        <button type="submit" className="buy-btn" style={{marginTop: '10px'}}>SAVE CHANGES</button>
      </form>
    </div>

    <button className="buy-btn" onClick={event => { services.handleLogout() }} style={{marginTop: '20px', background: '#ff5f56', color: '#fff'}}>LOGOUT ACCOUNT</button>
  </div>
</Control>
  </>
}
