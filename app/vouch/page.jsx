import Runtime from '../Runtime'
import Vouch from './Vouch'

export const metadata = { title: "Write a Vouch / Review - Kezrblx Marketplace" }

export default function Page() {
  return <>
    <link rel="stylesheet" href="/vouch.css" precedence="page" />
    <link rel="stylesheet" href="/market.css" precedence="page" />
    <Runtime page="vouch">
      <Vouch />
    </Runtime>
  </>
}
