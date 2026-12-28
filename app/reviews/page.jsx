import Runtime from '../Runtime'
import Reviews from './Reviews'

export const metadata = { title: "All Customer Reviews - Kezrblx Marketplace" }

export default function Page() {
  return <>
    <link rel="stylesheet" href="/reviews.css" precedence="page" />
    <link rel="stylesheet" href="/market.css" precedence="page" />
    <Runtime page="reviews">
      <Reviews />
    </Runtime>
  </>
}
