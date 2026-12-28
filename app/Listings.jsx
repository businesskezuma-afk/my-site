export default function Listings() {
  return <>
  <div id="message" className="message"></div>
<div id="accountGrid" className="account-grid"></div>
  <div id="paginationContainer" className="pagination-container" style={{display:'none'}}></div>

  <div className="payment-methods-section">
    <div className="payment-title">🔒 Accepted Payment Methods</div>
    <div className="payment-badges">
      <div className="pay-badge gcash">📱 GCash</div>
      <div className="pay-badge maribank">🏦 MariBank</div>
    </div>
  </div>

  <div className="faq-section" id="faq">
    <div className="faq-title">❓ Frequently Asked Questions (FAQ)</div>
    <div className="faq-grid">
      <div className="faq-item">
        <div className="faq-q">How does the purchasing process work?</div>
        <div className="faq-a">You can order directly through our on-site checkout or message us on our official Facebook page using the Item ID.</div>
      </div>
      <div className="faq-item">
        <div className="faq-q">How fast are account details delivered?</div>
        <div className="faq-a">Instantly after your payment is confirmed, full account details will be provided to you.</div>
      </div>
      <div className="faq-item">
        <div className="faq-q">Are the accounts and items safe?</div>
        <div className="faq-a">Yes! 100% Legit with verified customer vouches proving our reliable service.</div>
      </div>
      <div className="faq-item">
        <div className="faq-q">What payment methods are available?</div>
        <div id="paymentHelp" className="faq-a">We accept GCash and MariBank for fast and easy transactions.</div>
      </div>
    </div>
  </div>

  <div className="vouches-section" id="reviews">
    <div className="vouches-top-row">
      <div className="vouches-title">💬 CUSTOMER VOUCHES & REVIEWS</div>
      <div className="vouch-action-btns">
        <a href="reviews.html" className="write-vouch-btn" style={{background:'var(--surface-soft)',color:'var(--text)'}}>📁 VIEW ALL VOUCH</a>
        <a href="vouch.html" className="write-vouch-btn">✍️ WRITE A VOUCH</a>
      </div>
    </div>
    <div id="vouchesGrid" className="vouches-grid">
      <div style={{color:'var(--muted)',fontSize:11,display:'flex',alignItems:'center',gap:8}}><span className="spinner"></span> Loading vouches...</div>
    </div>
  </div>

  <div className="important-box" id="support">
    <div className="important-content">
      <div className="important-title">⚠️ IMPORTANT</div>
      <div className="important-text">
        Please confirm the account, item, price, payment method, and transaction details before making any payment.
        <br />Transactions are handled through Facebook or On-Site Checkout.
      </div>
      <div className="facebook-buttons">
        <a data-store-contact href="https://www.facebook.com/mark.bnsacc1" target="_blank" rel="noopener noreferrer" className="facebook-btn">📱 MAIN FACEBOOK</a>
        <a href="https://www.facebook.com/profile.php?id=61594901001557" target="_blank" rel="noopener noreferrer" className="facebook-btn">📱 SECOND FACEBOOK</a>
      </div>
    </div>
    <div className="visitor-counter">
      TOTAL VISITORS
      <span id="visitorCount" className="visitor-count-number">----</span>
    </div>
  </div>

  <div className="site-footer">
    © 2026 Kezrblx. All rights reserved.
  </div>
  </>
}
