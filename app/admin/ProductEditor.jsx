import { useServices } from '../Runtime'
export default function ProductEditor() {
  const services=useServices()
  return <>
      <div className="card">
        <div className="section-title" id="formTitle">Add New Listing</div>
        <form id="addForm">
    <fieldset className="kpanel" id="stockEditor" hidden disabled>
    <legend>Item inventory</legend><p id="stockNote"></p>
    <div className="kgrid">
    <label>Unsold units <input id="stockCount" type="number" min="0" max="1000000" required /></label>
    <label>Warn at <input id="stockWarning" type="number" defaultValue="3" min="0" max="1000000" required /></label>
    <label>Hold minutes <input id="stockTTL" type="number" min="5" max="1440" defaultValue="15" required /></label>
    </div><div className="kline">
    <button type="button" className="kbtn" onClick={event => { document.getElementById('stockCount').stepDown() }}>− 1</button>
    <button type="button" className="kbtn" onClick={event => { document.getElementById('stockCount').stepUp() }}>+ 1</button>
    <label><input type="checkbox" id="stockActive" defaultChecked /> Listing enabled</label></div>
    <label>Adjustment note<input id="stockReason" maxLength="240" /></label>
    <label>Item description<textarea id="stockDesc" rows="4" maxLength="12000"></textarea></label>
    <p>Use the title field below for the product name.</p></fieldset>
          <input type="hidden" id="editOriginalId" />
          <input type="hidden" id="existingImageUrl" />
          <div className="form-grid">
            <div className="form-group">
              <label>Category / Game</label>
              <select id="itemGame" className="form-control" onChange={event => { services.toggleGameFields() }} required>
                <option value="Blox Fruits">Blox Fruits</option>
                <option value="Steal A Brainrot">Steal A Brainrot</option>
                <option value="Steal An Egg">Steal An Egg</option>
                <option value="Minecraft">Minecraft</option>
                <option value="Digital Goods">Digital Goods / Accounts</option>
              </select>
            </div>
            <div className="form-group">
              <label>Item / Account ID</label>
              <input type="text" id="itemId" className="form-control" placeholder="e.g. ACC-101" required />
            </div>
            <div className="form-group">
              <label>Username / Title</label>
              <input type="text" id="itemAccount" className="form-control" placeholder="Username, Email, or Title" />
            </div>
            <div className="form-group">
              <label>Original / Normal Price (PHP)</label>
              <input type="number" id="itemPrice" className="form-control" placeholder="e.g. 1000" onInput={event => { services.calculateDiscountPreview() }} required />
            </div>
            <div className="form-group">
              <label>Discount Percentage (%) [e.g. 20, 30, 50]</label>
              <input type="number" id="itemDiscountPercent" className="form-control" placeholder="Leave blank or 0 if no discount" min="0" max="100" onInput={event => { services.calculateDiscountPreview() }} />
              <small style={{color: "var(--muted)", display: "block", marginTop: "6px"}}>Computed Discounted Price: <span id="previewDiscountedPrice" style={{color: "var(--green-light)", fontWeight: "bold"}}>₱0</span></small>
            </div>
            <div className="form-group">
              <label>Listing Type</label>
              <select onChange={event => { services.staffControls.Inventory.toggle() }} id="itemType" className="form-control" required>
                <option value="Account">Account</option>
                <option value="Item">Item</option>
              </select>
            </div>
            <div className="form-group">
              <label>Featured Listing?</label>
              <select id="itemFeatured" className="form-control">
                <option value="false">No (Normal)</option>
                <option value="true">Yes (Featured / Highlighted)</option>
              </select>
            </div>
            <div className="form-group">
              <label htmlFor="itemImageFile">Public product image · up to 5 MB</label>
              <p>Remove private details before upload. Images are converted to WebP. A new upload replaces the current image.</p>
              <label><input type="checkbox" id="detachImage" /> Detach image without deleting the file</label>
              <input type="file" id="itemImageFile" accept="image/jpeg,image/png,image/webp" />
            </div>
          </div>

          <div className="divider"></div>

          <div id="bloxFruitsFields">
            <div className="section-title" style={{fontSize: "11px", borderLeftColor: "var(--green-light)", marginBottom: "12px"}}>Blox Fruits Details</div>
            <div className="form-grid">
              <div className="form-group"><label>Level</label><input type="text" id="bfLevel" className="form-control" placeholder="e.g. 2550" /></div>
              <div className="form-group"><label>Bounty</label><input type="text" id="bfBounty" className="form-control" placeholder="e.g. 2.5M" /></div>
              <div className="form-group"><label>Fruit</label><input type="text" id="bfFruit" className="form-control" placeholder="e.g. Kitsune" /></div>
              <div className="form-group"><label>Fighting Style</label><input type="text" id="bfFightingStyle" className="form-control" placeholder="e.g. Godhuman" /></div>
              <div className="form-group"><label>Race</label><input type="text" id="bfRace" className="form-control" placeholder="e.g. Shark v4" /></div>
              <div className="form-group"><label>Permanent Fruit</label><input type="text" id="bfPermFruit" className="form-control" placeholder="e.g. Dough (Optional)" /></div>
              <div className="form-group"><label>Gamepass</label><input type="text" id="bfGamepass" className="form-control" placeholder="e.g. Dark Blade (Optional)" /></div>
            </div>
          </div>

          <div id="brainrotFields" style={{display: "none"}}>
            <div className="section-title" style={{fontSize: "11px", borderLeftColor: "var(--green-light)", marginBottom: "12px"}}>Steal A Brainrot Details</div>
            <div className="form-grid">
              <div className="form-group"><label>Money</label><input type="text" id="brMoney" className="form-control" placeholder="e.g. 10M" /></div>
              <div className="form-group"><label>Steals</label><input type="text" id="brSteals" className="form-control" placeholder="e.g. 5K" /></div>
              <div className="form-group"><label>Rebirth</label><input type="text" id="brRebirth" className="form-control" placeholder="e.g. 10" /></div>
              <div className="form-group">
                <label>Admin Panel</label>
                <select id="brAdminPanel" className="form-control">
                  <option value="false">False</option>
                  <option value="true">True</option>
                </select>
              </div>
            </div>
          </div>

          <div id="eggFields" style={{display: "none"}}>
            <div className="section-title" style={{fontSize: "11px", borderLeftColor: "var(--green-light)", marginBottom: "12px"}}>Steal An Egg Details</div>
            <div className="form-grid">
              <div className="form-group"><label>Money</label><input type="text" id="eggMoney" className="form-control" placeholder="e.g. 1M" /></div>
              <div className="form-group"><label>Money / Second</label><input type="text" id="eggMoneySec" className="form-control" placeholder="e.g. 10k" /></div>
              <div className="form-group"><label>Speed</label><input type="text" id="eggSpeed" className="form-control" placeholder="e.g. 200" /></div>
            </div>
          </div>

          <div id="minecraftFields" style={{display: "none"}}>
            <div className="section-title" style={{fontSize: "11px", borderLeftColor: "var(--green-light)", marginBottom: "12px"}}>Minecraft Details</div>
            <div className="form-grid">
              <div className="form-group"><label>Account Type / Access</label><input type="text" id="mcAccess" className="form-control" placeholder="e.g. Full Access / Email Changeable" /></div>
              <div className="form-group"><label>Platform</label><input type="text" id="mcPlatform" className="form-control" placeholder="e.g. Java & Bedrock / PC" /></div>
              <div className="form-group"><label>Rank / Stats</label><input type="text" id="mcRank" className="form-control" placeholder="e.g. MVP+ on Hypixel (Optional)" /></div>
              <div className="form-group"><label>Capes / Items</label><input type="text" id="mcCapes" className="form-control" placeholder="e.g. Migrator Cape, 19th Cape (Optional)" /></div>
            </div>
          </div>

          <div id="digitalGoodsFields" style={{display: "none"}}>
            <div className="section-title" style={{fontSize: "11px", borderLeftColor: "var(--green-light)", marginBottom: "12px"}}>Digital Goods / Accounts Details</div>
            <div className="form-grid">
              <div className="form-group"><label>Platform / Service</label><input type="text" id="dgPlatform" className="form-control" placeholder="e.g. Netflix, TikTok, Spotify" /></div>
              <div className="form-group"><label>Inclusions / Subscription</label><input type="text" id="dgInclusions" className="form-control" placeholder="e.g. 1 Month UHD / 10k Followers" /></div>
            </div>
            <div className="form-group">
              <label htmlFor="dgDescription">Product Description (optional)</label>
              <textarea id="dgDescription" className="form-control" rows="5" placeholder="Add delivery details, requirements or usage notes. Line breaks are preserved."></textarea>
            </div>
          </div>

          <div style={{display: "flex", gap: "10px", marginTop: "15px"}}>
            <button type="submit" className="btn primary" id="publishBtn">PUBLISH LISTING</button>
            <button type="button" className="btn" id="cancelEditBtn" style={{display: "none"}} onClick={event => { services.resetForm() }}>Cancel Edit</button>
          </div>
        </form>
      </div>
  </>
}
