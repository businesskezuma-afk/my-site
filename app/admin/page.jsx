import Runtime from '../Runtime'
import AdminDashboard from './AdminDashboard'

export const metadata = { title: "Admin Panel - Digital & Gaming Marketplace" }

export default function Page() {
  return <>
    <link rel="stylesheet" href="/admin.css" precedence="page" />
    <link rel="stylesheet" href="/market.css" precedence="page" />
    <Runtime page="admin">
      <AdminDashboard />
    </Runtime>
  </>
}
