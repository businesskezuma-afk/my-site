'use client'
import {Control} from './Control'


import { useServices } from './Runtime'
import { useStoreView } from './useStoreView'

function Field({group, id, label, visible, ...props}) {
  return <div className="checkout-form-group" id={group} hidden={!visible} style={{display:visible?'block':'none'}}>
    <label htmlFor={id}>{label}</label>
    <Control as="input" id={id} className="checkout-input" required={visible} disabled={!visible} {...props}/>
  </div>
}

export default function Authentication() {
  const services=useServices()
  const {mode,title}=useStoreView('auth',{mode:'login'})
  const login = mode === 'login'
  return <Control as="div" id="authModal" className="modal-overlay">
    <div className="modal-box" style={{maxWidth:420}}>
      <button className="modal-close" aria-label="Close" onClick={() => services.closeAuthModal()}>×</button>
      <div id="authTitle" className="modal-title">{title}</div>
      <Control as="div" role="status" id="authSubtitle" className="modal-subtitle"></Control>
      <Control as="form" id="authForm" onSubmit={event => services.handleAuthSubmit(event)}>
        <Field group="nameGroup" id="authName" label="Full Name" type="text" maxLength={80} placeholder="e.g. Juan Dela Cruz" visible={mode==='register'} />
        <Field group="emailGroup" id="authEmail" label="Email Address" type="email" placeholder="you@example.com" visible={mode!=='reset'} />
        <Field group="passwordGroup" id="authPassword" label="Password" type="password" placeholder="••••••••"
          minLength={login?1:12} maxLength={login?1024:128} autoComplete={login?'current-password':'new-password'} visible={mode!=='forgot'} />
        <Field group="confirmGroup" id="authConfirm" label="Confirm password" type="password" maxLength={128} autoComplete="new-password" visible={mode==='register'||mode==='reset'} />
        <div id="forgotPasswordLinkRow" style={{display:login?'block':'none',textAlign:'right',marginBottom:10}}>
          <a href="#forgot" onClick={event=>{event.preventDefault();services.showForgotPasswordView()}} style={{fontSize:11,color:'var(--muted)',textDecoration:'underline'}}>Forgot Password?</a>
        </div>
        <Control as="button" type="submit" className="buy-btn" id="authSubmitBtn" disabled style={{marginTop:10}}></Control>
      </Control>
      <div id="authToggleContainer" style={{textAlign:'center',marginTop:15,fontSize:11,color:'var(--muted)'}}>
        <span id="authToggleText">{login?'New customer?':'Already registered?'}</span>{' '}
        <a href="#account" id="authToggleLink" style={{color:'var(--green-light)',fontWeight:'bold',textDecoration:'underline'}}
          onClick={event=>{event.preventDefault();services.toggleAuthMode()}}>{login?'Register here':'Login here'}</a>
      </div>
    </div>
  </Control>
}
