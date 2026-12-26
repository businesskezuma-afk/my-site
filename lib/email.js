'use strict'
const messages={
  welcome:['Welcome to KEZRBLX','Your email is confirmed. Sign in to view your dashboard and track your purchases.','My dashboard'],
  order:['Order received','We saved your order. This receipt does not confirm payment.'],
  processing:['Order processing','Your order is being processed. Check the dashboard for updates.'],
  submitted:['Payment submitted','We recorded your submission. Payment is awaiting verification.'],
  verified:['Payment verified','A store administrator has verified your payment.'],
  completed:['Order completed','The store marked your order complete. Contact support if you need help.'],
  cancelled:['Order cancelled','The store cancelled this order. Contact support for help with any payment.'],
  support:['New support reply','A support agent replied. Open Live Support to continue the conversation.','Open support'],
  admin_order:['New marketplace order','Review the order in the admin panel. Check the payment independently.','Review orders'],
  invite:['Activate your account','Verify your email and choose a fresh password to access your KEZRBLX profile.','Activate account'],
  signup:['Confirm your email','Confirm your KEZRBLX Marketplace email to finish creating your account.','Confirm email'],
  recovery:['Reset your password','Choose a new password using this one-time link before it expires. If you did not request it, ignore this email.','Choose new password'],
  password_changed:['Password changed','Your password was changed. If this was not you, reset it immediately and contact support.','Visit KEZRBLX']
}
const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
function render(kind,summary,site,link){
  if(!Object.hasOwn(messages,kind))throw Error('Unknown template')
  const [title,body,cta='View order']=messages[kind]
  const details=[]
  if(summary?.order){
    if(!/^ORD-[A-Za-z0-9-]{1,48}$/.test(summary.order))throw Error('Invalid order reference')
    details.push('Order '+summary.order)
    if(/^[₱$0-9,. ]{1,25}$/.test(summary.price))details.push('Total '+summary.price)
    if(['Processing','Cancelled','Completed'].includes(summary.status))details.push(summary.status)
  }
  const accent=kind==='cancelled'?'#ff8989':['processing','submitted'].includes(kind)?'#ffcd65':'#62ff90'
  const url=link||site+(kind==='admin_order'?'/admin.html':'/')
  const footer='Need help? Visit KEZRBLX and select Live Support.'
  const text=[title,body,...details,cta+' • '+url,footer,site].join('\n\n')
  const html=`<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;background:#060b09;color:#eefaf2;font:16px/1.6 Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#060b09"><tr><td align="center" style="padding:28px 12px">
<table role="presentation" width="100%" bgcolor="#101914" style="max-width:560px;border-top:4px solid #40f37e;border-radius:12px"><tr><td style="padding:28px;color:#eefaf2">
<strong style="color:#62ff90;letter-spacing:1px">KEZRBLX Marketplace</strong>
<h1 style="font-size:25px;line-height:1.25;color:${accent}">${title}</h1>
<p>${escape(body)}</p>
${details.length?'<p style="padding:18px;background:#08110c;border-left:3px solid '+accent+'">'+details.map(escape).join('<br>')+'</p>':''}
<table role="presentation" cellpadding="0" cellspacing="0"><tr><td bgcolor="#62ff90" style="padding:12px 18px;border-radius:7px"><a href="${escape(url)}" style="color:#06130b;font-weight:bold;text-decoration:none">${cta}</a></td></tr></table>
<p style="color:#b2c6ba;font-size:14px">${footer}<br><a style="color:#62ff90" href="${escape(site)}">${escape(site)}</a></p>
</td></tr></table></td></tr></table></body></html>`
  return {subject:'KEZRBLX | '+title,html,text}
}
module.exports={render,messages}
