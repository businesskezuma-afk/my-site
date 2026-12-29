import {useField} from '../Control'
import { useServices } from '../Runtime'
import { useStoreView } from '../useStoreView'

const action = { padding:'6px 10px', fontSize:10, position:'relative', zIndex:10 }

function Listing({item,lab}) {
  const services=useServices()
  const {id,status} = item
  const quantity = String(item.listing_type).toLowerCase()==='item'
  const tone = status==='Sold'?'sold':status==='Hidden'?'hidden':'available'
  return <tr data-title={item.account||''}>
    <td><b>{id}</b>{lab && item.image_url && <img src={item.image_url} width={90} alt="Sandbox product"/>}</td>
    <td>{item.game}</td>
    <td>{item.listing_type || 'Account'}</td>
    <td>₱{item.price}{!!item.old_price && <><br/><s style={{color:'var(--muted)',fontSize:10}}>₱{item.old_price}</s></>}</td>
    <td><span className={'status-badge status-'+tone}>{status}</span></td>
    <td>
      <button type="button" className="btn edit-listing" style={action} onClick={()=>services.editItem(item)}>Edit</button>{' '}
      <button className="btn" hidden={quantity} style={action} data-id={id} data-state={status}
        onClick={()=>services.toggleStatus(String(id),status)}>{status==='Available'?'Mark Sold':'Mark Available'}</button>{' '}
      <button className="btn" style={{...action,color:'#ffbd2e',borderColor:'rgba(255,189,46,0.3)'}} data-id={id} data-state={status}
        onClick={()=>services.toggleHideItem(String(id),status)}>{status==='Hidden'?'Unhide':'Hide'}</button>{' '}
      <button className="btn danger" hidden={quantity} style={action} data-id={id} onClick={()=>services.deleteItem(String(id))}>Delete</button>
    </td>
  </tr>
}

export default function InventoryRows() {
  const query=useField('productSearch').value?.trim().toLowerCase()
  const {rows,lab,error} = useStoreView('inventory',{})
  return <tbody id="inventoryTableBody">
    {rows?.length ? rows.filter(item=>!query||[item.id,item.game,item.account,item.status,item.listing_type,item.price].join(" ").toLowerCase().includes(query)).map(item=><Listing key={item.id} item={item} lab={lab}/>) :
      <tr><td colSpan={6} style={{textAlign:'center',color:error?'var(--danger)':'var(--muted)'}}>
        {error?'Error loading inventory.':rows?'No listings found.':'Loading inventory...'}
      </td></tr>}
  </tbody>
}
