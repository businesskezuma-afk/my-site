'use client'

import StaffLogin from './StaffLogin'
import Overview from './Overview'
import Settings from './Settings'
import OrderManagement from './OrderManagement'
import ProductEditor from './ProductEditor'
import Moderation from './Moderation'
import Inventory from './Inventory'

export default function AdminDashboard() {
  return <>
    <StaffLogin />
    <div className="container" id="adminContent" style={{display: "none"}}>
      <Overview />
      <Settings />
      <OrderManagement />
      <ProductEditor />
      <Moderation />
      <Inventory />
  <div className="site-footer">
    © 2026 Kezrblx. All rights reserved.
  </div>
</div>
  </>
}
