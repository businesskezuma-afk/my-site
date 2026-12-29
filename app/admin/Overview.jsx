import {Control} from '../Control'
import {StaffNav,Customers} from './StaffViews'
import {Inbox} from '../OrderTools'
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
          <details><summary>Staff account</summary><Control as="span" id="staffEmail"></Control> <button className="btn danger" onClick={event => { services.logout() }}>Logout</button></details>
        </div>
      </div>

      <StaffNav/>
      <section id="overview" className="opanel"><div className="section-title">Store overview</div><Stats />
      <details><summary>Notifications (<Control as="span" id="inboxCount"></Control>)</summary><button className="btn" onClick={event => { services.staffControls.Activity.inbox(true,0) }}>Mark all read</button><Control as="div" id="inboxRows"><Inbox team/></Control></details></section>
      <section id="customers" className="opanel"><div className="section-title">Customers</div><form onSubmit={event => { services.staffControls.Operations.customers(event) }}><Control as="input" type="search" id="customerQuery" className="form-control" placeholder="Search by name or email" required minLength="2" /><button className="btn">Find customer</button></form><Control as="div" id="customerResults"><Customers/></Control></section>
  </>
}
