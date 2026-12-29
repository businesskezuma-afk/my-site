'use client'
import {Control} from '../Control'

import {LabPanel} from './StaffViews'
import {useServices} from '../Runtime'

import StaffLogin from './StaffLogin'
import Overview from './Overview'
import Settings from './Settings'
import OrderManagement from './OrderManagement'
import ProductEditor from './ProductEditor'
import Moderation from './Moderation'
import Inventory from './Inventory'

export default function AdminDashboard() {
  const lab=useServices()?.lab
  return <>
    <StaffLogin />
    <Control as="div" className="container" id="adminContent" style={{display: "none"}}>
      {lab?<LabPanel/>:<>
      <Overview />
      <Settings />
      <OrderManagement /></>}
      <ProductEditor />
      {!lab&&<Moderation />}
      <Inventory />
  <div className="site-footer">
    © 2026 Kezrblx. All rights reserved.
  </div>
</Control>
  </>
}
