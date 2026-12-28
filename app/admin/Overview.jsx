import { useServices } from '../Runtime'
import Stats from './Stats'

export default function Overview() {
  const services=useServices()
  return <>
      <div className="header">
        <h1>ADMIN <span>PANEL</span></h1>
        <div className="header-actions">
          <a href="admin-chat.html" className="btn primary">💬 Live Chat Dashboard</a>
          <a href="index.html" className="btn">View Marketplace</a>
          <details><summary>Staff account</summary><span id="staffEmail"></span> <button className="btn danger" onClick={event => { services.logout() }}>Logout</button></details>
        </div>
      </div>

      <nav id="opsNav"><button className="btn" onClick={event => { event.currentTarget.parentNode.classList.toggle('expanded') }}>Menu / <span id="trail">Overview</span></button><a href="#overview">Overview</a><a href="#customers">Customers</a></nav>
      <section id="overview" className="opanel"><div className="section-title">Store overview</div><Stats />
      <details><summary>Notifications (<span id="inboxCount"></span>)</summary><button className="btn" onClick={event => { services.staffControls.Activity.inbox(true,0) }}>Mark all read</button><div id="inboxRows"></div></details></section>
      <section id="customers" className="opanel"><div className="section-title">Customers</div><form onSubmit={event => { services.staffControls.Operations.customers(event) }}><input type="search" id="customerQuery" className="form-control" placeholder="Search by name or email" required minLength="2" /><button className="btn">Find customer</button></form><div id="customerResults"></div></section>
  </>
}
