'use client'
import {Control} from '../Control'

import {LabPanel} from './StaffViews'
import {useServices} from '../Runtime'

import StaffLogin from './StaffLogin'
import Recovery from '../Recovery'
import Overview from './Overview'
import Settings from './Settings'
import Robux from './Robux'
import OrderManagement from './OrderManagement'
import ProductEditor from './ProductEditor'
import Moderation from './Moderation'
import Inventory from './Inventory'

export default function AdminDashboard() {
  const services=useServices()
  const lab=services?.lab
  return <>
    <StaffLogin />
    <Control as="div" className="container" id="adminContent" style={{display: "none"}}>
      {lab?<LabPanel/>:<>
      <Overview />
      <Settings />
      <Robux client={services?.recoveryClient}/>
      <OrderManagement /></>}
      <Recovery admin client={services?.recoveryClient}/>
      <ProductEditor />
      {!lab&&<Moderation />}
      <Inventory />
  <div className="site-footer">
    © 2026 Kezrblx. All rights reserved.
  </div>
</Control>
  </>
}
