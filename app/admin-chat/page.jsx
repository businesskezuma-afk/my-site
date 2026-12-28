import Runtime from '../Runtime'
import StaffChat from './StaffChat'

export const metadata = { title: "Admin Live Chat Dashboard - Ascend Trading" }

export default function Page() {
  return <>
    <link rel="stylesheet" href="/admin-chat.css" precedence="page" />
    <link rel="stylesheet" href="/support.css" precedence="page" />
    <link rel="stylesheet" href="/market.css" precedence="page" />
    <Runtime page="admin-chat">
      <StaffChat />
    </Runtime>
  </>
}
