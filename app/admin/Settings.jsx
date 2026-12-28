import { useServices } from '../Runtime'
export default function Settings() {
  const services=useServices()
  return <>
      <div className="card">
        <div className="section-title">Shop Controls & Settings</div>
        <div style={{display: "flex", gap: "15px", flexWrap: "wrap", alignItems: "center"}}>
          <div>
            <label style={{fontSize: "10px", color: "var(--muted)", display: "block", marginBottom: "6px", fontWeight: "800"}}>SHOP STATUS:</label>
            <select id="shopStatusSelect" className="form-control" onChange={event => { services.updateShopStatus(event.currentTarget.value) }}>
              <option value="online">Online & Ready</option>
              <option value="offline">Offline (Message Only)</option>
            </select>
          </div>
          <div style={{flex: "1", minWidth: "min(100%,250px)"}}>
            <label style={{fontSize: "10px", color: "var(--muted)", display: "block", marginBottom: "6px", fontWeight: "800"}}>PROMO BANNER TEXT:</label>
            <div style={{display: "flex", gap: "8px"}}>
              <input type="text" id="bannerInput" className="form-control" placeholder="Enter announcement banner text..." />
              <button className="btn primary" onClick={event => { services.saveBanner() }}>Save</button>
            </div>
          </div>
        </div>
        <form id="storeOptions" onSubmit={event => { services.staffControls.StoreControls.save(event) }}>
          <fieldset className="kpanel" id="storeFields" disabled>
            <legend>Checkout & inventory defaults</legend>
            <label>Store notice<input id="cfg-notice" maxLength="160" placeholder="Leave empty to hide the notice" /></label>
            <label>Facebook username for customer support<input id="cfg-contact" minLength="3" maxLength="64" required pattern="[A-Za-z0-9.]{3,64}" /></label>
            <div className="kline"><label><input type="checkbox" id="cfg-gcash" /> GCash</label><label><input type="checkbox" id="cfg-bank" /> MariBank</label></div>
            <p>Existing orders keep their payment method. Stock defaults apply to new Items only.</p>
            <div className="kline"><label>Low stock at<input type="number" id="cfg-warning" required min="0" max="1000000" /></label>
            <label>Hold minutes<input type="number" id="cfg-minutes" required min="5" max="1440" /></label></div>
            <button className="btn primary">Save settings</button>
          </fieldset>
          <button className="btn" type="button" onClick={event => { services.staffControls.StoreControls.load() }}>Reload settings</button> <span id="cfgStatus" role="status"></span>
        </form>
      </div>
  </>
}
