import { useStoreView } from '../useStoreView'

export default function Stats(){
  const data=useStoreView('metrics',null)
  const amount=value=>'₱'+Number(value).toLocaleString('en-PH')
  const stats=data && !data.error && [
    ['Orders',data.orders],['Pending',data.pending],['Completed',data.completed],['Cancelled',data.cancelled],
    ['Verified sales',amount(data.revenue)],['Customers',data.customers],['Awaiting reply',data.support],
    ['Products',data.products],['Available listings',data.available],['Unsold units',data.units],
    ['Low stock',data.low],['Sold out',data.sold_out]
  ]
  const days=data?.trend||[]
  const max=Math.max(1,...days.map(day=>day.orders))
  return <>
    <div id="opsStats">{stats ? stats.map(([name,value])=>
      <div key={name}><strong>{value}</strong><span>{name}</span></div>) :
      data?.error ? 'Statistics unavailable. Check staff access and database migrations.' : 'Loading statistics…'}
    </div>
    <h3>Orders · past week</h3>
    <div id="opsChart">
      {stats && !days.length && 'No new orders in the last seven days.'}
      {days.map(day=><label key={day.day}>{day.day} <progress max={max} value={day.orders}/>
        {day.orders} orders · {amount(day.sales)}</label>)}
    </div>
  </>
}
