import { useServices } from '../Runtime'
export default function StaffLogin() {
  const services=useServices()
  return <>
    <div id="loginOverlay" className="login-overlay">
      <div className="login-box">
        <div id="staffPassword">
        <h2>ADMIN LOGIN</h2>
        <p>I-type ang iyong Supabase admin account credentials</p>
        <form onSubmit={event => { services.handleLogin(event) }}>
          <input type="email" id="adminEmail" className="form-control" placeholder="Admin Email" style={{marginBottom: "12px"}} required />
          <input type="password" id="adminPassword" className="form-control" placeholder="Password" style={{marginBottom: "18px"}} required />
          <button type="submit" className="btn primary" id="loginBtn" style={{width: "100%", padding: "12px", justifyContent: "center"}}>LOG IN</button>
        </form>
        </div>
        <form id="staffMfa" hidden>
          <h2>Admin verification</h2>
          <p id="staffHint"></p>
          <img hidden id="staffQR" alt="Scan with your authenticator app" />
          <label htmlFor="staffCode">6-digit authenticator code</label>
          <input className="form-control" id="staffCode" inputMode="numeric" autoComplete="one-time-code" maxLength="6" pattern="[0-9]{6}" required />
          <button className="btn primary" id="verifyStaff">Verify and continue</button>
          <button className="btn" id="cancelStaff" type="button">Back to login</button>
        </form>
        <p id="staffNotice" role="status"></p>
      </div>
    </div>
  </>
}
