import {Control,useField} from '../Control'
import {StockList,Moves} from './StaffViews'
import { useServices } from '../Runtime'
import InventoryRows from './InventoryRows'

export default function Inventory() {
  const services=useServices()
  const {games=[]}=useField('stockData')
  return <>
      <div className="card" id="catalog">
        <Control as="section" className="kpanel" id="inventory"><h2>Item inventory</h2><Control as="p" id="stockTotals"></Control>
    <label>Game<Control as="select" id="stockGame" onChange={event => { services.staffControls.Inventory.render() }}><option value="">All games</option>{games.map(g=><option key={g} value={g}>{g}</option>)}</Control></label>
    <label>Stock level<Control as="select" id="stockLevel" onChange={event => { services.staffControls.Inventory.render() }}><option value="">All levels</option><option>Available</option><option>Low</option><option>Sold out</option><option>Disabled</option><option>Initialize</option></Control></label>
    <label>Search by ID, title or game<Control as="input" type="search" id="stockSearch" onInput={event => { services.staffControls.Inventory.render() }} /></label>
    <Control as="div" id="stockList"><StockList/></Control><Control as="div" id="moves"><Moves/></Control></Control>
    <div className="section-title">Manage Inventory</div>
        {!services?.lab&&<Control as="input" type="search" className="form-control" id="productSearch" placeholder="Find product by game, title or ID" aria-label="Find product by game, title or ID"/>}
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
