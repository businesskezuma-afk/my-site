import {Control,useField} from '../Control'
import {set} from '../services/fields'
import { useServices } from '../Runtime'
export default function StaffLogin() {
  const services=useServices()
  const factors=useField('staffChoices').custom||[]
  const busy=useField('verifyStaff').disabled
  return <>
    <Control as="div" id="loginOverlay" className="login-overlay">
      <div className="login-box">
        <Control as="div" id="staffPassword">
        <h2>ADMIN LOGIN</h2>
        <p>{services?.lab?'Inventory sandbox · Test staff only':'Sign in with your Supabase admin email and password.'}</p>
        <form onSubmit={event => { services.handleLogin(event) }}>
          <Control as="input" type="email" id="adminEmail" className="form-control" placeholder="Admin Email" style={{marginBottom: "12px"}} required />
          <Control as="input" type="password" id="adminPassword" className="form-control" placeholder="Password" style={{marginBottom: "18px"}} required />
          <Control as="button" type="submit" className="btn primary" id="loginBtn" style={{width: "100%", padding: "12px", justifyContent: "center"}}>LOG IN</Control>
        </form>
        </Control>
        <Control as="form" id="staffMfa" hidden>
          <h2>Admin verification</h2>
          <Control as="p" id="staffHint"></Control>
          <Control as="img" hidden id="staffQR" alt="Scan with your authenticator app" />
          {factors.length>1&&<label>Choose your authenticator
            <Control as="select" className="form-control" id="staffFactor" disabled={busy}
              onChange={()=>set('staffCode','value','')}>
              {factors.map(f=><option key={f.id} value={f.id}>{f.label}</option>)}
            </Control>
          </label>}
          <label htmlFor="staffCode">6-digit authenticator code</label>
          <Control as="input" className="form-control" id="staffCode" inputMode="numeric" autoComplete="one-time-code" maxLength="6" pattern="[0-9]{6}" required />
          <Control as="button" className="btn primary" id="verifyStaff">Verify and continue</Control>
          <Control as="button" className="btn" id="cancelStaff" type="button">Back to login</Control>
        </Control>
        <Control as="p" id="staffNotice" role="status"></Control>
      </div>
    </Control>
  </>
}
