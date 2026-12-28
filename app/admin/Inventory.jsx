import { useServices } from '../Runtime'
import InventoryRows from './InventoryRows'

export default function Inventory() {
  const services=useServices()
  return <>
      <div className="card">
        <section className="kpanel" id="inventory"><h2>Item inventory</h2><p id="stockTotals"></p>
    <label>Game<select id="stockGame" onChange={event => { services.staffControls.Inventory.render() }}><option value="">All games</option></select></label>
    <label>Stock level<select id="stockLevel" onChange={event => { services.staffControls.Inventory.render() }}><option value="">All levels</option><option>Available</option><option>Low</option><option>Sold out</option><option>Disabled</option><option>Initialize</option></select></label>
    <label>Search by ID, title or game<input type="search" id="stockSearch" onInput={event => { services.staffControls.Inventory.render() }} /></label>
    <div id="stockList">Loading inventory…</div><div id="moves"></div></section>
    <div className="section-title">Manage Inventory</div>
        <div style={{overflowX: "auto"}}>
          <table>
            <thead>
              <tr>
                <th>ID</th>
                <th>Category</th>
                <th>Type</th>
                <th>Price / Discount</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <InventoryRows />
          </table>
        </div>
      </div>
  </>
}
