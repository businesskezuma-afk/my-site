import { useServices } from '../Runtime'
import OrderRows from './OrderRows'

export default function OrderManagement() {
  const services=useServices()
  return <>
      <div className="card">
        <details style={{marginBottom: "24px"}} onToggle={event => { if(event.currentTarget.open) services.refreshMail() }}>
          <summary className="section-title" style={{cursor: "pointer"}}>Email delivery</summary>
          <button className="btn" onClick={event => { services.refreshMail() }}>Refresh</button>
          <label><input type="checkbox" id="failedOnly" onChange={event => { services.refreshMail() }} /> Failed and delayed only</label>
          <p id="mailNote" role="status"></p>
          <div style={{overflow: "auto", maxHeight: "360px"}}>
            <table><thead><tr><th>Date</th><th>Type</th><th>Recipient</th><th>Status</th><th>Attempts</th><th>Action</th></tr></thead><tbody id="mailRows"></tbody></table>
          </div>
        </details></div><div className="card">
        <div className="section-title">Manage On-Site Orders</div>
        <div style={{marginBottom: "16px"}}>
          <button type="button" className="btn" onClick={event => { services.loadOrdersAdmin() }}>Refresh orders</button>
          <input type="text" id="orderSearchInput" className="form-control" placeholder="Order, customer, item or payment" onInput={event => { services.filterOrdersAdmin() }} /><select id="paymentFilter" aria-label="Payment reports" className="form-control" onChange={event => { services.filterOrdersAdmin() }}><option value="">All payment reports</option><option value="reconcile">Late or cancelled · check transfer</option><option value="submitted">Reported · verify manually</option><option value="verified">Verified</option><option value="returned">Returned</option><option value="awaiting">Awaiting report</option><option value="guest">Guest</option></select><select id="orderFilter" aria-label="Order status" className="form-control" onChange={event => { services.filterOrdersAdmin() }}><option value="">All statuses</option><option>Pending</option><option>Processing</option><option>Completed</option><option>Cancelled</option></select>
        </div>
        <div style={{overflowX: "auto"}}>
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Order Code</th>
                <th>Customer</th>
                <th>Contact</th>
                <th>Item ID</th>
                <th>Payment</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <OrderRows />
          </table>
        </div>
      </div>
  </>
}
